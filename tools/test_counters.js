"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const C = require("../app/src/main/assets/vendor/counters.js");

test("indexNumber emits Excel-style 1..N sequence including 30+ and 86+ items with page offsets", () => {
  const seq = Array.from({ length: 86 }, (_, i) => C.indexNumber(i));
  assert.equal(seq[0], 1);
  assert.equal(seq[29], 30);
  assert.equal(seq[85], 86);
  assert.equal(C.indexNumber(0, 22), 23);
  assert.equal(C.indexNumber(5, 44), 50);
  assert.equal(C.indexNumber(-3, -1), 1);
});

test("summarizeApps returns single-source User/System/Total and 7-day Updated/Installed counts", () => {
  const now = Date.UTC(2026, 11, 30, 12, 0, 0);
  const day = 24 * 60 * 60 * 1000;
  const apps = [];
  for (let i = 0; i < 50; i++) {
    apps.push({
      pkg: "user.app." + i,
      system: false,
      firstInstallMs: i < 10 ? now - 2 * day : now - 40 * day,
      lastUpdateMs: i < 16 ? now - 3 * day : now - 30 * day
    });
  }
  for (let i = 0; i < 36; i++) {
    apps.push({
      pkg: "sys.app." + i,
      system: true,
      firstInstallMs: now - 120 * day,
      lastUpdateMs: i < 10 ? now - 1 * day : now - 90 * day
    });
  }
  const s = C.summarizeApps(apps, now);
  assert.deepEqual(s, {
    user: 50,
    system: 36,
    total: 86,
    updated7d: 26,
    installed7d: 10
  });
  assert.equal(s.user + s.system, s.total);
});

test("summarizeApps ignores null entries and future/zero timestamps cleanly", () => {
  const now = Date.UTC(2026, 11, 30, 12, 0, 0);
  const s = C.summarizeApps([
    null,
    { pkg: "a", system: false, firstInstallMs: 0, lastUpdateMs: 0 },
    { pkg: "b", system: true, firstInstallMs: now + 99999999, lastUpdateMs: now - 8 * 86400000 }
  ], now);
  assert.deepEqual(s, { user: 1, system: 1, total: 2, updated7d: 0, installed7d: 0 });
});

test("summarizeItems separates dirs, files, and errors from one array", () => {
  const s = C.summarizeItems([
    { name: "DCIM", dir: true },
    { name: "Download", type: "dir" },
    { name: "notes.txt", type: "file" },
    { name: "report.pdf" },
    { name: "EACCES", type: "error" }
  ]);
  assert.deepEqual(s, { total: 5, dirs: 2, files: 2, errors: 1 });
});

test("isTriadProven enforces strict binary TRUE/FALSE with zero ambiguity", () => {
  assert.equal(C.isTriadProven({ source: true, device: true, screen: true, agree: true }), true);
  assert.equal(C.isTriadProven({ source: true, device: true, screen: false, agree: false }), false);
  assert.equal(C.isTriadProven({ source: true, device: true, screen: true, agree: false }), false);
  assert.equal(C.isTriadProven({ source: true, device: false, screen: true, agree: true }), false);
  assert.equal(C.isTriadProven(null), false);
  assert.equal(C.isTriadProven({}), false);
});
