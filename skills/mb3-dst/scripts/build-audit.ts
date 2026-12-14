#!/usr/bin/env bun
/**
 * build-audit.ts — mb3-dst AUDIT report composer.
 *
 * Reads the dst-findings.json inventory (from scan-surfaces.ts) and composes a
 * DstAuditReport (envelope schema `mb3-dst.audit/v1`) + a human-readable .md,
 * plus an evidence row. The DRS / D1-D8 per-surface verdict is derived
 * mechanically from the inventory per the rubric DRS formula; an operator/LLM may
 * refine borderline surface classifications before publishing.
 *
 * The envelope is defined as an inline TS interface with a literal `schema`
 * discriminator. There is NO standalone JSON-schema file and NO runtime validator
 * — advisory lenses do not gate, so they skip the schema-file + validator
 * machinery (unlike the DA-gate envelope, which gates and has both).
 *
 * Boundary disciplines enforced by construction:
 *   - emits complexity_class on backlog/proposals, NEVER an MB3 `tier`.
 *   - emits per-surface `drs` + `overall_drs`, NEVER a DA verdict.
 *   - NO top-level verdict / PROCEED / REVISE / BLOCK field anywhere.
 *   - for_human_review: true baked in.
 *
 * Usage:
 *   bun build-audit.ts \
 *     --findings <path-to-dst-findings.json> \
 *     --project-root <path> \
 *     [--target-posture DST-PARTIAL] \
 *     --task-id <TASK-XXX> \
 *     --output <path-to-DstAuditReport.json>
 *
 * Exit codes:
 *   0  OK
 *   2  Invalid arguments
 *   3  Findings file missing/unreadable
 *   6  Unexpected I/O error
 */

import { appendFileSync, readFileSync, writeFileSync } from "node:fs";
import { createHash } from "node:crypto";
import { dirname, join, resolve } from "node:path";

// ---------------------------------------------------------------------------
// Inventory shape (mirror of scan-surfaces.ts output).
// ---------------------------------------------------------------------------

type Verdict = "PASS" | "WARN" | "FAIL";
type SurfaceVerdict = "DST-READY" | "NEEDS-SEAM" | "NON-SIMULATABLE";
type Severity = "CRITICAL" | "HIGH" | "MEDIUM" | "LOW";
type ComplexityClass = "STANDALONE" | "MULTI_FILE" | "CROSS_SUBSYSTEM" | "ARCHITECTURAL";

interface WriteSurfaceHit {
	file: string;
	line: number;
	syscall: string;
	surface_kind: string;
	lock_class: "locked" | "bare" | "backend-routed";
	snippet: string;
	dimension: "D3" | "D4";
}
interface ObservabilityHit {
	file: string;
	line: number;
	source: string;
	classification: "observable" | "decorative";
	on_write_surface: boolean;
	reason: string;
	snippet: string;
	dimension: "D1" | "D2";
}
interface VacuousTestHit {
	file: string;
	line: number;
	pattern: string;
	snippet: string;
	dimension: "D8";
}
interface InvariantSurfaceHit {
	file: string;
	surface_kind: string;
	declared_invariant_checkers: string[];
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
// Envelope shape — `mb3-dst.audit/v1`. Literal `schema` discriminator.
// ---------------------------------------------------------------------------

interface DstFinding {
	dimension: string; // D1..D8
	severity: Severity;
	description: string;
	cheapest_seam: string;
}
interface DstSurface {
	id: string;
	subsystem: string;
	path: string;
	verdict: SurfaceVerdict;
	drs: number;
	dimensions: Record<"D1" | "D2" | "D3" | "D4" | "D5" | "D6" | "D7" | "D8", Verdict>;
	findings: DstFinding[];
}
interface SeamDebtItem {
	title: string;
	surface_ids: string[];
	effort: "low" | "medium" | "high";
	impact: "low" | "medium" | "high";
	complexity_class: ComplexityClass;
}
interface TaskProposal {
	title: string;
	scope_globs: string[];
	covers_surface_ids: string[];
	complexity_class: ComplexityClass;
	depends_on_task_proposals: string[];
}
interface DstAuditReport {
	schema: "mb3-dst.audit/v1";
	task_id: string;
	project_root: string;
	mode: "audit";
	target_posture: "DST-PARTIAL" | "DST-READY" | null;
	summary: {
		write_surfaces_scanned: number;
		non_simulatable: number;
		needs_seam: number;
		dst_ready: number;
		overall_drs: number;
	};
	surfaces: DstSurface[];
	seam_debt_backlog: SeamDebtItem[];
	task_proposals: TaskProposal[];
	for_human_review: true;
	open_questions: string[];
	provenance: { source: string; findings_sha256: string }[];
}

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
function fail(code: number, msg: string): never {
	process.stderr.write(`build-audit: ${msg}\n`);
	process.exit(code);
}

function sha256(text: string): string {
	return createHash("sha256").update(text).digest("hex");
}

// ---------------------------------------------------------------------------
// DRS / verdict derivation (mechanical, per the rubric formula).
// Deduct ONLY when the violation is observable AND on a write-surface (§0).
// ---------------------------------------------------------------------------

const SEVERITY_RANK: Record<Severity, number> = {
	CRITICAL: 4,
	HIGH: 3,
	MEDIUM: 2,
	LOW: 1,
};
const EFFORT_RANK: Record<SeamDebtItem["effort"], number> = {
	low: 3,
	medium: 2,
	high: 1,
};
const IMPACT_RANK: Record<SeamDebtItem["impact"], number> = {
	high: 3,
	medium: 2,
	low: 1,
};

function complexityForSurfaceCount(
	n: number,
	crossSubsystem: boolean,
	architectural: boolean,
): ComplexityClass {
	if (architectural) return "ARCHITECTURAL";
	if (crossSubsystem) return "CROSS_SUBSYSTEM";
	if (n > 1) return "MULTI_FILE";
	return "STANDALONE";
}

function main(): void {
	const args = parseArgs(process.argv.slice(2));
	const findingsPath = args.findings;
	const projectRoot = args["project-root"];
	const output = args.output;
	const taskId = args["task-id"] ?? "TASK-XXX";
	const targetPosture = (args["target-posture"] as "DST-PARTIAL" | "DST-READY" | undefined) ?? null;

	if (!findingsPath || !projectRoot || !output) {
		fail(2, "required args: --findings --project-root --output");
	}

	let findingsText: string;
	try {
		findingsText = readFileSync(findingsPath, "utf8");
	} catch (err) {
		fail(3, `cannot read findings: ${findingsPath} (${(err as Error).message})`);
	}
	let findings: DstFindings;
	try {
		findings = JSON.parse(findingsText) as DstFindings;
	} catch (err) {
		fail(3, `findings file is not valid JSON: ${(err as Error).message}`);
	}

	// Group write-surface hits by file (one surface per persistence file).
	const byFile = new Map<string, WriteSurfaceHit[]>();
	for (const w of findings.write_surfaces) {
		const arr = byFile.get(w.file) ?? [];
		arr.push(w);
		byFile.set(w.file, arr);
	}

	const observableOnSurface = findings.observability.filter(
		(o) => o.classification === "observable" && o.on_write_surface,
	);
	const vacuousCount = findings.vacuous_tests.length;
	const uninstrumented = findings.invariants.filter((iv) => !iv.has_declared_invariant);

	const surfaces: DstSurface[] = [];
	for (const [file, hits] of Array.from(byFile.entries()).sort((a, b) =>
		a[0].localeCompare(b[0]),
	)) {
		const subsystem = hits[0].surface_kind;
		const firstHit = hits[0];
		const surfaceId = `SURF-${file.replace(/[^a-zA-Z0-9]+/g, "-").replace(/^-+|-+$/g, "")}`;

		// Bare WRITE hits only — readFileSync bare is expected (reads don't need locking
		// for D3/D4 correctness; the concern is bare unlocked APPENDS/WRITES on concurrent
		// surfaces). Bare reads are excluded from D3/D4 scoring to avoid false positives
		// on files like evidence.ts that have a bare utility reader + properly-locked writes.
		const WRITE_SYSCALLS_ONLY = new Set([
			"appendFileSync",
			"writeFileSync",
			"renameSync",
			"appendEvent",
			"mutateTextPath",
			"appendJsonl",
		]);
		const bareHits = hits.filter(
			(h) => h.lock_class === "bare" && WRITE_SYSCALLS_ONLY.has(h.syscall),
		);
		const backendRouted = hits.every((h) => h.lock_class === "backend-routed");
		const fileObservable = observableOnSurface.filter((o) => o.file === file);
		const fileVacuous = findings.vacuous_tests; // test-files are not per-surface; count globally for D8 pressure
		const inv = findings.invariants.find((iv) => iv.file === file);
		const hasInvariant = inv ? inv.has_declared_invariant : false;

		// Dimension verdicts.
		const dims: DstSurface["dimensions"] = {
			D1: "PASS",
			D2: "PASS",
			D3: "PASS",
			D4: "PASS",
			D5: "PASS",
			D6: "PASS",
			D7: "PASS",
			D8: "PASS",
		};
		const surfaceFindings: DstFinding[] = [];

		// D3 / D4 — bare syscall on a write-surface bypassing engine.backends/lock.
		if (bareHits.length > 0) {
			dims.D3 = "FAIL";
			dims.D4 = "FAIL";
			surfaceFindings.push({
				dimension: "D3",
				severity: "CRITICAL",
				description: `Bare ${bareHits.map((h) => `${h.syscall}@L${h.line}`).join(", ")} on ${subsystem} write-surface, bypasses engine.backends and is NOT wrapped in acquireRegistryLockSync. Cross-process appends still race (contrast a locked writer like jsonl.ts:91).`,
				cheapest_seam: `Route the write through engine.backends OR wrap in acquireRegistryLockSync(backingPath) (as jsonl.ts already does) + add a deterministic interleave test.`,
			});
		} else if (backendRouted) {
			dims.D3 = "PASS";
		} else {
			// locked but raw fs — acceptable seam already present; D4 PASS, D3 WARN (still raw syscall).
			dims.D3 = "WARN";
		}

		// D1 / D2 — observable nondeterministic reads on this surface.
		const obsD1 = fileObservable.filter((o) => o.dimension === "D1");
		const obsD2 = fileObservable.filter((o) => o.dimension === "D2");
		if (obsD1.length > 0) {
			dims.D1 = "FAIL";
			surfaceFindings.push({
				dimension: "D1",
				severity: "HIGH",
				description: `Observable wall-clock read(s) on this write-surface: ${obsD1.map((o) => `${o.source}@L${o.line}`).join(", ")} (${obsD1[0].reason}). Value is asserted/branched/hashed — not decorative.`,
				cheapest_seam: `Funnel through a single injectable now() reading engine.clock; for a new param use now?: () => string defaulting to real clock. Do NOT seam decorative ts.`,
			});
		}
		if (obsD2.length > 0) {
			dims.D2 = "FAIL";
			surfaceFindings.push({
				dimension: "D2",
				severity: "HIGH",
				description: `Observable random/id source(s) on this write-surface: ${obsD2.map((o) => `${o.source}@L${o.line}`).join(", ")} (${obsD2[0].reason}). Persisted/observed value with no seedable injection.`,
				cheapest_seam: `~10-line seeded PRNG (mulberry32/PCG) for observable random; for ids use a seeded monotonic counter, not Math.random. Tmp-names immediately renamed are benign — do not seam.`,
			});
		}

		// D7 — invariant declarability.
		if (!hasInvariant) {
			dims.D7 = "WARN";
			surfaceFindings.push({
				dimension: "D7",
				severity: "MEDIUM",
				description: `No declared invariant checker detected near this ${subsystem} write-surface (e.g. base_revision contiguity / event-counter monotonicity / da_reviewed uniqueness / claim exclusivity / hash-chain integrity). Correctness is not expressed as a checkable predicate.`,
				cheapest_seam: `Declare the correctness predicate as a one-line checker in the invariant library; replace any silent malformed-line skip with fail-stop or an observable error-counter so a simulator can catch a violation.`,
			});
		}

		// D8 — vacuous concurrency-test pressure (global signal; surfaces share it).
		if (fileVacuous.length > 0 && bareHits.length > 0) {
			dims.D8 = "WARN";
			surfaceFindings.push({
				dimension: "D8",
				severity: "MEDIUM",
				description: `Project has ${fileVacuous.length} VACUOUS concurrency-test pattern(s) (${Array.from(new Set(fileVacuous.map((v) => v.pattern))).join(", ")}); this surface's race is likely "tested" only probabilistically (timing-dependent), which passes with AND without the lock.`,
				cheapest_seam: `Replace the probabilistic race test with a scheduler yield-point that pins writer-B's read strictly between writer-A's read and append — converts a VACUOUS test into a RED-before/GREEN-after replay.`,
			});
		}

		// Per-surface DRS from the formula (only write-surface-observable deductions).
		const d3Deduct = bareHits.length > 0 ? 30 : 0;
		const d1Deduct = obsD1.length > 0 ? 15 : 0;
		const d2Deduct = obsD2.length > 0 ? 15 : 0;
		const d8Deduct = dims.D8 === "WARN" ? 10 : 0;
		const d7Deduct = !hasInvariant ? 5 : 0;
		const drs = Math.max(0, 100 - d3Deduct - d1Deduct - d2Deduct - d8Deduct - d7Deduct);

		// Surface verdict.
		let verdict: SurfaceVerdict;
		const anyFail = Object.values(dims).some((v) => v === "FAIL");
		if (!anyFail) {
			verdict = "DST-READY";
		} else if (bareHits.length > 0 && /lock|proper-lockfile/.test(subsystem)) {
			verdict = "NON-SIMULATABLE"; // cross-process lock surface — fix is not a bounded in-process seam
		} else {
			verdict = "NEEDS-SEAM";
		}

		// FIX 2: path lists the actual bare-write line numbers (not just the first hit
		// line which may be a read or an earlier locked call). If bare write hits exist,
		// report their real line numbers so the consumer can locate the specific syscalls.
		// If no bare write hits, show the first write-syscall line (locked/backend-routed)
		// to avoid showing a read-only line as the surface anchor.
		const firstWriteHit = hits.find((h) => WRITE_SYSCALLS_ONLY.has(h.syscall)) ?? firstHit;
		const pathSuffix =
			bareHits.length > 0
				? bareHits.map((h) => `L${h.line}`).join("+")
				: String(firstWriteHit.line);
		surfaces.push({
			id: surfaceId,
			subsystem,
			path: `${file}:${pathSuffix}`,
			verdict,
			drs,
			dimensions: dims,
			findings: surfaceFindings,
		});
	}

	// Seam-debt backlog — one item per surface with findings, ranked severity × effort-inverse × impact.
	const backlog: (SeamDebtItem & { _rank: number })[] = surfaces
		.filter((s) => s.findings.length > 0)
		.map((s) => {
			const topSeverity = s.findings.reduce<Severity>(
				(acc, f) => (SEVERITY_RANK[f.severity] > SEVERITY_RANK[acc] ? f.severity : acc),
				"LOW",
			);
			// effort: bare-syscall lock-wrap is low; observable-read seam is low; cross-process lock virtualization is high.
			const effort: SeamDebtItem["effort"] = s.verdict === "NON-SIMULATABLE" ? "high" : "low";
			const impact: SeamDebtItem["impact"] =
				topSeverity === "CRITICAL" || topSeverity === "HIGH" ? "high" : "medium";
			const cc = complexityForSurfaceCount(
				1,
				s.subsystem === "da-capture" || s.subsystem === "event-store",
				s.verdict === "NON-SIMULATABLE",
			);
			const rank =
				SEVERITY_RANK[topSeverity] * 100 + EFFORT_RANK[effort] * 10 + IMPACT_RANK[impact];
			return {
				title: `[${topSeverity}] ${s.findings[0].cheapest_seam.split(".")[0]} — ${s.path}`,
				surface_ids: [s.id],
				effort,
				impact,
				complexity_class: cc,
				_rank: rank,
			};
		})
		.sort((a, b) => b._rank - a._rank);

	const seamDebtBacklog: SeamDebtItem[] = backlog.map(({ _rank, ...rest }) => rest);

	// Task proposals — group by subsystem.
	const bySubsystem = new Map<string, DstSurface[]>();
	for (const s of surfaces.filter((s) => s.findings.length > 0)) {
		const arr = bySubsystem.get(s.subsystem) ?? [];
		arr.push(s);
		bySubsystem.set(s.subsystem, arr);
	}
	const taskProposals: TaskProposal[] = Array.from(bySubsystem.entries())
		.sort((a, b) => a[0].localeCompare(b[0]))
		.map(([subsystem, ss]) => ({
			title: `Make ${subsystem} write-surface(s) DST-simulatable: ${ss.map((s) => s.id).join(", ")}`,
			scope_globs: Array.from(new Set(ss.map((s) => s.path.split(":")[0]))),
			covers_surface_ids: ss.map((s) => s.id),
			complexity_class: complexityForSurfaceCount(
				ss.length,
				false,
				ss.some((s) => s.verdict === "NON-SIMULATABLE"),
			),
			depends_on_task_proposals: [],
		}));

	// Overall DRS — unweighted surface-count mean (no surfaces → 100 = vacuously ready).
	// NOTE (F-4): this is a simple mean, not a min or worst-surface gate. One
	// NON-SIMULATABLE event-store surface can be diluted by many DST-READY leaf
	// surfaces, making overall_drs read higher than the worst surface. Read
	// per-surface DRS + the ranked seam_debt_backlog for actionable signal.
	const overallDrs =
		surfaces.length === 0
			? 100
			: Math.round(surfaces.reduce((sum, s) => sum + s.drs, 0) / surfaces.length);

	const provenanceSrc = ".llm-wiki/pages/mb3-dst-architectural-review-lens.md";
	const report: DstAuditReport = {
		schema: "mb3-dst.audit/v1",
		task_id: taskId,
		project_root: resolve(projectRoot),
		mode: "audit",
		target_posture: targetPosture,
		summary: {
			write_surfaces_scanned: surfaces.length,
			non_simulatable: surfaces.filter((s) => s.verdict === "NON-SIMULATABLE").length,
			needs_seam: surfaces.filter((s) => s.verdict === "NEEDS-SEAM").length,
			dst_ready: surfaces.filter((s) => s.verdict === "DST-READY").length,
			overall_drs: overallDrs,
		},
		surfaces,
		seam_debt_backlog: seamDebtBacklog,
		task_proposals: taskProposals,
		for_human_review: true,
		open_questions:
			observableOnSurface.length === 0 && findings.write_surfaces.length === 0
				? [
						"Scan found no write-surfaces in scope — confirm scope_globs cover the persistence layer (event-store / registry / artifact / da-capture).",
					]
				: [],
		// F-3 fix: content_sha256 is the digest of the FINDINGS inventory consumed by
		// this run, not a rubric-page digest (the rubric page is not read at runtime).
		// Renamed the field clarifies this is an inputs digest, not a rubric pin.
		provenance: [{ source: provenanceSrc, findings_sha256: sha256(findingsText) }],
	};

	try {
		writeFileSync(output, JSON.stringify(report, null, 2) + "\n", "utf8");
	} catch (err) {
		fail(6, `cannot write output: ${output} (${(err as Error).message})`);
	}

	// Render the markdown companion alongside.
	const mdPath = output.replace(/\.json$/, "") + ".md";
	try {
		writeFileSync(mdPath, renderMarkdown(report, vacuousCount, uninstrumented.length), "utf8");
	} catch (err) {
		fail(6, `cannot write markdown: ${mdPath} (${(err as Error).message})`);
	}

	// Best-effort evidence row.
	const evidencePath = join(dirname(resolve(output)), "DstAuditReport.evidence.jsonl");
	const evidenceRow = {
		step: "build-audit",
		started_at: findings.scanned_at,
		finished_at: new Date().toISOString(),
		inputs: {
			findings: resolve(findingsPath),
			project_root: resolve(projectRoot),
			task_id: taskId,
		},
		outputs: {
			report_path: resolve(output),
			markdown_path: resolve(mdPath),
			overall_drs: overallDrs,
			surfaces: surfaces.length,
		},
		exit_status: 0,
	};
	try {
		appendFileSync(evidencePath, JSON.stringify(evidenceRow) + "\n", "utf8");
	} catch {
		// best-effort
	}

	process.stdout.write(
		`build-audit: wrote ${output} (${surfaces.length} surfaces, overall_drs=${overallDrs}; ` +
			`${report.summary.non_simulatable} non-simulatable, ${report.summary.needs_seam} needs-seam, ${report.summary.dst_ready} dst-ready). Markdown: ${mdPath}\n`,
	);
}

function band(drs: number): string {
	if (drs >= 85) return "DST-READY (85-100)";
	if (drs >= 65) return "DST-PARTIAL (65-84)";
	if (drs >= 40) return "DST-BLOCKED (40-64)";
	return "DST-HOSTILE (0-39)";
}

function renderMarkdown(r: DstAuditReport, vacuousCount: number, uninstrumented: number): string {
	const lines: string[] = [];
	lines.push(`# DST Audit Report — \`${r.task_id}\``);
	lines.push("");
	lines.push(
		`> Advisory only. Emits DRS + complexity_class — NOT a DA verdict, NOT an MB3 T-tier.`,
	);
	lines.push(
		`> Rubric SoT: \`.llm-wiki/pages/mb3-dst-architectural-review-lens.md\`. \`for_human_review: true\`.`,
	);
	lines.push("");
	lines.push(`- **project_root**: \`${r.project_root}\``);
	lines.push(`- **target_posture**: ${r.target_posture ?? "(unset)"}`);
	lines.push(`- **overall_drs**: **${r.summary.overall_drs}** → ${band(r.summary.overall_drs)}`);
	lines.push(
		`- **write-surfaces**: ${r.summary.write_surfaces_scanned} scanned — ` +
			`${r.summary.non_simulatable} NON-SIMULATABLE, ${r.summary.needs_seam} NEEDS-SEAM, ${r.summary.dst_ready} DST-READY`,
	);
	lines.push(
		`- **project-wide signals**: ${vacuousCount} vacuous concurrency-test pattern(s), ${uninstrumented} uninstrumented write-surface(s)`,
	);
	lines.push("");
	lines.push("## Seam-debt backlog (ranked: severity × effort-inverse × impact)");
	lines.push("");
	if (r.seam_debt_backlog.length === 0) {
		lines.push(
			"_No seam-debt found in scope — every scanned write-surface is DST-READY, or no write-surfaces were in scope (§0: the lens is silent on non-write-surface paths)._",
		);
	} else {
		lines.push("| # | Title | Surfaces | Effort | Impact | complexity_class |");
		lines.push("|---|---|---|---|---|---|");
		r.seam_debt_backlog.forEach((b, i) => {
			lines.push(
				`| ${i + 1} | ${b.title} | ${b.surface_ids.join(", ")} | ${b.effort} | ${b.impact} | ${b.complexity_class} |`,
			);
		});
	}
	lines.push("");
	lines.push("## Per-surface verdicts");
	lines.push("");
	for (const s of r.surfaces) {
		lines.push(`### \`${s.id}\` — ${s.verdict} (DRS ${s.drs})`);
		lines.push(`- **subsystem**: ${s.subsystem}`);
		lines.push(`- **path**: \`${s.path}\``);
		lines.push(
			`- **dimensions**: ${Object.entries(s.dimensions)
				.map(([k, v]) => `${k}:${v}`)
				.join(" ")}`,
		);
		if (s.findings.length > 0) {
			lines.push("- **findings**:");
			for (const f of s.findings) {
				lines.push(`  - **[${f.severity}] ${f.dimension}** — ${f.description}`);
				lines.push(`    - _cheapest seam_: ${f.cheapest_seam}`);
			}
		} else {
			lines.push("- **findings**: none (DST-READY).");
		}
		lines.push("");
	}
	lines.push("## Task proposals (operator-mediated handoff to mb3-prd / mb3-orchestration-intake)");
	lines.push("");
	if (r.task_proposals.length === 0) {
		lines.push("_None._");
	} else {
		for (const t of r.task_proposals) {
			lines.push(`- **${t.title}** (${t.complexity_class})`);
			lines.push(`  - scope_globs: ${t.scope_globs.map((g) => `\`${g}\``).join(", ")}`);
			lines.push(`  - covers: ${t.covers_surface_ids.join(", ")}`);
		}
	}
	lines.push("");
	if (r.open_questions.length > 0) {
		lines.push("## Open questions");
		lines.push("");
		for (const q of r.open_questions) lines.push(`- ${q}`);
		lines.push("");
	}
	lines.push("---");
	lines.push("");
	lines.push(
		"_Generated by `mb3-dst` (AUDIT mode). This is a static-posture inventory, NOT a simulation. " +
			"Pair with the CD-62 cross-lens on diffs and (eventually) the `mb3-sim` harness as the runtime oracle. " +
			"Seam fixes are `mb3-implementer`'s job; this lens never edits code._",
	);
	return lines.join("\n") + "\n";
}

main();
