// E2E Chromium verification for ArchDev Phone Clinic (darkith-omega-clinic.html) & Homekeeper wiring.
// Run: node tools/test_clinic_e2e.js
"use strict";

const { chromium } = require("playwright");
const path = require("path");
const fs = require("fs");
const http = require("http");

const ASSETS = path.resolve(__dirname, "..", "app", "src", "main", "assets");
const CLINIC = path.join(ASSETS, "darkith-omega-clinic.html");
const DEFAULT_CHROME = "/ms-playwright/chromium_headless_shell-1247/chrome-headless-shell-linux64/chrome-headless-shell";

function startStatic() {
  const mime = { ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".css": "text/css; charset=utf-8", ".png": "image/png", ".svg": "image/svg+xml" };
  return new Promise((resolve) => {
    const srv = http.createServer((req, res) => {
      const clean = decodeURIComponent((req.url || "/").split("?")[0]);
      if (clean === "/embed-host") {
        res.writeHead(200, { "Content-Type": "text/html; charset=utf-8" });
        res.end('<!doctype html><html><body style="margin:0"><iframe id="f" src="/darkith-omega-clinic.html" style="width:390px;height:700px;border:0"></iframe></body></html>');
        return;
      }
      const fp = path.join(ASSETS, clean === "/" ? "homekeeper.html" : clean);
      if (!fp.startsWith(ASSETS) || !fs.existsSync(fp) || fs.statSync(fp).isDirectory()) {
        res.writeHead(404); res.end("not found"); return;
      }
      let data = fs.readFileSync(fp);
      if (path.basename(fp) === "homekeeper.html") {
        data = Buffer.from(data.toString("utf8").replace(/file:\/\/\/android_asset\//g, "/"));
      }
      res.writeHead(200, { "Content-Type": mime[path.extname(fp)] || "application/octet-stream" });
      res.end(data);
    });
    srv.listen(0, "127.0.0.1", () => resolve({ srv, url: `http://127.0.0.1:${srv.address().port}` }));
  });
}

function fakeClinicBridge(opts) {
  const restrictProcStat = !!(opts && opts.restrictProcStat);
  window.__calls = [];
  window.__fs = {
    "/sdcard/": { d: { "darkith-release.jks": "SECRET_KEY", "Darkith": null, "Download": null, "Pictures": null, "DCIM": null, "Movies": null } },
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
        "Homekeeper_unsigned_dbg.apk": "u00",
        "huge_backup.bin": 14 * 1024 * 1024,
        "shared_asset.png": 1200000,
        "empty_artifact.bin": 0
      }
    },
    "/sdcard/Pictures/": {
      d: {
        "shared_asset.png": 1200000
      }
    },
    "/sdcard/DCIM/": { d: {} },
    "/sdcard/Movies/": { d: {} }
  };
  let statTick = 0;
  const dirOf = (p) => window.__fs[p.endsWith("/") ? p : p + "/"];
  const split = (p) => { const i = p.lastIndexOf("/"); return [p.slice(0, i + 1), p.slice(i + 1)]; };

  const appsDetailed = [
    { name: "Darkith Homekeeper", pkg: "com.darkith.transliaison", system: false, launchable: true, enabled: true, self: true, versionName: "5.3.1", apkBytes: 36290000, targetSdk: 35, lastUpdateMs: 1765850000000 },
    { name: "Termux", pkg: "com.termux", system: false, launchable: true, enabled: true, self: false, versionName: "0.118", apkBytes: 98000000, targetSdk: 34, lastUpdateMs: 1765840000000 },
    { name: "Carlcare Service", pkg: "com.transsion.carlcare", system: false, launchable: true, enabled: true, self: false, versionName: "7.0.1", apkBytes: 18000000, targetSdk: 34, lastUpdateMs: 1765830000000 },
    { name: "EnhanceTimer", pkg: "com.transsion.software.anticross.enhancetimer", system: true, launchable: false, enabled: true, self: false, versionName: "1.2.0", apkBytes: 4200000, targetSdk: 35, lastUpdateMs: 1765820000000 },
    { name: "Files", pkg: "com.android.documentsui", system: true, launchable: true, enabled: true, self: false, versionName: "15", apkBytes: 12000000, targetSdk: 35, lastUpdateMs: 1765000000000 },
    { name: "System UI", pkg: "com.android.systemui", system: true, launchable: false, enabled: true, self: false, versionName: "15", apkBytes: 51200000, targetSdk: 35, lastUpdateMs: 1765000000000 }
  ];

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
      return JSON.stringify({
        sdk: 35,
        abi: "arm64-v8a",
        hardware: "mt6768",
        board: "KM4k",
        socModel: "Helio G81-Ultra",
        cores: 8,
        cpuFreqsKhz: [2000000, 1800000, 1500000, 1200000],
        cpuFreqState: "OK",
        display: { widthPx: 720, heightPx: 1600, widthDp: 360, heightDp: 800, refreshHz: 90, ppi: 263, densityDpi: 320, physicalInches: 6.67 },
        audio: { sampleRateHz: 48000, framesPerBuffer: 192, lowLatency: true },
        codecs: { video: { avc: { hwDec: true, hwEnc: true }, hevc: { hwDec: true, hwEnc: false } } },
        memory: { zramUsedBytes: 536870912, zramTotalBytes: 2147483648, zramState: "OK", sdCard: { totalBytes: 64000000000, freeBytes: 32000000000, path: "/storage/XXXX/Android/data/com.darkith.transliaison/files" } },
        sensorCount: 12,
        bluetoothEnabled: true,
        wifiEnabled: true,
        nfcPresent: true,
        nfcEnabled: false,
        btScanGranted: true
      });
    },
    hwSensors() {
      window.__calls.push(["hwSensors"]);
      return JSON.stringify({
        count: 3,
        sensors: [
          { name: "BMI260 Accel", type: 1, vendor: "Bosch", powerMa: 0.45 },
          { name: "STK33562 Light", type: 5, vendor: "Sensortek", powerMa: 0.0010000000474974513 },
          { name: "MMC5603 Mag", type: 2, vendor: "MEMSIC", powerMa: 0.12 }
        ]
      });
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
      return JSON.stringify(appsDetailed.filter((a) => !a.system));
    },
    pkgListDetailed(includeSystem) {
      window.__calls.push(["pkgListDetailed", includeSystem]);
      return JSON.stringify(includeSystem ? appsDetailed : appsDetailed.filter((a) => !a.system));
    },
    openAppDetails(pkg) { window.__calls.push(["openAppDetails", pkg]); return "OK"; },
    pkgUninstall(pkg) { window.__calls.push(["pkgUninstall", pkg]); return "OK"; },
    pkgKillBackground(pkg) { window.__calls.push(["pkgKillBackground", pkg]); return "OK"; },
    getAppIcon() { return "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg=="; },
    launchApp(pkg) { window.__calls.push(["launchApp", pkg]); return "OK"; },
    webSurfaceClearData(sc) { window.__calls.push(["webSurfaceClearData", sc]); return "OK"; },
    copyText(txt) { window.__calls.push(["copyText", txt]); return "OK"; },
    osOwnershipStatus() {
      window.__calls.push(["osOwnershipStatus"]);
      return JSON.stringify({
        pkg: "com.darkith.transliaison",
        uid: 10312,
        pid: 18420,
        seLinux: "u:r:untrusted_app:s0:c56,c257,c512,c768",
        isDeviceOwner: false,
        isProfileOwner: false,
        isAdminActive: false,
        isSystemUser: true,
        allFilesAccess: true,
        canInstallPackages: true,
        batteryExempt: true,
        adbEnabled: false,
        adbWifiEnabled: true,
        developerOptions: true,
        appManagerInstalled: true,
        shizukuInstalled: false,
        apkCertSha256: "a1b2c3d4e5f6070899887766554433221100",
        repackCertSha256: "ffff0000eeee1111dddd2222cccc3333bbbb",
        signingCertsMatch: false,
        sdcardNoexec: true,
        nativeLibDir: "/data/app/darkith/lib/arm64",
        filesDir: "/data/user/0/com.darkith.transliaison/files"
      });
    },
    clearDeviceOwner(tok) {
      window.__calls.push(["clearDeviceOwner", tok]);
      return tok === "CLEAR_DEVICE_OWNER" ? "ERROR: com.darkith.transliaison is not active Device Owner (uid=10312)" : "ERROR: confirmation token required (pass 'CLEAR_DEVICE_OWNER')";
    },
    openSystemOwnerGate(target) {
      window.__calls.push(["openSystemOwnerGate", target]);
      return "OK: opened " + target;
    },
    fileList(p) {
      const d = dirOf(p); if (!d) return "ERROR: not found";
      return JSON.stringify(Object.keys(d.d).sort().map((n, idx) => {
        const val = d.d[n];
        const sz = val === null ? 0 : (typeof val === "number" ? val : String(val).length);
        return {
          name: n,
          type: val === null ? "dir" : "file",
          bytes: sz,
          mtime: 1000 + idx + (n.includes("v3") ? 300 : n.includes("v2") ? 200 : n.includes("v1") ? 100 : 0)
        };
      }));
    },
    fileRead(p) {
      const [dp, n] = split(p); const d = dirOf(dp);
      if (!d || !(n in d.d)) return "ERROR: not found";
      return typeof d.d[n] === "string" ? d.d[n] : "";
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
        if (restrictProcStat) return "";
        statTick++;
        return statTick === 1
          ? "cpu  1000 0 300 4000 0 0 0 0 0 0"
          : "cpu  1280 0 390 4630 0 0 0 0 0 0";
      }
      if (cmd.includes("/proc/loadavg")) return "0.84 0.72 0.65 2/910 14210\n";
      if (cmd.includes("thermal_zone")) return "thermal_zone0:soc_thermal=41200\nthermal_zone1:battery=34200\n";
      if (cmd.includes("scaling_cur_freq")) return "2000000\n\noffline\n1800000\n";
      if (cmd.includes("df -k")) return "Filesystem 1K-blocks Used Available Use% Mounted on\n/dev/fuse 61000000 21000000 40000000 35% /storage/emulated/0\n";
      if (cmd.includes("dumpsys battery")) return "  level: 78\n  temperature: 342\n  voltage: 4120\n  status: 2\n";
      if (cmd.includes("ps -A")) return "PID USER RSS ARGS\n2040 u0_a211 190000 com.darkith.transliaison\n3210 u0_a199 145000 com.termux\n910 system 82000 system_server\n";
      if (cmd.includes("logcat")) return "12-24 06:10:01 I Darkith: Clinic probe nominal";
      return "";
    }
  };
}

(async () => {
  const { srv, url: baseUrl } = await startStatic();
  const execPath = process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE || (fs.existsSync(DEFAULT_CHROME) ? DEFAULT_CHROME : undefined);
  const browser = await chromium.launch({ executablePath: execPath, args: ["--no-sandbox", "--disable-dev-shm-usage"] });
  let pass = 0, fail = 0;
  const ck = (name, ok, detail) => {
    if (ok) { pass++; console.log("PASS " + name); }
    else { fail++; console.log("FAIL " + name + (detail ? " :: " + detail : "")); }
  };

  try {
    const pg = await browser.newPage({ viewport: { width: 390, height: 844 } });
    const errs = [];
    pg.on("pageerror", (e) => errs.push(String((e && e.stack) || e)));
    await pg.addInitScript(fakeClinicBridge, { restrictProcStat: false });
    await pg.goto("file://" + CLINIC);
    await pg.waitForTimeout(450);

    // 1. Dashboard telemetry + interactive scan splash + zero NaNM + zero Shizuku/ADB/Magisk
    await pg.click("#btn-scan-all");
    await pg.waitForTimeout(350);
    const dash = await pg.evaluate(() => ({
      hdr: document.getElementById("hdr-meta").textContent,
      cpuPct: document.getElementById("cpu-pct").textContent,
      cpuFreqs: document.getElementById("cpu-freqs").textContent,
      ramHead: document.getElementById("ram-headline").textContent,
      batTemp: document.getElementById("bat-temp").textContent,
      sig: document.getElementById("sig-status").textContent,
      splashOpen: document.getElementById("scan-splash").classList.contains("is-open"),
      splashTitle: document.getElementById("splash-title").textContent,
      bodyText: document.body.innerText,
      overflowX: document.documentElement.scrollWidth > document.documentElement.clientWidth
    }));
    ck("Dashboard reads real bridge model, CPU delta, RAM, temp & zero mobile overflow",
      /TECNO KM4k/.test(dash.hdr) && /%/.test(dash.cpuPct) && /GB/.test(dash.ramHead) && /34\.2 °C/.test(dash.batTemp) && dash.sig === "HMAC_BOUND" && !dash.overflowX,
      JSON.stringify({ hdr: dash.hdr, cpuPct: dash.cpuPct, ramHead: dash.ramHead, batTemp: dash.batTemp, sig: dash.sig, overflowX: dash.overflowX }));
    ck("No NaNM CPU freqs and interactive splash completes cleanly",
      !/NaN/.test(dash.cpuFreqs) && /2000M · 1800M/.test(dash.cpuFreqs) && dash.splashOpen && /Complete/i.test(dash.splashTitle),
      JSON.stringify({ cpuFreqs: dash.cpuFreqs, splashOpen: dash.splashOpen, splashTitle: dash.splashTitle }));
    ck("Zero outsourced dependencies (no Shizuku / Magisk / ADB instructions)",
      !/shizuku|magisk|adb shell/i.test(dash.bodyText),
      "found forbidden external tool text");

    // 2. Sanitizer, Configurable Retention & Deep Audit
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
      tmpDeleted: !(".adv_tmp.tmp" in window.__fs["/sdcard/Darkith/"].d)
    }));
    ck("Sanitizer cleans stale v1 APK & .tmp while preserving M01 .jks and latest 2 APKs",
      sanAfter.jksPreserved && sanAfter.v3Preserved && sanAfter.v2Preserved && sanAfter.v1Deleted && sanAfter.tmpDeleted,
      JSON.stringify(sanAfter));

    // Change retention policy to Keep newest 1 APK -> v2 becomes disposable!
    await pg.selectOption("#pol-keep-apks", "1");
    await pg.waitForTimeout(150);
    const policyUpdated = await pg.textContent("#san-summary");
    ck("Configurable APK retention policy re-classifies superseded builds", /1 disposable/.test(policyUpdated), policyUpdated);
    await pg.selectOption("#pol-keep-apks", "2");

    await pg.click("#btn-scan-large");
    await pg.waitForTimeout(150);
    const deepText = await pg.textContent("#large-dup-list");
    const deepSum = await pg.textContent("#large-summary");
    ck("Deep Audit detects >=10MB files, 0-byte clutter, and duplicate assets",
      /1 large/.test(deepSum) && /1 zero-B/.test(deepSum) && /1 dup group/.test(deepSum) && /huge_backup\.bin/.test(deepText) && /shared_asset\.png/.test(deepText),
      deepSum + " :: " + deepText);

    // 3. Hardware, Sensors (no float noise), Security History, Thermal Zones, Running Processes + Boost, & Package Manager
    await pg.click('[data-tab="hardware"]');
    await pg.click("#btn-hw-probe");
    await pg.click("#btn-load-sensors");
    await pg.click("#btn-read-sensor");
    await pg.click("#btn-load-thermals");
    await pg.click("#btn-load-procs");
    await pg.click("#btn-boost-procs");
    await pg.click('[data-app-scope="all"]');
    await pg.waitForTimeout(300);
    const hw = await pg.evaluate(() => ({
      capsText: document.getElementById("hw-caps-kv").textContent,
      probeOut: document.getElementById("hw-probe-out").textContent,
      sensors: document.getElementById("sensors-list").textContent,
      thermals: document.getElementById("thermal-grid").textContent,
      procs: document.getElementById("proc-list").textContent,
      apps: document.getElementById("apps-list").textContent,
      secHist: document.getElementById("sec-history-list").textContent,
      calls: window.__calls
    }));
    ck("Apps & HW probes radios, reads live sensor JSON, and formats sensor mA cleanly without float noise",
      /12/.test(hw.capsText) && /9\.81/.test(hw.probeOut) && /0\.001 mA/.test(hw.sensors) && !/0\.001000000/.test(hw.sensors),
      JSON.stringify({ caps: hw.capsText, sensors: hw.sensors }));
    ck("Thermal zones, active processes, RAM boost, security history, and full package manager work natively",
      /41\.2 °C/.test(hw.thermals) && /com\.termux/.test(hw.procs) && /Files/.test(hw.apps) && /CRITICAL_RISK/.test(hw.secHist) &&
      hw.calls.some((c) => c[0] === "pkgKillBackground" && c[1] === "com.termux") &&
      hw.calls.some((c) => c[0] === "pkgListDetailed" && c[1] === true),
      JSON.stringify({ thermals: hw.thermals, apps: hw.apps, secHist: hw.secHist }));

    // 3b. OS Ownership Probe, native owner gates, NT XXII 5-tier triage & App Manager blocklist export
    await pg.click("#btn-probe-owner");
    await pg.click('[data-own-gate="device_admin"]');
    await pg.fill("#own-clear-token", "CLEAR_DEVICE_OWNER");
    await pg.click("#btn-clear-device-owner");
    await pg.click('[data-debloat-pkg="com.android.systemui"]');
    const refSys = await pg.textContent("#debloat-out");
    await pg.click('[data-debloat-pkg="com.transsion.software.anticross.enhancetimer"]');
    const riskNeed = await pg.textContent("#debloat-out");
    await pg.check("#debloat-confirm-risk");
    await pg.click("#btn-export-am-blocklist");
    await pg.waitForTimeout(200);
    const ownAndDebloat = await pg.evaluate(() => ({
      ownVerdict: document.getElementById("own-verdict").textContent,
      ownKv: document.getElementById("own-kv").textContent,
      sysTier: document.querySelector('[data-pkg="com.android.systemui"]').getAttribute("data-tier"),
      carlTier: document.querySelector('[data-pkg="com.transsion.carlcare"]').getAttribute("data-tier"),
      termuxTier: document.querySelector('[data-pkg="com.termux"]').getAttribute("data-tier"),
      enhTier: document.querySelector('[data-pkg="com.transsion.software.anticross.enhancetimer"]').getAttribute("data-tier"),
      debloatSummary: document.getElementById("debloat-summary").textContent,
      calls: window.__calls
    }));
    const amCall = ownAndDebloat.calls.find((c) => c[0] === "copyText" && /carlcare/.test(c[1]));
    ck("OS Ownership Probe surfaces cert mismatch, UID 10312, noexec, and dispatches Android gates & clearDeviceOwner",
      ownAndDebloat.ownVerdict === "CERT_MISMATCH" && /10312/.test(ownAndDebloat.ownKv) && /NOEXEC/.test(ownAndDebloat.ownKv) &&
      ownAndDebloat.calls.some((c) => c[0] === "openSystemOwnerGate" && c[1] === "device_admin") &&
      ownAndDebloat.calls.some((c) => c[0] === "clearDeviceOwner" && c[1] === "CLEAR_DEVICE_OWNER"),
      JSON.stringify(ownAndDebloat));
    ck("NT XXII Debloat Triage enforces 5 tiers, refuses REFUSE_SYSTEM, gates ADMIT_WITH_RISK, and exports ADMIT blocklist",
      ownAndDebloat.sysTier === "REFUSE_SYSTEM" && ownAndDebloat.carlTier === "ADMIT" &&
      ownAndDebloat.termuxTier === "REFUSE_UNCLASSIFIED" && ownAndDebloat.enhTier === "ADMIT_WITH_RISK" &&
      /"status": "REFUSED"/.test(refSys) && /"status": "CONFIRMATION_REQUIRED"/.test(riskNeed) &&
      !!amCall && !/systemui|termux/.test(amCall[1]),
      JSON.stringify({ refSys, riskNeed, amCall }));

    // 4. Bench & Logcat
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

    // 5. Omega Vault (L0-L4 + F-01 + L1 tamper + L2 DKC1)
    await pg.click('[data-tab="vault"]');
    await pg.click("#btn-append-clinical");
    await pg.fill("#sm-req", "");
    await pg.selectOption("#sm-disp", "CLEARED");
    await pg.click("#btn-append-smith");
    await pg.waitForTimeout(150);
    const countAfterF01 = await pg.evaluate(() => document.getElementById("ledger-status").textContent);
    await pg.fill("#sm-req", "Verify device telemetry");
    await pg.click("#btn-append-smith");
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

    // 6. SELinux /proc/stat restricted fallback check (must NOT mislabel as BRIDGE_ABSENT!)
    const pgSe = await browser.newPage({ viewport: { width: 390, height: 844 } });
    pgSe.on("pageerror", (e) => errs.push(String(e)));
    await pgSe.addInitScript(fakeClinicBridge, { restrictProcStat: true });
    await pgSe.goto("file://" + CLINIC);
    await pgSe.waitForTimeout(550);
    const seState = await pgSe.evaluate(() => ({
      cpuStatus: document.getElementById("cpu-status").textContent,
      cpuPct: document.getElementById("cpu-pct").textContent,
      sysStatus: document.getElementById("sys-status").textContent
    }));
    ck("Android 15 SELinux /proc/stat restriction uses loadavg/SELINUX state, never mislabeled BRIDGE_ABSENT",
      seState.sysStatus === "VERIFIED" && /SELINUX/.test(seState.cpuStatus) && !/BRIDGE_ABSENT/.test(seState.cpuPct),
      JSON.stringify(seState));
    await pgSe.close();

    // 7. Homekeeper Shell Integration + zero double bottom nav inside floating window
    const pgShell = await browser.newPage({ viewport: { width: 390, height: 844 } });
    pgShell.on("pageerror", (e) => errs.push(String(e)));
    await pgShell.addInitScript(fakeClinicBridge, { restrictProcStat: false });
    await pgShell.goto("file://" + path.join(ASSETS, "homekeeper.html"));
    await pgShell.waitForTimeout(900);
    const shellCheck = await pgShell.evaluate(async () => {
      await App.resolve("aegis://asset/darkith-omega-clinic.html");
      const wins = App.winList().map((w) => w.uri);
      const hasDrawerTile = App.apps.some((a) => a.id === "app_clinic" && /darkith-omega-clinic/.test(a.action));
      return { wins, hasDrawerTile };
    });
    await pgShell.close();

    // Verify embedded-shell hides .suite-nav when clinic runs inside an iframe
    const pgEmbed = await browser.newPage({ viewport: { width: 390, height: 844 } });
    pgEmbed.on("pageerror", (e) => errs.push(String(e)));
    await pgEmbed.addInitScript(fakeClinicBridge, { restrictProcStat: false });
    await pgEmbed.goto(baseUrl + "/darkith-omega-clinic.html"); // ensure origin ready
    await pgEmbed.setContent(`<iframe id="f" src="${baseUrl}/darkith-omega-clinic.html" style="width:390px;height:700px"></iframe>`);
    await pgEmbed.waitForTimeout(500);
    const embedCheck = await pgEmbed.evaluate(() => {
      const f = document.getElementById("f");
      const d = f && f.contentDocument;
      if (!d) return { ok: false, reason: "no contentDocument" };
      const nav = d.querySelector(".suite-nav");
      return {
        hasClass: d.body.classList.contains("embedded-shell"),
        navDisplay: nav ? getComputedStyle(nav).display : "missing"
      };
    });
    await pgEmbed.close();

    ck("Homekeeper opens Phone Clinic cleanly with zero double bottom nav inside window",
      shellCheck.hasDrawerTile && shellCheck.wins.some((u) => /darkith-omega-clinic\.html/.test(u)) &&
      embedCheck.hasClass && embedCheck.navDisplay === "none",
      JSON.stringify({ shellCheck, embedCheck }));

    // 8. DevCheck Hardware Parity & Strict Non-Fake Sanitizer Badge
    await pg.click('button[data-tab="sanitizer"]');
    await pg.waitForTimeout(150);
    const sanTxt = await pg.textContent("#panel-sanitizer");
    await pg.click('button[data-tab="dashboard"]');
    await pg.waitForTimeout(150);
    const devDash = await pg.evaluate(() => ({
      ramZram: document.getElementById("ram-zram").textContent,
      storSd: document.getElementById("stor-sd").textContent,
      sysModel: document.getElementById("sys-model").textContent,
      hwCaps: document.getElementById("hw-caps-kv").textContent
    }));
    ck("DevCheck ZRAM, SD card, SoC/Display/Audio/Codec parity & honest Sanitizer label",
      !/100% SELF-CONTAINED BRIDGE/.test(sanTxt) &&
      /NATIVE BRIDGE \(description, not a test result\)/.test(sanTxt) &&
      /OK\)$/.test(devDash.ramZram) &&
      /free \//.test(devDash.storSd) &&
      /Helio G81-Ultra/.test(devDash.hwCaps) &&
      /90Hz/.test(devDash.hwCaps) &&
      /48000 Hz/.test(devDash.hwCaps) &&
      /AVC\(D\/E\)/.test(devDash.hwCaps),
      JSON.stringify({ devDash }));

    ck("zero uncaught page errors across Clinic and Homekeeper shell", errs.length === 0, errs.join(" | "));
  } finally {
    await browser.close();
    srv.close();
  }

  console.log(`\n${pass} passed, ${fail} failed  [SANDBOX_RAN · Chromium + fake bridge · not DEVICE_RAN]`);
  process.exit(fail ? 1 : 0);
})();
