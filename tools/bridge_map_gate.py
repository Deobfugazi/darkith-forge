#!/usr/bin/env python3
"""bridge_map_gate.py — source-derived Merkle circuit gate for the Unified Bridge Map (v2).

Enforces BRIDGE_MAP_BLUEPRINT_v2 invariants:
  1. BRIDGE_MAP in app/src/main/assets/homekeeper.html has exactly 111 real entries.
  2. BRIDGE_MAP names equal HomekeeperBridge.kt @JavascriptInterface names (exact set equality).
  3. Zero phantom names from the 50-item quarantine list appear in BRIDGE_MAP or bridge_tree.json.
  4. Merkle BRIDGE_ROOT computed from (name|owner|arity|returnType|cls|perm, sorted ASCII by name)
     matches the pinned BRIDGE_ROOT in bridge/bridge_tree.json and in homekeeper.html.
  5. Every leaf has either an explicit safe recipe (path A, A/C, B, or D with a named
     Kotlin dry-run adapter) or MISSING_ISOLATION(<adapter>) from the 6 named adapters.
  6. Zero literal "SKIP" (case-insensitive word boundary) anywhere in the Bridge Map CSS/HTML/JS
     or bridge/bridge_tree.json (parameter name skipUi is allowed).

Usage:
  python3 tools/bridge_map_gate.py --write     # regenerate bridge/bridge_tree.json
  python3 tools/bridge_map_gate.py             # fail-closed verification
  python3 tools/bridge_map_gate.py --selftest  # positive + negative controls
"""
from __future__ import annotations

import argparse
import hashlib
import json
import pathlib
import re
import sys

ROOT = pathlib.Path(__file__).resolve().parent.parent
HK_PATH = ROOT / "app" / "src" / "main" / "assets" / "homekeeper.html"
KT_PATH = ROOT / "app" / "src" / "main" / "java" / "com" / "darkith" / "transliaison" / "HomekeeperBridge.kt"
TREE_PATH = ROOT / "bridge" / "bridge_tree.json"

PINNED_ROOT = "440482d35dcd8569fe0406bb92d082eb9e1372ae8f332d43fcf0dce8e84b2fa5"

PHANTOM_QUARANTINE = {
    "forgeRenderAsset", "bridgeTreeVersion", "bridgeRootHash", "bridgeAuditSummary",
    "bridgeRejuvenationStatus", "pingBridge", "bridgeCapabilities", "appInfo",
    "appInstall", "appUninstall", "packagePermissions", "uriToPath", "pathToUri",
    "assetList", "assetRead", "backupExport", "backupRestore", "filePickerHook",
    "homekeeperMeta", "contactList", "batteryInfo", "notifStatus", "clipboardGet",
    "clipboardSet", "deviceOwnerStatus", "deviceAdminStatus", "sensorList",
    "sensorRead", "locationLast", "locationRequest", "telephonyCarrierInfo",
    "networkState", "hwPermStatus", "hwWifiScan", "hwNfcStatus",
    "hwSensorCapabilities", "hwLocationCapabilities", "hwGpsStatus", "hwImuRead",
    "hwCameraCapabilities", "hwCameraOpen", "hwMicCapabilities", "hwMicOpen",
    "hwPermissionMatrix", "hwPermissionUngranted", "hwPermissionProvisioningPlan",
    "browserState", "downloadList", "downloadStart", "fileChooserOpen",
}

ADAPTERS = [
    "SurfaceHarnessAdapter",
    "ShadowPackageAdapter",
    "DryRunIntentAdapter",
    "ScratchForgeAdapter",
    "ScratchAlpineAdapter",
    "DryRunPermissionAdapter",
]

# Source-derived per-method recipe classification from BRIDGE_MAP_BLUEPRINT_v2 §7.
# Counts: A=34, A/C=4, B=21, D=52 (dry-run intercepted via DryRunBridge / darkithDry; total=111).
PATH_A = {
    "apkVersion": ("read", None),
    "cameraList": ("read", None),
    "deviceResult": ("read", ["__none__"]),
    "deviceVersion": ("read", None),
    "dialTelephony": ("read", None),
    "execCaps": ("read", None),
    "execList": ("read", None),
    "fileList": ("read", ["$ROOT"]),
    "fileRoots": ("read", None),
    "fsList": ("read", [None]),
    "getAppIcon": ("read", ["com.darkith.transliaison"]),
    "getInstalledApps": ("read", None),
    "graftAlpineDiagnose": ("read", None),
    "graftAlpineStatus": ("read", None),
    "hwBtBonded": ("read", None),
    "hwCaps": ("read", None),
    "hwLanInfo": ("read", None),
    "hwNfc": ("read", None),
    "hwPermCensus": ("read", None),
    "hwSensorRead": ("read", ["accelerometer", 10]),
    "hwSensors": ("read", None),
    "hwUsb": ("read", None),
    "memInfo": ("read", None),
    "osOwnershipStatus": ("read", None),
    "pkgListDetailed": ("read", [False]),
    "shellEnv": ("read", None),
    "shellHistory": ("read", None),
    "signerSignature": ("read", None),
    "storageGranted": ("read", None),
    "sysInfo": ("read", None),
    "sysPermissions": ("read", None),
    "translateHtml": ("read", ["<p>ok</p>", "com.darkith.probe", "Probe"]),
    "verifySignerSignature": ("read", ["$SIGNER", "$NONCE", "$SIG"]),
    "version": ("read", None),
}

PATH_AC = {
    "contactsList": ("pim_count", [1]),
    "contactsSearch": ("pim_count", ["__darkith_probe__"]),
    "mediaList": ("pim_count", ["images", 1]),
    "smsInbox": ("pim_count", [1]),
}

PATH_B = {
    "execBegin": ("refusal", "ERROR: empty command"),
    "execRead": ("refusal", "ERROR: no such session"),
    "execSignal": ("refusal", "ERROR: no such session"),
    "execWrite": ("refusal", "ERROR: no such session"),
    "openFolderIn": ("refusal", "ERROR: app not installed"),
    "shareFiles": ("refusal", "ERROR: sharing needs a FileProvider"),
    "webSurfaceOpen": ("refusal", "ERROR: bad tab id"),
    "fileCopy": ("scratch", "copy inside TMPDIR/bridge-circuit-<runId>/"),
    "fileDelete": ("scratch", "delete inside TMPDIR/bridge-circuit-<runId>/"),
    "fileDirs": ("scratch", "mkdir inside TMPDIR/bridge-circuit-<runId>/"),
    "fileMove": ("scratch", "move inside TMPDIR/bridge-circuit-<runId>/"),
    "fileRead": ("scratch", "read inside TMPDIR/bridge-circuit-<runId>/"),
    "fileStat": ("scratch", "stat inside TMPDIR/bridge-circuit-<runId>/"),
    "fileWrite": ("scratch", "write inside TMPDIR/bridge-circuit-<runId>/"),
    "shell": ("scratch", "shell inside TMPDIR/bridge-circuit-<runId>/"),
    "shellExec": ("scratch", "shellExec inside TMPDIR/bridge-circuit-<runId>/"),
    "shellExecT": ("scratch", "shellExecT inside TMPDIR/bridge-circuit-<runId>/"),
    "shellSetCwd": ("scratch", "set cwd to TMPDIR/bridge-circuit-<runId>/"),
    "shellSetEnv": ("scratch", "set DK_CIRCUIT_PROBE env var"),
    "unzipTo": ("scratch", "unzip inside TMPDIR/bridge-circuit-<runId>/"),
    "zipPaths": ("scratch", "zip inside TMPDIR/bridge-circuit-<runId>/"),
}

PATH_D = {
    "browserClose": "SurfaceHarnessAdapter",
    "browserOpen": "SurfaceHarnessAdapter",
    "webSurfaceBounds": "SurfaceHarnessAdapter",
    "webSurfaceClearData": "SurfaceHarnessAdapter",
    "webSurfaceClose": "SurfaceHarnessAdapter",
    "webSurfaceConfig": "SurfaceHarnessAdapter",
    "webSurfaceDownload": "SurfaceHarnessAdapter",
    "webSurfaceFind": "SurfaceHarnessAdapter",
    "webSurfaceGoto": "SurfaceHarnessAdapter",
    "webSurfaceImmersive": "SurfaceHarnessAdapter",
    "webSurfaceNav": "SurfaceHarnessAdapter",
    "webSurfaceOpenData": "SurfaceHarnessAdapter",
    "webSurfacePermReply": "SurfaceHarnessAdapter",
    "clearDeviceOwner": "ShadowPackageAdapter",
    "installApkNative": "ShadowPackageAdapter",
    "launchApp": "ShadowPackageAdapter",
    "openAppDetails": "ShadowPackageAdapter",
    "openSystemOwnerGate": "ShadowPackageAdapter",
    "pkgKillBackground": "ShadowPackageAdapter",
    "pkgUninstall": "ShadowPackageAdapter",
    "cameraCapture": "DryRunIntentAdapter",
    "cameraPickImage": "DryRunIntentAdapter",
    "clockSetAlarm": "DryRunIntentAdapter",
    "clockShowAlarms": "DryRunIntentAdapter",
    "clockTimer": "DryRunIntentAdapter",
    "contactsAdd": "DryRunIntentAdapter",
    "copyText": "DryRunIntentAdapter",
    "dialCall": "DryRunIntentAdapter",
    "dialNumber": "DryRunIntentAdapter",
    "notifCancelAll": "DryRunIntentAdapter",
    "notifPost": "DryRunIntentAdapter",
    "openExternal": "DryRunIntentAdapter",
    "openOmegaScreen": "DryRunIntentAdapter",
    "openWith": "DryRunIntentAdapter",
    "requestStorage": "DryRunIntentAdapter",
    "smsCompose": "DryRunIntentAdapter",
    "smsSend": "DryRunIntentAdapter",
    "forgeChimera": "ScratchForgeAdapter",
    "forgeNative": "ScratchForgeAdapter",
    "forgeRenderNative": "ScratchForgeAdapter",
    "healSource": "ScratchForgeAdapter",
    "ingestSubstrate": "ScratchForgeAdapter",
    "netRun": "ScratchForgeAdapter",
    "selfRepack": "ScratchForgeAdapter",
    "selfRepackAssets": "ScratchForgeAdapter",
    "graftAlpineAdd": "ScratchAlpineAdapter",
    "graftAlpineExec": "ScratchAlpineAdapter",
    "hwBtScan": "DryRunPermissionAdapter",
    "hwLanDiscover": "DryRunPermissionAdapter",
    "hwOpen": "DryRunPermissionAdapter",
    "hwPermRequest": "DryRunPermissionAdapter",
    "sysRequest": "DryRunPermissionAdapter",
}


def parse_bridge_map(hk_src: str) -> list[dict]:
    m_block = re.search(r"BRIDGE_MAP\s*:\s*\[\s*([\s\S]*?)\n\s*\],", hk_src)
    if not m_block:
        return []
    entries = []
    for raw in re.findall(r"\{([^{}]+)\}", m_block.group(1)):
        ent = {}
        for k, v in re.findall(
            r"([a-zA-Z_][a-zA-Z0-9_]*)\s*:\s*('[^']*'|null|true|false|-?\d+|\[[^\]]*\])",
            raw,
        ):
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


def parse_kotlin_methods(kt_src: str) -> set[str]:
    return set(re.findall(r"@JavascriptInterface\s+fun\s+([A-Za-z0-9_]+)", kt_src))


def leaf_hash(ent: dict) -> tuple[str, str]:
    perm = "null" if ent.get("perm") is None else str(ent["perm"])
    leaf_str = "|".join([
        str(ent["m"]),
        str(ent["o"]),
        str(ent["arity"]),
        str(ent["t"]),
        str(ent["cls"]),
        perm,
    ])
    return leaf_str, hashlib.sha256(leaf_str.encode("utf-8")).hexdigest()


def compute_merkle(entries: list[dict]) -> tuple[str, dict[str, str]]:
    sorted_es = sorted(entries, key=lambda x: x["m"])
    leaf_hashes: dict[str, str] = {}
    level: list[str] = []
    for e in sorted_es:
        _, h = leaf_hash(e)
        leaf_hashes[e["m"]] = h
        level.append(h)
    if not level:
        return "", leaf_hashes
    while len(level) > 1:
        if len(level) % 2 == 1:
            level.append(level[-1])
        level = [
            hashlib.sha256((level[i] + level[i + 1]).encode("utf-8")).hexdigest()
            for i in range(0, len(level), 2)
        ]
    return level[0], leaf_hashes


def build_tree_doc(entries: list[dict]) -> dict:
    root, lhashes = compute_merkle(entries)
    leaves = []
    counts = {"A": 0, "A/C": 0, "B": 0, "D": 0, "MISSING_ISOLATION": 0}
    for e in sorted(entries, key=lambda x: x["m"]):
        m = e["m"]
        row = {
            "m": m,
            "o": e["o"],
            "arity": e["arity"],
            "t": e["t"],
            "cls": e["cls"],
            "perm": e["perm"],
            "hw": e.get("hw"),
            "leaf_sha256": lhashes[m],
        }
        if m in PATH_A:
            kind, args = PATH_A[m]
            row["path"] = "A"
            row["recipe_kind"] = kind
            row["args"] = args
            row["adapter"] = None
            counts["A"] += 1
        elif m in PATH_AC:
            kind, args = PATH_AC[m]
            row["path"] = "A/C"
            row["recipe_kind"] = kind
            row["args"] = args
            row["adapter"] = None
            counts["A/C"] += 1
        elif m in PATH_B:
            kind, spec = PATH_B[m]
            row["path"] = "B"
            row["recipe_kind"] = kind
            row["spec"] = spec
            row["adapter"] = None
            counts["B"] += 1
        elif m in PATH_D:
            row["path"] = "D"
            row["recipe_kind"] = "dry_run"
            row["adapter"] = PATH_D[m]
            row["state"] = "DRY_RUN(" + PATH_D[m] + ")"
            counts["D"] += 1
        else:
            row["path"] = "UNCLASSIFIED"
            row["recipe_kind"] = "unclassified"
            row["adapter"] = None
        leaves.append(row)
    return {
        "schema": "darkith-bridge-tree-v2",
        "BRIDGE_ROOT": root,
        "leaf_count": len(leaves),
        "leaf_format": "name|owner|arity|returnType|cls|perm",
        "adapters": ADAPTERS,
        "counts": counts,
        "provenance": {
            "intent_declaration": "Source-derived Unified Bridge Map v2 Merkle circuit replacing fake probe status badges.",
            "accepted_by": "PENDING_OWNER_REVIEW(P15)",
            "rights": "All rights reserved — Deobfugazi/darkith-forge",
            "deliverable_target": "bridge/bridge_tree.json + app/src/main/assets/homekeeper.html",
        },
        "leaves": leaves,
    }


def extract_bridge_map_code(hk_src: str) -> str:
    """Return the Bridge Map CSS, HTML view, and JS handler sections for zero-SKIP audit."""
    parts = []
    # CSS
    for line in hk_src.splitlines():
        if line.strip().startswith(".br-") or line.strip().startswith("#br-"):
            parts.append(line)
    # HTML section
    m_html = re.search(r'<section class="view" id="view-bridge">[\s\S]*?</section>', hk_src)
    if m_html:
        parts.append(m_html.group(0))
    # JS section
    m_js = re.search(
        r"BRIDGE_ROOT_PIN\s*:\s*'[^']+'[\s\S]*?(?=/\*\s*Page Shield)",
        hk_src,
    )
    if m_js:
        parts.append(m_js.group(0))
    else:
        m_old = re.search(r"_bridgeNodeStatus\(x\)\{[\s\S]*?(?=/\*\s*Page Shield)", hk_src)
        if m_old:
            parts.append(m_old.group(0))
    return "\n".join(parts)


def audit_all(hk_src: str, kt_src: str, tree_doc: dict | None) -> list[str]:
    errs: list[str] = []
    entries = parse_bridge_map(hk_src)
    if len(entries) != 111:
        errs.append("BRIDGE_MAP leaf count mismatch: expected 111, got %d" % len(entries))

    bm_names = {e["m"] for e in entries}
    kt_names = parse_kotlin_methods(kt_src)
    if bm_names != kt_names:
        only_bm = sorted(bm_names - kt_names)
        only_kt = sorted(kt_names - bm_names)
        if only_bm:
            errs.append("BRIDGE_MAP names missing in HomekeeperBridge.kt: %s" % only_bm[:10])
        if only_kt:
            errs.append("HomekeeperBridge.kt names missing in BRIDGE_MAP: %s" % only_kt[:10])

    phantoms = sorted(bm_names & PHANTOM_QUARANTINE)
    if phantoms:
        errs.append("PHANTOM QUARANTINE VIOLATION in BRIDGE_MAP: %s" % phantoms)

    computed_root, _ = compute_merkle(entries)
    if computed_root != PINNED_ROOT:
        errs.append("BRIDGE_ROOT drift from pinned v2 root: computed=%s pinned=%s" % (computed_root, PINNED_ROOT))

    # Check pinned root inside homekeeper.html
    m_pin = re.search(r"BRIDGE_ROOT_PIN\s*:\s*'([0-9a-f]{64})'", hk_src)
    if not m_pin:
        errs.append("homekeeper.html missing BRIDGE_ROOT_PIN constant")
    elif m_pin.group(1) != computed_root:
        errs.append("homekeeper.html BRIDGE_ROOT_PIN mismatch: %s != %s" % (m_pin.group(1), computed_root))

    # Check tree file
    if tree_doc is None:
        errs.append("bridge/bridge_tree.json missing or unreadable")
    else:
        if tree_doc.get("leaf_count") != 111 or len(tree_doc.get("leaves", [])) != 111:
            errs.append("bridge_tree.json leaf_count != 111")
        if tree_doc.get("BRIDGE_ROOT") != computed_root:
            errs.append("bridge_tree.json BRIDGE_ROOT drift: %s != %s" % (tree_doc.get("BRIDGE_ROOT"), computed_root))
        t_names = {r["m"] for r in tree_doc.get("leaves", [])}
        t_phantoms = sorted(t_names & PHANTOM_QUARANTINE)
        if t_phantoms:
            errs.append("PHANTOM QUARANTINE VIOLATION in bridge_tree.json: %s" % t_phantoms)
        for row in tree_doc.get("leaves", []):
            p = row.get("path")
            if p in ("A", "A/C", "B"):
                continue
            if p == "D" and row.get("adapter") in ADAPTERS:
                continue
            if p == "MISSING_ISOLATION" and row.get("adapter") in ADAPTERS:
                continue
            errs.append("leaf %s lacks valid recipe or MISSING_ISOLATION(<adapter>): %r" % (row.get("m"), p))
        if re.search(r"\bskip\b", json.dumps(tree_doc), re.IGNORECASE):
            errs.append("forbidden SKIP token found in bridge/bridge_tree.json")

    # Zero-SKIP law in Bridge Map code
    bm_code = extract_bridge_map_code(hk_src)
    skip_hits = re.findall(r"\bskip\b", bm_code, re.IGNORECASE)
    if skip_hits:
        errs.append("forbidden SKIP token found %d time(s) in Bridge Map CSS/HTML/JS" % len(skip_hits))

    return errs


def selftest() -> int:
    hk_src = HK_PATH.read_text(encoding="utf-8")
    kt_src = KT_PATH.read_text(encoding="utf-8")
    tree_doc = json.loads(TREE_PATH.read_text(encoding="utf-8")) if TREE_PATH.is_file() else None

    failures = []
    # Positive control on real repo
    pos_errs = audit_all(hk_src, kt_src, tree_doc)
    if pos_errs:
        failures.append("positive control failed: %s" % pos_errs)

    # Negative controls
    neg_cases = [
        ("BRIDGE_ROOT drift", hk_src, kt_src, dict(tree_doc or {}, BRIDGE_ROOT="0" * 64), "BRIDGE_ROOT drift"),
        ("dropped leaf", hk_src, kt_src, dict(tree_doc or {}, leaf_count=110, leaves=(tree_doc or {}).get("leaves", [])[:-1]), "leaf_count != 111"),
        ("Kotlin mismatch", hk_src, kt_src + "\n@JavascriptInterface fun phantomNew()\n", tree_doc, "HomekeeperBridge.kt names missing"),
        ("phantom leaf injected", hk_src.replace("m:'version'", "m:'pingBridge'"), kt_src, tree_doc, "PHANTOM QUARANTINE VIOLATION"),
        ("SKIP injected in Bridge Map JS", hk_src.replace("_brHomeo:'", "/* SKIP */ _brHomeo:'", 1), kt_src, tree_doc, "forbidden SKIP token"),
        (
            "leaf missing recipe & adapter",
            hk_src,
            kt_src,
            dict(
                tree_doc or {},
                leaves=[dict(r, path="UNCLASSIFIED", adapter=None) if r["m"] == "version" else r for r in (tree_doc or {}).get("leaves", [])],
            ),
            "lacks valid recipe or MISSING_ISOLATION",
        ),
        (
            "Path D missing adapter",
            hk_src,
            kt_src,
            dict(
                tree_doc or {},
                leaves=[dict(r, path="D", adapter=None) if r["m"] == "dialNumber" else r for r in (tree_doc or {}).get("leaves", [])],
            ),
            "lacks valid recipe or MISSING_ISOLATION",
        ),
    ]
    for label, h, k, t, needle in neg_cases:
        errs = audit_all(h, k, t)
        if not any(needle in e for e in errs):
            failures.append("negative control [%s] NOT caught (got: %s)" % (label, errs))

    # skipUi parameter must NOT trigger false positive
    if re.search(r"\bskip\b", "(h, m, label, skipUi)", re.IGNORECASE):
        failures.append("false positive: skipUi matched \\bskip\\b")

    if failures:
        print("bridge_map_gate selftest: FAIL")
        for f in failures:
            print("  - " + f)
        return 1
    print("bridge_map_gate selftest: PASS (1 positive + %d negative controls refused, skipUi allowed)" % len(neg_cases))
    return 0


def main(argv: list[str]) -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("--write", action="store_true")
    ap.add_argument("--selftest", action="store_true")
    args = ap.parse_args(argv[1:])

    if args.selftest:
        return selftest()

    if not HK_PATH.is_file() or not KT_PATH.is_file():
        print("bridge_map_gate: SKIP — required source file missing (SPI-31)")
        return 3

    hk_src = HK_PATH.read_text(encoding="utf-8")
    kt_src = KT_PATH.read_text(encoding="utf-8")

    if args.write:
        entries = parse_bridge_map(hk_src)
        doc = build_tree_doc(entries)
        TREE_PATH.parent.mkdir(parents=True, exist_ok=True)
        TREE_PATH.write_text(json.dumps(doc, indent=2) + "\n", encoding="utf-8")
        print("bridge_map_gate: wrote %s (%d leaves, BRIDGE_ROOT=%s, counts=%s)" % (
            TREE_PATH.relative_to(ROOT), doc["leaf_count"], doc["BRIDGE_ROOT"], doc["counts"]))
        return 0

    tree_doc = json.loads(TREE_PATH.read_text(encoding="utf-8")) if TREE_PATH.is_file() else None
    errs = audit_all(hk_src, kt_src, tree_doc)
    if errs:
        print("bridge_map_gate: FAIL — %d violation(s):" % len(errs))
        for e in errs:
            print("  - " + e)
        return 1
    print("bridge_map_gate: PASS — 111 leaves, BRIDGE_ROOT=%s, zero phantoms, zero skip-literals, all recipes/adapters bound" % PINNED_ROOT)
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv))
