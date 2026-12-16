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
            for tok in cmd.split():
                if tok.endswith(".py") or tok.endswith(".sh"):
                    p = os.path.join(ROOT, tok)
                    ok(os.path.isfile(p), "hook script resolves: %s" % tok, p)
                    if os.path.isfile(p):
                        scripts.append(p)
                        ok(os.access(p, os.R_OK), "hook script is readable: %s" % tok)

ok(len(scripts) >= 2, "both registered hooks are present", str(scripts))
print()
if fails:
    print("HOOKS: %d FAILED" % len(fails))
    sys.exit(1)
print("HOOKS: ALL PASS")
