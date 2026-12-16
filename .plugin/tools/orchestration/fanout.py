#!/usr/bin/env python3
"""fanout.py — bounded-concurrency map/reduce over independent checks.

WHY THIS EXISTS
---------------
Spec §12 names WorkflowToolSet.map_agents / wf.reduce_agent as the way to parallelise
verification without parallelising writes. Those are harness features; this is the
portable equivalent that works in any shell, so the same fan-out runs in OpenHands, in
CI, and from a Termux prompt with no daemon.

The rule that makes it safe on this project: **workers never integrate**. They run
read-only verification, and only land.py moves a ref. That is what lets concurrency be
high here without reintroducing the 2026-12-16 collision, where two agents wrote into
one worktree.

DESIGN
  * bounded concurrency (default 4), because 1900 files and 4 GB of RAM punish
    unbounded fan-out with OOM rather than slowness;
  * each job gets its own deadline, and a timeout is reported as TIMEOUT, never as
    PASS - a hung check that "did not fail" is the defect this project keeps hitting;
  * the reduce step is deterministic: results are ordered by job name, not by
    completion time, so two runs of the same set produce the same report;
  * the whole fan-out is written to disk as JSONL so the terminal is not the record.

USAGE
    fanout.py --jobs jobs.json [--parallel 4]
    fanout.py -- <name>:<command> [<name>:<command> ...]

jobs.json:  [{"name": "apk-parity", "command": "python3 tools/...", "timeout": 120}]

EXIT  0 every job PASS · 1 at least one FAIL/TIMEOUT · 2 usage
"""
import argparse
import json
import os
import subprocess
import sys
import threading
import time

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
LOG = os.path.join(ROOT, "proof", "fanout.jsonl")


def run_one(job, results, lock):
    name = job["name"]
    cmd = job["command"]
    timeout = float(job.get("timeout", 300))
    t0 = time.time()
    try:
        r = subprocess.run(cmd, shell=True, cwd=ROOT, capture_output=True,
                           text=True, timeout=timeout)
        status = "PASS" if r.returncode == 0 else "FAIL"
        out = (r.stdout + r.stderr)[-2000:]
        rc = r.returncode
    except subprocess.TimeoutExpired:
        # A timeout is NOT a pass. This is the whole point of naming it separately.
        status, out, rc = "TIMEOUT", "exceeded %.0fs" % timeout, 124
    except OSError as e:
        status, out, rc = "HARNESS_ERROR", repr(e), 125
    with lock:
        results.append({"name": name, "status": status, "rc": rc,
                        "seconds": round(time.time() - t0, 2), "tail": out})


def main():
    ap = argparse.ArgumentParser(description=__doc__,
                                 formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--jobs", help="JSON file of [{name, command, timeout}]")
    ap.add_argument("--parallel", type=int, default=4)
    ap.add_argument("rest", nargs=argparse.REMAINDER)
    args = ap.parse_args()

    jobs = []
    if args.jobs:
        with open(args.jobs) as f:
            jobs = json.load(f)
    elif args.rest:
        rest = args.rest[1:] if args.rest and args.rest[0] == "--" else args.rest
        for spec in rest:
            if ":" not in spec:
                sys.stderr.write("fanout: %r is not <name>:<command>\n" % spec)
                return 2
            name, command = spec.split(":", 1)
            jobs.append({"name": name, "command": command})
    if not jobs:
        sys.stderr.write(__doc__.split("USAGE")[1])
        return 2

    # Deterministic order for the reduce step, regardless of completion order.
    jobs.sort(key=lambda j: j["name"])

    results, lock = [], threading.Lock()
    sem = threading.Semaphore(max(1, args.parallel))

    def worker(job):
        with sem:
            run_one(job, results, lock)

    threads = [threading.Thread(target=worker, args=(j,)) for j in jobs]
    t0 = time.time()
    for t in threads:
        t.start()
    for t in threads:
        t.join()
    elapsed = time.time() - t0

    results.sort(key=lambda r: r["name"])
    bad = [r for r in results if r["status"] != "PASS"]

    print("== fanout: %d jobs, parallel %d, %.1fs ==" % (len(jobs), args.parallel, elapsed))
    for r in results:
        print("  %-8s %-28s %6.2fs" % (r["status"], r["name"], r["seconds"]))
        if r["status"] != "PASS":
            for line in (r["tail"] or "").strip().splitlines()[-6:]:
                print("            " + line)

    try:
        os.makedirs(os.path.dirname(LOG), exist_ok=True)
        with open(LOG, "a") as f:
            f.write(json.dumps({"at": time.time(), "parallel": args.parallel,
                                "elapsed": round(elapsed, 2), "results": results}) + "\n")
    except OSError:
        pass

    print()
    if bad:
        print("FANOUT: %d of %d did not pass (%s)"
              % (len(bad), len(results), ", ".join("%s=%s" % (b["name"], b["status"]) for b in bad)))
        return 1
    print("FANOUT: ALL PASS")
    return 0


if __name__ == "__main__":
    sys.exit(main())
