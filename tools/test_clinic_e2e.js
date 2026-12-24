// E2E Chromium verification for ArchDev Phone Clinic (darkith-omega-clinic.html) & Homekeeper wiring.
// Run: node tools/test_clinic_e2e.js
"use strict";

const { chromium } = require("playwright");
const path = require("path");
const fs = require("fs");

const CLINIC = path.resolve(__dirname, "..", "app", "src", "main", "assets", "darkith-omega-clinic.html");
const SHELL = path.resolve(__dirname, "..", "app", "src", "main", "assets", "homekeeper.html");

function fakeClinicBridge() {
  window.__calls = [];
  window.__fs = {
    "/sdcard/": { d: { "darkith-release.jks": "SECRET_KEY", "Darkith": null, "Download": null } },
    "/sdcard/Darkith/": {
      d: {
        "results": null,
        "clinic_ledger.jsonl": "",
        ".adv_tmp.tmp": "scratch",
        "old1.log": "1", "old2.log": "2", "old3.log": "3", "old4.log": "4", "old5.log": "5", "old6.log": "6"
      }
    },
    "/sdcard/Darkith/results/": {
      d: {
        "darkith_adversarial_omega.json": JSON.stringify({
          schema: "darkith.omega.adversarial.receipt/v1",
          verdict: "PASS",
          passed: 70,
          failed: 0,
          skipped: 1,
          trust_token: "SANDBOX_RAN",
          runtime: "bash",
          device: "TECNO KM4k",
          script_sha256: "7b24cce23015f1e755a404ceb0e5a95f7fedd47c5a3349b5fca977dd1d0d9a0a"
        })
      }
    },
    "/sdcard/Download/": {
      d: {
        "Homekeeper_self_v3.apk": "333",
        "Homekeeper_self_v2.apk": "222",
        "Homekeeper_self_v1.apk": "111",
        "Homekeeper_unsigned_dbg.apk": "u00"
      }
    }
  };
  let statTick = 0;
  const dirOf = (p) => window.__fs[p.endsWith("/") ? p : p + "/"];
  const split = (p) => { const i = p.lastIndexOf("/"); return [p.slice(0, i + 1), p.slice(i + 1)]; };

  window.darkith = {
    sysInfo() {
      window.__calls.push(["sysInfo"]);
      return JSON.stringify({ sdk: 35, release: "15", device: "KM4k", model: "TECNO KM4k", manufacturer: "TECNO", abi: "arm64-v8a", package: "com.darkith.transliaison" });
    },
    memInfo() {
      window.__calls.push(["memInfo"]);
      return JSON.stringify({ total: 4096000000, avail: 1536000000, threshold: 256000000, low: false, pssKb: 98304 });
    },
    signerSignature() {
      window.__calls.push(["signerSignature"]);
      return JSON.stringify({ signer: "a1b2c3d4e5f6070899887766554433221100", device: "devkm4k1234", nonce: "99", sig: "hmacok" });
    },
    hwPermCensus() {
      window.__calls.push(["hwPermCensus"]);
      return JSON.stringify({ dangerousTotal: 8, dangerousGranted: 6, permissions: [], special: { allfiles: true } });
    },
    hwCaps() {
      window.__calls.push(["hwCaps"]);
      return JSON.stringify({ sdk: 35, sensorCount: 12, bluetoothEnabled: true, wifiEnabled: true, nfcPresent: true, nfcEnabled: false, btScanGranted: true });
    },
    hwSensors() {
      window.__calls.push(["hwSensors"]);
      return JSON.stringify({ count: 2, sensors: [{ name: "BMI260 Accel", type: 1, vendor: "Bosch", powerMa: 0.45 }, { name: "STK33562 Light", type: 5, vendor: "Sensortek", powerMa: 0.12 }] });
    },
    hwSensorRead(which) {
      window.__calls.push(["hwSensorRead", which]);
      return JSON.stringify({ sensor: "BMI260 Accel", type: 1, values: [0.11, 0.04, 9.81], accuracy: 3 });
    },
    hwUsb() { return JSON.stringify({ count: 0, devices: [] }); },
    hwNfc() { return JSON.stringify({ present: true, enabled: false }); },
    hwBtBonded() { return JSON.stringify({ count: 1, devices: [{ name: "KM4k Audio", addr: "AA:BB:CC:DD:EE:FF" }] }); },
    hwLanDiscover() { return JSON.stringify({ count: 0, services: [] }); },
    hwOpen(what) { window.__calls.push(["hwOpen", what]); return "OK: opened"; },
    hwPermRequest(mode) { window.__calls.push(["hwPermRequest", mode]); return JSON.stringify({ requested: [] }); },
    getInstalledApps() {
      window.__calls.push(["getInstalledApps"]);
      return JSON.stringify([{ name: "Termux", pkg: "com.termux" }, { name: "Files", pkg: "com.android.documentsui" }]);
    },
    getAppIcon() { return "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg=="; },
    launchApp(pkg) { window.__calls.push(["launchApp", pkg]); return "OK"; },
    webSurfaceClearData(sc) { window.__calls.push(["webSurfaceClearData", sc]); return "OK"; },
    copyText(txt) { window.__calls.push(["copyText", txt]); return "OK"; },
    fileList(p) {
      const d = dirOf(p); if (!d) return "ERROR: not found";
      return JSON.stringify(Object.keys(d.d).sort().map((n, idx) => ({
        name: n,
        type: d.d[n] === null ? "dir" : "file",
        bytes: d.d[n] === null ? 0 : d.d[n].length,
        mtime: 1000 + idx + (n.includes("v3") ? 300 : n.includes("v2") ? 200 : n.includes("v1") ? 100 : 0)
      })));
    },
    fileRead(p) {
      const [dp, n] = split(p); const d = dirOf(dp);
      if (!d || !(n in d.d)) return "ERROR: not found";
      return d.d[n];
    },
    fileWrite(p, c) {
      window.__calls.push(["fileWrite", p]);
      const [dp, n] = split(p); const d = dirOf(dp);
      if (!d) return "ERROR: not found";
      d.d[n] = c; return "OK";
    },
    fileDelete(p) {
      window.__calls.push(["fileDelete", p]);
      const [dp, n] = split(p.replace(/\/$/, "")); const d = dirOf(dp);
      if (!d || !(n in d.d)) return "ERROR: not found";
      delete d.d[n]; return "OK";
    },
    shellExec(cmd) { return this.shellExecT(cmd, 15); },
    shellExecT(cmd) {
      if (cmd.includes("/proc/meminfo")) return "MemTotal: 4000000 kB\nMemAvailable: 1500000 kB\nCached: 400000 kB\n";
      if (cmd.includes("/proc/stat")) {
        statTick++;
        return statTick === 1
          ? "cpu  1000 0 300 4000 0 0 0 0 0 0"
          : "cpu  1280 0 390 4630 0 0 0 0 0 0";
      }
      if (cmd.includes("scaling_cur_freq")) return "2000000\n2000000\n1800000\n1800000\n";
      if (cmd.includes("df -k")) return "Filesystem 1K-blocks Used Available Use% Mounted on\n/dev/fuse 61000000 21000000 40000000 35% /storage/emulated/0\n";
      if (cmd.includes("dumpsys battery")) return "  level: 78\n  temperature: 342\n  voltage: 4120\n  status: 2\n";
      if (cmd.includes("logcat")) return "12-24 06:10:01 I Darkith: Clinic probe nominal";
      return "";
    }
  };
}

(async () => {
  const execPath = process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE || undefined;
  const browser = await chromium.launch(execPath ? { executablePath: execPath } : undefined);
  let pass = 0, fail = 0;
  const ck = (name, ok, detail) => {
    if (ok) { pass++; console.log("PASS " + name); }
    else { fail++; console.log("FAIL " + name + (detail ? " :: " + detail : "")); }
  };

  try {
    const pg = await browser.newPage({ viewport: { width: 390, height: 844 } });
    const errs = [];
    pg.on("pageerror", (e) => errs.push(String(e)));
    await pg.addInitScript(fakeClinicBridge);
    await pg.goto("file://" + CLINIC);
    await pg.waitForTimeout(450);

    // 1. Dashboard telemetry (second Scan All populates CPU delta sparkline + ring)
    await pg.click("#btn-scan-all");
    await pg.waitForTimeout(300);
    const dash = await pg.evaluate(() => ({
      hdr: document.getElementById("hdr-meta").textContent,
      cpuPct: document.getElementById("cpu-pct").textContent,
      ramHead: document.getElementById("ram-headline").textContent,
      batTemp: document.getElementById("bat-temp").textContent,
      sig: document.getElementById("sig-status").textContent,
      overflowX: document.documentElement.scrollWidth > document.documentElement.clientWidth
    }));
    ck("Dashboard reads real bridge model, CPU delta, RAM, temp & zero mobile overflow",
      /TECNO KM4k/.test(dash.hdr) && /%/.test(dash.cpuPct) && /GB/.test(dash.ramHead) && /34\.2 °C/.test(dash.batTemp) && dash.sig === "HMAC_BOUND" && !dash.overflowX,
      JSON.stringify(dash));

    // 2. Sanitizer & M01
    await pg.click('[data-tab="sanitizer"]');
    await pg.waitForTimeout(200);
    const sanBefore = await pg.evaluate(() => ({
      m01Shown: getComputedStyle(document.getElementById("m01-banner")).display !== "none",
      m01Msg: document.getElementById("m01-msg").textContent,
      sum: document.getElementById("san-summary").textContent
    }));
    ck("Sanitizer flags M01 exposed .jks in shared storage and finds scoped disposable junk",
      sanBefore.m01Shown && /darkith-release\.jks/.test(sanBefore.m01Msg) && /4 disposable/.test(sanBefore.sum),
      JSON.stringify(sanBefore));

    await pg.click("#btn-clean-selected");
    await pg.waitForTimeout(250);
    const sanAfter = await pg.evaluate(() => ({
      jksPreserved: "/sdcard/" in window.__fs && "darkith-release.jks" in window.__fs["/sdcard/"].d,
      v3Preserved: "Homekeeper_self_v3.apk" in window.__fs["/sdcard/Download/"].d,
      v2Preserved: "Homekeeper_self_v2.apk" in window.__fs["/sdcard/Download/"].d,
      v1Deleted: !("Homekeeper_self_v1.apk" in window.__fs["/sdcard/Download/"].d),
      tmpDeleted: !(".adv_tmp.tmp" in window.__fs["/sdcard/Darkith/"].d),
      receipt: document.getElementById("san-receipt").textContent
    }));
    ck("Sanitizer cleans stale v1 APK & .tmp while preserving M01 .jks and latest 2 APKs",
      sanAfter.jksPreserved && sanAfter.v3Preserved && sanAfter.v2Preserved && sanAfter.v1Deleted && sanAfter.tmpDeleted,
      JSON.stringify(sanAfter));

    // 3. Hardware & Apps
    await pg.click('[data-tab="hardware"]');
    await pg.click("#btn-hw-probe");
    await pg.click("#btn-load-sensors");
    await pg.click("#btn-read-sensor");
    await pg.click("#btn-load-apps");
    await pg.waitForTimeout(250);
    const hw = await pg.evaluate(() => ({
      capsText: document.getElementById("hw-caps-kv").textContent,
      probeOut: document.getElementById("hw-probe-out").textContent,
      sensors: document.getElementById("sensors-list").textContent,
      apps: document.getElementById("apps-list").textContent
    }));
    ck("Apps & HW tab probes radios, reads live sensor JSON, and loads installed apps",
      /12/.test(hw.capsText) && /9\.81/.test(hw.probeOut) && /BMI260/.test(hw.sensors) && /Termux/.test(hw.apps),
      JSON.stringify(hw));

    // 4. Bench & Logcat + TermKit HKNav routing
    await pg.click('[data-tab="bench"]');
    await pg.click("#btn-load-adv");
    await pg.click("#btn-load-logcat");
    await pg.waitForTimeout(200);
    const bench = await pg.evaluate(() => ({
      sum: document.getElementById("adv-summary").textContent,
      out: document.getElementById("bench-logcat-out").textContent
    }));
    ck("Bench tab reads adversarial JSON receipt and samples logcat",
      /70 pass/.test(bench.sum) && /Clinic probe nominal/.test(bench.out),
      JSON.stringify(bench));

    // 5. Omega Vault (L0-L4 + F-01 + L1 tamper + L2 DKC1 POC-03/04/05)
    await pg.click('[data-tab="vault"]');
    await pg.click("#btn-append-clinical");
    await pg.fill("#sm-req", "");
    await pg.selectOption("#sm-disp", "CLEARED");
    await pg.click("#btn-append-smith"); // must fail F-01 & keep count=1
    await pg.waitForTimeout(150);
    const countAfterF01 = await pg.evaluate(() => document.getElementById("ledger-status").textContent);
    await pg.fill("#sm-req", "Verify device telemetry");
    await pg.click("#btn-append-smith"); // now valid -> count=2
    await pg.click("#btn-verify-chain");
    await pg.fill("#cap-pass", "km4k-secret-2026");
    await pg.click("#btn-seal-capsule");
    await pg.waitForTimeout(450);
    const vaultSeal = await pg.evaluate((cBefore) => ({
      countAfterF01: cBefore,
      ledgerStatus: document.getElementById("ledger-status").textContent,
      capOut: document.getElementById("cap-out").textContent,
      paper: document.getElementById("paper-card").textContent
    }), countAfterF01);
    ck("Vault enforces F-01 CLEARED block, builds verified L1 hash chain, and seals DKC1 capsule",
      /1 entry/.test(vaultSeal.countAfterF01) && /CHAIN_OK \(2 entries\)/.test(vaultSeal.ledgerStatus) && /SEALED_DKC1/.test(vaultSeal.capOut) && /#2/.test(vaultSeal.paper),
      JSON.stringify(vaultSeal));

    await pg.click("#btn-unlock-capsule");
    await pg.waitForTimeout(350);
    const unlocked = await pg.textContent("#cap-out");
    ck("Vault unlocks sealed DKC1 capsule with matching owner passphrase", /UNLOCKED OK/.test(unlocked), unlocked);

    // 6. Homekeeper Shell Integration check
    const pgShell = await browser.newPage({ viewport: { width: 390, height: 844 } });
    pgShell.on("pageerror", (e) => errs.push(String(e)));
    await pgShell.addInitScript(fakeClinicBridge);
    await pgShell.goto("file://" + SHELL);
    await pgShell.waitForTimeout(1200);
    const shellCheck = await pgShell.evaluate(async () => {
      await App.resolve("aegis://asset/darkith-omega-clinic.html");
      const wins = App.winList().map((w) => w.uri);
      const hasDrawerTile = App.apps.some((a) => a.id === "app_clinic" && /darkith-omega-clinic/.test(a.action));
      return { wins, hasDrawerTile };
    });
    ck("Homekeeper launcher opens Phone Clinic cleanly from drawer/resolve",
      shellCheck.hasDrawerTile && shellCheck.wins.some((u) => /darkith-omega-clinic\.html/.test(u)),
      JSON.stringify(shellCheck));

    ck("zero uncaught page errors across Clinic and Homekeeper shell", errs.length === 0, errs.join(" | "));
  } finally {
    await browser.close();
  }

  console.log(`\n${pass} passed, ${fail} failed  [SANDBOX_RAN · Chromium + fake bridge · not DEVICE_RAN]`);
  process.exit(fail ? 1 : 0);
})();
