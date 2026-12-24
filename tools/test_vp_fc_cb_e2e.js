#!/usr/bin/env node
/* End-to-end visual & functional verification for:
 *  1) Browser zero-occlusion immersive/autohide modes & real viewport auto-coupling
 *  2) #viewer-docbar unclipped Render / Source / Open buttons at 360x800
 *  3) Decluttered File Commander (single-pane mobile switcher + distinct selection UX)
 *  4) Decluttered Codebase Manager (Editor | Apps tabs + two-tier minted app cards)
 */
"use strict";
const fs = require("fs");
const path = require("path");
const { chromium } = require("playwright");

const ROOT = path.resolve(__dirname, "..");
const HK = path.join(ROOT, "app/src/main/assets/homekeeper.html");
const FC = path.join(ROOT, "app/src/main/assets/darkith-omega-file-commander.html");
const OUT = path.join(ROOT, ".forge_work/verify");
const CHROME = process.env.CHROME || "/ms-playwright/chromium_headless_shell-1247/chrome-headless-shell-linux64/chrome-headless-shell";

fs.mkdirSync(OUT, { recursive: true });
const res = [];
const ok = (name, cond, detail = "") => res.push({ name, ok: !!cond, detail: String(detail || "") });

(async () => {
  const br = await chromium.launch({
    executablePath: fs.existsSync(CHROME) ? CHROME : undefined,
    args: ["--no-sandbox"]
  });

  /* === A. Browser docbar + immersive fullscreen + viewport auto-coupling === */
  {
    const ctx = await br.newContext({ viewport: { width: 360, height: 800 }, hasTouch: true });
    const pg = await ctx.newPage();
    const errs = [];
    pg.on("pageerror", (e) => errs.push(String(e)));
    await pg.goto("file://" + HK, { waitUntil: "domcontentloaded" });
    await pg.waitForTimeout(700);

    // Open a mock local HTML 4D World doc in the browser
    await pg.evaluate(() => {
      App.openDocTab(
        "darkith-terraria-4d.html",
        "<!doctype html><html><body style='margin:0;background:radial-gradient(#1c3a48,#07090e);color:#e8c268;font-family:sans-serif;display:flex;align-items:center;justify-content:center;height:100vh'><h2>4D World Canvas Runtime</h2></body></html>",
        "text/html",
        { filePath: "/sdcard/Darkith/darkith-terraria-4d.html" }
      );
    });
    await pg.waitForTimeout(450);

    // Check docbar buttons are 100% unclipped inside 360px
    const docbar = await pg.evaluate(() => {
      const db = document.getElementById("viewer-docbar");
      const dr = db.getBoundingClientRect();
      const btns = ["doc-mode-render", "doc-mode-source", "doc-open-file"].map((id) => {
        const el = document.getElementById(id);
        const r = el.getBoundingClientRect();
        return { id, left: Math.round(r.left), right: Math.round(r.right), w: Math.round(r.width), inside: r.left >= dr.left - 1 && r.right <= dr.right + 1 && r.width > 20 };
      });
      return { dbW: Math.round(dr.width), vpW: window.innerWidth, btns, badge: document.getElementById("viewer-doc-badge").textContent };
    });
    ok("browser 360px: docbar Render/Source/Open all unclipped", docbar.btns.every((b) => b.inside), JSON.stringify(docbar));

    // Check hardware viewport CSS variables coupled to actual 360x800
    const vpMetrics = await pg.evaluate(() => {
      const cs = getComputedStyle(document.documentElement);
      return {
        vpW: cs.getPropertyValue("--vp-w").trim(),
        vpH: cs.getPropertyValue("--vp-h").trim(),
        orient: document.documentElement.dataset.vpOrient
      };
    });
    ok("browser: viewport CSS vars auto-coupled to 360x800 portrait", vpMetrics.vpW === "360px" && vpMetrics.vpH === "800px" && vpMetrics.orient === "portrait", JSON.stringify(vpMetrics));

    await pg.screenshot({ path: path.join(OUT, "browser-doc-normal-360.png") });

    // Engage immersive fullscreen via 1-tap button
    await pg.click("#viewer-imm-btn");
    await pg.waitForTimeout(300);
    const imm = await pg.evaluate(() => {
      const v = document.getElementById("viewer");
      const f = document.getElementById("viewer-frames").getBoundingClientRect();
      const chr = getComputedStyle(document.getElementById("viewer-chrome")).display;
      const dock = getComputedStyle(document.getElementById("task-strip")).display;
      return {
        hasImmClass: v.classList.contains("chrome-immersive"),
        bodyImm: document.body.classList.contains("vk-immersive"),
        chromeDisplay: chr,
        dockDisplay: dock,
        frameHeightPct: Math.round((f.height / window.innerHeight) * 100)
      };
    });
    ok("browser: immersive mode achieves >=98% viewport (0 occlusion)", imm.hasImmClass && imm.bodyImm && imm.chromeDisplay === "none" && imm.dockDisplay === "none" && imm.frameHeightPct >= 98, JSON.stringify(imm));
    await pg.screenshot({ path: path.join(OUT, "browser-doc-immersive-360.png") });

    // Exit via viewer-pill
    await pg.click("#viewer-pill");
    await pg.waitForTimeout(250);
    const afterExit = await pg.evaluate(() => ({
      hasImm: document.getElementById("viewer").classList.contains("chrome-immersive"),
      chromeVis: getComputedStyle(document.getElementById("viewer-chrome")).display !== "none"
    }));
    ok("browser: tapping viewer-pill exits immersive & restores bar", !afterExit.hasImm && afterExit.chromeVis, JSON.stringify(afterExit));

    // Switch to autohide mode via Browser Settings select
    await pg.evaluate(() => { App.browserCfg.chromeMode = "autohide"; App.saveBrowserCfg(); });
    await pg.waitForTimeout(100);
    const autoOn = await pg.evaluate(() => document.getElementById("viewer").classList.contains("chrome-autohide"));
    ok("browser: chromeMode='autohide' truly applied", autoOn);

    // Switch to landscape (800x360) with immersiveAuto=true -> auto-collapses!
    await pg.evaluate(() => { App.browserCfg.chromeMode = "compact"; App.browserCfg.immersiveAuto = true; App.saveBrowserCfg(); });
    await pg.setViewportSize({ width: 800, height: 360 });
    await pg.waitForTimeout(300);
    const land = await pg.evaluate(() => ({
      orient: document.documentElement.dataset.vpOrient,
      vpW: getComputedStyle(document.documentElement).getPropertyValue("--vp-w").trim(),
      imm: document.getElementById("viewer").classList.contains("chrome-immersive")
    }));
    ok("browser: landscape doc auto-engages immersive & updates --vp-w", land.orient === "landscape" && land.vpW === "800px" && land.imm, JSON.stringify(land));

    // Reset back to portrait 360x800 and test Codebase Manager declutter
    await pg.setViewportSize({ width: 360, height: 800 });
    await pg.evaluate(() => {
      App.closeTab(App.currentTab);
      App.mintedApps = [
        { id: "m1", label: "Darkith 4D Terraria Studio", ver: 3, size: 84210, exported: true },
        { id: "m2", label: "CAD Arkith Moto Engine", ver: 1, size: 51200, exported: false }
      ];
      App.openUnifiedEditor();
    });
    await pg.waitForTimeout(400);
    await pg.screenshot({ path: path.join(OUT, "codebase-editor-360.png") });
    await pg.click("#cb-tab-apps");
    await pg.waitForTimeout(250);
    const cbApps = await pg.evaluate(() => ({
      tab: document.getElementById("view-codebase").getAttribute("data-cb-tab"),
      cards: document.querySelectorAll("#cb-apps .cbcard").length,
      cnt: document.getElementById("cb-apps-cnt").textContent,
      overflow: document.documentElement.scrollWidth - document.documentElement.clientWidth
    }));
    ok("codebase 360px: Apps tab renders 2 clean cards, 0 overflow", cbApps.tab === "apps" && cbApps.cards === 2 && cbApps.cnt === "2" && cbApps.overflow <= 1, JSON.stringify(cbApps));
    await pg.screenshot({ path: path.join(OUT, "codebase-apps-360.png") });
    ok("homekeeper: zero page errors", errs.length === 0, errs.join(" | "));
    await ctx.close();
  }

  /* === B. File Commander decluttered mobile 360x800 === */
  {
    const ctx = await br.newContext({ viewport: { width: 360, height: 800 }, hasTouch: true });
    const pg = await ctx.newPage();
    await pg.addInitScript(() => {
      const FILES = {
        "/sdcard/Darkith/": [
          { name: "arkith-4d-world.html", type: "file", dir: false, size: 84210, mtime: 1766560000000, perm: "rw-" },
          { name: "savf_core.html", type: "file", dir: false, size: 96790, mtime: 1766550000000, perm: "rw-" },
          { name: "receipts", type: "dir", dir: true, size: 0, mtime: 1766540000000, perm: "rwx" },
          { name: "darkith-omega-clinic.html", type: "file", dir: false, size: 145781, mtime: 1766530000000, perm: "rw-" }
        ],
        "/sdcard/Download/": [
          { name: "build-notes.md", type: "file", dir: false, size: 4200, mtime: 1766550000000, perm: "rw-" }
        ]
      };
      window.darkith = {
        fileList: (p) => JSON.stringify(FILES[p] || FILES[p + "/"] || []),
        fileStat: () => JSON.stringify({ exists: true, size: 100 })
      };
    });
    const errs = [];
    pg.on("pageerror", (e) => errs.push(String(e)));
    await pg.goto("file://" + FC, { waitUntil: "domcontentloaded" });
    await pg.waitForTimeout(400);

    const single = await pg.evaluate(() => ({
      isSingle: document.body.classList.contains("fc-mobile-single"),
      rHidden: getComputedStyle(document.getElementById("pane-r")).display === "none",
      lHeight: Math.round(document.getElementById("pane-l").getBoundingClientRect().height),
      overflow: document.documentElement.scrollWidth - document.documentElement.clientWidth
    }));
    ok("file commander 360px: defaults to spacious single-pane L", single.isSingle && single.rHidden && single.lHeight >= 400 && single.overflow <= 1, JSON.stringify(single));

    // Toggle two checkboxes so selection vs cursor is clearly captured in screenshot
    await pg.click('#list-l .tc-row[data-file="arkith-4d-world.html"] .tc-chk');
    await pg.click('#list-l .tc-row[data-file="savf_core.html"] .tc-chk');
    await pg.waitForTimeout(200);
    await pg.screenshot({ path: path.join(OUT, "file-commander-360.png") });
    const selCount = await pg.evaluate(() => document.querySelectorAll("#list-l .tc-row.is-selected").length);
    ok("file commander: unmistakable multi-select works (2 selected)", selCount === 2, String(selCount));

    // Switch to R pane via switcher tab
    await pg.click("#fc-sw-r");
    await pg.waitForTimeout(150);
    const swR = await pg.evaluate(() => ({
      pane: document.body.getAttribute("data-fc-pane"),
      lHidden: getComputedStyle(document.getElementById("pane-l")).display === "none",
      rVis: getComputedStyle(document.getElementById("pane-r")).display !== "none"
    }));
    ok("file commander: mobile switcher flips to R pane cleanly", swR.pane === "R" && swR.lHidden && swR.rVis, JSON.stringify(swR));
    ok("file commander: zero page errors", errs.length === 0, errs.join(" | "));
    await ctx.close();
  }

  await br.close();
  const pass = res.filter((r) => r.ok).length;
  console.log(`\nVP / IMMERSIVE / FC / CB E2E: ${pass}/${res.length} pass`);
  for (const r of res) console.log(`  [${r.ok ? "PASS" : "FAIL"}] ${r.name}${!r.ok && r.detail ? " <- " + r.detail : ""}`);
  if (pass !== res.length) process.exit(1);
})().catch((e) => { console.error(e); process.exit(1); });
