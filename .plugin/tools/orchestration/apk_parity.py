#!/usr/bin/env python3
"""apk_parity.py — prove a built APK contains exactly what the repo says it should.

WHY THIS EXISTS
---------------
On 2026-12-16 the Operator asked "how come the apk you served never contained these?"
The answer was not a build failure. dist/Darkith-2.1.0-omega.apk was dated 2026-12-14
while the ported pages were written 2026-12-16, so the artifact predated the work by two
days and had simply never been rebuilt. It shipped 22 assets against the repo's 29.

Nothing in the chain noticed, because "the build exited 0" is not the same claim as
"the artifact matches the source". This tool makes the second claim testable, and it
reads the packed bytes rather than the build log (SPI-2, MUST #20).

It uses zipfile, never `unzip`: Termux ships no unzip, and a probe that silently fails
looks exactly like a clean negative.

CHECKS
  1. asset parity      every file under app/src/main/assets is in the APK, byte-identical
  2. stale asset       nothing in the APK's assets/ is absent from the repo
  3. secret exclusion  no signing material (release_key/release_cert/*.keystore) packed
  4. native libs       every jniLibs/<abi>/*.so is packed, STORED and 4-byte aligned
  5. arsc stored       resources.arsc is STORED (API 30+ install requirement)
  6. dex symbols       declared must-have symbols really resolve in classes*.dex
  7. signature         the APK verifies (delegated to apksigner if present)

USAGE
  python3 tools/orchestration/apk_parity.py app-signed.apk
  python3 tools/orchestration/apk_parity.py app-signed.apk --require fileList --require HkFileProvider
  python3 tools/orchestration/apk_parity.py app-signed.apk --json

EXIT  0 all checks pass · 1 a check failed · 2 the APK is missing/unreadable
"""
import argparse
import hashlib
import json
import os
import subprocess
import sys
import zipfile

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
ASSETS = os.path.join(ROOT, "app", "src", "main", "assets")
JNILIBS = os.path.join(ROOT, "app", "src", "main", "jniLibs")

SECRET = ("release_key", "release_cert", ".keystore", ".jks", ".p12", ".pfx", ".pem")

results = []


def check(name, ok, detail=""):
    results.append({"check": name, "ok": bool(ok), "detail": detail})
    return ok


def sha(b):
    return hashlib.sha256(b).hexdigest()


def repo_assets():
    out = {}
    if not os.path.isdir(ASSETS):
        return out
    for base, _, files in os.walk(ASSETS):
        for f in files:
            p = os.path.join(base, f)
            out["assets/" + os.path.relpath(p, ASSETS).replace(os.sep, "/")] = p
    return out


def main():
    ap = argparse.ArgumentParser(description=__doc__,
                                 formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("apk")
    ap.add_argument("--require", action="append", default=[],
                    help="a symbol that must appear in classes*.dex (repeatable)")
    ap.add_argument("--json", action="store_true")
    args = ap.parse_args()

    if not os.path.isfile(args.apk):
        print("BLOCKED: no APK at %s" % args.apk, file=sys.stderr)
        return 2
    try:
        z = zipfile.ZipFile(args.apk)
        names = set(z.namelist())
    except (zipfile.BadZipFile, OSError) as e:
        print("BLOCKED: cannot read %s: %s" % (args.apk, e), file=sys.stderr)
        return 2

    # 1 + 2. asset parity, both directions
    want = repo_assets()
    packed = {n for n in names if n.startswith("assets/")}
    missing = sorted(set(want) - packed)
    check("every repo asset is in the APK", not missing,
          "missing: " + ", ".join(missing[:12]) if missing else "%d assets" % len(want))

    mismatched = []
    for k, p in sorted(want.items()):
        if k not in packed:
            continue
        try:
            with open(p, "rb") as f:
                if sha(f.read()) != sha(z.read(k)):
                    mismatched.append(k)
        except (OSError, KeyError):
            mismatched.append(k)
    check("every packed asset is byte-identical to the repo", not mismatched,
          "differ: " + ", ".join(mismatched[:12]) if mismatched else "%d compared" % len(want))

    extra = sorted(packed - set(want))
    check("the APK carries no asset the repo does not have", not extra,
          "stale: " + ", ".join(extra[:12]) if extra else "none")

    # 3. secrets
    leaked = sorted(n for n in names if any(s in n.lower() for s in SECRET))
    check("no signing material is packed", not leaked,
          "leaked: " + ", ".join(leaked[:8]) if leaked else "clean")

    # 4. native libs
    jni = {}
    if os.path.isdir(JNILIBS):
        for abi in sorted(os.listdir(JNILIBS)):
            d = os.path.join(JNILIBS, abi)
            if not os.path.isdir(d):
                continue
            for f in sorted(os.listdir(d)):
                jni["lib/%s/%s" % (abi, f)] = os.path.join(d, f)
    absent = sorted(set(jni) - names)
    check("every jniLibs .so is packed", not absent,
          "missing: " + ", ".join(absent[:8]) if absent else "%d libs" % len(jni))

    def aligned_ok(info, raw):
        # zipalign pads the LOCAL file header's extra field, so the data offset is
        #   header_offset + 30 + len(local name) + len(local extra)
        # ZipInfo.extra is the CENTRAL directory's extra field, which is a different
        # field and is usually empty. Reading it reported correctly-built APKs as
        # unaligned - a false FAIL, which is as damaging as a false PASS. Parse the
        # local header from the raw bytes instead.
        off = info.header_offset
        if raw[off:off + 4] != b"PK\x03\x04":
            return False
        name_len = int.from_bytes(raw[off + 26:off + 28], "little")
        extra_len = int.from_bytes(raw[off + 28:off + 30], "little")
        data_off = off + 30 + name_len + extra_len
        return data_off % 4 == 0

    bad_store = [n for n in jni if n in names and z.getinfo(n).compress_type != zipfile.ZIP_STORED]
    check("every packed .so is STORED (not deflated)", not bad_store,
          "deflated: " + ", ".join(bad_store[:8]) if bad_store else "all stored")

    with open(args.apk, "rb") as _f:
        _raw = _f.read()
    bad_align = [n for n in jni if n in names and not aligned_ok(z.getinfo(n), _raw)]
    check("every packed .so is 4-byte aligned", not bad_align,
          "unaligned: " + ", ".join(bad_align[:8]) if bad_align else "all aligned")

    # 5. resources.arsc
    if "resources.arsc" in names:
        check("resources.arsc is STORED",
              z.getinfo("resources.arsc").compress_type == zipfile.ZIP_STORED,
              "compress_type=%d" % z.getinfo("resources.arsc").compress_type)
    else:
        check("resources.arsc is present", False, "absent from the archive")

    # 6. dex symbols
    dex = b""
    for n in sorted(names):
        if n.startswith("classes") and n.endswith(".dex"):
            dex += z.read(n)
    check("classes.dex is present and non-empty", bool(dex), "%d bytes" % len(dex))
    for sym in args.require:
        check("dex defines %r" % sym, sym.encode("utf-8") in dex, "")

    # 7. signature
    apksigner = os.path.join(ROOT, ".tools", "apksigner")
    if os.access(apksigner, os.X_OK):
        try:
            r = subprocess.run([apksigner, "verify", args.apk],
                               capture_output=True, text=True, timeout=180)
            check("apksigner verify passes", r.returncode == 0,
                  (r.stdout + r.stderr).strip().splitlines()[0] if (r.stdout + r.stderr).strip() else "")
        except (OSError, subprocess.SubprocessError) as e:
            check("apksigner verify passes", False, "could not run: %r" % (e,))
    else:
        check("apksigner verify passes", False, "SKIP: no apksigner at .tools/apksigner")

    failed = [r for r in results if not r["ok"]]
    if args.json:
        print(json.dumps({"apk": args.apk, "size": os.path.getsize(args.apk),
                          "checks": results, "failed": len(failed)}, indent=2))
    else:
        print("== apk parity: %s (%d bytes) ==" % (args.apk, os.path.getsize(args.apk)))
        for r in results:
            print(("  PASS  " if r["ok"] else "  FAIL  ") + r["check"]
                  + (("  [" + r["detail"] + "]") if r["detail"] else ""))
        print()
        print("APK PARITY: %s" % ("ALL PASS" if not failed else "%d FAILED" % len(failed)))
    return 0 if not failed else 1


if __name__ == "__main__":
    sys.exit(main())
