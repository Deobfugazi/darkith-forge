#!/usr/bin/env python3
"""web_surface_gate.py - the native web-tab renderer may draw pages, and may do nothing else.

WebSurfaces.kt puts REMOTE web content in a WebView. The shell's bridge (window.darkith) can read
and write the phone's files, so the whole safety of the browser rests on a few properties that a
careless edit would break silently. This gate reads the bytes and fails closed on any of them:

  S1  no addJavascriptInterface anywhere in WebSurfaces.kt (remote content gets no bridge, ever)
  S2  file/content access off, universal file access off, mixed content NEVER_ALLOW
  S3  main-frame navigation AND every subresource request go through the private-address guard
  S4  new windows need a user gesture and are handed to the page (one tab strip), never opened natively
  S5  WebSurfaces.kt builds no address bar or toolbar (no EditText, no LinearLayout chrome)
  S6  every webSurface* bridge method validates the tab id; open/goto also validate the URL
  S7  the page, the bridge and the fake used by the tests agree on the same method names
  S8  the private-host algorithm, mirrored here, refuses what it must and allows what it must
  S9  no other file creates a WebView for remote content (only HomekeeperActivity's shell + MainActivity)

Evidence word on pass: SOURCE (the Kotlin is read, not compiled or run). S8 runs a Python MIRROR of the
Kotlin algorithm, not the Kotlin. Nothing here is DEVICE_RAN.
Usage: python3 tools/web_surface_gate.py [--selftest]
"""
import pathlib, re, sys

ROOT = pathlib.Path(__file__).resolve().parent.parent
J = ROOT / "app/src/main/java/com/darkith/transliaison"
fails = []


def check(name, ok, detail=""):
    print(("PASS  " if ok else "FAIL  ") + name + ("" if ok else "  :: " + detail))
    if not ok:
        fails.append(name)


def code_only(kt):
    kt = re.sub(r"/\*.*?\*/", "", kt, flags=re.S)
    return re.sub(r"//[^\n]*", "", kt)


# -- S8 mirror of SurfaceGuard.isPrivateHost (kept line-for-line with the Kotlin) --
def inet_aton(h):
    nums = []
    for p in h.split("."):
        try:
            n = int(p[2:], 16) if p.startswith("0x") else (int(p, 8) if len(p) > 1 and p.startswith("0") else int(p, 10))
        except ValueError:
            return None
        if n < 0:
            return None
        nums.append(n)
    k = len(nums)
    if any(n > 255 for n in nums[:-1]) or nums[-1] >= 1 << (8 * (5 - k)):
        return None
    v = 0
    for i in range(k - 1):
        v |= nums[i] << (8 * (3 - i))
    return v | nums[-1]


def private_v4(v):
    a, b, c = (v >> 24) & 255, (v >> 16) & 255, (v >> 8) & 255
    return (a in (0, 10, 127)) or (a == 100 and 64 <= b <= 127) or (a == 169 and b == 254) or \
           (a == 172 and 16 <= b <= 31) or (a == 192 and b == 0 and c == 0) or (a == 192 and b == 168) or \
           (a == 198 and b in (18, 19)) or a >= 224


SUFFIX = (".local", ".internal", ".lan", ".home.arpa", ".localdomain", ".intranet", ".corp")


def private_host(raw):
    h = raw.strip().lower()
    if h.startswith("[") and h.endswith("]"):
        h = h[1:-1]
    h = h.rstrip(".")
    if not h:
        return True
    if ":" in h:
        return True
    if h == "localhost" or h.endswith(".localhost") or any(h.endswith(s) for s in SUFFIX):
        return True
    labels = h.split(".")
    numeric = 0 < len(labels) <= 4 and all(l and (l.isdigit() or (l.startswith("0x") and len(l) > 2 and all(c in "0123456789abcdef" for c in l[2:]))) for l in labels)
    if numeric:
        v = inet_aton(h)
        return True if v is None else private_v4(v)
    return False


def main():
    ws = (J / "WebSurfaces.kt").read_text(encoding="utf-8")
    wsc = code_only(ws)
    br = code_only((J / "HomekeeperBridge.kt").read_text(encoding="utf-8"))
    act = code_only((J / "HomekeeperActivity.kt").read_text(encoding="utf-8"))
    page = (ROOT / "app/src/main/assets/homekeeper.html").read_text(encoding="utf-8", errors="replace")
    fake = (ROOT / "tools/lib/fakesurface.js").read_text(encoding="utf-8")

    check("S1 no addJavascriptInterface in WebSurfaces.kt", "addJavascriptInterface" not in wsc, "remote content would get a bridge")
    check("S2 allowFileAccess false", re.search(r"allowFileAccess\s*=\s*false", wsc) is not None and not re.search(r"allowFileAccess\s*=\s*true", wsc))
    check("S2 allowContentAccess false", re.search(r"allowContentAccess\s*=\s*false", wsc) is not None)
    check("S2 file-URL universal access off", re.search(r"allowUniversalAccessFromFileURLs\s*=\s*false", wsc) is not None and re.search(r"allowFileAccessFromFileURLs\s*=\s*false", wsc) is not None)
    check("S2 mixed content never allowed", "MIXED_CONTENT_NEVER_ALLOW" in wsc)
    check("S3 shouldOverrideUrlLoading uses SurfaceGuard.refusal", re.search(r"shouldOverrideUrlLoading[\s\S]{0,400}SurfaceGuard\.refusal", wsc) is not None)
    check("S3 shouldInterceptRequest blocks private hosts for every request", re.search(r"shouldInterceptRequest[\s\S]{0,700}SurfaceGuard\.isPrivateHost", wsc) is not None and "403" in wsc)
    check("S4 new windows need a user gesture", re.search(r"onCreateWindow[\s\S]{0,300}if\s*\(!isUserGesture\)\s*return false", wsc) is not None)
    check("S4 new windows go to the page's one tab strip", "DK.openWeb" in wsc)
    check("S5 no address bar or toolbar built natively", not re.search(r"\bEditText\b|\bLinearLayout\b|\bProgressBar\b|\bToolbar\b", wsc))
    methods = re.findall(r"fun (webSurface\w+)\(([^)]*)\)", br)
    expected_methods = sorted([
        "webSurfaceBounds", "webSurfaceClearData", "webSurfaceClose", "webSurfaceConfig",
        "webSurfaceDownload", "webSurfaceFind", "webSurfaceGoto", "webSurfaceImmersive",
        "webSurfaceNav", "webSurfaceOpen", "webSurfaceOpenData", "webSurfacePermReply",
    ])
    check("S6 the bridge exposes exactly the expected surface methods", sorted(m for m, _ in methods) == expected_methods, str([m for m, _ in methods]))
    for m, _ in methods:
        body = re.search(r"fun " + m + r"\([^)]*\)[\s\S]*?(?=@JavascriptInterface|\Z)", br).group(0)[:1200]
        if m not in ("webSurfaceConfig", "webSurfaceClearData", "webSurfacePermReply", "webSurfaceImmersive"):
            check("S6 " + m + " validates the tab id", "SurfaceGuard.validId" in body, "no id validation")
        if m in ("webSurfaceOpen", "webSurfaceGoto"):
            check("S6 " + m + " validates the URL", "SurfaceGuard.refusal" in body, "no URL validation")
        if m == "webSurfaceOpenData":
            check("S6 webSurfaceOpenData validates safe data URI", "SurfaceGuard.isSafeDataUri" in body, "no data URI validation")
        if m == "webSurfacePermReply":
            check("S6 webSurfacePermReply validates permission id", "perm_" in body, "no perm id validation")
        if m == "webSurfaceClearData":
            check("S6 webSurfaceClearData validates scope allowlist", "cache" in body and "cookies" in body and "history" in body and "all" in body, "no scope allowlist")
    check("S10 permissions default deny and prompt user (no blind auto-grant)", "pendingPerms" in wsc and "permPrompt" in wsc and "replyPermission" in wsc)
    check("S10 file chooser wired to HomekeeperActivity.launchChooser", "onShowFileChooser" in wsc and "launchChooser" in wsc)
    check("S10 downloads sanitize filenames before saving", "sanitizeFilename" in wsc and "DownloadManager" in wsc)
    names = {m for m, _ in methods}
    pg_names = set(re.findall(r"call\('(webSurface\w+)'", page))
    fk_names = set(re.findall(r"d\.(webSurface\w+)\s*=", fake))
    check("S7 every method the page calls exists in the bridge and in the test fake", pg_names <= names and pg_names <= fk_names and names <= fk_names, str((pg_names, names, fk_names)))
    check("S7 the activity cleans up and forwards lifecycle", "surfaces.closeAll()" in act and "pauseAll" in act and "resumeAll" in act)
    others = [p.name for p in J.glob("*.kt") if p.name not in ("WebSurfaces.kt", "HomekeeperActivity.kt", "MainActivity.kt", "DarkithBridge.kt") and re.search(r"\bWebView\(", code_only(p.read_text(encoding="utf-8")))]
    check("S9 no other file creates a WebView", not others, str(others))

    vec_private = ["localhost", "a.localhost", "127.0.0.1", "127.1", "0x7f.0.0.1", "2130706433", "017700000001", "10.0.0.5", "172.16.0.1", "172.31.255.255", "192.168.1.1",
                   "169.254.169.254", "100.64.0.1", "0.0.0.0", "224.0.0.1", "[::1]", "[fe80::1]", "::ffff:127.0.0.1", "printer.local", "nas.lan", "intranet.corp", "router.home.arpa", "256.1.1.1", "10.0x0.1"]
    vec_public = ["example.com", "news.ycombinator.com", "8.8.8.8", "172.32.0.1", "172.15.255.255", "192.169.0.1", "100.63.255.255", "100.128.0.1", "1.1.1.1", "198.20.0.1", "localhost.example.com", "my-local.org", "xn--e1afmkfd.xn--p1ai"]
    bad = [h for h in vec_private if not private_host(h)] + [h for h in vec_public if private_host(h)]
    check("S8 private-host mirror: %d must-refuse and %d must-allow vectors" % (len(vec_private), len(vec_public)), not bad, str(bad))
    # The mirror only proves the ALGORITHM; this proves the Kotlin still carries the same constants.
    for const in ['".local"', '".internal"', '".lan"', '".home.arpa"', '".localdomain"', '"localhost"', "a == 169L && b == 254L", "a == 192L && b == 168L", "b in 64L..127L", "b in 16L..31L", "a >= 224L"]:
        check("S8 Kotlin still carries " + const, const in ws, "constant drifted from the mirror")
    print("\nWEB SURFACE GATE: " + ("FAIL (%d)" % len(fails) if fails else "PASS") + "  [SOURCE evidence; the Kotlin is not compiled or run here; not DEVICE_RAN]")
    return 1 if fails else 0


def selftest():
    """The gate must be able to fail: feed it a bridged WebView and a missing id check."""
    global ROOT, J
    import tempfile, shutil
    tmp = pathlib.Path(tempfile.mkdtemp(prefix="wsg-"))
    try:
        for rel in ("app/src/main/java/com/darkith/transliaison", "app/src/main/assets", "tools/lib"):
            (tmp / rel).mkdir(parents=True)
        src = ROOT
        for rel in ("app/src/main/java/com/darkith/transliaison/WebSurfaces.kt", "app/src/main/java/com/darkith/transliaison/HomekeeperBridge.kt",
                    "app/src/main/java/com/darkith/transliaison/HomekeeperActivity.kt", "app/src/main/assets/homekeeper.html", "tools/lib/fakesurface.js"):
            shutil.copy(src / rel, tmp / rel)
        k = tmp / "app/src/main/java/com/darkith/transliaison/WebSurfaces.kt"
        k.write_text(k.read_text(encoding="utf-8").replace("// No addJavascriptInterface here. Ever. See the class comment.", "wv.addJavascriptInterface(Object(), \"darkith\")"), encoding="utf-8")
        ROOT, J = tmp, tmp / "app/src/main/java/com/darkith/transliaison"
        import io, contextlib
        buf = io.StringIO()
        with contextlib.redirect_stdout(buf):
            rc = main()
        ok = rc == 1 and "S1 no addJavascriptInterface" in "\n".join(l for l in buf.getvalue().splitlines() if l.startswith("FAIL"))
        print("selftest: a bridged WebView is %s" % ("REFUSED (gate can fail)" if ok else "NOT CAUGHT"))
        return 0 if ok else 1
    finally:
        shutil.rmtree(tmp, ignore_errors=True)


if __name__ == "__main__":
    sys.exit(selftest() if "--selftest" in sys.argv else main())
