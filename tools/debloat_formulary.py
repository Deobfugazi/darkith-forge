#!/usr/bin/env python3
"""debloat_formulary.py — NT XXII five-tier deterministic debloat triage resolver.

Frozen tiers:
  ADMIT | ADMIT_WITH_RISK | REFUSE_CORE | REFUSE_UNCLASSIFIED | REFUSE_SYSTEM

Governing rule: the external debloat list is a SOURCE claim, not a proof.
An unclassified or unproven package ALWAYS resolves REFUSE_UNCLASSIFIED.
"""
from __future__ import annotations

import hashlib
import json
import pathlib
import re
from typing import Any, Callable

VALID_TIERS = frozenset({
    "ADMIT",
    "ADMIT_WITH_RISK",
    "REFUSE_CORE",
    "REFUSE_UNCLASSIFIED",
    "REFUSE_SYSTEM",
})
VALID_ACTIONS = frozenset({"disable", "uninstall", "freeze"})
REQUIRED_FIELDS = ("id", "label", "tier", "provenance", "dependencies", "replacement", "probe_safe", "coordinate")
PKG_RE = re.compile(r"^[A-Za-z0-9._-]+$")


def canonical_json(obj: Any) -> str:
    return json.dumps(obj, sort_keys=True, separators=(",", ":"), ensure_ascii=False)


def idempotency_key(pkg: str, action: str, source_sha: str, device_id: str) -> str:
    if action not in VALID_ACTIONS:
        raise ValueError(f"invalid debloat action: {action!r} (expected {sorted(VALID_ACTIONS)})")
    payload = canonical_json({
        "pkg": pkg,
        "action": action,
        "source_sha": source_sha,
        "device_id": device_id,
    })
    return hashlib.sha256(payload.encode("utf-8")).hexdigest()


def validate_formulary(formulary: dict[str, Any]) -> list[str]:
    errs: list[str] = []
    entries = formulary.get("entries")
    if not isinstance(entries, dict) or not entries:
        return ["formulary.entries missing or empty"]
    for key, ent in sorted(entries.items()):
        if not isinstance(ent, dict):
            errs.append(f"{key}: entry must be an object")
            continue
        for f in REQUIRED_FIELDS:
            if f not in ent:
                errs.append(f"{key}: missing required field '{f}'")
        if ent.get("id") != key:
            errs.append(f"{key}: id {ent.get('id')!r} != map key")
        if not PKG_RE.match(key):
            errs.append(f"{key}: invalid package id")
        if not ent.get("provenance") or not isinstance(ent.get("provenance"), str):
            errs.append(f"{key}: missing or empty provenance")
        tier = ent.get("tier")
        if tier not in VALID_TIERS:
            errs.append(f"{key}: invalid tier {tier!r}")
        if tier == "ADMIT_WITH_RISK" and not ent.get("risk_note"):
            errs.append(f"{key}: ADMIT_WITH_RISK requires non-empty risk_note")
        deps = ent.get("dependencies")
        if not isinstance(deps, list):
            errs.append(f"{key}: dependencies must be a list")
        else:
            for dep in deps:
                if not isinstance(dep, str) or not PKG_RE.match(dep):
                    errs.append(f"{key}: invalid dependency package id {dep!r}")
        rep = ent.get("replacement")
        if rep is not None and (not isinstance(rep, str) or not PKG_RE.match(rep)):
            errs.append(f"{key}: invalid replacement package id {rep!r}")
    return errs


def load_formulary(path: str | pathlib.Path) -> dict[str, Any]:
    data = json.loads(pathlib.Path(path).read_text(encoding="utf-8"))
    errs = validate_formulary(data)
    if errs:
        raise ValueError("invalid debloat formulary:\n  " + "\n  ".join(errs))
    return data


def triage_tier(
    pkg: str,
    installed_set: set[str],
    formulary: dict[str, Any],
    stack: list[str] | None = None,
) -> dict[str, Any]:
    if stack is None:
        stack = []

    entry = formulary.get("entries", {}).get(pkg)
    if entry is None:
        return {
            "tier": "REFUSE_UNCLASSIFIED",
            "coordinate": f"not_in_formulary:{pkg}",
            "chain": None,
        }

    if not entry.get("provenance"):
        return {
            "tier": "REFUSE_UNCLASSIFIED",
            "coordinate": f"no_provenance:{pkg}",
            "chain": None,
        }

    if pkg in stack:
        return {
            "tier": "REFUSE_CORE",
            "coordinate": f"cyclic_dependency:{pkg}",
            "chain": list(stack) + [pkg],
        }

    next_stack = list(stack) + [pkg]
    tier = entry.get("tier", "REFUSE_UNCLASSIFIED")
    if tier not in VALID_TIERS:
        return {
            "tier": "REFUSE_UNCLASSIFIED",
            "coordinate": f"invalid_tier:{pkg}",
            "chain": next_stack,
        }

    if tier.startswith("REFUSE"):
        return {
            "tier": tier,
            "coordinate": entry["coordinate"],
            "chain": next_stack,
        }

    rep = entry.get("replacement")
    if rep and rep not in installed_set:
        return {
            "tier": "REFUSE_CORE",
            "coordinate": f"replacement_missing:{rep}",
            "chain": next_stack,
        }

    for dep in entry.get("dependencies", []):
        if dep not in installed_set:
            continue
        dep_res = triage_tier(dep, installed_set, formulary, next_stack)
        if dep_res["tier"].startswith("REFUSE"):
            return {
                "tier": "REFUSE_CORE",
                "coordinate": f"transitive_dep:{dep}:{dep_res['coordinate']}",
                "chain": dep_res["chain"],
            }

    return {
        "tier": tier,
        "coordinate": entry["coordinate"],
        "chain": next_stack,
    }


def apply_debloat(
    pkg: str,
    action: str,
    tier_result: dict[str, Any],
    source_sha: str,
    device_id: str,
    ledger: dict[str, dict[str, Any]],
    executor: Callable[[str, str], dict[str, Any]],
    *,
    operator_confirmed: bool = False,
) -> dict[str, Any]:
    tier = tier_result["tier"]
    coord = tier_result["coordinate"]
    if tier.startswith("REFUSE"):
        return {
            "status": "REFUSED",
            "tier": tier,
            "coordinate": coord,
            "pkg": pkg,
            "action": action,
        }
    if tier == "ADMIT_WITH_RISK" and not operator_confirmed:
        return {
            "status": "CONFIRMATION_REQUIRED",
            "tier": tier,
            "coordinate": coord,
            "pkg": pkg,
            "action": action,
        }
    key = idempotency_key(pkg, action, source_sha, device_id)
    prior = ledger.get(key)
    if prior is not None:
        return {**prior, "idempotent_replay": True}
    exec_res = executor(pkg, action)
    receipt = {
        "status": "APPLIED",
        "idempotency_key": key,
        "pkg": pkg,
        "action": action,
        "tier": tier,
        "coordinate": coord,
        "source_sha": source_sha,
        "device_id": device_id,
        "result": exec_res,
        "idempotent_replay": False,
    }
    ledger[key] = receipt
    return receipt
