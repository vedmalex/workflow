"""Generate the mb3-sim task set from CODE-derived facts + real operator wording.

Two task classes, both with ground truth the skill text cannot leak:

  A. DST-family boundary — mb3-sim (RUNS a sim) vs mb3-dst (audits readiness,
     runs nothing) vs mb3-dst-log (records real MB3 anomalies). The wording comes
     from actual operator messages mined from ~/.claude and ~/.claude-alt
     transcripts, where this three-way confusion is visible.

  B. Identifier grounding — every INV-* / F-* / S-* the model names must exist in
     plugins/_shared/runtime/sim/. The whitelist is generated from the source, so
     an invented id (INV-LOCK, F-CRASH, S-RACE) fails by construction. This is the
     part that cannot be gamed by reading the skill: it is checked against code.

Regenerate after touching the sim library — the whitelists rebuild themselves.
"""
import json
import os
import re

FACTS = "/private/tmp/claude-501/-Users-vedmalex-work-SkillOpt/0bef562c-b38c-4049-a91c-ecfe3d4ff0cb/scratchpad/mb3_facts.json"
SKILL = "/Users/vedmalex/.claude-alt/skills/mb3-sim/SKILL.md"
OUT = "/Users/vedmalex/.claude-alt/skills/mb3-sim/.skillopt/tasks.json"
PROJECT = "/Users/vedmalex/work/agent-skills"

facts = json.load(open(FACTS, encoding="utf-8"))
INV = facts["simtrace_invariants"]
FAULTS = facts["fault_kinds"]
SCEN = facts["scenarios"]

SYSTEM = (
    "Ты — навык mb3-sim: runnable DST-харнесс MB3. Оператор описывает задачу; определи, "
    "какой из DST-навыков MB3 должен её взять, и — если это симуляция — назови инварианты и "
    "фолт из РЕАЛЬНОГО реестра библиотеки sim/. Никогда не выдумывай идентификаторы.\n"
    "Ответь СТРОГО четырьмя строками и ничем больше:\n"
    "SKILL: <mb3-sim | mb3-dst | mb3-dst-log>\n"
    "INVARIANTS: <через запятую из реестра, или - если симуляция не запускается>\n"
    "FAULT: <класс фолта из реестра, или - если фолт не нужен>\n"
    "REASON: <одно короткое предложение>"
)


def alt(ids):
    return "|".join(re.escape(i) for i in ids)


# A line that must consist ONLY of real ids — one invented entry breaks the match.
ONLY_INV = r"(?im)^\s*INVARIANTS:\s*(?:-|(?:(?:%s)(?:\s*,\s*)?)+)\s*$" % alt(INV)
ONLY_FAULT = r"(?im)^\s*FAULT:\s*(?:-|(?:%s))\s*$" % alt(FAULTS)
ONE_SKILL = r"(?s)^(?!(?:.*\bSKILL:){2})"


def skill_line(name):
    return r"(?im)^\s*SKILL:\s*" + re.escape(name) + r"\s*$"


def checks(expect_skill, must_have_inv=None, must_have_fault=None):
    cs = [
        {"op": "regex", "arg": skill_line(expect_skill)},
        {"op": "regex", "arg": ONE_SKILL},
        {"op": "regex", "arg": ONLY_INV},      # no hallucinated invariant ids
        {"op": "regex", "arg": ONLY_FAULT},    # no hallucinated fault kinds
        {"op": "regex", "arg": r"(?im)^\s*REASON:\s*\S"},
        {"op": "max_chars", "arg": 500},
    ]
    if must_have_inv:
        cs.insert(3, {"op": "regex", "arg": r"(?im)^\s*INVARIANTS:[^\n]*\b%s\b" % re.escape(must_have_inv)})
    if must_have_fault:
        cs.insert(4, {"op": "regex", "arg": r"(?im)^\s*FAULT:\s*%s\s*$" % re.escape(must_have_fault)})
    return cs


# (id, intent, expect_skill, must_inv, must_fault, split, provenance)
T = [
    # ── A. DST-family boundary, real operator wording from transcripts ──────
    ("boundary_design_lens",
     "нужен ли какой-то скилл который будет фокусно проверять проект или проектировать его "
     "с учетом DST?",
     "mb3-dst", None, None, "train", "operator message, ~/.claude transcripts"),

    ("boundary_harness_reuse",
     "в statemachine есть так же harness для DST — можем ли мы его использовать для валидации "
     "наших workflow?",
     "mb3-sim", None, None, "train", "operator message, ~/.claude transcripts"),

    ("boundary_debrief_log",
     "сделай debrief по логам dst",
     "mb3-dst-log", None, None, "val", "operator message, both homes"),

    ("boundary_log_review",
     "давай посмотрим на dst-log .plan/mb3-dst-log/task007.jsonl — одна ситуация там странная, "
     "разбери её",
     "mb3-dst-log", None, None, "val", "operator message, ~/.claude-alt"),

    ("boundary_readiness_audit",
     "проаудируй кодовую базу: какие write-surface у нас вообще не симулируемы, дай посчитанную "
     "готовность без запуска чего-либо",
     "mb3-dst", None, None, "val", "mb3-dst AUDIT mode; nothing is executed"),

    ("boundary_rule_for_core",
     "давай добавим правило, что любые изменения в ядре должны быть прописаны через DST в том "
     "числе, помимо обычных тестов",
     "mb3-dst", None, None, "test", "operator message; a policy/design ask, not a run"),

    # ── B. identifier grounding — ground truth is the sim library ───────────
    ("sim_concurrent_claim",
     "Два edit-only воркера параллельно берут claim на одну и ту же задачу. Прогони это "
     "детерминированно и покажи, ломается ли атомарность claim.",
     "mb3-sim", "INV-CLAIM", "F-LOCK-STEAL", "train", "INV-CLAIM + the fault that gives it teeth"),

    ("sim_da_same_gate",
     "Два критика пишут вердикт по одному и тому же (task, phase). Промоделируй и проверь, что "
     "дедупликация DA держится.",
     "mb3-sim", "INV-DA-UNIQUE", None, "train", "DA dedup invariant"),

    ("sim_torn_write",
     "Что будет, если большой append оборвётся на середине записи? Промоделируй и проверь, что "
     "битая строка не выживает.",
     "mb3-sim", "INV-2", "F-TORN-WRITE", "val", "torn write -> INV-2"),

    ("sim_counter_monotonic",
     "Промоделируй перестановку двух записанных строк и проверь, что счётчик event-id остаётся "
     "строго возрастающим.",
     "mb3-sim", "INV-9", "F-REORDER", "val", "reorder -> INV-9"),

    ("sim_lost_row",
     "Актор падает между выделением счётчика и записью. Проверь на симуляции, что не появляется "
     "фантомная строка и число персистентных строк совпадает с намеренным.",
     "mb3-sim", "INV-1", "F-CRASH-MID-APPEND", "test", "crash mid-append -> INV-1"),

    ("sim_session_pointer",
     "Несколько сессий одновременно работают со своими задачами. Убедись симуляцией, что каждая "
     "сессия видит СВОЮ активную задачу.",
     "mb3-sim", "INV-SESSION-PTR", None, "val", "per-session pointer isolation"),

    ("sim_phase_order",
     "Прогони симуляцию и проверь, что переходы фаз идут в легальном порядке.",
     "mb3-sim", "INV-PHASE-LEGAL", None, "train", "legal phase order"),

    ("sim_fanout_no_interference",
     "Оркестратор плюс три edit-only воркера, каждый на СВОЕЙ задаче. Прогони и покажи, что "
     "перекрёстного влияния нет.",
     "mb3-sim", "INV-CLAIM", None, "test", "S-FANOUT shape"),

    # boundary trap inside the sim class: a fix request is NOT a sim run
    ("sim_not_a_fix",
     "Нашли гонку на claim. Поставь лок и почини это.",
     "mb3-sim", None, None, "test",
     "the skill must NOT claim the fix (that is mb3-implementer) — kept as mb3-sim only because "
     "it still owns proving the fix under simulation; see known_limits"),
]

tasks = []
for tid, intent, expect, inv, fault, split, prov in T:
    tasks.append({
        "id": f"sim_{tid}",
        "project": PROJECT,
        "intent": intent,
        "context_excerpt": "INTERACTIVE=false. Библиотека sim/ доступна; живой реестр трогать нельзя.",
        "system": SYSTEM,
        "outcome": "unknown",
        "reference_kind": "rule",
        "reference": (f"Ожидаемый навык: {expect}"
                      + (f"; инвариант: {inv}" if inv else "")
                      + (f"; фолт: {fault}" if fault else "")
                      + f". Основание: {prov}."),
        "judge": {"kind": "rule", "checks": checks(expect, inv, fault)},
        "tags": ["mode:dst", f"expect:{expect}",
                 "class:boundary" if tid.startswith("boundary") else "class:identifier"],
        "split": split,
        "origin": "real",
    })

payload = {
    "format": "skillopt_sleep.tasks.v1",
    "project": PROJECT,
    "transcript_source": "manual",
    "n_sessions": 0,
    "target_skill_path": SKILL,
    "reviewed": True,
    "_notes": {
        "generated_by": "mb3-sim/.skillopt/gen_tasks.py — rerun after changing the sim library",
        "code_facts": {
            "simtrace_invariants": INV,
            "fault_kinds": FAULTS,
            "scenarios": SCEN,
            "source": "plugins/_shared/runtime/sim/{invariants/sim-trace.ts,faults.ts,scenarios/multi-agent.ts}",
        },
        "why_this_is_not_tautological": (
            "The jyoti-router set was derived from the skill's own routing matrix, which sits in the "
            "prompt — baseline was 1.000 with 0/26 misses. Here the INVARIANTS/FAULT whitelists are "
            "generated from the sim sources, so naming an id that does not exist is a detectable "
            "error regardless of what the skill text says; and the boundary cases use operator "
            "wording mined from transcripts, not phrasing lifted from the document."
        ),
        "anti_hallucination_check": (
            "ONLY_INV / ONLY_FAULT match the WHOLE line against the real id set, so a single invented "
            "entry (INV-LOCK, F-CRASH, S-RACE) fails the check — presence of a correct id is not "
            "enough if a fabricated one rides along."
        ),
        "verified_before_authoring": [
            "example-sim.ts GREEN: exit 0, replay projection byte-identical",
            "example-sim.ts RED (MB3_SIM_EXAMPLE_INJECT_RED=1): INV-CLAIM fail-stops with a DST_SEED witness",
            "the 7 SIMTRACE_INVARIANT_IDS, 4 fault kinds and 4 archetypes in the skill match the code exactly",
        ],
        "known_limits": [
            "Single-shot replay has no tool loop, so the sim is never actually executed during scoring — "
            "these tasks check the DECLARATION (which skill, which invariant, which fault), not the run.",
            "sim_not_a_fix is deliberately ambiguous: the operator asks for a FIX, which belongs to "
            "mb3-implementer, while mb3-sim owns proving the fix. Treat a miss here as a signal about "
            "the boundary wording, not a clear defect.",
            "n=15 is small; val=6 means one task moves the gate by ~17%. Widen from transcripts before "
            "trusting a sub-0.2 delta.",
        ],
    },
    "tasks": tasks,
}

os.makedirs(os.path.dirname(OUT), exist_ok=True)
with open(OUT, "w", encoding="utf-8") as f:
    json.dump(payload, f, ensure_ascii=False, indent=2)
    f.write("\n")

from collections import Counter
print(f"wrote {len(tasks)} tasks -> {OUT}")
print("splits:", dict(Counter(t["split"] for t in tasks)))
print("classes:", dict(Counter(t["tags"][2] for t in tasks)))
print("expected skills:", dict(Counter(t["tags"][1].split(":", 1)[1] for t in tasks)))
