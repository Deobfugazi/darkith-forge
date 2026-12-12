#!/usr/bin/env python3
"""Tier 1/2 artifact gate: the shipped lib{goja,lua,wazero}.so must be static aarch64 ELF files whose sha256
and source hash match tools/tier/MANIFEST.json. A source edit without a rebuild FAILS (stale binary = unverified claim).
Exit 0 pass, 1 fail. This gate proves provenance and shape only; it does NOT prove the binaries run on a device
(that is suite section K in tools/bench/darkith_adversarial.sh)."""
import hashlib, json, os, struct, sys
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
TIER = os.path.join(ROOT, "tools", "tier")
LIBS = os.path.join(ROOT, "app", "src", "main", "jniLibs", "arm64-v8a")
NAMES = ["libgoja.so", "liblua.so", "libwazero.so"]
def sha(p):
    h = hashlib.sha256()
    with open(p, "rb") as f: h.update(f.read())
    return h.hexdigest()
def src_hash():
    h = hashlib.sha256()
    for d, _, fs in sorted(os.walk(TIER)):
        for n in sorted(fs):
            if n.endswith(".go") or n in ("go.mod", "go.sum"):
                p = os.path.join(d, n); h.update(os.path.relpath(p, TIER).encode()); h.update(open(p, "rb").read())
    return h.hexdigest()
def elf_ok(p):
    b = open(p, "rb").read(64)
    if b[:4] != b"\x7fELF" or b[4] != 2 or b[5] != 1: return "not ELF64 little-endian"
    if struct.unpack("<H", b[18:20])[0] != 183: return "not aarch64 (e_machine!=183)"
    data = open(p, "rb").read()
    if b".interp" in data[:4096] or b"ld-linux" in data[:4096]: return "has a dynamic interpreter (not static)"
    return None
def main():
    man = os.path.join(TIER, "MANIFEST.json")
    if "--write-manifest" in sys.argv:
        m = {"source_sha256": src_hash(), "files": {n: {"sha256": sha(os.path.join(LIBS, n)), "bytes": os.path.getsize(os.path.join(LIBS, n))} for n in NAMES}}
        json.dump(m, open(man, "w"), indent=2, sort_keys=True); open(man, "a").write("\n"); return 0
    fails = []
    if not os.path.exists(man): print("tier_gate: FAIL no MANIFEST.json"); return 1
    m = json.load(open(man))
    if m.get("source_sha256") != src_hash(): fails.append("tools/tier sources changed since the binaries were built (run tools/tier/build_tier.sh)")
    for n in NAMES:
        p = os.path.join(LIBS, n)
        if not os.path.exists(p): fails.append(n + " missing"); continue
        e = elf_ok(p)
        if e: fails.append(f"{n}: {e}")
        if sha(p) != m["files"].get(n, {}).get("sha256"): fails.append(n + ": sha256 differs from MANIFEST")
    for f in fails: print("tier_gate: FAIL", f)
    if not fails: print("tier_gate: PASS (provenance + ELF shape only; device execution is suite section K)")
    return 1 if fails else 0
sys.exit(main())
