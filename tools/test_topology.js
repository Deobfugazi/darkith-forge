"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const path = require("path");
const Topo = require(path.join(__dirname, "..", "app", "src", "main", "assets", "vendor", "topology.js"));

const APPS = [
  { id: "app_webbrowser", label: "Browser", category: "Core", count: 0 },
  { id: "app_files", label: "File Commander", category: "Core", count: 0 },
  { id: "app_termkit", label: "Omega TermKit", category: "Core", count: 0 },
  { id: "app_savf", label: "SAVF Core", category: "Core", count: 0 },
  { id: "app_clinic", label: "Phone Clinic", category: "Core", count: 0 },
  { id: "app_omni", label: "Omni Player", category: "Apps", count: 0 },
  { id: "sys13", label: "Bridge Map", category: "System", count: 0 }
];

const T0 = Date.UTC(2026, 11, 29, 10, 0, 0); // 10:00 UTC -> active bucket

test("decayed launch frequency elevates frequently launched app and decays stale launches", () => {
  let st = Topo.defaultState();
  // Stale launch 14 days ago (2 half-lives = 0.25)
  st = Topo.recordLaunch(st, "app_omni", T0 - 14 * 86400 * 1000, { phase: "active" });
  // Recent launches right now
  st = Topo.recordLaunch(st, "app_termkit", T0 - 1000, { phase: "active" });
  st = Topo.recordLaunch(st, "app_termkit", T0, { phase: "active" });
  const res = Topo.scoreApps(APPS, st, { now: T0, phase: "active" });
  assert.equal(res.ordered.length, APPS.length, "never hides any app");
  assert.equal(res.ordered[0].id, "app_termkit");
  assert.ok(res.explanations.app_termkit.rawScore > res.explanations.app_omni.rawScore);
  assert.ok(res.explanations.app_termkit.reasons.length <= 3 && res.explanations.app_termkit.reasons.length >= 1);
  assert.equal(res.recomputedAt, T0);
});

test("transition pairs record only within <= 20s window and boost follow-up app", () => {
  let st = Topo.defaultState();
  // Inside 20s: termkit -> files
  st = Topo.recordLaunch(st, "app_termkit", T0 - 30000, { phase: "active" });
  st = Topo.recordLaunch(st, "app_files", T0 - 15000, { phase: "active" }); // 15s delta <= 20s
  // Outside 20s: files -> omni (25s later)
  st = Topo.recordLaunch(st, "app_omni", T0 + 10000, { phase: "active" }); // 25s delta > 20s

  assert.ok(st.pairs.app_termkit && st.pairs.app_termkit.app_files, "15s edge captured");
  assert.ok(!st.pairs.app_files || !st.pairs.app_files.app_omni, "25s edge NOT captured");

  const res = Topo.scoreApps(APPS, st, { now: T0 + 15000, currentId: "app_termkit", phase: "active" });
  const filesExp = res.explanations.app_files;
  assert.ok(filesExp.reasons.some((r) => r.key === "transition"), "transition listed in top explain reasons");
});

test("domain handoff and structural neighbor graph propagate weights transparently", () => {
  let st = Topo.defaultState();
  st = Topo.recordLaunch(st, "app_savf", T0 - 1000, { phase: "active" });
  const res = Topo.scoreApps(APPS, st, { now: T0, activeDomain: "browser", phase: "active" });
  assert.ok(res.explanations.app_webbrowser.reasons.some((r) => r.key === "domain"), "domain affinity reason recorded");
  assert.ok(res.explanations.sys13.reasons.some((r) => r.key === "structure"), "neighbor affinity propagates SAVF -> Bridge Map");
});

test("fault penalties lower faulted apps without ever hiding them", () => {
  let st = Topo.defaultState();
  st = Topo.recordLaunch(st, "app_clinic", T0, { phase: "active" });
  const cleanRes = Topo.scoreApps(APPS, st, { now: T0, phase: "active" });
  const faultRes = Topo.scoreApps(APPS, st, {
    now: T0,
    phase: "active",
    faults: { app_clinic: ["LIED", "DRIFT"] }
  });
  assert.equal(faultRes.ordered.length, APPS.length, "faulted app MUST still remain visible");
  assert.ok(faultRes.ordered.some((a) => a.id === "app_clinic"), "app_clinic never hidden");
  assert.ok(faultRes.explanations.app_clinic.penalty > 0);
  assert.deepEqual(faultRes.explanations.app_clinic.faultTags, ["LIED", "DRIFT"]);
  assert.ok(faultRes.explanations.app_clinic.rawScore < cleanRes.explanations.app_clinic.rawScore);
});

test("manual Pin, Mute, and Reset controls override and clear topology deterministically", () => {
  let st = Topo.defaultState();
  st = Topo.recordLaunch(st, "app_termkit", T0 - 2000, { phase: "active" });
  st = Topo.recordLaunch(st, "app_termkit", T0 - 1000, { phase: "active" });
  st = Topo.togglePin(st, "app_savf");
  let res = Topo.scoreApps(APPS, st, { now: T0, phase: "active" });
  assert.equal(res.ordered[0].id, "app_savf", "manual pin puts app_savf first");
  assert.equal(res.explanations.app_savf.override, "PINNED");

  st = Topo.toggleMute(st, "app_termkit");
  res = Topo.scoreApps(APPS, st, { now: T0, phase: "active" });
  assert.equal(res.explanations.app_termkit.muted, true);
  assert.equal(res.explanations.app_termkit.rawScore, 0, "muted signal zeroes dynamic boost");
  assert.equal(res.explanations.app_termkit.override, "MUTED");

  st = Topo.resetState();
  res = Topo.scoreApps(APPS, st, { now: T0, phase: "active" });
  assert.equal(res.ordered.length, APPS.length);
  assert.equal(res.explanations.app_savf.pinned, false);
  assert.equal(res.explanations.app_termkit.rawScore, 0);
});
