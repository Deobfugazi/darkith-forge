#!/usr/bin/env python3
"""app_allowlist_gate.py — the installed-app table must own exactly the apps it declares.

WHY THIS EXISTS
    The shell routes a name to an asset through a lookup table:

        const APP_ASSETS = { termkit: 'darkith-omega-termkit.html', ... };

    A plain object literal inherits from Object.prototype. So APP_ASSETS["__proto__"]
    is not undefined — it is an object — and APP_ASSETS["constructor"] is a function.
    Both are truthy, so `if (APP_ASSETS[key])` passes and the shell opens
    aegis://asset/[object Object] for a key nobody declared. A user who reaches that
    path sees a blank window where an app should be, which is the same defect as an
    app that does not ship: the surface is not delivered.

    A null-prototype table owns exactly its keys. That is the cure, and this gate is
    what keeps it from being "simplified" back to a literal by the next edit.

WHAT IS CHECKED
    1. the shell declares APP_ASSETS at all
    2. it is built on Object.create(null) — it inherits nothing
    3. every declared entry names a file that ships in assets/
    4. openSuiteApp refuses non-string ids, so a hostile toString cannot smuggle a key

    Pure Python: this must run in the isolated rehearsal tree, where node and jsdom
    are absent. A check that needs a runtime CI does not copy is a check that cannot
    converge, and a repair that does not converge is a broken repair.

  python3 tools/app_allowlist_gate.py            # check
  python3 tools/app_allowlist_gate.py --selftest # prove it fires on the defect
"""
import pathlib
import re
import sys
import tempfile

ROOT = pathlib.Path(__file__).resolve().parent.parent
SHELL = ROOT / "app" / "src" / "main" / "assets" / "homekeeper.html"
ASSETS = ROOT / "app" / "src" / "main" / "assets"

DECL = re.compile(
    r"const\s+APP_ASSETS\s*=\s*"
    r"(?P<nullproto>Object\.assign\(\s*Object\.create\(\s*null\s*\)\s*,)?"
    r"\{(?P<body>[^}]*)\}"
)
ENTRY = re.compile(r"(\w+)\s*:\s*['\"]([^'\"]+)['\"]")


def audit(text: str, assets: pathlib.Path) -> list[str]:
    """Return the reasons this shell would route an undeclared key. Empty is clean."""
    problems = []
    m = DECL.search(text)
    if not m:
        return ["APP_ASSETS is not declared — the shell has no allow-list to check"]

    if not m.group("nullproto"):
        problems.append(
            "APP_ASSETS is a plain object literal: it inherits __proto__ and constructor "
            "from Object.prototype, so an undeclared key is truthy and resolves to a route"
        )

    entries = ENTRY.findall(m.group("body"))
    if not entries:
        problems.append("APP_ASSETS declares no entries")

    for key, filename in entries:
        if not (assets / filename).is_file():
            problems.append(f"APP_ASSETS['{key}'] names {filename}, which does not ship")

    # The runtime guard is the second lock: a non-string id (an object with a
    # toString, an array, a number) must not reach the lookup at all.
    guard = re.search(r"openSuiteApp\s*\([^)]*\)\s*\{(.{0,600})", text, re.S)
    if not guard:
        problems.append("openSuiteApp is not declared")
    elif not re.search(r"typeof\s+id\s*!==\s*['\"]string['\"]", guard.group(1)):
        problems.append(
            "openSuiteApp does not refuse non-string ids: an object with a hostile "
            "toString can smuggle a key into the allow-list"
        )
    return problems


def main() -> int:
    if "--selftest" in sys.argv:
        return selftest()

    if not SHELL.is_file():
        print(f"app_allowlist_gate: FAIL - shell missing at {SHELL}")
        return 1

    problems = audit(SHELL.read_text(encoding="utf-8"), ASSETS)
    if problems:
        print("app_allowlist_gate: FAIL")
        for p in problems:
            print(f"  - {p}")
        return 1
    print("app_allowlist_gate: PASS — allow-list inherits no keys; every entry ships; "
          "non-string ids refused")
    return 0


def selftest() -> int:
    """The gate must fire on the exact defect and stay silent on the cure."""
    ok = True
    good = (
        "const APP_ASSETS=Object.assign(Object.create(null),{\n"
        "  termkit:'darkith-omega-termkit.html',\n"
        "  media:'darkith-omega-omni-player.html'\n"
        "});\n"
        "  openSuiteApp(id){\n"
        "    if(typeof id!=='string'){UI.toast('no');return}\n"
        "  }\n"
    )
    with tempfile.TemporaryDirectory() as td:
        td = pathlib.Path(td)
        (td / "darkith-omega-termkit.html").write_text("x")
        (td / "darkith-omega-omni-player.html").write_text("x")

        fired = audit(good.replace("Object.assign(Object.create(null),", "").replace("});", "};", 1), td)
        print(f"  selftest plain object      -> {'FAIL as required' if fired else 'DID NOT FIRE'}")
        ok &= bool(fired)

        fired = audit(good.replace("  media:'darkith-omega-omni-player.html'\n", ""), td)
        print(f"  selftest ships check       -> {'PASS as required' if not fired else 'FALSE POSITIVE'}")
        ok &= not fired

        fired = audit(good.replace("if(typeof id!=='string'){UI.toast('no');return}", ""), td)
        print(f"  selftest non-string guard  -> {'FAIL as required' if fired else 'DID NOT FIRE'}")
        ok &= bool(fired)

        fired = audit(good.replace("darkith-omega-omni-player.html", "ghost.html"), td)
        print(f"  selftest missing asset     -> {'FAIL as required' if fired else 'DID NOT FIRE'}")
        ok &= bool(fired)

        fired = audit(good, td)
        print(f"  selftest cured shell       -> {'PASS as required' if not fired else 'FALSE POSITIVE'}")
        ok &= not fired
    print("  selftest: " + ("PASS" if ok else "FAIL"))
    return 0 if ok else 1


if __name__ == "__main__":
    sys.exit(main())
