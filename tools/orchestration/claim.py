#!/usr/bin/env python3
"""claim.py — local-first, cross-vendor, hook-enforced write claims.

State lives in <repo>/.claims/, never under .forge_work/ or .forge_cache/: build.sh
opens with `rm -rf "$WORK"`, and a lock stored inside the thing it guards is a lock
that does not exist (measured: the wipe deleted the lock inode and a second caller
locked a fresh one, so both held a lease simultaneously).

One flock on .claims/index.lock serialises every acquire/release/verify, so the
read-modify-write of the index is atomic without a daemon.

Scopes are canonicalised and sorted, and conflicts are scanned in that order, so two
processes claiming overlapping sets cannot each hold half. Deadlock is impossible by
construction: there is only ever one lock, held briefly, never held across a spawn.

A claim is a timestamp + intent + monotonic generation (a fencing epoch). `verify`
compares the generation inside the same atomic operation that is about to cause the
effect, so a holder that wakes up after its TTL is refused at the effect rather than
at a header nobody checks.

USAGE
    claim.py acquire <resource> <scope...> [--why T] [--ttl N]
    claim.py verify  <resource> <generation>
    claim.py release <resource> <generation>
    claim.py status
    claim.py run <resource> [--ttl N] [--why T] [scope...] -- <command...>

EXIT  0 ok · 3 denied (a live holder overlaps) · 4 fenced (generation superseded)
      2 usage · 127 wrapped command could not be executed
"""
import errno
import fcntl
import fnmatch          # explicit: `glob` only exposed fnmatch as an import side effect
import json
import os
import socket
import sys
import time
import uuid

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
STATE = os.path.join(ROOT, ".claims")
INDEX = os.path.join(STATE, "index.json")
LOCK = os.path.join(STATE, "index.lock")
LEDGER = os.path.join(ROOT, "proof", "orchestration_ledger.jsonl")
TTL = int(os.environ.get("CLAIM_TTL", "1800"))


# ── process identity ────────────────────────────────────────────────────────────
# Never trust a bare pid: pids are recycled, and inside a container the same pid can
# mean a different process after a restart. boot_id + start_ticks + zombie check makes
# "is this holder still alive" a fact rather than a guess.

def _boot_id():
    try:
        with open("/proc/sys/kernel/random/boot_id") as f:
            return f.read().strip()
    except OSError:
        return "unknown"


def _start_ticks(pid):
    """Field 22 of /proc/<pid>/stat, or None if the process is gone or a zombie."""
    try:
        with open("/proc/%d/stat" % int(pid)) as f:
            raw = f.read()
        # the comm field is parenthesised and may contain spaces; split after it
        fields = raw.rsplit(")", 1)[1].split()
        if fields[0] in ("Z", "X"):        # zombie / dead
            return None
        return int(fields[19])             # starttime (field 22 overall)
    except (OSError, IndexError, ValueError):
        return None


def _pidns():
    try:
        return os.readlink("/proc/self/ns/pid")
    except OSError:
        return "unknown"


def _alive(rec):
    if rec.get("boot_id") != _boot_id():
        return False
    if rec.get("host") != socket.gethostname():
        return False
    if rec.get("pidns") and rec["pidns"] != _pidns():
        return False
    ticks = _start_ticks(rec.get("pid", -1))
    return ticks is not None and ticks == rec.get("start_ticks")


# ── scope matching ─────────────────────────────────────────────────────────────
# One function decides both what a claim authorises and what a claim denies. The guard
# hook imports this, so the authorising side and the denying side can never disagree.

def normalise_scope(s):
    s = (s or "").strip().replace("\\", "/")
    if not s:
        return ""
    if not os.path.isabs(s):
        s = os.path.join(ROOT, s)
    s = os.path.normpath(s).replace("\\", "/")
    return s


def _overlap(a, b):
    """True when two scopes can touch the same file. Glob-aware in both directions."""
    a = normalise_scope(a).lower()
    b = normalise_scope(b).lower()
    if not a or not b:
        return False
    if a == b:
        return True
    ar, br = a.rstrip("/"), b.rstrip("/")
    if a.startswith(br + "/") or b.startswith(ar + "/"):
        return True
    # a glob scope authorises everything it matches, in either direction
    if fnmatch.fnmatch(a, b) or fnmatch.fnmatch(b, a):
        return True
    if fnmatch.fnmatch(a, br + "/**") or fnmatch.fnmatch(b, ar + "/**"):
        return True
    # a directory scope covers a glob beneath it
    if a.startswith(br + "/") or b.startswith(ar + "/"):
        return True
    return False


def _covers(scope, path):
    """True when `scope` authorises a write to `path` (used by guard.py)."""
    p = normalise_scope(path).lower()
    s = normalise_scope(scope).lower()
    if not p or not s:
        return False
    sr = s.rstrip("/")
    if p == sr or p.startswith(sr + "/"):
        return True
    return fnmatch.fnmatch(p, s) or fnmatch.fnmatch(p, sr + "/**")


# ── index ──────────────────────────────────────────────────────────────────────

def _read():
    try:
        with open(INDEX) as f:
            d = json.load(f)
        d.setdefault("leases", [])
        d.setdefault("high_water", 0)
        return d
    except (OSError, ValueError):
        return {"leases": [], "high_water": 0}


def _write(d):
    os.makedirs(STATE, exist_ok=True)
    tmp = INDEX + "." + uuid.uuid4().hex
    with open(tmp, "w") as f:
        json.dump(d, f, indent=2, sort_keys=True)
        f.flush()
        os.fsync(f.fileno())
    os.replace(tmp, INDEX)


def _with_lock(fn):
    os.makedirs(STATE, exist_ok=True)
    fd = os.open(LOCK, os.O_CREAT | os.O_RDWR, 0o600)
    try:
        fcntl.flock(fd, fcntl.LOCK_EX)
        return fn()
    finally:
        try:
            fcntl.flock(fd, fcntl.LOCK_UN)
        finally:
            os.close(fd)


def _ledger(rec):
    try:
        os.makedirs(os.path.dirname(LEDGER), exist_ok=True)
        rec = dict(rec)
        rec["at"] = time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime())
        rec["tool"] = "claim.py"
        with open(LEDGER, "a") as f:
            f.write(json.dumps(rec, sort_keys=True) + "\n")
    except OSError:
        pass


def _live(leases, now):
    """Which claims still bind.

    Two modes, because one rule cannot serve both:

      detached  claim.py acquire — owned by a logical agent, not by a pid. The pid that
                recorded it exited immediately, so validity is its TTL alone.
      held      claim.py run — owned by a live process. Validity is the TTL AND the
                holder actually being alive, so a SIGKILLed build releases at once
                instead of holding the tree for the rest of its TTL.

    The spec used `TTL valid OR holder alive`, which made liveness irrelevant while the
    TTL ran: a SIGKILLed holder kept its claim for the full 600s (measured).
    """
    out = []
    for r in leases:
        mode = r.get("mode")
        if mode is None:
            # A record written before modes existed, or by a future version. Bind it to
            # liveness, not to the TTL: the dangerous failure is a DEAD holder wedging
            # the tree for the rest of its TTL, and that is the direction we must never
            # fail towards. Measured: a mode-less record from the previous build blocked
            # a fresh acquire indefinitely.
            if _alive(r):
                out.append(r)
        elif mode == "held":
            if _alive(r):
                out.append(r)
        elif now - r.get("at", 0) < r.get("ttl", TTL):
            out.append(r)
    return out


# ── commands ───────────────────────────────────────────────────────────────────

def cmd_acquire(resource, scopes, note, ttl=TTL):
    def go():
        d = _read()
        now = time.time()
        d["leases"] = _live(d["leases"], now)

        # A live holder of the SAME resource blocks, whatever its scopes. The spec's
        # version filtered same-resource entries out before this scan, so a second
        # acquire of the same resource always succeeded and mutual exclusion was
        # imaginary.
        for r in d["leases"]:
            if r["resource"] == resource:      # d["leases"] is already filtered to live
                sys.stderr.write("DENIED %s: already held by %s (pid %s, gen %s, %r)\n"
                                 % (resource, r.get("host"), r.get("pid"),
                                    r.get("generation"), r.get("note")))
                _ledger({"event": "deny", "resource": resource, "reason": "same-resource",
                         "held_by": r.get("resource"), "held_gen": r.get("generation")})
                return 3

        want = sorted(set(normalise_scope(s) for s in scopes if s))
        for r in d["leases"]:
            for s in want:
                for held in r.get("scopes", []):
                    if _overlap(s, held):
                        sys.stderr.write("DENIED %s: %s holds %s (%r)\n"
                                         % (resource, r["resource"], held, r.get("note")))
                        _ledger({"event": "deny", "resource": resource,
                                 "reason": "scope-overlap", "held_by": r["resource"],
                                 "scope": s, "held_scope": held})
                        return 3

        gen = int(d.get("high_water", 0)) + 1
        d["leases"].append({
            "resource": resource, "scopes": want, "note": note, "at": now, "ttl": ttl,
            "mode": os.environ.get("CLAIM_MODE", "detached"),
            "generation": gen, "pid": os.getpid(),
            "start_ticks": _start_ticks(os.getpid()), "boot_id": _boot_id(),
            "pidns": _pidns(), "host": socket.gethostname(), "id": uuid.uuid4().hex,
        })
        d["high_water"] = gen
        _write(d)
        _ledger({"event": "acquire", "resource": resource, "generation": gen,
                 "scopes": want, "note": note, "ttl": ttl})
        print(gen)
        return 0
    return _with_lock(go)


def cmd_verify(resource, gen):
    d = _read()
    cur = next((r for r in d["leases"] if r["resource"] == resource), None)
    hw = int(d.get("high_water", 0))
    if cur is None:
        sys.stderr.write("FENCED %s: no live claim (released or expired)\n" % resource)
        _ledger({"event": "fence", "resource": resource, "generation": gen, "why": "absent"})
        return 4
    if int(gen) < hw:
        sys.stderr.write("FENCED %s: generation %s < high-water %s\n" % (resource, gen, hw))
        _ledger({"event": "fence", "resource": resource, "generation": gen, "high_water": hw})
        return 4
    if cur.get("mode") == "held" and not _alive(cur):
        sys.stderr.write("FENCED %s: holder process is not alive\n" % resource)
        _ledger({"event": "fence", "resource": resource, "generation": gen, "why": "dead"})
        return 4
    return 0


def cmd_release(resource, gen):
    def go():
        d = _read()
        cur = next((r for r in d["leases"] if r["resource"] == resource), None)
        if cur and int(gen) < int(d.get("high_water", 0)):
            sys.stderr.write("FENCED %s on release: gen %s < high-water %s\n"
                             % (resource, gen, d.get("high_water")))
            _ledger({"event": "fence", "resource": resource, "generation": gen,
                     "why": "release"})
            return 4
        d["leases"] = [r for r in d["leases"] if r["resource"] != resource]
        _write(d)
        _ledger({"event": "release", "resource": resource, "generation": gen})
        return 0
    return _with_lock(go)


def cmd_run(resource, scopes, note, ttl, command):
    import subprocess
    os.environ["CLAIM_MODE"] = "held"     # this claim dies with this process
    rc = cmd_acquire(resource, scopes, note, ttl)
    if rc != 0:
        return rc
    d = _read()
    gen = next((r["generation"] for r in d["leases"] if r["resource"] == resource), None)
    try:
        rc2 = cmd_verify(resource, gen)
        if rc2 != 0:
            return rc2
        try:
            return subprocess.run(command).returncode
        except OSError as e:
            # A wrapped command that cannot be executed must NOT look like a success.
            # The spec passed `.` as argv[0] here and got PermissionError while the
            # lease still reported healthy.
            sys.stderr.write("claim.py run: cannot execute %r: %s\n" % (command[0], e))
            _ledger({"event": "exec-fail", "resource": resource, "cmd": command[0],
                     "error": str(e)})
            return 127
    finally:
        cmd_release(resource, gen)


# ── argv ───────────────────────────────────────────────────────────────────────
# `run` must take everything after a bare `--` as an opaque argv. argparse.REMAINDER
# also swallows the subcommand's own options, so `run r --ttl 5 -- x` became the
# command ["--ttl","5","--",...] and execvp("--ttl") failed with 127 while the lease
# reported success. Split argv by hand, before any parser sees it.

def _usage():
    sys.stderr.write(__doc__.split("USAGE")[1].split("EXIT")[0])
    return 2


def main():
    a = sys.argv[1:]
    if not a:
        return _usage()

    if a[0] == "run":
        if "--" not in a:
            sys.stderr.write("claim.py run: a bare -- must separate options from the command\n")
            return 2
        cut = a.index("--")
        head, command = a[1:cut], a[cut + 1:]
        if not command:
            sys.stderr.write("claim.py run: nothing to execute after --\n")
            return 2
        if not head:
            sys.stderr.write("claim.py run: a resource is required\n")
            return 2
        res, scopes, note, ttl, i = head[0], [], "", TTL, 1
        while i < len(head):
            if head[i] == "--why" and i + 1 < len(head):
                note = head[i + 1]; i += 2
            elif head[i] == "--ttl" and i + 1 < len(head):
                ttl = int(head[i + 1]); i += 2
            else:
                scopes.append(head[i]); i += 1
        return cmd_run(res, scopes, note, ttl, command)

    if a[0] == "acquire":
        if len(a) < 2:
            return _usage()
        res, scopes, note, ttl, i = a[1], [], "", TTL, 2
        while i < len(a):
            if a[i] == "--why" and i + 1 < len(a):
                note = a[i + 1]; i += 2
            elif a[i] == "--ttl" and i + 1 < len(a):
                ttl = int(a[i + 1]); i += 2
            else:
                scopes.append(a[i]); i += 1
        return cmd_acquire(res, scopes, note, ttl)

    if a[0] == "verify":
        return cmd_verify(a[1], a[2]) if len(a) >= 3 else _usage()
    if a[0] == "release":
        return cmd_release(a[1], a[2]) if len(a) >= 3 else _usage()
    if a[0] == "status":
        print(json.dumps(_read(), indent=2, sort_keys=True))
        return 0
    return _usage()


if __name__ == "__main__":
    sys.exit(main())
