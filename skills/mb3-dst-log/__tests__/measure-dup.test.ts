// TASK-500 UR-003 — unit test for the mb3-dst-log `measure-dup` UR-ID duplication-scale command.
//
// CD-63 classification (§0): the measurement is a PURE, DETERMINISTIC, READ-ONLY count — NOT a
// concurrent write-surface — so the CD-63-owed guard is a UNIT test (fixture task dir with KNOWN UR
// repetition → expected per-file counts + duplication factor), not a sim. The test drives the REAL
// `dst-log.ts measure-dup --json` subcommand as a subprocess over a tmp fixture (the exact path the
// agent runs), so it has TEETH on the shipped CLI — not a local reimpl (memory mb3-implementer-test-teeth-gap).
//
// Runs under `bun test --isolate` (the suite default) and from the REPO ROOT.

import { describe, expect, test, beforeAll, afterAll } from "bun:test";
import { mkdtempSync, mkdirSync, writeFileSync, rmSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";

const SCRIPT = join(import.meta.dir, "..", "scripts", "dst-log.ts");

// The (partial) shape of the `measure-dup --json` record — kept local so the test stays
// dependency-free (no import of the script's internal type) while avoiding `any`.
interface DupUr {
	ur: string;
	byFile: Record<string, number>;
	total: number;
	definitionCount: number;
	restatementCount: number;
}
interface DupFile {
	file: string;
	present: boolean;
	occurrences: number;
	role: "definition" | "restatement";
}
interface DupRecord {
	task_dir: string;
	files: DupFile[];
	urs: DupUr[];
	distinctUrCount: number;
	totalOccurrences: number;
	duplicationFactor: number;
	redundantOccurrences: number;
	definitionOccurrences: number;
	restatementOccurrences: number;
}

let TASK_DIR: string;

// The fixture: ONE distinct definition (UR-001 in requests.md) restated across plan/tech_spec/_task.md
// and an evidence JSONL, PLUS tolerant-form restatements (`ur-1`, `UR 1`) that MUST fold onto UR-001,
// PLUS a second distinct UR (UR-002) and a third zero-padded one (UR-010) — known ground truth below.
//
// GROUND TRUTH (per-UR per-file, verified against the recognizer):
//   requests.md  : UR-001 ×1, UR-002 ×1                            → 2  (definition)
//   plan.md      : UR-001 ×2 (one canonical + one tolerant `ur-1`), UR-002 ×1, UR-010 ×1  → 4 (restatement)
//   tech_spec.md : UR-001 ×1 (tolerant `UR 1`), UR-010 ×1          → 2  (restatement)
//   _task.md     : UR-001 ×1                                       → 1  (restatement)
//   artifact-events/implementation.jsonl : UR-001 ×1, UR-002 ×1   → 2  (restatement)
//   (qa.md is NOT in the scan set; absent files contribute 0.)
//
//   UR-001 total = 1 + 2 + 1 + 1 + 1 = 6  (def 1, restated 5)
//   UR-002 total = 1 + 1 + 0 + 0 + 1 = 3  (def 1, restated 2)
//   UR-010 total = 0 + 1 + 1 + 0 + 0 = 2  (def 0, restated 2)
//   distinct = 3 ; total = 11 ; factor = 11/3 = 3.6667 ; redundant = 11 − 3 = 8
//   definitionOccurrences = 2 ; restatementOccurrences = 9
//
// Each UR mention below is on its OWN line with EXACTLY one canonical/tolerant token per intended slot,
// so the hand-count above is unambiguous (no accidental second mention in prose).

const REQUESTS = `# User Requests

## UR-001
- Text (verbatim): "first request"

## UR-002
- Text (verbatim): "second request"
`;

const PLAN = `# Plan

- Implements UR-001.
- Restates it tolerantly as ur-1 (MUST fold onto the canonical first request).
- Also addresses UR-002.
- Adds the late UR-010 item.
`;

const TECH_SPEC = `# Tech Spec

- Section for UR 1 (separator-form, folds onto canonical first request).
- The UR-010 contract.
`;

const TASK_MD = `# TASK-FIXTURE

- Acceptance is gated on UR-001 closing.
`;

const EVIDENCE = [
	JSON.stringify({
		type: "evidence",
		ur: "UR-001",
		note: "implementation evidence for the first request",
	}),
	JSON.stringify({
		type: "evidence",
		ur: "UR-002",
		note: "implementation evidence for the second request",
	}),
].join("\n");

beforeAll(() => {
	TASK_DIR = mkdtempSync(join(tmpdir(), "mb3-dst-measure-dup-"));
	writeFileSync(join(TASK_DIR, "requests.md"), REQUESTS);
	writeFileSync(join(TASK_DIR, "plan.md"), PLAN);
	writeFileSync(join(TASK_DIR, "tech_spec.md"), TECH_SPEC);
	writeFileSync(join(TASK_DIR, "_task.md"), TASK_MD);
	// intentionally NO qa.md (not in the scan set) and NO requests-absent edge here.
	mkdirSync(join(TASK_DIR, "artifact-events"), { recursive: true });
	writeFileSync(join(TASK_DIR, "artifact-events", "implementation.jsonl"), EVIDENCE);
});

afterAll(() => {
	if (TASK_DIR) rmSync(TASK_DIR, { recursive: true, force: true });
});

async function runMeasure(
	taskDir: string,
): Promise<{ code: number; stdout: string; stderr: string }> {
	const proc = Bun.spawn(["bun", SCRIPT, "measure-dup", "--task-dir", taskDir, "--json"], {
		stdout: "pipe",
		stderr: "pipe",
		// IMPORTANT: run with cwd OUTSIDE the repo memory-bank so the dst-log default --dir (.plan/...)
		// points at the tmp dir, not the live .plan/ — measure-dup never needs an enabled session here.
		cwd: taskDir,
	});
	const stdout = await new Response(proc.stdout).text();
	const stderr = await new Response(proc.stderr).text();
	const code = await proc.exited;
	return { code, stdout, stderr };
}

describe("mb3-dst-log measure-dup (TASK-500 UR-003)", () => {
	test("reports the correct duplication breakdown + factor over the fixture", async () => {
		const { code, stdout, stderr } = await runMeasure(TASK_DIR);
		expect(stderr).toBe("");
		expect(code).toBe(0);
		const m = JSON.parse(stdout) as DupRecord;

		// headline aggregates
		expect(m.distinctUrCount).toBe(3);
		expect(m.totalOccurrences).toBe(11);
		expect(m.redundantOccurrences).toBe(8); // total − distinct
		expect(m.definitionOccurrences).toBe(2);
		expect(m.restatementOccurrences).toBe(9);
		expect(m.duplicationFactor).toBeCloseTo(11 / 3, 6);

		// per-UR (sorted numerically: UR-001, UR-002, UR-010)
		expect(m.urs.map((u) => u.ur)).toEqual(["UR-001", "UR-002", "UR-010"]);

		const ur001 = m.urs.find((u) => u.ur === "UR-001") as DupUr;
		expect(ur001.total).toBe(6);
		expect(ur001.definitionCount).toBe(1);
		expect(ur001.restatementCount).toBe(5);
		expect(ur001.byFile["requests.md"]).toBe(1);
		expect(ur001.byFile["plan.md"]).toBe(2); // canonical UR-001 + tolerant `ur-1`
		expect(ur001.byFile["tech_spec.md"]).toBe(1); // tolerant `UR 1`
		expect(ur001.byFile["_task.md"]).toBe(1);
		expect(ur001.byFile["artifact-events/implementation.jsonl"]).toBe(1);

		const ur002 = m.urs.find((u) => u.ur === "UR-002") as DupUr;
		expect(ur002.total).toBe(3);
		expect(ur002.definitionCount).toBe(1);

		const ur010 = m.urs.find((u) => u.ur === "UR-010") as DupUr;
		expect(ur010.total).toBe(2);
		expect(ur010.definitionCount).toBe(0); // never in requests.md → pure restatement

		// tolerant folding teeth: `ur-1` / `UR 1` MUST canonicalize onto UR-001, not appear as their own UR
		expect(m.urs.find((u) => u.ur === "UR-1")).toBeUndefined();
	});

	test("a missing file contributes 0, not an error (honest / no phantom)", async () => {
		// a task dir with ONLY requests.md — plan/tech_spec/_task absent → 0, no error.
		const bare = mkdtempSync(join(tmpdir(), "mb3-dst-measure-dup-bare-"));
		try {
			writeFileSync(join(bare, "requests.md"), "## UR-001\n## UR-002\n## UR-003\n");
			const { code, stdout } = await runMeasure(bare);
			expect(code).toBe(0);
			const m = JSON.parse(stdout) as DupRecord;
			expect(m.distinctUrCount).toBe(3);
			expect(m.totalOccurrences).toBe(3); // one each, only in requests.md
			expect(m.duplicationFactor).toBe(1); // no duplication
			expect(m.redundantOccurrences).toBe(0);
			// absent files are reported present:false occurrences:0 (not dropped, not errored)
			const plan = m.files.find((f) => f.file === "plan.md") as DupFile;
			expect(plan.present).toBe(false);
			expect(plan.occurrences).toBe(0);
		} finally {
			rmSync(bare, { recursive: true, force: true });
		}
	});

	test("deterministic: two runs over the same fixture produce identical counts", async () => {
		const a = await runMeasure(TASK_DIR);
		const b = await runMeasure(TASK_DIR);
		const ma = JSON.parse(a.stdout) as DupRecord;
		const mb = JSON.parse(b.stdout) as DupRecord;
		// strip the only path-dependent field (task_dir is identical here anyway)
		expect(mb.urs).toEqual(ma.urs);
		expect(mb.totalOccurrences).toBe(ma.totalOccurrences);
		expect(mb.duplicationFactor).toBe(ma.duplicationFactor);
	});

	test("no UR anywhere → factor 0, no divide-by-zero", async () => {
		const empty = mkdtempSync(join(tmpdir(), "mb3-dst-measure-dup-empty-"));
		try {
			writeFileSync(join(empty, "requests.md"), "# Requests\n\nNo user requests captured yet.\n");
			const { code, stdout } = await runMeasure(empty);
			expect(code).toBe(0);
			const m = JSON.parse(stdout) as DupRecord;
			expect(m.distinctUrCount).toBe(0);
			expect(m.totalOccurrences).toBe(0);
			expect(m.duplicationFactor).toBe(0);
			expect(m.redundantOccurrences).toBe(0);
		} finally {
			rmSync(empty, { recursive: true, force: true });
		}
	});

	test("bad args: missing --task-dir exits 2; non-existent task-dir exits 3", async () => {
		const noArg = Bun.spawn(["bun", SCRIPT, "measure-dup"], {
			stdout: "pipe",
			stderr: "pipe",
		});
		await new Response(noArg.stdout).text();
		await new Response(noArg.stderr).text();
		expect(await noArg.exited).toBe(2);

		const missing = Bun.spawn(
			["bun", SCRIPT, "measure-dup", "--task-dir", "/nonexistent/path/zzz"],
			{
				stdout: "pipe",
				stderr: "pipe",
			},
		);
		await new Response(missing.stdout).text();
		await new Response(missing.stderr).text();
		expect(await missing.exited).toBe(3);
	});
});
