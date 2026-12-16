#!/usr/bin/env python3
"""lease.py — one exclusive holder per shared resource, with generation fencing.

WHY THIS EXISTS (measured, not theorised)
-----------------------------------------
Two OpenHands conversations on this workspace ran concurrently at 08:39-08:44 on
2026-12-16. Their owner_lease.json files carried the SAME owner_instance_id
(6b8d73b86cdf...), the SAME owner_pid (37) and the SAME host: one runtime, one
filesystem, two agents. Both invoked build.sh in /workspace/project/darkith-forge
against the same .forge_work/ scratch tree. build.sh opens with

    WORK="$ROOT/.forge_work"; rm -rf "$WORK"; mkdir -p "$WORK/gen" ...

so the second start deletes the first build's intermediates while kotlinc is still
writing them. Nothing warns. The observable outcome is a build that "randomly" fails
or, worse, an APK assembled from a mixture of two runs.

That is a lease problem, and the fix is a lease: a file lock whose holder is recorded,
whose staleness is detectable, and whose generation number lets a late writer prove it
is not overwriting a newer holder.

DESIGN
------
  * The lock is an OS advisory lock (fcntl.flock). The kernel drops it when the
    holder dies, so a crashed agent cannot wedge the tree - no timeout guessing.
  * Generation is a monotonic counter in a sidecar file, bumped under the lock.
    A caller that acquired generation N and later finds the file at N+1 knows its
    work was superseded and must not publish.
  * Every acquire/release/deny is appended to a JSONL ledger, because SPI-4 says
    the terminal is a liar and the disk is the witness.

USAGE
    python3 tools/orchestration/lease.py acquire build --ttl 1800 --note "raw chain"
    python3 tools/orchestration/lease.py status build
    python3 tools/orchestration/lease.py release build --gen 3
    python3 tools/orchestration/lease.py run build -- bash build.sh   # acquire+exec+release

EXIT CODES
    0  acquired / released / status printed
    3  denied: another live holder owns the resource
    4  stale generation: the caller was superseded
"""
import argparse
import errno
import fcntl
import json
import os
import socket
import sys
import time

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
# MUST NOT live under .forge_work/: build.sh opens with `rm -rf "$WORK"`, which
# deletes the lock file itself. A second build then creates a fresh inode, locks
# that, and both "hold" the lease - measured, gen 1 and gen 2 both acquired. A lock
# must never be stored inside the thing it guards.
LEASE_DIR = os.path.join(ROOT, ".leases")
LEDGER = os.path.join(ROOT, "proof", "orchestration_ledger.jsonl")


def _paths(resource):
    safe = "".join(c if c.isalnum() or c in "-_." else "_" for c in resource)
    return (
        os.path.join(LEASE_DIR, safe + ".lock"),
        os.path.join(LEASE_DIR, safe + ".json"),
    )


def _ledger(rec):
    try:
        os.makedirs(os.path.dirname(LEDGER), exist_ok=True)
        rec["at"] = time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime())
        with open(LEDGER, "a", encoding="utf-8") as f:
            f.write(json.dumps(rec, sort_keys=True) + "\n")
    except OSError:
        pass


def _holder_alive(pid):
    """A recorded pid is alive only if /proc/<pid> exists and is not a zombie."""
    if not pid:
        return False
    try:
        with open("/proc/%d/stat" % pid, "rb") as f:
            state = f.read().rsplit(b")", 1)[1].split()[0]
        return state not in (b"Z", b"X")
    except (OSError, IndexError):
        return False


def _read(path):
    try:
        with open(path, encoding="utf-8") as f:
            return json.load(f)
    except (OSError, ValueError):
        return None


def _write(path, data):
    tmp = path + ".tmp.%d" % os.getpid()
    with open(tmp, "w", encoding="utf-8") as f:
        json.dump(data, f, indent=2, sort_keys=True)
        f.flush()
        os.fsync(f.fileno())
    os.replace(tmp, path)


def cmd_acquire(args):
    os.makedirs(LEASE_DIR, exist_ok=True)
    lock_path, state_path = _paths(args.resource)
    fd = os.open(lock_path, os.O_CREAT | os.O_RDWR, 0o644)
    deadline = time.time() + max(0, args.wait)

    while True:
        try:
            fcntl.flock(fd, fcntl.LOCK_EX | fcntl.LOCK_NB)
            break
        except OSError as e:
            if e.errno not in (errno.EACCES, errno.EAGAIN):
                raise
            if time.time() >= deadline:
                prev = _read(state_path) or {}
                # The kernel holds the lock, so someone owns it even if the sidecar
                # looks stale. Report the recorded holder; never steal.
                rec = {
                    "event": "deny", "resource": args.resource,
                    "held_by_pid": prev.get("pid"), "held_by_host": prev.get("host"),
                    "held_by_note": prev.get("note"), "since": prev.get("acquired_at"),
                    "waited_s": args.wait,
                }
                _ledger(rec)
                sys.stderr.write(
                    "DENIED %s: live holder pid=%s host=%s note=%r since=%s\n"
                    % (args.resource, prev.get("pid"), prev.get("host"),
                       prev.get("note"), prev.get("acquired_at")))
                return 3
            time.sleep(0.25)

    prev = _read(state_path) or {}
    gen = int(prev.get("generation", 0)) + 1
    now = time.time()
    state = {
        "resource": args.resource,
        "generation": gen,
        "pid": os.getpid(),
        "host": socket.gethostname(),
        "note": args.note or "",
        "acquired_at": time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime(now)),
        "acquired_epoch": now,
        "ttl_s": args.ttl,
        "expires_epoch": now + args.ttl,
    }
    _write(state_path, state)
    _ledger({"event": "acquire", **{k: state[k] for k in
            ("resource", "generation", "pid", "host", "note", "ttl_s")}})
    print(gen)
    # Hold the lock for the life of this process only when asked to; the `run`
    # subcommand keeps the fd open, `acquire` hands the generation to the caller.
    if not args.hold:
        fcntl.flock(fd, fcntl.LOCK_UN)
    os.close(fd)
    return 0


def cmd_release(args):
    lock_path, state_path = _paths(args.resource)
    state = _read(state_path) or {}
    if args.gen is not None and int(state.get("generation", 0)) != args.gen:
        sys.stderr.write(
            "STALE %s: caller holds generation %d but the lease is at %s\n"
            % (args.resource, args.gen, state.get("generation")))
        _ledger({"event": "stale", "resource": args.resource,
                 "caller_gen": args.gen, "current_gen": state.get("generation")})
        return 4
    if state.get("pid") not in (None, os.getpid()) and _holder_alive(state.get("pid")):
        sys.stderr.write("REFUSED: %s is held by live pid %s, not you\n"
                         % (args.resource, state.get("pid")))
        return 3
    state["released_at"] = time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime())
    state["pid"] = None
    _write(state_path, state)
    _ledger({"event": "release", "resource": args.resource,
             "generation": state.get("generation")})
    print("released %s gen %s" % (args.resource, state.get("generation")))
    return 0


def cmd_status(args):
    _, state_path = _paths(args.resource)
    state = _read(state_path)
    if not state:
        print(json.dumps({"resource": args.resource, "held": False, "reason": "no lease on disk"}))
        return 0
    alive = _holder_alive(state.get("pid"))
    expired = time.time() > float(state.get("expires_epoch", 0))
    print(json.dumps({
        "resource": args.resource,
        "held": bool(state.get("pid")) and alive,
        "generation": state.get("generation"),
        "pid": state.get("pid"),
        "pid_alive": alive,
        "host": state.get("host"),
        "note": state.get("note"),
        "acquired_at": state.get("acquired_at"),
        "expired": expired,
    }, indent=2, sort_keys=True))
    return 0


def cmd_run(args):
    """Acquire, exec, release - the whole point, with the lock held across exec."""
    os.makedirs(LEASE_DIR, exist_ok=True)
    lock_path, state_path = _paths(args.resource)
    fd = os.open(lock_path, os.O_CREAT | os.O_RDWR, 0o644)
    deadline = time.time() + max(0, args.wait)
    while True:
        try:
            fcntl.flock(fd, fcntl.LOCK_EX | fcntl.LOCK_NB)
            break
        except OSError as e:
            if e.errno not in (errno.EACCES, errno.EAGAIN):
                raise
            if time.time() >= deadline:
                prev = _read(state_path) or {}
                _ledger({"event": "deny", "resource": args.resource,
                         "held_by_pid": prev.get("pid"), "waited_s": args.wait})
                sys.stderr.write("DENIED %s: held by pid=%s note=%r\n"
                                 % (args.resource, prev.get("pid"), prev.get("note")))
                os.close(fd)
                return 3
            time.sleep(0.25)

    prev = _read(state_path) or {}
    gen = int(prev.get("generation", 0)) + 1
    now = time.time()
    _write(state_path, {
        "resource": args.resource, "generation": gen, "pid": os.getpid(),
        "host": socket.gethostname(), "note": args.note or "",
        "acquired_at": time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime(now)),
        "acquired_epoch": now, "ttl_s": args.ttl, "expires_epoch": now + args.ttl,
    })
    _ledger({"event": "acquire", "resource": args.resource, "generation": gen,
             "pid": os.getpid(), "note": args.note or "", "mode": "run"})
    sys.stderr.write("[lease] %s gen %d acquired (pid %d)\n"
                     % (args.resource, gen, os.getpid()))
    try:
        rc = os.spawnvp(os.P_WAIT, args.command[0], args.command)
    except OSError as e:
        sys.stderr.write("[lease] exec failed: %s\n" % e)
        rc = 127
    finally:
        st = _read(state_path) or {}
        st["released_at"] = time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime())
        st["pid"] = None
        _write(state_path, st)
        _ledger({"event": "release", "resource": args.resource, "generation": gen,
                 "rc": rc, "mode": "run"})
        fcntl.flock(fd, fcntl.LOCK_UN)
        os.close(fd)
    return rc


def main():
    # `run` must take everything after a bare `--` as an opaque argv. argparse's
    # REMAINDER does NOT do that: it also swallows the run's own options, so
    # `run res --ttl 5 -- python3 -c ...` parsed the command as ["--ttl","5","--",...]
    # and execvp("--ttl") failed with 127. The lease then looked like it worked while
    # the wrapped build never ran at all - a silent no-op, the exact defect class this
    # project keeps hitting. Split argv ourselves before any parsing happens.
    argv = sys.argv[1:]
    if argv and argv[0] == "run":
        if "--" not in argv:
            sys.stderr.write("usage: lease.py run <resource> [--ttl N] [--wait S] [--note T] -- <command...>\n")
            sys.exit(2)
        cut = argv.index("--")
        command = argv[cut + 1:]
        if not command:
            sys.stderr.write("lease.py run: nothing to execute after --\n")
            sys.exit(2)
        ap = argparse.ArgumentParser(prog="lease.py run")
        ap.add_argument("resource")
        ap.add_argument("--ttl", type=int, default=1800)
        ap.add_argument("--note", default="")
        ap.add_argument("--wait", type=float, default=0)
        args = ap.parse_args(argv[1:cut])
        args.command = command
        sys.exit(cmd_run(args))

    ap = argparse.ArgumentParser(description=__doc__,
                                 formatter_class=argparse.RawDescriptionHelpFormatter)
    sub = ap.add_subparsers(dest="cmd", required=True)

    a = sub.add_parser("acquire"); a.add_argument("resource")
    a.add_argument("--ttl", type=int, default=1800)
    a.add_argument("--note", default=""); a.add_argument("--wait", type=float, default=0)
    a.add_argument("--hold", action="store_true")
    a.set_defaults(func=cmd_acquire)

    r = sub.add_parser("release"); r.add_argument("resource")
    r.add_argument("--gen", type=int, default=None)
    r.set_defaults(func=cmd_release)

    s = sub.add_parser("status"); s.add_argument("resource")
    s.set_defaults(func=cmd_status)

    args = ap.parse_args()
    sys.exit(args.func(args))


if __name__ == "__main__":
    main()
