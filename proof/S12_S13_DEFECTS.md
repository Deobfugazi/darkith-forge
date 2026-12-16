# Defects found in spec §11 (shadow_snap) and §12 (worktree subagents)

Measured in this tree before implementing. Each is fixed and asserted.

## T1 — shadow_snap attributes its own log to the agent (HIGH)

Spec §11 writes `.shadow/steps.log` **inside the worktree it snapshots** with
`git add -A`. Reproduced over three steps:

```
step 1 attributed: ['.shadow/steps.log', 'a.txt']
step 2 attributed: ['.shadow/steps.log', 'a.txt']
step 3 attributed: ['.shadow/steps.log', 'a.txt']
```

The tool's own bookkeeping appears as agent activity on every step, so any
"did the agent write outside its claim?" check has a permanent false positive.
Fixed: shadow state lives outside the worktree (`$TMPDIR`/`~/.cache`, keyed by a
hash of the repo path), and the walker refuses to descend into the shadow dir.

## T2 — the spec's claim of O(changed) is only true after a 146 MB first pass (MEDIUM)

Measured with git's own stat-cache on this worktree (1153 tracked files, 207 MB
tracked, 1904 files on disk):

```
first pass (populates the object store): 4.8 s, 146 MB in .git
every later pass:                        0.007 s
```

So the steady-state cost really is O(changed), but the *first* pass copies the
entire tree. On a 4 GB phone that 146 MB is memory pressure the app cannot spare.
Fixed: the walker keys on (size, mtime_ns, inode) and never reads a file whose stat
tuple is unchanged, so the steady state is the same 0.007 s **without** the object
store. Measured below.

## T3 — content hash ignores the write that matters most (HIGH)

Spec §11 uses `git add -A`, which is content-addressed. Two writes that restore a
file to its previous bytes produce an **empty** diff — the agent edited a file and
the shadow reports nothing. That is a real action with no attribution. Fixed: the
walker also records (size, mtime_ns, inode), so a touch/rewrite is visible even when
the bytes end up identical.

## T4 — no per-step budget, so a hook can stall the session (MEDIUM)

A `PostToolUse` hook runs synchronously before the agent continues. The spec sets
`timeout: 10` but the script has no internal budget and no incremental state, so on
a cold cache it can spend the whole 10 s and be killed mid-write, leaving a corrupt
snapshot. Fixed: a hard wall-clock budget, atomic state writes, and a documented
`degraded` mode that says so instead of silently returning nothing.

## T5 — §12 offers no mechanical check that a worker stayed in its sandbox (HIGH)

"Worktree-isolated subagents" is described as a feature, but nothing verifies it. A
worker that writes to the main checkout instead of its worktree is undetectable.
Fixed: `worktree.py` + `verify_worktree_isolation.py` — the verifier takes a
before/after fingerprint of the main checkout and fails if it moved, and it is
tested against a worker that deliberately misbehaves.
