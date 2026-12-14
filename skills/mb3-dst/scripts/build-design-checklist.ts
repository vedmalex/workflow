#!/usr/bin/env bun
/**
 * build-design-checklist.ts — mb3-dst DESIGN mode.
 *
 * Reads a planned feature spec (tech_spec / plan / creative artifact), identifies
 * the write-surfaces the feature will touch (via the §0 surface markers + any
 * paths the spec references), walks D1-D8 "design it in from the start", and emits
 * a DstDesignChecklist.md — a per-seam pre-implementation checklist plus an
 * invariant-declaration template.
 *
 * DESIGN output is markdown-only (no JSON envelope), mirroring version-lens's
 * MigrationBrief.md companion. It emits complexity_class / seam obligations, NEVER
 * a DA verdict or an MB3 T-tier, and runs NO simulation.
 *
 * Usage:
 *   bun build-design-checklist.ts \
 *     --feature-spec <path> \
 *     --project-root <path> \
 *     [--scope-globs '["..."]'] \
 *     [--target-posture DST-READY] \
 *     --output <path-to-DstDesignChecklist.md>
 *
 * Exit codes:
 *   0  OK
 *   2  Invalid arguments
 *   3  feature-spec missing/unreadable
 *   6  Unexpected I/O error
 */

import { appendFileSync, readFileSync, writeFileSync, statSync } from "node:fs";
import { dirname, join, resolve } from "node:path";

interface TouchedSurface {
	kind: string;
	evidence: string; // the spec phrase / path that implied this surface
}

// The §0 concurrent write-surface set (same markers as the scanner).
const SURFACE_MARKERS: { marker: RegExp; kind: string }[] = [
	{
		marker: /event[-_ ]?store|append[-_ ]?only|\.jsonl|appendJsonl|event[-_ ]?counter/i,
		kind: "event-store",
	},
	{
		marker: /tasks?[-_ ]?registry|registry[-_ ]?lock|acquireRegistryLock/i,
		kind: "registry",
	},
	{
		marker: /artifact|backend[-_ ]?filesystem|per[-_ ]?artifact/i,
		kind: "artifact",
	},
	{
		marker: /da[-_ ]?persistence|da[-_ ]?capture|da[-_ ]?gate|da[-_ ]?review/i,
		kind: "da-capture",
	},
	{
		marker: /\block(file)?\b|lockSync|proper-lockfile|cross[-_ ]?process/i,
		kind: "lock",
	},
	{
		marker: /base_revision|\bclaim\b|\brelease\b|phase[-_ ]?transition/i,
		kind: "concurrency-protocol",
	},
];

const D_DIMENSIONS: { id: string; title: string; obligation: string }[] = [
	{
		id: "D1",
		title: "TIME",
		obligation:
			"Route every OBSERVABLE time-read (one that is asserted in a replay, branches control-flow, or enters a hash/ordering input) through a single injectable `now()` reading `engine.clock`; for a new parameter use `now?: () => string` defaulting to the real clock. Decorative ts (log strings, telemetry) needs NO seam (§0).",
	},
	{
		id: "D2",
		title: "RANDOM / ID",
		obligation:
			"Every OBSERVABLE random/uuid/id through a seedable source; for ids use a seeded monotonic counter (cross-process-locked), NOT `Math.random`. A tmp-name immediately `renameSync`-d is benign — exempt. Reference design: `allocateEventId` (`event-id.ts`).",
	},
	{
		id: "D3",
		title: "I/O BEHIND INTERFACE",
		obligation:
			"Route persistence through `engine.backends` (mockable `Mb3BackendSet`) OR, for a hook-process path, wrap the `appendFileSync` in `acquireRegistryLockSync(backingPath)` as `jsonl.ts` does. NEVER a bare syscall on a concurrent write-surface. NOTE: the in-memory `LockBackend.acquire(key,owner,ttl)` is a DIFFERENT interface from the production `acquireRegistryLockSync(path)` — routing data through the memory backend does NOT auto-cover the cross-process lock.",
	},
	{
		id: "D4",
		title: "CONCURRENCY MODEL",
		obligation:
			"Prefer routing writes to the single-writer daemon so cross-process contention never arises. If a genuine cross-process lock is unavoidable, design an INJECTABLE lock abstraction so `acquireRegistryLockSync` can be swapped for a cooperative yield-point stub under a test scheduler. Engine is `@vedmalex/statemachine` (NOT XState); transitions are single-threaded.",
	},
	{
		id: "D5",
		title: "ORDER DETERMINISM",
		obligation:
			"`.sort()` every `readdirSync`/glob/listing on a hash/fold/first-wins path by a UNIQUE STABLE key (`event_id` / `base_revision` / `source_sequence`), NOT a tie-prone `ts`. Use `Map`/`Set` only for membership/insertion-order, never for significant ordering.",
	},
	{
		id: "D6",
		title: "REPLAYABILITY",
		obligation:
			"Make the write a pure function of (injected clock, injected PRNG, in-memory store, op-stream) — pattern: `decideDaCapture` passes all gate state via argument and performs NO I/O. Provide a reset-hook for any unavoidable module-global; pin all behavior-gating env-vars (`MB3_GIT_MODE`, `MB3_DAEMON_MODE`) in the sim fixture.",
	},
	{
		id: "D7",
		title: "INVARIANT DECLARABILITY",
		obligation:
			"Declare the correctness predicate UP FRONT as a one-line checker over the store (e.g. `base_revision` dense/contiguous/unique; event-counter strictly monotonic; `da_reviewed` clears exactly once per gate-step; claim exclusivity ≤1; hash-chain integrity). FAIL-STOP (block/throw) on violation, or surface an observable error-counter — NEVER log-and-continue / silent malformed-line skip. Encode the fail-CLOSED (pre-tool) vs fail-OPEN-to-witness (DA-capture) asymmetry deliberately.",
	},
	{
		id: "D8",
		title: "FAULT-SURFACE",
		obligation:
			"Enumerate the faults that could break the invariant — crash mid-write, lock-timeout/ELOCKED, torn write (>4KB O_APPEND interleave), event reorder, lock-steal, daemon restart mid-request — and give EACH an injectable seam (backend boundary owns the write, so the harness can inject torn/partial). Do NOT ship a probabilistic-only (`sleep`/`setTimeout`/`MB3_TEST_*_DELAY`) race test — that is the VACUOUS anti-pattern; use a scheduler yield-point instead.",
	},
];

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
	process.stderr.write(`build-design-checklist: ${msg}\n`);
	process.exit(code);
}

function main(): void {
	const args = parseArgs(process.argv.slice(2));
	const specPath = args["feature-spec"];
	const projectRoot = args["project-root"];
	const output = args.output;
	const scopeGlobs = parseJsonArray(args["scope-globs"], []);
	const targetPosture = args["target-posture"] ?? "DST-READY";

	if (!specPath || !projectRoot || !output) {
		fail(2, "required args: --feature-spec --project-root --output");
	}

	let specText: string;
	try {
		if (!statSync(specPath).isFile()) fail(3, `feature-spec not a file: ${specPath}`);
		specText = readFileSync(specPath, "utf8");
	} catch (err) {
		fail(3, `cannot read feature-spec: ${specPath} (${(err as Error).message})`);
	}

	// Identify touched write-surfaces from the spec (§0 boundary check).
	// F-5 note: detection is presence-only (first match per surface kind) — a spec
	// mentioning event-store in two distinct contexts still produces one checklist
	// section for that kind. This is intentional: DESIGN mode produces one
	// D1-D8 walkthrough PER SURFACE KIND, not per mention. The evidence phrase
	// captures the context of the first mention; the operator reviews the full spec.
	const touched: TouchedSurface[] = [];
	const seen = new Set<string>();
	for (const { marker, kind } of SURFACE_MARKERS) {
		const m = specText.match(marker);
		if (m && !seen.has(kind)) {
			seen.add(kind);
			// capture a short evidence phrase around the match
			const idx = specText.indexOf(m[0]);
			const ev = specText
				.slice(Math.max(0, idx - 40), idx + 60)
				.replace(/\s+/g, " ")
				.trim();
			touched.push({ kind, evidence: ev });
		}
	}

	const md = renderChecklist(specPath, projectRoot, scopeGlobs, targetPosture, touched);
	try {
		writeFileSync(output, md, "utf8");
	} catch (err) {
		fail(6, `cannot write output: ${output} (${(err as Error).message})`);
	}

	const evidencePath = join(dirname(resolve(output)), "DstDesignChecklist.evidence.jsonl");
	const evidenceRow = {
		step: "build-design-checklist",
		started_at: new Date().toISOString(),
		finished_at: new Date().toISOString(),
		inputs: {
			feature_spec: resolve(specPath),
			project_root: resolve(projectRoot),
			target_posture: targetPosture,
		},
		outputs: {
			checklist_path: resolve(output),
			touched_surfaces: touched.map((t) => t.kind),
		},
		exit_status: 0,
	};
	try {
		appendFileSync(evidencePath, JSON.stringify(evidenceRow) + "\n", "utf8");
	} catch {
		// best-effort
	}

	process.stdout.write(
		`build-design-checklist: wrote ${output} — ${touched.length} touched write-surface(s): ${touched.map((t) => t.kind).join(", ") || "(none — §0: lens is silent)"}\n`,
	);
}

function renderChecklist(
	specPath: string,
	projectRoot: string,
	scopeGlobs: string[],
	targetPosture: string,
	touched: TouchedSurface[],
): string {
	const lines: string[] = [];
	lines.push(`# DST Design Checklist`);
	lines.push("");
	lines.push(
		`> Advisory pre-implementation checklist — designs a feature DST-aware FROM THE START.`,
	);
	lines.push(
		`> Emits seam obligations + complexity_class — NOT a DA verdict, NOT an MB3 T-tier. Runs NO simulation.`,
	);
	lines.push(`> Rubric SoT: \`.llm-wiki/pages/mb3-dst-architectural-review-lens.md\`.`);
	lines.push("");
	lines.push(`- **feature_spec**: \`${specPath}\``);
	lines.push(`- **project_root**: \`${projectRoot}\``);
	lines.push(`- **target_posture**: ${targetPosture}`);
	if (scopeGlobs.length > 0)
		lines.push(`- **scope_globs**: ${scopeGlobs.map((g) => `\`${g}\``).join(", ")}`);
	lines.push("");

	lines.push("## §0 boundary check — touched write-surfaces");
	lines.push("");
	if (touched.length === 0) {
		lines.push(
			"**No concurrent write-surface detected in this spec.** Per §0, the DST lens is SILENT on",
		);
		lines.push(
			"non-write-surface designs (decorative time/random, leaf config reads). There is no DST",
		);
		lines.push(
			"seam obligation for this feature. If the spec DOES touch the event-store / registry / artifact /",
		);
		lines.push(
			"da-capture / lock / claim-release / phase-transition paths but the markers did not fire, pass an",
		);
		lines.push("explicit `--scope-globs` or annotate the spec, then re-run.");
		lines.push("");
		return lines.join("\n") + "\n";
	}
	lines.push(
		"This feature touches the following concurrent write-surface(s) — each is in DST scope:",
	);
	lines.push("");
	lines.push("| Write-surface | Evidence from spec |");
	lines.push("|---|---|");
	for (const t of touched) {
		lines.push(`| **${t.kind}** | …${t.evidence.replace(/\|/g, "\\|")}… |`);
	}
	lines.push("");

	lines.push('## Per-surface D1-D8 "design it in from the start" obligations');
	lines.push("");
	for (const t of touched) {
		lines.push(`### Write-surface: \`${t.kind}\``);
		lines.push("");
		for (const d of D_DIMENSIONS) {
			lines.push(`- [ ] **${d.id} — ${d.title}**: ${d.obligation}`);
		}
		lines.push("");
	}

	lines.push("## Invariant-declaration template (fill ONE per touched write-surface — D7)");
	lines.push("");
	lines.push("```ts");
	lines.push("/**");
	lines.push(" * INVARIANT for <write-surface>: <one-sentence correctness statement>.");
	lines.push(
		" * Observable predicate (§0): this value is read-by-assert / branched-on / hash-or-ordering-input.",
	);
	lines.push(
		" * Fail mode: fail-CLOSED (pre-tool) | fail-OPEN-to-witness (DA-capture) — pick deliberately.",
	);
	lines.push(" */");
	lines.push("export function check<Surface>Invariant(store: ReadonlyStore): InvariantResult {");
	lines.push("  // e.g. base_revision dense+contiguous+unique:");
	lines.push("  //   const revs = store.events.map(e => e.base_revision).sort((a,b)=>a-b);");
	lines.push(
		"  //   return revs.every((r,i) => r === i) ? ok() : violation(`base_revision not contiguous: ${revs}`);",
	);
	lines.push(
		"  // NEVER: silent skip of a malformed line — surface an observable error-counter or fail-stop.",
	);
	lines.push("}");
	lines.push("```");
	lines.push("");

	lines.push(
		"## Fault-enumeration template (D8 — list per touched write-surface, give each an injectable seam)",
	);
	lines.push("");
	lines.push("| Fault | Breaks invariant? | Injectable seam (NOT a probabilistic sleep test) |");
	lines.push("|---|---|---|");
	lines.push("| crash mid-write | | backend boundary owns the write → inject partial write |");
	lines.push("| lock-timeout / ELOCKED | | injectable lock stub returns timeout |");
	lines.push("| torn write (>4KB O_APPEND) | | backend boundary injects byte-interleaved append |");
	lines.push("| event reorder | | scheduler yield-point reorders two writers |");
	lines.push("| lock-steal (stale reclaim) | | injectable lock stub steals the lock |");
	lines.push(
		"| daemon restart mid-request | | harness restarts the in-memory engine between ops |",
	);
	lines.push("");

	lines.push("## complexity_class hint");
	lines.push("");
	const cc =
		touched.length > 1 ? (touched.length > 2 ? "CROSS_SUBSYSTEM" : "MULTI_FILE") : "STANDALONE";
	lines.push(
		`- This feature touches ${touched.length} write-surface(s) → suggested \`complexity_class\`: **${cc}**.`,
	);
	lines.push(
		`- NOTE: \`complexity_class\` is the skill-local vocabulary. MB3 T-tier is assigned downstream by the operator / \`mb3-prd\` / \`mb3-orchestration-intake\`.`,
	);
	lines.push("");

	lines.push("---");
	lines.push("");
	lines.push(
		"_Generated by `mb3-dst` (DESIGN mode). Walk the D1-D8 obligations BEFORE implementation so the " +
			"feature ships DST-ready rather than accruing seam-debt. Seam implementation is `mb3-implementer`'s job; " +
			"this lens never edits code. For per-diff guarding use the CD-62 cross-lens in `mb3-architect`/`mb3-critic`._",
	);
	return lines.join("\n") + "\n";
}

main();
