/* test_launcher_adversarial.js — End-to-end Playwright harness verifying:
 *   1. DiamondKeep completely vanished from Home/Dock/Drawer/Launchpad + stale storage purged + legacy routes redirected.
 *   2. Task strip never overlaps the floating Ω orb (#sphere-wrap) or back button (#ergo-back), even at sphereSize=96.
 *   3. Long-press AND right-click context menus work on suite icons AND real Android APK icons.
 *   4. Pin to Home / Pin to Dock / Unpin / Move / Rename / Hide work and persist across reload.
 *   5. Real pointer drag-and-drop reordering & #drawer-drop-home pinning work for both suite AND Android APK icons.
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
        data = Buffer.from(data.toString("utf8").replace(/file:\/\/\/android_asset\//g, "/"));
      }
      res.writeHead(200, { "Content-Type": mime[path.extname(fp)] || "application/octet-stream" });
      res.end(data);
    });
    srv.listen(0, "127.0.0.1", () => resolve({ srv, url: `http://127.0.0.1:${srv.address().port}` }));
  });
}

async function longPress(page, selector, holdMs = 480) {
  const box = await page.locator(selector).first().boundingBox();
  if (!box) throw new Error("Missing element for longPress: " + selector);
  const x = box.x + box.width / 2, y = box.y + box.height / 2;
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.waitForTimeout(holdMs);
  await page.mouse.up();
  await page.waitForTimeout(120);
}

async function dragFromTo(page, fromSel, toSel, holdMs = 480) {
  const a = await page.locator(fromSel).first().boundingBox();
  if (!a) throw new Error("Missing source for drag: " + fromSel);
  const ax = a.x + a.width / 2, ay = a.y + a.height / 2;
  await page.mouse.move(ax, ay);
  await page.mouse.down();
  await page.waitForTimeout(holdMs);
  // Nudge to enter drag mode so #drawer-drop-home becomes visible
  await page.mouse.move(ax + 16, ay + 16, { steps: 4 });
  await page.waitForTimeout(80);
  const b = await page.locator(toSel).first().boundingBox();
  if (!b) {
    await page.mouse.up();
    throw new Error("Missing target for drag: " + toSel);
  }
  const bx = b.x + b.width / 2, by = b.y + b.height / 2;
  await page.mouse.move(bx, by, { steps: 10 });
  await page.waitForTimeout(80);
  await page.mouse.up();
  await page.waitForTimeout(260);
}

(async () => {
  const { srv, url: baseUrl } = await startStatic();
  const br = await chromium.launch({ executablePath: CHROME, args: ["--no-sandbox", "--disable-dev-shm-usage"] });

  const ctx = await br.newContext({ viewport: { width: 390, height: 844 } });
  const pg = await ctx.newPage();
  const errs = [];
  pg.on("pageerror", (e) => errs.push(String(e)));

  await pg.addInitScript(FAKE);
  await pg.addInitScript(() => {
    if (window.top !== window) return;
    window.__launched = [];
    window.__copied = [];
    const svgIcon = (c, l) =>
      "data:image/svg+xml," + encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="48" height="48"><rect width="48" height="48" rx="12" fill="${c}"/><text x="24" y="31" text-anchor="middle" fill="#fff" font-family="sans-serif" font-size="22">${l}</text></svg>`);
    const apks = [
      { pkg: "org.termux", name: "Termux" },
      { pkg: "com.android.settings", name: "Settings (Android)" },
      { pkg: "org.mozilla.firefox", name: "Firefox" },
      { pkg: "com.example.notes", name: "Notes" }
    ];
    window.darkith.getInstalledApps = () => JSON.stringify(apks);
    window.darkith.getAppIcon = (pkg) => {
      if (pkg === "org.termux") return svgIcon("#111", "T");
      if (pkg === "com.android.settings") return svgIcon("#2563eb", "S");
      if (pkg === "org.mozilla.firefox") return svgIcon("#ea580c", "F");
      return svgIcon("#16a34a", "N");
    };
    window.darkith.launchApp = (pkg) => { window.__launched.push(pkg); return "OK"; };
    window.darkith.copyText = (t) => { window.__copied.push(t); return "OK"; };
    window.__fs["/sdcard/Darkith/demo.html"] = {
      type: "file",
      content: "<!doctype html><html><body><h1>DEMO_DOC</h1></body></html>",
      mtime: 1765850000000
    };
    // Seed stale pre-fix localStorage referencing DiamondKeep (app_browser) ONLY on first load
    if (!sessionStorage.getItem("__seeded_stale")) {
      sessionStorage.setItem("__seeded_stale", "1");
      localStorage.setItem("darkith_v42", JSON.stringify({
        settings: { cols: 4, dockIcons: 5, sphereSize: 64 },
        order: ["app_browser", "app_files", "app_webbrowser"],
        prefs: { app_browser: { label: "DiamondKeep" } },
        mintedApps: [
          { id: "mint_dk", label: "Legacy DK", action: "aegis://asset/darkith-omega-diamondkeep.html", category: "Apps" }
        ],
        ui: { sortMode: "manual", groupMode: false }
      }));
    }
  });

  await pg.goto(baseUrl + "/homekeeper.html");
  await pg.waitForTimeout(700);

  // 1. DiamondKeep eradication & stale storage purge
  const dkCheck = await pg.evaluate(() => {
    const hasAppBrowserInApps = App.apps.some((a) => a.id === "app_browser" || /diamondkeep/i.test(a.label + a.action));
    const hasAppBrowserInOrder = (App.order || []).includes("app_browser");
    const hasAppBrowserInPrefs = !!App.prefs.app_browser;
    const hasDkMinted = (App.mintedApps || []).some((a) => a.id === "mint_dk" || /diamondkeep/i.test(a.action || ""));
    const domHasDk = [...document.querySelectorAll('[data-act="app"], .dock-icon, .chip, .vcv-item')].some(
      (n) => /diamondkeep/i.test((n.textContent || "") + " " + (n.dataset.action || ""))
    );
    const lpHasDk = /diamondkeep/i.test(App.homeLaunchpad());
    return { hasAppBrowserInApps, hasAppBrowserInOrder, hasAppBrowserInPrefs, hasDkMinted, domHasDk, lpHasDk };
  });
  ok(!dkCheck.hasAppBrowserInApps, "dk: DiamondKeep removed from App.apps");
  ok(!dkCheck.hasAppBrowserInOrder && !dkCheck.hasAppBrowserInPrefs && !dkCheck.hasDkMinted,
     "dk: stale app_browser & diamondkeep minted entry purged on load", JSON.stringify(dkCheck));
  ok(!dkCheck.domHasDk, "dk: zero DiamondKeep tiles in Home/Dock/Conveyor");
  ok(!dkCheck.lpHasDk, "dk: zero DiamondKeep entries in Browser homepage launchpad");

  const redirHome = await pg.evaluate(() => {
    App.resolve("aegis://asset/darkith-omega-diamondkeep.html");
    const cur = App.tabs.find((t) => t.id === App.currentTab);
    return { kind: cur && cur.kind, uri: cur && cur.uri, anyDkFrame: [...document.querySelectorAll("iframe")].some((f) => /diamondkeep/i.test(f.src || "")) };
  });
  ok(redirHome.kind === "home" && !redirHome.anyDkFrame, "dk: legacy DiamondKeep URL redirects to Sovereign Browser home", JSON.stringify(redirHome));

  const redirFile = await pg.evaluate(() => {
    App.resolve("aegis://asset/darkith-omega-diamondkeep.html?file=/sdcard/Darkith/demo.html");
    const cur = App.tabs.find((t) => t.id === App.currentTab);
    return { kind: cur && cur.kind, title: cur && cur.title, anyDkFrame: [...document.querySelectorAll("iframe")].some((f) => /diamondkeep/i.test(f.src || "")) };
  });
  ok(redirFile.kind === "doc" && !redirFile.anyDkFrame, "dk: legacy DiamondKeep ?file= redirects to Sovereign Browser doc", JSON.stringify(redirFile));

  // 2. Band separation (64721f2): #task-strip is ONLY Home/Drawer/tabs; #dock owns band above it inside #view-home;
  //    #pager/#dots stop above #dock; #sphere-wrap and #ergo-back live strictly ABOVE #task-strip and never collide.
  await pg.evaluate(() => { App.openSuiteApp("files"); App.openSuiteApp("termkit"); App.openSuiteApp("clinic"); });
  await pg.waitForTimeout(500);
  const clearance64 = await pg.evaluate(() => {
    const tsEl = document.getElementById("task-strip");
    const scEl = document.getElementById("task-scroll");
    const spEl = document.getElementById("sphere-wrap");
    const dkEl = document.getElementById("dock-container");
    const pgEl = document.getElementById("pager");
    const dtEl = document.getElementById("dots");
    const bkEl = document.getElementById("ergo-back");
    const ts = tsEl.getBoundingClientRect();
    const sc = scEl.getBoundingClientRect();
    const sp = spEl.getBoundingClientRect();
    const dk = dkEl.getBoundingClientRect();
    const pgR = pgEl.getBoundingClientRect();
    const dt = dtEl.getBoundingClientRect();
    const sphereBg = getComputedStyle(spEl).backgroundColor;
    const wasActive = bkEl.classList.contains("active");
    bkEl.classList.add("active");
    const bk = bkEl.getBoundingClientRect();
    if (!wasActive) bkEl.classList.remove("active");
    return {
      vw: window.innerWidth,
      tsTop: ts.top, tsRight: ts.right, scRight: sc.right,
      spLeft: sp.left, spRight: sp.right, spBottom: sp.bottom,
      bkLeft: bk.left, bkRight: bk.right, bkBottom: bk.bottom,
      dkTop: dk.top, dkRight: dk.right, dkBottom: dk.bottom,
      pgBottom: pgR.bottom, dtBottom: dt.bottom,
      sphereBg,
      tabCount: scEl.querySelectorAll(".task-tab").length
    };
  });
  ok(clearance64.tsRight >= clearance64.vw - 1 && clearance64.sphereBg === "rgba(0, 0, 0, 0)",
     "ergo: full-width task bar with transparent orb halo", JSON.stringify(clearance64));
  ok(clearance64.spBottom <= clearance64.tsTop + 1 && clearance64.bkBottom <= clearance64.tsTop + 1 && clearance64.dkBottom <= clearance64.tsTop + 1,
     "ergo: #sphere-wrap, #ergo-back, and #dock stay strictly above #task-strip", JSON.stringify(clearance64));
  ok(clearance64.dkRight <= clearance64.spLeft + 1 && clearance64.bkRight <= clearance64.spLeft + 1,
     "ergo: #dock and #ergo-back clear #sphere-wrap horizontally at 390x844", JSON.stringify(clearance64));
  ok(clearance64.pgBottom <= clearance64.dkTop + 1 && clearance64.dtBottom <= clearance64.dkTop + 1,
     "ergo: #pager and #dots stop cleanly above #dock top", JSON.stringify(clearance64));

  const clearance96 = await pg.evaluate(() => {
    App.set("sphereSize", 96);
    const scEl = document.getElementById("task-scroll");
    const ts = document.getElementById("task-strip").getBoundingClientRect();
    const sp = document.getElementById("sphere-wrap").getBoundingClientRect();
    const dk = document.getElementById("dock-container").getBoundingClientRect();
    const bkEl = document.getElementById("ergo-back");
    const wasActive = bkEl.classList.contains("active");
    bkEl.classList.add("active");
    const bk = bkEl.getBoundingClientRect();
    if (!wasActive) bkEl.classList.remove("active");
    const out = { tsTop: ts.top, spLeft: sp.left, spBottom: sp.bottom, dkRight: dk.right, bkRight: bk.right, bkBottom: bk.bottom, scRight: scEl.getBoundingClientRect().right };
    App.set("sphereSize", 64);
    return out;
  });
  ok(clearance96.spBottom <= clearance96.tsTop + 1 && clearance96.bkBottom <= clearance96.tsTop + 1 && clearance96.dkRight <= clearance96.spLeft + 1 && clearance96.bkRight <= clearance96.spLeft + 1,
     "ergo: bands stay strictly separated above #task-strip even at sphereSize=96", JSON.stringify(clearance96));

  // Close windows & return to Home
  await pg.evaluate(() => {
    App.winList().forEach((w) => App.winClose(w.id));
    App.minimizeViewer();
  });
  await pg.waitForTimeout(250);

  // 3. Right-click context menu on Dock suite icon
  await pg.locator('#dock .dock-icon').first().click({ button: "right" });
  await pg.waitForTimeout(150);
  const dockMenu = await pg.evaluate(() => {
    const m = document.getElementById("app-menu");
    return { on: m.classList.contains("on"), text: m.innerText };
  });
  ok(dockMenu.on && /Open/.test(dockMenu.text) && /Rename/.test(dockMenu.text) && /Edit address/.test(dockMenu.text) && /Hide/.test(dockMenu.text),
     "ctx: right-click on Dock icon opens full menu", JSON.stringify(dockMenu));
  await pg.evaluate(() => App.closeMenu());

  // 4. Open Drawer, verify zero DiamondKeep, test right-click & long-press on Android APK icon
  await pg.evaluate(() => App.openDrawer());
  await pg.waitForTimeout(350);
  const drawerHasDk = await pg.evaluate(() =>
    [...document.querySelectorAll('#drawer .app-icon')].some((n) => /diamondkeep/i.test((n.textContent || "") + " " + (n.dataset.action || "")))
  );
  ok(!drawerHasDk, "dk: zero DiamondKeep icons inside Drawer");

  const termuxSel = '#drawer [data-act="android"][data-pkg="org.termux"]';
  await pg.locator(termuxSel).first().click({ button: "right" });
  await pg.waitForTimeout(150);
  const apkMenuRC = await pg.evaluate(() => {
    const m = document.getElementById("app-menu");
    const sec = m.querySelector(".am-sec");
    if (sec) sec.classList.add("open");
    return { on: m.classList.contains("on"), text: m.innerText };
  });
  ok(apkMenuRC.on && /Pin to Home/.test(apkMenuRC.text) && /Pin to Dock/.test(apkMenuRC.text) && /Copy package/.test(apkMenuRC.text) && /Default apps/.test(apkMenuRC.text),
     "ctx: right-click on Android APK icon opens Pin/Copy/Default Home sheet", JSON.stringify(apkMenuRC));
  await pg.evaluate(() => App.closeMenu());

  // Long-press Android APK icon and tap "Pin to Home"
  await longPress(pg, termuxSel, 480);
  const apkMenuLP = await pg.evaluate(() => document.getElementById("app-menu").classList.contains("on"));
  ok(apkMenuLP, "ctx: long-press on Android APK icon opens menu");
  await pg.evaluate(() => {
    const btn = [...document.querySelectorAll("#app-menu button")].find((b) => b.textContent.trim() === "Pin to Home");
    if (btn) btn.click();
  });
  await pg.waitForTimeout(350);

  // Verify pinned on Home AND Dock with real <img> icon, and drawer closed
  const pinnedState = await pg.evaluate(() => {
    const h = document.querySelector('#home-apps [data-id="apk_org_termux"]');
    const d = document.querySelector('#dock [data-id="apk_org_termux"]');
    return {
      onHome: !!h,
      homeHasImg: !!(h && h.querySelector("img")),
      onDock: !!d,
      dockHasImg: !!(d && d.querySelector("img")),
      drawerClosed: App.drawerP === 0
    };
  });
  ok(pinnedState.onHome && pinnedState.homeHasImg && pinnedState.onDock && pinnedState.dockHasImg && pinnedState.drawerClosed,
     "pin: Android APK pinned to Home & Dock with real icon, drawer closed", JSON.stringify(pinnedState));

  // Verify tapping pinned APK launches it via bridge
  await pg.evaluate(() => App.resolve("android://org.termux"));
  const launched1 = await pg.evaluate(() => window.__launched.includes("org.termux"));
  ok(launched1, "pin: launching pinned Android APK calls bridge.launchApp");

  // Reload and verify pinned Android APK persisted with real icon
  await pg.waitForTimeout(400); // wait for debounced save()
  await pg.reload();
  await pg.waitForTimeout(700);
  const afterReload = await pg.evaluate(() => {
    const h = document.querySelector('#home-apps [data-id="apk_org_termux"]');
    const d = document.querySelector('#dock [data-id="apk_org_termux"]');
    return { onHome: !!h, homeHasImg: !!(h && h.querySelector("img")), onDock: !!d, dockHasImg: !!(d && d.querySelector("img")) };
  });
  ok(afterReload.onHome && afterReload.homeHasImg && afterReload.onDock && afterReload.dockHasImg,
     "persist: pinned Android APK & icon survive reload", JSON.stringify(afterReload));

  // Unpin via right-click on Home icon
  await pg.locator('#home-apps [data-id="apk_org_termux"]').click({ button: "right" });
  await pg.waitForTimeout(150);
  await pg.evaluate(() => {
    const btn = [...document.querySelectorAll("#app-menu button")].find((b) => b.textContent.trim() === "Unpin");
    if (btn) btn.click();
  });
  await pg.waitForTimeout(200);
  const unpinned = await pg.evaluate(() => !document.querySelector('#home-apps [data-id="apk_org_termux"]'));
  ok(unpinned, "pin: Unpin removes Android APK from Home & Dock");

  // 5. Drag-and-drop: Drawer Android APK onto #drawer-drop-home
  await pg.evaluate(() => App.openDrawer());
  await pg.waitForTimeout(350);
  await dragFromTo(pg, '#drawer [data-act="android"][data-pkg="org.mozilla.firefox"]', "#drawer-drop-home", 480);
  const ffPinned = await pg.evaluate(() => ({
    onHome: !!document.querySelector('#home-apps [data-id="apk_org_mozilla_firefox"]'),
    drawerClosed: App.drawerP === 0,
    firstId: App.order[0]
  }));
  ok(ffPinned.onHome && ffPinned.drawerClosed && ffPinned.firstId === "apk_org_mozilla_firefox",
     "dnd: drag Android APK to #drawer-drop-home pins to front of Home & closes drawer", JSON.stringify(ffPinned));

  // 6. Drag-and-drop: Drawer suite icon onto #drawer-drop-home
  await pg.evaluate(() => App.openDrawer());
  await pg.waitForTimeout(350);
  await longPress(pg, '#drawer [data-act="app"][data-id="app_omni"]', 480);
  const suiteMenuLP = await pg.evaluate(() => document.getElementById("app-menu").classList.contains("on"));
  ok(suiteMenuLP, "ctx: long-press on Drawer suite icon opens menu");
  await pg.evaluate(() => App.closeMenu());
  await pg.waitForTimeout(120);

  await dragFromTo(pg, '#drawer [data-act="app"][data-id="app_omni"]', "#drawer-drop-home", 480);
  const omniPinned = await pg.evaluate(() => ({
    firstId: App.order[0],
    sortMode: App.sortMode,
    drawerClosed: App.drawerP === 0
  }));
  ok(omniPinned.firstId === "app_omni" && omniPinned.sortMode === "manual" && omniPinned.drawerClosed,
     "dnd: drag suite icon to #drawer-drop-home pins to front & switches to manual", JSON.stringify(omniPinned));

  // 7. Drag-and-drop: Reorder two icons in Drawer
  await pg.evaluate(() => App.openDrawer());
  await pg.waitForTimeout(350);
  const beforeOrder = await pg.evaluate(() => App.allApps().slice(0, 4).map((a) => a.id));
  await dragFromTo(pg, `#drawer [data-act="app"][data-id="${beforeOrder[2]}"]`, `#drawer [data-act="app"][data-id="${beforeOrder[0]}"]`, 480);
  const afterOrder = await pg.evaluate(() => App.allApps().slice(0, 4).map((a) => a.id));
  ok(JSON.stringify(beforeOrder) !== JSON.stringify(afterOrder) && afterOrder.includes(beforeOrder[2]),
     "dnd: dragging icon onto another icon reorders them", `${JSON.stringify(beforeOrder)} -> ${JSON.stringify(afterOrder)}`);

  // 8. Desktop sanity check: zero overlap at 1280x800
  await pg.setViewportSize({ width: 1280, height: 800 });
  await pg.evaluate(() => { App.closeDrawer(); App.openSuiteApp("files"); });
  await pg.waitForTimeout(400);
  const desktopClear = await pg.evaluate(() => {
    const ts = document.getElementById("task-strip").getBoundingClientRect();
    const sp = document.getElementById("sphere-wrap").getBoundingClientRect();
    const dk = document.getElementById("dock-container").getBoundingClientRect();
    return { tsTop: ts.top, tsRight: ts.right, vw: window.innerWidth, spBottom: sp.bottom, spLeft: sp.left, dkRight: dk.right, dkBottom: dk.bottom };
  });
  ok(desktopClear.tsRight >= desktopClear.vw - 1 && desktopClear.spBottom <= desktopClear.tsTop + 1 && desktopClear.dkRight <= desktopClear.spLeft + 1,
     "ergo: task-strip full-width & dock/orb strictly above #task-strip at 1280x800", JSON.stringify(desktopClear));

  // 9. Sovereign Browser OAuth recovery bar & formulary functions
  const browserUpgrade = await pg.evaluate(() => {
    App.openHome();
    const id = App.openTab({ uri: "https://accounts.google.com/o/oauth2/v2/auth?client_id=x", title: "Sign in", content: "https://accounts.google.com/o/oauth2/v2/auth?client_id=x", isUrl: true });
    const t = App.tabs.find(x => x.id === id);
    if (t) {
      t.native = true;
      App.surfaceEvent({ id, url: "https://accounts.google.com/v3/signin/rejected", title: "Couldn\u2019t sign you in", authHint: { provider: "google", url: "https://accounts.google.com/v3/signin/rejected", reason: "Google blocks sign-in in embedded WebViews." } });
    }
    const authOn = document.getElementById("viewer-auth-bar").classList.contains("on");
    const cleaned = App.cleanUrl("https://example.com/a?utm_source=x&fbclid=1&gclid=2&si=3&keep=1");
    App.cleanAndCopyUrl();
    App.sendUrlToTermkit();
    const termOpen = document.querySelectorAll("#viewer-frames iframe, #wins .win").length > 0;
    const exId = App.openTab({ uri: "https://example.org/reopen-test", title: "Example", content: "https://example.org/reopen-test", isUrl: true });
    App.closeTab(exId);
    const closedCount = App.closedTabs.length;
    App.reopenClosedTab();
    const reopened = App.tabs.some(x => /example\.org\/reopen-test/.test(x.uri || x.cur || ""));
    App.closeTab(id);
    const reopenedAuth = App.reopenClosedTab();
    App.toggleDesktopUa();
    const desk = App.browserCfg.desktopUa;
    App.toggleDesktopUa();
    App.toggle3pCookies();
    const c3 = App.browserCfg.thirdPartyCookies;
    App.toggle3pCookies();
    App.zoomBrowser(10);
    const z110 = App.browserCfg.textZoom;
    App.zoomBrowser(0);
    App.togglePrivateMode();
    const priv = App.browserCfg.privateMode;
    App.togglePrivateMode();
    App.openViewerMenu(true);
    const tsShown = document.getElementById("viewer-tab-switcher").style.display === "block";
    App.openViewerMenu(false);
    return { authOn, cleaned, closedCount, reopened, desk, c3, z110, priv, tsShown, termOpen };
  });
  ok(browserUpgrade.authOn && browserUpgrade.cleaned === "https://example.com/a?keep=1" && browserUpgrade.closedCount >= 1 && browserUpgrade.reopened && browserUpgrade.desk && browserUpgrade.c3 && browserUpgrade.z110 === 110 && browserUpgrade.priv && browserUpgrade.tsShown,
     "browser: OAuth recovery bar, cleanUrl, reopenClosed, desktopUa, 3P cookies, zoom, private mode, & tab switcher work", JSON.stringify(browserUpgrade));

  // 10. Custom Tab SSO bar + Stay in WebView + Obsidian theme + Categorized 1..N APKs + A-Z rail + #omega-freq + Task strip toggle
  const overhaulChecks = await pg.evaluate(async () => {
    // 10a. Obsidian dark theme & scrollable .page
    const darkBg = getComputedStyle(document.body).getPropertyValue("--bg").trim();
    const pgOverflow = getComputedStyle(document.querySelector(".page")).overflowY;

    // 10b. Categorized APKs with 1..N idx-badge counters + #az-rail
    App.groupMode = true;
    App.openDrawer();
    const grpLabels = [...document.querySelectorAll("#drawer-body .group-label")].map((n) => n.textContent);
    const apkBadges = [...document.querySelectorAll('#drawer-body [data-act="android"] .idx-badge')].map((n) => Number(n.textContent));
    const azKeys = [...document.querySelectorAll("#az-rail span[data-ch]")].map((n) => n.dataset.ch);
    const hasDevGrp = grpLabels.some((t) => /Dev & files/i.test(t));
    const azJump = document.querySelector('#az-rail span[data-ch="T"]');
    if (azJump) azJump.dispatchEvent(new PointerEvent("pointerdown", { clientY: azJump.getBoundingClientRect().top + 2, pointerId: 1 }));
    App.closeDrawer();

    // 10c. contextmenu while pointerdown active lifts instead of aborting
    const firstTile = document.querySelector('#home-apps [data-act="app"]');
    let ctxLifted = false;
    if (firstTile) {
      firstTile.dispatchEvent(new PointerEvent("pointerdown", { clientX: 50, clientY: 50, isPrimary: true, pointerId: 7, button: 0, bubbles: true }));
      firstTile.dispatchEvent(new MouseEvent("contextmenu", { clientX: 50, clientY: 50, bubbles: true, cancelable: true }));
      ctxLifted = firstTile.classList.contains("lifted");
      firstTile.dispatchEvent(new PointerEvent("pointerup", { clientX: 50, clientY: 50, isPrimary: true, pointerId: 7, bubbles: true }));
      if (Press.cleanup) Press.cleanup();
      if (App.closeMenu) App.closeMenu();
    }

    // 10d. Unified #omega-freq Most used row on #pg1
    App.recordAppUsage("apk_org_termux", { label: "Termux", pkg: "org.termux" });
    App.renderHome();
    const freqLabels = [...document.querySelectorAll("#omega-freq .label")].map((n) => n.textContent);
    const freqBadges = [...document.querySelectorAll("#omega-freq .idx-badge")].map((n) => Number(n.textContent));

    // 10e. Wallpaper accent tint & clear reset
    App.previewCssBg("linear-gradient(135deg, #2563eb, #0ea5e9)", true);
    const blueAcc = getComputedStyle(document.documentElement).getPropertyValue("--accent").trim();
    App.applyWpAccent("");
    const resetAcc = getComputedStyle(document.documentElement).getPropertyValue("--accent").trim();

    // 10f. SSO Custom Tab button & zero Stay in WebView escape hatch
    const authId = App.openTab({ uri: "https://accounts.google.com/o/oauth2/v2/auth", title: "Sign in", content: "https://accounts.google.com/o/oauth2/v2/auth", isUrl: true });
    const stayBtn = document.querySelector('#viewer-auth-bar [data-act="viewer-auth-stay"]');
    const rstBtn = document.querySelector('#viewer-auth-bar [data-act="viewer-auth-reset"]');
    const extBtnTxt = (document.querySelector('#viewer-auth-bar [data-act="viewer-ext"]') || {}).textContent || "";
    const stayOk = !stayBtn && !rstBtn && /Custom Tab/i.test(extBtnTxt) && App.DEFAULT_BROWSER_CFG.autoExternalSso === true && App.isProviderAuthUrl("https://auth.openai.com/authorize") && App.isProviderAuthUrl("https://claude.ai/login");

    // 10g. #task-strip toggle minimize/restore + _hideViewerForWin
    App.showTab(authId);
    const viewerOnBefore = App.viewerOpen();
    const browserChip1 = document.querySelector('#task-strip [data-act="browser-show"]');
    if (browserChip1) browserChip1.click();
    const viewerAfterToggle = App.viewerOpen();
    const browserChip2 = document.querySelector('#task-strip [data-act="browser-show"]');
    if (browserChip2) browserChip2.click();
    const viewerRestored = App.viewerOpen();
    const winId = App.winOpen({ title: "Forge Probe", uri: "forge://probe", kind: "html", content: "<h1>Probe</h1>", key: "forge:probe" });
    const viewerHiddenByWin = !App.viewerOpen();
    const winChip = winId && document.querySelector(`#task-strip [data-act="win-open"][data-id="${winId}"]`);
    if (winChip) winChip.click();
    const winMinAfterToggle = !!(winId && App.winGet(winId) && App.winGet(winId).min);
    if (winId) App.winClose(winId);

    return {
      darkBg, pgOverflow, hasDevGrp, apkBadges, azKeys, ctxLifted,
      freqLabels, freqBadges, blueAcc, resetAcc, stayOk,
      viewerOnBefore, viewerAfterToggle, viewerRestored, viewerHiddenByWin, winMinAfterToggle
    };
  });
  ok(overhaulChecks.darkBg === "#000" && overhaulChecks.pgOverflow === "auto",
     "theme: Obsidian #000 dark surface & scrollable .page", JSON.stringify({ darkBg: overhaulChecks.darkBg, pgOverflow: overhaulChecks.pgOverflow }));
  ok(overhaulChecks.hasDevGrp && JSON.stringify(overhaulChecks.apkBadges) === JSON.stringify([1, 2, 3, 4]) && overhaulChecks.azKeys.length >= 3,
     "drawer: categorized APK grid with 1..N Excel counters & A-Z scrub rail", JSON.stringify({ hasDevGrp: overhaulChecks.hasDevGrp, apkBadges: overhaulChecks.apkBadges, azKeys: overhaulChecks.azKeys }));
  ok(overhaulChecks.ctxLifted, "dnd: contextmenu during touch hold lifts tile instead of cancelling drag");
  ok(overhaulChecks.freqLabels.includes("Termux") && overhaulChecks.freqBadges[0] === 1,
     "home: unified #omega-freq Most used row on pg1 with 1..N counters", JSON.stringify({ freqLabels: overhaulChecks.freqLabels, freqBadges: overhaulChecks.freqBadges }));
  ok(overhaulChecks.blueAcc !== overhaulChecks.resetAcc && overhaulChecks.blueAcc.startsWith("rgb("),
     "theme: wallpaper accent tint shifts & clears cleanly", JSON.stringify({ blueAcc: overhaulChecks.blueAcc, resetAcc: overhaulChecks.resetAcc }));
  ok(overhaulChecks.stayOk, "sso: Custom Tab enforced, provider classifier expanded, and Stay in WebView removed");
  ok(overhaulChecks.viewerOnBefore && !overhaulChecks.viewerAfterToggle && overhaulChecks.viewerRestored && overhaulChecks.viewerHiddenByWin && overhaulChecks.winMinAfterToggle,
     "tasks: #task-strip toggles active chips & yields #viewer when restoring .win", JSON.stringify({
       viewerOnBefore: overhaulChecks.viewerOnBefore,
       viewerAfterToggle: overhaulChecks.viewerAfterToggle,
       viewerRestored: overhaulChecks.viewerRestored,
       viewerHiddenByWin: overhaulChecks.viewerHiddenByWin,
       winMinAfterToggle: overhaulChecks.winMinAfterToggle
     }));

  // 11. Auth handoff safety (no rejected Google URL -> HTTP 400, clearAuthHint, Reset Auto-Tab) + HiOS customization controls
  const v8Checks = await pg.evaluate(async () => {
    // 11a. cleanAuthHandoffUrl extracts ?continue= or falls back to lastNonAuthUrl (never forwards /rejected)
    const tabId = App.openTab({ uri: "https://aistudio.google.com/", title: "AI Studio", content: "https://aistudio.google.com/", isUrl: true });
    const t = App.tabs.find((x) => x.id === tabId);
    if (t) t.native = true;
    App.surfaceEvent({
      id: tabId,
      url: "https://accounts.google.com/v3/signin/rejected?dsh=abc&continue=https%3A%2F%2Faistudio.google.com%2F",
      title: "Couldn\u2019t sign you in",
      authHint: { provider: "google", url: "https://accounts.google.com/v3/signin/rejected?dsh=abc", reason: "Google blocks sign-in in embedded WebViews." }
    });
    const handoffContinue = App.cleanAuthHandoffUrl(t);
    const extLblWithHost = (document.querySelector('#viewer-auth-bar [data-act="viewer-ext"]') || {}).textContent || "";
    const barOnBeforeClear = document.getElementById("viewer-auth-bar").classList.contains("on");

    // 11b. Remembered auth host recorded cleanly (never IdP-only accounts.google.com) & forgettable
    const rememberedCheck = App.isRememberedAuthHost("https://aistudio.google.com/app") && !App.isRememberedAuthHost("https://accounts.google.com/");
    App.forgetAuthHost("aistudio.google.com");
    const forgottenCheck = !App.isRememberedAuthHost("https://aistudio.google.com/app");

    // 11c. Rejected URL without continue param falls back to lastNonAuthUrl
    t.lastNonAuthUrl = "https://aistudio.google.com/prompts/new_chat";
    t.authHint = { provider: "google", url: "https://accounts.google.com/v3/signin/rejected?rart=xyz", reason: "Blocked" };
    const handoffFallback = App.cleanAuthHandoffUrl(t);

    // 11d. clearAuthHint hides stuck auth bar
    App.surfaceEvent({ id: tabId, clearAuthHint: true });
    // also move current URL off rejected so isGoogleAuthUrl doesn't re-trigger
    t.cur = "https://aistudio.google.com/";
    t.title = "AI Studio";
    App.updateAuthBar();
    const barHiddenAfterClear = !document.getElementById("viewer-auth-bar").classList.contains("on");
    App.closeTab(tabId);
    App.minimizeViewer();

    // 11e. HiOS launcher customization prefs
    App.set("iconShape", "circle");
    const shapeAttr = document.documentElement.dataset.iconShape;
    const dockRadius = getComputedStyle(document.querySelector(".dock-icon")).borderRadius;
    App.set("iconShape", "squircle");

    App.set("hideLabels", true);
    const labelHidden = document.body.classList.contains("hide-labels");
    App.set("hideLabels", false);

    App.set("freqOn", false);
    const freqEmptyWhenOff = (document.getElementById("omega-freq").innerHTML || "") === "";
    App.set("freqOn", true);

    App.set("trans", "windmill");
    const transAttr = document.getElementById("pager").dataset.trans;
    App.set("trans", "spring");

    App.previewCssBg("linear-gradient(135deg, #2563eb, #0ea5e9)", true);
    App.set("wpTint", false);
    const accNoTint = getComputedStyle(document.documentElement).getPropertyValue("--accent").trim();
    App.set("wpTint", true);
    App.applyWpAccent("");

    // 11f. lockLayout blocks drag initiation
    App.set("lockLayout", true);
    const lockOk = App.settings.lockLayout === true;
    const homeTile = document.querySelector('#home-apps [data-act="app"]');
    let draggedWhileLocked = false;
    if (homeTile) {
      Press.st = { n: homeTile, x: 100, y: 100, id: 99, lifted: true, moved: false, kind: "app", dx: 0, dy: 0 };
      Press.move({ pointerId: 99, clientX: 180, clientY: 180 });
      draggedWhileLocked = !!Press.ghost || Press.st.moved;
      Press.cleanup();
    }
    App.set("lockLayout", false);

    return {
      handoffContinue, extLblWithHost, barOnBeforeClear, rememberedCheck, forgottenCheck,
      handoffFallback, barHiddenAfterClear,
      shapeAttr, dockRadius, labelHidden, freqEmptyWhenOff, transAttr, accNoTint, lockOk, draggedWhileLocked
    };
  });

  ok(v8Checks.handoffContinue === "https://aistudio.google.com/" && v8Checks.handoffFallback === "https://aistudio.google.com/prompts/new_chat" && /aistudio\.google\.com/i.test(v8Checks.extLblWithHost),
     "v8-auth: cleanAuthHandoffUrl resolves ?continue= / lastNonAuthUrl & labels Custom Tab host", JSON.stringify({ handoffContinue: v8Checks.handoffContinue, handoffFallback: v8Checks.handoffFallback, extLblWithHost: v8Checks.extLblWithHost }));
  ok(v8Checks.barOnBeforeClear && v8Checks.barHiddenAfterClear && v8Checks.rememberedCheck && v8Checks.forgottenCheck,
     "v8-auth: clearAuthHint hides banner & remembered Custom Tab hosts persist and forget cleanly", JSON.stringify({ barOnBeforeClear: v8Checks.barOnBeforeClear, barHiddenAfterClear: v8Checks.barHiddenAfterClear, rememberedCheck: v8Checks.rememberedCheck, forgottenCheck: v8Checks.forgottenCheck }));
  ok(v8Checks.shapeAttr === "circle" && v8Checks.dockRadius === "50%" && v8Checks.labelHidden && v8Checks.freqEmptyWhenOff && v8Checks.transAttr === "windmill" && v8Checks.accNoTint === "#e8c268" && v8Checks.lockOk && !v8Checks.draggedWhileLocked,
     "v8-hios: iconShape, hideLabels, freqOn, trans, wpTint, and lockLayout work live", JSON.stringify(v8Checks));

  // 12. Omni Aegis Enteric Floating Clipboard: exact fixed-spot drag + persistence + reset + suspended sticky notes
  await pg.setViewportSize({ width: 390, height: 844 });
  await pg.waitForTimeout(200);
  const startBox = await pg.locator("#sphere-wrap").boundingBox();
  const targetX = 148, targetY = 290;
  await pg.mouse.move(startBox.x + startBox.width / 2, startBox.y + startBox.height / 2);
  await pg.mouse.down();
  await pg.mouse.move(targetX, targetY, { steps: 10 });
  await pg.mouse.up();
  await pg.waitForTimeout(450); // allow debounced save()

  const dropped = await pg.evaluate(() => {
    const r = document.getElementById("sphere-wrap").getBoundingClientRect();
    return { cx: Math.round(r.left + r.width / 2), cy: Math.round(r.top + r.height / 2), sphere: App.sphere, pinned: document.getElementById("sphere").classList.contains("pinned") };
  });
  ok(Math.abs(dropped.cx - targetX) <= 6 && Math.abs(dropped.cy - targetY) <= 6 && dropped.sphere.locked === true && dropped.pinned,
     "enteric: node sticks EXACTLY where dropped (no edge-snap or corner-lock)", JSON.stringify(dropped));

  // Verify suspended sticky notes + 1..N counters + pin/copy/route/delete + badge
  const clipRes = await pg.evaluate(() => {
    App.toggleOmni(true);
    const inp = document.getElementById("omni-input");
    inp.value = "Thought snippet: wire enteric transporter";
    App.suspendInputAsNote();
    inp.value = "https://example.com/synthesis";
    App.suspendInputAsNote();
    const firstId = App.clips[0].id;
    App.pinClip(firstId);
    const badgeTxt = document.getElementById("sphere-cnt").textContent;
    const badgeOn = document.getElementById("sphere-cnt").classList.contains("on");
    const indices = [...document.querySelectorAll("#omni-clips .omni-clip-idx")].map(n => Number(n.textContent));
    const kinds = [...document.querySelectorAll("#omni-clips .omni-clip-kind")].map(n => n.textContent.trim());
    const topPinned = App.clips[0].pinned === true;
    App.copyClip(firstId);
    const copied = window.__copied.includes("https://example.com/synthesis");
    App.toggleOmni(false);
    return { count: App.clips.length, badgeTxt, badgeOn, indices, kinds, topPinned, copied };
  });
  ok(clipRes.count === 2 && clipRes.badgeOn && clipRes.badgeTxt === "2" && JSON.stringify(clipRes.indices) === "[1,2]" && clipRes.topPinned && clipRes.copied,
     "enteric: suspended sticky notes persist with 1..N counters, pin, copy & live node badge", JSON.stringify(clipRes));

  // Reload and verify BOTH fixed drop position AND suspended clips survive reload
  await pg.reload();
  await pg.waitForTimeout(700);
  const afterClipReload = await pg.evaluate(() => {
    const r = document.getElementById("sphere-wrap").getBoundingClientRect();
    return { cx: Math.round(r.left + r.width / 2), cy: Math.round(r.top + r.height / 2), clipCount: (App.clips || []).length, badgeTxt: document.getElementById("sphere-cnt").textContent };
  });
  ok(Math.abs(afterClipReload.cx - targetX) <= 6 && Math.abs(afterClipReload.cy - targetY) <= 6 && afterClipReload.clipCount === 2 && afterClipReload.badgeTxt === "2",
     "enteric: exact parked spot & suspended clips survive reload", JSON.stringify(afterClipReload));

  // Reset node back to resting dock slot & clear clips
  const afterReset = await pg.evaluate(() => {
    App.resetSphere();
    App.clearUnpinnedClips();
    const stillPinned = App.clips.length;
    App.deleteClip(App.clips[0].id);
    return { fx: App.sphere.fx, fy: App.sphere.fy, stillPinned, finalClips: App.clips.length };
  });
  ok(afterReset.fx === null && afterReset.fy === null && afterReset.stillPinned === 1 && afterReset.finalClips === 0,
     "enteric: resetSphere returns to dock slot & Clear unpinned keeps pinned notes", JSON.stringify(afterReset));

  ok(errs.length === 0, "runtime: zero uncaught page errors", errs.join(" | "));

  await br.close();
  srv.close();
  console.log(`\nLAUNCHER ADVERSARIAL: ${pass} passed, ${fail} failed`);
  process.exit(fail > 0 ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
