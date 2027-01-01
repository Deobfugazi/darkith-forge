"use strict";
const fs = require("fs");
const path = require("path");
const { chromium } = require("playwright");

const DEFAULT_CHROME = "/ms-playwright/chromium_headless_shell-1247/chrome-headless-shell-linux64/chrome-headless-shell";
const EXEC = process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH ||
  (fs.existsSync(DEFAULT_CHROME) ? DEFAULT_CHROME : undefined);
const ROOT = path.join(__dirname, "..");
const HK_PAGE = path.join(ROOT, "app", "src", "main", "assets", "homekeeper.html");
const CL_PAGE = path.join(ROOT, "app", "src", "main", "assets", "darkith-omega-clinic.html");
const FAKE = fs.readFileSync(path.join(__dirname, "lib", "fakebridge.js"), "utf8");
const SHOT_DIR = path.join(ROOT, ".forge_work", "verify");
fs.mkdirSync(SHOT_DIR, { recursive: true });

// Full enriched mock matching our updated HomekeeperBridge.kt + DeviceBridge.kt
const ENRICHED_BRIDGE = FAKE + `
(function(){
  const B = window.darkith;
  const origCall = (name, args) => window.__calls.push([name].concat(args || []));
  B.version = () => "hkb-4.41";
  B.apkVersion = () => "v5.3.1-omega (441)";
  B.memInfo = () => JSON.stringify({
    total: 3930000000, avail: 1170000000, memAvailableKb: 1142000,
    threshold: 210000000, low: false, pssKb: 201728,
    nativePssKb: 84200, dalvikPssKb: 42600, otherPssKb: 74928,
    cachedKb: 890000, buffersKb: 46000, slabKb: 224000,
    sReclaimableKb: 98000, kernelStackKb: 48000, anonPagesKb: 1410000,
    swapTotalKb: 2097152, swapFreeKb: 1320000
  });
  B.sysInfo = () => JSON.stringify({
    manufacturer: "TECNO", brand: "TECNO", model: "TECNO KJ5",
    device: "TECNO-KJ5", product: "KJ5-OP", hardware: "mt6769", board: "mt6769",
    release: "15", sdk: 35, osVersion: "HiOS 15.1.0",
    display: "KJ5-H6933ABCDEFGHIJ-V-250115V120",
    securityPatch: "2026-11-05", serial: "RESTRICTED",
    abi: "arm64-v8a", abis: ["arm64-v8a", "armeabi-v7a"],
    pkg: "com.darkith.transliaison"
  });
  B.webSurfaceConfig = (json) => { origCall("webSurfaceConfig", [json]); return "OK"; };
  B.pkgListDetailed = (inc) => JSON.stringify([
    { name: "Adobe Express with long mobile subtitle", pkg: "com.adobe.spark.post", system: false, versionName: "31.0.2", apkBytes: 84500000, targetSdk: 35, launchable: true, self: false },
    { name: "Android Developer Verifier", pkg: "com.google.android.verifier", system: false, versionName: "1.4.2", apkBytes: 12500000, targetSdk: 35, launchable: true, self: false },
    { name: "Background Tasks", pkg: "com.snits.backgr51825669", system: false, versionName: "1.0.0", apkBytes: 4200000, targetSdk: 34, launchable: true, self: false },
    { name: "Homekeeper", pkg: "com.darkith.transliaison", system: false, versionName: "5.3.1", apkBytes: 36290836, targetSdk: 35, launchable: true, self: true },
    { name: "System UI", pkg: "com.android.systemui", system: true, versionName: "15", apkBytes: 51200000, targetSdk: 35, launchable: false, self: false }
  ]);
  B.pkgKillBackground = (pkg) => { origCall("pkgKillBackground", [pkg]); return "OK"; };
  B.openAppDetails = (pkg) => { origCall("openAppDetails", [pkg]); return "OK"; };
  B.launchApp = (pkg) => { origCall("launchApp", [pkg]); return "OK"; };
  B.pkgUninstall = (pkg) => { origCall("pkgUninstall", [pkg]); return "OK"; };
  B.getAppIcon = () => "";
  // Simulate Android 15 SELinux blocking cross-app ps output
  B.shellExecT = (cmd) => {
    if (/ps -A/.test(cmd)) return "";
    return "OK";
  };
  // Register stubs for any HomekeeperBridge method not yet in fakebridge.js so Bridge Map reports real count
  B.execList = () => "[]";
  B.fsList = (p) => JSON.stringify({
    ok: true,
    kind: p ? "dir" : "root",
    entries: [{ name: p || "0", path: p || "/sdcard", type: p ? "dir" : "root", bytes: 0, mtime: 0 }],
    error: null
  });
  B.fileRoots = () => '["/sdcard"]';
  B.deviceVersion = () => "dev-2";
  B.deviceResult = () => "{}";
  B.sysPermissions = () => "{}";
  B.sysRequest = () => "OK";
  B.storageGranted = () => "true";
  B.requestStorage = () => "OK";
  B.netRun = () => "{}";
  B.openExternal = () => "OK";
  B.copyText = () => "OK";
  B.hwCaps = () => "{}";
  B.hwBtScan = () => "[]";
  B.hwBtBonded = () => "[]";
  B.hwLanDiscover = () => "[]";
  B.hwLanInfo = () => "{}";
  B.hwSensors = () => "[]";
  B.hwSensorRead = () => "{}";
  B.hwNfc = () => "{}";
  B.hwUsb = () => "[]";
  B.hwOpen = () => "OK";
  B.hwPermCensus = () => "{}";
  B.hwPermRequest = () => "OK";
  B.dialNumber = () => "OK";
  B.dialCall = () => "OK";
  B.dialTelephony = () => "{}";
  B.smsSend = () => "OK";
  B.smsCompose = () => "OK";
  B.smsInbox = () => "[]";
  B.contactsList = () => "[]";
  B.contactsSearch = () => "[]";
  B.contactsAdd = () => "OK";
  B.cameraList = () => "[]";
  B.cameraCapture = () => "OK";
  B.cameraPickImage = () => "OK";
  B.clockSetAlarm = () => "OK";
  B.clockTimer = () => "OK";
  B.clockShowAlarms = () => "OK";
  B.mediaList = () => "[]";
  B.notifPost = () => "OK";
  B.notifCancelAll = () => "OK";
  B.selfRepackAssets = () => "OK";
  B.forgeNative = () => "OK";
  B.zipPaths = () => "OK";
  B.unzipTo = () => "OK";
  B.openWith = () => "OK";
  B.shareFiles = () => "OK";
  B.openFolderIn = () => "OK";
  B.signerSignature = () => "sig";
  B.verifySignerSignature = () => "true";
  B.webSurfaceOpen = () => "OK";
  B.webSurfaceGoto = () => "OK";
  B.webSurfaceBounds = () => "OK";
  B.webSurfaceNav = () => "OK";
  B.webSurfaceClose = () => "OK";
  B.webSurfaceOpenData = () => "OK";
  B.webSurfacePermReply = () => "OK";
  B.webSurfaceDownload = () => "OK";
  B.webSurfaceFind = () => "OK";
  B.webSurfaceClearData = () => "OK";
  B.webSurfaceImmersive = () => "OK";
  B.browserOpen = () => "OK";
  B.browserClose = () => "OK";
  B.graftAlpineAdd = () => "OK";
  B.graftAlpineExec = () => "OK";
  B.graftAlpineStatus = () => "{}";
  B.graftAlpineDiagnose = () => "{}";
  B.osOwnershipStatus = () => JSON.stringify({ pkg: "com.darkith.transliaison", uid: 10312, pid: 18420, seLinux: "u:r:untrusted_app:s0", isDeviceOwner: false, isProfileOwner: false, isAdminActive: false, isSystemUser: true, allFilesAccess: true, canInstallPackages: true, batteryExempt: true, adbEnabled: false, adbWifiEnabled: false, developerOptions: true, appManagerInstalled: false, shizukuInstalled: false, apkCertSha256: "abc", repackCertSha256: "abc", signingCertsMatch: true, sdcardNoexec: true, nativeLibDir: "/data/app/lib", filesDir: "/data/user/0/files" });
  B.clearDeviceOwner = (tok) => "ERROR: confirmation token required";
  B.openSystemOwnerGate = (t) => "OK: opened " + t;
})();
`;

let pass = 0, fail = 0;
const failures = [];
function ok(cond, msg, detail) {
  if (cond) { pass++; console.log("PASS " + msg); }
  else { fail++; failures.push(msg + (detail ? " :: " + detail : "")); console.log("FAIL " + msg + (detail ? " :: " + detail : "")); }
}

(async () => {
  const br = await chromium.launch({ executablePath: EXEC });
  try {
    // 1. HOMEKEEPER @ 390x844
    const ctx = await br.newContext({ viewport: { width: 390, height: 844 } });
    const pg = await ctx.newPage();
    const errs = [];
    pg.on("pageerror", e => errs.push("pageerror: " + e.message));
    pg.on("console", m => { if (m.type() === "error") errs.push("console.error: " + m.text()); });
    await pg.addInitScript(ENRICHED_BRIDGE);
    await pg.goto("file://" + HK_PAGE);
    await pg.waitForTimeout(1200);

    // Self-test (with stubbed fakebridge shellExec, hk57 native-shell check honestly expects real /bin/sh)
    const st = await pg.evaluate(() => App.selftestRes);
    const stOnlyFakeShell = st && st.total === 49 && st.fails.every(f => f === "hk57 terminal native session persists cwd+env+exit");
    ok(st && (st.pass === st.total || stOnlyFakeShell), "selftest with stub bridge: " + (st ? st.pass + "/" + st.total : "null") + (stOnlyFakeShell ? " (only fakebridge shellExec lacks /bin/sh expansion)" : ""), JSON.stringify(st));

    // Home compact Bridge widget
    const bw = await pg.evaluate(() => {
      const el = document.getElementById("bridge-rows");
      return { text: el ? el.textContent : "", hasSummary: !!(el && el.querySelector(".bw-summary")), oldDots: document.querySelectorAll("#bridge-rows .brow").length };
    });
    ok(bw.hasSummary && bw.oldDots === 0 && /111/.test(bw.text), "home Bridge widget is compact summary (no dot overflow)", JSON.stringify(bw));
    await pg.screenshot({ path: path.join(SHOT_DIR, "01_home.png") });

    // Bridge Map (aegis://bridge) — NT XXI-A: ZERO green LIVE badges pre-probe
    await pg.evaluate(() => App.resolve("aegis://bridge"));
    await pg.waitForTimeout(350);
    const brInfo = await pg.evaluate(() => {
      const rows = document.querySelectorAll("#br-list .br-row");
      const pills = document.querySelectorAll("#br-pills .br-pill");
      const liveCount = document.querySelectorAll("#br-list .br-state.ok").length;
      const k1 = App.bridgeIdempotencyKey("smsSend", ["123", "hi"], "src1", "dev1");
      const k2 = App.bridgeIdempotencyKey("smsSend", ["123", "hi"], "src1", "dev1");
      const k3 = App.bridgeIdempotencyKey("smsSend", ["123", "bye"], "src1", "dev1");
      return { total: rows.length, pills: pills.length, liveCount, idempOk: k1.length === 64 && k1 === k2 && k1 !== k3 };
    });
    ok(brInfo.total === 111 && brInfo.pills >= 9 && brInfo.liveCount === 0 && brInfo.idempOk, "Bridge Map lists 111 NT XXI-A methods with 0 pre-probe LIVE and deterministic SHA-256 idempotency", JSON.stringify(brInfo));

    // Probe safe methods: version() and canonical fsList(null)
    await pg.click('.br-probe[data-m="version"]');
    await pg.waitForTimeout(150);
    await pg.click('.br-probe[data-m="fsList"]');
    await pg.waitForTimeout(150);
    const probeTxt = await pg.textContent("#brp-version");
    const fsStatus = await pg.getAttribute('#br-list .br-row[data-br-m="fsList"]', "data-br-status");
    ok(/hkb-4\.41/.test(probeTxt || "") && fsStatus === "LIVE", "Bridge Map safe Probe executes live version() and canonical fsList(null)", probeTxt + " / fsList=" + fsStatus);

    // Search filter
    await pg.fill("#br-search", "memInfo");
    await pg.waitForTimeout(150);
    const srchRows = await pg.locator("#br-list .br-row").count();
    ok(srchRows === 1, "Bridge Map search filters down to memInfo", "count=" + srchRows);
    await pg.fill("#br-search", "");
    await pg.waitForTimeout(100);
    await pg.screenshot({ path: path.join(SHOT_DIR, "02_bridge_map.png") });

    // Vault z-index above #omni & auto-close #omni
    await pg.evaluate(() => { App.toggleOmni(true); });
    await pg.waitForTimeout(200);
    const omniWasOn = await pg.evaluate(() => document.getElementById("omni").classList.contains("on"));
    await pg.evaluate(() => App.resolve("aegis://vault"));
    await pg.waitForTimeout(450);
    const vaultState = await pg.evaluate(() => {
      const v = document.getElementById("vault"), o = document.getElementById("omni");
      return {
        vaultOn: v.classList.contains("on"),
        omniOn: o.classList.contains("on"),
        vz: parseInt(getComputedStyle(v).zIndex, 10) || 0,
        oz: parseInt(getComputedStyle(o).zIndex, 10) || 0,
        hasMemCard: !!document.querySelector("#vault-mem-card .hios-card"),
        memText: (document.getElementById("vault-mem-card") || {}).textContent || ""
      };
    });
    ok(omniWasOn && vaultState.vaultOn && !vaultState.omniOn && vaultState.vz > vaultState.oz, "Vault auto-closes #omni and paints strictly above it", JSON.stringify({ omniWasOn, vz: vaultState.vz, oz: vaultState.oz, omniOn: vaultState.omniOn }));
    ok(vaultState.hasMemCard && /GB/.test(vaultState.memText) && /Kernel/.test(vaultState.memText), "Vault displays HiOS Memory Usage card with real breakdown", vaultState.memText.slice(0, 120));
    await pg.screenshot({ path: path.join(SHOT_DIR, "03_vault.png") });

    // Vault tabs: Autophagy Bin & Phone Clinic
    await pg.click('.vtab[data-tab="bin"]');
    await pg.waitForTimeout(150);
    ok(await pg.isVisible("#vault-pane-bin"), "Vault switches to Autophagy Bin tab");
    await pg.click('.vtab[data-tab="clinic"]');
    await pg.waitForTimeout(150);
    ok(await pg.isVisible("#vault-pane-clinic"), "Vault switches to Phone Clinic hub tab");
    await pg.click('.vtab[data-tab="memory"]');
    await pg.click('[data-act="vault-boost"]');
    await pg.waitForTimeout(200);
    const boosted = await pg.evaluate(() => window.__calls.some(c => c[0] === "pkgKillBackground"));
    ok(boosted, "Vault Boost RAM invokes native pkgKillBackground");
    await pg.evaluate(() => App.toggleVault(false));

    // Settings root + unified Rendering page (Appearance, Layout, Forge UI) + Version Info + Memory heading
    await pg.evaluate(() => App.resolve("aegis://settings"));
    await pg.waitForTimeout(350);
    const setRoot = await pg.evaluate(() => {
      const rows = Array.from(document.querySelectorAll("#settings-stack .srow"));
      const renRow = rows.find(r => /^RenderingAppearance/.test(r.textContent.trim()) || r.querySelector(".slbl")?.textContent.trim() === "Rendering");
      const hasDupSplit = rows.some(r => /^(Appearance & wallpaper|Layout & transitions|Forge UI)\b/.test(r.textContent.trim()));
      return {
        rowCount: rows.length,
        hasRenSvg: !!(renRow && renRow.querySelector(".sico svg")),
        hasDupSplit,
        hasVersion: rows.some(r => /Version info/.test(r.textContent)),
        hasMem: rows.some(r => /Memory & autophagy/.test(r.textContent))
      };
    });
    ok(setRoot.hasRenSvg && !setRoot.hasDupSplit && setRoot.hasVersion && setRoot.hasMem, "Settings root unifies Appearance/Layout/Forge UI under Rendering", JSON.stringify(setRoot));
    await pg.screenshot({ path: path.join(SHOT_DIR, "04_settings_root.png") });

    await pg.evaluate(() => App.settingsGo("memory"));
    await pg.waitForTimeout(450);
    const memPane = await pg.evaluate(() => {
      const panes = document.querySelectorAll("#settings-stack .pane");
      const h2 = panes[panes.length - 1].querySelector("h2");
      const hr = h2.getBoundingClientRect();
      const guard = parseInt(getComputedStyle(document.documentElement).getPropertyValue("--top-guard"), 10) || 18;
      return { top: Math.round(hr.top), guard, title: h2.textContent, hasCard: !!panes[panes.length - 1].querySelector(".hios-card") };
    });
    ok(memPane.top >= memPane.guard && memPane.hasCard, "Settings Memory h2 sits below top-guard with HiOS card", JSON.stringify(memPane));
    await pg.screenshot({ path: path.join(SHOT_DIR, "05_settings_memory.png") });

    await pg.evaluate(() => App.settingsGo("device"));
    await pg.waitForTimeout(450);
    const devPane = await pg.evaluate(() => {
      const panes = document.querySelectorAll("#settings-stack .pane");
      const txt = panes[panes.length - 1].textContent || "";
      const h2 = panes[panes.length - 1].querySelector("h2");
      return { top: Math.round(h2.getBoundingClientRect().top), hasModel: /TECNO KJ5/.test(txt), hasHios: /HiOS 15\.1\.0/.test(txt), hasPatch: /2026-11-05/.test(txt), hasRestricted: /RESTRICTED/.test(txt) };
    });
    ok(devPane.top >= 18 && devPane.hasModel && devPane.hasHios && devPane.hasPatch && devPane.hasRestricted, "Settings Version Info renders enriched HiOS device metadata honestly", JSON.stringify(devPane));
    await pg.screenshot({ path: path.join(SHOT_DIR, "06_settings_device.png") });

    // Browser Settings: full-row pill toggle switches + persistence + search + reset
    await pg.evaluate(() => App.openBrowserSettings(true));
    await pg.waitForTimeout(250);
    const beforeTog = await pg.evaluate(() => {
      const lbl = document.querySelector('label[data-vset-row="privateMode"]');
      const inp = lbl && lbl.querySelector('input[data-vset="privateMode"]');
      const track = lbl && lbl.querySelector(".v-tog-track");
      const tr = track ? track.getBoundingClientRect() : { width: 0, height: 0 };
      return { hasLbl: !!lbl, checked: inp ? inp.checked : null, w: Math.round(tr.width), h: Math.round(tr.height) };
    });
    ok(beforeTog.hasLbl && beforeTog.w >= 48 && beforeTog.h >= 26, "Browser Settings uses accessible 50x28 pill toggles", JSON.stringify(beforeTog));

    // Click the label text area (left side), NOT the input directly!
    await pg.click('label[data-vset-row="privateMode"] .v-tog-txt');
    await pg.waitForTimeout(150);
    const afterLbl = await pg.evaluate(() => {
      const inp = document.querySelector('input[data-vset="privateMode"]');
      const st = document.querySelector('label[data-vset-row="privateMode"] .v-tog-state');
      const saved = JSON.parse(localStorage.getItem("darkith_browser_cfg") || "{}");
      return { checked: inp.checked, cfg: App.browserCfg.privateMode, saved: saved.privateMode, badge: st.textContent, synced: window.__calls.some(c => c[0] === "webSurfaceConfig") };
    });
    ok(afterLbl.checked === true && afterLbl.cfg === true && afterLbl.saved === true && afterLbl.badge === "ON" && afterLbl.synced, "Clicking Browser Settings label text toggles, persists, updates ON badge, and syncs bridge", JSON.stringify(afterLbl));

    // Search filter
    await pg.fill("#vset-search", "Private mode");
    await pg.waitForTimeout(150);
    const visRows = await pg.locator("#vset-body [data-vset-row]").count();
    ok(visRows === 1, "Browser Settings search filters rows live", "vis=" + visRows);
    await pg.fill("#vset-search", "");
    await pg.waitForTimeout(100);
    await pg.screenshot({ path: path.join(SHOT_DIR, "07_browser_settings.png") });

    // Reset settings (proves .v-card no longer swallows [data-act] clicks!)
    await pg.click('[data-act="vset-reset"]');
    await pg.waitForTimeout(150);
    const afterReset = await pg.evaluate(() => App.browserCfg.privateMode);
    ok(afterReset === false, "Browser Settings Reset restores defaults (v-card click delegation works!)");
    await pg.evaluate(() => App.openBrowserSettings(false));

    // Also test Page Shield buttons inside .v-card modal!
    await pg.evaluate(() => App.openPageShield(true));
    await pg.click('[data-act="shield-scan"]');
    await pg.waitForTimeout(100);
    const sh1 = await pg.textContent("#shield-dom-verdict");
    await pg.click('[data-act="shield-sanitize"]');
    await pg.waitForTimeout(100);
    const sh2 = await pg.textContent("#shield-dom-verdict");
    ok(/^BLOCKED/.test(sh1 || "") && /^PASS/.test(sh2 || ""), "Page Shield Scan & Sanitize buttons work inside modal", sh1 + " -> " + sh2);
    await pg.evaluate(() => App.openPageShield(false));

    ok(errs.length === 0, "Homekeeper zero page/console errors", errs.join(" | "));
    await ctx.close();

    // 1b. HOMEKEEPER LOCAL MODE (no bridge): proves 49/49 selftest including pure-JS TermKit session!
    const lctx = await br.newContext({ viewport: { width: 390, height: 844 } });
    const lpg = await lctx.newPage();
    await lpg.goto("file://" + HK_PAGE);
    await lpg.waitForTimeout(900);
    const lst = await lpg.evaluate(() => App.selftestRes);
    ok(lst && lst.pass === 49 && lst.total === 49, "Local mode (no bridge) selftest: 49/49 PASS", JSON.stringify(lst));
    await lctx.close();

    // 2. PHONE CLINIC @ 360x800 and 390x844
    for (const vp of [{ width: 360, height: 800 }, { width: 390, height: 844 }]) {
      const cctx = await br.newContext({ viewport: vp });
      const cpg = await cctx.newPage();
      const cerrs = [];
      cpg.on("pageerror", e => cerrs.push("pageerror: " + e.message));
      await cpg.addInitScript(ENRICHED_BRIDGE);
      await cpg.goto("file://" + CL_PAGE);
      await cpg.waitForTimeout(800);
      await cpg.click('.tab-btn[data-tab="hardware"]');
      await cpg.waitForTimeout(300);
      await cpg.click('#btn-load-procs');
      await cpg.waitForTimeout(250);
      await cpg.click('#btn-load-apps');
      await cpg.waitForTimeout(450);

      const layout = await cpg.evaluate(() => {
        const tabs = Array.from(document.querySelectorAll(".tab-btn"));
        const tb = document.querySelector(".tab-bar").getBoundingClientRect();
        const clippedTabs = tabs.filter(t => t.getBoundingClientRect().right > tb.right + 1).map(t => t.textContent.trim());
        const cards = Array.from(document.querySelectorAll("#apps-list .pkg-card"));
        let overlaps = 0;
        const details = [];
        for (const c of cards) {
          const textBox = c.querySelector(".list-main").getBoundingClientRect();
          const titleBox = c.querySelector(".list-title").getBoundingClientRect();
          const btns = Array.from(c.querySelectorAll("button"));
          for (const b of btns) {
            const br = b.getBoundingClientRect();
            const hitMain = !(br.right <= textBox.left + 1 || br.left >= textBox.right - 1 || br.bottom <= textBox.top + 1 || br.top >= textBox.bottom - 1);
            const hitTitle = !(br.right <= titleBox.left + 1 || br.left >= titleBox.right - 1 || br.bottom <= titleBox.top + 1 || br.top >= titleBox.bottom - 1);
            if (hitMain || hitTitle) {
              overlaps++;
              details.push({ btn: b.textContent, br: Math.round(br.top), textBottom: Math.round(textBox.bottom) });
            }
          }
        }
        const procSummary = (document.getElementById("proc-summary") || {}).textContent || "";
        const procCards = document.querySelectorAll("#proc-list .proc-card").length;
        return { cards: cards.length, overlaps, details, clippedTabs, procSummary, procCards, overflowX: document.documentElement.scrollWidth > window.innerWidth + 1 };
      });
      ok(layout.cards >= 3 && layout.overlaps === 0, `Clinic ${vp.width}x${vp.height}: ZERO text/button overlap across ${layout.cards} package cards`, JSON.stringify(layout.details));
      ok(!layout.overflowX, `Clinic ${vp.width}x${vp.height}: zero horizontal page overflow`, JSON.stringify(layout));
      ok(/SELINUX_RESTRICTED/.test(layout.procSummary) && layout.procCards >= 2, `Clinic ${vp.width}x${vp.height}: SELinux process fallback lists real user BG targets`, JSON.stringify({ s: layout.procSummary, n: layout.procCards }));
      ok(cerrs.length === 0, `Clinic ${vp.width}x${vp.height}: zero page errors`, cerrs.join(" | "));
      if (vp.width === 360) await cpg.screenshot({ path: path.join(SHOT_DIR, "08_clinic_apps_360.png") });
      await cctx.close();
    }
  } finally {
    await br.close();
  }
  console.log(`\nUNIFIED E2E SUMMARY: ${pass} pass, ${fail} fail`);
  if (fail) {
    console.log("FAILURES:\n - " + failures.join("\n - "));
    process.exit(1);
  }
})();
