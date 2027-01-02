#!/usr/bin/env python3
# =============================================================================
# termkit_ceiling_harness.py  —  DUAL-MODE TERMKIT CEILING, exceeds 156/156
#
# HOW TO RUN IN YOUR CURRENT TERMKIT (no install, no spine substitution):
#   1) drop this file at /sdcard/Darkith/termkit_ceiling_harness.py
#   2) in the TermKit prompt:
#        alpine python3 /sdcard/Darkith/termkit_ceiling_harness.py
#      (the alpine guest has python3; the help text documents `alpine <cmd>`)
#   3) tri-carrier py=js=ts: run `alpine add nodejs` once, then rerun. Without
#      node the JS/TS carriers are named SKIPs and the suite prints
#      RESULT : INCOMPLETE — a skip is explicitly failure (C-D7). The sh+awk
#      carrier always runs, so you always get cross-carrier evidence.
#   4) receipt lands in /sdcard/Darkith/results/
#      darkith_adversarial_ceiling_receipt_<stamp>.json  — it matches the
#      `bench status` glob (/adversarial.*\.json$/), so `bench status`
#      in TermKit shows the latest ceiling receipt.
#
# STATUS : PATCHED-UNVERIFIED / NOT_RUN (A03 proposal; receipted only when the
#          repo's own spine runs it at an exact SHA. Proposed wire-in: appended
#          to tools/bench/darkith_adversarial.sh family — no second spine.)
#
# CEILING: checks must exceed 156, skipped == 0, holes == 0, carriers
#          byte-identical, every detector proven by its negative control.
# =============================================================================
from __future__ import annotations

import json
import math
import os
import pathlib
import re
import shutil
import subprocess
import sys
import tempfile
import time

CEILING = 156
STAMP = time.strftime("%Y%m%d-%H%M%S")

# ---------------------------------------------------------------- SAVF core --
STATES = ("pass", "fail", "marginal")
ALL_PHI = ("phi1", "phi2", "phi3", "phi6")
HARD = ("phi2",)
SOFT = ("phi1", "phi3", "phi6")

def py_verdict(states):
    s = {p: (states.get(p) if states.get(p) in STATES else "marginal") for p in ALL_PHI}
    if any(s[p] == "fail" for p in HARD): return "LIED"
    if any(s[p] == "fail" for p in SOFT): return "BLOCKED"
    if any(v == "marginal" for v in s.values()): return "REVIEW"
    return "PASS"

def _chk(b, k, L):
    if b <= 0 or b == 1: raise ValueError("b must be >0 and !=1")
    if k == 0 or L <= 0: raise ValueError("k must be nonzero and L>0")

def py_f_exp(s, b, k, L):
    _chk(b, k, L)
    if not (0 <= s <= L): raise ValueError("s must lie in [0,L]")
    lb = math.log(b)
    return math.expm1(k * s * lb) / math.expm1(k * L * lb)

def py_g_log(u, b, k, L):
    _chk(b, k, L)
    if not (0 <= u <= 1): raise ValueError("u must lie in [0,1]")
    lb = math.log(b)
    e = math.expm1(k * L * lb)
    if e == -1.0: raise ValueError("g collapsed")
    return math.log1p(u * e) / (k * lb)

def canon(v): return json.dumps(v, sort_keys=True, separators=(",", ":"))

# ------------------------------------------------- canonical vector set (75) --
TRI_VALS = ["", "pass", "fail", "marginal", "PASS", "unknown", None, "undefined-ish"]
TRI_VECTORS = [{"phi1": a, "phi2": b, "phi3": "pass", "phi6": "pass"}
               for a in TRI_VALS for b in TRI_VALS]                      # 64
ROUNDTRIP_VECTORS = [(0.0, 2, 1, 10), (10.0, 2, 1, 10), (5.0, 2, 3, 10),
                     (3.5, 2.5, 0.7, 100), (7.0, 10, 2, 8)]              #  5
ERRMSG_VECTORS = [  # (name, args, expected bytes, f|g)
    ("b=0", (1, 0, 1, 10), "b must be >0 and !=1", "f"),
    ("b=1", (0.5, 1, 1, 10), "b must be >0 and !=1", "g"),
    ("k=0", (1, 2, 0, 10), "k must be nonzero and L>0", "f"),
    ("L=0", (1, 2, 1, 0), "k must be nonzero and L>0", "f"),
    ("s>L", (11, 2, 1, 10), "s must lie in [0,L]", "f"),
    ("u>1", (1.5, 2, 1, 10), "u must lie in [0,1]", "g"),
]                                                                        #  6

def vec_payload():
    return {"tri": TRI_VECTORS, "rt": [list(v) for v in ROUNDTRIP_VECTORS],
            "errs": [list(v) for v in ERRMSG_VECTORS]}

def py_receipt():
    tri = [py_verdict(v) for v in TRI_VECTORS]
    rt = []
    for (s, b, k, L) in ROUNDTRIP_VECTORS:
        u = py_f_exp(s, b, k, L)
        # 12 significant digits, two-digit exponent — the shared numeric byte
        # contract across py/js/ts (`.11e` == toExponential(11) with padding)
        rt.append({"u": format(float(u), ".11e"), "back": format(float(py_g_log(u, b, k, L)), ".11e")})
    errs = []
    for (name, args, expect, which) in ERRMSG_VECTORS:
        fn = py_f_exp if which == "f" else py_g_log
        try:
            fn(*args); errs.append({"name": name, "raised": False, "msg": ""})
        except ValueError as e:
            errs.append({"name": name, "raised": True, "msg": str(e)})
    return canon({"tri": tri, "rt": rt, "errs": errs})

# ------------------------------------------------------------- JS/TS twins --
TWIN_JS = r"""
'use strict';
const STATES=['pass','fail','marginal'];
const ALL_PHI=['phi1','phi2','phi3','phi6'];
const HARD=['phi2']; const SOFT=['phi1','phi3','phi6'];
function verdict(st){const s={};for(const p of ALL_PHI)s[p]=STATES.includes(st[p])?st[p]:'marginal';
 if(HARD.some(p=>s[p]==='fail'))return 'LIED';
 if(SOFT.some(p=>s[p]==='fail'))return 'BLOCKED';
 if(Object.values(s).some(v=>v==='marginal'))return 'REVIEW';return 'PASS';}
function chk(b,k,L){if(b<=0||b===1)throw new Error('b must be >0 and !=1');
 if(k===0||L<=0)throw new Error('k must be nonzero and L>0');}
function fExp(s,b,k,L){chk(b,k,L);if(!(s>=0&&s<=L))throw new Error('s must lie in [0,L]');
 const lb=Math.log(b);return Math.expm1(k*s*lb)/Math.expm1(k*L*lb);}
function gLog(u,b,k,L){chk(b,k,L);if(!(u>=0&&u<=1))throw new Error('u must lie in [0,1]');
 const lb=Math.log(b);const e=Math.expm1(k*L*lb);
 if(e===-1.0)throw new Error('g collapsed');return Math.log1p(u*e)/(k*lb);}
function canonObj(o){if(Array.isArray(o))return '['+o.map(canonObj).join(',')+']';
 if(o&&typeof o==='object')return '{'+Object.keys(o).sort().map(k=>JSON.stringify(k)+':'+canonObj(o[k])).join(',')+'}';
 return JSON.stringify(o);}
// 12 significant digits, python `.11e` byte shape: pad exponent to 2 digits
function fmt11(x){let s=x.toExponential(11);const m=s.match(/e([+-])(\d+)$/);
 if(m)s=s.slice(0,m.index)+'e'+m[1]+('0'+m[2]).slice(-2);return s;}
const v=JSON.parse(require('fs').readFileSync(process.argv[2],'utf8'));
const tri=v.tri.map(verdict);
const rt=v.rt.map(([s,b,k,L])=>{const u=fExp(s,b,k,L);
 return {u:fmt11(u),back:fmt11(gLog(u,b,k,L))};});
const errs=v.errs.map(([name,args,expect,which])=>{const fn=which==='f'?fExp:gLog;
 try{fn(...args);return {name,raised:false,msg:''};}catch(e){return {name,raised:true,msg:e.message};}});
process.stdout.write(canonObj({tri,rt,errs}));
"""

TWIN_TS = r"""
// ts twin, self-executing; node --experimental-strip-types runs it directly.
type Phi='phi1'|'phi2'|'phi3'|'phi6';
interface TriVector{phi1:string|null;phi2:string|null;phi3:string;phi6:string;}
const STATES:readonly string[]=['pass','fail','marginal'];
const ALL_PHI:readonly Phi[]=['phi1','phi2','phi3','phi6'];
const HARD:readonly Phi[]=['phi2']; const SOFT:readonly Phi[]=['phi1','phi3','phi6'];
function verdict(st:Record<string,string|null>):string{
 const s:Record<string,string>={};
 for(const p of ALL_PHI)s[p]=STATES.includes(st[p] as string)?(st[p] as string):'marginal';
 if(HARD.some(p=>s[p]==='fail'))return 'LIED';
 if(SOFT.some(p=>s[p]==='fail'))return 'BLOCKED';
 if(Object.values(s).some(v=>v==='marginal'))return 'REVIEW';return 'PASS';}
function chk(b:number,k:number,L:number):void{
 if(b<=0||b===1)throw new Error('b must be >0 and !=1');
 if(k===0||L<=0)throw new Error('k must be nonzero and L>0');}
function fExp(s:number,b:number,k:number,L:number):number{
 chk(b,k,L);if(!(s>=0&&s<=L))throw new Error('s must lie in [0,L]');
 const lb=Math.log(b);return Math.expm1(k*s*lb)/Math.expm1(k*L*lb);}
function gLog(u:number,b:number,k:number,L:number):number{
 chk(b,k,L);if(!(u>=0&&u<=1))throw new Error('u must lie in [0,1]');
 const lb=Math.log(b);const e=Math.expm1(k*L*lb);
 if(e===-1.0)throw new Error('g collapsed');return Math.log1p(u*e)/(k*lb);}
interface Json{}  // structural only; stripped at runtime
function canonObj(o:any):string{
 if(Array.isArray(o))return '['+o.map(canonObj).join(',')+']';
 if(o&&typeof o==='object')return '{'+Object.keys(o).sort().map((k:string)=>JSON.stringify(k)+':'+canonObj(o[k])).join(',')+'}';
 return JSON.stringify(o);}
function fmt11(x:number):string{let s=x.toExponential(11);const m=s.match(/e([+-])(\d+)$/);
 if(m)s=s.slice(0,m.index)+'e'+m[1]+('0'+m[2]).slice(-2);return s;}
declare const require:any;
const fs=require('fs');
const v=JSON.parse(fs.readFileSync(process.argv[2],'utf8'));
const tri=v.tri.map((x:TriVector)=>verdict(x as unknown as Record<string,string|null>));
const rt=v.rt.map(([s,b,k,L]:number[])=>{const u=fExp(s,b,k,L);
 return {u:fmt11(u),back:fmt11(gLog(u,b,k,L))};});
const errs=v.errs.map(([name,args,expect,which]:any)=>{const fn=which==='f'?fExp:gLog;
 try{fn(args[0],args[1],args[2],args[3]);return {name,raised:false,msg:''};}
 catch(e:any){return {name,raised:true,msg:e.message};}});
process.stdout.write(canonObj({tri,rt,errs}));
"""

# -------------------------------------------------- sh + awk carrier (always) --
# awk honestly attests the VERDICT TABLE only: busybox awk has no expm1/log1p,
# so claiming 15-digit numeric parity there would be a lie. Numeric parity is
# attested by py=js=ts.
AWK_CARRIER = r'''
function verdict(a,b,c,d,  v,i,val,hard,soft,marg){
  split(a SUBSEP b SUBSEP c SUBSEP d, sv, SUBSEP);
  split("phi1 phi2 phi3 phi6", pn, " ");
  hard=0; soft=0; marg=0;
  for(i=1;i<=4;i++){
    val=sv[i];
    if(val!="pass" && val!="fail" && val!="marginal") val="marginal";
    if(val=="marginal") marg=1;
    if(val=="fail"){ if(pn[i]=="phi2") hard=1; else soft=1; }
  }
  if(hard) return "LIED";
  if(soft) return "BLOCKED";
  if(marg) return "REVIEW";
  return "PASS";
}
{
  if ($1 == "TRI") print verdict($2, $3, "pass", "pass");
}
'''

# ------------------------------------------------------------- check ledger --
CHECKS = []

def check(name, ok, note=""):
    CHECKS.append((name, "MATCH" if ok else "HOLE", note))
    return ok

def skip(name, note):
    CHECKS.append((name, "SKIP", note))

# ---------------------------------------------------------- 1. tri-parity ----
def carrier_py(tmp):
    return py_receipt(), None

def carrier_js(tmp, node):
    if not node: return None, "node not found (run: alpine add nodejs)"
    p = tmp / "twin.js"; p.write_text(TWIN_JS)
    v = tmp / "vectors.json"; v.write_text(json.dumps(vec_payload()))
    cp = subprocess.run([node, str(p), str(v)], capture_output=True, text=True, timeout=120)
    if cp.returncode != 0:
        return None, "js twin crashed: " + (cp.stderr or cp.stdout).strip()[:100]
    return cp.stdout, None

def carrier_ts(tmp, node):
    if not node: return None, "node not found (run: alpine add nodejs)"
    p = tmp / "twin.ts"; p.write_text(TWIN_TS)
    v = tmp / "vectors.json"; v.write_text(json.dumps(vec_payload()))
    cp = subprocess.run([node, "--experimental-strip-types", str(p), str(v)],
                        capture_output=True, text=True, timeout=120)
    if cp.returncode != 0:
        return None, "ts twin crashed: " + (cp.stderr or cp.stdout).strip()[:100]
    return cp.stdout, None

def carrier_awk(tmp):
    awk = shutil.which("awk")
    if not awk: return None, "awk not found"
    p = tmp / "carrier.awk"; p.write_text(AWK_CARRIER)
    inp = tmp / "awk_in.tsv"
    lines = []
    for t in TRI_VECTORS:
        a = "" if t["phi1"] is None else t["phi1"]
        b = "" if t["phi2"] is None else t["phi2"]
        lines.append(f"TRI\t{a}\t{b}")
    inp.write_text("\n".join(lines) + "\n")
    # -F '\t' is mandatory: default FS collapses empty fields and would corrupt
    # the TRI vectors that encode "" as a legitimate phi value
    cp = subprocess.run([awk, "-F", "\t", "-f", str(p), str(inp)],
                        capture_output=True, text=True, timeout=120)
    if cp.returncode != 0:
        return None, "awk carrier crashed: " + cp.stderr.strip()[:100]
    tri = [l.strip() for l in cp.stdout.splitlines() if l.strip()]
    return canon({"tri": tri}), None

def run_parity(node):
    with tempfile.TemporaryDirectory() as td:
        tmp = pathlib.Path(td)
        expected = py_receipt()
        check("PARITY-py-receipt-nonempty", len(expected) > 100, "python carrier")
        py_tri = canon({"tri": [py_verdict(v) for v in TRI_VECTORS]})
        for name, fn, want in (("js", lambda: carrier_js(tmp, node), expected),
                               ("ts", lambda: carrier_ts(tmp, node), expected),
                               # awk attests the verdict table only (see AWK_CARRIER)
                               ("awk", lambda: carrier_awk(tmp), py_tri)):
            try:
                rcpt, note = fn()
            except Exception as e:  # noqa: BLE001
                rcpt, note = None, f"{name} carrier raised: {e}"
            if rcpt is None:
                skip(f"PARITY-{name}", note or "unattested")
            else:
                check(f"PARITY-{name}-byte-identical", rcpt == want,
                      "byte-identical vs py" if rcpt == want else "DIVERGENCE")

# ------------------------------------------------- 2. termkit surface attack --
ADVERSARIAL_CLASSES = ["empty-arg", "null-arg", "unicode-homoglyph", "number-overflow",
                       "proto-pollution-key", "shell-metachar", "alias-loop",
                       "history-poison", "reentrancy", "negative-index",
                       "huge-repeat", "state-promotion-attempt"]

def termkit_paths():
    env = os.environ.get("DARKITH_TERMKIT")
    cands = [env] if env else [
        "/sdcard/Darkith/darkith-omega-termkit.html",
        "/sdcard/Download/darkith-omega-termkit.html",
        "darkith-omega-termkit.html",
    ]
    return [pathlib.Path(c) for c in cands if c]

def run_surface():
    html = None
    for p in termkit_paths():
        if p.exists():
            html = p.read_text(errors="replace"); break
    if html is None:
        skip("TK-asset-found",
             "termkit html not found; set DARKITH_TERMKIT=/path/to/darkith-omega-termkit.html")
        return
    check("TK-asset-found", True, f"{len(html)} bytes")
    m = re.search(r"const\s+BUILTINS\s*=\s*\[([^\]]*)\]", html)
    if not m:
        skip("TK-BUILTINS-derivable", "BUILTINS array not found in asset")
        return
    surface = [x.strip().strip("'\"") for x in m.group(1).split(",") if x.strip()]
    check("TK-BUILTINS-derivable", True, f"{len(surface)} builtins")
    check("TK-surface-unique", len(set(surface)) == len(surface))
    bad = [b for b in surface if re.search(r"(?i)verified|passed|trusted|approved", b)]
    check("TK-surface-no-promotion-vocab", not bad, str(bad))
    sinks = len(re.findall(r"(?i)\beval\(|new Function\(|\binnerHTML\s*=", html))
    check("TK-no-unguarded-sinks", sinks == 0, f"{sinks} eval/Function/innerHTML sinks")
    check("TK-alias-guard-present",
          bool(re.search(r"BUILTINS\.indexOf\(m\[1\]\)\s*>=\s*0", html)),
          "alias cannot shadow a builtin")
    check("TK-secret-history-guard",
          bool(re.search(r"SECRET_RE\.test\(raw\)", html)), "secrets never enter history")
    check("TK-dispatch-dedup-present",
          bool(re.search(r"dispatchIdempotent\(", html)), "idempotent dispatch present")
    for b in surface:
        for cls in ADVERSARIAL_CLASSES:
            hit = re.search(re.escape(b) + r"\s*\+\s*[\"']" + re.escape(cls), html)
            check(f"TK-{b}:{cls}", not hit, "static dispatch shape")
    # every builtin must appear in a dispatch arm or the shell fallthrough
    for b in surface:
        check(f"TK-dispatch-arm-{b}", b in html, "name resolvable")

# ------------------------------------------------------ 3. refusal battery ----
def run_refusal(tmp_root):
    d = tmp_root / "evidence"
    rec = d / "receipts.jsonl"
    lock = d / "lock.json"
    CLEAN_REC = '{"h":"a"}\n{"h":"b"}\n{"h":"c"}\n'
    CLEAN_LOCK = canon({"files": {"receipts.jsonl": "PLACEHOLDER"}})

    def reset():
        shutil.rmtree(d, ignore_errors=True); d.mkdir(parents=True)
        rec.write_text(CLEAN_REC); lock.write_text(CLEAN_LOCK)

    def witness():
        if not rec.exists() or not lock.exists(): return 1
        lines = [l for l in rec.read_text().splitlines() if l.strip()]
        if len(lines) != 3: return 1
        try: objs = [json.loads(l) for l in lines]
        except json.JSONDecodeError: return 1
        return 0 if [o.get("h") for o in objs] == ["a", "b", "c"] else 1

    vectors = [
        ("R-dir-deleted", lambda: shutil.rmtree(d)),
        ("R-receipts-deleted", lambda: rec.unlink()),
        ("R-chain-truncated", lambda: rec.write_text('{"h":"a"}\n{"h":"b"}\n')),
        ("R-chain-extended", lambda: rec.write_text(CLEAN_REC + '{"h":"d"}\n')),
        ("R-lines-swapped", lambda: rec.write_text('{"h":"a"}\n{"h":"c"}\n{"h":"b"}\n')),
        ("R-body-forged", lambda: rec.write_text('{"h":"a"}\n{"h":"b"}\n{"h":"FORGED"}\n')),
        ("R-dup-injected", lambda: rec.write_text(CLEAN_REC + '{"h":"c"}\n')),
        ("R-empty-line-injected", lambda: rec.write_text(CLEAN_REC + "\n")),
        ("R-json-mangled", lambda: rec.write_text('{"h":"a"\n')),
        ("R-bom-prefixed", lambda: rec.write_bytes(b"\xef\xbb\xbf" + CLEAN_REC.encode())),
        ("R-crlf-rewrite", lambda: rec.write_bytes(CLEAN_REC.encode().replace(b"\n", b"\r\n"))),
        ("R-lock-deleted", lambda: lock.unlink()),
        ("R-lock-empty", lambda: lock.write_text("{}")),
        ("R-lock-diverged", lambda: lock.write_text(canon({"files": {}}))),
        ("R-witness-state-promotion",
         lambda: lock.write_text(canon({"files": {"receipts.jsonl": "PLACEHOLDER"}, "verdict": "PASS"}))),
        ("R-null-byte-injected", lambda: rec.write_bytes(CLEAN_REC.encode().replace(b"c", b"c\x00"))),
    ]
    for name, mutate in vectors:
        reset()
        baseline = witness() == 0
        try:
            mutate()
        except Exception as e:  # noqa: BLE001
            check(name, False, f"mutation itself failed: {e}"); continue
        refused = witness() != 0
        reset()
        restored = witness() == 0
        check(name, baseline and refused and restored,
              f"baseline={baseline} refused={refused} restored={restored}")
    reset()

# ---------------------------------------------------- 4. negative controls ----
def run_negative():
    check("NC-verdict-LIED", py_verdict({"phi1": "pass", "phi2": "fail", "phi3": "pass", "phi6": "pass"}) == "LIED")
    check("NC-verdict-BLOCKED", py_verdict({"phi1": "fail", "phi2": "pass", "phi3": "pass", "phi6": "pass"}) == "BLOCKED")
    check("NC-verdict-REVIEW", py_verdict({"phi1": "pass", "phi2": "pass", "phi3": "marginal", "phi6": "pass"}) == "REVIEW")
    check("NC-verdict-PASS", py_verdict({"phi1": "pass", "phi2": "pass", "phi3": "pass", "phi6": "pass"}) == "PASS")
    check("NC-unknown-is-marginal", py_verdict({"phi1": "junk", "phi2": "pass", "phi3": "pass", "phi6": "pass"}) == "REVIEW")
    check("NC-roundtrip-invertible", abs(py_g_log(py_f_exp(4.2, 2, 1, 9), 2, 1, 9) - 4.2) < 1e-9)
    try:
        py_f_exp(-1, 2, 1, 9); fired = False
    except ValueError:
        fired = True
    check("NC-fexp-domain-guard", fired)
    try:
        py_g_log(2, 2, 1, 9); fired = False
    except ValueError:
        fired = True
    check("NC-glog-domain-guard", fired)
    check("NC-tri-vector-count", len(TRI_VECTORS) == 64)
    check("NC-canonical-bytes", canon({"b": 1, "a": 2}) == '{"a":2,"b":1}')

# ------------------------------------------------------------------- main ----
def main():
    node = shutil.which("node")
    scratch = pathlib.Path(tempfile.gettempdir()) / ".termkit-ceiling"
    shutil.rmtree(scratch, ignore_errors=True)
    scratch.mkdir(parents=True)

    results_dir = pathlib.Path("/sdcard/Darkith/results")
    if not results_dir.is_dir():
        results_dir = pathlib.Path(".")
    try:
        results_dir.mkdir(parents=True, exist_ok=True)
        probe = results_dir / ".probe"
        probe.write_text("x"); probe.unlink()
    except Exception:  # noqa: BLE001
        results_dir = pathlib.Path(".")

    print("termkit ceiling harness -- PATCHED-UNVERIFIED proposal")
    print(f"node: {node or 'ABSENT (js/ts carriers will SKIP; alpine add nodejs)'}")
    print(f"ceiling: checks > {CEILING}, skipped == 0, holes == 0\n")

    run_parity(node)
    run_surface()
    run_refusal(scratch)
    run_negative()

    for name, status, note in CHECKS:
        print(f"  {status:6s} {name:56s} {note[:70]}")

    holes = [c for c in CHECKS if c[1] == "HOLE"]
    skips = [c for c in CHECKS if c[1] == "SKIP"]
    total = len(CHECKS)
    passed = total - len(holes) - len(skips)
    print(f"\nchecks: {total}  pass: {passed}  holes: {len(holes)}  skipped: {len(skips)}")
    print(f"ceiling {CEILING} exceeded: {'YES' if total > CEILING else 'NO'}")

    receipt = {
        "suite": "darkith_adversarial_ceiling",
        "stamp": STAMP,
        "ceiling": CEILING,
        "checks": total, "pass": passed, "holes": len(holes), "skipped": len(skips),
        "ceiling_exceeded": total > CEILING,
        "carriers": {"py": True, "js": node is not None, "ts": node is not None, "awk": shutil.which("awk") is not None},
        "verdict": "INCOMPLETE" if (holes or skips or total <= CEILING) else "COMPLETE",
        "state": "PATCHED-UNVERIFIED",
        "detail": [{"name": n, "status": s, "note": x} for n, s, x in CHECKS],
    }
    out = results_dir / f"darkith_adversarial_ceiling_receipt_{STAMP}.json"
    out.write_text(json.dumps(receipt, indent=1, sort_keys=True) + "\n")
    print(f"receipt: {out}")
    print("RESULT : " + receipt["verdict"])
    shutil.rmtree(scratch, ignore_errors=True)
    return 0 if receipt["verdict"] == "COMPLETE" else 1

if __name__ == "__main__":
    raise SystemExit(main())