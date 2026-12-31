#!/usr/bin/env python3
"""authority_precedence_gate.py — fails closed on authority ambiguity, broken cross-refs,
missing historical snapshot framing, blueprint mirror drift, or runtime version drift.

Checks against `proof/authority_registry.json` (`darkith-authority-registry/1`):
  1. Strict monotonic unique ranks (1..N) in `precedence_order`, zero ties.
  2. Every `path`, `superseded_by`, and `enforced_by` target exists on disk.
  3. Zero occurrences of the broken filename `Standing_Progress_Prime_Directive.md` in `.md` files.
  4. Required conflict reconciliations (`CONFLICT-PUB-01`, `CONFLICT-VER-01`,
     `CONFLICT-SPINE-01`, `CONFLICT-FILENAME-01`) are present and bounded.
  5. Active APK runtime version parity across `VERSION.json`, `app/src/main/AndroidManifest.xml`,
     and `app/src/main/assets/homekeeper.html` (`var LOCAL`).
  6. Historical/snapshot framing on `docs/HANDOFF-prime-directive-20261216.md`, `TASKS.md`,
     `README.md`, and `RESUME.md`.
  7. Byte parity between `docs/PRIME-DIRECTIVE-BLUEPRINT.md` and
     `public/assets/aistudio/The-Prime-Directive-Blueprint-One-Loop-One-Gate-One-Currency_0fec3c1b.md`.

Exit codes (SPI-31):
  0 = PASS
  1 = FAIL (authority/version/corpus violation)
  3 = SKIP (required inputs absent; never skip-as-pass)
"""
from __future__ import annotations

import argparse
import hashlib
import json
import pathlib
import re
import shutil
import sys
import tempfile

ROOT = pathlib.Path(__file__).resolve().parent.parent

REQUIRED_CONFLICTS = (
    "CONFLICT-PUB-01",
    "CONFLICT-VER-01",
    "CONFLICT-SPINE-01",
    "CONFLICT-FILENAME-01",
)

BLUEPRINT_CANON = "docs/PRIME-DIRECTIVE-BLUEPRINT.md"
BLUEPRINT_ARCHIVE = (
    "public/assets/aistudio/"
    "The-Prime-Directive-Blueprint-One-Loop-One-Gate-One-Currency_0fec3c1b.md"
)

SNAPSHOT_MARKERS = (
    ("docs/HANDOFF-prime-directive-20261216.md", "[HISTORICAL HANDOFF SNAPSHOT — 2026-12-16]"),
    ("docs/HANDOFF-prime-directive-20261216.md", "proof/authority_registry.json"),
    ("TASKS.md", "snapshot at board cut"),
    ("TASKS.md", "proof/authority_registry.json"),
    ("README.md", "Live state (snapshot"),
    ("README.md", "proof/authority_registry.json"),
    ("RESUME.md", "Historical snapshot (2026-12-10)"),
)


def _sha256_bytes(path: pathlib.Path) -> str:
    return hashlib.sha256(path.read_bytes()).hexdigest()


def _parse_manifest_version(manifest_text: str) -> tuple[int | None, str | None]:
    vc = re.search(r'android:versionCode="(\d+)"', manifest_text)
    vn = re.search(r'android:versionName="([^"]+)"', manifest_text)
    return (int(vc.group(1)) if vc else None, vn.group(1) if vn else None)


def _parse_homekeeper_local(html_text: str) -> tuple[int | None, str | None]:
    m = re.search(r"var\s+LOCAL\s*=\s*(\{[^\n;]+\})", html_text)
    if not m:
        return None, None
    try:
        data = json.loads(m.group(1))
    except json.JSONDecodeError:
        return None, None
    vc = data.get("versionCode")
    vn = data.get("versionName")
    return (int(vc) if isinstance(vc, (int, float)) else None, str(vn) if vn else None)


def check_root(root: pathlib.Path, *, check_inventory: bool = True) -> tuple[int, list[str]]:
    reg_path = root / "proof" / "authority_registry.json"
    ver_path = root / "VERSION.json"
    man_path = root / "app" / "src" / "main" / "AndroidManifest.xml"
    hk_path = root / "app" / "src" / "main" / "assets" / "homekeeper.html"
    bp_canon = root / BLUEPRINT_CANON
    bp_arch = root / BLUEPRINT_ARCHIVE

    missing_core = [
        str(p.relative_to(root))
        for p in (reg_path, ver_path, man_path, hk_path, bp_canon, bp_arch)
        if not p.is_file()
    ]
    if missing_core:
        return 3, [f"SKIP — missing required file(s): {', '.join(missing_core)}"]

    errors: list[str] = []

    try:
        reg = json.loads(reg_path.read_text(encoding="utf-8"))
    except (OSError, json.JSONDecodeError) as exc:
        return 1, [f"proof/authority_registry.json invalid JSON: {exc}"]

    if reg.get("_schema") != "darkith-authority-registry/1":
        errors.append(
            f"unexpected _schema {reg.get('_schema')!r}, expected 'darkith-authority-registry/1'"
        )

    order = reg.get("precedence_order")
    if not isinstance(order, list) or not order:
        errors.append("precedence_order must be a non-empty list")
        valid_ranks: set[int] = set()
    else:
        ranks = [item.get("rank") for item in order if isinstance(item, dict)]
        tiers = [item.get("tier") for item in order if isinstance(item, dict)]
        if len(ranks) != len(order) or any(not isinstance(r, int) for r in ranks):
            errors.append("every precedence_order item must carry an integer rank")
        elif sorted(ranks) != list(range(1, len(order) + 1)):
            errors.append(
                f"precedence_order ranks must be strict total order 1..{len(order)}, got {ranks}"
            )
        if len(set(tiers)) != len(tiers) or any(not t for t in tiers):
            errors.append("precedence_order tiers must be unique and non-empty")
        valid_ranks = {r for r in ranks if isinstance(r, int)}

    docs = reg.get("documents")
    if not isinstance(docs, list) or not docs:
        errors.append("documents must be a non-empty list")
    else:
        seen_paths: set[str] = set()
        for doc in docs:
            p = doc.get("path")
            if not p or not isinstance(p, str):
                errors.append("document entry missing string path")
                continue
            if p in seen_paths:
                errors.append(f"duplicate document entry: {p}")
            seen_paths.add(p)
            if not (root / p).is_file():
                errors.append(f"registered document path missing on disk: {p}")
            sup = doc.get("superseded_by")
            if sup is not None and not (root / sup).is_file():
                errors.append(f"superseded_by target missing for {p}: {sup}")
            if doc.get("rank") not in valid_ranks:
                errors.append(f"document {p} has invalid rank {doc.get('rank')!r}")

    conflicts = reg.get("conflict_resolutions")
    if not isinstance(conflicts, list):
        errors.append("conflict_resolutions must be a list")
    else:
        by_id = {c.get("id"): c for c in conflicts if isinstance(c, dict) and c.get("id")}
        for cid in REQUIRED_CONFLICTS:
            if cid not in by_id:
                errors.append(f"missing required conflict resolution: {cid}")
                continue
            c = by_id[cid]
            if not c.get("authoritative_rule") or not c.get("resolution_status"):
                errors.append(f"conflict {cid} lacks authoritative_rule or resolution_status")
            for enf in c.get("enforced_by") or []:
                if not (root / enf).is_file():
                    errors.append(f"conflict {cid} cites missing enforcer: {enf}")

    # Broken filename scan across Markdown corpus (underscore spelling forbidden)
    ignored_dirs = {".git", "node_modules", ".aistudio", "public", ".playwright-cli", "dist"}
    for md in root.rglob("*.md"):
        rel = md.relative_to(root)
        if any(part in ignored_dirs for part in rel.parts):
            continue
        txt = md.read_text(encoding="utf-8", errors="replace")
        if "Standing_Progress_Prime_Directive.md" in txt:
            errors.append(
                f"broken underscore filename 'Standing_Progress_Prime_Directive.md' in {rel.as_posix()}"
            )

    # Version parity across VERSION.json, AndroidManifest.xml, homekeeper.html var LOCAL
    try:
        vdata = json.loads(ver_path.read_text(encoding="utf-8"))
        v_code = int(vdata["versionCode"])
        v_name = str(vdata["versionName"])
    except Exception as exc:
        errors.append(f"VERSION.json unreadable: {exc}")
        v_code, v_name = -1, ""

    m_code, m_name = _parse_manifest_version(man_path.read_text(encoding="utf-8", errors="replace"))
    h_code, h_name = _parse_homekeeper_local(hk_path.read_text(encoding="utf-8", errors="replace"))
    if (m_code, m_name) != (v_code, v_name):
        errors.append(
            f"AndroidManifest.xml version ({m_code}, {m_name}) != VERSION.json ({v_code}, {v_name})"
        )
    if (h_code, h_name) != (v_code, v_name):
        errors.append(
            f"homekeeper.html LOCAL version ({h_code}, {h_name}) != VERSION.json ({v_code}, {v_name})"
        )

    # Snapshot framing checks
    for rel_path, token in SNAPSHOT_MARKERS:
        fp = root / rel_path
        if not fp.is_file():
            errors.append(f"snapshot-framed doc missing: {rel_path}")
            continue
        content = fp.read_text(encoding="utf-8", errors="replace")
        if token not in content:
            errors.append(f"{rel_path} missing required snapshot/registry marker: {token!r}")

    # Blueprint mirror byte parity
    if _sha256_bytes(bp_canon) != _sha256_bytes(bp_arch):
        errors.append(
            f"blueprint mirror drift: {BLUEPRINT_CANON} != {BLUEPRINT_ARCHIVE}"
        )

    # Secondary-doc law isolation check via existing authority_inventory.py
    if check_inventory:
        try:
            sys.path.insert(0, str(ROOT / "tools"))
            import authority_inventory  # noqa: E402

            inv = authority_inventory.build()
            if authority_inventory.check(inv) != 0:
                errors.append("authority_inventory --check reported secondary doc law definitions")
        except Exception as exc:
            errors.append(f"authority_inventory integration failed: {exc}")

    return (1 if errors else 0), errors


def _stage_fixture(tmp_root: pathlib.Path) -> None:
    """Copy the files inspected by authority_precedence_gate into an isolated temp directory."""
    reg = json.loads((ROOT / "proof" / "authority_registry.json").read_text(encoding="utf-8"))
    paths: set[str] = {
        "proof/authority_registry.json",
        "VERSION.json",
        "app/src/main/AndroidManifest.xml",
        "app/src/main/assets/homekeeper.html",
        BLUEPRINT_CANON,
        BLUEPRINT_ARCHIVE,
        "docs/HANDOFF-prime-directive-20261216.md",
        "TASKS.md",
        "README.md",
        "RESUME.md",
    }
    for doc in reg.get("documents", []):
        if doc.get("path"):
            paths.add(doc["path"])
        if doc.get("superseded_by"):
            paths.add(doc["superseded_by"])
    for c in reg.get("conflict_resolutions", []):
        for enf in c.get("enforced_by") or []:
            paths.add(enf)

    for rel in sorted(paths):
        src = ROOT / rel
        if src.is_file():
            dst = tmp_root / rel
            dst.parent.mkdir(parents=True, exist_ok=True)
            shutil.copy2(src, dst)


def selftest() -> int:
    if not (ROOT / "proof" / "authority_registry.json").is_file():
        print("AUTHORITY_PRECEDENCE_GATE SELFTEST: SKIP (registry missing)")
        return 3

    controls_ok = True
    details: list[str] = []

    with tempfile.TemporaryDirectory() as td:
        base = pathlib.Path(td) / "pos"
        _stage_fixture(base)
        rc, errs = check_root(base, check_inventory=False)
        if rc != 0:
            controls_ok = False
            details.append(f"positive control failed: {errs}")

    # 1. Tied precedence rank
    with tempfile.TemporaryDirectory() as td:
        r = pathlib.Path(td) / "tie"
        _stage_fixture(r)
        p = r / "proof" / "authority_registry.json"
        d = json.loads(p.read_text(encoding="utf-8"))
        d["precedence_order"][1]["rank"] = 1
        p.write_text(json.dumps(d), encoding="utf-8")
        rc, _ = check_root(r, check_inventory=False)
        if rc != 1:
            controls_ok = False
            details.append("negative control 1 (tied rank) did not fail")

    # 2. Broken underscore filename Standing_Progress_Prime_Directive.md
    with tempfile.TemporaryDirectory() as td:
        r = pathlib.Path(td) / "underscore"
        _stage_fixture(r)
        hp = r / "docs" / "HANDOFF-prime-directive-20261216.md"
        hp.write_text(hp.read_text(encoding="utf-8") + "\nStanding_Progress_Prime_Directive.md\n", encoding="utf-8")
        rc, _ = check_root(r, check_inventory=False)
        if rc != 1:
            controls_ok = False
            details.append("negative control 2 (underscore filename) did not fail")

    # 3. homekeeper.html var LOCAL versionCode drift (7 vs 8)
    with tempfile.TemporaryDirectory() as td:
        r = pathlib.Path(td) / "verdrift"
        _stage_fixture(r)
        hkp = r / "app" / "src" / "main" / "assets" / "homekeeper.html"
        hkp.write_text(
            hkp.read_text(encoding="utf-8").replace('"versionCode":8', '"versionCode":7', 1),
            encoding="utf-8",
        )
        rc, _ = check_root(r, check_inventory=False)
        if rc != 1:
            controls_ok = False
            details.append("negative control 3 (homekeeper version drift) did not fail")

    # 4. Missing required conflict resolution CONFLICT-PUB-01
    with tempfile.TemporaryDirectory() as td:
        r = pathlib.Path(td) / "noconflict"
        _stage_fixture(r)
        p = r / "proof" / "authority_registry.json"
        d = json.loads(p.read_text(encoding="utf-8"))
        d["conflict_resolutions"] = [c for c in d["conflict_resolutions"] if c.get("id") != "CONFLICT-PUB-01"]
        p.write_text(json.dumps(d), encoding="utf-8")
        rc, _ = check_root(r, check_inventory=False)
        if rc != 1:
            controls_ok = False
            details.append("negative control 4 (missing CONFLICT-PUB-01) did not fail")

    # 5. Stripped historical snapshot banner from HANDOFF-prime-directive-20261216.md
    with tempfile.TemporaryDirectory() as td:
        r = pathlib.Path(td) / "nobanner"
        _stage_fixture(r)
        hp = r / "docs" / "HANDOFF-prime-directive-20261216.md"
        hp.write_text(
            hp.read_text(encoding="utf-8").replace("[HISTORICAL HANDOFF SNAPSHOT — 2026-12-16]", "CURRENT"),
            encoding="utf-8",
        )
        rc, _ = check_root(r, check_inventory=False)
        if rc != 1:
            controls_ok = False
            details.append("negative control 5 (stripped snapshot banner) did not fail")

    # 6. Blueprint mirror 1-byte drift
    with tempfile.TemporaryDirectory() as td:
        r = pathlib.Path(td) / "bpdrift"
        _stage_fixture(r)
        bp = r / BLUEPRINT_CANON
        bp.write_text(bp.read_text(encoding="utf-8") + " ", encoding="utf-8")
        rc, _ = check_root(r, check_inventory=False)
        if rc != 1:
            controls_ok = False
            details.append("negative control 6 (blueprint mirror drift) did not fail")

    if not controls_ok:
        print("AUTHORITY_PRECEDENCE_GATE SELFTEST: FAIL")
        for d in details:
            print("  " + d)
        return 1

    print("AUTHORITY_PRECEDENCE_GATE SELFTEST: PASS (1 positive + 6 negative controls refused)")
    return 0


def main(argv: list[str]) -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("--selftest", action="store_true")
    ap.add_argument("root", nargs="?", default=None)
    args = ap.parse_args(argv[1:])

    if args.selftest:
        return selftest()

    target = pathlib.Path(args.root).resolve() if args.root else ROOT
    rc, msgs = check_root(target, check_inventory=(target == ROOT))
    if rc == 3:
        print(f"AUTHORITY_PRECEDENCE_GATE: {msgs[0]}")
        return 3
    if rc != 0:
        print(f"AUTHORITY_PRECEDENCE_GATE: FAIL — {len(msgs)} violation(s):")
        for m in msgs:
            print("  " + m)
        return 1

    v = json.loads((target / "VERSION.json").read_text(encoding="utf-8"))
    reg = json.loads((target / "proof" / "authority_registry.json").read_text(encoding="utf-8"))
    print(
        f"AUTHORITY_PRECEDENCE_GATE: PASS — {len(reg['precedence_order'])} ranks, "
        f"{len(reg['documents'])} docs, {len(reg['conflict_resolutions'])} conflicts reconciled, "
        f"version parity {v['versionCode']}/{v['versionName']}"
    )
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv))
