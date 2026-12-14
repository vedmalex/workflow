#!/usr/bin/env bun
/**
 * dst-log.ts — the mb3-dst-log session logger (JSONL store).
 *
 * The RUNTIME-CAPTURE rib of MB3's DST discipline: a durable, daemon-INDEPENDENT,
 * append-only JSONL log of MB3 operations for the session. Dual purpose:
 *   (1) HEALTH/работоспособность — repeats, -32001 timeouts, transport, daemon
 *       freshness, retries, capture — statistics for improving MB3.
 *   (2) DST-REPRODUCTION — op-sequence / write-surface / D1-D8 mapping / invariant
 *       (D7) / fault (D8) / seam — replayable context promotable into mb3-sim scenarios.
 *
 * SELF-CONSISTENCY: this log is itself a JSONL append write-surface, so the script
 * applies the SAME ISS-2596 append-guard (newline-termination) the CD-63 rule it
 * embodies demands. It is dependency-free (node:fs/path only — no runtime import) so
 * the skill stays portable, exactly like the mb3-dst scripts.
 *
 * Commands:
 *   on [--session <tag>] [--dir <logdir>]      enable: create the session JSONL + .current pointer
 *   append --type op|friction [--json '<rec>'] append one record (record JSON from --json or stdin)
 *                            [--target-project <n> [--target-root <p>] [--target-adapter <n>]]
 *                            optional target (TASK-533 C8/WP-2); or embed "target" in --json.
 *                            Absent → record shape is byte-identical to the pre-C8 emitter.
 *   status [--dir <logdir>]                    report enabled?, path, counts, top recurring friction
 *   off [--dir <logdir>]                       append session_end (+ totals) and clear the pointer
 *   render [--session <path>] [--out <md>]     project the JSONL → markdown (the friction-log format)
 *   measure-dup --task-dir <abs> [--json]      quantify cross-artifact UR-ID duplication scale (read-only)
 *
 * Exit codes: 0 ok · 2 bad args · 3 not enabled / file missing · 4 bad record · 6 I/O.
 */

import {
	appendFileSync,
	existsSync,
	mkdirSync,
	readFileSync,
	statSync,
	writeFileSync,
	openSync,
	readSync,
	closeSync,
	rmSync,
	readdirSync,
} from "node:fs";
import { join, isAbsolute, basename } from "node:path";

const DEFAULT_DIR = ".plan/mb3-dst-log";
const OP_REQUIRED = ["op_sequence", "write_surface", "observation"] as const;
const FRICTION_REQUIRED = ["observation"] as const;

type Flags = Record<string, string | true>;

/**
 * OPTIONAL top-level envelope field (TASK-533 C8 / WP-2) that disambiguates WHICH project a
 * record belongs to when the log is consumed outside the MB3-default context (the extensibility
 * hook the general-purpose DST harness, TASK-533, needs). ABSENT `target` = today's MB3-default
 * record shape, byte-identical to the pre-C8 emitter — this type is additive only; no existing
 * field is renamed, removed, or defaulted differently.
 */
interface TargetRef {
	/** Required when `target` is present: identifies the non-MB3 (or MB3) project/consumer. */
	project: string;
	/** Optional: the project's root path, when disambiguation needs it. */
	root?: string;
	/** Optional: the seam/adapter name binding this record's op-surface to that project. */
	adapter?: string;
}

/** Structural validation for a `target` value: must be an object with a non-empty string
 *  `project`; `root`/`adapter`, if present, must be non-empty strings. Never mutates `t`. */
function isValidTargetRef(t: unknown): t is TargetRef {
	if (typeof t !== "object" || t === null || Array.isArray(t)) return false;
	const o = t as Record<string, unknown>;
	if (typeof o.project !== "string" || !o.project.trim()) return false;
	if (o.root !== undefined && (typeof o.root !== "string" || !o.root.trim())) return false;
	if (o.adapter !== undefined && (typeof o.adapter !== "string" || !o.adapter.trim())) return false;
	return true;
}

/** Build a `target` object from the dedicated `--target-project`/`--target-root`/
 *  `--target-adapter` flags, or `undefined` if none were passed (so a record with NO target
 *  flags/JSON stays byte-identical to today's emitter — no `target` key is ever added). */
function targetFromFlags(flags: Flags): TargetRef | undefined {
	const project = typeof flags["target-project"] === "string" ? flags["target-project"] : undefined;
	const root = typeof flags["target-root"] === "string" ? flags["target-root"] : undefined;
	const adapter = typeof flags["target-adapter"] === "string" ? flags["target-adapter"] : undefined;
	if (project === undefined && root === undefined && adapter === undefined) return undefined;
	if (project === undefined)
		die(4, "--target-root/--target-adapter require --target-project (project is required)");
	const t: TargetRef = { project };
	if (root !== undefined) t.root = root;
	if (adapter !== undefined) t.adapter = adapter;
	return t;
}

function parseArgs(argv: string[]): { command: string; flags: Flags } {
	const command = argv[0] ?? "";
	const flags: Flags = {};
	for (let i = 1; i < argv.length; i++) {
		const a = argv[i];
		if (a.startsWith("--")) {
			const key = a.slice(2);
			const next = argv[i + 1];
			if (next !== undefined && !next.startsWith("--")) {
				flags[key] = next;
				i++;
			} else {
				flags[key] = true;
			}
		}
	}
	return { command, flags };
}

function die(code: number, msg: string): never {
	process.stderr.write(`dst-log: ${msg}\n`);
	process.exit(code);
}

function nowIso(): string {
	return new Date().toISOString();
}

function logDir(flags: Flags): string {
	const d = typeof flags.dir === "string" ? flags.dir : DEFAULT_DIR;
	return isAbsolute(d) ? d : join(process.cwd(), d);
}

function pointerPath(dir: string): string {
	return join(dir, ".current");
}

/** Read the active session JSONL path from the .current pointer, or null if not enabled. */
function readPointer(dir: string): string | null {
	const p = pointerPath(dir);
	if (!existsSync(p)) return null;
	const v = readFileSync(p, "utf-8").trim();
	return v.length ? v : null;
}

/** O(1) ISS-2596 append-guard: prepend a newline iff the file is non-empty and its
 *  last byte is NOT already a newline (so a prior torn/un-terminated write cannot
 *  fuse two JSONL records). Then append the line with its own trailing newline. */
function guardedAppendLine(file: string, line: string): void {
	let prefix = "";
	if (existsSync(file)) {
		const size = statSync(file).size;
		if (size > 0) {
			const fd = openSync(file, "r");
			try {
				const buf = Buffer.alloc(1);
				readSync(fd, buf, 0, 1, size - 1);
				if (buf[0] !== 0x0a) prefix = "\n";
			} finally {
				closeSync(fd);
			}
		}
	}
	appendFileSync(file, prefix + line + "\n");
}

function appendRecord(file: string, record: Record<string, unknown>): void {
	guardedAppendLine(file, JSON.stringify(record));
}

function readRecords(file: string): Record<string, unknown>[] {
	if (!existsSync(file)) return [];
	return readFileSync(file, "utf-8")
		.split("\n")
		.map((l) => l.trim())
		.filter(Boolean)
		.map((l) => {
			try {
				return JSON.parse(l) as Record<string, unknown>;
			} catch {
				return { type: "__parse_error__", raw: l.slice(0, 120) };
			}
		});
}

function readStdin(): string {
	try {
		return readFileSync(0, "utf-8");
	} catch {
		return "";
	}
}

// ── commands ──────────────────────────────────────────────────────────────────

function cmdOn(flags: Flags): void {
	const dir = logDir(flags);
	mkdirSync(dir, { recursive: true });
	const tag = typeof flags.session === "string" ? flags.session : nowIso().replace(/[:.]/g, "-");
	const file = join(dir, `${tag}.jsonl`);
	if (!existsSync(file)) {
		appendRecord(file, { ts: nowIso(), type: "session_start", session: tag });
	}
	writeFileSync(pointerPath(dir), file);
	process.stdout.write(`enabled: ${file}\n`);
}

function cmdAppend(flags: Flags): void {
	const dir = logDir(flags);
	const file = readPointer(dir);
	if (!file) die(3, "not enabled — run `dst-log on` first (no .current pointer)");
	const type = flags.type;
	if (type !== "op" && type !== "friction") die(2, "append requires --type op|friction");
	const raw = typeof flags.json === "string" ? flags.json : readStdin();
	if (!raw.trim()) die(4, "no record JSON (pass --json '<rec>' or pipe it on stdin)");
	let rec: Record<string, unknown>;
	try {
		rec = JSON.parse(raw) as Record<string, unknown>;
	} catch (e) {
		die(4, `record JSON is not valid JSON: ${String(e)}`);
	}
	const required = type === "op" ? OP_REQUIRED : FRICTION_REQUIRED;
	const missing = required.filter((k) => rec[k] === undefined || rec[k] === "");
	if (missing.length) die(4, `${type} record missing required field(s): ${missing.join(", ")}`);
	// TASK-533 C8 (WP-2): OPTIONAL target — --json's own `target` wins if present; otherwise fall
	// back to the dedicated --target-project/--target-root/--target-adapter flags. Neither present
	// → `rec` is untouched → the appended record is byte-identical to the pre-C8 shape (no `target`
	// key at all), preserving the "absent = today's emitter" contract.
	if (rec.target === undefined) {
		const fromFlags = targetFromFlags(flags);
		if (fromFlags !== undefined) rec.target = fromFlags;
	}
	if (rec.target !== undefined && !isValidTargetRef(rec.target)) {
		die(
			4,
			"target must be an object with a non-empty string 'project' (optional non-empty string 'root'/'adapter')",
		);
	}
	appendRecord(file, { ts: nowIso(), type, ...rec });
	process.stdout.write(`appended ${type} → ${file}\n`);
}

function cmdStatus(flags: Flags): void {
	const dir = logDir(flags);
	const file = readPointer(dir);
	if (!file) {
		process.stdout.write("mb3-dst-log: DISABLED (no active session — run `dst-log on`)\n");
		return;
	}
	const recs = readRecords(file);
	const by = (t: string) => recs.filter((r) => r.type === t).length;
	// top recurring friction title
	const fr = recs.filter((r) => r.type === "friction");
	const counts = new Map<string, number>();
	for (const r of fr) {
		const title = String(r.title ?? r.observation ?? "(untitled)").slice(0, 60);
		counts.set(title, (counts.get(title) ?? 0) + 1);
	}
	const top = [...counts.entries()].sort((a, b) => b[1] - a[1])[0];
	process.stdout.write(
		`mb3-dst-log: ENABLED\n  log: ${file}\n  records: ${recs.length} (op=${by("op")}, friction=${by("friction")})\n` +
			(top ? `  top friction: "${top[0]}" ×${top[1]}\n` : ""),
	);
}

function cmdOff(flags: Flags): void {
	const dir = logDir(flags);
	const file = readPointer(dir);
	if (!file) die(3, "not enabled — nothing to close");
	const recs = readRecords(file);
	const by = (t: string) => recs.filter((r) => r.type === t).length;
	appendRecord(file, {
		ts: nowIso(),
		type: "session_end",
		totals: { records: recs.length, op: by("op"), friction: by("friction") },
	});
	rmSync(pointerPath(dir), { force: true });
	process.stdout.write(`closed: ${file} (op=${by("op")}, friction=${by("friction")})\n`);
	if (!recs.some((r) => r.type === "session_debrief")) {
		process.stdout.write(
			`note: no session_debrief recorded — next time run 'dst-log debrief' before 'off' to self-answer the debrief questions (render then bundles them with the logs).\n`,
		);
	}
}

const DEBRIEF_KEYS = [
	"frictions",
	"wrong_routes",
	"ergonomics",
	"feedback_quality",
	"overhead",
	"wishlist",
	"dst_log_dogfood",
	"transport",
	"what_worked_well",
	"repro_candidates",
] as const;

/** End-of-session self-debrief: the agent answers the structured debrief questions
 *  (see the SKILL.md "Session debrief" section) when it judges the work complete.
 *  Recorded as a session_debrief record so the answers travel WITH the collected logs. */
function cmdDebrief(flags: Flags): void {
	const dir = logDir(flags);
	const file = readPointer(dir);
	if (!file) die(3, "not enabled — run `dst-log on` first");
	const raw = typeof flags.json === "string" ? flags.json : readStdin();
	if (!raw.trim())
		die(
			4,
			`no debrief JSON (pass --json '<answers>' or pipe it; keys: ${DEBRIEF_KEYS.join(", ")})`,
		);
	let rec: Record<string, unknown>;
	try {
		rec = JSON.parse(raw) as Record<string, unknown>;
	} catch (e) {
		die(4, `debrief JSON is not valid JSON: ${String(e)}`);
	}
	appendRecord(file, { ts: nowIso(), type: "session_debrief", ...rec });
	const answered = DEBRIEF_KEYS.filter((k) => rec[k] !== undefined && rec[k] !== "");
	process.stdout.write(
		`debrief recorded (${answered.length}/${DEBRIEF_KEYS.length} questions answered) → ${file}\n`,
	);
}

function cmdRender(flags: Flags): void {
	const dir = logDir(flags);
	const file = typeof flags.session === "string" ? flags.session : readPointer(dir);
	if (!file || !existsSync(file))
		die(3, "no session JSONL to render (pass --session <path> or enable a session)");
	const recs = readRecords(file);
	const lines: string[] = [];
	const start = recs.find((r) => r.type === "session_start");
	lines.push(`# MB3 DST-Log — session ${String(start?.session ?? "?")}`, "");
	lines.push(
		"> Dual purpose: (1) MB3 health statistics → MB3 improvement; (2) DST-replayable context → mb3-sim scenarios.",
	);
	lines.push(
		"> Rubric SoT: .llm-wiki/pages/mb3-dst-architectural-review-lens.md (D1-D8 + §0). Rendered from JSONL (SoT).",
		"",
	);
	lines.push("## A. Replayable op-stream (write-surfaces)", "");
	let a = 0;
	for (const r of recs.filter((x) => x.type === "op")) {
		a++;
		lines.push(
			`### A-${a}. ${String(r.title ?? r.write_surface ?? "op")}  _(ts ${String(r.ts ?? "")})_`,
		);
		lines.push(`- **op-sequence:** ${String(r.op_sequence ?? "")}`);
		lines.push(`- **write-surface:** ${String(r.write_surface ?? "")}`);
		if (r.d_mapping)
			lines.push(
				`- **D-mapping:** ${Array.isArray(r.d_mapping) ? (r.d_mapping as string[]).join(" · ") : String(r.d_mapping)}`,
			);
		if (r.invariant) lines.push(`- **invariant (D7):** ${String(r.invariant)}`);
		if (r.fault) lines.push(`- **fault (D8):** ${String(r.fault)}`);
		if (r.seam) lines.push(`- **seam:** ${String(r.seam)}`);
		lines.push(`- **observation:** ${String(r.observation ?? "")}`, "");
	}
	lines.push("## B. Frictions / glitches / health", "");
	let b = 0;
	for (const r of recs.filter((x) => x.type === "friction")) {
		b++;
		const tags = Array.isArray(r.tags) ? (r.tags as string[]).join("][") : "";
		lines.push(
			`### B-${b}. ${tags ? `[${tags}] ` : ""}${String(r.title ?? "friction")}  _(ts ${String(r.ts ?? "")})_`,
		);
		lines.push(`- **observation:** ${String(r.observation ?? "")}`);
		if (r.health_signal)
			lines.push(
				`- **health signal:** ${typeof r.health_signal === "string" ? r.health_signal : JSON.stringify(r.health_signal)}`,
			);
		if (r.dst_frame) lines.push(`- **DST-frame / §0:** ${String(r.dst_frame)}`);
		if (r.repeat_count) lines.push(`- **repeat:** ×${String(r.repeat_count)}`);
		if (r.mb3_proposal) lines.push(`- **MB3 proposal:** ${String(r.mb3_proposal)}`, "");
		else lines.push("");
	}
	const debrief = recs.find((r) => r.type === "session_debrief");
	if (debrief) {
		lines.push("## C. Session debrief (end-of-session self-report)", "");
		for (const k of DEBRIEF_KEYS) {
			const v = (debrief as Record<string, unknown>)[k];
			if (v === undefined || v === "") continue;
			lines.push(`### ${k}`, typeof v === "string" ? v : JSON.stringify(v, null, 1), "");
		}
	}
	const out = lines.join("\n");
	if (typeof flags.out === "string") {
		writeFileSync(flags.out, out);
		process.stdout.write(`rendered → ${flags.out}\n`);
	} else {
		process.stdout.write(out + "\n");
	}
}

// ── measure-dup (UR-ID cross-artifact duplication-scale measurement) ────────────
//
// PURPOSE (TASK-500 UR-003): quantify the cross-artifact REPETITION problem — count how
// many times the SAME UR-ID is WRITTEN across a task's artifacts, so a single-source change
// can be measured before/after. PURE, READ-ONLY, DETERMINISTIC, dependency-free
// (node:fs/path only — no MB3-engine import). A missing file contributes 0 (not an error);
// only REAL UR-ID matches in REAL files are counted (no phantom). The count uses no clock/rng.

/** The DEFINITION source (where each UR is first declared). Every other scanned file is a RE-STATEMENT. */
const DUP_DEFINITION_FILE = "requests.md";
/** Top-level artifact files scanned (besides any *.jsonl evidence/event files). */
const DUP_ARTIFACT_FILES = ["requests.md", "plan.md", "tech_spec.md", "_task.md"] as const;

/**
 * Canonicalize ALL inline UR-id occurrences in a body to `UR-NNN` (zero-padded to 3 digits),
 * mirroring the WP-2 recognizer's spirit (case-fold `ur`, accept `-`/`_`/space/none separators,
 * tolerate leading zeros) but kept DEPENDENCY-FREE and tuned for INLINE counting (not headings):
 *   ur-1 · UR_001 · UR 1 · UR1 · uR-01  → all canonical UR-001.
 * Returns the ordered list of canonical ids (one entry per textual occurrence — duplicates kept,
 * because the COUNT of repetitions is exactly the signal we measure).
 */
function canonicalizeUrOccurrences(body: string): string[] {
	const out: string[] = [];
	// Inline recognizer: a `ur` token (not glued to another letter), optional single separator,
	// optional leading zeros, then the number, with a trailing word-boundary so a glued second
	// number-group (`UR-1-2`) does not silently fold to UR-1 — we simply do not count the ambiguous
	// tail as a second UR. Global + case-insensitive.
	const re = /\bur[-_ ]?0*(\d+)(?![-_.]?\d)/gi;
	let m: RegExpExecArray | null;
	while ((m = re.exec(body)) !== null) {
		const n = Number(m[1]);
		if (!Number.isFinite(n)) continue;
		out.push(`UR-${String(n).padStart(3, "0")}`);
	}
	return out;
}

/** Read a file's text, or "" if it is absent/unreadable (a missing file = 0 occurrences, never an error). */
function readBodyOrEmpty(file: string): string {
	if (!existsSync(file)) return "";
	try {
		return readFileSync(file, "utf-8");
	} catch {
		return "";
	}
}

interface DupMeasurement {
	task_dir: string;
	/** scanned files (relative basename) → present? + this file's total UR occurrences. */
	files: {
		file: string;
		present: boolean;
		occurrences: number;
		role: "definition" | "restatement";
	}[];
	/** per-UR breakdown: canonical id → { byFile: {file→count}, total, definitionCount, restatementCount }. */
	urs: {
		ur: string;
		byFile: Record<string, number>;
		total: number;
		definitionCount: number;
		restatementCount: number;
	}[];
	distinctUrCount: number;
	totalOccurrences: number;
	/** total occurrences / distinct UR count (1.0 = no duplication; higher = more repetition). */
	duplicationFactor: number;
	/** total − distinct: how many occurrences are redundant restatements of an already-counted UR. */
	redundantOccurrences: number;
	definitionOccurrences: number;
	restatementOccurrences: number;
}

/** Enumerate the files to scan: the fixed artifact set + any *.jsonl in the task dir and artifact-events/. */
function dupScanFiles(
	taskDir: string,
): { file: string; abs: string; role: "definition" | "restatement" }[] {
	const list: {
		file: string;
		abs: string;
		role: "definition" | "restatement";
	}[] = [];
	for (const f of DUP_ARTIFACT_FILES) {
		list.push({
			file: f,
			abs: join(taskDir, f),
			role: f === DUP_DEFINITION_FILE ? "definition" : "restatement",
		});
	}
	// Evidence / event JSONL files (top-level + artifact-events/) — all RE-STATEMENTS.
	const jsonlDirs = [taskDir, join(taskDir, "artifact-events")];
	for (const d of jsonlDirs) {
		if (!existsSync(d)) continue;
		let entries: string[];
		try {
			entries = readdirSync(d)
				.filter((e) => e.endsWith(".jsonl"))
				.sort(); // sort → deterministic order
		} catch {
			continue;
		}
		for (const e of entries) {
			const abs = join(d, e);
			// label nested ones by their parent dir so two `*.jsonl` don't collide in the byFile map.
			const label = d === taskDir ? e : `${basename(d)}/${e}`;
			list.push({ file: label, abs, role: "restatement" });
		}
	}
	return list;
}

function computeDupMeasurement(taskDir: string): DupMeasurement {
	const scan = dupScanFiles(taskDir);
	const fileRows: DupMeasurement["files"] = [];
	// canonical UR → file label → count
	const perUr = new Map<string, Map<string, number>>();

	for (const { file, abs, role } of scan) {
		const present = existsSync(abs);
		const body = readBodyOrEmpty(abs);
		const occ = canonicalizeUrOccurrences(body);
		fileRows.push({ file, present, occurrences: occ.length, role });
		for (const ur of occ) {
			let byFile = perUr.get(ur);
			if (!byFile) {
				byFile = new Map();
				perUr.set(ur, byFile);
			}
			byFile.set(file, (byFile.get(file) ?? 0) + 1);
		}
	}

	const definitionFiles = new Set(scan.filter((s) => s.role === "definition").map((s) => s.file));
	const urs = [...perUr.entries()]
		.map(([ur, byFileMap]) => {
			const byFile: Record<string, number> = {};
			let total = 0;
			let definitionCount = 0;
			for (const [f, c] of byFileMap) {
				byFile[f] = c;
				total += c;
				if (definitionFiles.has(f)) definitionCount += c;
			}
			return {
				ur,
				byFile,
				total,
				definitionCount,
				restatementCount: total - definitionCount,
			};
		})
		// Deterministic numeric UR order (UR-002 before UR-010), not lexical.
		.sort((a, b) => Number(a.ur.slice(3)) - Number(b.ur.slice(3)));

	const distinctUrCount = urs.length;
	const totalOccurrences = urs.reduce((s, u) => s + u.total, 0);
	const definitionOccurrences = urs.reduce((s, u) => s + u.definitionCount, 0);
	const restatementOccurrences = totalOccurrences - definitionOccurrences;
	const duplicationFactor = distinctUrCount === 0 ? 0 : totalOccurrences / distinctUrCount;
	const redundantOccurrences = totalOccurrences === 0 ? 0 : totalOccurrences - distinctUrCount;

	return {
		task_dir: taskDir,
		files: fileRows,
		urs,
		distinctUrCount,
		totalOccurrences,
		duplicationFactor,
		redundantOccurrences,
		definitionOccurrences,
		restatementOccurrences,
	};
}

function renderDupSummary(m: DupMeasurement): string {
	const lines: string[] = [];
	lines.push(`MB3 UR-ID duplication-scale measurement`);
	lines.push(`  task-dir: ${m.task_dir}`);
	lines.push(`  distinct URs: ${m.distinctUrCount}`);
	lines.push(
		`  total UR-occurrences: ${m.totalOccurrences} (definition=${m.definitionOccurrences}, restatement=${m.restatementOccurrences})`,
	);
	lines.push(`  duplication factor: ${m.duplicationFactor.toFixed(2)}× (total / distinct)`);
	lines.push(`  redundant occurrences: ${m.redundantOccurrences} (total − distinct)`);
	lines.push("");
	lines.push(`  files scanned:`);
	for (const f of m.files) {
		lines.push(`    - ${f.file}${f.present ? "" : " (absent → 0)"} [${f.role}]: ${f.occurrences}`);
	}
	if (m.urs.length) {
		lines.push("");
		lines.push(`  per-UR breakdown:`);
		for (const u of m.urs) {
			const byFile = Object.entries(u.byFile)
				.map(([f, c]) => `${f}=${c}`)
				.join(", ");
			lines.push(
				`    - ${u.ur}: total ${u.total} (def ${u.definitionCount}, restated ${u.restatementCount})  [${byFile}]`,
			);
		}
	}
	return lines.join("\n");
}

function cmdMeasureDup(flags: Flags): void {
	const td = flags["task-dir"];
	if (typeof td !== "string" || !td.trim())
		die(2, "measure-dup requires --task-dir <path to a memory-bank/tasks/<taskdir>>");
	const taskDir = isAbsolute(td) ? td : join(process.cwd(), td);
	if (!existsSync(taskDir)) die(3, `task-dir not found: ${taskDir}`);

	const m = computeDupMeasurement(taskDir);

	// OPTIONAL: append the measurement to the active dst-log session (only if logging is enabled;
	// never required). The appended record carries a `ts` (metadata) but the MEASUREMENT itself is
	// clock-free — the counts above never read the clock/rng.
	const dir = logDir(flags);
	const sessionFile = readPointer(dir);
	if (sessionFile) {
		appendRecord(sessionFile, {
			ts: nowIso(),
			type: "measurement",
			kind: "ur_duplication",
			task_dir: m.task_dir,
			distinct_urs: m.distinctUrCount,
			total_occurrences: m.totalOccurrences,
			duplication_factor: m.duplicationFactor,
			redundant_occurrences: m.redundantOccurrences,
		});
	}

	if (flags.json === true || flags.json === "true" || flags.json === "") {
		process.stdout.write(JSON.stringify(m, null, 2) + "\n");
	} else {
		process.stdout.write(renderDupSummary(m) + "\n");
	}
}

// ── main ────────────────────────────────────────────────────────────────────

function main(): void {
	const { command, flags } = parseArgs(process.argv.slice(2));
	switch (command) {
		case "on":
			return cmdOn(flags);
		case "append":
			return cmdAppend(flags);
		case "status":
			return cmdStatus(flags);
		case "off":
			return cmdOff(flags);
		case "render":
			return cmdRender(flags);
		case "debrief":
			return cmdDebrief(flags);
		case "measure-dup":
			return cmdMeasureDup(flags);
		default:
			die(
				2,
				`unknown command "${command}". Usage: dst-log <on|append|status|off|render|debrief|measure-dup> [flags]`,
			);
	}
}

main();
