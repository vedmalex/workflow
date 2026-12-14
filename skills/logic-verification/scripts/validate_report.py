#!/usr/bin/env python3
"""
validate_report.py - Strict structural and consistency validator for logic-verification reports.
Standard library only (Python 3.10+).

Implements requirements from sections 10, 13.3, 21.1, 21.2 of logic-verification-tech-spec-v1-1.md.
"""

import sys
import json
import argparse
from typing import Any, Dict, List, Optional, Set

VALID_TASKS = {"spec", "feature", "bugfix", "refactor", "tests", "incident"}
VALID_DEPTHS = {"quick", "standard", "deep"}
VALID_MODES = {"review", "fix"}
VALID_DISCOVERY_MODES = {"auto", "only", "off"}
VALID_CONTRACT_KINDS = {"precondition", "postcondition", "invariant", "error", "temporal"}
VALID_CONTRACT_ORIGINS = {"explicit", "derived", "assumed"}
VALID_FINDING_STATUSES = {"confirmed", "hypothesis", "rejected"}
VALID_SEVERITIES = {"critical", "high", "medium", "low"}
VALID_CONFIDENCES = {"high", "medium", "low"}
VALID_VERIFICATIONS = {"executed", "reasoned", "not_run"}
VALID_CHECK_STATUSES = {"planned", "passed", "violated", "blocked", "deferred", "inconclusive"}
VALID_SCHEMA_VERSIONS = {"1.1", "1.1.0"}


def _enum(obj: Dict[str, Any], key: str, default: str, path: str, errors: List[str]) -> Optional[str]:
    """Normalized string enum value (G7).

    Absent key -> default. Present non-string (including JSON null) -> error
    '<path> must be a string' and None (the enum check is then skipped).
    """
    if key in obj:
        v = obj[key]
        if not isinstance(v, str):
            errors.append(f"{path} must be a string")
            return None
    else:
        v = default
    return v.lower().strip()


def _list_field(obj: Dict[str, Any], key: str, path: str, errors: List[str]) -> List[Any]:
    """List-typed reference field (G8). Absent -> []. Present non-list -> error, []."""
    if key not in obj:
        return []
    v = obj[key]
    if not isinstance(v, list):
        errors.append(f"{path} must be a list")
        return []
    return v


def _manual_methods(request: Dict[str, Any]) -> Optional[Set[str]]:
    """Manual METHODS set (always including DBC) or None when METHODS is AUTO/absent/unusable."""
    raw = request.get("methods")
    if isinstance(raw, str):
        parts = raw.split(",")
    elif isinstance(raw, list):
        parts = [x for x in raw if isinstance(x, str)]
    else:
        return None
    names = {x.strip().upper() for x in parts}
    names.discard("")
    if not names or "AUTO" in names:
        return None
    names.add("DBC")
    return names


def validate_report(report: Any) -> Dict[str, Any]:
    errors: List[str] = []
    warnings: List[str] = []

    # 0. Report must be an object (G5)
    if not isinstance(report, dict):
        errors.append("Report must be a JSON object")
        return {"valid": False, "errors": errors, "warnings": warnings}

    # 1. Required top-level fields
    required_fields = [
        "schema_version", "scope", "request", "contracts",
        "discovery", "routing", "findings", "evidence",
        "checks", "coverage", "limitations"
    ]
    for rf in required_fields:
        if rf not in report:
            errors.append(f"Missing mandatory top-level field: '{rf}'")

    if errors:
        return {"valid": False, "errors": errors, "warnings": warnings}

    # 1b. schema_version (G1, G7)
    sv = report["schema_version"]
    if not isinstance(sv, str):
        errors.append("schema_version must be a string")
    elif sv not in VALID_SCHEMA_VERSIONS:
        errors.append(f"Invalid schema_version: '{sv}'")

    # 2. Request validation
    req = report.get("request", {})
    if not isinstance(req, dict):
        errors.append("'request' must be a JSON object")
        return {"valid": False, "errors": errors, "warnings": warnings}

    task = _enum(req, "task", "", "request.task", errors)
    if task is not None and task not in VALID_TASKS:
        errors.append(f"Invalid task in request: '{task}'")

    depth = _enum(req, "depth", "standard", "request.depth", errors)
    if depth is not None and depth not in VALID_DEPTHS:
        errors.append(f"Invalid depth in request: '{depth}'")

    mode = _enum(req, "mode", "review", "request.mode", errors)
    if mode is not None and mode not in VALID_MODES:
        errors.append(f"Invalid mode in request: '{mode}'")

    if mode == "fix" and "changes" not in report:
        warnings.append("Report has mode=fix but no 'changes' field documenting modifications")

    # 3. Routing & DBC layer
    routing = report.get("routing", {})
    if not isinstance(routing, dict):
        errors.append("'routing' must be a JSON object")
    else:
        selected_methods = routing.get("selected", [])
        if not isinstance(selected_methods, list):
            errors.append("'routing.selected' must be a list of methods")
        elif "DBC" not in selected_methods:
            errors.append("Mandatory method 'DBC' is missing from routing.selected")

    # 4. Contracts registry
    raw_contracts = report.get("contracts", [])
    if not isinstance(raw_contracts, list) or len(raw_contracts) == 0:
        errors.append("'contracts' must be a non-empty list of contract objects (DBC is mandatory)")
        raw_contracts = []

    contract_ids: Set[str] = set()
    contract_origins: Dict[str, Optional[str]] = {}
    for idx, c in enumerate(raw_contracts):
        if not isinstance(c, dict):
            errors.append(f"Contract #{idx} must be a JSON object")
            continue
        if "id" in c and not isinstance(c["id"], str):
            errors.append(f"contracts[{idx}].id must be a string")
            continue
        cid = c.get("id", "").strip()
        if not cid:
            errors.append(f"Contract #{idx} missing mandatory 'id'")
            continue
        if cid in contract_ids:
            errors.append(f"Duplicate contract ID: '{cid}'")
        contract_ids.add(cid)

        statement = c.get("statement")
        if not statement:
            errors.append(f"Contract '{cid}' missing mandatory 'statement'")

        kind = _enum(c, "kind", "", f"contracts[{idx}].kind", errors)
        if kind is not None and kind not in VALID_CONTRACT_KINDS:
            errors.append(f"Contract '{cid}' invalid kind: '{kind}'")

        origin = _enum(c, "origin", "", f"contracts[{idx}].origin", errors)
        if origin is not None and origin not in VALID_CONTRACT_ORIGINS:
            errors.append(f"Contract '{cid}' invalid origin: '{origin}'")
        contract_origins[cid] = origin

        source = c.get("source")
        if not source:
            errors.append(f"Contract '{cid}' missing mandatory 'source' link")

    # 5. Discovery validation
    disc = report.get("discovery", {})
    disc_mode: Optional[str] = "auto"
    rejected_lens_ids: Set[str] = set()
    lens_ids: Set[str] = set()
    lens_order: List[str] = []
    lens_selection: Dict[str, str] = {}
    lens_candidate_methods: Dict[str, Set[str]] = {}

    if isinstance(disc, dict):
        disc_mode = _enum(disc, "mode", "auto", "discovery.mode", errors)
        if disc_mode is not None and disc_mode not in VALID_DISCOVERY_MODES:
            errors.append(f"Invalid discovery.mode: '{disc_mode}'")

        raw_lenses = disc.get("lenses", [])
        if isinstance(raw_lenses, list):
            for idx, l in enumerate(raw_lenses):
                if not isinstance(l, dict):
                    errors.append(f"Discovery lens #{idx} must be a JSON object")
                    continue
                if "id" in l and not isinstance(l["id"], str):
                    errors.append(f"discovery.lenses[{idx}].id must be a string")
                    continue
                lid = l.get("id", "").strip()
                if not lid:
                    errors.append(f"Discovery lens #{idx} missing 'id'")
                    continue
                if lid in lens_ids:
                    errors.append(f"Duplicate lens ID in discovery: '{lid}'")
                else:
                    lens_order.append(lid)
                lens_ids.add(lid)

                app = _enum(l, "applicability", "", f"discovery.lenses[{idx}].applicability", errors)
                if app == "rejected":
                    rejected_lens_ids.add(lid)
                elif app == "grounded":
                    srefs = l.get("source_refs", [])
                    if not srefs:
                        errors.append(f"Lens '{lid}' marked 'grounded' but source_refs is empty")

                kind = _enum(l, "kind", "catalog", f"discovery.lenses[{idx}].kind", errors)
                if kind == "custom":
                    if not lid.startswith("custom:"):
                        errors.append(f"Custom lens '{lid}' must have 'custom:' prefix")
                    if not l.get("question"):
                        errors.append(f"Custom lens '{lid}' missing mandatory 'question'")
                    if not l.get("perturbations"):
                        errors.append(f"Custom lens '{lid}' missing mandatory 'perturbations'")

                # Facts for G3/G4 (read leniently; no messages of their own)
                sel = l.get("selection")
                if isinstance(sel, str):
                    lens_selection[lid] = sel.lower().strip()
                cand = l.get("candidate_methods")
                if isinstance(cand, list):
                    cset = {x.strip().upper() for x in cand if isinstance(x, str)}
                    cset.discard("")
                    if cset:
                        lens_candidate_methods[lid] = cset

        # Interactions (G2, G5, G7, G8): read right after the lenses
        if "interactions" in disc:
            raw_inter = disc["interactions"]
            if not isinstance(raw_inter, list):
                errors.append("discovery.interactions must be a list")
            else:
                for idx, it in enumerate(raw_inter):
                    if not isinstance(it, dict):
                        errors.append(f"Interaction #{idx} must be a JSON object")
                        continue
                    ipath = f"discovery.interactions[{idx}].lens_ids"
                    for j, lid in enumerate(_list_field(it, "lens_ids", ipath, errors)):
                        if not isinstance(lid, str):
                            errors.append(f"{ipath}[{j}] must be a string")
                            continue
                        if lid not in lens_ids:
                            errors.append(f"Interaction #{idx} references unknown lens '{lid}'")
    else:
        errors.append("'discovery' must be a JSON object")

    # 6. Evidence validation
    raw_evidence = report.get("evidence", [])
    if not isinstance(raw_evidence, list):
        errors.append("'evidence' must be a list of evidence items")
        raw_evidence = []

    evidence_ids: Set[str] = set()
    evidence_types: Dict[str, Optional[str]] = {}
    for idx, ev in enumerate(raw_evidence):
        if not isinstance(ev, dict):
            errors.append(f"Evidence item #{idx} must be a JSON object")
            continue
        if "id" in ev and not isinstance(ev["id"], str):
            errors.append(f"evidence[{idx}].id must be a string")
            continue
        eid = ev.get("id", "").strip()
        if not eid:
            errors.append(f"Evidence item #{idx} missing mandatory 'id'")
            continue
        if eid in evidence_ids:
            errors.append(f"Duplicate evidence ID: '{eid}'")
        evidence_ids.add(eid)

        vtype = _enum(ev, "verification", "", f"evidence[{idx}].verification", errors)
        if vtype is not None and vtype not in VALID_VERIFICATIONS:
            errors.append(f"Evidence '{eid}' invalid verification type: '{vtype}'")
        evidence_types[eid] = vtype

        if vtype == "executed":
            if depth == "quick":
                errors.append(f"Evidence '{eid}' is marked 'executed', but DEPTH is 'quick' (execution forbidden)")
            if disc_mode == "only":
                errors.append(f"Evidence '{eid}' is marked 'executed', but DISCOVERY is 'only' (execution forbidden)")

            obs = ev.get("observation")
            if not obs:
                errors.append(f"Executed evidence '{eid}' missing mandatory 'observation'")
            if "exit_code" not in ev:
                warnings.append(f"Executed evidence '{eid}' lacks exit_code")

        elif vtype == "reasoned":
            steps = ev.get("reasoning_steps")
            if not steps:
                errors.append(f"Reasoned evidence '{eid}' missing 'reasoning_steps'")

    # 7. Findings validation
    raw_findings = report.get("findings", [])
    if not isinstance(raw_findings, list):
        errors.append("'findings' must be a list of finding objects")
        raw_findings = []

    if disc_mode == "only" and len(raw_findings) > 0:
        errors.append("In DISCOVERY=only mode, 'findings' must be empty (discovery outputs only cards and plan)")

    finding_ids: Set[str] = set()
    for idx, f in enumerate(raw_findings):
        if not isinstance(f, dict):
            errors.append(f"Finding #{idx} must be a JSON object")
            continue
        if "id" in f and not isinstance(f["id"], str):
            errors.append(f"findings[{idx}].id must be a string")
            continue
        fid = f.get("id", "").strip()
        if not fid:
            errors.append(f"Finding #{idx} missing mandatory 'id'")
            continue
        if fid in finding_ids:
            errors.append(f"Duplicate finding ID: '{fid}'")
        finding_ids.add(fid)

        status = _enum(f, "status", "", f"findings[{idx}].status", errors)
        if status is not None and status not in VALID_FINDING_STATUSES:
            errors.append(f"Finding '{fid}' invalid status: '{status}'")

        severity = _enum(f, "severity", "", f"findings[{idx}].severity", errors)
        if severity is not None and severity not in VALID_SEVERITIES:
            errors.append(f"Finding '{fid}' invalid severity: '{severity}'")

        confidence = _enum(f, "confidence", "", f"findings[{idx}].confidence", errors)
        if confidence is not None and confidence not in VALID_CONFIDENCES:
            errors.append(f"Finding '{fid}' invalid confidence: '{confidence}'")

        # Contract reference
        if "contract_id" in f and not isinstance(f["contract_id"], str):
            errors.append(f"findings[{idx}].contract_id must be a string")
        else:
            cid = f.get("contract_id")
            if not cid or cid not in contract_ids:
                errors.append(f"Finding '{fid}' references missing or invalid contract_id: '{cid}'")
            else:
                corigin = contract_origins.get(cid)
                if status == "confirmed" and corigin == "assumed":
                    # Assumed contract violation cannot be declared confirmed without independent basis
                    ind_basis = f.get("independent_basis")
                    if not ind_basis:
                        errors.append(f"Finding '{fid}' is 'confirmed' on ASSUMED contract '{cid}' without 'independent_basis'")

        # Evidence references
        ev_refs = f.get("evidence_ids", [])
        if not isinstance(ev_refs, list):
            errors.append(f"Finding '{fid}' evidence_ids must be a list")
            ev_refs = []
        ev_strs: List[str] = []
        for j, eid in enumerate(ev_refs):
            if not isinstance(eid, str):
                errors.append(f"findings[{idx}].evidence_ids[{j}] must be a string")
                continue
            ev_strs.append(eid)
            if eid not in evidence_ids:
                errors.append(f"Finding '{fid}' references non-existent evidence ID: '{eid}'")

        # Counterexample rule
        if status == "confirmed":
            cex = f.get("counterexample")
            if not cex:
                errors.append(f"Confirmed finding '{fid}' lacks mandatory 'counterexample'")
            if not ev_refs:
                errors.append(f"Confirmed finding '{fid}' must link to at least one evidence item")
            else:
                linked_types = [evidence_types.get(eid) for eid in ev_strs]
                if "executed" not in linked_types and "reasoned" not in linked_types:
                    errors.append(f"Confirmed finding '{fid}' evidence must be executed or reasoned")

    # 8. Checks validation
    raw_checks = report.get("checks", [])
    if not isinstance(raw_checks, list):
        errors.append("'checks' must be a list of check objects")
        raw_checks = []

    manual_methods = _manual_methods(req)
    check_ids: Set[str] = set()
    deferred_lens_refs: Set[str] = set()
    claimed_checks: List[Dict[str, Any]] = []
    for idx, chk in enumerate(raw_checks):
        if not isinstance(chk, dict):
            errors.append(f"Check #{idx} must be a JSON object")
            continue
        if "id" in chk and not isinstance(chk["id"], str):
            errors.append(f"checks[{idx}].id must be a string")
            continue
        chkid = chk.get("id", "").strip()
        if not chkid:
            errors.append(f"Check #{idx} missing mandatory 'id'")
            continue
        if chkid in check_ids:
            errors.append(f"Duplicate check ID: '{chkid}'")
        check_ids.add(chkid)

        chk_status = _enum(chk, "status", "", f"checks[{idx}].status", errors)
        if chk_status is not None and chk_status not in VALID_CHECK_STATUSES:
            errors.append(f"Check '{chkid}' invalid status: '{chk_status}'")

        oracle = _enum(chk, "oracle", "", f"checks[{idx}].oracle", errors)
        if oracle is not None and (not oracle or oracle == "unknown"):
            if chk_status in {"passed", "violated"}:
                errors.append(f"Check '{chkid}' cannot be '{chk_status}' when oracle is unknown or missing")

        # Lens references: resolution (G2) and rejected lens check
        lpath = f"checks[{idx}].lens_ids"
        chk_lens_strs: List[str] = []
        for j, lid in enumerate(_list_field(chk, "lens_ids", lpath, errors)):
            if not isinstance(lid, str):
                errors.append(f"{lpath}[{j}] must be a string")
                continue
            chk_lens_strs.append(lid)
            if lid not in lens_ids:
                errors.append(f"Check '{chkid}' references unknown lens '{lid}'")
            elif lid in rejected_lens_ids and chk_status in {"planned", "passed", "violated"}:
                errors.append(f"Check '{chkid}' belongs to rejected lens '{lid}' and cannot be {chk_status}")

        # Contract references (G6)
        cpath = f"checks[{idx}].contract_ids"
        for j, cid in enumerate(_list_field(chk, "contract_ids", cpath, errors)):
            if not isinstance(cid, str):
                errors.append(f"{cpath}[{j}] must be a string")
                continue
            if cid not in contract_ids:
                errors.append(f"Check '{chkid}' references missing contract_id: '{cid}'")

        # Evidence references (G6)
        epath = f"checks[{idx}].evidence_ids"
        chk_ev = _list_field(chk, "evidence_ids", epath, errors)
        chk_ev_strs: List[str] = []
        for j, eid in enumerate(chk_ev):
            if not isinstance(eid, str):
                errors.append(f"{epath}[{j}] must be a string")
                continue
            chk_ev_strs.append(eid)
            if eid not in evidence_ids:
                errors.append(f"Check '{chkid}' references non-existent evidence ID: '{eid}'")

        # Passed check must have evidence
        if chk_status == "passed":
            if not chk_ev:
                errors.append(f"Check '{chkid}' is marked 'passed' without any evidence_ids")
            else:
                has_exec = any(evidence_types.get(eid) == "executed" for eid in chk_ev_strs)
                if not has_exec:
                    errors.append(f"Check '{chkid}' is marked 'passed' but lacks executed evidence")

        # Facts for G3/G4
        if chk_status in {"deferred", "blocked"}:
            deferred_lens_refs.update(chk_lens_strs)
        if chk_status in {"passed", "violated"}:
            mids = chk.get("method_ids")
            claimed_checks.append({
                "id": chkid,
                "status": chk_status,
                "lens_ids": chk_lens_strs,
                "method_ids": [m for m in mids if isinstance(m, str)] if isinstance(mids, list) else [],
            })

    # 9. Lost deferred lenses (G3, spec 21.2)
    for lid in lens_order:
        if lens_selection.get(lid) == "deferred" and lid not in deferred_lens_refs:
            errors.append(f"Deferred lens '{lid}' is lost: no check with status 'deferred' or 'blocked' references it")

    # 10. Manual METHODS vs claimed checked lens (G4, spec 21.2)
    if manual_methods is not None:
        for cc in claimed_checks:
            for m in cc["method_ids"]:
                if m.strip().upper() not in manual_methods:
                    errors.append(
                        f"Check '{cc['id']}' is '{cc['status']}' with method '{m}' that is not in manual METHODS"
                    )
            for lid in cc["lens_ids"]:
                cand = lens_candidate_methods.get(lid)
                if cand and not (cand & manual_methods):
                    errors.append(
                        f"Check '{cc['id']}' is '{cc['status']}' for lens '{lid}' "
                        f"whose candidate_methods are all outside manual METHODS"
                    )

    return {
        "valid": len(errors) == 0,
        "errors": errors,
        "warnings": warnings,
    }


def main():
    parser = argparse.ArgumentParser(description="Validator for logic-verification reports")
    parser.add_argument("--report", "-r", help="Path to report JSON file. If omitted, reads stdin.")
    args = parser.parse_args()

    if args.report:
        try:
            with open(args.report, "r", encoding="utf-8") as f:
                data = json.load(f)
        except Exception as e:
            sys.stderr.write(f"Error reading report file: {e}\n")
            sys.exit(1)
    else:
        try:
            data = json.load(sys.stdin)
        except Exception as e:
            sys.stderr.write(f"Error reading JSON from stdin: {e}\n")
            sys.exit(1)

    result = validate_report(data)
    json.dump(result, sys.stdout, indent=2, ensure_ascii=False)
    sys.stdout.write("\n")

    if not result["valid"]:
        sys.exit(1)
    else:
        sys.exit(0)


if __name__ == "__main__":
    main()
