// TASK-533 C8 (WP-2) — unit test for the mb3-dst-log OPTIONAL `target` envelope field.
//
// CD-63 classification (§0): the dst-log JSONL is itself a concurrent write-surface (the
// ISS-2596 append-guard exists exactly because of that), but this test targets a NON-concurrent,
// additive-field contract — a single-writer CLI-shape test, mirroring the existing
// `measure-dup.test.ts` co-location + subprocess-teeth pattern (drives the REAL shipped
// `dst-log.ts` CLI as a subprocess, not a local reimplementation).
//
// Contract under test (tech_spec.md C8):
//   - ABSENT target → the emitted JSONL line is BYTE-IDENTICAL to the pre-C8 emitter (modulo the
//     inherent `ts` clock field, which is normalized before comparison — it was always
//     non-deterministic, before AND after this change).
//   - WITH target (via --json blob OR the dedicated --target-project/--target-root/
//     --target-adapter flags) → the record round-trips: append → read → target present intact.
//   - malformed target (missing required `project`) is rejected (exit 4), not silently dropped.
//   - the ISS-2596 append-guard (newline-termination) stays intact for target-bearing records too.
//
// Runs under `bun test --isolate` (the suite default) and from the REPO ROOT.

import { describe, expect, test, beforeEach, afterEach } from "bun:test";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";

const SCRIPT = join(import.meta.dir, "..", "scripts", "dst-log.ts");

let DIR: string;

beforeEach(() => {
	DIR = mkdtempSync(join(tmpdir(), "mb3-dst-log-target-"));
});

afterEach(() => {
	if (DIR) rmSync(DIR, { recursive: true, force: true });
});

interface Rec {
	ts: string;
	type: string;
	[k: string]: unknown;
}

function run(args: string[], input?: string): { code: number; stdout: string; stderr: string } {
	const proc = Bun.spawnSync(["bun", SCRIPT, ...args], {
		stdin: input !== undefined ? Buffer.from(input) : undefined,
		stdout: "pipe",
		stderr: "pipe",
		cwd: DIR,
	});
	return {
		code: proc.exitCode,
		stdout: proc.stdout.toString(),
		stderr: proc.stderr.toString(),
	};
}

function readLines(file: string): string[] {
	const body = readFileSync(file, "utf-8");
	return body.split("\n").filter((l) => l.length > 0);
}

function readRecords(file: string): Rec[] {
	return readLines(file).map((l) => JSON.parse(l) as Rec);
}

/** Normalize the volatile `ts` value (ISO timestamp) to a fixed placeholder so a captured
 *  expected line can be compared byte-for-byte for everything EXCEPT the clock. */
function normalizeTs(line: string): string {
	return line.replace(/"ts":"[^"]*"/, '"ts":"TS"');
}

describe("mb3-dst-log target field (TASK-533 C8 / WP-2)", () => {
	test("ABSENT target: emitted line is byte-identical (modulo ts) to the pre-C8 shape", () => {
		const on = run(["on", "--session", "s1", "--dir", DIR]);
		expect(on.code).toBe(0);
		const file = join(DIR, "s1.jsonl");

		const append = run([
			"append",
			"--type",
			"op",
			"--dir",
			DIR,
			"--json",
			JSON.stringify({
				op_sequence: "x",
				write_surface: "y",
				observation: "z",
			}),
		]);
		expect(append.stderr).toBe("");
		expect(append.code).toBe(0);

		const lines = readLines(file);
		const last = lines[lines.length - 1];
		const expected = `{"ts":"TS","type":"op","op_sequence":"x","write_surface":"y","observation":"z"}`;
		expect(normalizeTs(last)).toBe(expected);

		// structural check too: no `target` key at all when absent.
		const rec = JSON.parse(last) as Rec;
		expect(Object.prototype.hasOwnProperty.call(rec, "target")).toBe(false);
		expect(Object.keys(rec)).toEqual(["ts", "type", "op_sequence", "write_surface", "observation"]);
	});

	test("WITH target via --json blob: round-trips append -> read with target intact", () => {
		run(["on", "--session", "s2", "--dir", DIR]);
		const file = join(DIR, "s2.jsonl");

		const target = { project: "proj-a", root: "/tmp/proj-a", adapter: "acp" };
		const append = run([
			"append",
			"--type",
			"op",
			"--dir",
			DIR,
			"--json",
			JSON.stringify({
				op_sequence: "x2",
				write_surface: "y2",
				observation: "z2",
				target,
			}),
		]);
		expect(append.stderr).toBe("");
		expect(append.code).toBe(0);

		const recs = readRecords(file);
		const last = recs[recs.length - 1];
		expect(last.target).toEqual(target);
	});

	test("WITH target via dedicated --target-project/--target-root/--target-adapter flags: round-trips", () => {
		run(["on", "--session", "s3", "--dir", DIR]);
		const file = join(DIR, "s3.jsonl");

		const append = run([
			"append",
			"--type",
			"op",
			"--dir",
			DIR,
			"--target-project",
			"proj-b",
			"--target-root",
			"/tmp/proj-b",
			"--target-adapter",
			"acp",
			"--json",
			JSON.stringify({
				op_sequence: "x3",
				write_surface: "y3",
				observation: "z3",
			}),
		]);
		expect(append.stderr).toBe("");
		expect(append.code).toBe(0);

		const recs = readRecords(file);
		const last = recs[recs.length - 1];
		expect(last.target).toEqual({
			project: "proj-b",
			root: "/tmp/proj-b",
			adapter: "acp",
		});
	});

	test("explicit --json target wins over dedicated flags when both are present", () => {
		run(["on", "--session", "s4", "--dir", DIR]);
		const file = join(DIR, "s4.jsonl");

		const append = run([
			"append",
			"--type",
			"op",
			"--dir",
			DIR,
			"--target-project",
			"from-flags",
			"--json",
			JSON.stringify({
				op_sequence: "x4",
				write_surface: "y4",
				observation: "z4",
				target: { project: "from-json" },
			}),
		]);
		expect(append.code).toBe(0);
		const recs = readRecords(file);
		expect(recs[recs.length - 1].target).toEqual({ project: "from-json" });
	});

	test("malformed target (missing required project) is rejected, not silently dropped", () => {
		run(["on", "--session", "s5", "--dir", DIR]);

		const viaJson = run([
			"append",
			"--type",
			"op",
			"--dir",
			DIR,
			"--json",
			JSON.stringify({
				op_sequence: "x5",
				write_surface: "y5",
				observation: "z5",
				target: { root: "/tmp/x" },
			}),
		]);
		expect(viaJson.code).toBe(4);

		const viaFlags = run([
			"append",
			"--type",
			"op",
			"--dir",
			DIR,
			"--target-root",
			"/tmp/x",
			"--json",
			JSON.stringify({
				op_sequence: "x5b",
				write_surface: "y5b",
				observation: "z5b",
			}),
		]);
		expect(viaFlags.code).toBe(4);
	});

	test("append-guard (newline-termination) stays intact for target-bearing records", () => {
		// Simulate a prior torn write: a session file whose last byte is NOT a newline.
		const file = join(DIR, "torn.jsonl");
		writeFileSync(
			file,
			`{"ts":"2020-01-01T00:00:00.000Z","type":"session_start","session":"torn"}`,
		); // no trailing \n
		writeFileSync(join(DIR, ".current"), file);

		const append = run([
			"append",
			"--type",
			"op",
			"--dir",
			DIR,
			"--json",
			JSON.stringify({
				op_sequence: "x6",
				write_surface: "y6",
				observation: "z6",
				target: { project: "guarded" },
			}),
		]);
		expect(append.code).toBe(0);

		const body = readFileSync(file, "utf-8");
		// the guard must have inserted a newline before the new record so the two records did not fuse.
		const lines = body.split("\n").filter((l) => l.length > 0);
		expect(lines.length).toBe(2);
		expect(JSON.parse(lines[0]).type).toBe("session_start");
		const second = JSON.parse(lines[1]) as Rec;
		expect(second.type).toBe("op");
		expect(second.target).toEqual({ project: "guarded" });
		// file ends with exactly one trailing newline (the append's own terminator).
		expect(body.endsWith("\n")).toBe(true);
		expect(body.endsWith("\n\n")).toBe(false);
	});
});
