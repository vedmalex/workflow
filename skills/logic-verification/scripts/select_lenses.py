#!/usr/bin/env python3
"""
select_lenses.py - Deterministic lens and interaction selector for logic-verification skill.
Standard library only (Python 3.10+).

Implements requirements from sections 18.1, 18.3, 18.4, 19, 21.2 of logic-verification-tech-spec-v1-1.md.
"""

import sys
import json
import argparse
from typing import Any, Dict, List, Optional, Tuple

VALID_DEPTHS = {"quick", "standard", "deep"}
VALID_DISCOVERY_MODES = {"auto", "only", "off"}
VALID_APPLICABILITY = {"grounded", "tentative", "rejected"}
COST_ORDER = {"low": 0, "medium": 1, "high": 2}
IMPACT_ORDER = {"high": 0, "medium": 1, "low": 2}

CATALOG_LENSES = {
    "boundaries", "representation", "conservation", "state-lifecycle",
    "atomicity", "replay", "ordering", "concurrency", "time", "progress",
    "recovery", "ownership", "cache-consistency", "resources",
    "compatibility", "determinism", "control-feedback", "observability",
    "data-provenance"
}


def validate_card(card: Dict[str, Any], idx: int) -> Dict[str, Any]:
    lid = str(card.get("id", "")).strip()
    if not lid:
        raise ValueError(f"Card #{idx} missing mandatory 'id'")

    kind = str(card.get("kind", "catalog")).lower().strip()
    if kind not in {"catalog", "custom"}:
        raise ValueError(f"Card '{lid}' invalid kind '{kind}'. Must be 'catalog' or 'custom'")

    if kind == "custom" and not lid.startswith("custom:"):
        raise ValueError(f"Custom lens card '{lid}' must start with 'custom:' slug prefix")

    applicability = str(card.get("applicability", "grounded")).lower().strip()
    if applicability not in VALID_APPLICABILITY:
        raise ValueError(f"Card '{lid}' invalid applicability '{applicability}'")

    source_refs = card.get("source_refs", [])
    if applicability == "grounded" and not source_refs:
        raise ValueError(f"Card '{lid}' is marked 'grounded' but has empty source_refs")

    if kind == "custom":
        question = card.get("question", "").strip()
        perturbations = card.get("perturbations", [])
        if not question:
            raise ValueError(f"Custom card '{lid}' missing mandatory 'question'")
        if not perturbations:
            raise ValueError(f"Custom card '{lid}' missing mandatory 'perturbations'")

    return {
        "id": lid,
        "kind": kind,
        "title": str(card.get("title", lid)),
        "applicability": applicability,
        "source_refs": source_refs,
        "scope": str(card.get("scope", "")),
        "question": str(card.get("question", "")),
        "contract_ids": card.get("contract_ids", []),
        "assumptions": card.get("assumptions", []),
        "perturbations": card.get("perturbations", []),
        "oracle": str(card.get("oracle", "unknown")),
        "candidate_methods": card.get("candidate_methods", []),
        "candidate_mechanisms": card.get("candidate_mechanisms", []),
        "impact": str(card.get("impact", "medium")).lower(),
        "cost": str(card.get("cost", "medium")).lower(),
        "changed_path": bool(card.get("changed_path", False)),
        "direct_defect": bool(card.get("direct_defect", False)),
        "open_questions": card.get("open_questions", []),
        "blockers": card.get("blockers", []),
    }


def select_lenses(data: Dict[str, Any]) -> Dict[str, Any]:
    depth = str(data.get("depth", "standard")).lower().strip()
    if depth not in VALID_DEPTHS:
        raise ValueError(f"Invalid DEPTH: '{depth}'. Must be one of: {', '.join(sorted(VALID_DEPTHS))}")

    discovery_mode = str(data.get("discovery_mode", "auto")).lower().strip()
    if discovery_mode not in VALID_DISCOVERY_MODES:
        raise ValueError(f"Invalid DISCOVERY mode: '{discovery_mode}'. Must be one of: {', '.join(sorted(VALID_DISCOVERY_MODES))}")

    raw_lenses = data.get("lenses", "AUTO")
    is_auto_lenses = (raw_lenses == "AUTO" or raw_lenses == ["AUTO"] or raw_lenses is None)

    warnings: List[str] = []
    blockers: List[str] = []

    # DISCOVERY=off rules (§18.1)
    if discovery_mode == "off":
        if not is_auto_lenses:
            raise ValueError("Manual LENSES list is forbidden when DISCOVERY=off. LENSES must be AUTO.")
        return {
            "discovery_mode": "off",
            "depth": depth,
            "selected_lenses": [],
            "deferred_lenses": [],
            "rejected_lenses": [],
            "selected_interactions": [],
            "deferred_interactions": [],
            "execution_policy": "disabled",
            "blockers": [],
            "warnings": ["Discovery is turned off; proceeding with DBC and signal router."],
        }

    # Execution policy
    if discovery_mode == "only" or depth == "quick":
        execution_policy = "forbidden"
    elif depth == "standard":
        execution_policy = "minimal_checks"
    else:
        execution_policy = "full_mutation_checks"

    raw_cards = data.get("cards", [])
    if not isinstance(raw_cards, list):
        raise ValueError("cards must be a list of lens card objects")

    cards = [validate_card(c, idx) for idx, c in enumerate(raw_cards)]

    if not cards:
        warnings.append("Empty lens inventory provided. Partial discovery only.")

    rejected_lenses = [c for c in cards if c["applicability"] == "rejected"]
    eligible_cards = [c for c in cards if c["applicability"] != "rejected"]

    selected_lenses: List[Dict[str, Any]] = []
    deferred_lenses: List[Dict[str, Any]] = []

    if not is_auto_lenses:
        # Manual LENSES list
        if isinstance(raw_lenses, str):
            manual_list = [l.strip() for l in raw_lenses.split(",") if l.strip()]
        elif isinstance(raw_lenses, list):
            manual_list = [str(l).strip() for l in raw_lenses if str(l).strip()]
        else:
            raise ValueError(f"Invalid LENSES format: {raw_lenses}")

        card_map = {c["id"]: c for c in eligible_cards}
        rejected_ids = {c["id"] for c in rejected_lenses}

        for lid in manual_list:
            if lid in rejected_ids:
                warnings.append(f"Manually requested lens '{lid}' is marked 'rejected' by evidence")
                deferred_lenses.append({"id": lid, "reason": "rejected_applicability"})
            elif lid in card_map:
                c = card_map[lid]
                c_sel = dict(c)
                c_sel["selection"] = "selected"
                c_sel["reason"] = "manual_request"
                selected_lenses.append(c_sel)
            else:
                warnings.append(f"Manually requested lens '{lid}' has no grounded card in inventory")
                deferred_lenses.append({"id": lid, "reason": "missing_inventory_card"})

        # Cards not in manual list are deferred
        selected_ids = {c["id"] for c in selected_lenses}
        for c in eligible_cards:
            if c["id"] not in selected_ids:
                deferred_lenses.append({"id": c["id"], "reason": "not_in_manual_list"})

    else:
        # AUTO LENSES selection
        # Priority (§18.4):
        # 1. Direct stated property / known defect
        # 2. grounded with high impact
        # 3. other grounded
        # 4. tentative (only if budget remains)
        # Tie-breaks:
        # 1. changed_path (True before False)
        # 2. lower cost (low < medium < high)
        # 3. stable ID alphabetically
        def score_card(c: Dict[str, Any]) -> Tuple:
            direct = 0 if c["direct_defect"] else 1
            app_score = 0 if c["applicability"] == "grounded" else 1
            imp_score = IMPACT_ORDER.get(c["impact"], 2)
            # category: 0=direct defect, 1=grounded high, 2=grounded other, 3=tentative
            if c["direct_defect"]:
                category = 0
            elif c["applicability"] == "grounded" and c["impact"] == "high":
                category = 1
            elif c["applicability"] == "grounded":
                category = 2
            else:
                category = 3

            changed = 0 if c["changed_path"] else 1
            cost = COST_ORDER.get(c["cost"], 1)
            cid = c["id"]
            return (category, changed, cost, cid)

        sorted_cards = sorted(eligible_cards, key=score_card)

        # Budget caps (§18.4)
        if depth == "quick":
            max_lenses = 2
        elif depth == "standard":
            max_lenses = 4
        else:  # deep
            max_lenses = len(sorted_cards)

        for idx, c in enumerate(sorted_cards):
            c_copy = dict(c)
            if idx < max_lenses:
                c_copy["selection"] = "selected"
                c_copy["reason"] = f"auto_priority_rank_{idx+1}"
                selected_lenses.append(c_copy)
            else:
                deferred_lenses.append({
                    "id": c["id"],
                    "reason": f"budget_limit_for_{depth}",
                })

    # Interactions (§18.2, §18.4)
    raw_interactions = data.get("interactions", [])
    if not isinstance(raw_interactions, list):
        raw_interactions = []

    selected_lens_ids = {c["id"] for c in selected_lenses}
    eligible_interactions = []
    deferred_interactions = []

    for idx, inter in enumerate(raw_interactions):
        lids = inter.get("lens_ids", [])
        shared_source = inter.get("shared_source") or inter.get("source_ref")
        scenario = inter.get("scenario")
        q = inter.get("question")

        if not lids or len(lids) < 2:
            warnings.append(f"Interaction #{idx} has fewer than 2 lens_ids, ignored")
            continue
        if not shared_source:
            warnings.append(f"Interaction #{idx} for {lids} lacks shared_source, deferred")
            deferred_interactions.append({"lens_ids": lids, "reason": "missing_shared_source"})
            continue
        if not scenario or not q:
            warnings.append(f"Interaction #{idx} lacks scenario or question, deferred")
            deferred_interactions.append({"lens_ids": lids, "reason": "incomplete_scenario"})
            continue

        # Check if all constituent lenses are selected
        if all(lid in selected_lens_ids for lid in lids):
            eligible_interactions.append(inter)
        else:
            deferred_interactions.append({
                "lens_ids": lids,
                "reason": "constituent_lenses_not_selected",
            })

    # Interaction budget caps (§18.4):
    # quick: up to 1 interaction
    # standard: up to 2 interactions
    # deep: all eligible
    if depth == "quick":
        max_interactions = 1
    elif depth == "standard":
        max_interactions = 2
    else:
        max_interactions = len(eligible_interactions)

    selected_interactions = []
    for idx, inter in enumerate(eligible_interactions):
        if idx < max_interactions:
            selected_interactions.append(inter)
        else:
            deferred_interactions.append({
                "lens_ids": inter.get("lens_ids", []),
                "reason": f"interaction_budget_limit_for_{depth}",
            })

    return {
        "discovery_mode": discovery_mode,
        "depth": depth,
        "selected_lenses": selected_lenses,
        "deferred_lenses": deferred_lenses,
        "rejected_lenses": [{"id": c["id"], "reason": "rejected_applicability"} for c in rejected_lenses],
        "selected_interactions": selected_interactions,
        "deferred_interactions": deferred_interactions,
        "execution_policy": execution_policy,
        "blockers": blockers,
        "warnings": warnings,
    }


def main():
    parser = argparse.ArgumentParser(description="Deterministic lens selector for logic-verification")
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
        result = select_lenses(data)
        json.dump(result, sys.stdout, indent=2, ensure_ascii=False)
        sys.stdout.write("\n")
    except ValueError as ve:
        sys.stderr.write(f"Lens Selection Error: {ve}\n")
        sys.exit(1)
    except Exception as e:
        sys.stderr.write(f"Unexpected Error: {e}\n")
        sys.exit(2)


if __name__ == "__main__":
    main()
