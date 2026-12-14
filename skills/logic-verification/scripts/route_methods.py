#!/usr/bin/env python3
"""
route_methods.py - Deterministic method router for logic-verification skill.
Standard library only (Python 3.10+).

Implements requirements from sections 4, 6.1, 6.2, 6.3, 6.4 of logic-verification-tech-spec-v1-1.md.
"""

import sys
import json
import argparse
from typing import Any, Dict, List, Optional, Tuple

VALID_TASKS = {"spec", "feature", "bugfix", "refactor", "tests", "incident"}
VALID_DEPTHS = {"quick", "standard", "deep"}
ALL_METHODS = ["DBC", "STATE", "PROP", "FMEA", "FTA", "STPA", "STRIDE", "MUT", "DIFF"]
FIXED_TIE_BREAK = ["STATE", "PROP", "FMEA", "FTA", "STPA", "STRIDE", "MUT", "DIFF"]

BASE_TASK_METHODS: Dict[str, List[str]] = {
    "spec": ["STATE", "FTA"],
    "feature": ["PROP"],
    "bugfix": ["PROP", "FMEA", "MUT"],
    "refactor": ["DIFF", "PROP"],
    "tests": ["MUT", "PROP"],
    "incident": ["FTA", "STPA", "FMEA"],
}


def normalize_methods(methods_input: Any) -> Tuple[str, List[str]]:
    """
    Returns (mode, method_list).
    mode: 'auto' or 'manual'
    """
    if methods_input is None or methods_input == "AUTO" or methods_input == ["AUTO"]:
        return "auto", []

    if isinstance(methods_input, str):
        raw_list = [m.strip().upper() for m in methods_input.split(",") if m.strip()]
    elif isinstance(methods_input, list):
        raw_list = [str(m).strip().upper() for m in methods_input if str(m).strip()]
    else:
        raise ValueError(f"Invalid METHODS format: {methods_input}")

    if "AUTO" in raw_list:
        if len(raw_list) > 1:
            raise ValueError("METHODS=AUTO cannot be mixed with explicit method codes")
        return "auto", []

    # Validate codes
    for m in raw_list:
        if m not in ALL_METHODS:
            raise ValueError(f"Unknown method code: {m}. Valid methods are: {', '.join(ALL_METHODS)}")

    # Deduplicate while preserving user order, DBC always first
    seen = set()
    result = []
    if "DBC" not in raw_list:
        result.append("DBC")
        seen.add("DBC")

    for m in raw_list:
        if m not in seen:
            seen.add(m)
            result.append(m)

    return "manual", result


def route(data: Dict[str, Any]) -> Dict[str, Any]:
    task = str(data.get("task", "")).lower().strip()
    if task not in VALID_TASKS:
        raise ValueError(f"Invalid or missing TASK: '{task}'. Must be one of: {', '.join(sorted(VALID_TASKS))}")

    depth = str(data.get("depth", "standard")).lower().strip()
    if depth not in VALID_DEPTHS:
        raise ValueError(f"Invalid DEPTH: '{depth}'. Must be one of: {', '.join(sorted(VALID_DEPTHS))}")

    methods_field = data.get("methods", "AUTO")
    route_mode, manual_list = normalize_methods(methods_field)

    baseline_available = bool(data.get("baseline_available", False))
    execution_available = bool(data.get("execution_available", True))

    signals = data.get("signals", [])
    if not isinstance(signals, list):
        raise ValueError("signals must be a list of signal objects")

    contract_priorities = data.get("contract_priorities", {})
    if not isinstance(contract_priorities, dict):
        contract_priorities = {}

    warnings: List[str] = []
    blockers: List[str] = []

    # Validate signals
    valid_signals = []
    for idx, sig in enumerate(signals):
        sig_method = str(sig.get("method", "")).upper().strip()
        source = sig.get("source") or sig.get("source_ref")
        contract_ids = sig.get("contract_ids", [])

        if not sig_method or sig_method not in ALL_METHODS:
            raise ValueError(f"Signal #{idx} has invalid method: '{sig_method}'")
        if not source:
            raise ValueError(f"Signal #{idx} for {sig_method} lacks mandatory 'source' link")
        if not contract_ids or not isinstance(contract_ids, list):
            raise ValueError(f"Signal #{idx} for {sig_method} lacks mandatory 'contract_ids' list")

        valid_signals.append({
            "method": sig_method,
            "source": source,
            "contract_ids": contract_ids,
            "impact": str(sig.get("impact", "medium")).lower(),
            "direct_defect": bool(sig.get("direct_defect", False)),
        })

    # Execution policy
    if depth == "quick":
        execution_policy = "forbidden"
    elif depth == "standard":
        execution_policy = "minimal_checks" if execution_available else "blocked"
    else:  # deep
        execution_policy = "full_mutation_checks" if execution_available else "blocked"

    if depth != "quick" and not execution_available:
        blockers.append("execution_runtime_unavailable")

    if route_mode == "manual":
        selected = manual_list
        deferred: List[Dict[str, str]] = []

        if depth == "deep" and "MUT" not in selected:
            warnings.append("Mutation testing (MUT) in deep mode was disabled by explicit manual METHODS selection")

        if "DIFF" in selected and not baseline_available:
            blockers.append("DIFF_baseline_missing")

        return {
            "task": task,
            "depth": depth,
            "route_mode": "manual",
            "selected": selected,
            "deferred": deferred,
            "execution_policy": execution_policy,
            "blockers": blockers,
            "warnings": warnings,
        }

    # AUTO Routing
    # 1. Base candidates
    base_candidates = BASE_TASK_METHODS.get(task, [])

    # 2. Collect signals by method
    method_signals: Dict[str, List[Dict[str, Any]]] = {}
    for s in valid_signals:
        m = s["method"]
        method_signals.setdefault(m, []).append(s)

    # All candidate methods besides DBC
    candidates_set = set(base_candidates) | set(method_signals.keys())
    if "DBC" in candidates_set:
        candidates_set.remove("DBC")

    # In deep mode, MUT is mandatory candidate
    if depth == "deep":
        candidates_set.add("MUT")

    # Score candidates for sorting
    # Tuple:
    # 1. Has confirmed signal or direct link to defect: 1 if yes, 0 otherwise (descending)
    # 2. Count of affected high-impact contracts (descending)
    # 3. Total count of affected contracts (descending)
    # 4. In task base candidates: 1 if yes, 0 otherwise (descending)
    # 5. Position in base candidates (smaller is better, ascending)
    # 6. Fixed tie-break index in FIXED_TIE_BREAK (smaller is better, ascending)
    scored_candidates = []
    for m in candidates_set:
        sigs = method_signals.get(m, [])
        has_signal = 1 if len(sigs) > 0 else 0
        direct_defect = 1 if any(s["direct_defect"] for s in sigs) else 0
        signal_or_defect = 1 if (has_signal or direct_defect) else 0

        # Collect unique contracts
        all_contracts = set()
        for s in sigs:
            for cid in s["contract_ids"]:
                all_contracts.add(cid)

        high_impact_contracts = sum(
            1 for cid in all_contracts if contract_priorities.get(cid, "").lower() == "high"
        )
        total_contracts = len(all_contracts)

        in_base = 1 if m in base_candidates else 0
        base_pos = base_candidates.index(m) if m in base_candidates else 999
        tie_break_pos = FIXED_TIE_BREAK.index(m) if m in FIXED_TIE_BREAK else 999

        sort_key = (
            -signal_or_defect,
            -high_impact_contracts,
            -total_contracts,
            -in_base,
            base_pos,
            tie_break_pos,
        )
        scored_candidates.append((sort_key, m))

    scored_candidates.sort(key=lambda x: (x[0], x[1]))
    sorted_methods = [m for _, m in scored_candidates]

    # Apply depth limits
    # quick: DBC + at most 1 additional
    # standard: DBC + at most 3 additional
    # deep: DBC + all candidates + MUT
    if depth == "quick":
        max_additional = 1
    elif depth == "standard":
        max_additional = 3
    else:  # deep
        max_additional = len(sorted_methods)

    selected = ["DBC"]
    deferred = []

    for idx, m in enumerate(sorted_methods):
        if idx < max_additional:
            selected.append(m)
        else:
            deferred.append({
                "method": m,
                "reason": f"budget_limit_for_{depth}",
            })

    # Check baseline for DIFF
    if "DIFF" in selected and not baseline_available:
        blockers.append("DIFF_baseline_missing")

    return {
        "task": task,
        "depth": depth,
        "route_mode": "auto",
        "selected": selected,
        "deferred": deferred,
        "execution_policy": execution_policy,
        "blockers": blockers,
        "warnings": warnings,
    }


def main():
    parser = argparse.ArgumentParser(description="Deterministic method router for logic-verification")
    parser.add_argument("--input", "-i", help="Path to input JSON file. If omitted, reads stdin.")
    args = parser.parse_args()

    if args.input:
        try:
            with open(args.input, "r", encoding="utf-8") as f:
                data = json.load(f)
        except Exception as e:
            sys.stderr.write(f"Error reading input file: {e}\n")
            sys.exit(1)
    else:
        try:
            data = json.load(sys.stdin)
        except Exception as e:
            sys.stderr.write(f"Error reading JSON from stdin: {e}\n")
            sys.exit(1)

    try:
        result = route(data)
        json.dump(result, sys.stdout, indent=2, ensure_ascii=False)
        sys.stdout.write("\n")
    except ValueError as ve:
        sys.stderr.write(f"Routing Error: {ve}\n")
        sys.exit(1)
    except Exception as e:
        sys.stderr.write(f"Unexpected Error: {e}\n")
        sys.exit(2)


if __name__ == "__main__":
    main()
