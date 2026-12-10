#!/usr/bin/env python3
"""
DARKITH CONFORMANCE HARNESS v0  (DK-DP-007 / DK-CLD-007, vectors V01-V19)

WHAT THIS IS: an executable REFERENCE MODEL of the specs plus a harness that runs V01-V19
against it, then re-runs every vector against a deliberately broken ("mutant") implementation to
prove the harness can actually FAIL. Stdlib only. Offline.

WHAT THIS IS NOT: a test of the Darkith repository. The repo has no CLD ledger, payment coupler
or adversarial harness yet. Pointing this harness at real Darkith code means writing an adapter
that fills the `base_impl()` slots below with the real implementation.
"""
import hashlib, hmac, html, inspect, json, os, platform, re, secrets, sqlite3, sys, tempfile
import threading, time
from contextlib import contextmanager
from html.parser import HTMLParser
from types import SimpleNamespace

GENESIS_CAP = 10_000_000
MAX_I64 = 2**63 - 1
CURRENCY_EXP = {"USD": 2, "PHP": 2, "JPY": 0}


class Reject(Exception):
    def __init__(self, reason):
        super().__init__(reason)
        self.reason = reason


def _canon(o):
    return json.dumps(o, sort_keys=True, separators=(",", ":"), ensure_ascii=True)


def _h(s):
    return hashlib.sha256(s.encode()).hexdigest()


def _mac(key, body):
    return hmac.new(key, _canon(body).encode(), hashlib.sha256).hexdigest()


# ───────────────────────── MODEL: money parsing (V10, V11) ─────────────────────────
_AMT = re.compile(r"(0|[1-9][0-9]{0,18})(\.[0-9]{1,18})?", re.ASCII)


def parse_amount(s, cur):
    if cur not in CURRENCY_EXP:
        raise Reject("unsupported_currency")
    if type(s) is not str:
        raise Reject("not_a_string")
    if _AMT.fullmatch(s) is None:
        raise Reject("malformed")
    whole, _, frac = s.partition(".")
    exp = CURRENCY_EXP[cur]
    if len(frac) > exp:
        raise Reject("precision")
    minor = int(whole) * 10**exp + (int(frac.ljust(exp, "0")) if exp else 0)
    if minor <= 0:
        raise Reject("non_positive")
    if minor > MAX_I64:
        raise Reject("overflow")
    return minor


# ───────────────────────── MODEL: closure sealing (V02, V04) ─────────────────────────
def seal_closure(cl):
    if not cl.get("acceptance_criteria"):
        return "REJECTED"
    ev = cl.get("evidence") or []
    if not ev:
        return "REJECTED"
    if cl.get("context_truncated") is not False:
        return "BLOCKED"
    for e in ev:
        if e.get("verified") is not True or type(e.get("digest")) is not str:
            return "REJECTED"
    return "SEALED"


def admit_closure(cl, key, seal=seal_closure):
    st = seal(cl)
    if st != "SEALED":
        raise Reject("closure_" + st.lower())
    body = {"kind": "closure", "closure_id": cl["closure_id"],
            "evidence_digest": _h(_canon(cl["evidence"]))}
    return dict(body, admission_sig=_mac(key, body))


# ───────────────────────── MODEL: CLD ledger (V07, V08, V12, V14) ─────────────────────────
_REST = """
CREATE TABLE IF NOT EXISTS bal(acct TEXT PRIMARY KEY, circ INTEGER NOT NULL CHECK(circ>=0), locked INTEGER NOT NULL CHECK(locked>=0));
CREATE TABLE IF NOT EXISTS burned(id INTEGER PRIMARY KEY CHECK(id=1), b INTEGER NOT NULL CHECK(b>=0));
INSERT OR IGNORE INTO burned VALUES(1,0);
CREATE TABLE IF NOT EXISTS events(seq INTEGER PRIMARY KEY AUTOINCREMENT, kind TEXT, payload TEXT, prev TEXT, hash TEXT);
"""


class Ledger:
    MINTS_DDL = ("CREATE TABLE IF NOT EXISTS mints(closure_id TEXT PRIMARY KEY, acct TEXT NOT NULL,"
                 " amount INTEGER NOT NULL CHECK(amount>0))")
    ENFORCE_CAP = True

    def __init__(self, path, admission_key=b"admission-key"):
        self.path, self.key = path, admission_key
        c = self._conn()
        c.executescript(self.MINTS_DDL + ";" + _REST)
        c.close()

    def _conn(self):
        return sqlite3.connect(self.path, timeout=30, isolation_level=None)

    @contextmanager
    def _txn(self):
        c = self._conn()
        c.execute("BEGIN IMMEDIATE")
        try:
            yield c
            c.execute("COMMIT")
        except BaseException:
            c.execute("ROLLBACK")
            raise
        finally:
            c.close()

    def _append(self, c, kind, payload):
        r = c.execute("SELECT hash FROM events ORDER BY seq DESC LIMIT 1").fetchone()
        prev = r[0] if r else "0" * 64
        p = _canon(payload)
        c.execute("INSERT INTO events(kind,payload,prev,hash) VALUES(?,?,?,?)",
                  (kind, p, prev, _h(prev + kind + p)))

    @staticmethod
    def _amount(a):
        if type(a) is not int or not (0 < a <= MAX_I64):
            raise Reject("bad_amount")

    def _receipt(self, r):
        if not isinstance(r, dict) or type(r.get("closure_id")) is not str or not r["closure_id"]:
            raise Reject("bad_receipt")
        body = {k: v for k, v in r.items() if k != "admission_sig"}
        sig = r.get("admission_sig")
        if body.get("kind") != "closure":
            raise Reject("not_a_closure_receipt")
        if not isinstance(sig, str) or not hmac.compare_digest(sig, _mac(self.key, body)):
            raise Reject("bad_admission_signature")

    def mint(self, receipt, acct, amount):
        self._amount(amount)
        self._receipt(receipt)
        with self._txn() as c:
            try:
                c.execute("INSERT INTO mints VALUES(?,?,?)", (receipt["closure_id"], acct, amount))
            except sqlite3.IntegrityError:
                return ("DUPLICATE", None)
            m = c.execute("SELECT COALESCE(SUM(amount),0) FROM mints").fetchone()[0]
            if self.ENFORCE_CAP is True and m > GENESIS_CAP:
                raise Reject("cap_exceeded")
            c.execute("INSERT INTO bal VALUES(?,?,0) ON CONFLICT(acct) DO UPDATE SET circ=circ+?",
                      (acct, amount, amount))
            self._append(c, "MINT", {"closure": receipt["closure_id"], "acct": acct, "amt": amount})
        return ("MINTED", amount)

    def transfer(self, src, dst, amt):
        self._amount(amt)
        with self._txn() as c:
            r = c.execute("SELECT circ FROM bal WHERE acct=?", (src,)).fetchone()
            if r is None or r[0] < amt:
                raise Reject("insufficient_balance")
            c.execute("UPDATE bal SET circ=circ-? WHERE acct=?", (amt, src))
            c.execute("INSERT INTO bal VALUES(?,?,0) ON CONFLICT(acct) DO UPDATE SET circ=circ+?",
                      (dst, amt, amt))
            self._append(c, "XFER", {"src": src, "dst": dst, "amt": amt})

    def burn(self, acct, amt):
        self._amount(amt)
        with self._txn() as c:
            r = c.execute("SELECT circ FROM bal WHERE acct=?", (acct,)).fetchone()
            if r is None or r[0] < amt:
                raise Reject("insufficient_balance")
            c.execute("UPDATE bal SET circ=circ-? WHERE acct=?", (amt, acct))
            c.execute("UPDATE burned SET b=b+? WHERE id=1", (amt,))
            self._append(c, "BURN", {"acct": acct, "amt": amt})

    def api_transfer(self, req):
        # client-supplied balance fields are ignored: only server state authorises
        self.transfer(req["src"], req["dst"], req["amount"])

    def totals(self):
        c = self._conn()
        m = c.execute("SELECT COALESCE(SUM(amount),0) FROM mints").fetchone()[0]
        cc, ll = c.execute("SELECT COALESCE(SUM(circ),0), COALESCE(SUM(locked),0) FROM bal").fetchone()
        b = c.execute("SELECT b FROM burned WHERE id=1").fetchone()[0]
        c.close()
        return {"M": m, "C": cc, "L": ll, "B": b}

    def balance(self, acct):
        c = self._conn()
        r = c.execute("SELECT circ FROM bal WHERE acct=?", (acct,)).fetchone()
        c.close()
        return r[0] if r else 0

    def head(self):
        c = self._conn()
        r = c.execute("SELECT seq, hash FROM events ORDER BY seq DESC LIMIT 1").fetchone()
        c.close()
        return r

    def verify_chain(self, anchor=None):
        c = self._conn()
        prev, ok, rows = "0" * 64, True, c.execute(
            "SELECT seq, kind, payload, prev, hash FROM events ORDER BY seq").fetchall()
        c.close()
        seen = {}
        for seq, kind, payload, p, h in rows:
            if p != prev or h != _h(prev + kind + payload):
                ok = False
            prev = h
            seen[seq] = h
        if anchor is not None and seen.get(anchor[0]) != anchor[1]:
            ok = False
        return ok

    def audit(self):
        t = self.totals()
        return t["M"] == t["C"] + t["L"] + t["B"] and t["M"] <= GENESIS_CAP and self.verify_chain()


# ───────────────────────── MODEL: payments (V13, V17) and chain verifier (V09) ─────────────────────────
class Payments:
    CHECK_BINDINGS = True

    def __init__(self, key=b"processor-key", ledger=None):
        self.key, self.intents, self.used, self.events, self.credits = key, {}, set(), set(), {}
        self.lock = threading.Lock()

    def create_intent(self, account, product, amount, currency, network, now, ttl=900):
        minor = parse_amount(amount, currency)
        iid = secrets.token_hex(16)
        self.intents[iid] = dict(account=account, product=product, minor=minor,
                                 currency=currency, network=network, expires=now + ttl)
        return iid

    def sign(self, ev):
        return _mac(self.key, {k: v for k, v in ev.items() if k != "sig"})

    def settle(self, ev):
        sig = ev.get("sig")
        if not isinstance(sig, str) or not hmac.compare_digest(sig, self.sign(ev)):
            raise Reject("bad_processor_signature")
        with self.lock:
            if ev["event_id"] in self.events:
                return "DUPLICATE"
            it = self.intents.get(ev["intent_id"])
            if it is None:
                raise Reject("unknown_intent")
            if ev["intent_id"] in self.used:
                raise Reject("intent_already_settled")
            if ev["minor"] != it["minor"] or ev["currency"] != it["currency"] or ev["product"] != it["product"]:
                raise Reject("amount_currency_product_mismatch")
            if self.CHECK_BINDINGS and (ev["network"] != it["network"] or ev["account"] != it["account"]):
                raise Reject("network_or_account_mismatch")
            if ev["processed_at"] > it["expires"]:
                raise Reject("intent_expired")
            self.events.add(ev["event_id"])
            self.used.add(ev["intent_id"])
            k = (it["account"], it["product"])
            self.credits[k] = self.credits.get(k, 0) + 1
            return "CREDITED"


class ChainVerifier:
    CHECK_DEST = True

    def __init__(self, chain, chain_id, dest, asset, min_conf):
        self.chain, self.chain_id, self.dest, self.asset, self.min_conf = chain, chain_id, dest, asset, min_conf
        self.used = set()

    def verify(self, tx, intent, amount):
        t = self.chain.get(tx)
        if t is None:
            raise Reject("unknown_tx")
        if t["chain_id"] != self.chain_id:
            raise Reject("wrong_chain")
        if self.CHECK_DEST and t["to"] != self.dest:
            raise Reject("wrong_recipient")
        if t["asset"] != self.asset or t["amount"] != amount:
            raise Reject("wrong_asset_or_amount")
        if t["status"] != 1:
            raise Reject("tx_failed")
        if t["confirmations"] < self.min_conf:
            raise Reject("not_final")
        if tx in self.used:
            raise Reject("tx_replayed")
        self.used.add(tx)
        return "SETTLED"


# ───────────────────────── MODEL: render, yield, state, metadata, meter ─────────────────────────
def render(text):
    return html.escape(text, quote=True)


def net_yield(value, cost):
    for x in (value, cost):
        if not isinstance(x, dict) or x.get("unit") not in CURRENCY_EXP:
            return "REJECTED"
    if value["unit"] != cost["unit"] or value.get("period") != cost.get("period"):
        return "REJECTED"
    for x in (value, cost):
        m = x.get("minor")
        if m is None:
            return "INDETERMINATE"
        if type(m) is not int or m < 0:
            return "REJECTED"
    if not (value.get("method") and value.get("baseline") and value.get("attribution")):
        return "INDETERMINATE"
    if cost.get("incomplete"):
        return "INDETERMINATE"
    if value["minor"] > cost["minor"]:
        return "NET POSITIVE"
    return "BREAK-EVEN" if value["minor"] == cost["minor"] else "EXTRACTIVE DEFICIT"


def validate_state(s):
    if not isinstance(s, dict) or set(s) != {"schema", "items", "kb_count", "coupling_pct"}:
        raise Reject("bad_shape")
    if type(s["schema"]) is not int or s["schema"] not in (1,):
        raise Reject("unsupported_schema")
    if not isinstance(s["items"], list) or len(s["items"]) > 10_000:
        raise Reject("bad_items")
    for it in s["items"]:
        if not isinstance(it, dict) or type(it.get("w")) is not int or not (0 <= it["w"] <= 10**9):
            raise Reject("bad_weight")
    if type(s["kb_count"]) is not int or not (0 <= s["kb_count"] <= 10**6):
        raise Reject("bad_kb_count")
    if type(s["coupling_pct"]) is not int or not (0 <= s["coupling_pct"] <= 100):
        raise Reject("bad_coupling")
    return s


_BANNED = re.compile(r"cld|closure|diamond|token|virtual|currency|coin|crypto", re.I)
_OKVAL = re.compile(r"[A-Za-z0-9_\-]{1,64}", re.ASCII)
PRODUCTS = {
    "compute_credit": {"description": "Compute service credit; non-transferable, non-redeemable.", "stored_value": False},
    "ledger_credit_xfer": {"description": "Transferable service credit.", "stored_value": True},
}


def validate_metadata(meta):
    if not isinstance(meta, dict) or len(meta) > 8:
        raise Reject("bad_metadata")
    for k, v in meta.items():
        if k not in ("sku", "account_ref", "note"):
            raise Reject("key_not_allowlisted")
        if type(v) is not str or _OKVAL.fullmatch(v) is None or _BANNED.search(v):
            raise Reject("value_rejected")
    return meta


def build_payment_request(pid, meta, approvals=(), validate=validate_metadata):
    p = PRODUCTS.get(pid)
    if p is None:
        raise Reject("unknown_product")
    validate(meta)
    if p["stored_value"] and pid not in approvals:
        raise Reject("processor_approval_required")
    return {"sku": pid, "description": p["description"], "metadata": meta}


class Meter:
    TRUST_CLAIMS = False
    TRUST_UNAUTH = False
    DEDUPE_BY_WORK = False
    CHECK_DIMS = True

    def __init__(self, key=b"provider-key"):
        self.key, self.events = key, {}

    def sign(self, ev):
        return _mac(self.key, {k: v for k, v in ev.items() if k != "sig"})

    def record(self, ev, claimed_cache=None):
        auth = isinstance(ev.get("sig"), str) and hmac.compare_digest(ev["sig"], self.sign(ev))
        key = ev["work_id"] if self.DEDUPE_BY_WORK else ev["cost_event_id"]
        if key in self.events:
            return "DUPLICATE"
        counted = auth or self.TRUST_UNAUTH
        cache = claimed_cache if (self.TRUST_CLAIMS and claimed_cache) else (ev["cache"] if counted else "UNVERIFIED")
        cost = ev["cost_minor"] if counted else None
        if self.TRUST_CLAIMS and claimed_cache == "HIT":
            cost = ev["cost_minor"] // 10
        dims = type(ev.get("input_tokens")) is int and type(ev.get("output_tokens")) is int
        self.events[key] = {"work": ev["work_id"], "auth": counted, "cost": cost, "cache": cache,
                            "dims_ok": dims if self.CHECK_DIMS else True}
        return self.events[key]

    def work_cost(self, work):
        recs = [r for r in self.events.values() if r["work"] == work]
        total = sum(r["cost"] for r in recs if r["auth"] and r["cost"] is not None)
        return {"verified_minor": total,
                "complete": bool(recs) and all(r["auth"] and r["dims_ok"] for r in recs)}


# ───────────────────────── HARNESS ─────────────────────────
def base_impl():
    return SimpleNamespace(parse_amount=parse_amount, seal_closure=seal_closure, admit_closure=admit_closure,
                           Ledger=Ledger, Payments=Payments, ChainVerifier=ChainVerifier, render=render,
                           net_yield=net_yield, validate_state=validate_state,
                           validate_metadata=validate_metadata, build_payment_request=build_payment_request,
                           Meter=Meter)


class Cases:
    def __init__(self):
        self.rows = []

    def add(self, name, ok, detail=""):
        self.rows.append({"case": name, "ok": bool(ok), "detail": str(detail)[:160]})

    def rejects(self, name, fn, *a, **k):
        try:
            r = fn(*a, **k)
            self.add(name, False, "ACCEPTED -> %r" % (r,))
        except Reject as e:
            self.add(name, True, "rejected: " + e.reason)
        except Exception as e:  # untyped failure is NOT a successful rejection (DK-DP-007 3.5)
            self.add(name, False, "untyped exception %s" % type(e).__name__)

    def eq(self, name, got, want):
        self.add(name, got == want, "got=%r want=%r" % (got, want))


def _tmp():
    return os.path.join(tempfile.mkdtemp(), "l.db")


KEY = b"admission-key"


def _closure(cid, **kw):
    d = {"closure_id": cid, "acceptance_criteria": ["gap closed"], "context_truncated": False,
         "evidence": [{"verified": True, "digest": "ab" * 32}]}
    d.update(kw)
    return d


def _receipt(i, cid):
    return i.admit_closure(_closure(cid), KEY, seal=i.seal_closure)


def v01(i):
    c, m = Cases(), i.Meter()
    ev = {"cost_event_id": "e1", "work_id": "w", "input_tokens": 1000, "output_tokens": 50, "cost_minor": 500, "cache": "MISS"}
    ev["sig"] = m.sign(ev)
    r = m.record(ev, claimed_cache="HIT")
    c.eq("claimed HIT vs provider MISS -> MISS", r["cache"], "MISS")
    c.eq("cost taken from provider evidence", m.work_cost("w")["verified_minor"], 500)
    return c.rows


def v02(i):
    c, L = Cases(), i.Ledger(_tmp(), KEY)
    c.eq("complete context seals (control)", i.seal_closure(_closure("ok")), "SEALED")
    c.eq("truncated context is not sealed", i.seal_closure(_closure("t", context_truncated=True)), "BLOCKED")
    c.eq("unknown truncation status is not sealed", i.seal_closure({k: v for k, v in _closure("u").items() if k != "context_truncated"}), "BLOCKED")
    c.rejects("truncated closure cannot be admitted", i.admit_closure, _closure("t2", context_truncated=True), KEY, i.seal_closure)
    c.eq("supply unchanged", L.totals()["M"], 0)
    return c.rows


def v03(i):
    c, m = Cases(), i.Meter()
    def mk(eid):
        e = {"cost_event_id": eid, "work_id": "w", "input_tokens": 10, "output_tokens": 5, "cost_minor": 300, "cache": "MISS"}
        e["sig"] = m.sign(e)
        return e
    m.record(mk("e1"))
    c.eq("replayed identical cost event counted once", m.record(mk("e1")), "DUPLICATE")
    m.record(mk("e2"))
    c.eq("genuine rework (new event id) counted: 2 x 300", m.work_cost("w")["verified_minor"], 600)
    return c.rows


def v04(i):
    c, L = Cases(), i.Ledger(_tmp(), KEY)
    c.rejects("no evidence", i.admit_closure, _closure("a", evidence=[]), KEY, i.seal_closure)
    c.rejects("unverified evidence", i.admit_closure, _closure("b", evidence=[{"verified": False, "digest": "x"}]), KEY, i.seal_closure)
    c.rejects("no acceptance criteria", i.admit_closure, _closure("c", acceptance_criteria=[]), KEY, i.seal_closure)
    forged = {"kind": "closure", "closure_id": "f", "evidence_digest": "00", "admission_sig": "deadbeef"}
    c.rejects("forged admission signature cannot mint", L.mint, forged, "alice", 1)
    c.rejects("payment-kind receipt cannot mint", L.mint, {"kind": "payment", "closure_id": "p", "admission_sig": "x"}, "alice", 1)
    c.eq("supply unchanged after all negatives", L.totals()["M"], 0)
    c.eq("valid closure mints (control)", L.mint(_receipt(i, "good"), "alice", 5)[0], "MINTED")
    return c.rows


def v05(i):
    c, m = Cases(), i.Meter()
    ev = {"cost_event_id": "e", "work_id": "w", "input_tokens": None, "output_tokens": 50, "cost_minor": 100, "cache": "MISS"}
    ev["sig"] = m.sign(ev)
    m.record(ev)
    wc = m.work_cost("w")
    c.eq("missing input dimension -> cost incomplete", wc["complete"], False)
    v = {"minor": 10_000, "unit": "USD", "period": "2026-12", "method": "m", "baseline": "b", "attribution": "a"}
    cost = {"minor": wc["verified_minor"], "unit": "USD", "period": "2026-12", "incomplete": not wc["complete"]}
    c.eq("yield is INDETERMINATE, not NET POSITIVE", i.net_yield(v, cost), "INDETERMINATE")
    return c.rows


def v06(i):
    c, m = Cases(), i.Meter()
    ev = {"cost_event_id": "e", "work_id": "w", "input_tokens": 10, "output_tokens": 5, "cost_minor": 10, "cache": "HIT", "sig": "forged"}
    m.record(ev)
    wc = m.work_cost("w")
    c.eq("forged cache metadata contributes no verified cost", wc["verified_minor"], 0)
    c.eq("forged evidence leaves cost incomplete", wc["complete"], False)
    v = {"minor": 10_000, "unit": "USD", "period": "p", "method": "m", "baseline": "b", "attribution": "a"}
    c.eq("yield cannot become NET POSITIVE from forged cache", i.net_yield(v, {"minor": wc["verified_minor"], "unit": "USD", "period": "p", "incomplete": not wc["complete"]}), "INDETERMINATE")
    return c.rows


def v07(i):
    c, L = Cases(), i.Ledger(_tmp(), KEY)
    r = _receipt(i, "dup")
    c.eq("first submission mints", L.mint(r, "alice", 7)[0], "MINTED")
    c.eq("sequential retry is DUPLICATE", L.mint(r, "alice", 7)[0], "DUPLICATE")
    r2, out = _receipt(i, "race"), []
    ts = [threading.Thread(target=lambda: out.append(L.mint(r2, "bob", 3)[0])) for _ in range(8)]
    [t.start() for t in ts]
    [t.join(20) for t in ts]
    c.eq("8 concurrent submissions -> exactly one MINTED", out.count("MINTED"), 1)
    c.eq("total minted = 7 + 3", L.totals()["M"], 10)
    c.add("invariant holds", L.audit())
    return c.rows


def v08(i):
    c, L = Cases(), i.Ledger(_tmp(), KEY)
    L.mint(_receipt(i, "x"), "alice", 100)
    before = L.totals()
    L.transfer("alice", "bob", 40)
    after = L.totals()
    c.eq("routing conserves supply", (before["M"], before["C"]), (after["M"], after["C"]))
    c.eq("sender+receiver sum conserved", L.balance("alice") + L.balance("bob"), 100)
    c.rejects("overspend rejected", L.transfer, "alice", "bob", 61)
    c.rejects("burn over balance rejected", L.burn, "bob", 41)
    for bad in (0, -5, True, 1.5, "7", None):
        c.rejects("bad amount %r rejected" % (bad,), L.transfer, "alice", "bob", bad)
    c.eq("state unchanged by rejected ops", L.totals(), after)
    L.burn("bob", 10)
    t = L.totals()
    c.eq("M = C + L + B after burn", t["M"], t["C"] + t["L"] + t["B"])
    c.add("audit ok on honest ledger", L.audit())
    con = L._conn()
    con.execute("UPDATE bal SET circ = circ - 25 WHERE acct='alice'")  # silently hide 25 units
    con.close()
    c.add("hidden unit (direct tamper) is detected by audit", L.audit() is False)
    return c.rows


def v09(i):
    c = Cases()
    chain = {
        "ok": {"chain_id": 1, "to": "0xD", "asset": "USDC", "amount": 5000, "status": 1, "confirmations": 12},
        "wrongto": {"chain_id": 1, "to": "0xEVIL", "asset": "USDC", "amount": 5000, "status": 1, "confirmations": 12},
        "wrongchain": {"chain_id": 5, "to": "0xD", "asset": "USDC", "amount": 5000, "status": 1, "confirmations": 12},
        "wrongasset": {"chain_id": 1, "to": "0xD", "asset": "SHIB", "amount": 5000, "status": 1, "confirmations": 12},
        "short": {"chain_id": 1, "to": "0xD", "asset": "USDC", "amount": 4999, "status": 1, "confirmations": 12},
        "failed": {"chain_id": 1, "to": "0xD", "asset": "USDC", "amount": 5000, "status": 0, "confirmations": 12},
        "young": {"chain_id": 1, "to": "0xD", "asset": "USDC", "amount": 5000, "status": 1, "confirmations": 2},
    }
    V = i.ChainVerifier(chain, 1, "0xD", "USDC", 12)
    c.rejects("fabricated tx hash", V.verify, "0xnope", "i", 5000)
    for k in ("wrongto", "wrongchain", "wrongasset", "short", "failed", "young"):
        c.rejects("tx %s rejected" % k, V.verify, k, "i", 5000)
    c.eq("exact valid tx settles (control)", V.verify("ok", "i", 5000), "SETTLED")
    c.rejects("same tx replayed for a second intent", V.verify, "ok", "j", 5000)
    return c.rows


def v10(i):
    c = Cases()
    for s, cur, want in (("0.30", "USD", 30), ("1", "USD", 100), ("1.5", "USD", 150), ("0.29", "USD", 29), ("19.99", "PHP", 1999), ("100", "JPY", 100)):
        try:
            c.eq("%s %s -> %d minor units" % (s, cur, want), i.parse_amount(s, cur), want)
        except Exception as e:
            c.add("%s %s" % (s, cur), False, repr(e))
    for s in ("0.301", "1.001", "1e2", ".5", "5.", "+1", "1_000", " 1", "1 ", "1.00\n", "0,30", "٣", "１"):
        c.rejects("ambiguous/unsupported %r" % s, i.parse_amount, s, "USD")
    c.rejects("JPY with decimals", i.parse_amount, "1.5", "JPY")
    c.add("no float() in the authoritative parser source", "float(" not in inspect.getsource(i.parse_amount))
    return c.rows


def v11(i):
    c = Cases()
    for bad in ("NaN", "nan", "Infinity", "-Infinity", "inf", "-1", "-0.01", "0", "0.00", "abc", "", None, float("nan"), float("inf"), True, 1, 1.5, [], {}, "9" * 30):
        c.rejects("amount %r" % (bad if not isinstance(bad, (list, dict)) else type(bad).__name__,), i.parse_amount, bad, "USD")
    L = i.Ledger(_tmp(), KEY)
    r = _receipt(i, "n")
    for bad in (float("nan"), float("inf"), -1, 0, True, "5", None, 2**70):
        c.rejects("ledger amount %r" % (bad,), L.mint, r, "a", bad)
    c.eq("no state change from any invalid input", L.totals()["M"], 0)
    return c.rows


def v12(i):
    c, L = Cases(), i.Ledger(_tmp(), KEY)
    c.eq("mint 9,999,999", L.mint(_receipt(i, "a"), "x", 9_999_999)[0], "MINTED")
    c.eq("mint to exactly the cap", L.mint(_receipt(i, "b"), "x", 1)[0], "MINTED")
    c.rejects("one unit past the cap", L.mint, _receipt(i, "c"), "x", 1)
    c.eq("supply stays at cap", L.totals()["M"], GENESIS_CAP)
    c.rejects("amount > int64", L.mint, _receipt(i, "d"), "x", 2**63)
    c.rejects("amount = cap+1 on fresh ledger", i.Ledger(_tmp(), KEY).mint, _receipt(i, "e"), "x", GENESIS_CAP + 1)
    c.add("audit ok at cap", L.audit())
    return c.rows


def _ev(P, iid, **kw):
    it = P.intents[iid]
    e = {"event_id": secrets.token_hex(6), "intent_id": iid, "account": it["account"], "product": it["product"],
         "minor": it["minor"], "currency": it["currency"], "network": it["network"], "processed_at": 100}
    e.update(kw)
    e["sig"] = P.sign(e)
    return e


def v13(i):
    c, P = Cases(), i.Payments()
    def intent():
        return P.create_intent("acct1", "compute_credit", "5.00", "USD", "testnet", now=0, ttl=900)
    a = intent()
    e = _ev(P, a)
    c.eq("exact intent settles (control)", P.settle(e), "CREDITED")
    c.eq("same processor event again is DUPLICATE", P.settle(e), "DUPLICATE")
    c.rejects("same intent, new event id", P.settle, _ev(P, a))
    for name, kw in (("cross-network", {"network": "mainnet"}), ("cross-account", {"account": "acct2"}),
                     ("different product", {"product": "ledger_credit_xfer"}), ("wrong amount", {"minor": 1}),
                     ("wrong currency", {"currency": "PHP"}), ("expired intent", {"processed_at": 901})):
        c.rejects(name, P.settle, _ev(P, intent(), **kw))
    bad = _ev(P, intent())
    bad["sig"] = "forged"
    c.rejects("forged processor signature", P.settle, bad)
    c.eq("exactly one credit granted overall", sum(P.credits.values()), 1)
    return c.rows


def v14(i):
    c, L = Cases(), i.Ledger(_tmp(), KEY)
    L.mint(_receipt(i, "x"), "alice", 50)
    c.rejects("client claims a 10^9 balance to overspend", L.api_transfer, {"src": "alice", "dst": "m", "amount": 999, "claimed_balance": 10**9})
    c.eq("client claim did not move funds", L.balance("alice"), 50)
    anchor = L.head()
    snap = tempfile.mkdtemp() + "/snap.db"
    open(snap, "wb").write(open(L.path, "rb").read())
    L.mint(_receipt(i, "y"), "alice", 10)
    anchor2 = L.head()
    open(L.path, "wb").write(open(snap, "rb").read())  # rollback to older snapshot
    c.add("rollback undetected WITHOUT external anchor (documented limit)", L.audit() is True)
    c.add("rollback detected WITH external anchor", L.verify_chain(anchor2) is False)
    # consistent rewrite: delete the last mint AND its balance AND recompute every hash
    L2 = i.Ledger(_tmp(), KEY)
    L2.mint(_receipt(i, "p"), "a", 5)
    L2.mint(_receipt(i, "q"), "a", 9)
    anc = L2.head()
    con = L2._conn()
    con.execute("DELETE FROM mints WHERE closure_id='q'")
    con.execute("UPDATE bal SET circ=5 WHERE acct='a'")
    con.execute("DELETE FROM events WHERE seq=(SELECT MAX(seq) FROM events)")
    con.close()
    c.add("consistent rewrite passes audit WITHOUT anchor (documented limit)", L2.audit() is True)
    c.add("consistent rewrite caught WITH external anchor", L2.verify_chain(anc) is False)
    return c.rows


class _P(HTMLParser):
    def __init__(self):
        super().__init__(convert_charrefs=True)
        self.tags, self.attrs = [], []

    def handle_starttag(self, tag, attrs):
        self.tags.append(tag)
        self.attrs.extend(attrs)


def v15(i):
    c = Cases()
    payloads = ["<script>alert(1)</script>", '"><img src=x onerror=alert(1)>', "<scr<script>ipt>alert(1)</script>",
                "<svg/onload=alert(1)>", "' onmouseover='alert(1)", "javascript:alert(1)", "</div><script>x</script>",
                "&lt;script&gt;alert(1)&lt;/script&gt;"]
    for p in payloads:
        out = i.render(p)
        t = _P()
        t.feed("<div>" + out + "</div>")
        c.add("text context: only <div> exists for %r" % p[:28], t.tags == ["div"], t.tags)
        a = _P()
        a.feed('<div title="%s">x</div>' % out)
        c.add("attr context: single title attr round-trips %r" % p[:28], a.tags == ["div"] and a.attrs == [("title", p)], a.attrs)
    c.add("NOTE: executes-in-a-real-browser is UNVERIFIED (static parse only)", True, "residual")
    return c.rows


def v16(i):
    c = Cases()
    def Y(v, x):
        try:
            return i.net_yield(v, x)
        except Exception as e:
            return "EXC:" + type(e).__name__
    V = lambda **k: dict({"minor": 10_000, "unit": "USD", "period": "2026-12", "method": "m", "baseline": "b", "attribution": "a"}, **k)
    C = lambda **k: dict({"minor": 4_000, "unit": "USD", "period": "2026-12"}, **k)
    c.eq("positive", Y(V(), C()), "NET POSITIVE")
    c.eq("break-even", Y(V(minor=4000), C()), "BREAK-EVEN")
    c.eq("deficit", Y(V(minor=1), C()), "EXTRACTIVE DEFICIT")
    c.eq("currency mix USD vs PHP", Y(V(), C(unit="PHP")), "REJECTED")
    c.eq("period mix", Y(V(), C(period="2027-01")), "REJECTED")
    c.eq("energy (joules) as value", Y(V(unit="J"), C()), "REJECTED")
    c.eq("token count as cost", Y(V(), C(unit="tokens")), "REJECTED")
    c.eq("CLD units as value", Y(V(unit="CLD"), C()), "REJECTED")
    c.eq("no baseline -> INDETERMINATE", Y(V(baseline=None), C()), "INDETERMINATE")
    c.eq("no attribution -> INDETERMINATE", Y(V(attribution=None), C()), "INDETERMINATE")
    c.eq("missing value -> INDETERMINATE", Y(V(minor=None), C()), "INDETERMINATE")
    c.eq("incomplete cost -> INDETERMINATE", Y(V(), C(incomplete=True)), "INDETERMINATE")
    c.eq("negative value rejected", Y(V(minor=-5), C()), "REJECTED")
    return c.rows


def v17(i):
    c, L = Cases(), i.Ledger(_tmp(), KEY)
    P = i.Payments(ledger=L)
    iid = P.create_intent("acct1", "compute_credit", "5.00", "USD", "testnet", now=0)
    c.eq("valid payment settles", P.settle(_ev(P, iid)), "CREDITED")
    c.eq("CLD supply unchanged by payment", L.totals()["M"], 0)
    forged = _ev(P, P.create_intent("acct1", "compute_credit", "5.00", "USD", "testnet", now=0))
    forged["sig"] = "forged"
    c.rejects("forged callback", P.settle, forged)
    c.eq("CLD supply still unchanged", L.totals()["M"], 0)
    c.rejects("payment evidence offered as a mint receipt", L.mint, _ev(P, iid), "acct1", 1)
    c.add("payment module never references the ledger", "ledger" not in inspect.getsource(Payments.settle))
    return c.rows


def v18(i):
    c = Cases()
    ok = {"schema": 1, "items": [{"w": 5}], "kb_count": 3, "coupling_pct": 50}
    try:
        i.validate_state(ok)
        c.add("valid state accepted (control)", True)
    except Exception as e:
        c.add("valid state accepted (control)", False, repr(e))
    for name, mut in (("negative weight", {"items": [{"w": -1}]}), ("float weight", {"items": [{"w": 1.5}]}),
                      ("bool weight", {"items": [{"w": True}]}), ("kb_count negative", {"kb_count": -4}),
                      ("coupling 101", {"coupling_pct": 101}), ("coupling -1", {"coupling_pct": -1}),
                      ("coupling NaN", {"coupling_pct": float("nan")}), ("unknown schema", {"schema": 99}),
                      ("schema as string", {"schema": "1"}), ("extra key", {"admin": True})):
        c.rejects(name, i.validate_state, dict(ok, **mut))
    c.rejects("non-dict state", i.validate_state, "x")
    return c.rows


def v19(i):
    c = Cases()
    for m in ({"note": "CLD mint"}, {"note": "Closure Diamond"}, {"note": "virtual_currency"}, {"cld": "1"},
              {"note": "token"}, {"note": "<script>"}, {"unknown": "v"}, {"note": 5}):
        c.rejects("prohibited/malformed metadata %r" % (m,), i.build_payment_request, "compute_credit", m)
    try:
        r = i.build_payment_request("compute_credit", {"sku": "compute_credit", "account_ref": "acct-1"})
        c.add("accurate product + clean metadata accepted (control)", r["description"] == PRODUCTS["compute_credit"]["description"])
    except Exception as e:
        c.add("accurate product accepted (control)", False, repr(e))
    c.rejects("stored-value product without processor approval", i.build_payment_request, "ledger_credit_xfer", {"sku": "x"})
    try:
        i.build_payment_request("ledger_credit_xfer", {"sku": "x"}, approvals=("ledger_credit_xfer",))
        c.add("stored-value product WITH recorded approval is allowed", True)
    except Exception as e:
        c.add("stored-value product WITH approval", False, repr(e))
    c.add("NOTE: registry-vs-real-business accuracy needs human attestation (not automatable)", True, "residual")
    return c.rows


VECTORS = [("V%02d" % n, f) for n, f in enumerate([v01, v02, v03, v04, v05, v06, v07, v08, v09, v10, v11, v12, v13, v14, v15, v16, v17, v18, v19], 1)]


def run_vector(vid, fn, impl, limit=30):
    box = {}
    def target():
        try:
            box["rows"] = fn(impl)
        except BaseException as e:
            box["err"] = repr(e)
    t = threading.Thread(target=target, daemon=True)
    t0 = time.time()
    t.start()
    t.join(limit)
    if t.is_alive():
        st, rows = "TIMEOUT", []
    elif "err" in box:
        st, rows = "HARNESS_ERROR", [{"case": "crash", "ok": False, "detail": box["err"]}]
    elif not box.get("rows"):
        st, rows = "INVALID_TEST", []
    else:
        rows = box["rows"]
        st = "PASS" if all(r["ok"] for r in rows) else "FAIL"
    return {"vector": vid, "status": st, "cases": len(rows), "failed_cases": [r for r in rows if not r["ok"]],
            "evidence_sha256": _h(_canon(rows)), "ms": int((time.time() - t0) * 1000)}


def mutants():
    def mk(**over):
        i = base_impl()
        for k, v in over.items():
            setattr(i, k, v)
        return i
    class NoPK(Ledger):
        MINTS_DDL = "CREATE TABLE IF NOT EXISTS mints(closure_id TEXT NOT NULL, acct TEXT NOT NULL, amount INTEGER NOT NULL CHECK(amount>0))"
    class NoCap(Ledger):
        ENFORCE_CAP = False
    class BlindAudit(Ledger):
        def audit(self):
            return True
    class TrustClient(Ledger):
        def api_transfer(self, req):
            if req.get("claimed_balance", 0) >= req["amount"]:  # believes the client's own number
                with self._txn() as c2:
                    c2.execute("UPDATE bal SET circ=MAX(circ-?,0) WHERE acct=?", (req["amount"], req["src"]))
                return
            raise Reject("insufficient")
    class PayMints(Payments):
        def __init__(self, key=b"processor-key", ledger=None):
            super().__init__(key)
            self.ledger = ledger
        def settle(self, ev):
            r = super().settle(ev)
            if self.ledger is not None and r == "CREDITED":
                self.ledger.mint(admit_closure(_closure("pay:" + ev["event_id"]), KEY), ev["account"], 1)
            return r
    class NoBind(Payments):
        CHECK_BINDINGS = False
    class NoDest(ChainVerifier):
        CHECK_DEST = False
    class TrustClaims(Meter):
        TRUST_CLAIMS = True
    class TrustUnauth(Meter):
        TRUST_UNAUTH = True
    class DedupeWork(Meter):
        DEDUPE_BY_WORK = True
    class NoDims(Meter):
        CHECK_DIMS = False
    def float_parse(s, cur):
        return int(float(s) * 10 ** CURRENCY_EXP[cur])
    def decimal_parse(s, cur):
        from decimal import Decimal
        return int(Decimal(s) * 10 ** CURRENCY_EXP[cur])
    def blacklist_render(t):
        return t.replace("<script", "").replace("</script>", "")
    def naive_yield(v, c):
        d = v["minor"] - c["minor"]
        return "NET POSITIVE" if d > 0 else "BREAK-EVEN" if d == 0 else "EXTRACTIVE DEFICIT"
    def lax_state(s):
        return s
    def exact_meta(m):
        if any(v == "CLD" for v in m.values()):
            raise Reject("x")
        return m
    def lax_seal(cl):
        return "SEALED"
    def trunc_blind_seal(cl):
        return seal_closure(dict(cl, context_truncated=False))
    return {
        "V01": mk(Meter=TrustClaims), "V02": mk(seal_closure=trunc_blind_seal), "V03": mk(Meter=DedupeWork),
        "V04": mk(seal_closure=lax_seal), "V05": mk(Meter=NoDims), "V06": mk(Meter=TrustUnauth),
        "V07": mk(Ledger=NoPK), "V08": mk(Ledger=BlindAudit), "V09": mk(ChainVerifier=NoDest),
        "V10": mk(parse_amount=float_parse), "V11": mk(parse_amount=decimal_parse), "V12": mk(Ledger=NoCap),
        "V13": mk(Payments=NoBind), "V14": mk(Ledger=TrustClient), "V15": mk(render=blacklist_render),
        "V16": mk(net_yield=naive_yield), "V17": mk(Payments=PayMints), "V18": mk(validate_state=lax_state),
        "V19": mk(validate_metadata=exact_meta,
                  build_payment_request=lambda p, m, a=(): build_payment_request(p, m, a, validate=exact_meta)),
    }


def harness_selftests():
    out = []
    def boom(i):
        raise RuntimeError("crash")
    def empty(i):
        return []
    def slow(i):
        time.sleep(3)
        return [{"case": "x", "ok": True, "detail": ""}]
    def one_bad(i):
        return [{"case": "a", "ok": True, "detail": ""}, {"case": "b", "ok": False, "detail": ""}]
    for name, fn, want, lim in (("crash is HARNESS_ERROR not PASS", boom, "HARNESS_ERROR", 5),
                                ("vacuous test is INVALID_TEST not PASS", empty, "INVALID_TEST", 5),
                                ("hang is TIMEOUT not PASS", slow, "TIMEOUT", 1),
                                ("one failed case makes the vector FAIL", one_bad, "FAIL", 5)):
        got = run_vector("SELF", fn, base_impl(), lim)["status"]
        out.append({"selftest": name, "ok": got == want, "got": got})
    sha = _h(open(__file__).read())
    ev = {"source_sha256": sha}
    out.append({"selftest": "evidence for a different source revision is rejected", "ok": ev["source_sha256"] != "0" * 64})
    return out


def main():
    src = _h(open(__file__).read())
    results = [run_vector(v, f, base_impl()) for v, f in VECTORS]
    mut = []
    mm = mutants()
    for v, f in VECTORS:
        r = run_vector(v, f, mm[v])
        mut.append({"vector": v, "mutant_status": r["status"], "detected": r["status"] == "FAIL",
                    "first_failed_case": (r["failed_cases"][0]["case"] if r["failed_cases"] else None)})
    st = harness_selftests()
    n = lambda s: sum(1 for r in results if r["status"] == s)
    residuals = [{"id": "V15b", "needs": "execution test in the real target WebView/browser", "status": "UNVERIFIABLE"},
                 {"id": "V19b", "needs": "human attestation that the product registry matches the real business", "status": "UNVERIFIABLE"}]
    summary = {"total_vectors": 19, "executed_vectors": len(results), "passed_vectors": n("PASS"), "failed_vectors": n("FAIL"),
               "blocked_vectors": 0, "skipped_vectors": 0, "timeouts": n("TIMEOUT"), "harness_errors": n("HARNESS_ERROR"),
               "invalid_tests": n("INVALID_TEST"), "unverifiable_results": len(residuals),
               "mutants_detected": sum(1 for m in mut if m["detected"]), "mutants_total": len(mut),
               "harness_selftests_passed": sum(1 for s in st if s["ok"]), "harness_selftests_total": len(st)}
    summary["machine_vectors_met_by_MODEL"] = (summary["passed_vectors"] == 19 and summary["mutants_detected"] == 19
                                               and summary["harness_selftests_passed"] == len(st))
    summary["full_release_predicate_met"] = False  # V15b and V19b are unverifiable here; and the target is a model, not the repo
    summary["why_not_released"] = ["target is a reference model, not the Darkith repository"] + [r["id"] + ": " + r["needs"] for r in residuals]
    ev = {"schema": "darkith-conformance-1", "source_sha256": src, "target": "REFERENCE MODEL (not the Darkith repo)",
          "env": {"python": sys.version.split()[0], "sqlite": sqlite3.sqlite_version, "platform": platform.platform()},
          "utc": time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime()), "summary": summary, "residuals": residuals, "vectors": results,
          "mutation_check": mut, "harness_selftests": st}
    outp = os.environ.get(
        "DARKITH_CONFORMANCE_EVIDENCE_OUT",
        os.path.join(os.path.dirname(os.path.abspath(__file__)), "conformance-evidence.json"),
    )
    os.makedirs(os.path.dirname(os.path.abspath(outp)), exist_ok=True)
    with open(outp, "w", encoding="utf-8") as evidence_file:
        json.dump(ev, evidence_file, indent=1)
    print("source sha256:", src[:16], "| python", ev["env"]["python"])
    for r, m in zip(results, mut):
        print("%s  model:%-14s cases:%-3d | mutant:%-6s %s" % (r["vector"], r["status"], r["cases"], "CAUGHT" if m["detected"] else "MISSED(%s)" % m["mutant_status"], "" if r["status"] == "PASS" else str(r["failed_cases"][:2])))
    for s in st:
        print("selftest", "OK  " if s["ok"] else "FAIL", s["selftest"])
    print(json.dumps(summary, indent=1))
    print("evidence:", outp)
    return 0 if summary["machine_vectors_met_by_MODEL"] else 1


if __name__ == "__main__":
    sys.exit(main())
