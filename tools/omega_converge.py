#!/usr/bin/env python3
"""omega_converge — reference verifier for the Omega Converge contract (docs/OMEGA-CONVERGE.md).

One envelope in, one hash-chained receipt out. The chain head advances ONLY on
OMEGA_CONVERGED_PASS; every rejection returns an OMEGA_HALT receipt and leaves the head alone.

Gate: phi_1 provenance/chain, phi_2 strict schema, phi_3 canonical digests, phi_4 no
self-absolving attestation, phi_5 resource/capability/path bounds, phi_6 idempotency/replay,
phi_7 cross-actor convergence — plus the evidence-word bitmask (SOURCE..REPRODUCIBLE).

Deliberate differences from the supplied listing (each one a defect found by testing it):
  * Ground truth, limits and the divergence/attestation policy are OWNED BY THE ENGINE. The
    supplied listing took host capabilities and its own limits from the request, so a caller
    could certify itself. Here a request may only agree with, or tighten, what the engine owns.
  * proof_mask is DERIVED from trusted receipt digests the engine already holds; a caller-supplied
    mask that differs is rejected. The supplied listing accepted any mask the caller wrote.
  * A replay (same idempotency_key, same binding) is answered BEFORE the chain-head check. In the
    supplied listing a replay after the head advanced always failed with ERR_PROVENANCE_BREAK,
    so phi_6 could never return the stored receipt.
  * A non-object request is rejected before any field is read (the listing read fields first).
Standard library only. Usage: tools/omega_converge.py --selftest | --receipts DIR
"""
from __future__ import annotations

import hashlib
import json
import os
import sys
from dataclasses import dataclass, field
from typing import Any, Dict, List, Optional, Tuple

CONTRACT_VERSION = "darkith.chca/v1"
ENDPOINT_NAME = "omega.converge"
FORMULARY_ID = "IF-P-v1"

EVIDENCE_BITS: Dict[str, int] = {
    "SOURCE": 1 << 0, "COMPILED": 1 << 1, "SANDBOX_RAN": 1 << 2, "DIFFERENTIAL": 1 << 3,
    "GATED": 1 << 4, "DEVICE_RAN": 1 << 5, "DEVICE_RECORDED": 1 << 6, "REPRODUCIBLE": 1 << 7,
}
_B = EVIDENCE_BITS
CLAIM_REQUIREMENTS: Dict[str, int] = {
    "exists": _B["SOURCE"],
    "builds": _B["SOURCE"] | _B["COMPILED"],
    "runs-in-sandbox": _B["SOURCE"] | _B["COMPILED"] | _B["SANDBOX_RAN"],
    "matches-reference": _B["SOURCE"] | _B["COMPILED"] | _B["SANDBOX_RAN"] | _B["DIFFERENTIAL"],
    "gated": _B["SOURCE"] | _B["COMPILED"] | _B["SANDBOX_RAN"] | _B["GATED"],
    "works-on-device": _B["SOURCE"] | _B["COMPILED"] | _B["DEVICE_RAN"] | _B["DEVICE_RECORDED"],
    "shipped": (_B["SOURCE"] | _B["COMPILED"] | _B["SANDBOX_RAN"] | _B["GATED"]
                | _B["DEVICE_RAN"] | _B["DEVICE_RECORDED"] | _B["REPRODUCIBLE"]),
}


def canon_bytes(obj: Any) -> bytes:
    return json.dumps(obj, sort_keys=True, separators=(",", ":"), ensure_ascii=False,
                      allow_nan=False).encode("utf-8")


def sha256_prefixed(obj: Any) -> str:
    raw = bytes(obj) if isinstance(obj, (bytes, bytearray)) else canon_bytes(obj)
    return "sha256:" + hashlib.sha256(raw).hexdigest()


def check_evidence_claim(claim: str, proof_mask: int) -> Tuple[bool, int]:
    req = CLAIM_REQUIREMENTS.get(claim)
    if req is None:
        return False, 0
    missing = req & ~proof_mask
    return missing == 0, missing


def _strict_int(v: Any) -> bool:
    return isinstance(v, int) and not isinstance(v, bool)


def _nes(v: Any) -> bool:
    return isinstance(v, str) and len(v.strip()) > 0


def verify_receipt(receipt: Dict[str, Any]) -> bool:
    """True iff omega_receipt_hash matches the receipt body ('replayed' is outside the hash)."""
    body = {k: v for k, v in receipt.items() if k not in ("omega_receipt_hash", "replayed")}
    return receipt.get("omega_receipt_hash") == sha256_prefixed(body)


def trusted_from_receipts(directory: str) -> Dict[str, int]:
    """sha256(file bytes) -> bits, for device result files that are clean (0 fail, 0 skip, arm64)."""
    out: Dict[str, int] = {}
    if not os.path.isdir(directory):
        return out
    for name in sorted(os.listdir(directory)):
        if not name.endswith(".json"):
            continue
        raw = open(os.path.join(directory, name), "rb").read()
        try:
            d = json.loads(raw)
        except ValueError:
            continue
        if (isinstance(d, dict) and d.get("suite") == "darkith_adversarial" and d.get("fail") == 0
                and d.get("skip") == 0 and _strict_int(d.get("checks")) and d.get("checks") > 0
                and d.get("pass") == d.get("checks") and "arm64-v8a" in str(d.get("caps", ""))):
            out[sha256_prefixed(raw)] = _B["DEVICE_RAN"] | _B["DEVICE_RECORDED"]
    return out


@dataclass
class OmegaEngine:
    formulary_digest: str
    expected_head_hash: str
    ground_truth: Dict[str, Any]                      # {max_ram_mb:int, pty:bool, allowed_cwd_prefixes:[str]}
    limits: Dict[str, int]                            # {max_output_bytes:int, max_timeout_ms:int}
    trusted_receipts: Dict[str, int] = field(default_factory=dict)   # digest -> evidence bits
    allow_divergence: bool = False
    idempotency_ledger: Dict[str, Tuple[str, Dict[str, Any]]] = field(default_factory=dict)

    # ---------------------------------------------------------------- receipts
    def _receipt(self, verdict: str, code: str, failures: List[Dict[str, str]], ids: Dict[str, str],
                 prev: str, state: Dict[str, Any], artifacts: List[str]) -> Dict[str, Any]:
        r: Dict[str, Any] = {
            "contract": CONTRACT_VERSION, "endpoint": ENDPOINT_NAME, "formulary_id": FORMULARY_ID,
            "formulary_digest": self.formulary_digest, "epoch_id": ids["epoch_id"],
            "trace_id": ids["trace_id"], "call_id": ids["call_id"], "omega_verdict": verdict,
            "reason_code": code, "failed_checks": failures,
            "converged_digests": {"state_digest": sha256_prefixed(state),
                                  "artifacts_digest": sha256_prefixed(sorted(artifacts))},
            "prev_omega_hash": prev,
        }
        r["omega_receipt_hash"] = sha256_prefixed(r)
        return r

    # ---------------------------------------------------------------- converge
    def converge(self, req: Any) -> Dict[str, Any]:
        d = req if isinstance(req, dict) else {}
        ids = {k: (d[k] if isinstance(d.get(k), str) else "") for k in ("epoch_id", "trace_id", "call_id")}
        prev = d.get("prev_omega_hash") if isinstance(d.get("prev_omega_hash"), str) else ""

        def halt(code: str, phi: str, detail: str) -> Dict[str, Any]:
            f = [{"phi": phi, "reason_code": code, "detail": detail}]
            return self._receipt("OMEGA_HALT", code, f, ids, prev,
                                 {"head": self.expected_head_hash, "failures": f}, [])

        # phi_2 — strict schema first
        if not isinstance(req, dict):
            return halt("ERR_SCHEMA_INVALID", "phi_2", "request must be a JSON object")
        if req.get("contract") != CONTRACT_VERSION or req.get("endpoint") != ENDPOINT_NAME:
            return halt("ERR_SCHEMA_INVALID", "phi_2", "invalid contract or endpoint")
        if req.get("formulary_id") != FORMULARY_ID or req.get("formulary_digest") != self.formulary_digest:
            return halt("ERR_SCHEMA_INVALID", "phi_2", "formulary id or digest mismatch")
        if not (_nes(ids["epoch_id"]) and _nes(ids["trace_id"]) and _nes(ids["call_id"])):
            return halt("ERR_PROVENANCE_BREAK", "phi_1", "epoch_id, trace_id and call_id are required")
        policy, frames = req.get("convergence_policy"), req.get("frames")
        if not isinstance(policy, dict) or not isinstance(frames, list) or not frames:
            return halt("ERR_SCHEMA_INVALID", "phi_2", "convergence_policy and a non-empty frames list are required")
        # phi_3 — whole-envelope digest (when supplied)
        try:
            env_digest = sha256_prefixed({k: v for k, v in req.items() if k != "omega_digest"})
        except (TypeError, ValueError) as exc:
            return halt("ERR_DIGEST_MISMATCH", "phi_3", "envelope not canonicalizable: %s" % exc)
        if req.get("omega_digest") is not None and req["omega_digest"] != env_digest:
            return halt("ERR_DIGEST_MISMATCH", "phi_3", "omega_digest mismatch")
        # phi_6 — idempotency; a replay is answered before the head check
        key = req.get("idempotency_key")
        if not _nes(key):
            return halt("ERR_IDEMPOTENCY_CONFLICT", "phi_6", "idempotency_key is required")
        binding = sha256_prefixed({"epoch_id": ids["epoch_id"], "prev_omega_hash": prev,
                                   "frames": frames, "policy": policy})  # canonicalizable: env_digest above succeeded
        if key in self.idempotency_ledger:
            prior_binding, prior = self.idempotency_ledger[key]
            if prior_binding != binding:
                return halt("ERR_IDEMPOTENCY_CONFLICT", "phi_6", "idempotency_key reused with a different payload")
            return {**prior, "replayed": True}
        # phi_1 — chain continuity
        if not prev.startswith("sha256:") or prev != self.expected_head_hash:
            return halt("ERR_PROVENANCE_BREAK", "phi_1", "prev_omega_hash does not match the chain head")
        # phi_5 — the engine owns ground truth and limits; the caller may agree or tighten, never widen
        gt = req.get("host_ground_truth")
        if gt is not None:
            if not isinstance(gt, dict):
                return halt("ERR_SCHEMA_INVALID", "phi_2", "host_ground_truth must be an object")
            for k, v in gt.items():
                if k not in self.ground_truth or self.ground_truth[k] != v:
                    return halt("ERR_CAP_MISMATCH", "phi_5", "caller-supplied host_ground_truth disagrees with the engine manifest: " + str(k))
        for k in ("max_output_bytes", "max_timeout_ms"):
            v = policy.get(k, self.limits[k])
            if not (_strict_int(v) and (1 if k == "max_timeout_ms" else 0) <= v <= self.limits[k]):
                return halt("ERR_BOUNDARY_VIOLATION", "phi_5", k + " outside the engine limit")
        max_out, max_to = policy.get("max_output_bytes", self.limits["max_output_bytes"]), policy.get("max_timeout_ms", self.limits["max_timeout_ms"])
        if policy.get("allow_divergence", False) is True and not self.allow_divergence:
            return halt("ERR_BOUNDARY_VIOLATION", "phi_5", "allow_divergence is not permitted by this engine")
        if policy.get("require_distinct_verifier", True) is not True:
            return halt("ERR_BOUNDARY_VIOLATION", "phi_5", "require_distinct_verifier cannot be disabled")
        gt_ram, gt_pty, prefixes = self.ground_truth["max_ram_mb"], self.ground_truth.get("pty"), self.ground_truth["allowed_cwd_prefixes"]
        verdicts: List[Any] = []
        artifacts: List[str] = []
        for i, fr in enumerate(frames):
            if not isinstance(fr, dict):
                return halt("ERR_SCHEMA_INVALID", "phi_2", "frame[%d] not an object" % i)
            actor, op, payload, parent = fr.get("actor"), fr.get("op"), fr.get("payload"), fr.get("parent_digest")
            if not (isinstance(actor, dict) and isinstance(op, dict) and isinstance(payload, dict)):
                return halt("ERR_SCHEMA_INVALID", "phi_2", "frame[%d] needs actor/op/payload objects" % i)
            if not (_nes(actor.get("id")) and _nes(actor.get("vendor")) and _nes(actor.get("role"))):
                return halt("ERR_PROVENANCE_BREAK", "phi_1", "frame[%d] actor provenance incomplete" % i)
            if not (isinstance(parent, str) and parent.startswith("sha256:")):
                return halt("ERR_PROVENANCE_BREAK", "phi_1", "frame[%d] invalid parent_digest" % i)
            try:
                computed = sha256_prefixed(payload)
            except (TypeError, ValueError) as exc:
                return halt("ERR_DIGEST_MISMATCH", "phi_3", "frame[%d] payload not canonicalizable: %s" % (i, exc))
            if fr.get("payload_sha256") != computed:
                return halt("ERR_DIGEST_MISMATCH", "phi_3", "frame[%d] payload_sha256 mismatch" % i)
            b = op.get("bounds", {})
            if b is None:
                b = {}
            if not isinstance(b, dict):
                return halt("ERR_SCHEMA_INVALID", "phi_2", "frame[%d] bounds not an object" % i)
            if "timeout_ms" in b and not (_strict_int(b["timeout_ms"]) and 1 <= b["timeout_ms"] <= max_to):
                return halt("ERR_BOUNDARY_VIOLATION", "phi_5", "frame[%d] timeout_ms out of bounds" % i)
            if "max_output_bytes" in b and not (_strict_int(b["max_output_bytes"]) and 0 <= b["max_output_bytes"] <= max_out):
                return halt("ERR_BOUNDARY_VIOLATION", "phi_5", "frame[%d] max_output_bytes out of bounds" % i)
            if b.get("cwd") is not None:
                cwd = b["cwd"]
                if not isinstance(cwd, str) or ".." in cwd.split("/") or not any(cwd == p or cwd.startswith(p.rstrip("/") + "/") for p in prefixes):
                    return halt("ERR_BOUNDARY_VIOLATION", "phi_5", "frame[%d] cwd outside the allowed prefixes" % i)
            if "required_ram_mb" in b:
                if not (_strict_int(b["required_ram_mb"]) and b["required_ram_mb"] >= 0):
                    return halt("ERR_SCHEMA_INVALID", "phi_2", "frame[%d] invalid required_ram_mb" % i)
                if b["required_ram_mb"] > gt_ram:
                    return halt("ERR_CAP_MISMATCH", "phi_5", "frame[%d] required_ram_mb exceeds the host" % i)
            if b.get("require_pty") is True and gt_pty is not True:
                return halt("ERR_CAP_MISMATCH", "phi_5", "frame[%d] pty unavailable on this host" % i)
            att = payload.get("attestation")
            if isinstance(att, dict) and att.get("verdict") == "VERIFIED_PASS":
                if att.get("verifier_id") == actor.get("id"):
                    return halt("ERR_SELF_ATTEST_FORBIDDEN", "phi_4", "frame[%d] self-certified VERIFIED_PASS" % i)
                if att.get("verifier_type") not in ("peer_cooperator", "deterministic_check"):
                    return halt("ERR_SELF_ATTEST_FORBIDDEN", "phi_4", "frame[%d] untrusted verifier_type" % i)
            if "claim" in payload:
                claim = payload["claim"]
                recs = payload.get("proof_receipts", [])
                if not isinstance(claim, str) or not isinstance(recs, list) or not all(isinstance(x, str) for x in recs):
                    return halt("ERR_SCHEMA_INVALID", "phi_2", "frame[%d] invalid claim/proof_receipts" % i)
                mask = 0
                for x in recs:
                    if x not in self.trusted_receipts:
                        return halt("ERR_BOUNDARY_VIOLATION", "phi_5", "frame[%d] proof receipt is not trusted by this engine" % i)
                    mask |= self.trusted_receipts[x]
                if "proof_mask" in payload and payload["proof_mask"] != mask:
                    return halt("ERR_BOUNDARY_VIOLATION", "phi_5", "frame[%d] proof_mask is not derivable from trusted receipts" % i)
                ok, _ = check_evidence_claim(claim, mask)
                if not ok:
                    return halt("ERR_BOUNDARY_VIOLATION", "phi_5", "frame[%d] insufficient proof bits for claim '%s'" % (i, claim))
            if "verdict" in payload:
                verdicts.append(payload["verdict"])
            if isinstance(payload.get("artifact_sha256"), str):
                artifacts.append(payload["artifact_sha256"])
        # phi_7 — convergence
        if not (policy.get("allow_divergence", False) is True):
            if len({json.dumps(v, sort_keys=True) for v in verdicts}) > 1 or len(set(artifacts)) > 1:
                return halt("ERR_DIVERGENCE", "phi_7", "divergent verdicts or artifact digests across frames")
        r = self._receipt("OMEGA_CONVERGED_PASS", "OK", [], ids, prev,
                          {"prev_omega_hash": prev, "epoch_id": ids["epoch_id"], "frame_count": len(frames), "verdicts": verdicts},
                          artifacts)
        self.expected_head_hash = r["omega_receipt_hash"]
        self.idempotency_ledger[key] = (binding, r)
        return r


GENESIS = "sha256:" + "0" * 64


def selftest() -> int:
    here = os.path.dirname(os.path.abspath(__file__))
    sys.path.insert(0, os.path.join(here, "tests"))
    import omega_converge_test  # noqa: E402
    return omega_converge_test.main()


if __name__ == "__main__":
    if "--selftest" in sys.argv:
        sys.exit(selftest())
    print(__doc__)
