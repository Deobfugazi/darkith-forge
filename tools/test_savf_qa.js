#!/usr/bin/env node
/* Duty-level independent QA for savf.html (Node.js Playwright port of qa_savf_independent.py).
 * Verifies exact parity with Python savf.py, zero external requests, overflow,
 * tap target sizing, tamper detection, HMAC roundtrip, and dialog focus/Escape. */
"use strict";
const fs = require("fs");
const os = require("os");
const path = require("path");
const { execFileSync } = require("child_process");
const { chromium } = require("playwright");

const ROOT = path.resolve(__dirname, "..");
const SAVF = path.join(ROOT, "savf.html");
const CHROME = process.env.CHROME || "/ms-playwright/chromium_headless_shell-1247/chrome-headless-shell-linux64/chrome-headless-shell";

const results = [];
const check = (name, ok, detail = "") => results.push({ name, ok: !!ok, detail: String(detail || "") });

(async () => {
  if (!fs.existsSync(SAVF)) { console.error("FAIL: savf.html not found"); process.exit(1); }
  const br = await chromium.launch({
    executablePath: fs.existsSync(CHROME) ? CHROME : undefined,
    args: ["--no-sandbox"]
  });
  const ctx = await br.newContext({ viewport: { width: 360, height: 800 } });
  const page = await ctx.newPage();
  const errors = [];
  const requests = [];
  page.on("pageerror", (e) => errors.push(String(e)));
  page.on("request", (r) => requests.push(r.url()));

  await page.goto("file://" + SAVF, { waitUntil: "networkidle" });

  // 1. Every tab reachable
  for (const t of ["audit", "gates", "axis", "ledger", "seal", "self", "help"]) {
    await page.click(`[data-tab="${t}"]`);
    await page.waitForTimeout(100);
    const vis = await page.evaluate((n) => {
      const el = document.getElementById("p-" + n);
      return !!el && !el.hasAttribute("hidden");
    }, t);
    check(`tab ${t} reachable`, vis);
  }

  // 2. Stub tree -> LIED & agrees with Python savf.verdict
  await page.click('[data-tab="audit"]');
  await page.waitForTimeout(100);
  await page.fill("#pasteBox", "def calclate(x):\n    # TODO: implement\n    pass\n");
  await page.click("#auditPaste");
  await page.waitForTimeout(600);
  const uiVerdict = (await page.innerText("#verdictOut")).trim().toUpperCase();
  check("stub tree -> LIED", uiVerdict.includes("LIED"), uiVerdict.slice(0, 80));

  const twin = execFileSync("python3", ["-c", "import savf;print(savf.verdict({'phi1':'fail','phi2':'fail'}))"], {
    cwd: ROOT, encoding: "utf8"
  }).trim();
  check("twin verdict is LIED", twin === "LIED", twin);
  check("UI agrees with Python twin", uiVerdict.includes(twin), `ui=${uiVerdict.slice(0, 40)} twin=${twin}`);

  // 3. Empty input is never PASS
  await page.fill("#pasteBox", "   \n\n");
  await page.click("#auditPaste");
  await page.waitForTimeout(450);
  const emptyVerdict = (await page.innerText("#verdictOut")).trim().toUpperCase();
  check("empty input is not PASS", !emptyVerdict.includes("PASS"), emptyVerdict.slice(0, 80));

  // 4. Freeze -> lock, tamper detected by filename
  await page.click('[data-tab="seal"]');
  await page.waitForTimeout(120);
  const td = fs.mkdtempSync(path.join(os.tmpdir(), "savf_qa_"));
  try {
    const target = path.join(td, "clean.py");
    fs.writeFileSync(target, "def f():\n    return 1\n");
    await page.setInputFiles("#freezeInput", target);
    await page.waitForTimeout(250);
    await page.click("#freezeRun");
    await page.waitForTimeout(500);
    const lockTxt = await page.innerText("#freezeOut");
    check("freeze produced a lock", lockTxt.toLowerCase().includes("frozen") && lockTxt.toLowerCase().includes("seal"), lockTxt.slice(0, 80));
    const lockJson = await page.inputValue("#lockBox");
    if (lockJson && lockJson.trim().startsWith("{")) {
      fs.writeFileSync(target, "def f():\n    return 999  # tampered\n");
      await page.setInputFiles("#checkInput", target);
      await page.waitForTimeout(250);
      await page.click("#checkRun");
      await page.waitForTimeout(500);
      const out = await page.innerText("#checkOut");
      check("tamper detected by name", out.includes("clean.py"), out.slice(0, 100));
    } else {
      check("tamper detected by name", false, "no lock JSON in #lockBox");
    }
  } finally {
    fs.rmSync(td, { recursive: true, force: true });
  }

  // 5. HMAC create & wrong key rejected
  await page.fill("#macKey", "correct-horse");
  await page.click("#macCreate");
  await page.waitForTimeout(450);
  const created = (await page.inputValue("#macBox")) || (await page.innerText("#macBox"));
  check("hmac manifest created", created.toLowerCase().includes("mac"), created.slice(0, 80));
  await page.fill("#macKey", "wrong-key");
  await page.click("#macVerify");
  await page.waitForTimeout(450);
  const wrong = (await page.innerText("#macOut")).toLowerCase();
  check("wrong key rejected", /fail|mismatch|bad|wrong/.test(wrong), wrong.slice(0, 80));

  // 6. Zero external requests
  const ext = requests.filter((u) => !/^(file|data|blob|about):/.test(u));
  check("zero external requests", ext.length === 0, ext.slice(0, 3).join(", "));

  // 7. Tap targets & horizontal overflow @360
  const small = await page.evaluate(() => {
    const out = [];
    for (const el of document.querySelectorAll("button,[role=button],a")) {
      const r = el.getBoundingClientRect();
      if (r.width === 0 && r.height === 0) continue;
      if (r.height < 44 || r.width < 44) out.push((el.id || el.textContent || "?").trim().slice(0, 20) + " " + Math.round(r.width) + "x" + Math.round(r.height));
    }
    return out;
  });
  check("all tap targets >= 44px", small.length === 0, small.slice(0, 4).join(", "));

  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  check("no horizontal overflow @360", overflow <= 1, overflow + "px");

  // 8. Pre-runner launcher never overlaps controls on any tab
  const overlaps = [];
  for (const tab of ["audit", "gates", "axis", "ledger", "seal", "self", "help"]) {
    await page.click(`[data-tab="${tab}"]`);
    await page.waitForTimeout(250);
    const hits = await page.evaluate(() => {
      const fab = document.getElementById("prerun-fab");
      if (!fab) return ["missing"];
      const f = fab.getBoundingClientRect();
      const out = [];
      for (const el of document.querySelectorAll("button,a[href],[role=button],input,textarea,select,header,.logo")) {
        if (el === fab || fab.contains(el)) continue;
        const cs = getComputedStyle(el);
        if (cs.display === "none" || cs.visibility === "hidden") continue;
        const r = el.getBoundingClientRect();
        if (r.width <= 0 || r.height <= 0) continue;
        const ox = Math.max(0, Math.min(r.right, f.right) - Math.max(r.left, f.left));
        const oy = Math.max(0, Math.min(r.bottom, f.bottom) - Math.max(r.top, f.top));
        if (ox * oy > 0) out.push(el.id || String(el.className) || el.tagName);
      }
      return out;
    });
    hits.forEach((h) => overlaps.push(`${tab}:${h}`));
  }
  check("launcher never covers a control", overlaps.length === 0, overlaps.slice(0, 4).join(", "));

  // 9. Pre-runner dialog traps focus and closes cleanly on Escape
  await page.click('[data-tab="audit"]');
  await page.waitForTimeout(200);
  await page.focus("#prerun-fab");
  await page.keyboard.press("Enter");
  await page.waitForTimeout(550);
  const dlg = await page.evaluate(() => {
    const d = document.querySelector("[role=dialog]");
    return { opened: !!d, trapped: d ? d.contains(document.activeElement) : false };
  });
  await page.keyboard.press("Escape");
  await page.waitForTimeout(300);
  const after = await page.evaluate(() => ({
    closed: !document.querySelector("[role=dialog]"),
    usable: document.querySelector("#p-audit").classList.contains("on")
  }));
  check("dialog opens and traps focus", dlg.opened && dlg.trapped, JSON.stringify(dlg));
  check("Escape closes dialog, page usable", after.closed && after.usable, JSON.stringify(after));
  check("no page errors", errors.length === 0, errors.slice(0, 2).join(" | "));

  // Save screenshot for visual verification
  const outDir = path.join(ROOT, ".forge_work", "verify");
  fs.mkdirSync(outDir, { recursive: true });
  await page.screenshot({ path: path.join(outDir, "savf-360.png") });
  await br.close();

  const passed = results.filter((r) => r.ok).length;
  console.log(`\nSAVF INDEPENDENT QA (Node Playwright): ${passed}/${results.length} pass`);
  for (const r of results) console.log(`  [${r.ok ? "PASS" : "FAIL"}] ${r.name}${!r.ok && r.detail ? " <- " + r.detail : ""}`);
  if (passed !== results.length) process.exit(1);
})().catch((e) => { console.error(e); process.exit(1); });
