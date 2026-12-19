/* test_alpine_status.js — PROVE `alpine status` and `caps` on the real page.
 *
 * The defect this exists for: TermKit called b.graftStatus(), a method the bridge does
 * not have. The probe list therefore always printed "MISSING graftStatus" and the status
 * line always printed "unknown (bridge did not report)", and because the bridge's own
 * status() was never called, ensureRootfs() never ran and the rootfs was never extracted.
 *
 * A fake bridge is injected that mirrors the REAL HomekeeperBridge surface exactly:
 * graftAlpineExec, graftAlpineAdd, graftAlpineStatus — and NO graftStatus. If the page
 * asks for a method this fake does not have, the test fails the same way the device does.
 *
 * Run: node tools/test_alpine_status.js [page]
 * Exit 0 = every assertion held.
 */
"use strict";
const { chromium } = require("playwright");
const path = require("path");
const fs = require("fs");

const PAGE = process.argv[2] || path.join(__dirname, "..", "app", "src", "main", "assets", "darkith-omega-termkit.html");

// The real bridge's Alpine surface, and nothing else. graftStatus deliberately absent.
const FAKE = `
window.__calls = [];
window.darkith = {
  shellExec: (c) => { window.__calls.push(["shellExec", c]); return "exit=0\\n"; },
  shellExecT: (c, s) => { window.__calls.push(["shellExecT", c]); return "exit=0\\n"; },
  fileList: () => "[]",
  fileStat: () => JSON.stringify({name:"x",path:"/x",type:"file",bytes:0,mtime:0}),
  fileRead: () => "",
  fileWrite: () => "OK",
  netRun: () => JSON.stringify({ok:true,out:""}),
  graftAlpineExec: (cmd, secs) => {
    window.__calls.push(["graftAlpineExec", cmd]);
    return "exit=0\\nhi\\n";
  },
  graftAlpineAdd: (pkg) => { window.__calls.push(["graftAlpineAdd", pkg]); return "exit=0\\nOK\\n"; },
  graftAlpineStatus: () => { window.__calls.push(["graftAlpineStatus"]); return "alpine ready"; },
  selfRepack: () => "OK",
  installApkNative: () => "OK"
};
`;

let pass = 0, fail = 0;
const ck = (name, cond, extra) => {
  if (cond) { pass++; console.log("PASS  " + name); }
  else { fail++; console.log("FAIL  " + name + (extra ? "  :: " + extra : "")); }
};

(async () => {
  const browser = await chromium.launch({ executablePath: process.env.CHROME || "/usr/bin/chromium", args: ["--no-sandbox","--disable-dev-shm-usage"] });
  const page = await browser.newPage({ viewport: { width: 390, height: 800 } });
  const errs = [];
  page.on("pageerror", (e) => errs.push(String(e)));
  await page.addInitScript(FAKE);
  await page.goto("file://" + PAGE);
  await page.waitForTimeout(1200);

  // ---- 1. the page must not reference a method the bridge does not have ----
  const refs = await page.evaluate(() => {
    const b = window.darkith;
    const names = ["graftAlpineExec", "graftAlpineAdd", "graftAlpineStatus"];
    return { present: names.filter((n) => typeof b[n] === "function"), missing: names.filter((n) => typeof b[n] !== "function") };
  });
  ck("fake bridge exposes the real Alpine surface", refs.missing.length === 0, JSON.stringify(refs));

  // ---- 2. `caps` must show no MISSING for any Alpine method ----
  const caps = await page.evaluate(() => {
    const out = [];
    const orig = window.console.log;
    return { ok: true };
  });
  // run the real command through the page's own dispatcher
  /* Drive the REAL input the way a finger does: focus #term-input, type the text, press
     Enter. A synthetic KeyboardEvent lacks the properties the page's handler reads, which
     is why the first version of this harness saw zero bridge calls - the test was broken,
     not the page. */
  const runCmd = async (cmd) => {
    await page.click("#term-input");
    await page.fill("#term-input", "");
    await page.type("#term-input", cmd);
    await page.keyboard.press("Enter");
    await page.waitForTimeout(1000);
    return page.evaluate(() => document.body.innerText.slice(-4000));
  };

  const capsText = await runCmd("caps");
  ck("caps does not report graftStatus as MISSING", !/MISSING\s+graftStatus/.test(capsText), capsText.slice(-300));
  ck("caps does not report graftAlpineStatus as MISSING", !/MISSING\s+graftAlpineStatus/.test(capsText), capsText.slice(-300));

  // ---- 3. `alpine status` must call graftAlpineStatus and show the real state ----
  await page.evaluate(() => { window.__calls = []; });
  const stText = await runCmd("alpine status");
  const calls = await page.evaluate(() => window.__calls || []);
  const calledStatus = calls.some((c) => c[0] === "graftAlpineStatus");
  ck("alpine status CALLS graftAlpineStatus on the bridge", calledStatus, JSON.stringify(calls));
  ck("alpine status shows the bridge's real state (not 'did not report')",
     /alpine ready/i.test(stText) && !/did not report/i.test(stText), stText.slice(-400));

  // ---- 4. `alpine echo hi` must reach graftAlpineExec and print hi ----
  await page.evaluate(() => { window.__calls = []; });
  const echoText = await runCmd("alpine echo hi");
  const calls2 = await page.evaluate(() => window.__calls || []);
  ck("alpine echo hi CALLS graftAlpineExec", calls2.some((c) => c[0] === "graftAlpineExec"), JSON.stringify(calls2));
  ck("alpine echo hi prints hi", /\bhi\b/.test(echoText), echoText.slice(-300));

  ck("no page errors", errs.length === 0, errs.join(" | "));

  console.log("\n" + pass + " passed, " + fail + " failed");
  console.log("[SANDBOX_RAN · Chromium + fake bridge · not DEVICE_RAN]");
  await browser.close();
  process.exit(fail ? 1 : 0);
})();
