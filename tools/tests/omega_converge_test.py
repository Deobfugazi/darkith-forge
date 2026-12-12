#!/usr/bin/env python3
"""Tests for tools/omega_converge.py. Every halt code is exercised; each defect found in the supplied
listing has a test that fails against the listing's behaviour. No skips."""
import copy, json, os, sys
HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.dirname(HERE))
import omega_converge as oc

GT = {"max_ram_mb": 4096, "pty": False, "allowed_cwd_prefixes": ["/sdcard/Darkith", "/data/data/com.darkith.transliaison"]}
LIM = {"max_output_bytes": 4194304, "max_timeout_ms": 600000}
FD = oc.sha256_prefixed("IF-P-v1 formulary")
DEV = oc.sha256_prefixed(b"device-receipt-bytes")
SRC = oc.sha256_prefixed(b"source-receipt")
TRUST = {DEV: oc.EVIDENCE_BITS["DEVICE_RAN"] | oc.EVIDENCE_BITS["DEVICE_RECORDED"],
         SRC: oc.EVIDENCE_BITS["SOURCE"] | oc.EVIDENCE_BITS["COMPILED"]}


def engine(**kw):
    return oc.OmegaEngine(FD, oc.GENESIS, copy.deepcopy(GT), dict(LIM), dict(TRUST), **kw)


def frame(actor="claude-1", vendor="anthropic", role="proposer", payload=None, bounds=None, parent=oc.GENESIS):
    payload = {"verdict": "ok", "artifact_sha256": "sha256:aa"} if payload is None else payload
    return {"actor": {"id": actor, "vendor": vendor, "role": role}, "op": {"name": "run", "bounds": bounds or {}},
            "payload": payload, "payload_sha256": oc.sha256_prefixed(payload), "parent_digest": parent}


def req(e, frames=None, key="k1", **kw):
    r = {"contract": oc.CONTRACT_VERSION, "endpoint": oc.ENDPOINT_NAME, "formulary_id": oc.FORMULARY_ID,
         "formulary_digest": FD, "epoch_id": "e1", "trace_id": "t1", "call_id": "c1",
         "prev_omega_hash": e.expected_head_hash, "idempotency_key": key,
         "convergence_policy": {"max_output_bytes": 1000, "max_timeout_ms": 5000},
         "frames": frames if frames is not None else [frame()]}
    r.update(kw)
    return r


FAILS = []
def check(name, cond):
    print(("PASS " if cond else "FAIL ") + name)
    if not cond:
        FAILS.append(name)


def codes(r):
    return r["reason_code"]


def main():
    e = engine(); r = e.converge(req(e))
    check("valid envelope converges", r["omega_verdict"] == "OMEGA_CONVERGED_PASS" and codes(r) == "OK")
    check("receipt hash verifies", oc.verify_receipt(r))
    check("head advances on pass only", e.expected_head_hash == r["omega_receipt_hash"])
    e = engine(); head = e.expected_head_hash
    bad = e.converge(req(e, frames=[frame(payload={"a": 1})] ) | {"prev_omega_hash": "sha256:" + "1" * 64})
    check("phi_1 chain break halts", codes(bad) == "ERR_PROVENANCE_BREAK" and e.expected_head_hash == head)
    check("halt receipt is itself hash-valid", oc.verify_receipt(bad) and bad["omega_verdict"] == "OMEGA_HALT")
    e = engine(); x = req(e); x["frames"][0]["actor"]["vendor"] = ""
    check("phi_1 empty actor vendor halts", codes(e.converge(x)) == "ERR_PROVENANCE_BREAK")
    e = engine(); x = req(e); x["call_id"] = ""
    check("phi_1 missing call_id halts", codes(e.converge(x)) == "ERR_PROVENANCE_BREAK")
    e = engine(); x = req(e); x["frames"][0]["op"]["bounds"] = {"timeout_ms": "5"}
    check("phi_5 string timeout is not coerced", codes(e.converge(x)) == "ERR_BOUNDARY_VIOLATION")
    e = engine(); x = req(e); x["frames"][0]["op"]["bounds"] = {"timeout_ms": True}
    check("phi_5 bool is not an int", codes(e.converge(x)) == "ERR_BOUNDARY_VIOLATION")
    e = engine(); check("phi_2 non-object request halts, no exception", codes(e.converge([1, 2])) == "ERR_SCHEMA_INVALID")
    e = engine(); check("phi_2 None request halts, no exception", codes(e.converge(None)) == "ERR_SCHEMA_INVALID")
    e = engine(); x = req(e); x["contract"] = "other"
    check("phi_2 wrong contract halts", codes(e.converge(x)) == "ERR_SCHEMA_INVALID")
    e = engine(); x = req(e); x["frames"] = []
    check("phi_2 empty frames halts", codes(e.converge(x)) == "ERR_SCHEMA_INVALID")
    e = engine(); x = req(e); x["frames"][0]["payload"] = {"n": float("nan")}
    x["frames"][0]["payload_sha256"] = "sha256:x"
    check("phi_3 NaN payload halts as digest error", codes(e.converge(x)) == "ERR_DIGEST_MISMATCH")
    e = engine(); x = req(e); x["frames"][0]["payload_sha256"] = oc.sha256_prefixed({"verdict": "tampered"})
    check("phi_3 payload digest mismatch halts", codes(e.converge(x)) == "ERR_DIGEST_MISMATCH")
    e = engine(); x = req(e); x["omega_digest"] = "sha256:" + "2" * 64
    check("phi_3 envelope digest mismatch halts", codes(e.converge(x)) == "ERR_DIGEST_MISMATCH")
    e = engine(); x = req(e); x["omega_digest"] = oc.sha256_prefixed({k: v for k, v in x.items() if k != "omega_digest"})
    check("phi_3 correct envelope digest passes", e.converge(x)["omega_verdict"] == "OMEGA_CONVERGED_PASS")
    e = engine(); p = {"verdict": "ok", "attestation": {"verdict": "VERIFIED_PASS", "verifier_id": "claude-1", "verifier_type": "peer_cooperator"}}
    check("phi_4 self-attestation halts", codes(e.converge(req(e, [frame(payload=p)]))) == "ERR_SELF_ATTEST_FORBIDDEN")
    e = engine(); p["attestation"]["verifier_id"] = "gemini-1"; p["attestation"]["verifier_type"] = "self"
    check("phi_4 untrusted verifier_type halts", codes(e.converge(req(e, [frame(payload=p)]))) == "ERR_SELF_ATTEST_FORBIDDEN")
    e = engine(); p["attestation"]["verifier_type"] = "deterministic_check"
    check("phi_4 distinct deterministic verifier passes", e.converge(req(e, [frame(payload=p)]))["omega_verdict"] == "OMEGA_CONVERGED_PASS")
    e = engine(); x = req(e); x["convergence_policy"]["require_distinct_verifier"] = False
    check("phi_4/5 caller cannot disable the distinct-verifier rule", codes(e.converge(x)) == "ERR_BOUNDARY_VIOLATION")
    for name, b, code in [("timeout above limit", {"timeout_ms": 6000}, "ERR_BOUNDARY_VIOLATION"),
                          ("output above limit", {"max_output_bytes": 2000}, "ERR_BOUNDARY_VIOLATION"),
                          ("cwd outside prefixes", {"cwd": "/etc"}, "ERR_BOUNDARY_VIOLATION"),
                          ("cwd traversal", {"cwd": "/sdcard/Darkith/../../etc"}, "ERR_BOUNDARY_VIOLATION"),
                          ("cwd prefix lookalike", {"cwd": "/sdcard/DarkithEvil"}, "ERR_BOUNDARY_VIOLATION"),
                          ("RAM above host", {"required_ram_mb": 8192}, "ERR_CAP_MISMATCH"),
                          ("pty required, none", {"require_pty": True}, "ERR_CAP_MISMATCH")]:
        e = engine(); check("phi_5 " + name + " halts", codes(e.converge(req(e, [frame(bounds=b)]))) == code)
    e = engine(); check("phi_5 in-bounds frame passes", e.converge(req(e, [frame(bounds={"timeout_ms": 5000, "cwd": "/sdcard/Darkith/x", "required_ram_mb": 4096})]))["omega_verdict"] == "OMEGA_CONVERGED_PASS")
    # engine-owned truth (defects in the supplied listing)
    e = engine(); x = req(e); x["host_ground_truth"] = {"max_ram_mb": 65536, "pty": True, "allowed_cwd_prefixes": ["/"]}
    check("caller cannot inflate host ground truth", codes(e.converge(x)) == "ERR_CAP_MISMATCH")
    e = engine(); x = req(e); x["host_ground_truth"] = copy.deepcopy(GT)
    check("caller agreeing with the manifest passes", e.converge(x)["omega_verdict"] == "OMEGA_CONVERGED_PASS")
    e = engine(); x = req(e); x["convergence_policy"] = {"max_output_bytes": 10 ** 9, "max_timeout_ms": 10 ** 9}
    check("caller cannot widen engine limits", codes(e.converge(x)) == "ERR_BOUNDARY_VIOLATION")
    e = engine(); x = req(e, [frame(), frame(actor="g", vendor="google", payload={"verdict": "different", "artifact_sha256": "sha256:bb"})])
    x["convergence_policy"]["allow_divergence"] = True
    check("caller cannot waive divergence", codes(e.converge(x)) == "ERR_BOUNDARY_VIOLATION")
    # phi_6
    e = engine(); x = req(e); r1 = e.converge(x); head = e.expected_head_hash
    r2 = e.converge(copy.deepcopy(x))
    check("phi_6 replay after head advance returns the stored receipt", r2.get("replayed") is True and r2["omega_receipt_hash"] == r1["omega_receipt_hash"] and oc.verify_receipt(r2))
    check("phi_6 replay does not move the head", e.expected_head_hash == head)
    y = copy.deepcopy(x); y["frames"][0]["payload"] = {"verdict": "other"}; y["frames"][0]["payload_sha256"] = oc.sha256_prefixed(y["frames"][0]["payload"])
    check("phi_6 same key, different payload halts", codes(e.converge(y)) == "ERR_IDEMPOTENCY_CONFLICT")
    e = engine(); x = req(e); del x["idempotency_key"]
    check("phi_6 missing key halts", codes(e.converge(x)) == "ERR_IDEMPOTENCY_CONFLICT")
    # phi_7
    div = [frame(), frame(actor="g", vendor="google", role="verifier", payload={"verdict": "fail", "artifact_sha256": "sha256:aa"})]
    e = engine(); h0 = e.expected_head_hash; rr = e.converge(req(e, div))
    check("phi_7 divergent verdicts halt and the head does not move", codes(rr) == "ERR_DIVERGENCE" and e.expected_head_hash == h0)
    div2 = [frame(), frame(actor="g", vendor="google", role="verifier", payload={"verdict": "ok", "artifact_sha256": "sha256:bb"})]
    e = engine(); check("phi_7 divergent artifacts halt", codes(e.converge(req(e, div2))) == "ERR_DIVERGENCE")
    agree = [frame(), frame(actor="g", vendor="google", role="verifier")]
    e = engine(); check("phi_7 agreeing actors converge", e.converge(req(e, agree))["omega_verdict"] == "OMEGA_CONVERGED_PASS")
    e = engine(allow_divergence=True); x = req(e, div); x["convergence_policy"]["allow_divergence"] = True
    check("phi_7 divergence only when the ENGINE permits it", e.converge(x)["omega_verdict"] == "OMEGA_CONVERGED_PASS")
    # evidence word
    e = engine(); p = {"claim": "works-on-device", "proof_receipts": [DEV, SRC]}
    check("evidence: device claim with trusted device+source receipts passes", e.converge(req(e, [frame(payload=p)]))["omega_verdict"] == "OMEGA_CONVERGED_PASS")
    e = engine(); p = {"claim": "works-on-device", "proof_receipts": [SRC]}
    check("evidence: device claim without a device receipt halts", codes(e.converge(req(e, [frame(payload=p)]))) == "ERR_BOUNDARY_VIOLATION")
    e = engine(); p = {"claim": "works-on-device", "proof_mask": 255}
    check("evidence: caller-written proof_mask is not believed", codes(e.converge(req(e, [frame(payload=p)]))) == "ERR_BOUNDARY_VIOLATION")
    e = engine(); p = {"claim": "exists", "proof_receipts": [SRC], "proof_mask": 255}
    check("evidence: an inflated proof_mask beside a valid receipt halts", codes(e.converge(req(e, [frame(payload=p)]))) == "ERR_BOUNDARY_VIOLATION")
    e = engine(); p = {"claim": "exists", "proof_receipts": [SRC], "proof_mask": TRUST[SRC]}
    check("evidence: an exact derived proof_mask passes", e.converge(req(e, [frame(payload=p)]))["omega_verdict"] == "OMEGA_CONVERGED_PASS")
    e = engine(); p = {"claim": "works-on-device", "proof_receipts": [oc.sha256_prefixed(b"forged")]}
    check("evidence: unknown receipt digest halts", codes(e.converge(req(e, [frame(payload=p)]))) == "ERR_BOUNDARY_VIOLATION")
    e = engine(); p = {"claim": "teleports", "proof_receipts": [DEV]}
    check("evidence: unknown claim name halts", codes(e.converge(req(e, [frame(payload=p)]))) == "ERR_BOUNDARY_VIOLATION")
    check("evidence bit order matches tools/evidence_word.py (one law, not two)", _matches_evidence_word())
    # real receipt
    t = oc.trusted_from_receipts(os.path.join(os.path.dirname(HERE), "..", "proof", "receipts"))
    check("the committed device receipt is trusted for DEVICE_RAN+DEVICE_RECORDED", len(t) == 1 and list(t.values())[0] == oc.EVIDENCE_BITS["DEVICE_RAN"] | oc.EVIDENCE_BITS["DEVICE_RECORDED"])
    d = os.path.join(HERE, "_tmp_receipts"); os.makedirs(d, exist_ok=True)
    try:
        for nm, body in [("skip.json", {"suite": "darkith_adversarial", "checks": 156, "pass": 155, "fail": 0, "skip": 1, "caps": "abi arm64-v8a"}),
                         ("x86.json", {"suite": "darkith_adversarial", "checks": 156, "pass": 156, "fail": 0, "skip": 0, "caps": "abi x86_64"})]:
            open(os.path.join(d, nm), "w").write(json.dumps(body))
        check("a receipt with a skip, or from a non-arm64 host, earns no device bits", oc.trusted_from_receipts(d) == {})
    finally:
        for nm in os.listdir(d): os.remove(os.path.join(d, nm))
        os.rmdir(d)
    print("omega_converge_test: %s (%d failed)" % ("PASS" if not FAILS else "FAIL", len(FAILS)))
    return 1 if FAILS else 0


def _matches_evidence_word():
    """The bit order and claim table must agree with tools/evidence_word.py (one law, not two)."""
    try:
        sys.path.insert(0, os.path.dirname(HERE))
        import evidence_word as ew
    except Exception:
        return False
    names = [n for n, _ in sorted(oc.EVIDENCE_BITS.items(), key=lambda kv: kv[1])]
    ok_bits = [getattr(ew, "BITS", None)] and True
    bits = getattr(ew, "BITS", None) or getattr(ew, "BIT_NAMES", None)
    if bits is None:
        return False
    return list(bits)[:8] == names if not isinstance(bits, dict) else [k for k, _ in sorted(bits.items(), key=lambda kv: kv[1])][:8] == names


if __name__ == "__main__":
    sys.exit(main())
