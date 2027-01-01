// Sovereign Browser Page Shield + URL gate test (ported into homekeeper.html after retiring duplicate diamondkeep browser).
// Real Chromium, fake bridge. Run: node tools/test_browser_gate.js [homekeeper.html]
"use strict";
const path = require("path");
const fs = require("fs");
const { chromium } = require("playwright");
const PAGE = process.argv[2] || path.join(__dirname, "..", "app", "src", "main", "assets", "homekeeper.html");
const FAKE = fs.readFileSync(path.join(__dirname, "lib", "fakebridge.js"), "utf8") + `
window.darkith.browserOpen = function(u){ var f = (window.__fail||{}).browserOpen; window.__calls.push(["browserOpen",u]); return f || "OK"; };`;
let pass = 0, fail = 0; const bad = [];
const ok = (c, n) => { if (c) pass++; else { fail++; bad.push(n); } console.log((c ? "PASS " : "FAIL ") + n); };

(async () => {
  const DEFAULT_CHROME = "/ms-playwright/chromium_headless_shell-1247/chrome-headless-shell-linux64/chrome-headless-shell";
  const EXEC = process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH || (fs.existsSync(DEFAULT_CHROME) ? DEFAULT_CHROME : undefined);
  const br = await chromium.launch({ executablePath: EXEC });
  const pg = await (await br.newContext({ viewport: { width: 390, height: 844 } })).newPage();
  const errs = [];
  pg.on("pageerror", (e) => errs.push(String(e)));
  pg.on("console", (m) => { if (m.type() === "error") errs.push(m.text()); });
  await pg.addInitScript(FAKE);
  await pg.goto("file://" + PAGE);
  await pg.waitForTimeout(800);

  const mustBlock = [
    "http://example.com", "javascript:alert(1)", "https://[::1]/", "https://172.20.1.1/",
    "https://100.64.0.1/", "https://2130706433/", "https://127.1/", "https://evil.localhost/",
    "https://[fd00::1]/", "https://[::ffff:127.0.0.1]/", "file:///sdcard/x", "data:text/html,<script>1</script>"
  ];
  for (const u of mustBlock) {
    const r = await pg.evaluate((u) => App.shieldCheckUrl(u), u);
    ok(!r.ok && /^BLOCKED/.test(r.text), "shield blocks " + u + " → " + r.text);
  }
  const pub = await pg.evaluate(() => App.shieldCheckUrl("https://example.com/a?b=1"));
  ok(pub.ok && /^PASS/.test(pub.text), "shield passes https://example.com/a?b=1 → " + pub.text);

  await pg.evaluate(() => App.openPageShield(true));
  const hazards = [
    '<scr<script>ipt>alert(1)</scr</script>ipt>',
    '<a href=" jav&#x09;ascript:alert(1)">x</a>',
    '<img src=x onerror=alert(1)>',
    '<svg onload=alert(1)>',
    '<meta http-equiv="refresh" content="0;url=https://x">',
    '<iframe srcdoc="<script>1</script>"></iframe>',
    '<div style="background:url(javascript:alert(1))">',
    '<form action="javascript:1"><input></form>',
    '<base href="https://evil/">'
  ];
  for (const h of hazards) {
    const v = await pg.evaluate((h) => {
      document.getElementById("shield-dom-in").value = h;
      App.runShieldScan();
      return document.getElementById("shield-dom-verdict").textContent;
    }, h);
    ok(/^BLOCKED/.test(v), "dom flags " + h.slice(0, 42));
  }
  const clean = await pg.evaluate(() => {
    document.getElementById("shield-dom-in").value = "<p>hello <b>world</b></p>";
    App.runShieldScan();
    return document.getElementById("shield-dom-verdict").textContent;
  });
  ok(/^PASS/.test(clean) && !/clean page/i.test(clean), "dom clean snippet passes honestly");

  const sanitized = await pg.evaluate(() => {
    document.getElementById("shield-dom-in").value = '<scr<script>ipt>alert(1)</scr</script>ipt><p onclick="x()" title="ok">hi</p>';
    App.runShieldSanitize();
    return {
      val: document.getElementById("shield-dom-in").value,
      verdict: document.getElementById("shield-dom-verdict").textContent
    };
  });
  ok(!/<scr|onclick/i.test(sanitized.val) && /hi/.test(sanitized.val) && /^PASS/.test(sanitized.verdict), "sanitizer removes nested script + onclick and re-scans PASS");

  await pg.evaluate(() => App.openPageShield(false));
  ok(errs.length === 0, "no page/console errors: " + errs.join(" | "));
  console.log(`\n${pass} pass, ${fail} fail`);
  if (fail) console.log("FAILED:", bad.join(" | "));
  await br.close();
  process.exit(fail ? 1 : 0);
})();
