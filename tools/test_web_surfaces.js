// Native web surfaces, page half: a web tab is an empty rectangle the app paints a WebView over.
// Real Chromium + fake bridge (tools/lib/fakesurface.js). Run: node tools/test_web_surfaces.js [homekeeper.html]
// Evidence word on pass: SANDBOX_RAN. The Kotlin half (WebSurfaces.kt) is SOURCE only; nothing here is DEVICE_RAN.
"use strict";
const { chromium } = require("playwright"); const fs = require("fs"), path = require("path");
const EXEC = [
  process.env.PLAYWRIGHT_CHROME,
  process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH,
  process.env.CHROME,
  "/ms-playwright/chromium_headless_shell-1247/chrome-headless-shell-linux64/chrome-headless-shell",
  "/ms-playwright/chrome-headless-shell-linux64/chrome-headless-shell"
].find(p => p && fs.existsSync(p));
const FAKE = fs.readFileSync(path.join(__dirname, "lib", "fakebridge.js"), "utf8");
const SURF = fs.readFileSync(path.join(__dirname, "lib", "fakesurface.js"), "utf8");
const PAGE = process.argv[2] || path.join(__dirname, "..", "app", "src", "main", "assets", "homekeeper.html");
let pass = 0, fail = 0;
const ck = (n, o, d) => { o ? pass++ : fail++; console.log((o ? "PASS " : "FAIL ") + n + (o ? "" : " :: " + d)); };
async function boot(b, withSurface) {
  const pg = await b.newPage({ viewport: { width: 390, height: 800 } }); pg.errs = [];
  pg.on("pageerror", e => pg.errs.push(String(e)));
  await pg.addInitScript(FAKE); if (withSurface) await pg.addInitScript(SURF);
  await pg.route(/^https?:\/\//, r => r.abort());
  await pg.goto("file://" + PAGE); await pg.waitForTimeout(1500); return pg;
}
(async () => {
  const b = await chromium.launch(EXEC ? { executablePath: EXEC, args: ["--no-sandbox"] } : { args: ["--no-sandbox"] });
  const pg = await boot(b, true);
  const S = () => pg.evaluate(() => JSON.parse(JSON.stringify(window.__surf)));
  const settle = () => pg.waitForTimeout(320);
  const webTab = () => pg.evaluate(() => { const t = App.tabs.find(x => x.isUrl && !/android_asset/.test(x.uri)); return t ? { id: t.id, native: !!t.native, key: t.key, cur: t.cur } : null; });

  // 1. one open call, canonical URL, a placeholder not an iframe
  const r1 = await pg.evaluate(() => DK.openWeb("https://Example.com"));
  // The viewer slides in first; the surface is (correctly) withheld until that animation ends.
  await pg.waitForFunction(() => Object.values(window.__surf.bounds).some(b => b.v === true), null, { timeout: 4000 }).catch(() => {});
  await settle();
  let s = await S(), t = await webTab();
  ck("openWeb succeeds and creates a native web tab", r1.ok && t && t.native, JSON.stringify([r1, t]));
  ck("exactly one webSurfaceOpen call, with a page-minted tab id", s.calls.filter(c => c[0] === "webSurfaceOpen").length === 1 && /^tab_\d+$/.test(s.calls.find(c => c[0] === "webSurfaceOpen")[1]), JSON.stringify(s.calls.filter(c => c[0] === "webSurfaceOpen")));
  const dom = await pg.evaluate(() => ({ ifr: document.querySelectorAll("#viewer-frames iframe").length, ph: document.querySelectorAll("#viewer-frames .wsurf").length, shown: document.querySelectorAll("#viewer-frames .wsurf.show").length }));
  ck("the tab body is an empty placeholder: no iframe for the site", dom.ph === 1 && dom.shown === 1 && !(await pg.evaluate(() => [...document.querySelectorAll("#viewer-frames iframe")].some(f => /example\.com/.test(f.src || "")))), JSON.stringify(dom));

  // 2. many spellings of the same page: still one surface
  await pg.evaluate(() => { DK.openWeb("https://example.com/"); DK.openWeb("HTTPS://EXAMPLE.COM:443/#x"); App.resolve("https://example.com"); });
  await settle(); s = await S();
  ck("every spelling of the page reuses the one surface (still 1 open call)", s.calls.filter(c => c[0] === "webSurfaceOpen").length === 1, JSON.stringify(s.calls.filter(c => c[0] === "webSurfaceOpen")));

  // 3. bounds equal the placeholder rectangle and the surface is visible
  const geo = await pg.evaluate(() => { const r = document.querySelector("#viewer-frames .wsurf.show").getBoundingClientRect(); return { x: r.left, y: r.top, w: r.width, h: r.height }; });
  const bd = s.bounds[t.id];
  const sphRest = await pg.evaluate(() => { const r = document.getElementById("sphere-wrap").getBoundingClientRect(); return { l: r.left, t: r.top, r: r.right, b: r.bottom }; });
  const restHit = bd && !(bd.x + bd.w <= sphRest.l || bd.x >= sphRest.r || bd.y + bd.h <= sphRest.t || bd.y >= sphRest.b);
  ck("surface stays within the placeholder and clears the resting node", bd && bd.v === true && Math.abs(bd.x - geo.x) < 1 && Math.abs(bd.y - geo.y) < 1 && !restHit && bd.w * bd.h >= 0.4 * geo.w * geo.h, JSON.stringify([bd, geo, sphRest]));
  ck("the rectangle sits below the compact tab/address chrome without 3-bar bloat", bd && bd.y >= 32 && bd.y < 110, JSON.stringify(bd));

  // 4. overlays hide the surface; closing them brings it back
  const hid = async () => { await settle(); const q = await S(); return q.bounds[t.id] && q.bounds[t.id].v === false || !q.bounds[t.id]; };
  const vis = async () => { await settle(); const q = await S(); return !!q.bounds[t.id] && q.bounds[t.id].v === true; };
  await pg.evaluate(() => UI.toast("hello over the browser")); ck("a toast hides the surface", await hid(), "still visible");
  await pg.waitForTimeout(2600); ck("and it returns when the toast is gone", await vis(), "stayed hidden");
  // The omni sphere is draggable and must stay reachable: the surface shrinks around it instead of vanishing.
  await pg.evaluate(() => { document.documentElement.style.setProperty("--sphere-x", "195px"); document.documentElement.style.setProperty("--sphere-y", "450px"); });
  await settle(); s = await S();
  const sph = await pg.evaluate(() => { const r = document.getElementById("sphere-wrap").getBoundingClientRect(); return { l: r.left, t: r.top, r: r.right, b: r.bottom }; });
  const bb = s.bounds[t.id], full = geo.w * geo.h;
  const hit = bb && !(bb.x + bb.w <= sph.l || bb.x >= sph.r || bb.y + bb.h <= sph.t || bb.y >= sph.b);
  ck("a sphere dragged onto the page does not get buried: the surface shrinks clear of it", bb && bb.v === true && !hit && bb.w * bb.h >= 0.4 * full, JSON.stringify([bb, sph]));
  await pg.evaluate(() => { document.documentElement.style.setProperty("--sphere-x", "195px"); document.documentElement.style.setProperty("--sphere-y", "40px"); });
  await settle(); s = await S();
  ck("moving the sphere away restores the full rectangle", Math.abs(s.bounds[t.id].w - geo.w) < 1 && Math.abs(s.bounds[t.id].h - geo.h) < 1, JSON.stringify(s.bounds[t.id]));
  await pg.evaluate(() => { document.documentElement.style.removeProperty("--sphere-x"); document.documentElement.style.removeProperty("--sphere-y"); });
  await pg.evaluate(() => App.toggleVault(true)); ck("the task vault hides the surface", await hid(), "still visible");
  await pg.evaluate(() => App.toggleVault(false)); ck("closing the vault brings it back", await vis(), "stayed hidden");
  await pg.evaluate(() => { const d = document.createElement("div"); d.id = "probe-ov"; d.style.cssText = "position:fixed;left:150px;top:420px;width:60px;height:44px;z-index:9999;background:red"; document.body.appendChild(d); });
  ck("an unregistered small overlay hides it too (generic occlusion test)", await hid(), "still visible");
  await pg.evaluate(() => document.getElementById("probe-ov").remove()); ck("removing it brings the surface back", await vis(), "stayed hidden");

  // 5. minimize / chip, and switching to Home
  await pg.evaluate(() => App.minimizeViewer()); ck("minimising the browser hides the surface at once", await hid(), "still visible");
  await pg.evaluate(() => document.querySelector("[data-act=browser-show]").click()); ck("the Browser chip brings it back", await vis(), "stayed hidden");
  await pg.evaluate(() => App.openHome()); ck("the Home launcher tab hides the surface", await hid(), "still visible");
  await pg.evaluate(id => App.showTab(id), t.id); ck("switching back to the page shows it again", await vis(), "stayed hidden");

  // 6. events: title, history, progress, blocked, download
  await pg.evaluate(id => DK.surface.event({ id, url: "https://example.com/next", title: "Next <b>page</b>", back: true, forward: false, loading: true, progress: 40 }), t.id);
  const ui = await pg.evaluate(() => ({ back: !document.getElementById("web-back").disabled, fwd: !document.getElementById("web-fwd").disabled,
    addr: document.getElementById("viewer-addr").value, prog: document.querySelector("#viewer-prog i").style.width, strip: document.querySelector("#viewer-tabs .vtab.on .t").textContent,
    rl: document.getElementById("web-rl").getAttribute("aria-label"), bold: document.querySelectorAll("#viewer-tabs b, #viewer-title b").length }));
  ck("events update back/forward, address, progress and tab title", ui.back && !ui.fwd && ui.addr === "https://example.com/next" && ui.prog === "40%" && ui.strip === "Next <b>page</b>", JSON.stringify(ui));
  ck("a loading page turns reload into stop", ui.rl === "Stop", ui.rl);
  ck("page-controlled titles are text, never markup", ui.bold === 0, String(ui.bold));
  await pg.evaluate(id => DK.surface.event({ id, loading: false, progress: 100 }), t.id);
  ck("finished loading hides the progress line", await pg.evaluate(() => getComputedStyle(document.getElementById("viewer-prog")).display === "none"), "still shown");
  await pg.evaluate(id => DK.surface.event({ id, blocked: "refused: private address 192.168.1.1" }), t.id);
  ck("a blocked navigation is reported to the person", await pg.evaluate(() => /Blocked: refused: private/.test(document.getElementById("toast").textContent)), "no toast");
  await pg.evaluate(() => DK.surface.event({ id: "tab_999999", title: "x", blocked: "x" })); await pg.evaluate(() => DK.surface.event(null)); await pg.evaluate(() => DK.surface.event({ id: 5 }));
  ck("events for unknown ids or malformed events are ignored", pg.errs.length === 0, pg.errs.join("|"));

  // 7. controls steer the native surface
  await pg.evaluate(() => document.getElementById("web-back").click());
  await pg.evaluate(() => { App.curTab().fwd = true; App.updateNav(); document.getElementById("web-fwd").click(); document.getElementById("web-rl").click(); });
  s = await S(); const navs = s.calls.filter(c => c[0] === "webSurfaceNav").map(c => c[2]);
  ck("back, forward and reload reach the native surface for this tab", JSON.stringify(navs) === JSON.stringify(["back", "forward", "reload"]), JSON.stringify(navs));
  ck("hardware back goes back in the page before it minimises the browser", await pg.evaluate(() => { const t = App.curTab(); t.back = true; const before = document.getElementById("viewer").classList.contains("on"); const r = App.back(); return r === true && before && document.getElementById("viewer").classList.contains("on"); }), "browser closed instead of going back");
  s = await S(); ck("…and sent a back to the surface", s.calls.filter(c => c[0] === "webSurfaceNav" && c[2] === "back").length === 2, JSON.stringify(s.calls.filter(c => c[0] === "webSurfaceNav")));
  await pg.evaluate(() => { App.curTab().back = false; App.back(); }); await settle();
  ck("with no history left, back minimises the browser", await pg.evaluate(() => !document.getElementById("viewer").classList.contains("on") || document.getElementById("viewer")._min === true), "still open");
  await pg.evaluate(() => document.querySelector("[data-act=browser-show]").click()); await settle();

  // 8. address bar navigates in place, and never creates a duplicate page
  await pg.evaluate(() => { const a = document.getElementById("viewer-addr"); a.value = "example.org/docs"; App.viewerGo(a.value); });
  s = await S(); const g = s.calls.filter(c => c[0] === "webSurfaceGoto");
  ck("typing an address navigates THIS tab in place (goto, not a new surface)", g.length === 1 && g[0][1] === t.id && g[0][2] === "https://example.org/docs" && s.calls.filter(c => c[0] === "webSurfaceOpen").length === 1, JSON.stringify(g));
  ck("the tab's identity follows the page it now shows", (await webTab()).key === "https://example.org/docs", JSON.stringify(await webTab()));
  await pg.evaluate(() => DK.openWeb("https://news.example.net/"));
  await settle(); const t2 = await pg.evaluate(() => App.curTab().id);
  await pg.evaluate(() => { App.viewerGo("https://example.org/docs"); }); await settle();
  ck("typing an address another tab already shows focuses that tab (no duplicate)", await pg.evaluate(id => App.curTab().id === id, t.id) && (await S()).calls.filter(c => c[0] === "webSurfaceGoto").length === 1, "navigated instead of focusing");
  await pg.evaluate(() => DK.openWeb("HTTPS://EXAMPLE.org:443/docs")); await settle();
  ck("opening the page a tab navigated TO reuses that tab", await pg.evaluate(() => App.tabs.filter(x => x.native).length === 2), String(await pg.evaluate(() => App.tabs.filter(x => x.native).length)));
  s = await S(); const before = s.calls.length;
  await pg.evaluate(() => { const a = document.getElementById("viewer-addr"); App.showTab(App.tabs.find(x => x.native).id); App.viewerGo("http://192.168.1.1/admin"); App.viewerGo("javascript:alert(1)"); App.viewerGo("http://127.0.0.1:8080"); });
  s = await S(); ck("private and hostile addresses typed into the bar are refused before any native call", s.calls.slice(before).every(c => c[0] !== "webSurfaceGoto" && c[0] !== "webSurfaceOpen"), JSON.stringify(s.calls.slice(before)));

  // 8b. ONE saved list: the star is a toggle that sees every spelling of an address
  await pg.evaluate(() => { App.bookmarks.length = 0; App.showTab(App.tabs.find(x => x.native && !x.bin).id); });
  await pg.evaluate(() => document.getElementById("viewer-bm").click());
  let bm = await pg.evaluate(() => ({ n: App.bookmarks.length, on: document.getElementById("viewer-bm").classList.contains("on"), pressed: document.getElementById("viewer-bm").getAttribute("aria-pressed") }));
  ck("the star saves the page in front and lights up", bm.n === 1 && bm.on && bm.pressed === "true", JSON.stringify(bm));
  await pg.evaluate(() => window.hkBookmark(App.bookmarks[0].replace(/^https:\/\/[^\/]+/i, m => m.toUpperCase())));
  ck("saving another spelling of the same page does not add a second entry", (await pg.evaluate(() => App.bookmarks.length)) === 1, "duplicate");
  await pg.evaluate(() => document.getElementById("viewer-bm").click());
  bm = await pg.evaluate(() => ({ n: App.bookmarks.length, on: document.getElementById("viewer-bm").classList.contains("on") }));
  ck("tapping the lit star removes it and un-lights it", bm.n === 0 && !bm.on, JSON.stringify(bm));

  // 9. close and suspend release the native view
  const toClose = await pg.evaluate(() => App.curTab().id);
  await pg.evaluate(id => App.closeTab(id), toClose); s = await S();
  ck("closing a tab closes its native surface", s.calls.some(c => c[0] === "webSurfaceClose" && c[1] === toClose), JSON.stringify(s.calls.filter(c => c[0] === "webSurfaceClose")));
  const live = await pg.evaluate(() => App.tabs.find(x => x.native && !x.bin).id);
  const liveUrl = await pg.evaluate(id => App.tabs.find(x => x.id === id).cur, live);
  await pg.evaluate(id => App.yieldTab(id), live); s = await S();
  ck("suspending a tab (autophagic yield) closes its native surface", s.calls.some(c => c[0] === "webSurfaceClose" && c[1] === live) && !s.open[live], JSON.stringify(s.open));
  await pg.evaluate(id => App.resurrect(id), live); await settle(); s = await S();
  ck("resurrecting reopens it at the page it had reached", !!liveUrl && s.open[live] === liveUrl, JSON.stringify([liveUrl, s.open]));

  // 10. the cap: never more than 6 live native tabs
  for (let i = 0; i < 9; i++) await pg.evaluate(i => DK.openWeb("https://site" + i + ".example.com/"), i);
  await settle();
  ck("never more than 6 native web tabs alive at once", (await pg.evaluate(() => App.tabs.filter(x => x.native && !x.bin).length)) <= 6, String(await pg.evaluate(() => App.tabs.filter(x => x.native && !x.bin).length)));
  s = await S(); ck("native side agrees: at most 6 open surfaces", Object.keys(s.open).length <= 6, JSON.stringify(Object.keys(s.open)));

  // 11. app windows are untouched: asset apps never get a native surface
  const before2 = (await S()).calls.filter(c => c[0] === "webSurfaceOpen").length;
  await pg.evaluate(() => App.resolve("aegis://asset/darkith-omega-files.html")); await settle();
  ck("webapps keep opening as floating windows with no native surface", (await S()).calls.filter(c => c[0] === "webSurfaceOpen").length === before2, "asset app was sent to the native browser");
  ck("page errors", pg.errs.length === 0, pg.errs.join(" | "));
  await pg.close();

  // 12. refusal from the native side is never turned into an iframe
  const pr = await boot(b, true);
  await pr.evaluate(() => { window.__surf.failOpen = "ERROR: refused: private address x"; DK.openWeb("https://example.com/"); });
  await pr.waitForTimeout(300);
  ck("a native refusal opens nothing and mounts no iframe for the site", await pr.evaluate(() => !document.querySelector("#viewer-frames iframe[src*='example.com']")), "iframe mounted");
  await pr.close();
  // 13. other native failure falls back to the frame, and says so
  const pf = await boot(b, true);
  await pf.evaluate(() => { window.__surf.failOpen = "ERROR: too many open web tabs (6); close one"; DK.openWeb("https://example.com/"); });
  await pf.waitForTimeout(300);
  ck("a non-refusal native failure falls back to the iframe path", await pf.evaluate(() => !!document.querySelector("#viewer-frames iframe[src*='example.com']")), "no fallback");
  await pf.close();

  // 14. an APK without the surface methods keeps the frame path (the page works against an old build)
  const po = await boot(b, false);
  await po.evaluate(() => DK.openWeb("https://example.com/")); await po.waitForTimeout(300);
  const old = await po.evaluate(() => ({ ifr: !!document.querySelector("#viewer-frames iframe[src*='example.com']"), nav: getComputedStyle(document.getElementById("viewer-nav")).display, note: getComputedStyle(document.getElementById("viewer-note")).display, errs: 0 }));
  ck("without native surfaces the frame path and the frame note are unchanged", old.ifr && old.note === "block", JSON.stringify(old));
  ck("the address bar still shows for frame tabs", old.nav === "flex", old.nav);
  ck("old-APK page errors", po.errs.length === 0, po.errs.join(" | "));
  await po.close();

  // 15. new overhaul behaviors: compact/collapsible chrome, floating window, sphere clearance,
  //     redirect dedupe, data: URI zero-bridge sandbox, permission prompt, downloads, settings
  const px = await boot(b, true);
  await px.evaluate(() => DK.openWeb("https://alpha.example.com/"));
  await px.waitForFunction(() => Object.values(window.__surf.bounds).some(q => q.v === true), null, { timeout: 4000 }).catch(() => {});
  await px.waitForTimeout(250);
  // sphere clearance over task-strip
  const overlap = await px.evaluate(() => {
    const sp = document.getElementById("sphere-wrap").getBoundingClientRect();
    const chip = document.querySelector("[data-act=browser-show]").getBoundingClientRect();
    return !(sp.right <= chip.left + 2 || sp.left >= chip.right - 2 || sp.bottom <= chip.top + 2 || sp.top >= chip.bottom - 2);
  });
  ck("omni sphere no longer overlaps the Browser chip in task strip", !overlap, "sphere overlaps Browser chip");
  // collapsible chrome
  await px.evaluate(() => App.toggleBrowserChrome());
  await px.waitForTimeout(220);
  ck("collapsing chrome hides sticky bar and shows compact pill", await px.evaluate(() => getComputedStyle(document.getElementById("viewer-chrome")).display === "none" && getComputedStyle(document.getElementById("viewer-pill")).display === "flex"), "chrome did not collapse");
  await px.evaluate(() => App.toggleBrowserChrome());
  await px.waitForTimeout(200);
  // floating browser mode
  await px.evaluate(() => App.setBrowserFloat(true));
  await px.waitForTimeout(260);
  const fl = await px.evaluate(() => { const v = document.getElementById("viewer"); const r = v.getBoundingClientRect(); return { cls: v.classList.contains("floating"), w: r.width, h: r.height, drag: getComputedStyle(document.getElementById("viewer-drag")).display }; });
  ck("floating browser window mode activates with drag handle and clamped size", fl.cls && fl.drag === "flex" && fl.w >= 260 && fl.w < 390 && fl.h >= 220, JSON.stringify(fl));
  await px.evaluate(() => App.setBrowserFloat(false));
  await px.waitForTimeout(200);
  // redirect dedupe
  await px.evaluate(() => { DK.openWeb("https://beta.example.com/"); });
  await px.waitForTimeout(250);
  const bId = await px.evaluate(() => App.curTab().id);
  await px.evaluate(id => DK.surface.event({ id, url: "https://alpha.example.com/" }), bId);
  await px.waitForTimeout(220);
  ck("redirect to an already-open canonical URL merges and dedupes tabs", await px.evaluate(() => App.tabs.filter(x => x.isUrl && !x.bin).length === 1 && /alpha\.example\.com/.test(App.curTab().cur)), String(await px.evaluate(() => App.tabs.filter(x => x.isUrl && !x.bin).map(x => x.cur))));
  // permission prompt (default deny until user replies)
  const aId = await px.evaluate(() => App.curTab().id);
  await px.evaluate(id => DK.surface.event({ id, permPrompt: { reqId: "perm_42", origin: "https://alpha.example.com", types: ["camera"] } }), aId);
  await px.waitForTimeout(200);
  ck("camera permission prompt opens modal and hides native surface", await px.evaluate(() => document.getElementById("viewer-perm").classList.contains("on")), "prompt did not open");
  await px.evaluate(() => App.replyPermPrompt("always"));
  await px.waitForTimeout(200);
  ck("approving permission sends webSurfacePermReply and persists per-origin", await px.evaluate(() => window.__surf.perms.some(p => p.reqId === "perm_42" && p.allow && p.remember) && App.sitePerms["https://alpha.example.com"].camera === "allow"), "perm reply missing");
  // downloads drawer
  await px.evaluate(id => DK.surface.event({ id, downloadState: { id: "dl_1", name: "report.pdf", url: "https://alpha.example.com/report.pdf", status: "downloading" } }), aId);
  await px.evaluate(() => App.openDownloads(true));
  await px.waitForTimeout(160);
  ck("downloads drawer records and displays downloads cleanly", await px.evaluate(() => document.getElementById("viewer-downloads").classList.contains("on") && /report\.pdf/.test(document.getElementById("viewer-dl-body").textContent)), "download missing");
  await px.evaluate(() => App.openDownloads(false));
  // settings sheet + webSurfaceConfig sync
  await px.evaluate(() => App.openBrowserSettings(true));
  await px.waitForTimeout(160);
  ck("browser settings sheet opens and syncs webSurfaceConfig", await px.evaluate(() => document.getElementById("viewer-settings").classList.contains("on") && window.__surf.configs.length > 0 && /Camera/.test(document.getElementById("vset-body").textContent)), "settings missing");
  await px.evaluate(() => App.openBrowserSettings(false));
  // safe data: URI opens via zero-bridge webSurfaceOpenData
  await px.evaluate(() => App.viewerGo("data:text/html,<h1>Hi</h1>"));
  await px.waitForTimeout(220);
  ck("safe data: URI opens via webSurfaceOpenData zero-bridge path", await px.evaluate(() => window.__surf.calls.some(c => c[0] === "webSurfaceOpenData")), "openData not called");
  ck("overhaul page errors", px.errs.length === 0, px.errs.join(" | "));
  await px.close();

  // 16. fallback data: URI iframe has NO allow-same-origin
  const pd = await boot(b, false);
  await pd.evaluate(() => App.openDataTab("data:text/html,<h1>Doc</h1>", "test.html"));
  await pd.waitForTimeout(250);
  const sb = await pd.evaluate(() => { const f = document.querySelector("#viewer-frames iframe.show"); return f ? f.getAttribute("sandbox") : ""; });
  ck("fallback data: URI iframe is strictly sandboxed without allow-same-origin", !!sb && !/allow-same-origin/.test(sb), JSON.stringify(sb));
  await pd.close();

  // 17. W1 unified auth router: multi-provider detection, zero embedded login iframe, remembered hosts, confirm before cookie wipe
  const pw = await boot(b, false);
  const w1 = await pw.evaluate(async () => {
    window.__extCalls = [];
    window.darkith.openExternal = (u) => { window.__extCalls.push(u); return "OK"; };
    const providers = [
      "https://accounts.google.com/v3/signin/identifier",
      "https://github.com/login/oauth/authorize?client_id=1",
      "https://login.microsoftonline.com/common/oauth2/v2.0/authorize",
      "https://appleid.apple.com/auth/authorize",
      "https://auth.openai.com/authorize?client_id=x&redirect_uri=https%3A%2F%2Fchatgpt.com",
      "https://claude.ai/login",
      "https://dev-1.us.auth0.com/authorize",
      "https://app.example.com/magic-link?token=abc"
    ];
    const allDetected = providers.every(u => App.isProviderAuthUrl(u));
    const extRes = App.openWebUri("https://claude.ai/login", "Claude");
    App.rememberAuthHost("https://chatgpt.com/chat");
    const remHit = App.isRememberedAuthHost("https://chatgpt.com/");
    App.openWebUri("https://chatgpt.com/", "ChatGPT");
    App.openBrowserSettings(true);
    const settingsHtml = document.getElementById("vset-body").innerHTML;
    App.openBrowserSettings(false);
    // Cancel confirm -> authHosts/history stay intact
    App.history = [{ t: "x" }];
    const origConfirm = UI.confirm;
    UI.confirm = async () => false;
    await App.clearBrowserData("all");
    const keptAfterCancel = App.isRememberedAuthHost("https://chatgpt.com/");
    UI.confirm = async () => true;
    await App.clearBrowserData("all");
    const clearedAfterConfirm = !App.isRememberedAuthHost("https://chatgpt.com/");
    UI.confirm = origConfirm;
    // Fallback without openExternal never mounts an external auth iframe
    delete window.darkith.openExternal;
    App.openTab({ uri: "https://github.com/login", title: "GitHub", content: "https://github.com/login", isUrl: true });
    const hasLoginIframe = [...document.querySelectorAll("#viewer-frames iframe")].some(f => /github\.com\/login/.test(f.src || ""));
    const noStayBtn = !document.querySelector('[data-act="viewer-auth-stay"]') && !document.querySelector('[data-act="viewer-auth-reset"]');
    return {
      allDetected, extCalls: window.__extCalls, extExternal: !!extRes.external, remHit,
      hasRememberRow: /chatgpt\.com/.test(settingsHtml), keptAfterCancel, clearedAfterConfirm,
      hasLoginIframe, noStayBtn
    };
  });
  ck("W1 classifies Google/GitHub/Microsoft/Apple/OpenAI/Claude/Auth0/magic-link auth URLs", w1.allDetected, JSON.stringify(w1));
  ck("W1 routes auth URLs & remembered hosts directly to Custom Tab via openExternal", w1.extExternal && w1.remHit && w1.extCalls.length === 2, JSON.stringify(w1.extCalls));
  ck("W1 lists remembered auth sites in settings and requires confirm before wiping data", w1.hasRememberRow && w1.keptAfterCancel && w1.clearedAfterConfirm, JSON.stringify(w1));
  ck("W1 never mounts embedded login iframe and removes Stay in WebView", !w1.hasLoginIframe && w1.noStayBtn, JSON.stringify(w1));
  await pw.close();

  await b.close();
  console.log("\n" + pass + " passed, " + fail + " failed  [SANDBOX_RAN · Chromium + fake surface bridge · Kotlin half is SOURCE · not DEVICE_RAN]");
  process.exit(fail ? 1 : 0);
})();
