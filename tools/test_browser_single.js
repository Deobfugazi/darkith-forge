// ONE browser: every way of asking for a web page must land in the same tab surface,
// deduplicated on one canonical identity, with a Home launcher tab first.
// Real Chromium, fake bridge. Run: node tools/test_browser_single.js [homekeeper.html]
// Evidence word on pass: SANDBOX_RAN (never DEVICE_RAN).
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
const PAGE = process.argv[2] || path.join(__dirname, "..", "app", "src", "main", "assets", "homekeeper.html");
(async () => {
  const b = await chromium.launch(EXEC ? { executablePath: EXEC, args: ["--no-sandbox"] } : { args: ["--no-sandbox"] }); let pass = 0, fail = 0;
  const ck = (n, o, d) => { o ? pass++ : fail++; console.log((o ? "PASS " : "FAIL ") + n + (o ? "" : " :: " + d)); };
  const pg = await b.newPage({ viewport: { width: 390, height: 800 } });
  const errs = []; pg.on("pageerror", e => errs.push(String(e)));
  await pg.addInitScript(FAKE);
  // Block the network: the test is about identity and structure, never about a site loading.
  await pg.route(/^https?:\/\//, r => r.abort());
  await pg.goto("file://" + PAGE); await pg.waitForTimeout(1500);

  const st = () => pg.evaluate(() => ({
    web: App.tabs.filter(t => t.isUrl && !/android_asset/.test(t.uri)).map(t => t.key),
    home: App.tabs.filter(t => t.kind === "home").length,
    firstIsHome: App.tabs[0] && App.tabs[0].kind === "home",
    frames: [...document.querySelectorAll("#viewer-frames iframe")].length,
    webWins: App.winList().filter(w => /^https?:/i.test(w.uri || "")).length,
    strip: [...document.querySelectorAll("#viewer-tabs .vtab:not(.add)")].map(e => e.textContent.trim()),
    viewerOn: document.getElementById("viewer").classList.contains("on"),
    native: (window.__calls || []).filter(c => c[0] === "browserOpen").length,
  }));

  // 0. canonical identity table
  const canon = await pg.evaluate(() => ["https://Example.com", "https://example.com/", "HTTPS://EXAMPLE.COM:443/#top", "http://example.com:80", "https://example.com:8443/", "https://example.com/a?x=1#f", "https://example.com/a?x=1", "https://example.com/A"].map(canonUri));
  ck("canonUri: case, default port, empty path and fragment collapse", canon[0] === canon[1] && canon[1] === canon[2] && canon[3] === "http://example.com/", JSON.stringify(canon));
  ck("canonUri: other port, query and path case stay distinct", canon[4] === "https://example.com:8443/" && canon[5] === canon[6] && canon[6] === "https://example.com/a?x=1" && canon[7] === "https://example.com/A", JSON.stringify(canon));

  // 1. every entry point, many spellings of ONE page
  const VARIANTS = ["https://Example.com", "https://example.com/", "HTTPS://EXAMPLE.COM:443/#top"];
  await pg.evaluate(v => App.openTab({ uri: v[0], title: "a", content: v[0], isUrl: true }), VARIANTS);
  await pg.evaluate(v => DK.openWeb(v[1]), VARIANTS);
  await pg.evaluate(v => App.openWebUri(v[2]), VARIANTS);
  await pg.evaluate(v => App.resolve("https://example.com"), VARIANTS);
  await pg.evaluate(v => window.postMessage({ __hk: "open", url: v[0] }, "*"), VARIANTS);
  await pg.waitForTimeout(400);
  let s = await st();
  ck("one page via openTab / DK.openWeb / openWebUri / omni resolve / suite 'open' message = ONE tab", s.web.length === 1 && s.web[0] === "https://example.com/", JSON.stringify(s));
  ck("...a Home launcher tab exists and is first", s.home === 1 && s.firstIsHome, JSON.stringify(s));
  ck("...exactly one frame is mounted for it", s.frames === 1, JSON.stringify(s));
  ck("...no floating web window exists (the old second surface)", s.webWins === 0, JSON.stringify(s));
  ck("...the browser stays visible after a suite app opens a URL (nothing minimises it)", s.viewerOn, JSON.stringify(s));
  ck("...the native browserOpen bridge was never called", s.native === 0, JSON.stringify(s));
  ck("...tab strip shows Home plus the page, once each", s.strip.length === 2 && /Home/.test(s.strip[0]), JSON.stringify(s.strip));

  // 2. different addresses are different tabs
  await pg.evaluate(() => { DK.openWeb("https://example.com/?a=1"); DK.openWeb("https://example.org/"); });
  await pg.waitForTimeout(200);
  s = await st();
  ck("different query / host = different tabs (3 web tabs)", s.web.length === 3 && s.home === 1, JSON.stringify(s));
  ck("...each web tab is mounted at most once", s.frames <= 3, JSON.stringify(s));

  // 3. refusals
  const ref = await pg.evaluate(() => ["http://127.0.0.1/", "https://192.168.1.1/", "javascript:alert(1)", "file:///etc/passwd", ""].map(u => DK.openWeb(u).ok));
  ck("private addresses, javascript:, file: and empty are refused by the one endpoint", ref.every(x => x === false), JSON.stringify(ref));
  await pg.evaluate(() => { window.postMessage({ __hk: "go", q: ">ls /" }, "*"); window.postMessage({ __hk: "go", q: "javascript:alert(1)" }, "*"); });
  await pg.waitForTimeout(250);
  const termOpened = await pg.evaluate(() => App.winList().some(w => /termkit/.test(w.uri || "")) || App.tabs.some(t => /termkit/.test(t.uri || "")));
  const s2 = await st();
  ck("'go' from a frame cannot run a terminal command or a javascript: URL", !termOpened && s2.web.length === 3, JSON.stringify({ termOpened, s2 }));
  await pg.evaluate(() => window.postMessage({ __hk: "go", q: "example.net" }, "*")); await pg.waitForTimeout(250);
  s = await st();
  ck("'go' with a bare domain opens it in a tab (4 web tabs)", s.web.length === 4 && s.web.includes("https://example.net/"), JSON.stringify(s.web));

  // 4. Home launcher: real data shape, styled and clickable
  await pg.evaluate(() => { App.bookmarks = ["https://news.example/a", "HTTPS://NEWS.EXAMPLE/a#x", "https://docs.example/"]; App.openHome(); });
  await pg.waitForTimeout(400);
  const home = await pg.evaluate(() => {
    const t = App.tabs.find(x => x.kind === "home"), f = t.frame, d = f.contentDocument;
    const tiles = [...d.querySelectorAll("[data-uri]")].map(e => ({ u: e.getAttribute("data-uri"), k: e.querySelector(".k").textContent }));
    return { tiles, hasStyle: !!d.querySelector("style"), bg: getComputedStyle(d.body).backgroundColor, hasForm: !!d.getElementById("f"), strip: document.querySelectorAll("#viewer-tabs .vtab.on").length };
  });
  const apps = home.tiles.filter(t => t.k === "webapp").map(t => t.u), bms = home.tiles.filter(t => t.k === "bookmark").map(t => t.u);
  ck("Home lists every active forged webapp (retired DiamondKeep excluded)", apps.length === 4 && apps.every(u => /^aegis:\/\/asset\/darkith-omega-/.test(u) && !/diamondkeep/.test(u)), JSON.stringify(apps));
  ck("Home lists string bookmarks, with spelling variants collapsed", bms.length === 2, JSON.stringify(bms));
  ck("Home is styled (own CSS, themed background) and has an address form", home.hasStyle && home.bg !== "rgba(0, 0, 0, 0)" && home.hasForm, JSON.stringify(home));
  const before = (await st()).web.length;
  await pg.evaluate(() => App.tabs.find(x => x.kind === "home").frame.contentDocument.querySelector('[data-uri="https://docs.example/"]').click());
  await pg.waitForTimeout(300);
  s = await st();
  ck("tapping a bookmark tile opens it as a tab", s.web.length === before + 1 && s.web.includes("https://docs.example/"), JSON.stringify(s.web));
  await pg.evaluate(() => { App.openHome(); }); await pg.waitForTimeout(250);
  await pg.evaluate(() => App.tabs.find(x => x.kind === "home").frame.contentDocument.querySelector('[data-uri="https://docs.example/"]').click());
  await pg.waitForTimeout(250);
  ck("tapping the same tile again focuses, never duplicates", (await st()).web.length === before + 1, JSON.stringify((await st()).web));
  const nWinBefore = await pg.evaluate(() => App.winList().length);
  await pg.evaluate(() => App.tabs.find(x => x.kind === "home").frame.contentDocument.querySelector('[data-uri^="aegis://asset/darkith-omega-termkit"]').click());
  await pg.waitForTimeout(500);
  const nWinAfter = await pg.evaluate(() => App.winList().length);
  ck("tapping a webapp tile opens that app in its own window (apps stay apps)", nWinAfter === nWinBefore + 1, nWinBefore + "→" + nWinAfter);

  // 5. closing
  const closed = await pg.evaluate(() => {
    const t = App.tabs.find(x => x.key === "https://example.net/"); App.closeTab(t.id);
    return { has: App.tabs.some(x => x.key === "https://example.net/"), frame: !!document.querySelector('#viewer-frames iframe[data-id="' + t.id + '"]') };
  });
  ck("closing a tab removes the tab and its frame", !closed.has && !closed.frame, JSON.stringify(closed));
  await pg.evaluate(() => DK.openWeb("https://example.net/")); await pg.waitForTimeout(200);
  ck("reopening it creates exactly one tab again", (await st()).web.filter(k => k === "https://example.net/").length === 1, JSON.stringify((await st()).web));
  // suspended (autophagic) tab: opening the same page resurrects it, never adds a second
  const yielded = await pg.evaluate(() => {
    const t = App.tabs.find(x => x.key === "https://example.org/"); App.yieldTab(t.id);
    const n = App.tabs.length; DK.openWeb("https://example.org/");
    return { n, after: App.tabs.length, same: App.tabs.filter(x => x.key === "https://example.org/").length };
  });
  ck("a suspended tab is resurrected by the same URL, not duplicated", yielded.same === 1 && yielded.after === yielded.n, JSON.stringify(yielded));

  // 5b. the task strip shows the browser ONCE, not once per tab
  const chips = await pg.evaluate(() => [...document.querySelectorAll("#task-strip .task-tab")].map(e => e.textContent.trim()));
  const nWeb = (await st()).web.length;
  ck("task strip: ONE Browser chip for all browser tabs (no per-tab duplicates)", chips.filter(c => /Browser/.test(c)).length === 1 && !chips.some(c => /example\.(com|org|net)|docs\.example/.test(c)), JSON.stringify({ chips, nWeb }));
  await pg.evaluate(() => App.minimizeViewer());
  await pg.waitForFunction(() => !document.getElementById("viewer").classList.contains("on"), null, { timeout: 4000 });
  await pg.evaluate(() => document.querySelector('#task-strip [data-act="browser-show"]').click());
  await pg.waitForTimeout(600);
  const shown = await pg.evaluate(() => document.getElementById("viewer").classList.contains("on"));
  // and the race itself: re-showing during the minimise animation must win
  await pg.evaluate(() => { App.minimizeViewer(); document.querySelector('#task-strip [data-act="browser-show"]').click(); });
  await pg.waitForTimeout(900);
  const raced = await pg.evaluate(() => document.getElementById("viewer").classList.contains("on"));
  ck("tapping the Browser chip brings the browser back", shown === true, String(shown));
  ck("...and a re-show during the minimise animation wins (no vanishing browser)", raced === true, String(raced));

  // 5c. drawer: no two tiles open the same thing; the browser has its own tile
  const dr = await pg.evaluate(() => { const by = {}; App.apps.forEach(a => (by[a.action] = by[a.action] || []).push(a.label)); return { dups: Object.entries(by).filter(([k, v]) => v.length > 1), labels: App.apps.map(a => a.label), glyphs: App.apps.filter(a => /Browser|DiamondKeep/.test(a.label)).map(a => String(a.glyph).length) }; });
  ck("drawer: no two tiles share an action (no hardcoded duplicates)", dr.dups.length === 0, JSON.stringify(dr.dups));
  ck("drawer: there is a Browser tile and no Terminal duplicate of TermKit", dr.labels.includes("Browser") && !dr.labels.includes("Terminal"), JSON.stringify(dr.labels));
  await pg.evaluate(() => { App.winList().forEach(w => App.winClose(w.id)); App.tabs.slice().forEach(x => App.closeTab(x.id)); });
  await pg.evaluate(() => App.resolve(App.apps.find(a => a.label === "Browser").action)); await pg.waitForTimeout(400);
  const bt = await st();
  ck("drawer: the Browser tile opens the Home launcher tab", bt.home === 1 && bt.viewerOn, JSON.stringify(bt));

  // 6. cold start: a URL queued before the page booted is opened by the page itself
  const pg2 = await b.newPage({ viewport: { width: 390, height: 800 } });
  await pg2.addInitScript(FAKE); await pg2.addInitScript(() => { window.__dkPendingWeb = "https://queued.example/x"; });
  await pg2.route(/^https?:\/\//, r => r.abort());
  await pg2.goto("file://" + PAGE); await pg2.waitForTimeout(1800);
  const cold = await pg2.evaluate(() => ({ tabs: App.tabs.filter(t => t.key === "https://queued.example/x").length, left: window.__dkPendingWeb || null }));
  ck("cold start: a queued URL is opened once the page boots (queue then empty)", cold.tabs === 1 && cold.left === null, JSON.stringify(cold));

  ck("no page errors", errs.length === 0, errs.join(" | "));
  await b.close();
  console.log(`\n${pass} passed, ${fail} failed  [SANDBOX_RAN · Chromium + fake bridge · not DEVICE_RAN]`);
  process.exit(fail ? 1 : 0);
})().catch(e => { console.error("HARNESS ERROR", e); process.exit(2); });
