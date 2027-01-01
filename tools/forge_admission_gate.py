#!/usr/bin/env python3
"""forge_admission_gate.py — Least-privilege Forge admission, lineage, and version parity gate.

Enforces the 2027-01-01 Darkith Forge Competitive Parity & Forge-Admission Directive:
  1. PermKit defaults to scanned least-privilege permissions (never maxNow(), never
     "Absolute Sovereignty Permissions" / "Forge with ALL Permissions").
  2. cbApk() never falls back to PermKit.maxNow() on cancel and presents explicit
     CAN FORGE / BLOCKED: missing prerequisite / INSTALL PROMPT REQUESTED states
     with SHA-256 lineage metadata.
  3. AndroidManifest.tpl.xml has zero unconditionally hardcoded INTERNET / storage
     permissions (all permissions must flow through ChimeraBuilder's allowlist).
  4. ChimeraBuilder.kt enforces a populated allowedPermissions allowlist, never falls
     back to hardcoded "1.0.0", computes SHA-256, and writes assets/LINEAGE_RECEIPT.json
     plus the .lineage.json sidecar.
  5. BuildEngine.kt injects canonical versionName/versionCode and assets/LINEAGE_RECEIPT.json.
  6. homekeeper.html __dkUpdate.version and suite HTML VERSION constants match VERSION.json
     (no stale "1.0.0" drift) and #cb-actions wraps instead of left-clipping.
  7. proof/forge_admission_registry.json is valid, marks all 7 deferred apps DEFERRED,
     defines the 9 P2 core apps with all 10 benchmark categories, and never promotes
     an app to DEVICE_RAN without a 64-hex device_receipt_sha256.

Exit codes (SPI-31):
  0 = PASS
  1 = FAIL
  3 = SKIP (required input missing)
"""
from __future__ import annotations

import json
import pathlib
import re
import sys

ROOT = pathlib.Path(__file__).resolve().parent.parent
HK = ROOT / "app/src/main/assets/homekeeper.html"
TPL = ROOT / "app/src/main/assets/engine/AndroidManifest.tpl.xml"
CHIMERA = ROOT / "app/src/main/java/com/darkith/transliaison/ChimeraBuilder.kt"
BUILDENGINE = ROOT / "app/src/main/java/com/darkith/transliaison/BuildEngine.kt"
VERSION_JSON = ROOT / "VERSION.json"
REGISTRY = ROOT / "proof/forge_admission_registry.json"
SUITE_VERSION_FILES = [
    ROOT / "app/src/main/assets/darkith-omega-camera.html",
    ROOT / "app/src/main/assets/darkith-omega-clock.html",
    ROOT / "app/src/main/assets/darkith-omega-contacts.html",
    ROOT / "app/src/main/assets/darkith-omega-messages.html",
    ROOT / "app/src/main/assets/darkith-omega-phone.html",
]

REQUIRED_DEFERRED = {
    "clock", "contacts", "messages", "phone",
    "diamondkeep_ledger", "clearvest", "spinner",
}
REQUIRED_BENCHMARKS = {
    "input", "time", "ergonomics", "features", "privacy",
    "offline", "recovery", "accessibility", "persistence", "evidence",
}
REQUIRED_FAULT_BADGES = {
    "RESTRICTED", "NO-PTY", "LIED", "DRIFT", "SKIP", "NOT_RUN", "INDETERMINATE",
}


def check_all(
    hk: str,
    tpl: str,
    chimera: str,
    buildengine: str,
    version_data: dict,
    registry: dict,
    suite_texts: dict[str, str],
) -> list[str]:
    errs: list[str] = []
    canon_vn = str(version_data.get("versionName", "")).strip()
    canon_vc = version_data.get("versionCode")

    # 1. PermKit & cbApk least-privilege + admission states
    if re.search(r"PermKit\.sheet\([^)]*\)\s*\|\|\s*PermKit\.maxNow\(", hk):
        errs.append("permkit_maxnow_fallback: cbApk falls back to PermKit.maxNow() on cancel")
    if "new Set(maxNow())" in hk:
        errs.append("permkit_defaults_to_all: PermKit.sheet defaults selection to maxNow()")
    if "Absolute Sovereignty Permissions" in hk or "Forge with ALL Permissions" in hk:
        errs.append("permkit_all_perms_copy: legacy all-permissions UI copy still present")
    if "const perms=await PermKit.sheet(scan,name);" not in hk:
        errs.append("cbapk_sheet_missing: cbApk does not assign PermKit.sheet cleanly")
    for token in ("CAN FORGE", "BLOCKED: missing prerequisite", "INSTALL PROMPT REQUESTED", "forgeHtmlSha256", "evaluateForgeAdmission", "full-homekeeper", "Full Homekeeper (", "id=\"pk-full\""):
        if token not in hk:
            errs.append(f"admission_ui_missing: homekeeper.html lacks '{token}'")

    # 2. #cb-actions left-clipping guard
    ergo_m = re.search(r'<style id="omega-ergo">.*?</style>', hk, re.S)
    if not ergo_m or "#cb-actions{display:flex!important;flex-wrap:wrap!important;" not in ergo_m.group(0):
        errs.append("cb_actions_clipped: #omega-ergo #cb-actions does not use flex-wrap:wrap!important")

    # 3. AndroidManifest.tpl.xml least-privilege & API 30+ <queries> visibility guard (ignore XML comments)
    tpl_nocomment = re.sub(r"<!--.*?-->", "", tpl, flags=re.S)
    for perm in (
        "android.permission.INTERNET",
        "android.permission.READ_EXTERNAL_STORAGE",
        "android.permission.WRITE_EXTERNAL_STORAGE",
        "android.permission.MANAGE_EXTERNAL_STORAGE",
    ):
        if f'android:name="{perm}"' in tpl_nocomment:
            errs.append(f"manifest_hardcoded_perm: AndroidManifest.tpl.xml unconditionally declares {perm}")
    if "<queries>" not in tpl_nocomment or "android.intent.category.HOME" not in tpl_nocomment:
        errs.append("manifest_missing_queries: AndroidManifest.tpl.xml lacks <queries> visibility for API 30+")

    # 4. ChimeraBuilder.kt allowlist, inherited std libs, canonical version, lineage receipt, SHA-256
    if "private val allowedPermissions = setOf<String>()" in chimera:
        errs.append("chimera_empty_allowlist: ChimeraBuilder.allowedPermissions is empty")
    if "allowedPermissions.contains(" not in chimera:
        errs.append("chimera_allowlist_unenforced: ChimeraBuilder does not check allowedPermissions.contains()")
    if "android.permission.QUERY_ALL_PACKAGES" not in chimera:
        errs.append("chimera_missing_query_all: ChimeraBuilder allowlist lacks QUERY_ALL_PACKAGES")
    if "copyNativeLibs(" not in chimera or "putStored(" not in chimera or '"lib/$abi/${so.name}"' not in chimera:
        errs.append("chimera_missing_native_inheritance: ChimeraBuilder does not copy lib/<abi>/*.so STORED")
    if "inheritedEngineFiles" not in chimera or "inheritedNativeLibs" not in chimera:
        errs.append("chimera_missing_stdlib_lineage: ChimeraBuilder does not record inherited engine/native libs")
    if re.search(r'else\s+"1\.0\.0"|\}\s*catch[^{]*\{\s*"1\.0\.0"\s*\}', chimera):
        errs.append("chimera_version_100_fallback: ChimeraBuilder falls back to hardcoded '1.0.0'")
    if "assets/LINEAGE_RECEIPT.json" not in chimera or ".lineage.json" not in chimera:
        errs.append("chimera_missing_lineage: ChimeraBuilder does not emit LINEAGE_RECEIPT.json + sidecar")
    if "sha256Hex(" not in chimera or "sha256File(" not in chimera:
        errs.append("chimera_missing_sha256: ChimeraBuilder does not compute payload/APK SHA-256")

    # 5. BuildEngine.kt canonical version, inherited native/engine std libs, & lineage receipt
    if "assets/LINEAGE_RECEIPT.json" not in buildengine or "--version-name" not in buildengine:
        errs.append("buildengine_missing_lineage_or_version: BuildEngine lacks LINEAGE_RECEIPT.json or --version-name")
    if '"lib/$abi/${so.name}"' not in buildengine or "inheritedEngineFiles" not in buildengine or "ZipEntry.STORED" not in buildengine:
        errs.append("buildengine_missing_native_inheritance: BuildEngine does not copy lib/<abi>/*.so STORED and engine assets")

    # 6. Canonical version parity in homekeeper.html and suite files
    after_uw = hk.split("<!-- END GENERATED update-watcher -->", 1)[-1]
    if "window.__dkUpdate.version=window.__dkUpdate.LOCAL.versionName" not in after_uw:
        errs.append("dkupdate_version_100: __dkUpdate.version is not synced to LOCAL.versionName outside the generated update-watcher block")
    for name, text in suite_texts.items():
        if re.search(r'var\s+VERSION\s*=\s*"1\.0\.0"', text):
            errs.append(f"suite_version_100: {name} still defines VERSION = '1.0.0'")
        if canon_vn and f'var VERSION = "{canon_vn}"' not in text:
            errs.append(f"suite_version_drift: {name} does not match canonical VERSION '{canon_vn}'")

    # 7. Registry schema, core apps, deferred list, and honest DEVICE_RAN enforcement
    if registry.get("schema") != "darkith-forge-admission/1":
        errs.append("registry_bad_schema: expected darkith-forge-admission/1")
    rv = registry.get("canonical_version") or {}
    if rv.get("versionName") != canon_vn or rv.get("versionCode") != canon_vc:
        errs.append(f"registry_version_drift: {rv} != {canon_vn}/{canon_vc}")
    if registry.get("publication_authorized") is not False:
        errs.append("registry_pub_flag: publication_authorized must remain false unless Owner approves")
    if not REQUIRED_FAULT_BADGES.issubset(set(registry.get("fault_badges") or [])):
        errs.append("registry_fault_badges_incomplete: missing required fault badge(s)")
    if not REQUIRED_BENCHMARKS.issubset(set(registry.get("benchmark_categories") or [])):
        errs.append("registry_benchmarks_incomplete: missing required benchmark category")
    core = registry.get("authorized_core_apps") or []
    if len(core) != 9:
        errs.append(f"registry_core_count: expected 9 P2 core apps, got {len(core)}")
    for app in core:
        b = app.get("benchmarks") or {}
        if not REQUIRED_BENCHMARKS.issubset(set(b.keys())):
            errs.append(f"registry_app_benchmarks: {app.get('id')} missing benchmark keys")
        ds = app.get("device_state")
        sha = app.get("device_receipt_sha256")
        if ds in ("DEVICE_RAN", "DEVICE_RECORDED") and not (isinstance(sha, str) and re.fullmatch(r"[0-9a-f]{64}", sha)):
            errs.append(f"counterfeit_device_ran: {app.get('id')} claims {ds} without 64-hex device_receipt_sha256")
    deferred = registry.get("deferred_apps") or []
    deferred_ids = {d.get("id") for d in deferred if d.get("status") == "DEFERRED"}
    if not REQUIRED_DEFERRED.issubset(deferred_ids):
        errs.append(f"registry_deferred_missing: missing {sorted(REQUIRED_DEFERRED - deferred_ids)}")

    return errs


def _load_inputs():
    missing = [
        str(p.relative_to(ROOT))
        for p in [HK, TPL, CHIMERA, BUILDENGINE, VERSION_JSON, REGISTRY, *SUITE_VERSION_FILES]
        if not p.is_file()
    ]
    if missing:
        return None, missing
    return (
        HK.read_text(encoding="utf-8"),
        TPL.read_text(encoding="utf-8"),
        CHIMERA.read_text(encoding="utf-8"),
        BUILDENGINE.read_text(encoding="utf-8"),
        json.loads(VERSION_JSON.read_text(encoding="utf-8")),
        json.loads(REGISTRY.read_text(encoding="utf-8")),
        {p.name: p.read_text(encoding="utf-8") for p in SUITE_VERSION_FILES},
    ), []


def selftest() -> int:
    data, missing = _load_inputs()
    if missing:
        print(f"FORGE_ADMISSION_GATE: SKIP (missing inputs: {', '.join(missing)})")
        return 3
    hk, tpl, chimera, be, vdata, reg, suites = data
    pos = check_all(hk, tpl, chimera, be, vdata, reg, suites)
    if pos:
        print("FORGE_ADMISSION_GATE SELFTEST FAIL (positive control):", pos)
        return 1

    bad_reg = json.loads(json.dumps(reg))
    bad_reg["authorized_core_apps"][0]["device_state"] = "DEVICE_RAN"
    bad_reg["authorized_core_apps"][0]["device_receipt_sha256"] = None

    controls = [
        ("permkit_maxnow_fallback", hk.replace("const perms=await PermKit.sheet(scan,name);", "const perms=await PermKit.sheet(scan,name) || PermKit.maxNow();", 1), tpl, chimera, be, vdata, reg, suites),
        ("cb_actions_clipped", hk.replace("#cb-actions{display:flex!important;flex-wrap:wrap!important;", "#cb-actions{display:flex!important;flex-wrap:nowrap!important;", 1), tpl, chimera, be, vdata, reg, suites),
        ("dkupdate_version_100", hk.replace("window.__dkUpdate.version=window.__dkUpdate.LOCAL.versionName", "/* stripped */", 1), tpl, chimera, be, vdata, reg, suites),
        ("manifest_hardcoded_perm", hk, tpl.replace("<application", '<uses-permission android:name="android.permission.MANAGE_EXTERNAL_STORAGE" />\n    <application', 1), chimera, be, vdata, reg, suites),
        ("chimera_version_100_fallback", hk, tpl, chimera + '\nval bad = try { "x" } catch (_: Throwable) { "1.0.0" }\n', be, vdata, reg, suites),
        ("chimera_missing_lineage", hk, tpl, chimera.replace("assets/LINEAGE_RECEIPT.json", "assets/MISSING.json"), be, vdata, reg, suites),
        ("counterfeit_device_ran", hk, tpl, chimera, be, vdata, bad_reg, suites),
    ]
    for name, c_hk, c_tpl, c_ch, c_be, c_vd, c_rg, c_st in controls:
        res = check_all(c_hk, c_tpl, c_ch, c_be, c_vd, c_rg, c_st)
        if not any(name in r for r in res):
            print(f"FORGE_ADMISSION_GATE SELFTEST FAIL (negative control '{name}' escaped): {res}")
            return 1
    print(f"FORGE_ADMISSION_GATE SELFTEST: PASS (1 positive + {len(controls)} negative controls)")
    return 0


def main() -> int:
    if "--selftest" in sys.argv:
        return selftest()
    data, missing = _load_inputs()
    if missing:
        print(f"FORGE_ADMISSION_GATE: SKIP (missing inputs: {', '.join(missing)})")
        return 3
    errs = check_all(*data)
    if errs:
        print("FORGE_ADMISSION_GATE: FAIL")
        for e in errs:
            print("  -", e)
        return 1
    print("FORGE_ADMISSION_GATE: PASS (least-privilege PermKit, clean manifest template, Chimera/BuildEngine lineage + SHA-256, v2.1.0-omega parity, wrapped #cb-actions, honest registry)")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
