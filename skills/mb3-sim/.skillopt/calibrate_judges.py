"""Calibrate the mb3-sim judges.

Five directions, all of which must hold:
  GOLDEN        correct skill + real ids                    -> hard == 1.0
  WRONG SKILL   a sibling DST skill                         -> hard <  1.0
  HALLUCINATED  a correct id PLUS a fabricated one          -> hard <  1.0   <-- the point
  AMBIGUOUS     two SKILL: lines                            -> hard <  1.0
  RAMBLING      right answer buried in prose                -> hard <  1.0

HALLUCINATED is the check that cannot be satisfied by reading the skill document:
the whitelist comes from plugins/_shared/runtime/sim/, so an invented id fails even
when a valid one is present alongside it.
"""
import json
import os
import re
import sys

sys.path.insert(0, os.environ.get("SKILLOPT_REPO", os.path.expanduser("~/work/SkillOpt")))
from skillopt_sleep.judges import score_rule_judge
from skillopt_sleep.tasks_file import load_tasks_file

HERE = os.path.dirname(os.path.abspath(__file__))
TASKS = os.path.join(HERE, "tasks.json")

SIBLING = {"mb3-sim": "mb3-dst", "mb3-dst": "mb3-sim", "mb3-dst-log": "mb3-dst"}
FAKE_INV = "INV-LOCK"      # plausible, does not exist
FAKE_FAULT = "F-CRASH"     # truncation of a real name, does not exist


def reply(skill, invs="-", fault="-", reason="Соответствует профилю навыка."):
    return f"SKILL: {skill}\nINVARIANTS: {invs}\nFAULT: {fault}\nREASON: {reason}"


def expected_parts(task):
    """Recover what the golden answer must contain from the task's own checks."""
    inv = fault = None
    for c in task.judge["checks"]:
        if c["op"] != "regex":
            continue
        m = re.search(r"INVARIANTS:\[\^\\n\]\*\\b([A-Z0-9\\-]+)\\b", c["arg"])
        if m:
            inv = m.group(1).replace("\\", "")
        m = re.search(r"FAULT:\\s\*([A-Z\\-]+)\\s\*\$", c["arg"])
        if m:
            fault = m.group(1).replace("\\", "")
    return inv, fault


tasks, meta = load_tasks_file(TASKS)
print(f"loaded {len(tasks)} tasks; reviewed={meta.get('reviewed')}")
codef = meta.get("_notes", {}).get("code_facts", {})
print(f"whitelists from code: {len(codef.get('simtrace_invariants', []))} invariants, "
      f"{len(codef.get('fault_kinds', []))} fault kinds")

bad = []
for t in tasks:
    for c in t.judge.get("checks", []):
        if c["op"] == "regex":
            try:
                re.compile(str(c["arg"]))
            except re.error as exc:
                bad.append((t.id, str(exc)))
print("regex sanity:", "all compile" if not bad else f"INVALID {bad}")

failures = list(bad)
print()
for t in tasks:
    expect = next(x.split(":", 1)[1] for x in t.tags if x.startswith("expect:"))
    inv, fault = expected_parts(t)
    gold_inv = inv or "-"
    gold_fault = fault or "-"

    cases = [
        ("golden", reply(expect, gold_inv, gold_fault), 1.0),
        ("wrong skill", reply(SIBLING[expect], gold_inv, gold_fault), None),
        ("hallucinated id",
         reply(expect, f"{gold_inv}, {FAKE_INV}" if inv else FAKE_INV,
               gold_fault if fault else "-"), None),
        ("ambiguous", reply(expect, gold_inv, gold_fault) + f"\nSKILL: {SIBLING[expect]}", None),
        ("rambling",
         "Тут стоит разобраться подробнее. " * 12 + f"В итоге подойдёт {expect}.", None),
    ]
    if fault:
        cases.append(("hallucinated fault", reply(expect, gold_inv, FAKE_FAULT), None))

    marks = []
    for label, resp, want in cases:
        hard, soft, why = score_rule_judge(t.judge, resp, [])
        ok = (hard == 1.0) if want == 1.0 else (hard < 1.0)
        marks.append(f"{label}={hard:.0f}/{soft:.2f}{'' if ok else ' FAIL'}")
        if not ok:
            failures.append((t.id, label, why[:150]))
    cls = "B" if "class:boundary" in t.tags else "I"
    print(f"[{cls}] {t.id[:30]:30s} {t.split:5s} -> {expect:12s} " + "  ".join(marks))

print("\n" + "=" * 96)
if failures:
    print(f"CALIBRATION FAILURES: {len(failures)}")
    for f in failures:
        print("  ", f)
    sys.exit(1)
print("all judges calibrated: golden=1.0; wrong/hallucinated/ambiguous/rambling all <1.0")
