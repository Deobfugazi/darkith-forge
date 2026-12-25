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

test("parseCpuFreqs rejects blank/offline entries without NaNM and formatMa strips IEEE-754 noise", () => {
  const f1 = C.parseCpuFreqs("2000000\n\noffline\n1800000\n0\n");
  assert.deepEqual(Array.from(f1.mhzList), [2000, 1800]);
  assert.equal(f1.formatted, "2000M · 1800M");
  assert.ok(!/NaN/.test(f1.formatted));

  const f2 = C.parseCpuFreqs("Permission denied\n\n");
  assert.equal(f2.formatted, "SELINUX_RESTRICTED");
  assert.equal(f2.mhzList.length, 0);

  assert.equal(C.formatMa(0.0010000000474974513), "0.001 mA");
  assert.equal(C.formatMa(0.45), "0.45 mA");
  assert.equal(C.formatMa(0), "0 mA");
  assert.equal(C.formatMa(NaN), "—");
});

test("parseLoadAvg, parseThermalZones, and parsePsOutput classify kernel/system vs user packages", () => {
  const la = C.parseLoadAvg("1.42 0.95 0.72 3/1024 18231");
  assert.equal(la.l1, 1.42);
  assert.equal(la.running, 3);
  assert.equal(la.totalEntities, 1024);

  const tz = C.parseThermalZones("thermal_zone0:soc_thermal=44800\nthermal_zone1:battery=34200\n");
  assert.equal(tz.length, 2);
  assert.equal(tz[0].type, "soc_thermal");
  assert.equal(tz[0].tempC, 44.8);

  const procs = C.parsePsOutput([
    "PID USER RSS ARGS",
    "101 root 4096 [kworker/u16:2]",
    "2040 u0_a211 180000 com.darkith.transliaison",
    "3112 u0_a198 124000 org.mozilla.firefox",
    "912 system 88000 system_server",
  ].join("\n"), "com.darkith.transliaison");

  assert.equal(procs.length, 4);
  const ff = procs.find((p) => p.pkg === "org.mozilla.firefox");
  const selfP = procs.find((p) => p.pkg === "com.darkith.transliaison");
  const sysP = procs.find((p) => p.cmd === "system_server");
  assert.equal(ff.isSystem, false);
  assert.equal(ff.isProtected, false);
  assert.equal(selfP.isProtected, true);
  assert.equal(sysP.isSystem, true);
  assert.equal(sysP.isProtected, true);
});

test("configurable retention, deep large/duplicate scanner, and CR-04 security audit", () => {
  const sample = [
    { path: "/sdcard/darkith-release.jks", bytes: 2048, mtime: 900 },
    { path: "/sdcard/Download/App_v3.apk", bytes: 36000000, mtime: 300 },
    { path: "/sdcard/Download/App_v2.apk", bytes: 35000000, mtime: 200 },
    { path: "/sdcard/Download/App_v1.apk", bytes: 34000000, mtime: 100 },
    { path: "/sdcard/Pictures/photo_copy.png", bytes: 15000000, mtime: 500 },
    { path: "/sdcard/Download/photo_copy.png", bytes: 15000000, mtime: 400 },
    { path: "/sdcard/Download/empty.bin", bytes: 0, mtime: 50 },
    { path: "/sdcard/Darkith/clinic_ledger.jsonl", bytes: 0, mtime: 55 },
  ];

  const strictPlan = C.classifySanitizeCandidates(sample, { keepApks: 1, keepLogs: 3, cleanTmp: true });
  const staleNames = strictPlan.disposable.map((x) => x.name);
  assert.ok(staleNames.includes("App_v2.apk"));
  assert.ok(staleNames.includes("App_v1.apk"));
  assert.ok(strictPlan.criticalM01.some((x) => x.name === "darkith-release.jks"));

  const deep = C.findLargeAndDuplicateFiles(sample, 10 * 1024 * 1024);
  assert.equal(deep.largeFiles.length, 5);
  assert.equal(deep.zeroFiles.length, 1);
  assert.equal(deep.zeroFiles[0].name, "empty.bin");
  assert.equal(deep.duplicateGroups.length, 1);
  assert.equal(deep.duplicateGroups[0].name, "photo_copy.png");
  assert.ok(!deep.largeFiles.some((f) => /\.jks$/i.test(f.name)));

  const critSec = C.evaluateSecurityScan({
    m01Count: 1,
    unsignedApks: 1,
    signerAvailable: true,
    signerVerified: true,
    dangerousGranted: 6,
    dangerousTotal: 8,
    allFilesGranted: true,
  });
  assert.equal(critSec.verdict, "CRITICAL_RISK");

  const okSec = C.evaluateSecurityScan({
    m01Count: 0,
    unsignedApks: 0,
    signerAvailable: true,
    signerVerified: true,
    dangerousGranted: 8,
    dangerousTotal: 8,
    allFilesGranted: true,
  });
  assert.equal(okSec.verdict, "VERIFIED");
});

test("NT XXII 5-tier debloat formulary resolves tiers, cycles, missing replacements, provenance, and SHA-256 idempotency", async () => {
  const formularyPath = path.resolve(__dirname, "..", "proof", "debloat_formulary.json");
  const formulary = JSON.parse(fs.readFileSync(formularyPath, "utf8"));

  // Frozen TECNO entries in built-in DEBLOAT_FORMULARY_V1
  assert.equal(C.triageDebloatPackage("com.transsion.carlcare", new Set(), C.DEBLOAT_FORMULARY_V1).tier, "ADMIT");
  assert.equal(C.triageDebloatPackage("com.transsion.software.anticross.enhancetimer", new Set(), C.DEBLOAT_FORMULARY_V1).tier, "ADMIT_WITH_RISK");
  assert.equal(C.triageDebloatPackage("com.transsion.software.anticross.antimonitor", new Set(), C.DEBLOAT_FORMULARY_V1).tier, "REFUSE_CORE");
  assert.equal(C.triageDebloatPackage("com.android.systemui", new Set(), C.DEBLOAT_FORMULARY_V1).tier, "REFUSE_SYSTEM");
  const unclass = C.triageDebloatPackage("com.unknown.mystery", new Set(), C.DEBLOAT_FORMULARY_V1);
  assert.equal(unclass.tier, "REFUSE_UNCLASSIFIED");
  assert.equal(unclass.coordinate, "not_in_formulary:com.unknown.mystery");

  // Transitive dependency, cycle detection, replacement present vs missing against full JSON formulary
  const cyc = C.triageDebloatPackage("com.example.a", new Set(["com.example.a", "com.example.b"]), formulary);
  assert.equal(cyc.tier, "REFUSE_CORE");
  assert.ok(cyc.coordinate.includes("cyclic_dependency"));

  const depFwk = C.triageDebloatPackage("com.example.dep_on_fwk", new Set(["com.example.dep_on_fwk", "com.transsion.tranfacfwk"]), formulary);
  assert.equal(depFwk.tier, "REFUSE_CORE");
  assert.ok(depFwk.coordinate.startsWith("transitive_dep:com.transsion.tranfacfwk:"));

  assert.equal(C.triageDebloatPackage("com.example.replaceable", new Set(), formulary).tier, "REFUSE_CORE");
  assert.equal(C.triageDebloatPackage("com.example.replaceable", new Set(["com.example.replacement"]), formulary).tier, "ADMIT");

  // Cross-language SHA-256 parity with tools/debloat_formulary.py & proof/debloat_golden_vectors.json
  const k = await C.debloatIdempotencyKey("com.transsion.carlcare", "disable", "deadbeef1234", "tecno-km4k-01");
  assert.equal(k, "89c433f861726e5f96a656ec4efb28eae29a1ec75f7106f91444e5051981f337");

  // Ledger refusal, confirmation gate, and idempotent replay
  const ledger = {};
  let execCount = 0;
  const execFn = (pkg, act) => { execCount++; return { ok: true, pkg, act }; };

  const refused = await C.applyDebloatLedger("com.android.systemui", "disable", { tier: "REFUSE_SYSTEM", coordinate: "system_partition:com.android.systemui" }, "s1", "d1", ledger, execFn, true);
  assert.equal(refused.status, "REFUSED");
  assert.equal(execCount, 0);

  const needConfirm = await C.applyDebloatLedger("com.transsion.software.anticross.spec", "disable", { tier: "ADMIT_WITH_RISK", coordinate: "admit_with_risk:spec" }, "s1", "d1", ledger, execFn, false);
  assert.equal(needConfirm.status, "CONFIRMATION_REQUIRED");
  assert.equal(execCount, 0);

  const applied1 = await C.applyDebloatLedger("com.transsion.carlcare", "disable", { tier: "ADMIT", coordinate: "admit_verified:com.transsion.carlcare" }, "s1", "d1", ledger, execFn, false);
  const applied2 = await C.applyDebloatLedger("com.transsion.carlcare", "disable", { tier: "ADMIT", coordinate: "admit_verified:com.transsion.carlcare" }, "s1", "d1", ledger, execFn, false);
  assert.equal(applied1.status, "APPLIED");
  assert.equal(applied1.idempotent_replay, false);
  assert.equal(applied2.idempotent_replay, true);
  assert.equal(applied1.idempotency_key, applied2.idempotency_key);
  assert.equal(execCount, 1);
});


