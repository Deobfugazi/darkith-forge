// App windows must behave as APPS, not as web pages. Regression for: refreshing a suite window
// pushed file:///android_asset/<app>.html into the Marginalia search ("No search results found").
// Real Chromium, fake bridge. Run: node tools/test_app_windows.js [homekeeper.html]
"use strict";
const { chromium } = require("playwright"); const fs = require("fs"), path = require("path");
const FAKE = fs.readFileSync(path.join(__dirname, "lib", "fakebridge.js"), "utf8");
const PAGE = process.argv[2] || path.join(__dirname, "..", "app", "src", "main", "assets", "homekeeper.html");
const APPS = ["darkith-omega-termkit.html", "darkith-omega-file-commander.html", "darkith-omega-omni-player.html", "darkith-omega-clinic.html"];
const RETIRED_DK = "darkith-omega-diamondkeep.html";
(async () => {
  const DEFAULT_CHROME = "/ms-playwright/chromium_headless_shell-1247/chrome-headless-shell-linux64/chrome-headless-shell";
  const EXEC = process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH || (fs.existsSync(DEFAULT_CHROME) ? DEFAULT_CHROME : undefined);
  const b = await chromium.launch({ executablePath: EXEC }); let pass = 0, fail = 0;
  const ck = (n, o, d) => { o ? pass++ : fail++; console.log((o ? "PASS " : "FAIL ") + n + (o ? "" : " :: " + d)); };
  const pg = await b.newPage({ viewport: { width: 390, height: 800 } });
  const errs = []; pg.on("pageerror", e => errs.push(String(e)));
  await pg.addInitScript(FAKE); await pg.goto("file://" + PAGE); await pg.waitForTimeout(1500);
  const r = await pg.evaluate((APPS) => {
    const o = {}; const SEARCH = /marginalia|duckduckgo|search\?|\?q=/i;
    o.norm = APPS.map(a => normalizeUrl("file:///android_asset/" + a));
    o.normBad = [normalizeUrl("file:///etc/passwd"), normalizeUrl("file:///android_asset/../x.html"), normalizeUrl("file:///android_asset/nope.html"), normalizeUrl("file:///sdcard/a.html")];
    o.cls = [classify("file:///android_asset/" + APPS[0]), classify("file:///etc/passwd")];
    o.normNoSearch = APPS.map(a => !SEARCH.test(normalizeUrl("file:///android_asset/" + a).url));
    return o;
  }, APPS);
  ck("every suite asset URL normalises to its aegis route, never a search", r.norm.every((n, i) => n.scheme === "aegis" && n.url === "aegis://asset/" + APPS[i]), JSON.stringify(r.norm));
  ck("no suite URL ever resolves to a search engine", r.normNoSearch.every(Boolean), JSON.stringify(r.normNoSearch));
  ck("other file: URLs and traversal are BLOCKED, not searched", r.normBad.every(n => n.scheme === "blocked"), JSON.stringify(r.normBad));
  ck("classify: suite asset => aegis route, other file: => refused", r.cls[0] === "B" && r.cls[1] === "X", JSON.stringify(r.cls));
  // omnibar-style resolve of the raw file URL opens the app itself. The suite shows apps as windows.
  const t = await pg.evaluate(async (a) => {
    const before = App.winList().length;
    await App.resolve("file:///android_asset/" + a);
    const L = App.winList();
    return { added: L.length - before, uris: L.map(w => w.uri), tabs: App.tabs.map(x => x.uri) };
  }, APPS[1]);
  ck("resolve(file:///android_asset/app) opens exactly that app", t.added === 1 && t.uris.includes("file:///android_asset/" + APPS[1]), JSON.stringify(t));
  const dkRedir = await pg.evaluate(async (a) => {
    const before = App.winList().length;
    await App.resolve("file:///android_asset/" + a);
    return { added: App.winList().length - before, tabs: App.tabs.map(x => x.uri) };
  }, RETIRED_DK);
  ck("retired DiamondKeep redirects to Sovereign Browser instead of opening duplicate window", dkRedir.added === 0 && dkRedir.tabs.includes("aegis://browser"), JSON.stringify(dkRedir));
  ck("...and nothing at https://file:/// or a search engine", ![...t.uris, ...t.tabs].some(u => /^https:\/\/file:|marginalia|duckduckgo/i.test(u)), JSON.stringify(t));
  const t2 = await pg.evaluate(async () => { const n = App.winList().length + App.tabs.length; await App.resolve("file:///etc/passwd"); return { grew: App.winList().length + App.tabs.length - n }; });
  ck("file:///etc/passwd opens nothing", t2.grew === 0, JSON.stringify(t2));
  // windows
  for (const a of APPS) {
    const w = await pg.evaluate((a) => {
      const uri = "file:///android_asset/" + a;
      const id = App.winOpen({ kind: "url", uri, title: "App " + a, content: uri, key: "k_" + a });
      const W = App.winGet(id), el = W.el;
      const vis = (sel) => { const e = el.querySelector(sel); return e ? getComputedStyle(e).display : "missing"; };
      const before = W.frame && W.frame.src;
      App.winReload(id);
      const W2 = App.winGet(id);
      App.winGo(id);                       /* must be a no-op for an app */
      const W3 = App.winGet(id);
      return { urlbarOn: el.querySelector(".win-urlbar").classList.contains("on"), bm: vis("[data-act=win-bm]"), ext: vis("[data-act=win-ext]"),
        note: vis(".win-note"), title: el.querySelector(".win-title").textContent, before, after: W3.frame && W3.frame.src, uri: W3.uri, content: W3.content };
    }, a);
    ck(a + ": window has no address bar / bookmark / external / web note", !w.urlbarOn && w.bm === "none" && w.ext === "none" && w.note === "none", JSON.stringify(w));
    ck(a + ": refresh + go keep the same app, never a search", /android_asset/.test(w.after || "") && w.uri === "file:///android_asset/" + a && !/marginalia|duckduckgo/.test(w.content + w.after), JSON.stringify(w));
    ck(a + ": title does not show a file:// URL", !/file:\/\//.test(w.title), w.title);
  }
  // a real web window keeps its address bar and still searches free text
  const web = await pg.evaluate(() => {
    const id = App.winOpen({ kind: "url", uri: "https://example.com/", title: "Web", content: "https://example.com/", key: "web1" });
    const el = App.winGet(id).el;
    return { urlbarOn: el.querySelector(".win-urlbar").classList.contains("on"), bm: getComputedStyle(el.querySelector("[data-act=win-bm]")).display,
      n1: normalizeUrl("example.com").url, n2: /marginalia/.test(normalizeUrl("quantum computing").url) };
  });
  ck("a real web window still has its address bar and bookmark", web.urlbarOn && web.bm !== "none", JSON.stringify(web));
  ck("typed domains and free text still behave as before", web.n1 === "https://example.com" && web.n2, JSON.stringify(web));
  // zero occlusion: every window opens fully inside the viewport, however many are stacked
  const fit = await pg.evaluate(() => { const W = innerWidth; return App.winList().map(w => { const r = w.el.getBoundingClientRect(); return { id: w.id, left: Math.round(r.left), right: Math.round(r.right), W }; }); });
  ck("no window runs off the right or left edge", fit.length > 0 && fit.every(f => f.left >= 0 && f.right <= f.W), JSON.stringify(fit));
  ck("no page errors", errs.length === 0, errs.join(" | "));
  console.log(pass + " pass, " + fail + " fail"); await b.close(); process.exit(fail ? 1 : 0);
})();
