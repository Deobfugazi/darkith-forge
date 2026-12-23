#!/usr/bin/env python3
"""alpine_loader_gate: the proot loader must exist, be what it claims, and be what the guest points at.

Why this exists. libproot.so is Termux proot 5.1.107.105. It does NOT embed its loader: the
loader is a separate file at a hardcoded /data/data/com.termux/... path (a string in the
binary). The guest set PROOT_LOADER to libproot.so itself, so the guest's first instruction
ran inside proot's own image: "vpid 1: terminated with signal 11". This gate fails on that.

Evidence word on pass: SOURCE (static structure of the files). It proves nothing about
execution; only a device run can. Exit 0 = pass, 1 = fail, 2 = BLOCKED (a precondition missing).
"""
import os, re, struct, sys

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), ".."))
JNI = os.path.join(ROOT, "app", "src", "main", "jniLibs", "arm64-v8a")
KT = os.path.join(ROOT, "app", "src", "main", "java", "com", "darkith", "transliaison", "DarkithAlpineGuest.kt")

fails = []
def check(name, ok, detail=""):
    print(("PASS  " if ok else "FAIL  ") + name + ("" if ok else "  <- " + detail))
    if not ok:
        fails.append(name)

def blocked(msg):
    print("BLOCKED: " + msg)
    sys.exit(2)

proot = os.path.join(JNI, "libproot.so")
loader = os.path.join(JNI, "libproot-loader.so")
if not os.path.isfile(proot):
    blocked("no libproot.so in jniLibs; there is no guest to gate")
try:
    kt = open(KT, encoding="utf-8").read()
except OSError as e:
    blocked("cannot read DarkithAlpineGuest.kt: %s" % e)

pbytes = open(proot, "rb").read()
embeds_loader = b"PROOT_UNBUNDLE_LOADER" in pbytes  # never present; documents the assumption
hard_path = re.search(rb"/[\w./-]*libexec/proot/loader\b", pbytes)
check("libproot.so names a SEPARATE loader file (it does not embed one)", hard_path is not None,
      "no libexec/proot/loader string: this build may embed its loader after all; re-derive the fix")

check("jniLibs ships libproot-loader.so", os.path.isfile(loader), loader)
if os.path.isfile(loader):
    d = open(loader, "rb").read()
    ok_magic = d[:4] == b"\x7fELF" and d[4] == 2 and d[5] == 1           # ELF64 little endian
    etype, machine = struct.unpack_from("<HH", d, 16)
    check("loader is ELF64 AArch64 ET_EXEC (not a shared object, not another arch)",
          ok_magic and etype == 2 and machine == 183, "type=%s machine=%s" % (etype, machine))
    phoff = struct.unpack_from("<Q", d, 32)[0]
    phentsize, phnum = struct.unpack_from("<HH", d, 54)
    loads, interp, dyn = [], False, False
    for i in range(phnum):
        p_type, p_flags, p_off, p_vaddr, p_paddr, p_filesz, p_memsz, p_align = struct.unpack_from("<IIQQQQQQ", d, phoff + i * phentsize)
        if p_type == 1: loads.append((p_vaddr, p_filesz, p_memsz))
        if p_type == 3: interp = True
        if p_type == 2: dyn = True
    check("loader is static: no PT_INTERP, no PT_DYNAMIC", not interp and not dyn, "interp=%s dynamic=%s" % (interp, dyn))
    check("loader file is small (tens of KB at most, not a stretched segment)", len(d) < 65536, "%d bytes" % len(d))
    # GNU ld emits a header segment plus the code segment at proot's LOADER_ADDRESS; both are normal.
    check("loader has its code segment at proot's LOADER_ADDRESS (0x5400000000+) and no stretched file",
          any(v >= 0x5400000000 for v, fs, ms in loads) and all(fs <= len(d) for v, fs, ms in loads), repr(loads))
    check("loader is not libproot.so", d != pbytes)

m = re.search(r'environment\(\)\["PROOT_LOADER"\]\s*=\s*([^\n]+)', kt)
check("guest sets PROOT_LOADER", m is not None, "no PROOT_LOADER assignment")
if m:
    rhs = m.group(1)
    check("PROOT_LOADER points at the shipped loader, never at libproot.so",
          "loader" in rhs and "libproot.so" not in rhs, rhs.strip())
check("the shipped loader name is the one the guest uses", "libproot-loader.so" in kt)
# "alpine ready" must be PROVEN by running something in the guest, never inferred from file existence.
st = re.search(r"fun status\(\)[\s\S]{0,1800}", kt)
body = st.group(0) if st else ""
check("status() runs a probe in the guest before it says ready", "ALPINE_PROBE_OK" in body and '"alpine ready"' in body, "no probe in status()")
check("status() reports a missing loader by name", re.search(r"loader missing", body) is not None, "no 'loader missing' state")
check("the loader is looked up in nativeLibraryDir, the only app dir SELinux lets us execve from",
      re.search(r"loaderFile[^\n]*File\(nativeDir", kt) is not None, "loaderFile is not under nativeDir")
check("no stale claim that libproot.so embeds its own loader", "uses\n           its own embedded loader" not in kt and "embedded loader" not in kt.replace("does NOT embed", ""), "stale comment")

print("\nALPINE LOADER GATE: %s  [SOURCE evidence only; not DEVICE_RAN]" % ("FAIL (%d)" % len(fails) if fails else "PASS"))
sys.exit(1 if fails else 0)
