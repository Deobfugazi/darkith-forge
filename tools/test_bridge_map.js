"use strict";
// tools/test_bridge_map.js — Chromium Playwright verification for Unified Bridge Map v2.
// Covers all 7 required tests from BRIDGE_MAP_BLUEPRINT_v2 §12:
//   1. Full circuit (App.runBridgeCircuit) against fakebridge: headline, breakdown, 5 gate chips,
//      zero invocation of any of the 52 MISSING_ISOLATION(<adapter>) methods.
//   2. Mutant kill / broken return: broken return becomes LIED with recorded mutant status.
//   3. Zero literal "SKIP" anywhere in #view-bridge DOM text.
//   4. PIM privacy lock: SECRET_PIM_999 never appears in DOM, _brLastReceipt, or written receipt.
//   5. Scratch dir created inside TMPDIR/bridge-circuit-<runId>/ and cleaned up; pre-existing files untouched.
//   6. JS App.computeBridgeMerkleRoot() === bridge/bridge_tree.json BRIDGE_ROOT === pinned hash.
//   7. Autophagic rejuvenation (App.rejuvenateBridge) clears stale probes, preserves user tabs/bookmarks/history,
//      re-runs circuit, and reaches homeokinesis when LIED === 0.

const fs = require("fs");
const path = require("path");
const { chromium } = require("playwright");

const DEFAULT_CHROME = "/ms-playwright/chromium_headless_shell-1247/chrome-headless-shell-linux64/chrome-headless-shell";
const EXEC = process.env.PLAYWRIGHT_CHROME ||
  process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH ||
  (fs.existsSync(DEFAULT_CHROME) ? DEFAULT_CHROME : undefined);
const ROOT = path.join(__dirname, "..");
const HK_PAGE = path.join(ROOT, "app", "src", "main", "assets", "homekeeper.html");
const TREE_PATH = path.join(ROOT, "bridge", "bridge_tree.json");
const TREE = JSON.parse(fs.readFileSync(TREE_PATH, "utf8"));
const EXPECTED_ROOT = TREE.BRIDGE_ROOT;
const PATH_D_METHODS = TREE.leaves
  .filter(l => l.path === "D")
  .map(l => l.m);

function makeFakeBridgeScript(opts = {}) {
  const withDryRun = opts.withDryRun !== false;
  return `
  (function(){
    const calls = [];
    const dryCalls = [];
    const fsMap = Object.create(null);
    const dirs = new Set();
    const receipts = Object.create(null);
    const envVars = Object.create(null);
    let cwd = "/sdcard";
    const PREEXISTING_PATH = "/sdcard/user-keep.txt";
    fsMap[PREEXISTING_PATH] = "DO_NOT_TOUCH";

    const log = (m, args) => calls.push({ m, args: Array.from(args || []) });
    const B = window.darkith = {};
    window.__bmTest = {
      calls, dryCalls, fsMap, dirs, receipts, envVars, PREEXISTING_PATH,
      breakVersion: false, breakMemInfo: false, breakDryMethod: null
    };

    // Register all 111 leaves from bridge_tree.json so every leaf is bound.
    const drySet = new Set(${JSON.stringify(PATH_D_METHODS)});
    const allNames = ${JSON.stringify(TREE.leaves.map(l => l.m))};
    for (const m of allNames) {
      B[m] = function() {
        log(m, arguments);
        if (drySet.has(m)) return "SHOULD_NEVER_BE_CALLED_DIRECTLY";
        return "OK";
      };
    }

    // Separate darkithDry adapter mirroring DryRunBridge.kt / DryRun.kt
    if (${JSON.stringify(withDryRun)}) {
      window.darkithDry = {
        run: function(method, argsJson) {
          dryCalls.push({ method, argsJson });
          if (window.__bmTest.breakDryMethod === method) {
            return JSON.stringify({ dryRun: false, method, result: "OK", intercepted: false, hits: [] });
          }
          if (!drySet.has(method)) {
            return JSON.stringify({ dryRun: true, method, result: "ERROR: method not registered for dry-run: " + method, intercepted: false, hits: [] });
          }
          if (method === "clearDeviceOwner") {
            return JSON.stringify({ dryRun: true, method, result: "ERROR: com.darkith.transliaison is not active Device Owner (uid=10000)", intercepted: false, hits: [] });
          }
          return JSON.stringify({
            dryRun: true,
            method,
            result: "OK",
            intercepted: true,
            hits: [{ site: method, detail: "dry-run intercepted" }]
          });
        }
      };
    }

    // Path A pure live reads (34)
    B.version = function(){ log("version", arguments); return window.__bmTest.breakVersion ? "" : "hk-bridge-53"; };
    B.apkVersion = function(){ log("apkVersion", arguments); return "bridge=hk-bridge-53\\npkg=2.1.0-omega (4)"; };
    B.deviceVersion = function(){ log("deviceVersion", arguments); return "dev-2"; };
    B.deviceResult = function(id){ log("deviceResult", arguments); return ""; };
    B.cameraList = function(){ log("cameraList", arguments); return "[]"; };
    B.dialTelephony = function(){ log("dialTelephony", arguments); return JSON.stringify({ hasTelephony: true, carrier: "Test" }); };
    B.execCaps = function(){ log("execCaps", arguments); return JSON.stringify({ pty: false, proot: true }); };
    B.execList = function(){ log("execList", arguments); return "[]"; };
    B.fileList = function(p){ log("fileList", arguments); return JSON.stringify([{ name: "user-keep.txt", path: PREEXISTING_PATH, dir: false }]); };
    B.fileRoots = function(){ log("fileRoots", arguments); return "/sdcard\\u0001/data/user/0/com.darkith.transliaison/files"; };
    B.fsList = function(p){ log("fsList", arguments); return JSON.stringify({ ok: true, kind: p ? "dir" : "root", entries: [{ name: "0", path: "/sdcard", type: "root", bytes: 0, mtime: 0 }] }); };
    B.getAppIcon = function(pkg){ log("getAppIcon", arguments); return "data:image/png;base64,iVBORw0KGgo="; };
    B.getInstalledApps = function(){ log("getInstalledApps", arguments); return JSON.stringify([{ name: "Homekeeper", pkg: "com.darkith.transliaison" }]); };
    B.graftAlpineDiagnose = function(){ log("graftAlpineDiagnose", arguments); return "guest diagnostics\\nproot binary OK"; };
    B.graftAlpineStatus = function(){ log("graftAlpineStatus", arguments); return "alpine ready"; };
    B.hwBtBonded = function(){ log("hwBtBonded", arguments); return JSON.stringify({ count: 0, devices: [] }); };
    B.hwCaps = function(){ log("hwCaps", arguments); return JSON.stringify({ bt: true, nfc: false }); };
    B.hwLanInfo = function(){ log("hwLanInfo", arguments); return JSON.stringify({ up: true }); };
    B.hwNfc = function(){ log("hwNfc", arguments); return JSON.stringify({ present: false }); };
    B.hwPermCensus = function(){ log("hwPermCensus", arguments); return JSON.stringify({ granted: 4, denied: 0 }); };
    B.hwSensorRead = function(name, ms){ log("hwSensorRead", arguments); return JSON.stringify({ sensor: name || "accelerometer", samples: 1 }); };
    B.hwSensors = function(){ log("hwSensors", arguments); return JSON.stringify({ count: 1, sensors: [{ name: "accelerometer" }] }); };
    B.hwUsb = function(){ log("hwUsb", arguments); return JSON.stringify({ count: 0, devices: [] }); };
    B.memInfo = function(){ log("memInfo", arguments); return window.__bmTest.breakMemInfo ? "NOT_JSON{{{" : JSON.stringify({ total: 4000000000, avail: 1200000000 }); };
    B.osOwnershipStatus = function(){ log("osOwnershipStatus", arguments); return JSON.stringify({ pkg: "com.darkith.transliaison", isDeviceOwner: false }); };
    B.pkgListDetailed = function(inc){ log("pkgListDetailed", arguments); return JSON.stringify([{ name: "Homekeeper", pkg: "com.darkith.transliaison", system: false }]); };
    B.shellEnv = function(){ log("shellEnv", arguments); return JSON.stringify({ cwd, env: Object.assign({ TMPDIR: "/tmp/dk-test", HOME: "/sdcard/Darkith" }, envVars) }); };
    B.shellHistory = function(){ log("shellHistory", arguments); return JSON.stringify(["echo ok"]); };
    B.signerSignature = function(){ log("signerSignature", arguments); return JSON.stringify({ signer: "abc123", device: "dev1", nonce: "999", sig: "deadbeef", algo: "HmacSHA256" }); };
    B.storageGranted = function(){ log("storageGranted", arguments); return true; };
    B.sysInfo = function(){ log("sysInfo", arguments); return JSON.stringify({ model: "TECNO-KJ5", sdk: 35 }); };
    B.sysPermissions = function(){ log("sysPermissions", arguments); return JSON.stringify([{ name: "android.permission.READ_CONTACTS", granted: true }, { name: "android.permission.READ_SMS", granted: false }]); };
    B.translateHtml = function(html, pkg, name){ log("translateHtml", arguments); return JSON.stringify({ ok: true, pkg }); };
    B.verifySignerSignature = function(s, n, sig){ log("verifySignerSignature", arguments); return (s === "abc123" && n === "999" && sig === "deadbeef"); };

    // Path A/C count-only PIM reads (contain secret payloads that MUST be discarded)
    B.contactsList = function(limit){ log("contactsList", arguments); return JSON.stringify([{ name: "SECRET_PIM_999 Alice", phone: "555-999-0001" }]); };
    B.contactsSearch = function(q){ log("contactsSearch", arguments); return JSON.stringify([{ name: "SECRET_PIM_999 Bob", phone: "555-999-0002" }]); };
    B.mediaList = function(kind, limit){ log("mediaList", arguments); return JSON.stringify([{ path: "/sdcard/DCIM/SECRET_PIM_999.jpg" }]); };
    B.smsInbox = function(limit){ log("smsInbox", arguments); return JSON.stringify([{ address: "555-999-0003", body: "SECRET_PIM_999 otp=123456" }]); };

    // Path B refusal guards (exact Kotlin contracts)
    B.execBegin = function(cmd, cwdArg){ log("execBegin", arguments); return !cmd ? "ERROR: empty command" : "sess-1"; };
    B.execRead = function(id){ log("execRead", arguments); return id === "__none__" ? "ERROR: no such session: __none__" : ""; };
    B.execWrite = function(id, data){ log("execWrite", arguments); return id === "__none__" ? "ERROR: no such session: __none__" : "OK"; };
    B.execSignal = function(id, sig){ log("execSignal", arguments); return id === "__none__" ? "ERROR: no such session: __none__" : "OK"; };
    B.openFolderIn = function(pkg, p){ log("openFolderIn", arguments); return pkg === "no.such.pkg.zz" ? "ERROR: app not installed: no.such.pkg.zz" : "OK"; };
    B.shareFiles = function(j){ log("shareFiles", arguments); return "ERROR: sharing needs a FileProvider; not in this raw-chain build"; };
    B.webSurfaceOpen = function(id, url){ log("webSurfaceOpen", arguments); return /[^a-zA-Z0-9_-]/.test(String(id)) ? "ERROR: bad tab id" : "OK"; };

    // Path B scratch dir operations (zipPaths enforces real Kotlin "destination already exists" contract!)
    B.fileDirs = function(p){ log("fileDirs", arguments); dirs.add(p); return "OK"; };
    B.fileWrite = function(p, c){
      log("fileWrite", arguments);
      fsMap[p] = String(c);
      if (String(p).includes("/Darkith/receipts/")) receipts[p] = String(c);
      return "OK";
    };
    B.fileRead = function(p){ log("fileRead", arguments); return Object.prototype.hasOwnProperty.call(fsMap, p) ? fsMap[p] : "ERROR: missing"; };
    B.fileStat = function(p){ log("fileStat", arguments); return Object.prototype.hasOwnProperty.call(fsMap, p) ? JSON.stringify({ path: p, bytes: fsMap[p].length }) : "ERROR: missing"; };
    B.fileCopy = function(a, b){ log("fileCopy", arguments); fsMap[b] = fsMap[a] || ""; return "OK"; };
    B.fileMove = function(a, b){ log("fileMove", arguments); fsMap[b] = fsMap[a] || ""; delete fsMap[a]; return "OK"; };
    B.fileDelete = function(p){ log("fileDelete", arguments); delete fsMap[p]; dirs.delete(p); return "OK"; };
    B.zipPaths = function(json, dest){
      log("zipPaths", arguments);
      if (Object.prototype.hasOwnProperty.call(fsMap, dest)) return "ERROR: destination already exists";
      fsMap[dest] = "PK_ZIP";
      return "Created probe.zip (1 files)";
    };
    B.unzipTo = function(src, dest){ log("unzipTo", arguments); dirs.add(dest); fsMap[dest + "probe.txt"] = "dk-uz"; return "Extracted 1 files into " + dest; };
    B.shell = function(cmd){ log("shell", arguments); return "dk-ok"; };
    B.shellExec = function(cmd){ log("shellExec", arguments); return "dk-ok"; };
    B.shellExecT = function(cmd, secs){
      log("shellExecT", arguments);
      const rm = String(cmd).match(/^rm -rf '([^']+)'$/);
      if (rm) {
        const prefix = rm[1];
        for (const k of Object.keys(fsMap)) if (k.startsWith(prefix)) delete fsMap[k];
        for (const d of Array.from(dirs)) if (d.startsWith(prefix)) dirs.delete(d);
        return "";
      }
      return "dk-ok";
    };
    B.shellSetCwd = function(p){ log("shellSetCwd", arguments); cwd = String(p); return "OK"; };
    B.shellSetEnv = function(k, v){ log("shellSetEnv", arguments); envVars[k] = String(v); return "OK"; };
  })();
  `;
}

let pass = 0, fail = 0;
const failures = [];
function assert(cond, msg, detail) {
  if (cond) { pass++; console.log("PASS " + msg); }
  else { fail++; failures.push(msg + (detail ? " :: " + detail : "")); console.log("FAIL " + msg + (detail ? " :: " + detail : "")); }
}

(async () => {
  const br = await chromium.launch({ executablePath: EXEC });
  try {
    // --- Main suite WITH darkithDry (new APK with DryRunBridge) ---
    const ctx = await br.newContext({ viewport: { width: 390, height: 844 } });
    const pg = await ctx.newPage();
    const errs = [];
    pg.on("pageerror", e => errs.push("pageerror: " + e.message));
    await pg.addInitScript(makeFakeBridgeScript({ withDryRun: true }));
    await pg.goto("file://" + HK_PAGE);
    await pg.waitForTimeout(800);

    // Navigate to Bridge Map view
    await pg.evaluate(() => { if (typeof App.go === "function") App.go("bridge"); });
    await pg.waitForTimeout(200);

    // Test 6: Merkle root exact parity JS === Python === pin
    const jsRoot = await pg.evaluate(() => App.computeBridgeMerkleRoot());
    assert(jsRoot === EXPECTED_ROOT, "Test 6: JS computeBridgeMerkleRoot() matches bridge_tree.json BRIDGE_ROOT", jsRoot + " != " + EXPECTED_ROOT);

    // Seed user browser data (tabs, bookmarks, history) to verify autophagy never wipes them
    await pg.evaluate(() => {
      if (App.S) {
        App.S.bookmarks = App.S.bookmarks || [];
        App.S.bookmarks.push({ title: "KeepBM", url: "https://example.com/keep" });
        App.S.history = App.S.history || [];
        App.S.history.push({ title: "KeepHist", url: "https://example.com/hist", ts: Date.now() });
      }
      localStorage.setItem("dk_keep_sentinel", "USER_STATE_OK");
    });

    // Test 1: Run full circuit against fakebridge + darkithDry
    const res1 = await pg.evaluate((dryNames) => {
      const callStart = window.__bmTest.calls.length;
      const dryStart = window.__bmTest.dryCalls.length;
      const r = App.runBridgeCircuit();
      const circuitCalls = window.__bmTest.calls.slice(callStart);
      const circuitDryCalls = window.__bmTest.dryCalls.slice(dryStart);
      const view = document.getElementById("view-bridge");
      const summary = document.getElementById("br-summary");
      const rows = Array.from(document.querySelectorAll("#br-list .br-row"));
      const drySet = new Set(dryNames);
      const directDryCalled = circuitCalls.filter(c => drySet.has(c.m));
      const gateChips = rows.length ? rows[0].querySelectorAll(".br-gates .br-gate").length : 0;
      const receiptKeys = Object.keys(window.__bmTest.receipts);
      const writtenReceipt = receiptKeys.length ? window.__bmTest.receipts[receiptKeys[receiptKeys.length - 1]] : "";
      const scratchLeft = Object.keys(window.__bmTest.fsMap).filter(k => k.startsWith("/tmp/dk-test/bridge-circuit-"));
      const scratchDirsLeft = Array.from(window.__bmTest.dirs).filter(k => k.startsWith("/tmp/dk-test/bridge-circuit-"));
      const scratchUsed = circuitCalls.some(c => c.m === "fileDirs" && String(c.args[0] || "").startsWith("/tmp/dk-test/bridge-circuit-"));
      const rmUsed = circuitCalls.some(c => c.m === "shellExecT" && String(c.args[0] || "").includes("rm -rf '/tmp/dk-test/bridge-circuit-"));
      return {
        receipt: r,
        rowCount: rows.length,
        gateChips,
        big: summary ? (summary.querySelector(".hios-big")?.textContent || "") : "",
        sub: summary ? (summary.querySelector(".hios-sub")?.textContent || "") : "",
        viewText: view ? view.innerText : "",
        dryCount: circuitDryCalls.length,
        directDryCalled: directDryCalled.map(c => c.m),
        writtenReceipt,
        scratchLeft,
        scratchDirsLeft,
        scratchUsed,
        rmUsed,
        preexisting: window.__bmTest.fsMap[window.__bmTest.PREEXISTING_PATH],
        statesPresent: {
          LIVE: r.counts.LIVE,
          SANDBOX_OK: r.counts.SANDBOX_OK,
          REFUSAL_OK: r.counts.REFUSAL_OK,
          DRY_RUN_OK: r.counts.DRY_RUN_OK,
          MISSING_ISOLATION: r.counts.MISSING_ISOLATION,
          LIED: r.counts.LIED,
          certified: r.counts.certified,
          deviceExercised: r.counts.deviceExercised,
          dryRun: r.counts.dryRun,
        },
        provenanceOk: !!(r.intent_declaration && r.accepted_by && r.rights && r.deliverable_target),
      };
    }, PATH_D_METHODS);

    assert(res1.rowCount === 111, "Test 1a: exact 111 Bridge Map rows rendered", "got " + res1.rowCount);
    assert(/111 \/ 111 certified/.test(res1.big), "Test 1b: headline reports '111 / 111 certified' with darkithDry", res1.big);
    assert(
      res1.sub.includes("device-exercised") &&
      res1.sub.includes("dry-run 52") &&
      res1.sub.includes("contract-only") &&
      res1.sub.includes("MISSING_ISOLATION 0") &&
      res1.sub.includes("pending grant"),
      "Test 1c: subtitle honestly separates device-exercised, dry-run 52, contract-only, MISSING_ISOLATION 0, pending grant",
      res1.sub
    );
    assert(
      res1.statesPresent.LIVE === 38 &&
      res1.statesPresent.REFUSAL_OK === 7 &&
      res1.statesPresent.SANDBOX_OK === 14 &&
      res1.statesPresent.DRY_RUN_OK === 52 &&
      res1.statesPresent.MISSING_ISOLATION === 0 &&
      res1.statesPresent.LIED === 0,
      "Test 1d: exact state counts (LIVE=38, REFUSAL_OK=7, SANDBOX_OK=14, DRY_RUN_OK=52, LIED=0)",
      JSON.stringify(res1.statesPresent)
    );
    assert(res1.gateChips === 5, "Test 1e: 5 gate chips rendered per row", "got " + res1.gateChips);
    assert(res1.dryCount === 52 && res1.directDryCalled.length === 0, "Test 1f: all 52 Path D methods routed through darkithDry with zero direct calls", JSON.stringify({ dryCount: res1.dryCount, directDryCalled: res1.directDryCalled }));
    assert(res1.provenanceOk, "Test 1g: receipt carries FORMULARY provenance fields");

    // Test 3: Zero SKIP text anywhere in #view-bridge DOM
    const skipMatch = res1.viewText.match(/\bskip\b/gi);
    assert(!skipMatch, "Test 3: zero literal 'SKIP' anywhere in #view-bridge DOM", JSON.stringify(skipMatch));

    // Test 4: PIM privacy lock
    const pimInDom = res1.viewText.includes("SECRET_PIM_999");
    const pimInReceipt = JSON.stringify(res1.receipt).includes("SECRET_PIM_999") || res1.writtenReceipt.includes("SECRET_PIM_999");
    assert(!pimInDom && !pimInReceipt, "Test 4: PIM secret payload NEVER retained in DOM or receipt", "dom=" + pimInDom + " rc=" + pimInReceipt);

    // Test 5: Scratch dir created in TMPDIR/bridge-circuit-<runId>/ and cleaned up; pre-existing files untouched
    assert(
      res1.scratchUsed && res1.rmUsed && res1.scratchLeft.length === 0 && res1.scratchDirsLeft.length === 0 && res1.preexisting === "DO_NOT_TOUCH",
      "Test 5: scratch dir allocated in TMPDIR, cleaned after run, pre-existing files untouched",
      JSON.stringify({ scratchUsed: res1.scratchUsed, rmUsed: res1.rmUsed, scratchLeft: res1.scratchLeft, scratchDirsLeft: res1.scratchDirsLeft, preexisting: res1.preexisting })
    );

    // Test 2: Mutant / broken return -> LIED (including malformed darkithDry envelope)
    const res2 = await pg.evaluate(() => {
      window.__bmTest.breakVersion = true;
      window.__bmTest.breakMemInfo = true;
      window.__bmTest.breakDryMethod = "dialNumber";
      const rV = App.probeBridgeMethod("version");
      const rM = App.probeBridgeMethod("memInfo");
      const dryEnt = App.BRIDGE_MAP.find(x => x.m === "dialNumber");
      const rD = App._probeLeafWithRecipe(dryEnt, {});
      window.__bmTest.breakVersion = false;
      window.__bmTest.breakMemInfo = false;
      window.__bmTest.breakDryMethod = null;
      return {
        vStatus: rV.status,
        mStatus: rM.status,
        dStatus: rD.status,
        vOk: rV.ok,
        mOk: rM.ok,
        dOk: rD.probe_ok,
      };
    });
    assert(
      res2.vStatus === "LIED" && res2.mStatus === "LIED" && res2.dStatus === "LIED" && !res2.vOk && !res2.mOk && !res2.dOk,
      "Test 2: broken version/memInfo/darkithDry envelope classified as LIED",
      JSON.stringify(res2)
    );

    // Test 7: Autophagic rejuvenation clears stale probes, preserves user data, reaches homeokinesis
    const res7 = await pg.evaluate(() => {
      App._brProbes.__stale_phantom__ = { status: "LIVE", invoked: true };
      const rc = App.rejuvenateBridge();
      const bmOk = !App.S || (App.S.bookmarks || []).some(b => b.title === "KeepBM");
      const histOk = !App.S || (App.S.history || []).some(h => h.title === "KeepHist");
      const sentOk = localStorage.getItem("dk_keep_sentinel") === "USER_STATE_OK";
      return {
        homeo: App._brHomeo,
        staleGone: !Object.prototype.hasOwnProperty.call(App._brProbes, "__stale_phantom__"),
        lied: rc.counts.LIED,
        certified: rc.counts.certified,
        bmOk,
        histOk,
        sentOk,
      };
    });
    assert(
      res7.homeo === "homeokinesis" && res7.staleGone && res7.lied === 0 && res7.certified === 111 && res7.bmOk && res7.histOk && res7.sentOk,
      "Test 7: rejuvenateBridge clears stale probes, preserves user bookmarks/history/storage, reaches homeokinesis",
      JSON.stringify(res7)
    );

    // Test 8: Upfront infographic Merkle tree, 5-step flowchart, 111-cell clickable matrix, and sensory toggles
    const res8 = await pg.evaluate(() => {
      const treeSvg = document.querySelector("#br-infographic svg.br-tree-svg");
      const flowSteps = document.querySelectorAll("#br-infographic .br-flow-step").length;
      const cells = document.querySelectorAll("#br-matrix .br-cell").length;
      const sensBtns = document.querySelectorAll("#br-infographic .br-sens-btn").length;
      const hasSys1 = App.apps.some(a => a.id === "sys1");
      const glyphs = App.apps.map(a => a.glyph);
      const uniqueGlyphs = new Set(glyphs).size;
      const firstCell = document.querySelector('#br-matrix .br-cell[data-m="apkVersion"]');
      if (firstCell) firstCell.click();
      const jumped = !!document.querySelector('#br-list .br-row[data-br-m="apkVersion"].flash');
      return { hasTreeSvg: !!treeSvg, flowSteps, cells, sensBtns, hasSys1, appCount: App.apps.length, uniqueGlyphs, jumped };
    });
    assert(res8.hasTreeSvg && res8.flowSteps === 5 && res8.cells === 111 && res8.sensBtns === 3, "Test 8a: upfront Merkle tree SVG, 5-step flowchart, 111-cell matrix & 3 sensory controls rendered", JSON.stringify(res8));
    assert(res8.jumped, "Test 8b: tapping a matrix cell jumps and highlights its exact leaf row");
    assert(!res8.hasSys1 && res8.uniqueGlyphs === res8.appCount, "Test 8c: duplicate Forge portal removed and all " + res8.appCount + " app icons are unique", JSON.stringify(res8));

    // Test 9: Streaming real-time CGI splash completes cleanly
    await pg.evaluate(() => {
      App._brRunning = false;
      App.runBridgeCircuit({ stream: true });
    });
    const ovOnMid = await pg.evaluate(() => document.getElementById("br-circuit-overlay").classList.contains("on"));
    await pg.waitForTimeout(1650);
    const streamEnd = await pg.evaluate(() => ({
      cnt: document.getElementById("br-ov-count")?.textContent || "",
      pct: document.getElementById("br-ov-pct")?.textContent || "",
      dis: document.getElementById("br-ov-dismiss")?.textContent || "",
      running: App._brRunning
    }));
    await pg.evaluate(() => App.dismissBridgeOverlay());
    assert(ovOnMid && streamEnd.cnt === "111 / 111" && streamEnd.pct === "100%" && !streamEnd.running, "Test 9: real-time streaming CGI splash streams 01 -> 111 and completes cleanly", JSON.stringify({ ovOnMid, streamEnd }));

    // Test 10: File Commander distinct zip-folder vs blank single-file vs .apk vs .sh icons
    const fcHtml = fs.readFileSync(path.join(ROOT, "app", "src", "main", "assets", "darkith-omega-file-commander.html"), "utf8");
    const hasZipSeam = fcHtml.includes("M12 7v2m0 2v2m0 2v2") && fcHtml.includes("center zipper seam");
    const hasBlankPaper = fcHtml.includes("blank folded-corner sheet of paper");
    const hasHexApk = fcHtml.includes('if (ext === "apk")');
    assert(hasZipSeam && hasBlankPaper && hasHexApk, "Test 10: File Commander renders unique zipper-folder, blank folded paper, and hex APK glyphs");

    // Test 11: Font unification + Settings top-guard clearance
    const uiCheck = await pg.evaluate(() => {
      App.resolve("aegis://settings");
      const bodyFont = getComputedStyle(document.body).fontFamily;
      const paneH2 = document.querySelector("#settings-stack .pane h2");
      const h2Font = paneH2 ? getComputedStyle(paneH2).fontFamily : "";
      const h2Top = paneH2 ? Math.round(paneH2.getBoundingClientRect().top) : -1;
      const guard = parseInt(getComputedStyle(document.documentElement).getPropertyValue("--top-guard"), 10) || 0;
      const hasLux = document.documentElement.innerHTML.includes("--lux-");
      const dkuPe = (() => {
        const el = document.getElementById("dku-watch");
        return el ? getComputedStyle(el).pointerEvents : "absent";
      })();
      return { bodyFont, h2Font, h2Top, guard, hasLux, dkuPe };
    });
    assert(
      !uiCheck.hasLux && uiCheck.bodyFont === uiCheck.h2Font && uiCheck.h2Top >= uiCheck.guard && uiCheck.guard >= 22 && uiCheck.dkuPe !== "none",
      "Test 11: unified --font stack (zero --lux-*), Settings h2 below >=22px top-guard, #dku-watch clickable",
      JSON.stringify(uiCheck)
    );

    assert(errs.length === 0, "Zero runtime page errors", JSON.stringify(errs));

    // --- Fallback honesty test WITHOUT darkithDry (simulates older installed APK) ---
    const ctxOld = await br.newContext({ viewport: { width: 390, height: 844 } });
    const pgOld = await ctxOld.newPage();
    await pgOld.addInitScript(makeFakeBridgeScript({ withDryRun: false }));
    await pgOld.goto("file://" + HK_PAGE);
    await pgOld.waitForTimeout(500);
    const oldRes = await pgOld.evaluate(() => {
      App.resolve("aegis://bridge");
      const r = App.runBridgeCircuit();
      return { certified: r.counts.certified, dryRunOk: r.counts.DRY_RUN_OK, missIso: r.counts.MISSING_ISOLATION, lied: r.counts.LIED };
    });
    assert(
      oldRes.certified === 59 && oldRes.dryRunOk === 0 && oldRes.missIso === 52 && oldRes.lied === 0,
      "Test 12: without darkithDry (old APK), Path D leaves honestly report MISSING_ISOLATION (59/111, zero faking)",
      JSON.stringify(oldRes)
    );
    await ctxOld.close();
  } finally {
    await br.close();
  }
  console.log(`\nSUMMARY: ${pass} passed, ${fail} failed`);
  if (fail > 0) {
    console.error("FAILURES:\n  - " + failures.join("\n  - "));
    process.exit(1);
  }
})();
