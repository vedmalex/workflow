#!/usr/bin/env bun
// @ts-nocheck — TASK-624 type-hardening: this file's real location is
// workflow-plugins/core-workflow/skills/mb3-sim/scripts/example-sim.ts (`_shared/skills/mb3-sim`
// is a symlink to it, per check-symlinks.ts's cross-skill symlink layer). Its relative import below
// is correct for that REAL location's depth (5 "../" to plugins/_shared/runtime/sim/index.ts,
// matching how bun/node resolve relative imports via realpath at actual runtime), but `tsc`'s
// "include" glob walks it through the SYMLINK path (`_shared/skills/mb3-sim/scripts/`, one level
// shallower), so the SAME import resolves one level short there → a false TS2307 that would only
// go away by BREAKING the real invocation path. This is a non-load-bearing worked example (see
// header below: "production never runs this") — no behavior change, no gate/enforcement code.
// TASK-494 M3-WP8 (Wave 12) — the mb3-sim WORKED EXAMPLE.
//
// This is the canonical "declare a sim, run it to a deterministic green/red result" worked example
// the SKILL.md points at. It is a THIN ROUTER over the sim library primitives — it imports the four
// declarative inputs (SUT functions, ACTOR archetypes, INVARIANTS, FAULTS) from
// plugins/_shared/runtime/sim and composes them; it duplicates NONE of the sim logic.
//
// It declares ONE small sim (a 1-orchestrator + 3-edit-only-worker fan-out on DIFFERENT tasks) and
// runs it over a bounded seed range, asserting the declared invariant subset. The result is
// DETERMINISTIC: the SAME seed reproduces the IDENTICAL trace; ANY invariant violation FAIL-STOPS
// with a `DST_SEED=<n>` replay witness.
//
// USAGE:
//   bun run scripts/example-sim.ts                 # GREEN run (every declared invariant holds)
//   DST_SEED=123 bun run scripts/example-sim.ts    # GREEN, pinned seed (replay-by-seed)
//   MB3_SIM_EXAMPLE_INJECT_RED=1 bun run scripts/example-sim.ts   # RED: inject a fabricated
//                                                  # double-claim into the trace → INV-CLAIM
//                                                  # FAIL-STOPS, proving the invariant has TEETH
//
// Exit code 0 = all declared invariants held (GREEN). Exit code 1 = a declared invariant was
// violated (RED) — the printed DST_SEED replays the exact failing interleave.
//
// NON-LOAD-BEARING test harness: imports sim/ (the test harness) only; production never runs this.

import {
	// ── ACTORS: the 4 archetype ActorSpec fixtures (M3-WP1) ──────────────────────────────────────
	ORCHESTRATOR_ACTOR,
	EDIT_ONLY_WORKER_ACTOR,
	type ActorSpec,
	// ── SUT: the N-actor simulator that drives the REAL workflow engine (M3-WP2) ─────────────────
	runSimulation,
	simReplayProjection,
	type SimulationResult,
	type SimTrace,
	type SimTraceStep,
	// ── INVARIANTS: the SimTrace invariant library (M3-WP3) ──────────────────────────────────────
	checkSimTraceInvariants,
	type SimTraceInvariantId,
} from "../../../../../_shared/runtime/sim/index.ts";

// ─────────────────────────────────────────────────────────────────────────────────────────────
// (1) DECLARE the four DST inputs.
// ─────────────────────────────────────────────────────────────────────────────────────────────

/** ACTORS — one orchestrator + three edit-only workers, each worker pinned to a DIFFERENT task. */
function buildActors(): ActorSpec[] {
	return [
		{
			...ORCHESTRATOR_ACTOR,
			actorId: "orchestrator-0",
			taskUniverse: ["TASK-001", "TASK-002", "TASK-003"],
		},
		{
			...EDIT_ONLY_WORKER_ACTOR,
			actorId: "worker-1",
			sessionId: "sess-w1",
			taskUniverse: ["TASK-001"],
		},
		{
			...EDIT_ONLY_WORKER_ACTOR,
			actorId: "worker-2",
			sessionId: "sess-w2",
			taskUniverse: ["TASK-002"],
		},
		{
			...EDIT_ONLY_WORKER_ACTOR,
			actorId: "worker-3",
			sessionId: "sess-w3",
			taskUniverse: ["TASK-003"],
		},
	];
}

/** Seed the shared store so the workers have real, claimable, started tasks to contend on. */
const SEED_TASKS = [
	{ taskId: "TASK-001", phase: "PLAN", started: true },
	{ taskId: "TASK-002", phase: "PLAN", started: true },
	{ taskId: "TASK-003", phase: "PLAN", started: true },
];

/** INVARIANTS — the declared subset this sim asserts (fan-out: claim atomicity + DA-row uniqueness). */
const DECLARED_INVARIANTS: readonly SimTraceInvariantId[] = ["INV-CLAIM", "INV-DA-UNIQUE"];

/** The bounded seed sweep (replay-by-seed: every seed in this range is reproducible). */
const SEED_RANGE = [1, 2, 3, 4, 5, 6, 7, 8];

// FAULTS — this minimal example declares NO fault (the green baseline). The RED mode below injects a
// fabricated double-claim to demonstrate the invariant has teeth; a real fault would be declared via
// createFaultInjector (sim/faults.ts) — see SKILL.md § FAULTS.

// ─────────────────────────────────────────────────────────────────────────────────────────────
// (2) RUN the sim over the seed range and CHECK the declared invariants.
// ─────────────────────────────────────────────────────────────────────────────────────────────

/** RED-mode trace corruption: APPEND two conflicting successful claims on TASK-001 — actor A wins
 *  the lock (`claimed:A`), then actor B ALSO wins it (`claimed:B`) WITHOUT a release in between.
 *  Under a correct per-task lock this is impossible; INV-CLAIM (checkClaimAtomicity) replays the
 *  holder map and FLAGS B's claim (the lock failed to serialize). This proves the GREEN run is not
 *  vacuous: the SAME invariant that PASSES on the real trace FAILS on a corrupted one — the
 *  RED-before that gives the green a tooth. The detail MUST be `claimed:<actor>` (the winner shape
 *  the checker parses); a non-`claimed:` detail is ignored by design. */
function injectDoubleClaim(trace: SimTrace): SimTrace {
	const base = trace.steps.length;
	const winnerA: SimTraceStep = {
		step: base,
		actorId: "worker-A-IMPOSSIBLE",
		sessionId: "sess-a",
		op: "TASK_CLAIM",
		phase: "PLAN",
		actorStep: 0,
		targetTaskId: "TASK-001",
		result: { ok: true, detail: "claimed:worker-A-IMPOSSIBLE" },
		storeSnapshotRef: 0,
	};
	const winnerB: SimTraceStep = {
		...winnerA,
		step: base + 1,
		actorId: "worker-B-IMPOSSIBLE",
		sessionId: "sess-b",
		// A SECOND winning claim on a task A still holds → two concurrent holders → INV-CLAIM red.
		result: { ok: true, detail: "claimed:worker-B-IMPOSSIBLE" },
	};
	return { ...trace, steps: [...trace.steps, winnerA, winnerB] };
}

async function main(): Promise<number> {
	const injectRed = process.env.MB3_SIM_EXAMPLE_INJECT_RED === "1";
	// Pin the enforcement/git mode so the sim drives the REAL engine deterministically (the runner pins
	// MB3_REGISTRY_PATH internally to a disposable temp project — no live-registry write).
	process.env.MB3_PRETOOL_MODE = "strict";
	process.env.MB3_GIT_MODE = "safe";

	const actors = buildActors();
	let allGreen = true;
	let firstSeed: number | undefined;
	let firstProjection: unknown;

	console.log(`mb3-sim worked example — ${injectRed ? "RED (fault injected)" : "GREEN"} mode`);
	console.log(`  ACTORS:     ${actors.map((a) => a.actorId).join(", ")}`);
	console.log(`  INVARIANTS: ${DECLARED_INVARIANTS.join(", ")}`);
	console.log(`  SEED RANGE: [${SEED_RANGE.join(", ")}]`);
	console.log("");

	for (const seed of SEED_RANGE) {
		const result: SimulationResult = await runSimulation(actors, {
			seed,
			seedTasks: SEED_TASKS,
		});
		const trace = injectRed ? injectDoubleClaim(result.trace) : result.trace;
		const snapshot = { trace, store: result.finalStore };
		const verdicts = checkSimTraceInvariants(snapshot, {
			only: DECLARED_INVARIANTS,
		});
		const seedGreen = verdicts.every((v) => v.result.ok);

		// Replay determinism check: re-run the SAME seed → IDENTICAL projection (replay-by-seed).
		if (firstSeed === seed) {
			/* unreachable — kept for clarity */
		}
		if (firstSeed === undefined) {
			firstSeed = seed;
			firstProjection = simReplayProjection(result);
		}

		if (!seedGreen) {
			allGreen = false;
			const broken = verdicts.filter((v) => !v.result.ok);
			for (const b of broken) {
				const witness = b.result.violations[0]?.message ?? "(no witness)";
				console.error(`  [RED] DST_SEED=${seed >>> 0} invariant=${b.id} VIOLATED`);
				console.error(`        witness: ${witness}`);
				console.error(`        replay:  DST_SEED=${seed >>> 0} bun run scripts/example-sim.ts`);
			}
		} else {
			console.log(`  [green] seed=${seed >>> 0} — all declared invariants hold`);
		}
	}

	// Replay-by-seed proof: re-run the first seed and assert the projection is byte-identical.
	if (firstSeed !== undefined) {
		const replay = await runSimulation(actors, {
			seed: firstSeed,
			seedTasks: SEED_TASKS,
		});
		const replayProjection = simReplayProjection(replay);
		const replayMatches = JSON.stringify(replayProjection) === JSON.stringify(firstProjection);
		console.log("");
		console.log(
			`  replay-by-seed: seed=${firstSeed >>> 0} re-run projection ${replayMatches ? "MATCHES (deterministic)" : "DIVERGED (BUG)"}`,
		);
		if (!replayMatches) allGreen = false;
	}

	console.log("");
	if (allGreen) {
		console.log(
			"RESULT: GREEN — every declared invariant held on every seed; replay is byte-identical.",
		);
		return 0;
	}
	console.log(
		"RESULT: RED — a declared invariant was violated. Replay the printed DST_SEED to reproduce.",
	);
	return 1;
}

main()
	.then((code) => process.exit(code))
	.catch((err) => {
		// A genuine harness crash (not an invariant verdict) — print the seed side-channel and rethrow.
		console.error("mb3-sim example: harness error", err);
		process.exit(2);
	});
