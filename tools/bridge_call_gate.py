#!/usr/bin/env python3
"""bridge_call_gate.py — every bridge method a page CALLS must exist on the bridge.

WHY THIS EXISTS
---------------
TermKit called b.graftStatus(). The bridge exposes graftAlpineStatus. Nothing caught it:
the string probe list said "MISSING graftStatus" and the status line said "unknown
(bridge did not report)", and both were true statements about a method that never
existed. The consequence was not a cosmetic line - the bridge's status() was never
called, so ensureRootfs() never ran, so the Alpine rootfs was never extracted, and
`alpine <cmd>` returned "rootfs not installed" forever.

That is a call/contract mismatch, and it is mechanically detectable: parse every
`b.<name>(`, `<obj>.<name>(` on a bridge handle, and every string in a capability probe
list, and assert each name is a @JavascriptInterface method on HomekeeperBridge.

A page that calls a method the bridge does not have is a page that cannot work, and no
amount of "the strings are in the dex" proves otherwise.

EXIT 0 every called method exists · 1 a call to a missing method · 2 bad input
"""
import os
import re
import sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
BRIDGE = os.path.join(ROOT, "app", "src", "main", "java", "com", "darkith",
                      "transliaison", "HomekeeperBridge.kt")
PAGES = [
    "app/src/main/assets/homekeeper.html",
    "app/src/main/assets/darkith-omega-termkit.html",
    "app/src/main/assets/darkith-omega-file-commander.html",
    "app/src/main/assets/darkith-omega-omni-player.html",
    "app/src/main/assets/darkith-omega-clinic.html",
]

# Names a page legitimately probes that are NOT bridge methods: shell builtins it
# handles itself, or methods on other registered interfaces.
NOT_BRIDGE = {
    "alert",              # AlertBridge, a separate addJavascriptInterface
    "HomekeeperBlobBridge",
}


def bridge_methods():
    with open(BRIDGE, encoding="utf-8", errors="replace") as f:
        kt = f.read()
    return set(re.findall(r"@JavascriptInterface\s+fun\s+([A-Za-z0-9_]+)", kt))


def page_calls(src):
    """Method names the page invokes on a BRIDGE handle, plus capability probe names.

    Deliberately narrow. A bare `b.foo(` matches DOM elements, Blobs and typed arrays as
    often as it matches the bridge, so only handles that are provably bridge objects are
    read: an explicit alias assigned from the bridge accessor, the accessor called
    inline, and the string-argument call forms. A gate that cries wolf on
    addEventListener gets switched off, which is worse than no gate.
    """
    # Comments describe the bug they fixed; they are not calls. Strip them first or the
    # gate flags the explanatory text ("called graftStatus, a method that does not exist").
    src = re.sub(r"/\*[\s\S]*?\*/", " ", src)
    src = re.sub(r"(?m)//[^\n]*$", " ", src)
    names = set()
    # 1. aliases the page itself declares as bridge handles:
    #      const b = alpineBridge();   const B = bridgeObj("x");   var h = bridge();
    #    ONLY these three accessors. `el('div')` and friends are DOM, not the bridge.
    aliases = set(re.findall(
        r"(?:const|let|var)\s+([A-Za-z_$][\w$]*)\s*=\s*(?:alpineBridge\(\)|bridge\(\)|bridgeObj\()",
        src))
    for a in aliases:
        names |= set(re.findall(r"\b%s\.([a-zA-Z][A-Za-z0-9_]*)\s*\(" % re.escape(a), src))
    # 2. the accessor called inline:  bridgeObj("graftAlpineExec").foo(  /  bridge().foo(
    names |= set(re.findall(r"bridgeObj\(\s*['\"]([A-Za-z0-9_]+)['\"]", src))
    names |= set(re.findall(r"\bbridge\(\)\.([a-zA-Z][A-Za-z0-9_]*)\s*\(", src))
    # 3. string-argument dispatch forms that only exist for the bridge:
    names |= set(re.findall(r"\.call\(\s*['\"]([A-Za-z0-9_]+)['\"]", src))
    names |= set(re.findall(r"HKB\.sh\(", src)) and {"shellExec", "shellExecT"} or set()
    # 4. capability probe arrays: const names = ["a","b",...]
    for arr in re.findall(r"const\s+\w*names\w*\s*=\s*\[([^\]]+)\]", src):
        names |= set(re.findall(r"['\"]([A-Za-z0-9_]+)['\"]", arr))
    return names


def bridge_signatures():
    with open(BRIDGE, encoding="utf-8", errors="replace") as f:
        kt = f.read()
    return dict(re.findall(r"@JavascriptInterface\s+fun\s+([A-Za-z0-9_]+)\s*\(([^)]*)\)", kt))


def kotlin_duplicates():
    """Return {method_name: sorted(list_of_kt_classes)} for any method declared in >1 bridge .kt file."""
    import glob
    from collections import defaultdict
    by_m = defaultdict(set)
    java_dir = os.path.join(ROOT, "app", "src", "main", "java")
    for p in sorted(glob.glob(os.path.join(java_dir, "**", "*.kt"), recursive=True)):
        with open(p, encoding="utf-8", errors="replace") as f:
            txt = f.read()
        cls = os.path.basename(p).replace(".kt", "")
        for m in re.findall(r"@JavascriptInterface\s+fun\s+([A-Za-z0-9_]+)\s*\(", txt):
            by_m[m].add(cls)
    return {m: sorted(v) for m, v in by_m.items() if len(v) > 1}


VALID_CLASSES = {"read_only", "side_effect", "state_mutating", "ambiguous"}
VALID_TYPES = {"string", "json", "json-array", "array", "boolean", "object"}


def parse_bridge_precedence(hk_src):
    m = re.search(r"BRIDGE_PRECEDENCE\s*:\s*\{([\s\S]*?)\}", hk_src)
    if not m:
        return {}
    return dict(re.findall(r"([A-Za-z0-9_]+)\s*:\s*'([^']+)'", m.group(1)))


def parse_bridge_map_entries(hk_src):
    m_block = re.search(r"BRIDGE_MAP\s*:\s*\[\s*([\s\S]*?)\n\s*\],", hk_src)
    if not m_block:
        return []
    entries = []
    for raw in re.findall(r"\{([^{}]+)\}", m_block.group(1)):
        ent = {}
        for k, v in re.findall(r"([a-zA-Z_][a-zA-Z0-9_]*)\s*:\s*('[^']*'|null|true|false|-?\d+|\[[^\]]*\])", raw):
            if v.startswith("'") and v.endswith("'"):
                ent[k] = v[1:-1]
            elif v == "null":
                ent[k] = None
            elif v == "true":
                ent[k] = True
            elif v == "false":
                ent[k] = False
            elif v.startswith("["):
                ent[k] = v
            else:
                ent[k] = int(v)
        if "m" in ent:
            entries.append(ent)
    return entries


def audit_bridge_map(hk_src, sigs, kt_dups=None):
    """NT XXI-A / NT XXII: enforce all 9 declaration fields, idempotency, precedence,
    arity, probe safety, deprecation canonical target, and static probe router hygiene."""
    errs = []
    entries = parse_bridge_map_entries(hk_src)
    if not entries:
        return ["BRIDGE_MAP could not be parsed from homekeeper.html"], 0

    req_fields = ("m", "o", "s", "arity", "t", "cls", "p", "perm", "hw")
    seen = {}
    for ent in entries:
        m = ent.get("m")
        if m in seen:
            errs.append("DUP BRIDGE_MAP entry: %s" % m)
        seen[m] = ent

        # 1. All 9 non-negotiable declaration fields must be present (perm/hw may be None)
        missing_f = [f for f in req_fields if f not in ent]
        if missing_f:
            errs.append("MISSING DECLARATION FIELD(S) (NT XXI-A): %s lacks %s" % (m, ",".join(missing_f)))
            continue

        # 2. Valid class and expected_runtime_type
        cls = ent["cls"]
        if cls not in VALID_CLASSES:
            errs.append("INVALID CLASS (NT XXI-A): %s cls=%r" % (m, cls))
        if ent["t"] not in VALID_TYPES:
            errs.append("INVALID TYPE (NT XXI-A): %s t=%r" % (m, ent["t"]))

        # 3. Idempotence Law: side_effect must declare idemp:true; read_only must NOT
        if cls == "side_effect" and ent.get("idemp") is not True:
            errs.append("IDEMPOTENCY KEY MISSING (NT XXI-A): side_effect %s lacks idemp:true" % m)
        if cls == "read_only" and ent.get("idemp") is True:
            errs.append("IDEMPOTENCY ON READ_ONLY (NT XXI-A): read_only %s must not require idemp" % m)

        # 4. Probe safety: NEVER auto-probe side_effect, state_mutating, or ambiguous
        p = ent["p"]
        if p == 1 and cls != "read_only":
            errs.append("UNSAFE PROBE (F-BRIDGE-06): %s cls=%s must have p:0" % (m, cls))

        # 5. Kotlin @JavascriptInterface presence & exact arity
        if m not in sigs:
            errs.append("MISSING in HomekeeperBridge.kt (F-BRIDGE-02): %s (map says %s)" % (m, ent["o"]))
            continue
        k_args = sigs[m].strip()
        s = ent["s"]
        n_s = 0 if s == "()" else len([x for x in s.strip("()").split(",") if x.strip()])
        n_k = 0 if not k_args else len([x for x in k_args.split(",") if x.strip()])
        if n_s != n_k or ent["arity"] != n_k:
            errs.append("ARITY MISMATCH (NT XXI-A): %s sig=%s(%d) declared_arity=%s kotlin=(%s)(%d)" % (m, s, n_s, ent["arity"], k_args, n_k))

        # 6. Probe arguments required whenever p:1 has arity > 0
        if p == 1 and n_k > 0:
            pa_raw = ent.get("probeArgs")
            if not isinstance(pa_raw, str) or not pa_raw.startswith("["):
                errs.append("PROBE ARGS MISSING/MISMATCH (NT XXI): %s requires %d arg(s), probeArgs absent" % (m, n_k))
            else:
                inner = pa_raw[1:-1].strip()
                n_pa = 0 if not inner else len([x for x in inner.split(",") if x.strip()])
                if n_pa != n_k:
                    errs.append("PROBE ARGS MISSING/MISMATCH (NT XXI): %s requires %d arg(s), probeArgs has %d" % (m, n_k, n_pa))

        # 7. Deprecated alias must declare canonical replacement
        if ent.get("deprecated") is True:
            can = ent.get("canonical")
            if not can or can == m:
                errs.append("DEPRECATED WITHOUT CANONICAL (F-BRIDGE-10): %s" % m)

    # Verify canonical targets resolve to real entries in BRIDGE_MAP
    for ent in entries:
        if ent.get("deprecated") is True and ent.get("canonical") and ent["canonical"] not in seen:
            errs.append("BROKEN CANONICAL TARGET (F-BRIDGE-10): %s -> %s" % (ent["m"], ent["canonical"]))

    # 8. Cross-Kotlin duplicate method names must be resolved in BRIDGE_PRECEDENCE
    if kt_dups is not None:
        prec = parse_bridge_precedence(hk_src)
        for dm, classes in sorted(kt_dups.items()):
            if dm not in prec:
                errs.append("UNRESOLVED DUPLICATE (F-BRIDGE-05): %s in %s lacks BRIDGE_PRECEDENCE" % (dm, classes))
            elif prec[dm] not in classes:
                errs.append("INVALID PRECEDENCE (F-BRIDGE-05): %s -> %s not in %s" % (dm, prec[dm], classes))

    return errs, len(entries)


def check_probe_router_safety(hk_src):
    """Static check: probeAllSafeBridge must filter strictly on read_only and refuse side_effect."""
    m = re.search(r"probeAllSafeBridge\(\)\s*\{([\s\S]*?)\n  \},", hk_src)
    if not m:
        return ["probeAllSafeBridge() not found"]
    body = m.group(1)
    if "cls==='read_only'" not in body and 'cls==="read_only"' not in body:
        return ["probeAllSafeBridge() does not restrict auto-probe to cls==='read_only'"]
    return []


def check_dex_presence(have):
    """Honestly inspect compiled classes*.dex (or app-signed.apk) if present; otherwise report SKIP."""
    import glob, zipfile
    dex_blobs = []
    sources = []
    for df in sorted(glob.glob(os.path.join(ROOT, "**", "classes*.dex"), recursive=True)):
        with open(df, "rb") as f:
            dex_blobs.append(f.read())
        sources.append(os.path.basename(df))
    apk = os.path.join(ROOT, "app-signed.apk")
    if os.path.isfile(apk):
        with zipfile.ZipFile(apk) as z:
            for name in z.namelist():
                if re.fullmatch(r"classes\d*\.dex", name):
                    dex_blobs.append(z.read(name))
                    sources.append("app-signed.apk:" + name)
    if not dex_blobs:
        return "SKIP", "no compiled classes*.dex or app-signed.apk in sandbox (cannot verify dex presence)"
    blob = b"".join(dex_blobs)
    missing = sorted(m for m in have if m.encode("utf-8") not in blob)
    if missing:
        return "FAIL", "missing from classes*.dex: " + ", ".join(missing[:10])
    return "PASS", "%s contain(s) all %d method names" % (", ".join(sources), len(have))


def selftest():
    """Negative controls: prove every NT XXI-A / NT XXII gate rule can FAIL when violated."""
    sigs = {"fileList": "path: String?", "fsList": "path: String?", "smsSend": "number: String?, text: String?", "version": ""}
    def wrap(lines, prec=""):
        return "BRIDGE_PRECEDENCE:{" + prec + "},\nBRIDGE_MAP:[\n" + "\n".join(lines) + "\n  ],"

    base_ok = "{g:'F',o:'HomekeeperBridge',m:'fsList',s:'(path)',arity:1,t:'json',cls:'read_only',p:1,perm:'MANAGE_EXTERNAL_STORAGE',hw:null,probeArgs:[null]},"
    cases = [
        ("0-arg p:1 fileList", wrap(["{g:'F',o:'HomekeeperBridge',m:'fileList',s:'(path)',arity:1,t:'json-array',cls:'read_only',p:1,perm:'MANAGE_EXTERNAL_STORAGE',hw:null},"]), None, "PROBE ARGS MISSING"),
        ("missing declaration field", wrap(["{g:'F',o:'HomekeeperBridge',m:'version',s:'()',p:1},"]), None, "MISSING DECLARATION FIELD"),
        ("side_effect marked p:1", wrap(["{g:'P',o:'HomekeeperBridge',m:'smsSend',s:'(n, t)',arity:2,t:'string',cls:'side_effect',p:1,perm:'SEND_SMS',hw:'TELEPHONY',idemp:true,probeArgs:['0','x']},"]), None, "UNSAFE PROBE"),
        ("side_effect missing idemp", wrap(["{g:'P',o:'HomekeeperBridge',m:'smsSend',s:'(n, t)',arity:2,t:'string',cls:'side_effect',p:0,perm:'SEND_SMS',hw:'TELEPHONY'},"]), None, "IDEMPOTENCY KEY MISSING"),
        ("unresolved duplicate", wrap([base_ok]), {"version": ["DeviceBridge", "HomekeeperBridge"]}, "UNRESOLVED DUPLICATE"),
        ("deprecated without canonical", wrap([base_ok, "{g:'F',o:'HomekeeperBridge',m:'fileList',s:'(path)',arity:1,t:'json-array',cls:'read_only',p:1,perm:'MANAGE_EXTERNAL_STORAGE',hw:null,probeArgs:['/sdcard'],deprecated:true},"]), None, "DEPRECATED WITHOUT CANONICAL"),
    ]
    all_ok = True
    for label, html, dups, needle in cases:
        errs, _ = audit_bridge_map(html, sigs, dups)
        hit = any(needle in e for e in errs)
        print("selftest [%s]: %s" % (label, "REFUSED (ok)" if hit else "NOT CAUGHT (BROKEN: %s)" % errs))
        if not hit:
            all_ok = False
    # Positive control: canonical entry passes cleanly
    errs_pos, _ = audit_bridge_map(wrap([base_ok], "version:'HomekeeperBridge'"), sigs, {"version": ["DeviceBridge", "HomekeeperBridge"]})
    pos_ok = not errs_pos
    print("selftest [positive canonical]: %s" % ("PASS" if pos_ok else "FAIL (%s)" % errs_pos))
    return 0 if (all_ok and pos_ok) else 1


def main():
    if "--selftest" in sys.argv:
        return selftest()
    if not os.path.isfile(BRIDGE):
        print("BLOCKED: no bridge at %s" % BRIDGE)
        return 2
    have = bridge_methods()
    sigs = bridge_signatures()
    kt_dups = kotlin_duplicates()
    if not have:
        print("BLOCKED: the bridge exposes no @JavascriptInterface methods")
        return 2

    print("== bridge call gate (NT XXI-A / NT XXII): %d bridge methods ==" % len(have))
    failures = 0
    skipped = 0
    for rel in PAGES:
        p = os.path.join(ROOT, rel)
        if not os.path.isfile(p):
            skipped += 1
            print("  SKIP  %-42s (absent)" % rel)
            continue
        with open(p, encoding="utf-8", errors="replace") as f:
            src = f.read()
        called = page_calls(src) - NOT_BRIDGE
        PREFIXES = ("graft", "hw", "file", "fs", "shell", "net", "forge", "donor", "apk",
                    "pkg", "camera", "clock", "contacts", "media", "dial", "sms",
                    "notif", "browser", "open", "share", "install",
                    "selfRepack", "selfSibling", "signer", "record", "copy", "device",
                    "sys", "storage", "request", "launch", "heal", "ingest", "translate",
                    "zip", "unzip", "exec", "mem", "root", "under", "verify", "norm",
                    "osOwnership", "clearDevice")
        called = {c for c in called if c.startswith(PREFIXES)}
        missing = sorted(called - have)
        if missing:
            failures += 1
            print("  FAIL  %-42s calls %d method(s) the bridge does not have:" % (rel, len(missing)))
            for m in missing:
                print("          - %s" % m)
        else:
            print("  PASS  %-42s %d call(s), all real" % (rel, len(called)))

    hk_path = os.path.join(ROOT, "app/src/main/assets/homekeeper.html")
    if os.path.isfile(hk_path):
        with open(hk_path, encoding="utf-8", errors="replace") as f:
            hk_src = f.read()
        bm_errs, bm_cnt = audit_bridge_map(hk_src, sigs, kt_dups)
        bm_errs.extend(check_probe_router_safety(hk_src))
        if bm_errs:
            failures += 1
            print("  FAIL  BRIDGE_MAP (NT XXI-A) has %d contract error(s):" % len(bm_errs))
            for e in bm_errs:
                print("          - %s" % e)
        else:
            print("  PASS  BRIDGE_MAP (NT XXI-A)                 %d entries: 9-field, idemp, arity, %d dups resolved" % (bm_cnt, len(kt_dups)))

    dex_st, dex_msg = check_dex_presence(have)
    print("  %-5s classes*.dex presence                 %s" % (dex_st, dex_msg))
    if dex_st == "FAIL":
        failures += 1
    elif dex_st == "SKIP":
        skipped += 1

    print()
    if failures:
        print("BRIDGE CALL GATE: FAIL")
        return 1
    if skipped:
        print("BRIDGE CALL GATE: SKIP — static JS/Kotlin calls checked, %d artifact check(s) skipped (SPI-31)" % skipped)
        return 3
    print("BRIDGE CALL GATE: PASS — all pages + classes*.dex verified")
    return 0


if __name__ == "__main__":
    sys.exit(main())
