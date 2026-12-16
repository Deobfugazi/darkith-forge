#!/usr/bin/env python3
"""test_hooks.py — hooks.json must be valid and point at scripts that exist.

A hook path that does not resolve fails silently: the event fires, nothing runs, and the
protection you think you have is decoration. Assert resolution, not intent.
"""
import json, os, sys

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
CFG = os.path.join(ROOT, ".openhands", "hooks.json")
fails = []


def ok(cond, name, extra=""):
    print(("PASS  " if cond else "FAIL  ") + name + (("  [" + extra + "]") if extra and not cond else ""))
    if not cond:
        fails.append(name)


ok(os.path.isfile(CFG), "hooks.json exists", CFG)
try:
    cfg = json.load(open(CFG, encoding="utf-8"))
    ok(True, "hooks.json parses as JSON")
except (OSError, ValueError) as e:
    ok(False, "hooks.json parses as JSON", repr(e))
    print("\nHOOKS: FAIL"); sys.exit(1)

valid_events = {"pre_tool_use", "post_tool_use", "user_prompt_submit", "stop",
                "session_start", "session_end",
                "PreToolUse", "PostToolUse", "UserPromptSubmit", "Stop",
                "SessionStart", "SessionEnd"}
scripts = []
for event, groups in cfg.items():
    ok(event in valid_events, "event %r is a known hook event" % event, str(sorted(valid_events)))
    for g in groups:
        for h in g.get("hooks", []):
            ok(h.get("type", "command") == "command", "hook type is 'command'")
            cmd = h.get("command", "")
            ok(bool(cmd), "hook %r has a command" % event)
            # A PostToolUse hook runs before the agent continues. If it is synchronous
            # and slow it stalls the session, and if the timeout kills it mid-write it
            # leaves a corrupt snapshot. The shadow snapshot MUST be async.
            if event in ("post_tool_use", "PostToolUse"):
                ok(h.get("async") is True,
                   "hook %r is async (a sync post-hook stalls the agent)" % event,
                   str(h.get("async")))
                ok(int(h.get("timeout", 0)) >= 5,
                   "hook %r allows at least 5s" % event, str(h.get("timeout")))
            for tok in cmd.split():
                if tok.endswith(".py") or tok.endswith(".sh"):
                    p = os.path.join(ROOT, tok)
                    ok(os.path.isfile(p), "hook script resolves: %s" % tok, p)
                    if os.path.isfile(p):
                        scripts.append(p)
                        ok(os.access(p, os.R_OK), "hook script is readable: %s" % tok)

ok(len(scripts) >= 2, "both registered hooks are present", str(scripts))
# ── cross-harness wiring: every harness config must resolve, and the plugin must
# actually run from ${PLUGIN_ROOT} rather than merely exist. A plugin whose hook
# paths do not resolve is decoration.
import subprocess, shutil, tempfile

CLAUDE = os.path.join(ROOT, ".claude", "settings.json")
PLUGIN = os.path.join(ROOT, ".plugin", "plugin.json")
PHOOKS = os.path.join(ROOT, ".plugin", "hooks", "hooks.json")

ok(os.path.isfile(CLAUDE), "Claude Code settings.json exists", CLAUDE)
try:
    cc = json.load(open(CLAUDE, encoding="utf-8"))
    ok(True, "Claude Code settings.json parses")
    for ev, groups in (cc.get("hooks") or {}).items():
        for g in groups:
            for h in g.get("hooks", []):
                for tok in (h.get("command") or "").split():
                    if tok.endswith(".py"):
                        ok(os.path.isfile(os.path.join(ROOT, tok)),
                           "claude hook resolves: %s" % tok)
except (OSError, ValueError) as e:
    ok(False, "Claude Code settings.json parses", repr(e))

ok(os.path.isfile(PLUGIN), "plugin.json exists", PLUGIN)
try:
    pj = json.load(open(PLUGIN, encoding="utf-8"))
    ok(True, "plugin.json parses")
    for key in ("name", "version", "hooks"):
        ok(key in pj, "plugin.json declares %r" % key)
except (OSError, ValueError) as e:
    ok(False, "plugin.json parses", repr(e))

ok(os.path.isfile(PHOOKS), "plugin hooks.json exists", PHOOKS)
try:
    ph = json.load(open(PHOOKS, encoding="utf-8"))
    ok(True, "plugin hooks.json parses")
    seen = []
    for ev, groups in ph.items():
        for g in groups:
            for h in g.get("hooks", []):
                cmd = h.get("command") or ""
                ok("${PLUGIN_ROOT}" in cmd,
                   "plugin hook %r is PLUGIN_ROOT-relative" % ev, cmd)
                seen.append(cmd)
    ok(len(seen) >= 2, "the plugin ships both hooks", str(len(seen)))
except (OSError, ValueError) as e:
    ok(False, "plugin hooks.json parses", repr(e))

# Prove the plugin RUNS from a relocated copy with PLUGIN_ROOT set: this is the only
# evidence that packaging did not break the paths.
tmp = tempfile.mkdtemp(prefix="plugin-")
try:
    dst = os.path.join(tmp, "darkith-orchestration")
    shutil.copytree(os.path.join(ROOT, ".plugin"), dst)
    guard = os.path.join(dst, "tools", "orchestration", "guard.py")
    ok(os.path.isfile(guard), "the relocated plugin carries guard.py")
    r = subprocess.run([sys.executable, guard],
                       input='{"tool_name":"Bash","tool_input":{"command":"gradle assemble"}}',
                       capture_output=True, text=True,
                       env=dict(os.environ, PLUGIN_ROOT=dst, OPENHANDS_PROJECT_DIR=dst))
    ok(r.returncode == 2, "the relocated plugin guard blocks gradle (exit 2)",
       "rc=%d %s" % (r.returncode, r.stderr.strip()[:150]))
    cg = os.path.join(dst, "hooks", "claim_gate.py")
    r = subprocess.run([sys.executable, cg], input="", capture_output=True, text=True,
                       env=dict(os.environ, PLUGIN_ROOT=dst, OPENHANDS_PROJECT_DIR=dst,
                                CLAIM_GATE_TEXT="All tests pass."))
    ok(r.returncode == 2, "the relocated plugin claim gate blocks an unbacked PASS",
       "rc=%d" % r.returncode)
finally:
    shutil.rmtree(tmp, ignore_errors=True)

print()
if fails:
    print("HOOKS: %d FAILED" % len(fails))
    sys.exit(1)
print("HOOKS: ALL PASS")
