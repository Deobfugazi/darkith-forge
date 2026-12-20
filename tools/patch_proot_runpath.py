#!/usr/bin/env python3
"""patch_proot_runpath.py — point Termux's proot at its own directory.

THE DEFECT
----------
libproot.so is Termux's binary. Its .dynamic section carries:

    RUNPATH /data/data/com.termux/files/usr/lib
    NEEDED  libtalloc.so, libandroid-shmem.so, libc.so

RUNPATH is searched BEFORE LD_LIBRARY_PATH. That Termux path does not exist inside our
app, so the linker gave up there and never consulted the LD_LIBRARY_PATH we set. On the
device this surfaced as:

    CANNOT LINK EXECUTABLE ".../lib/arm64/libproot.so":
    library "libtalloc.so" not found: needed by main executable

...even though libtalloc.so IS packaged in the same directory.

THE FIX
-------
Rewrite the RUNPATH string in place to "$ORIGIN" (the directory containing the binary),
NUL-padded to the same length so every offset in the file is unchanged. libtalloc.so and
libandroid-shmem.so live in that same directory, so they resolve with no environment
variable at all.

This script is idempotent and verifies its own work: it refuses to write unless the
result is the same size, the ELF header is intact, and every byte outside the RUNPATH
string is byte-identical to the input.

USAGE  python3 tools/patch_proot_runpath.py [path-to-libproot.so]
EXIT   0 patched or already correct · 1 verification failed · 2 bad input
"""
import os
import struct
import sys

TERMUX_LIB = b"/data/data/com.termux/files/usr/lib\x00"
ORIGIN = b"$ORIGIN"
DT_RUNPATH, DT_NEEDED = 29, 1
TAGS = {DT_NEEDED: "NEEDED", DT_RUNPATH: "RUNPATH"}


def dyn_strings(d):
    shoff = struct.unpack_from("<Q", d, 0x28)[0]
    shent = struct.unpack_from("<H", d, 0x3A)[0]
    shnum = struct.unpack_from("<H", d, 0x3C)[0]
    shstrndx = struct.unpack_from("<H", d, 0x3E)[0]
    secs = []
    for i in range(shnum):
        o = shoff + i * shent
        nm, typ, fl, ad, off, sz, lk, inf, al, ent = struct.unpack_from("<IIQQQQIIQQ", d, o)
        secs.append({"name": nm, "off": off, "size": sz})
    shstr = secs[shstrndx]

    def sname(n):
        e = d.index(b"\0", shstr["off"] + n)
        return d[shstr["off"] + n:e].decode()

    dyn = dstr = None
    for s in secs:
        if sname(s["name"]) == ".dynamic":
            dyn = s
        if sname(s["name"]) == ".dynstr":
            dstr = s
    out = []
    if dyn and dstr:
        for i in range(dyn["size"] // 16):
            tag, val = struct.unpack_from("<qQ", d, dyn["off"] + i * 16)
            if tag == 0:
                break
            if tag in TAGS:
                e = d.index(b"\0", dstr["off"] + val)
                out.append((TAGS[tag], d[dstr["off"] + val:e].decode()))
    return out


def main():
    p = sys.argv[1] if len(sys.argv) > 1 else os.path.join(
        os.path.dirname(os.path.dirname(os.path.abspath(__file__))),
        "app", "src", "main", "jniLibs", "arm64-v8a", "libproot.so")
    if not os.path.isfile(p):
        print("BLOCKED: no libproot.so at %s" % p)
        return 2
    d = open(p, "rb").read()
    if d[:4] != b"\x7fELF":
        print("BLOCKED: not an ELF file")
        return 2

    tags = dyn_strings(d)
    runpath = next((v for k, v in tags if k == "RUNPATH"), None)
    if runpath == "$ORIGIN":
        print("already patched: RUNPATH = $ORIGIN")
        return 0
    if TERMUX_LIB not in d:
        print("BLOCKED: expected RUNPATH %r not found; refusing to guess" % TERMUX_LIB[:-1])
        return 2

    new = ORIGIN.ljust(len(TERMUX_LIB) - 1, b"\x00") + b"\x00"
    patched = d.replace(TERMUX_LIB, new)

    # Verify before writing: same size, intact header, nothing else changed.
    i = d.index(TERMUX_LIB)
    if (len(patched) != len(d)
            or patched[:4] != b"\x7fELF"
            or patched[:i] != d[:i]
            or patched[i + len(TERMUX_LIB):] != d[i + len(TERMUX_LIB):]):
        print("FAIL: patch verification failed; file left untouched")
        return 1

    with open(p, "wb") as f:
        f.write(patched)
    print("patched %s" % p)
    print("  RUNPATH %r -> %r (%d bytes rewritten, file size unchanged)"
          % (runpath, "$ORIGIN", sum(1 for a, b in zip(d, patched) if a != b)))
    for k, v in dyn_strings(patched):
        print("  %-8s %s" % (k, v))
    return 0


if __name__ == "__main__":
    sys.exit(main())
