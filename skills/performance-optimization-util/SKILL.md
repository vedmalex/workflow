---
name: performance-optimization-util
description: Profile and optimize code for speed, latency, memory, and energy/power efficiency via data-oriented redesign. Use for hot paths, bottlenecks, profiling, or idle/background CPU, GPU, and battery drain across services, browsers, desktop, and mobile.
---

# Performance optimization

Seek step-change improvements by redesigning data and work so the machine never burns avoidable cycles or energy — not only polishing instructions. Apply the principles idiomatically to the target language and runtime (Rust, C/C++, Go, TS/JS, Python, etc.). Use **10×** as an ambitious hypothesis to push for architectural elimination of wasted work, never as a promised result or a reason to misreport a smaller gain. Preserve the requested behavior and constraints.

## Establish the target

- Identify the hot path, observable behavior, representative input sizes and distributions, latency or throughput target, memory and power/energy budget (including idle CPU/GPU wakeups and background battery impact), and concurrency constraints. Inspect existing benchmarks and production evidence. If no representative workload is available, make assumptions explicit and avoid claiming general speedups.
- Measure a baseline in an optimized build with the same workload and environment used for comparison. Include warmup, repeated runs and variation; separate startup, allocation and I/O when relevant. Profile to locate actual bottlenecks and estimate their contribution to end-to-end time. A local 10× improvement cannot produce a global 10× when the hot path is a small fraction of runtime.
- First question whether work, copies, synchronization, indirection, or an algorithm can be eliminated entirely. Form concrete hypotheses and compare architectural alternatives before tuning small details.

## Redesign candidates

Choose based on access patterns, cardinality, update frequency, lifetime and measurements; these are hypotheses, not universal substitutions.

- **Data-oriented layout:** place frequently accessed fields together; consider structure of arrays for scans over a few fields, array of structures when fields are consumed together, or a hybrid hot/cold split. Measure iteration and mutation costs.
- **Flat storage and handles:** replace pointer-rich graphs or hash lookups with contiguous arrays and integer indices when keys are suitably dense or can be mapped once. Account for sparse key space, deletion, relocation, stale handles and generation counters. Consider packing frequently tested flags or small values into spare index bits only with explicit masks, capacity limits, sentinel handling, overflow checks and compatibility guarantees; benchmark decoding overhead.
- **Allocation and lifetime:** use an arena for objects with a shared lifetime when its allocation and reclamation semantics fit. An arena need not support bulk reclamation in the relevant lifetime; account for retained memory, destructors, reuse and reset behavior. For short-lived temporary collections, consider stack storage with inline capacity and a heap spill path (e.g. an existing small-vector implementation); size for observed distributions, stack limits and move cost.
- **Compact flags:** evaluate bitsets instead of one boolean per element for large or frequently scanned sets. Account for bit manipulation, concurrent updates, false sharing and cases where byte access or vectorization is faster.
- **Caches:** investigate whether an existing cache masks avoidable work or poor layout; prefer removing the underlying cost and compare a cache-free design. Do not add a cache as the first remedy. Remove or replace caches only within authorized scope after checking semantics, invalidation, memory, workload and measured end-to-end impact; retain one when the evidence supports it and explain why.
- **Power & idle efficiency (browsers, UI, mobile, background services):** eliminate busy-loops, high-frequency polling, and uncoalesced timers in favor of event-driven wakeups and backoff. In browsers/UI, pause `requestAnimationFrame`, Canvas/WebGL render loops, animations, timers, and polling when the tab is hidden (`visibilitychange` / `document.hidden`) or offscreen (`IntersectionObserver`), respect `prefers-reduced-motion`, and release wake locks, GPU, AudioContext, and media/network handles when idle. Measure idle CPU/GPU wakeups and background energy impact alongside peak speed.
- Consider batching, reducing passes, precomputing immutable structure, and improving locality before low-level tricks. Check algorithmic complexity and worst-case behavior, not only a favorable microbenchmark.

## Implement and verify

1. State the expected bottleneck, proposed change and tradeoffs. Make a coherent change within the authorized scope, reusing existing project dependencies and conventions where practical.
2. Preserve output, ordering, error handling, lifetime and concurrency behavior. Exercise edge cases such as empty and large inputs, capacity boundaries, index reuse and overflow. Use differential or property tests against the previous behavior where useful. In Rust, keep `unsafe` out unless necessary and justified; document and test its invariants when used.
3. Re-run correctness checks and the same baseline benchmark, including representative and adverse workloads. Report baseline and new measurements with units, environment, input and variation; distinguish microbenchmark from end-to-end impact. Inspect memory use and regressions. If a hypothesis fails, report it and revise or retain the simpler design rather than asserting success.
4. Summarize the actual bottleneck, changes, measured speedup, tradeoffs and remaining uncertainty. If 10× is unreachable under measured constraints, explain the limiting fraction and identify the next plausible architectural lever.

## Practical Speed & Memory Checklist

- See [GENERAL_SPEED_CHECKLIST.md](GENERAL_SPEED_CHECKLIST.md) for a language-agnostic checklist covering honest profiling/benchmarking (avoiding Debug distortion, verifying output/exit code, measuring `MaxRSS`), the top-7 recurring hot-path bottlenecks (repeated resource opens/mmap, `getenv` scans, heap maps/lists in tight loops, per-item arenas, search allocation storms, over-hydration/`O(N)` batch buffers, lazy-cache races), and build/test speed.
