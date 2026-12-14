# Check Mechanisms & Tooling Guidance

This reference specifies the 14 operational verification mechanisms and standard stack tooling integrations.

## 1. The 14 Check Mechanisms (§20)

| Mechanism | Description & Operational Bounds | Typical Methods |
|---|---|---|
| `reference-model` | Independent, simple reference model. Generate random commands, apply to both model and implementation, assert identical states. *Bound*: Model must not duplicate the implementation's algorithm or share its bugs. | STATE, PROP, DBC |
| `bounded-model-check` | Explore state invariants within explicit limits (depth $k$, $N$ actors). Counterexamples must be checked for reachability in actual code. | STATE, DBC, FTA |
| `schedule-exploration` | Controlled yield points and synchronization barriers. Record and replay thread/async interleavings. *Bound*: Covers only instrumented points; uninstrumented I/O remains unconstrained. | STATE, PROP |
| `history-check` | Check concurrent operation history against a formal consistency model (e.g. Linearizability, Sequential Consistency). *Bound*: Ambiguous/in-flight ops must be treated per model rules. | STATE, DBC |
| `fault-crash-restart` | Inject process crashes immediately before/after I/O mutations. Restart and inspect disk/DB state. *Bound*: In-memory fakes verify application protocol, not OS `fsync` hardware durability. | FMEA, FTA, STATE |
| `virtual-time` | Mock clock/timer controller to advance time deterministically. Tests TTLs, timeouts, cancellations, clock skew. | STATE, STPA, PROP |
| `algebraic-relations` | Test algebraic invariants: idempotence ($f(f(x))=f(x)$), round-trip ($dec(enc(x))=x$), monotonicity, commutativity. *Bound*: Establish whether equality is exact, semantic, or canonicalized. | PROP, DBC |
| `constraint-counterexample` | Formulate preconditions and invariants in SMT / constraint logic to solve for violating inputs. *Bound*: Model must faithfully reflect integer overflow and floating point semantics. | DBC, PROP |
| `interaction-coverage` | Systematic combinatorial (pairwise / $t$-wise) coverage of input flags, states, and error conditions. *Bound*: Pairwise coverage does not guarantee detecting higher-order interactions. | PROP, FTA |
| `schema-version-matrix` | Writer/reader matrix across schema versions $V_1 \times V_2$ to test upgrade, mixed-version coexistence, and rollback. | DIFF, PROP, DBC |
| `trace-monitor` | Runtime observer validating event sequences against temporal properties (e.g. "event A must be preceded by B"). *Bound*: Log order does not prove commit order without synchronized clocks. | DBC, STATE, FMEA |
| `resource-accounting` | Measure handles, listeners, DB connections, or goroutines before and after operations (success, error, cancel). Baseline drift indicates leak. | DBC, FMEA, PROP |
| `oracle-triangulation` | Reconcile discrepancies between documentation, legacy implementation, and formal specification. Do not resolve disagreement by majority vote; establish normative authority. | DBC, DIFF, PROP |
| `counterexample-minimization` | Shrink inputs or event sequences to minimal reproducible form while preserving violation. Do not alter preconditions or invent invalid inputs during shrinking. | PROP, all methods |

---

## 2. Tooling per Stack (Adapted from Baseline Guidance)

Use existing project dependencies and standard library wherever possible. Never add new production dependencies.

### TypeScript / JavaScript
- **Property-based & Model-based**: `fast-check` (`fc.assert`, `fc.commands` + `fc.modelRun`, `fc.asyncModelRun`).
- **Race conditions**: `fast-check` scheduler for controlled async interleavings.
- **Mutation testing**: StrykerJS (`npx stryker run --mutate "..."`).
- **File naming**: `<name>.verify.test.ts` or `<name>.verify.spec.js`.

### Python
- **Property-based & Stateful**: `Hypothesis` (`@given`, `RuleBasedStateMachine`).
- **Mutation testing**: `mutmut`.
- **File naming**: `tests/test_<name>_verify.py`.

### Go
- **Properties**: `testing/quick` (stdlib) or `pgregory.net/rapid` (stateful shrinking via `t.Repeat`).
- **Fuzzing**: Native Go fuzzing (`go test -fuzz=Fuzz*Verify`).
- **Races**: `go test -race -count=20`.
- **Deterministic time / goroutines**: `testing/synctest` (Go 1.25+).
- **Leak detection**: `go.uber.org/goleak`.
- **File naming**: `<name>_verify_test.go`.

### Java / Kotlin
- **Properties**: `jqwik` (JUnit 5) or `kotest-property`.
- **Concurrency stress**: `ExecutorService` + `CountDownLatch`; `jcstress` for JMM invariants.
- **Mutation testing**: `PIT` (gradle-pitest-plugin).
- **File naming**: `<Name>VerifyTest.java` / `.kt`.

### C# / .NET
- **Properties**: `FsCheck` or `CsCheck`.
- **Mutation testing**: `Stryker.NET`.
- **File naming**: `<Name>VerifyTests.cs`.

### SQL (PostgreSQL, MySQL, SQL Server)
- **Interleavings**: Explicit transactions across parallel sessions with controlled delays (`pg_sleep`, `WAITFOR DELAY`).
- **Invariants to verify**: Isolation levels, `FOR UPDATE` check-and-insert locks, unique indexes for idempotency.
