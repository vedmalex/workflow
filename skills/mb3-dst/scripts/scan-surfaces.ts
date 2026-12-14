#!/usr/bin/env bun
/**
 * scan-surfaces.ts — mb3-dst AUDIT static scanner.
 *
 * Walks a project root and runs FOUR mechanical detector passes that map onto the
 * DST rubric (D1-D8). It does NOT run any simulation — it produces a structured
 * `dst-findings.json` inventory that the LLM's D1-D8 / DRS judgment consumes in
 * build-audit.ts.
 *
 *   Pass 1 — WRITE-SURFACE scan (D3/D4): appendFileSync/readFileSync/writeFileSync/
 *            renameSync on event-store/registry/artifact/da-capture/lock paths;
 *            classify locked-vs-bare via acquireRegistryLockSync proximity.
 *   Pass 2 — OBSERVABILITY scan (D1/D2/D6): Date.now/new Date/Math.random/
 *            crypto.randomUUID, then apply the §0 observable test
 *            (asserted-by-replay OR branches-control-flow OR hash/ordering-input)
 *            → else decorative = PASS (NO finding). This is the anti-slop guard,
 *            encoded HERE, not left to prompt discretion.
 *   Pass 3 — TEST-QUALITY scan (D8): VACUOUS concurrency-test anti-patterns —
 *            MB3_TEST_*_DELAY, sleep/setTimeout in concurrency tests,
 *            Set(x).size===N uniqueness without interleave proof.
 *   Pass 4 — INVARIANT scan (D7): per write-surface, is there a declared
 *            invariant checker (base_revision contiguity, event-counter
 *            monotonicity, da_reviewed uniqueness, claim exclusivity, hash-chain)?
 *
 * The rubric is the SoT at .llm-wiki/pages/mb3-dst-architectural-review-lens.md;
 * this scanner encodes ONLY the mechanical detectors.
 *
 * Usage:
 *   bun scan-surfaces.ts \
 *     --project-root <path> \
 *     [--scope-globs '["**\/*.ts"]'] \
 *     [--exclude-globs '["**\/*.d.ts"]'] \
 *     --output <path-to-dst-findings.json>
 *
 * Exit codes:
 *   0  OK
 *   2  Invalid arguments
 *   4  All files excluded
 *   6  Unexpected I/O error
 */

import { appendFileSync, readFileSync, writeFileSync, statSync, readdirSync } from "node:fs";
import { dirname, join, relative, resolve } from "node:path";

// ---------------------------------------------------------------------------
// Findings inventory shape (consumed by build-audit.ts).
// ---------------------------------------------------------------------------

type Observability = "observable" | "decorative";
type WriteLockClass = "locked" | "bare" | "backend-routed";

interface WriteSurfaceHit {
	file: string;
	line: number;
	// Direct syscalls + MB3-specific write-primitive delegates (appendEvent, mutateTextPath, appendJsonl).
	syscall:
		| "appendFileSync"
		| "readFileSync"
		| "writeFileSync"
		| "renameSync"
		| "appendEvent"
		| "mutateTextPath"
		| "appendJsonl";
	surface_kind: string; // event-store | registry | artifact | da-capture | lock | other
	lock_class: WriteLockClass; // locked = wrapped in acquireRegistryLockSync; bare = not; backend-routed = via engine.backends
	snippet: string;
	dimension: "D3" | "D4"; // D3 = I/O-behind-interface; D4 = concurrency model
}

interface ObservabilityHit {
	file: string;
	line: number;
	source:
		| "Date.now"
		| "new Date"
		| "Math.random"
		| "crypto.randomUUID"
		| "getRandomValues"
		| "performance.now"
		| "toISOString";
	classification: Observability; // §0 observable test result
	on_write_surface: boolean;
	reason: string; // which observable predicate fired, or why decorative
	snippet: string;
	dimension: "D1" | "D2";
}

interface VacuousTestHit {
	file: string;
	line: number;
	pattern: "MB3_TEST_DELAY" | "sleep" | "setTimeout" | "set-size-uniqueness";
	snippet: string;
	dimension: "D8";
}

interface InvariantSurfaceHit {
	file: string;
	surface_kind: string;
	declared_invariant_checkers: string[]; // names of detected checkers near this surface
	has_declared_invariant: boolean;
	dimension: "D7";
}

interface DstFindings {
	schema: "mb3-dst.findings/v1";
	scanned_at: string;
	project_root: string;
	scope_globs: string[];
	exclude_globs: string[];
	files_scanned: number;
	write_surfaces: WriteSurfaceHit[];
	observability: ObservabilityHit[];
	vacuous_tests: VacuousTestHit[];
	invariants: InvariantSurfaceHit[];
}

// ---------------------------------------------------------------------------
// Detector configuration (mechanical only — judgment is in build-audit/LLM).
// ---------------------------------------------------------------------------

const WRITE_SYSCALLS = ["appendFileSync", "readFileSync", "writeFileSync", "renameSync"] as const;

// MB3-specific write-primitive call patterns: high-level write delegates that do not
// call appendFileSync directly but mutate a concurrent write-surface via a delegated call.
// FIX 1: detect these so callers that wrap them in acquireRegistryLockSync can be
// correctly classified LOCKED rather than invisible (no direct syscall = no surface).
// Each pattern string must match a call-site token on the write-delegating line.
const MB3_WRITE_PRIMITIVES: string[] = [
	"appendEvent(", // event-store write (evidence.ts / artifact-ops.ts / write.ts)
	"mutateTextPath(", // section write (sections.ts — wraps withStreamLock internally)
	"appendJsonl(", // JSONL write helper
];

// Path/identifier fragments that mark a CONCURRENT write-surface (the §0 in-scope set).
// A syscall hit only counts as a write-surface finding if the file path OR the line
// references one of these surface markers — otherwise it is a leaf/config read (§0: silent).
const SURFACE_MARKERS: { marker: RegExp; kind: string }[] = [
	{
		marker: /event[-_]?store|\.jsonl|appendJsonl|event[-_]?counter/i,
		kind: "event-store",
	},
	{
		marker: /tasks-registry|registry-lock|acquireRegistryLock/i,
		kind: "registry",
	},
	{ marker: /artifact|backend-filesystem|backend-memory/i, kind: "artifact" },
	{
		marker: /da[-_]?persistence|da[-_]?capture|da[-_]?gate|recordAuthoritativeDaReview/i,
		kind: "da-capture",
	},
	{
		marker: /\.lock(\.json)?|lockfile|lockSync|proper-lockfile/i,
		kind: "lock",
	},
	{
		marker: /base_revision|claim|release|phase[-_]?transition/i,
		kind: "other-write-surface",
	},
];

// §0 OBSERVABLE PREDICATE markers — a time/random value is OBSERVABLE iff its line
// (or nearby window) shows it being (a) asserted in a replay, (b) branched on, or
// (c) fed into a hash/ordering input. Otherwise DECORATIVE (→ PASS, NO finding).
const OBSERVABLE_PREDICATES: { marker: RegExp; reason: string }[] = [
	{
		marker: /\bexpect\b|\btoBe\b|\btoEqual\b|\bassert\b|deepEqual/i,
		reason: "asserted-by-replay (a)",
	},
	{
		marker: /\bif\b\s*\(|\?\s|\bswitch\b|first[-_]?wins|guard|rout(e|ing)/i,
		reason: "branches-control-flow (b)",
	},
	{
		marker:
			/hash|sha256|computeHash|\.sort\(|orderBy|sortKey|sequence|revision|counter|event_id|\bid\b\s*[:=]/i,
		reason: "hash/ordering-input (c)",
	},
];

// Markers that strongly imply a value is DECORATIVE even if on a write-surface file:
// a tmp-name immediately renamed, or a value only interpolated into a log/telemetry string.
const DECORATIVE_MARKERS: { marker: RegExp; reason: string }[] = [
	{
		marker: /\.tmp\b|tmp[-_]?name|renameSync/i,
		reason: "tmp-name immediately renamed (not in output)",
	},
	{
		marker:
			/console\.(log|warn|error)|process\.std(out|err)\.write|logger\.|telemetry|timestamp:\s/i,
		reason: "log/telemetry string (decorative)",
	},
];

const OBSERVABILITY_SOURCES: {
	marker: RegExp;
	source: ObservabilityHit["source"];
	dimension: "D1" | "D2";
}[] = [
	{ marker: /\bDate\.now\s*\(/, source: "Date.now", dimension: "D1" },
	{ marker: /\bnew\s+Date\s*\(/, source: "new Date", dimension: "D1" },
	{
		marker: /\bperformance\.now\s*\(/,
		source: "performance.now",
		dimension: "D1",
	},
	{ marker: /\.toISOString\s*\(/, source: "toISOString", dimension: "D1" },
	{ marker: /\bMath\.random\s*\(/, source: "Math.random", dimension: "D2" },
	{
		marker: /\bcrypto\.randomUUID\s*\(|(?<![.\w])randomUUID\s*\(/,
		source: "crypto.randomUUID",
		dimension: "D2",
	},
	{
		marker: /getRandomValues\s*\(/,
		source: "getRandomValues",
		dimension: "D2",
	},
];

// D8 VACUOUS concurrency-test anti-patterns.
const VACUOUS_PATTERNS: {
	marker: RegExp;
	pattern: VacuousTestHit["pattern"];
}[] = [
	{ marker: /MB3_TEST_\w*DELAY/, pattern: "MB3_TEST_DELAY" },
	{
		marker: /\bsleep\s*\(|syncSleep\s*\(|await\s+new\s+Promise.*setTimeout/i,
		pattern: "sleep",
	},
	{ marker: /\bsetTimeout\s*\(/, pattern: "setTimeout" },
	// F-2 fix: require `new Set(` or `Set(` proximity to avoid matching generic
	// `.size === N` assertions that are not the vacuous uniqueness anti-pattern.
	{
		marker: /new\s+Set\s*\([^)]*\)\.size\s*===|\bSet\s*\([^)]*\)\.size\s*===/,
		pattern: "set-size-uniqueness",
	},
];

// D7 declared-invariant checker names (presence near a write-surface = instrumented).
const INVARIANT_CHECKERS: RegExp[] = [
	/base_revision.*(contiguous|dense|unique|\.sort\()/i,
	/event[-_]?counter.*(monoton|strictly|Set\([^)]*\)\.size)/i,
	/da_reviewed.*(uniqu|exactly\s+one|per\s+gate)/i,
	/recordAuthoritativeDaReviewAtomic/i,
	/claim.*(exclusiv|<=\s*1|at most one)/i,
	/computeHashChain|hash[-_]?chain.*integrity/i,
	/INV-\d+/,
];

// Hard-skip directories at walk time.
const HARD_SKIP_DIRS = new Set([
	".git",
	"node_modules",
	"dist",
	"build",
	".next",
	".nuxt",
	".cache",
	"coverage",
	".zig-cache",
	"zig-out",
]);

const DEFAULT_SCOPE = ["**/*.ts"];
const DEFAULT_EXCLUDE = ["**/*.d.ts"];

// ---------------------------------------------------------------------------
// arg parsing
// ---------------------------------------------------------------------------

function parseArgs(argv: string[]): Record<string, string> {
	const out: Record<string, string> = {};
	for (let i = 0; i < argv.length; i++) {
		const a = argv[i];
		if (a.startsWith("--")) {
			const key = a.slice(2);
			out[key] = argv[++i] ?? "";
		}
	}
	return out;
}

function parseJsonArray(value: string | undefined, fallback: string[]): string[] {
	if (!value) return fallback;
	try {
		const parsed = JSON.parse(value);
		if (!Array.isArray(parsed)) throw new Error("not an array");
		return parsed.map(String);
	} catch (err) {
		fail(2, `invalid --json-array argument: ${value} (${(err as Error).message})`);
	}
}

function fail(code: number, msg: string): never {
	process.stderr.write(`scan-surfaces: ${msg}\n`);
	process.exit(code);
}

// ---------------------------------------------------------------------------
// glob matcher (minimal — same shape as scan-codebase.ts)
// ---------------------------------------------------------------------------

function globToRegex(glob: string): RegExp {
	const escaped = glob
		.replace(/[.+^$()|[\]{}]/g, "\\$&")
		.replace(/\*\*\//g, "@@DOUBLESTAR_SLASH@@")
		.replace(/\*\*/g, "@@DOUBLESTAR@@")
		.replace(/\*/g, "[^/]*")
		.replace(/\?/g, "[^/]")
		.replace(/@@DOUBLESTAR_SLASH@@/g, "(?:.*/)?")
		.replace(/@@DOUBLESTAR@@/g, ".*");
	return new RegExp(`^${escaped}$`);
}

function matchesAnyGlob(relPath: string, globs: string[]): boolean {
	if (globs.length === 0) return false;
	return globs.some((g) => globToRegex(g).test(relPath));
}

// ---------------------------------------------------------------------------
// file walker
// ---------------------------------------------------------------------------

function* walk(dir: string, root: string): Generator<string> {
	let entries: string[];
	try {
		entries = readdirSync(dir);
	} catch {
		return;
	}
	for (const name of entries) {
		if (HARD_SKIP_DIRS.has(name)) continue;
		const full = join(dir, name);
		let stat: ReturnType<typeof statSync>;
		try {
			stat = statSync(full);
		} catch {
			continue;
		}
		if (stat.isDirectory()) {
			yield* walk(full, root);
		} else if (stat.isFile()) {
			yield relative(root, full);
		}
	}
}

// ---------------------------------------------------------------------------
// §0 observable classifier — the anti-slop guard, encoded in the scanner.
// A time/random hit is OBSERVABLE only if its line OR a small surrounding window
// shows an observable predicate AND it is not clearly decorative.
// ---------------------------------------------------------------------------

function classifyObservability(
	lines: string[],
	idx: number,
): { classification: Observability; reason: string } {
	const lo = Math.max(0, idx - 2);
	const hi = Math.min(lines.length - 1, idx + 2);
	const windowText = lines.slice(lo, hi + 1).join("\n");

	// Decorative override first: tmp-name renamed, or pure log/telemetry string.
	for (const { marker, reason } of DECORATIVE_MARKERS) {
		if (marker.test(windowText)) {
			return { classification: "decorative", reason };
		}
	}
	// Observable if any observable predicate fires in the window.
	for (const { marker, reason } of OBSERVABLE_PREDICATES) {
		if (marker.test(windowText)) {
			return { classification: "observable", reason };
		}
	}
	// Written but provably-never-read in the local window → decorative (§0 PASS).
	return {
		classification: "decorative",
		reason: "written but no observable predicate in local window (§0: PASS)",
	};
}

// FUNCTION_BOUNDARY_RE: matches a line that opens a new top-level or exported function/method.
// Used as a stopping condition when scanning upward for a dominating lock — if we cross
// a function boundary before finding the lock, the lock is in a DIFFERENT function.
const FUNCTION_BOUNDARY_RE =
	/^\s*(export\s+|module\.exports|public\s+|private\s+|protected\s+)?(async\s+)?function\b|^\s*(export\s+)?(const|let|var)\s+\w+\s*[:=]\s*(async\s+)?(\([^)]*\)|function)/;

// Scan upward from `idx` for a lock dominating the write — scans up to MAX_SCAN_DEPTH
// lines, stopping early when a top-level function-boundary line is encountered (meaning
// we've left the enclosing function). Returns the upward scan text above the syscall.
//
// Strategy: we track brace depth as we scan upward. When depth drops to -1 or below
// (we've crossed a block opener), we reset depth to 0 (we're now scanning the outer
// block) and continue — the ISS-2559 pattern has acquireRegistryLockSync OUTSIDE the
// try{} block but INSIDE the same function. We stop only when we hit a top-level
// function boundary line (export/const/let declaration pattern), which signals we've
// exited the enclosing function entirely.
const MAX_DOMINATION_SCAN_DEPTH = 300; // covers functions up to ~300 lines (ample for MB3)

function scanUpwardForLock(lines: string[], idx: number): string {
	const upwardLines: string[] = [];
	let depth = 0;
	for (let i = idx - 1; i >= 0 && idx - i <= MAX_DOMINATION_SCAN_DEPTH; i--) {
		const l = lines[i];
		// Check for a function-boundary line at current depth level.
		// A top-level `export` or `const/let/var X = function/async` signals we've
		// reached the outer scope (a new function declaration) — stop and include the line.
		if (FUNCTION_BOUNDARY_RE.test(l)) {
			upwardLines.push(l);
			break;
		}
		// Brace depth tracking: `}` going upward = entering an inner scope (depth++);
		// `{` going upward = crossing a block opener back to outer scope (depth--).
		// When depth drops below 0, we've crossed a block boundary; reset to 0 and
		// continue scanning (the ISS-2559 lock is OUTSIDE the try{} that contained
		// the write call, so we must continue past the try{ opener to find it).
		for (const ch of l) {
			if (ch === "}") depth++;
			else if (ch === "{") {
				depth--;
				if (depth < 0) depth = 0; // reset: continue scanning in the outer block
			}
		}
		upwardLines.push(l);
	}
	return upwardLines.join("\n");
}

// LOCK_DOMINATION_RE: matches any call that acquires a registry-level lock
// before the write — acquireRegistryLockSync, withRegistryLock, withStreamLock,
// lockSync (proper-lockfile), or _registryLockDepth increment.
const LOCK_DOMINATION_RE =
	/acquireRegistryLockSync|withRegistryLock|withStreamLock|lockSync\s*\(|_registryLockDepth/;
// BACKEND_ROUTE_RE: matches write routing through the in-memory backend interface
// (engine.backends, StorageBackend, EventLogBackend) — these bypass the raw lock.
const BACKEND_ROUTE_RE =
	/engine\.backends|StorageBackend|EventLogBackend\.|backend\.(append|read|write)/i;

function classifyWriteSurface(
	file: string,
	line: string,
	lines: string[],
	idx: number,
): { kind: string; lockClass: WriteLockClass } | null {
	// Must reference a concurrent write-surface marker on the path OR the line OR window.
	const lo = Math.max(0, idx - 3);
	const hi = Math.min(lines.length - 1, idx + 3);
	const windowText = lines.slice(lo, hi + 1).join("\n");
	const probe = `${file}\n${windowText}`;
	let kind: string | null = null;
	for (const { marker, kind: k } of SURFACE_MARKERS) {
		if (marker.test(probe)) {
			kind = k;
			break;
		}
	}
	if (!kind) return null; // §0: not a write-surface → silent.

	// Lock classification — priority: locked (acquireRegistryLockSync) > backend-routed > bare.
	//
	// FIX: check `locked` BEFORE `backend-routed` so that a syscall inside
	// acquireRegistryLockSync/withRegistryLock is not misclassified when engine.backends
	// also appears nearby (e.g. jsonl.ts:94 is within a lock block even though the
	// engine.backends fast-path is 11 lines above).
	//
	// Step 1 — tight window (±12 lines) for adjacent lock calls.
	let lockClass: WriteLockClass = "bare";
	const wideLo = Math.max(0, idx - 12);
	const wideHi = Math.min(lines.length - 1, idx + 12);
	const wideWindow = lines.slice(wideLo, wideHi + 1).join("\n");

	if (LOCK_DOMINATION_RE.test(wideWindow)) {
		lockClass = "locked";
	} else if (BACKEND_ROUTE_RE.test(wideWindow)) {
		lockClass = "backend-routed";
	} else {
		// Step 2 — function-scope domination check: scan upward from the syscall to the
		// enclosing function boundary. If acquireRegistryLockSync appears above the
		// syscall within the same function scope, it DOMINATES the write (ISS-2559 pattern:
		// lock acquired tens of lines above the appendEvent/appendFileSync call it protects).
		const upwardText = scanUpwardForLock(lines, idx);
		if (LOCK_DOMINATION_RE.test(upwardText)) {
			lockClass = "locked";
		} else if (BACKEND_ROUTE_RE.test(upwardText)) {
			lockClass = "backend-routed";
		}
	}

	return { kind, lockClass };
}

// ---------------------------------------------------------------------------
// main
// ---------------------------------------------------------------------------

function main(): void {
	const args = parseArgs(process.argv.slice(2));
	const projectRoot = args["project-root"];
	const output = args.output;
	if (!projectRoot || !output) {
		fail(2, "required args: --project-root --output");
	}

	const explicitScope = args["scope-globs"] !== undefined && args["scope-globs"] !== "";
	const scopeGlobs = parseJsonArray(args["scope-globs"], DEFAULT_SCOPE);
	const excludeGlobs = parseJsonArray(args["exclude-globs"], DEFAULT_EXCLUDE);

	const absRoot = resolve(projectRoot);
	try {
		if (!statSync(absRoot).isDirectory()) fail(2, `project-root not a directory: ${absRoot}`);
	} catch (err) {
		fail(2, `project-root unreadable: ${absRoot} (${(err as Error).message})`);
	}

	// Collect files in scope. The test-quality (D8) pass DOES read *.test.ts even
	// if the default exclude would drop them — vacuous concurrency tests live there.
	const codeFiles: string[] = [];
	const testFiles: string[] = [];
	for (const f of walk(absRoot, absRoot)) {
		const isTest = /\.test\.ts$|\.spec\.ts$|__tests__\//.test(f);
		if (isTest) {
			// Tests feed the D8 pass and are scanned past the default exclude — BUT an
			// EXPLICIT operator --scope-globs is authoritative and tests must honor it
			// too (otherwise an empty scope would never fail-loud). With the DEFAULT
			// scope, all *.ts tests are in (that is where vacuous concurrency tests live).
			if (explicitScope ? matchesAnyGlob(f, scopeGlobs) : f.endsWith(".ts")) testFiles.push(f);
			continue;
		}
		if (excludeGlobs.length > 0 && matchesAnyGlob(f, excludeGlobs)) continue;
		if (scopeGlobs.length > 0 && !matchesAnyGlob(f, scopeGlobs)) continue;
		codeFiles.push(f);
	}

	if (codeFiles.length === 0 && testFiles.length === 0) {
		fail(4, "no files matched scope/exclude filters");
	}

	process.stderr.write(
		`scan-surfaces: scope_globs=${JSON.stringify(scopeGlobs)} exclude_globs=${JSON.stringify(excludeGlobs)}; ` +
			`${codeFiles.length} code files, ${testFiles.length} test files.\n`,
	);

	const writeSurfaces: WriteSurfaceHit[] = [];
	const observability: ObservabilityHit[] = [];
	const invariantsByFile = new Map<string, InvariantSurfaceHit>();

	// Pass 1 (D3/D4 write-surface) + Pass 2 (D1/D2/D6 observability) + Pass 4 (D7 invariant)
	// over code files.
	for (const rel of codeFiles.slice().sort()) {
		let content: string;
		try {
			content = readFileSync(join(absRoot, rel), "utf8");
		} catch {
			continue;
		}
		const lines = content.split("\n");

		// Track detected invariant checkers in this file (Pass 4 prelude).
		const declaredCheckers: string[] = [];
		for (const re of INVARIANT_CHECKERS) {
			const m = content.match(re);
			if (m) declaredCheckers.push(m[0].slice(0, 80));
		}

		let fileSurfaceKind: string | null = null;

		for (let i = 0; i < lines.length; i++) {
			const line = lines[i];
			if (FULL_LINE_COMMENT.test(line)) continue;

			// Pass 1 — write-surface syscalls.
			for (const sys of WRITE_SYSCALLS) {
				if (line.includes(sys + "(")) {
					const cls = classifyWriteSurface(rel, line, lines, i);
					if (cls) {
						fileSurfaceKind = fileSurfaceKind ?? cls.kind;
						writeSurfaces.push({
							file: rel,
							line: i + 1,
							syscall: sys,
							surface_kind: cls.kind,
							lock_class: cls.lockClass,
							snippet: line.trim().slice(0, 160),
							dimension: cls.lockClass === "bare" ? "D4" : "D3",
						});
					}
				}
			}

			// Pass 1b — MB3-specific write primitives (appendEvent, mutateTextPath, appendJsonl).
			// FIX 1: callers that wrap these delegates in acquireRegistryLockSync are otherwise
			// invisible (no direct syscall) but ARE write-surfaces. Detect the call site and
			// apply the same function-scope domination lock check so evidence.ts/sections.ts/
			// artifact-ops.ts wrapping appendEvent inside acquireRegistryLockSync are correctly
			// classified LOCKED rather than absent.
			// Skip function declaration lines (e.g. `export function appendJsonl(`) — we
			// want CALL sites, not the function's own definition.
			const IS_FUNC_DECL = /\bfunction\s+\w+\s*\(|^\s*(export\s+)?(async\s+)?function\b/;
			for (const prim of MB3_WRITE_PRIMITIVES) {
				if (line.includes(prim) && !IS_FUNC_DECL.test(line)) {
					const cls = classifyWriteSurface(rel, line, lines, i);
					if (cls) {
						fileSurfaceKind = fileSurfaceKind ?? cls.kind;
						// Use the primitive name (without trailing '(') as the syscall label.
						const primName = prim.slice(0, -1) as "appendEvent" | "mutateTextPath" | "appendJsonl";
						writeSurfaces.push({
							file: rel,
							line: i + 1,
							syscall: primName,
							surface_kind: cls.kind,
							lock_class: cls.lockClass,
							snippet: line.trim().slice(0, 160),
							dimension: cls.lockClass === "bare" ? "D4" : "D3",
						});
					}
				}
			}

			// Pass 2 — observability sources with §0 classifier.
			for (const { marker, source, dimension } of OBSERVABILITY_SOURCES) {
				if (marker.test(line)) {
					const { classification, reason } = classifyObservability(lines, i);
					// §0: only EMIT a finding when observable AND on a write-surface file.
					// Decorative hits are recorded with classification='decorative' so the
					// report can show "PASS, not a finding" — build-audit drops them from DRS.
					const onWriteSurface =
						SURFACE_MARKERS.some((sm) => sm.marker.test(`${rel}\n${line}`)) ||
						fileSurfaceKind !== null;
					observability.push({
						file: rel,
						line: i + 1,
						source,
						classification,
						on_write_surface: onWriteSurface,
						reason,
						snippet: line.trim().slice(0, 160),
						dimension,
					});
				}
			}
		}

		// Pass 4 — invariant instrumentation for this file (only meaningful if it is a write-surface file).
		if (fileSurfaceKind) {
			invariantsByFile.set(rel, {
				file: rel,
				surface_kind: fileSurfaceKind,
				declared_invariant_checkers: declaredCheckers,
				has_declared_invariant: declaredCheckers.length > 0,
				dimension: "D7",
			});
		}
	}

	// Pass 3 (D8 test-quality) over test files.
	const vacuousTests: VacuousTestHit[] = [];
	for (const rel of testFiles.slice().sort()) {
		let content: string;
		try {
			content = readFileSync(join(absRoot, rel), "utf8");
		} catch {
			continue;
		}
		// Only flag vacuous patterns in tests that LOOK like concurrency tests
		// (mention concurrent writers / race / interleave / multi-process) — a plain
		// setTimeout in a UI test is not a DST concern (§0: not a write-surface).
		const isConcurrencyTest =
			/concurren|\brace\b|interleav|multi[-_]?process|parallel\s+writ|spawn/i.test(content);
		if (!isConcurrencyTest) continue;
		const lines = content.split("\n");
		for (let i = 0; i < lines.length; i++) {
			const line = lines[i];
			if (FULL_LINE_COMMENT.test(line)) continue;
			for (const { marker, pattern } of VACUOUS_PATTERNS) {
				if (marker.test(line)) {
					vacuousTests.push({
						file: rel,
						line: i + 1,
						pattern,
						snippet: line.trim().slice(0, 160),
						dimension: "D8",
					});
				}
			}
		}
	}

	const result: DstFindings = {
		schema: "mb3-dst.findings/v1",
		scanned_at: new Date().toISOString(),
		project_root: absRoot,
		scope_globs: scopeGlobs,
		exclude_globs: excludeGlobs,
		files_scanned: codeFiles.length + testFiles.length,
		write_surfaces: writeSurfaces,
		observability,
		vacuous_tests: vacuousTests,
		invariants: Array.from(invariantsByFile.values()).sort((a, b) => a.file.localeCompare(b.file)),
	};

	try {
		writeFileSync(output, JSON.stringify(result, null, 2) + "\n", "utf8");
	} catch (err) {
		fail(6, `cannot write output: ${output} (${(err as Error).message})`);
	}

	// Best-effort evidence trail next to --output.
	const evidencePath = join(dirname(resolve(output)), "DstAuditReport.evidence.jsonl");
	const evidenceRow = {
		step: "scan-surfaces",
		started_at: result.scanned_at,
		finished_at: new Date().toISOString(),
		inputs: {
			project_root: absRoot,
			scope_globs: scopeGlobs,
			exclude_globs: excludeGlobs,
		},
		outputs: {
			findings_path: resolve(output),
			files_scanned: result.files_scanned,
			write_surfaces: writeSurfaces.length,
			observable_hits: observability.filter(
				(o) => o.classification === "observable" && o.on_write_surface,
			).length,
			decorative_hits: observability.filter((o) => o.classification === "decorative").length,
			vacuous_tests: vacuousTests.length,
			uninstrumented_surfaces: result.invariants.filter((iv) => !iv.has_declared_invariant).length,
		},
		exit_status: 0,
	};
	try {
		appendFileSync(evidencePath, JSON.stringify(evidenceRow) + "\n", "utf8");
	} catch {
		// best-effort
	}

	const bareSurfaces = writeSurfaces.filter((w) => w.lock_class === "bare").length;
	process.stdout.write(
		`scan-surfaces: scanned ${result.files_scanned} files; ${writeSurfaces.length} write-surfaces found ` +
			`(${bareSurfaces} bare/unlocked); ${observability.filter((o) => o.classification === "observable" && o.on_write_surface).length} observable nondeterministic reads on write-surfaces; ` +
			`${vacuousTests.length} vacuous concurrency-test patterns; ${result.invariants.filter((iv) => !iv.has_declared_invariant).length} uninstrumented write-surfaces.\n`,
	);
}

const FULL_LINE_COMMENT = /^\s*\/\//;

main();
