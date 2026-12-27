/* test_fc_to_browser_e2e.js — Proves end-to-end integration between the real
 * homekeeper.html shell and the real darkith-omega-file-commander.html iframe.
 *
 * Verifies that self-contained .html docs, .md/.json/.svg/.txt/.kt/.apk files
 * route cleanly to Homekeeper's single upgraded Sovereign Browser, built-in
 * Edit Source, native installApkNative, or real Android chooser (pkg=""),
 * and NEVER open duplicate darkith-omega-diamondkeep.html or pass fake pkg names.
 */
const http = require("http");
const fs = require("fs");
const path = require("path");
const { chromium } = require("playwright");

const DEFAULT_CHROME = "/ms-playwright/chromium_headless_shell-1247/chrome-headless-shell-linux64/chrome-headless-shell";
const CHROME = process.env.CHROME || (fs.existsSync(DEFAULT_CHROME) ? DEFAULT_CHROME : undefined);
const ASSETS_DIR = path.resolve("app/src/main/assets");
const FAKE = fs.readFileSync(path.resolve("tools/hkb_harness/fakehk.js"), "utf8");

let pass = 0, fail = 0;
function ok(cond, name, extra) {
  if (cond) { pass++; console.log("PASS " + name); }
  else { fail++; console.log("FAIL " + name + (extra ? " -> " + extra : "")); }
}

function startStatic() {
  const mime = { ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".css": "text/css; charset=utf-8", ".png": "image/png", ".svg": "image/svg+xml" };
  return new Promise((resolve) => {
    const srv = http.createServer((req, res) => {
      const clean = decodeURIComponent((req.url || "/").split("?")[0]);
      const fp = path.join(ASSETS_DIR, clean === "/" ? "homekeeper.html" : clean);
      if (!fp.startsWith(ASSETS_DIR) || !fs.existsSync(fp) || fs.statSync(fp).isDirectory()) {
        res.writeHead(404); res.end("not found"); return;
      }
      let data = fs.readFileSync(fp);
      if (path.basename(fp) === "homekeeper.html") {
        // Mirror Android WebView's file:///android_asset/ mount onto the local test server.
        data = Buffer.from(data.toString("utf8").replace(/file:\/\/\/android_asset\//g, "/"));
      }
      res.writeHead(200, { "Content-Type": mime[path.extname(fp)] || "application/octet-stream" });
      res.end(data);
    });
    srv.listen(0, "127.0.0.1", () => resolve({ srv, url: `http://127.0.0.1:${srv.address().port}` }));
  });
}

(async () => {
  const { srv, url: baseUrl } = await startStatic();
  const br = await chromium.launch({
    executablePath: CHROME,
    args: ["--no-sandbox", "--disable-dev-shm-usage"]
  });

  const ctx = await br.newContext({ viewport: { width: 390, height: 844 } });
  const pg = await ctx.newPage();
  const errs = [];
  pg.on("pageerror", (e) => errs.push(String(e)));

  await pg.addInitScript(FAKE);
  await pg.addInitScript(() => {
    if (window.top !== window) {
      try {
        if (window.top.darkith) {
          window.darkith = window.top.darkith;
          window.__calls = window.top.__calls;
          window.__installed = window.top.__installed;
          window.__fs = window.top.__fs;
          return;
        }
      } catch (_) {}
    }
    window.__installed = [];
    window.__fs["/sdcard/Darkith/demo_app.html"] = {
      type: "file",
      content: "<!doctype html><html><body><h1 id='msg'>SOVEREIGN_HTML_OK</h1><p>Self-contained doc</p></body></html>",
      mtime: 1765850000000
    };
    window.__fs["/sdcard/Darkith/guide.md"] = {
      type: "file",
      content: "# Guide Title\nHello **Omega**\n",
      mtime: 1765850000000
    };
    window.__fs["/sdcard/Darkith/data.json"] = {
      type: "file",
      content: '{"ok":true,"v":42}',
      mtime: 1765850000000
    };
    window.__fs["/sdcard/Darkith/Main.kt"] = {
      type: "file",
      content: "fun main() = println(\"hi\")\n",
      mtime: 1765850000000
    };
    window.__fs["/sdcard/Darkith/test_update.apk"] = {
      type: "file",
      content: "PK\u0003\u0004fakeapk",
      mtime: 1765850000000
    };
    window.darkith.installApkNative = function (p) {
      window.__installed.push(p);
      return "OK: confirm prompt requested";
    };
    window.darkith.openWith = function (p, mime, pkg) {
      window.__calls.push(["openWith", p, mime, pkg]);
      return "OK";
    };
  });

  // Load real homekeeper.html shell over HTTP mirroring /android_asset/
  await pg.goto(baseUrl + "/homekeeper.html");
  await pg.waitForTimeout(700);

  // Open real File Commander inside homekeeper.html
  await pg.evaluate(() => App.openSuiteApp("files"));
  await pg.waitForTimeout(800);

  const fcFrame = pg.frames().find((f) => f.url().includes("darkith-omega-file-commander.html"));
  ok(!!fcFrame, "e2e: File Commander mounted inside Homekeeper shell", JSON.stringify(pg.frames().map((f) => f.url())));
  if (!fcFrame) { await br.close(); srv.close(); process.exit(1); }

  // Helper to select a single row in L pane of File Commander
  async function selectRow(name) {
    await fcFrame.evaluate((n) => {
      const rows = [...document.querySelectorAll("#list-l .tc-row")];
      const target = rows.find((r) => r.dataset.file === n);
      if (!target) throw new Error("row not found: " + n);
      rows.forEach((r) => {
        const isSel = r.classList.contains("is-selected");
        if (r === target ? !isSel : isSel) r.click();
      });
    }, name);
    await pg.waitForTimeout(80);
  }

  // 1. Open self-contained .html doc via right-click -> Open in Browser
  await pg.evaluate(() => { window.__calls.length = 0; });
  await selectRow("demo_app.html");
  await fcFrame.locator('#list-l .tc-row[data-file="demo_app.html"]').click({ button: "right" });
  await pg.waitForTimeout(100);
  const ctxText = await fcFrame.$eval("#tc-ctx-menu", (e) => e.textContent);
  ok(/Open in Browser/i.test(ctxText) && /Edit Source/i.test(ctxText) && /Android System App/i.test(ctxText),
    "e2e: HTML context menu offers Open in Browser, Edit Source, Android System App");
  await fcFrame.locator("#tc-ctx-menu .tc-ctx-item", { hasText: "Open in Browser" }).first().click();
  await pg.waitForTimeout(500);

  // Verify Homekeeper's upgraded Sovereign Browser opened the doc — NOT DiamondKeep!
  const browserCheck = await pg.evaluate(() => {
    const t = App.curTab();
    const diamondOpened = App.tabs.some((x) => String(x.uri || "").includes("diamondkeep"));
    const bogusOpenWith = window.__calls.filter((c) => c[0] === "openWith");
    return {
      kind: t && t.kind,
      title: t && t.title,
      docMode: t && t.docMode,
      mime: t && t.mime,
      diamondOpened,
      bogusOpenWith,
      docBarVisible: getComputedStyle(document.getElementById("viewer-docbar")).display !== "none"
    };
  });
  ok(browserCheck.kind === "doc" && browserCheck.title === "demo_app.html" && browserCheck.docMode === "render" && browserCheck.docBarVisible,
    "e2e: .html opens directly in Homekeeper Sovereign Browser with Render/Source bar", JSON.stringify(browserCheck));
  ok(!browserCheck.diamondOpened, "e2e: NEVER opens duplicate darkith-omega-diamondkeep.html");
  ok(browserCheck.bogusOpenWith.length === 0, "e2e: NEVER fires bogus openWith(pkg='browser')", JSON.stringify(browserCheck.bogusOpenWith));

  // Verify the rendered iframe actually contains SOVEREIGN_HTML_OK
  const renderedText = await pg.evaluate(() => {
    const t = App.curTab();
    return (t && t.frame && t.frame.srcdoc) || "";
  });
  ok(renderedText.includes("SOVEREIGN_HTML_OK"), "e2e: Sovereign Browser tab renders real HTML doc content");

  // 2. Toggle Source / Render in Sovereign Browser
  await pg.locator("#doc-mode-source").click();
  await pg.waitForTimeout(150);
  const srcCheck = await pg.evaluate(() => ({
    mode: App.curTab().docMode,
    srcdoc: App.curTab().frame.srcdoc
  }));
  ok(srcCheck.mode === "source" && srcCheck.srcdoc.includes("&lt;h1 id=&#39;msg&#39;&gt;") || srcCheck.srcdoc.includes("&lt;h1"),
    "e2e: Source toggle switches HTML tab to escaped source view", srcCheck.mode);
  await pg.locator("#doc-mode-render").click();
  await pg.waitForTimeout(100);

  // Switch back to File Commander tab
  await pg.evaluate(() => App.openSuiteApp("files"));
  await pg.waitForTimeout(300);

  const openSnap = async () => {
    const isOpen = await fcFrame.evaluate(() => document.getElementById("tc-snap-drawer")?.dataset.open === "true");
    if (!isOpen) { await fcFrame.locator("#btn-snap-drawer").click(); await pg.waitForTimeout(180); }
  };

  // 3. Open With dialog on demo_app.html: zero disabled ghost rows, working Browser (Source View) & Android System App…
  await selectRow("demo_app.html");
  await openSnap();
  await fcFrame.locator('[data-cmd="OPEN_WITH"]').click();
  await pg.waitForTimeout(150);
  const owInfo = await fcFrame.evaluate(() => {
    const btns = [...document.querySelectorAll("#dlg-handlers button")];
    return {
      labels: btns.map((b) => b.textContent.trim()),
      disabledCount: btns.filter((b) => b.disabled).length
    };
  });
  ok(owInfo.disabledCount === 0 && owInfo.labels.some((l) => /Sovereign Browser/.test(l)) && owInfo.labels.some((l) => /Android System App/.test(l)),
    "e2e: Open With dialog has zero dead ghost apps", JSON.stringify(owInfo));

  // Click Browser (Source View)
  await fcFrame.locator("#dlg-handlers button", { hasText: "Browser (Source View)" }).click();
  await pg.waitForTimeout(400);
  const srcTabMode = await pg.evaluate(() => App.curTab() && App.curTab().docMode);
  ok(srcTabMode === "source", "e2e: Open With -> Browser (Source View) opens same tab in source mode", String(srcTabMode));

  // Back to File Commander
  await pg.evaluate(() => App.openSuiteApp("files"));
  await pg.waitForTimeout(250);

  // 4. Open With -> Android System App… sends empty pkg="" (real Android chooser!)
  await pg.evaluate(() => { window.__calls.length = 0; });
  await selectRow("demo_app.html");
  await openSnap();
  await fcFrame.locator('[data-cmd="OPEN_WITH"]').click();
  await pg.waitForTimeout(120);
  await fcFrame.locator("#dlg-handlers button", { hasText: "Android System App" }).click();
  await pg.waitForTimeout(200);
  const sysCall = await pg.evaluate(() => window.__calls.find((c) => c[0] === "openWith"));
  ok(sysCall && sysCall[1] === "/sdcard/Darkith/demo_app.html" && sysCall[2] === "text/html" && sysCall[3] === "",
    "e2e: Android System App passes empty pkg='' for real OS chooser", JSON.stringify(sysCall));

  // 5. Edit Source on demo_app.html -> modify -> Save -> Open in Sovereign Browser shows NEW content!
  await selectRow("demo_app.html");
  await openSnap();
  await fcFrame.locator('[data-cmd="EDIT_SRC"]').click();
  await pg.waitForTimeout(150);
  const launchLbl = await fcFrame.$eval("#dlg-launch-link", (e) => e.textContent);
  ok(/Sovereign Browser/i.test(launchLbl), "e2e: Edit Source links to Sovereign Browser (not dead Forge Codebase)", launchLbl);
  await fcFrame.fill("#dlg-editor", "<!doctype html><html><body><h1>EDITED_LIVE_OK</h1></body></html>");
  await fcFrame.locator("#btn-save-src").click();
  await pg.waitForTimeout(300);
  await selectRow("demo_app.html");
  await openSnap();
  await fcFrame.locator('[data-cmd="EXEC"]').click();
  await pg.waitForTimeout(450);
  const editedDoc = await pg.evaluate(() => {
    const t = App.curTab();
    return { mode: t && t.docMode, srcdoc: t && t.frame && t.frame.srcdoc };
  });
  ok(editedDoc.srcdoc && editedDoc.srcdoc.includes("EDITED_LIVE_OK"),
    "e2e: Edited HTML re-opens in Sovereign Browser with updated content");

  // Back to File Commander
  await pg.evaluate(() => App.openSuiteApp("files"));
  await pg.waitForTimeout(250);

  // 6. APK opens native installApkNative directly
  await selectRow("test_update.apk");
  await openSnap();
  await fcFrame.locator('[data-cmd="OPEN_WITH"]').click();
  await pg.waitForTimeout(120);
  await fcFrame.locator("#dlg-handlers button", { hasText: "Install APK" }).click();
  await pg.waitForTimeout(200);
  const instList = await pg.evaluate(() => window.__installed.slice());
  ok(instList.includes("/sdcard/Darkith/test_update.apk"),
    "e2e: Install APK invokes installApkNative directly", JSON.stringify(instList));

  // 7. Markdown opens cleanly in Sovereign Browser
  await selectRow("guide.md");
  await openSnap();
  await fcFrame.locator('[data-cmd="EXEC"]').click();
  await pg.waitForTimeout(400);
  const mdCheck = await pg.evaluate(() => ({
    kind: App.curTab() && App.curTab().kind,
    title: App.curTab() && App.curTab().title,
    hasH1: (App.curTab() && App.curTab().frame && App.curTab().frame.srcdoc || "").includes("<h1>Guide Title</h1>")
  }));
  ok(mdCheck.kind === "doc" && mdCheck.title === "guide.md" && mdCheck.hasH1,
    "e2e: .md renders cleanly inside Sovereign Browser", JSON.stringify(mdCheck));

  // Back to File Commander
  await pg.evaluate(() => App.openSuiteApp("files"));
  await pg.waitForTimeout(250);

  // 8. Code file (.kt) opens directly in built-in Edit Source (never 'not installed')
  await selectRow("Main.kt");
  await openSnap();
  await fcFrame.locator('[data-cmd="EXEC"]').click();
  await pg.waitForTimeout(200);
  const ktDlg = await fcFrame.evaluate(() => ({
    open: document.getElementById("dlg-inspect").open,
    val: document.getElementById("dlg-editor").value,
    log: document.getElementById("exec-log").textContent
  }));
  ok(ktDlg.open && ktDlg.val.includes("fun main()") && !/not installed/i.test(ktDlg.log),
    "e2e: .kt opens cleanly in built-in Edit Source", JSON.stringify(ktDlg));
  await fcFrame.locator("#btn-close-dlg").click();
  await pg.waitForTimeout(80);

  // 9. Bottom 'Browser' tab in File Commander opens Homekeeper's main Sovereign Browser (NOT DiamondKeep!)
  await fcFrame.locator('.tc-footer [data-hk-nav="browser"]').click();
  await pg.waitForTimeout(400);
  const navCheck = await pg.evaluate(() => ({
    kind: App.curTab() && App.curTab().kind,
    uri: App.curTab() && App.curTab().uri,
    diamondOpened: App.tabs.some((x) => String(x.uri || "").includes("diamondkeep"))
  }));
  ok(navCheck.kind === "home" && !navCheck.diamondOpened,
    "e2e: File Commander Browser tab opens main Sovereign Browser (never DiamondKeep)", JSON.stringify(navCheck));

  // 10. Direct __hk:'nav' key:'browser' with ?file= ALSO routes to main Sovereign Browser
  await pg.evaluate(() => {
    window.postMessage({ __hk: "nav", key: "browser", query: "?file=%2Fsdcard%2FDarkith%2Fdata.json&mime=application%2Fjson" }, "*");
  });
  await pg.waitForTimeout(450);
  const navFileCheck = await pg.evaluate(() => ({
    kind: App.curTab() && App.curTab().kind,
    title: App.curTab() && App.curTab().title,
    diamondOpened: App.tabs.some((x) => String(x.uri || "").includes("diamondkeep"))
  }));
  ok(navFileCheck.kind === "doc" && navFileCheck.title === "data.json" && !navFileCheck.diamondOpened,
    "e2e: legacy __hk:nav browser?file= also routes to main Sovereign Browser", JSON.stringify(navFileCheck));

  ok(errs.length === 0, "e2e: zero page errors", JSON.stringify(errs));

  console.log(`\nRESULT: ${pass}/${pass + fail}` + (fail ? ` FAIL (${fail})` : " PASS"));
  await br.close();
  srv.close();
  process.exit(fail ? 1 : 0);
})();
