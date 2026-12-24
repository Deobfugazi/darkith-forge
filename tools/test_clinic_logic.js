// Pure unit tests for ArchDev Phone Clinic core logic (extracted directly from darkith-omega-clinic.html).
// Run: node --test tools/test_clinic_logic.js
"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const { webcrypto } = require("node:crypto");

const HTML_PATH = path.resolve(__dirname, "..", "app", "src", "main", "assets", "darkith-omega-clinic.html");
const html = fs.readFileSync(HTML_PATH, "utf8");
const m = /\/\* CLINIC_CORE:BEGIN \*\/([\s\S]*?)\/\* CLINIC_CORE:END \*\//.exec(html);
if (!m) {
  throw new Error("CLINIC_CORE markers not found in darkith-omega-clinic.html");
}

const sandbox = {
  globalThis: null,
  crypto: webcrypto,
  TextEncoder,
  TextDecoder,
  btoa: (s) => Buffer.from(s, "binary").toString("base64"),
  atob: (s) => Buffer.from(s, "base64").toString("binary"),
};
sandbox.globalThis = sandbox;
vm.runInNewContext(m[1], sandbox);
const C = sandbox.ClinicCore;

test("parsers handle Android meminfo, /proc/stat delta, df -k, and dumpsys battery", () => {
  const mem = C.parseMemInfo(
    JSON.stringify({ total: 4000000000, avail: 1200000000, pssKb: 92160, low: false }),
    "MemTotal:        3906250 kB\nMemAvailable:    1171875 kB\nCached:           524288 kB\n"
  );
  assert.equal(mem.total, 4000000000);
  assert.equal(mem.avail, 1200000000);
  assert.equal(mem.pssKb, 92160);
  assert.equal(mem.cached, 524288 * 1024);
  assert.equal(mem.source, "BRIDGE");

  const p1 = C.parseCpuLine("cpu  1000 10 300 4000 50 0 0 0 0 0");
  const p2 = C.parseCpuLine("cpu  1200 10 400 4700 50 0 0 0 0 0");
  const pct = C.computeCpuDelta(p1, p2);
  // dt = 1000, di = 700 -> 30.0%
  assert.equal(pct, 30);

  const df = C.parseStorageDf("Filesystem 1K-blocks Used Available Use% Mounted on\n/dev/fuse 61000000 21000000 40000000 35% /storage/emulated/0");
  assert.equal(df.totalBytes, 61000000 * 1024);
  assert.equal(df.availBytes, 40000000 * 1024);
  assert.equal(df.mount, "/storage/emulated/0");

  const bat = C.parseBatteryDump("  level: 84\n  temperature: 337\n  voltage: 4180\n  status: 2\n");
  assert.equal(bat.level, 84);
  assert.equal(bat.tempC, 33.7);
  assert.equal(bat.voltageMv, 4180);
  assert.equal(bat.status, "Charging");
});

test("sanitizer classifier flags M01 exposed keys, protects newest 2 APKs and 5 logs, marks scoped junk disposable", () => {
  const sample = [
    { path: "/sdcard/darkith-release.jks", bytes: 2048, mtime: 900 },
    { path: "/sdcard/Download/homekeeper_unsigned.apk", bytes: 10000, mtime: 500 },
    { path: "/sdcard/Download/Homekeeper_self_v3.apk", bytes: 36000000, mtime: 300 },
    { path: "/sdcard/Download/Homekeeper_self_v2.apk", bytes: 35000000, mtime: 200 },
    { path: "/sdcard/Download/Homekeeper_self_v1.apk", bytes: 34000000, mtime: 100 },
    { path: "/sdcard/Darkith/clinic_ledger.jsonl", bytes: 4096, mtime: 400 },
    { path: "/sdcard/Darkith/.adv_scratch.tmp", bytes: 512, mtime: 350 },
    { path: "/sdcard/Darkith/old1.log", bytes: 100, mtime: 1 },
    { path: "/sdcard/Darkith/old2.log", bytes: 100, mtime: 2 },
    { path: "/sdcard/Darkith/old3.log", bytes: 100, mtime: 3 },
    { path: "/sdcard/Darkith/old4.log", bytes: 100, mtime: 4 },
    { path: "/sdcard/Darkith/old5.log", bytes: 100, mtime: 5 },
    { path: "/sdcard/Darkith/old6.log", bytes: 100, mtime: 6 },
  ];

  const plan = C.classifySanitizeCandidates(sample);
  assert.equal(plan.criticalM01.length, 1);
  assert.equal(plan.criticalM01[0].name, "darkith-release.jks");
  assert.equal(plan.criticalM01[0].rule, "M01_EXPOSED_KEY");

  const dispNames = Array.from(plan.disposable.map((x) => x.name)).sort();
  assert.deepEqual(dispNames, [
    ".adv_scratch.tmp",
    "Homekeeper_self_v1.apk",
    "homekeeper_unsigned.apk",
    "old1.log",
  ]);

  const protNames = Array.from(plan.protectedFiles.map((x) => x.name));
  assert.ok(protNames.includes("Homekeeper_self_v3.apk"));
  assert.ok(protNames.includes("Homekeeper_self_v2.apk"));
  assert.ok(protNames.includes("clinic_ledger.jsonl"));
  assert.ok(!dispNames.includes("darkith-release.jks"));
});

test("BMI bounds and Truthful Smith F-01 attribution gate", () => {
  const goodBmi = C.computeBmi(170, 68);
  assert.equal(goodBmi.ok, true);
  assert.equal(goodBmi.bmi, 23.5);
  assert.match(goodBmi.disclaimer, /NOT medical diagnosis/);

  assert.equal(C.computeBmi(10, 68).ok, false);
  assert.equal(C.computeBmi(170, 1).ok, false);

  const f01Reject = C.validateSmithEntry({
    bearer: "worker_01",
    requirement: "",
    imposer: "owner",
    duration_seconds: 120,
    disposition: "CLEARED",
  });
  assert.equal(f01Reject.ok, false);
  assert.equal(f01Reject.falsifier, "F-01");

  const f01Accept = C.validateSmithEntry({
    bearer: "worker_01",
    requirement: "Clinic check",
    imposer: "owner",
    duration_seconds: 120,
    disposition: "CLEARED",
    std_id: "STD-PEAK-1",
  });
  assert.equal(f01Accept.ok, true);
});

test("L1 SHA-256 hash chain append, verify, and 1-field tamper detection", async () => {
  let chain = [];
  chain = await C.appendLedgerEntry(chain, "HEALTH_SNAPSHOT", { blood_type: "O+", bmi: 23.5 });
  chain = await C.appendLedgerEntry(chain, "TIME_LABOR", { bearer: "w1", requirement: "scan", imposer: "owner", duration_seconds: 60 });

  const ok = await C.verifyLedgerChain(chain);
  assert.equal(ok.ok, true);
  assert.equal(ok.count, 2);

  const tampered = JSON.parse(JSON.stringify(chain));
  tampered[0].payload.blood_type = "AB-";
  const fail = await C.verifyLedgerChain(tampered);
  assert.equal(fail.ok, false);
  assert.equal(fail.brokenSeq, 1);
});

test("L2 DKC1 AES-256-GCM capsule encrypts with zero plaintext leak, roundtrips, and rejects 1-byte tamper", async () => {
  const pass = "darkith-km4k-recovery-key";
  const secretText = JSON.stringify({
    blood_type: "O+",
    allergies: "PENICILLIN_ANAPHYLAXIS",
    smith_seq: 42,
  });

  const enc = await C.encryptCapsule(secretText, pass);
  const leakCheck = C.inspectCapsuleNoLeak(enc.capsuleBytes, ["PENICILLIN_ANAPHYLAXIS", "smith_seq", "O+"]);
  assert.equal(leakCheck.ok, true);
  assert.deepEqual(Array.from(leakCheck.leakedTokens), []);

  const dec = await C.decryptCapsule(enc.capsuleBytes, pass);
  assert.equal(dec.plaintextSha256, enc.plaintextSha256);
  assert.equal(dec.plaintextText, secretText);

  // Wrong passphrase fails
  await assert.rejects(() => C.decryptCapsule(enc.capsuleBytes, "wrong-pass"), /MAC_VERIFICATION_FAILED/);

  // 1-byte tamper fails
  const corrupted = new Uint8Array(enc.capsuleBytes);
  corrupted[corrupted.length - 4] ^= 0x01;
  await assert.rejects(() => C.decryptCapsule(corrupted, pass), /MAC_VERIFICATION_FAILED/);
});
