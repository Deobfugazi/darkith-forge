# Defects found in the merged ORCHESTRATION_PROCEDURES spec before implementing it

Each was reproduced against the interpreter in this tree. Each is fixed in the
implementation, and each has an assertion in `tools/orchestration/test_kernel.py`
so it cannot silently return.

## S1 — `claim.py` never excludes its own resource (CRITICAL)

Spec §3 `cmd_acquire`:

```python
live = [r for r in d["leases"]
        if r.get("resource") != resource and ...]
```

The filter drops the **previous holder of the same resource** before the conflict
scan runs, so a second `acquire forge-build` always finds nothing to conflict with.

Reproduced:

```
leases surviving the filter: []
=> a second acquire of the SAME resource sees NO holder -> always allowed
```

That defeats the entire point. Fixed: same-resource-live-holder is an explicit
denial; the filter no longer removes same-resource entries.

## S2 — the "corrected" build.sh shape execs `.` and crashes (CRITICAL)

Spec §13:

```bash
exec env DARKITH_LEASE_HELD=1 python3 "$_LD/tools/orchestration/claim.py" run forge-build \
  --ttl ... --why "build.sh $*" -- . "$0" "$@"
```

`. ` is passed as argv[0] of the wrapped command. Reproduced:

```
subprocess.run(['.','x']) -> PermissionError [Errno 13] Permission denied: '.'
```

The build would never start and the lease would look healthy. Fixed: the wrapped
command is `bash "$0" "$@"`; `.` is a *scope*, not a command.

## S3 — `receipt.py` reports `"gate_exit": 0` without running a gate (HIGH)

Spec §5.4 hardcodes `"gate_exit": 0`. A receipt that asserts a green gate it never
ran is exactly the defect class this whole apparatus exists to kill. Fixed: the
receipt runs the gate it is told to run, records the real exit code, and refuses
to write if the gate is red.

## S4 — `assert` self-certification check is removed by `python -O` (HIGH)

Spec §5.4:

```python
assert rec["author"] != rec["verifier"], "author cannot certify their own work"
```

Reproduced under `python3 -O`:

```
assert DID NOT FIRE under -O  -> self-certification allowed
```

Fixed: explicit `if ...: sys.exit(6)`.

## S5 — `glob.fnmatch` is an undocumented side effect (LOW)

Spec §3 calls `glob.fnmatch.fnmatch`. It works only because `glob` happens to do
`import fnmatch` internally. Fixed: `import fnmatch` explicitly.

## S6 — over-broad guard patterns produce false blocks (MEDIUM)

Spec §4.1 blocks `\bzip\b` and `\bgit\s+stash\b` anywhere in a command. That
refuses `grep zip build.sh`, `git stash list`, and `python3 -m zipfile`. A guard
that cries wolf is disabled within a day, and a disabled guard protects nothing.
Fixed: patterns anchored to the invocation that actually destroys something
(`\bunzip\b` as a command, `git stash drop|clear`, `rm -rf .leases`), and every
false-block case is asserted in the tests.

## S7 — scope matching could not match a glob scope (HIGH)

Spec §4.1 guard: `os.path.realpath(path).startswith(os.path.realpath(s).rstrip("/"))`
where `s` may be `src/**`. `realpath("src/**")` is a literal path ending in `**`,
so a claim on `src/**` could never authorise an edit to `src/app.py`. Fixed: the
same `_overlap()` used by claim.py is reused by the guard, so what authorises and
what denies are one function.
