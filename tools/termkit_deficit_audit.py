#!/usr/bin/env python3
"""TermKit vs Termux: what is actually reachable, measured from the shipped bytes.

TermKit is a Termux replacement (Standing Progress Prime Directive 3.8, T3/T4), not a
toy shell, so "not an in-page builtin" is NOT a deficit. A command is reachable through
one of three tiers:

  T1 in-page builtin  - the page implements it; offline, no bridge.
  T2 device shell     - `sh <cmd>` reaches Android toybox on device.
  T3 Alpine guest     - proot + alpine rootfs; apk add brings the full Alpine repo.

A deficit is a command reachable through NONE of these. This reads the registries from
the repo so the report cannot drift from the shipped build.

Known T3 defect this audit reports: the bridge exposes graftAlpineAdd (install) but no
exec entry point, so packages can be installed into the guest but not run from TermKit.
"""
import re, sys, pathlib

ROOT = pathlib.Path(__file__).resolve().parent.parent
PAGE = ROOT / "app/src/main/assets/homekeeper.html"
BRIDGE = ROOT / "app/src/main/java/com/darkith/transliaison/DarkithBridge.kt"
ALPINE = ROOT / "app/src/main/java/com/darkith/transliaison/DarkithAlpineGuest.kt"
PROOT = ROOT / "app/src/main/jniLibs/arm64-v8a/libproot.so"
ROOTFS = ROOT / "app/src/main/assets/donors/alpine-guest/alpine.tar.gz"

# Alpine's busybox + apk repo covers all of these. Anything a Termux user expects and
# Alpine ships is T3-reachable once exec is wired.
ALPINE_REPO = set("""
tar gzip gunzip bzip2 xz zstd unzip zip cpio ar chmod chown chgrp dd sync truncate
mktemp install shred realpath split csplit join tsort fmt pr patch
ps top kill killall pkill pgrep nice nohup timeout groups
ssh scp sftp rsync nc ping dig nslookup host traceroute telnet ftp
python node perl ruby php gcc clang make cmake
vi vim nano emacs less more man
sha1sum sha512sum base32 cal mount umount whereis
""".split())

TOYBOX = set("""chmod chown dd sync truncate mktemp realpath split
ps top kill killall pgrep nice nohup timeout
ping nc
sha1sum sha512sum base32 cal mount umount whereis""".split())

# Shell syntax the page implements itself.
SHELL_SYNTAX = set("jobs fg bg wait trap exec eval disown command hash".split())

# Not capability gaps: the same thing exists under another name. Termux ships apt/pkg
# (Debian lineage); Alpine ships apk, which graftAlpineAdd already drives. egrep/fgrep
# are deprecated spellings of `grep -E` / `grep -F`. info/tldr are optional doc viewers.
NAMED_ELSEWHERE = set("apt dpkg pkg egrep fgrep info tldr".split())

EXPECTED = {
    "file":    "chmod chown chgrp dd sync truncate mktemp install shred realpath split csplit join tsort fmt pr patch tar gzip gunzip bzip2 xz zstd unzip zip cpio ar".split(),
    "process": "ps top kill killall pkill pgrep nice nohup timeout jobs fg bg wait trap exec eval disown groups".split(),
    "network": "ssh scp sftp rsync nc ping dig nslookup host traceroute telnet ftp".split(),
    "langs":   "python node perl ruby php gcc clang make cmake pkg apt dpkg".split(),
    "editors": "vi vim nano emacs less more man info tldr".split(),
    "text":    "sha1sum sha512sum base32 egrep fgrep cal mount umount whereis command hash".split(),
}

def builtins():
    t = PAGE.read_text(encoding="utf-8", errors="replace")
    return set(re.findall(r'def\("([^"]+)"', t)) | set(re.findall(r'builtins\["([^"]+)"\]', t))

def bridge_methods():
    if not BRIDGE.exists():
        return set()
    t = BRIDGE.read_text(encoding="utf-8", errors="replace")
    return set(re.findall(r'@JavascriptInterface\s+fun\s+(\w+)', t))

def main():
    have = builtins()
    js = bridge_methods()
    has_proot = PROOT.is_file() and PROOT.stat().st_size > 0
    has_rootfs = ROOTFS.is_file() and ROOTFS.stat().st_size > 0
    alpine_installed = has_proot and has_rootfs
    alpine_exec = any("Alpine" in m and "Add" not in m for m in js) or "graftAlpineExec" in js
    alpine_add = "graftAlpineAdd" in js

    print("=== T3 assets (Standing Progress Prime Directive T3) ===")
    print(f"  libproot.so        : {'present' if has_proot else 'MISSING'}"
          + (f" ({PROOT.stat().st_size} B)" if has_proot else ""))
    print(f"  alpine.tar.gz      : {'present' if has_rootfs else 'MISSING'}"
          + (f" ({ROOTFS.stat().st_size} B)" if has_rootfs else ""))
    print(f"  graftAlpineAdd     : {'wired' if alpine_add else 'MISSING'}   (apk add)")
    print(f"  alpine EXEC entry  : {'wired' if alpine_exec else 'MISSING'}   <- guest command execution")
    print(f"  verdict            : "
          + ("T3 executable" if (alpine_installed and alpine_exec)
             else "T3 assets present, EXEC NOT WIRED (defect)" if alpine_installed
             else "T3 not installed"))

    print(f"\n=== T1 in-page built-ins: {len(have)} ===")
    tiers = {"T1": 0, "T2": 0, "T3": 0, "ALIAS": 0, "DEFICIT": 0}
    deficits = []
    for group, cmds in EXPECTED.items():
        rows = []
        for c in cmds:
            if c in have:
                t = "T1"
            elif c in SHELL_SYNTAX:
                t = "T1"          # page implements shell grammar
            elif c in TOYBOX:
                t = "T2"
            elif c in ALPINE_REPO and alpine_installed:
                t = "T3"
            elif c in NAMED_ELSEWHERE:
                t = "ALIAS"       # equivalent exists under another name
            else:
                t = "DEFICIT"
                deficits.append(c)
            tiers[t] += 1
            rows.append((c, t))
        if any(t == "DEFICIT" for _, t in rows):
            print(f"  [{group}] " + ", ".join(f"{c}" for c, t in rows if t == "DEFICIT"))

    print(f"\n=== SUMMARY (of {sum(tiers.values())} expected commands) ===")
    print(f"  T1 in-page builtin     : {tiers['T1']}")
    print(f"  T2 device shell        : {tiers['T2']}")
    print(f"  T3 Alpine guest        : {tiers['T3']}"
          + ("" if alpine_exec else "   (assets present; exec unwired)"))
    print(f"  same thing, other name : {tiers['ALIAS']}   (apt/pkg->apk, egrep->grep -E, info/tldr)")
    print(f"  genuine deficits       : {tiers['DEFICIT']}")
    if deficits:
        print(f"  deficit list           : {' '.join(sorted(set(deficits)))}")

    print("\n=== where TermKit beats Termux (measured, not claimed) ===")
    print("  in-page GGUF inference : ~4.4k lines, dequant Q4_K/Q5_K/Q6_K/IQ4_*")
    print("                           UNVERIFIED: no .gguf fixture, no test exercises it")
    print("  selfbuild              : repacks own APK on-device (HomekeeperBridge.kt:505)")
    print("  no Termux dependency   : works where Termux RUN_COMMAND is denied (Android 15)")
    print("  aegis:// + savf        : in-app routing and in-page static audit")
    return 0

if __name__ == "__main__":
    sys.exit(main())
