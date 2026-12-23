// Browser gate + sanitizer + open-result test (fake bridge, real Chromium). Run: node tools/test_browser_gate.js [page]
"use strict";
const PAGE_DEFAULT = (f) => require("path").join(__dirname, "..", "app", "src", "main", "assets", f);
const { chromium } = require("playwright"); const fs = require("fs");
const FAKE = fs.readFileSync(__dirname + "/lib/fakebridge.js", "utf8") + `
window.darkith.browserOpen = function(u){ var f = (window.__fail||{}).browserOpen; window.__calls.push(["browserOpen",u]); return f || "OK"; };`;
let pass = 0, fail = 0; const bad = [];
const ok = (c, n) => { if (c) pass++; else { fail++; bad.push(n); } console.log((c ? "PASS " : "FAIL ") + n); };
(async () => {
  const br = await chromium.launch();
  const mk = async (bridge) => { const pg = await (await br.newContext({ viewport: { width: 390, height: 844 } })).newPage(); const errs = [];
    pg.on("pageerror", (e) => errs.push(String(e))); pg.on("console", (m) => { if (m.type() === "error") errs.push(m.text()); });
    if (bridge) await pg.addInitScript(FAKE); await pg.goto("file://" + (process.argv[2] || PAGE_DEFAULT("darkith-omega-diamondkeep.html"))); await pg.waitForTimeout(200); return { pg, errs }; };
  const gate = (pg, u) => pg.evaluate((u) => { const i = document.getElementById("url-input"); i.value = u; document.getElementById("btn-nav").click(); return document.getElementById("nav-verdict").textContent; }, u);
  const dom = (pg, h) => pg.evaluate((h) => { document.getElementById("dom-input").value = h; document.getElementById("btn-sanitize").click(); return document.getElementById("dom-verdict").textContent; }, h);
  { const { pg, errs } = await mk(true);
    const mustBlock = ["http://example.com", "javascript:alert(1)", "https://[::1]/", "https://172.20.1.1/", "https://100.64.0.1/", "https://2130706433/", "https://127.1/", "https://evil.localhost/", "https://[fd00::1]/", "https://[::ffff:127.0.0.1]/", "dk://nonsense", "dk://perms", "file:///sdcard/x", "data:text/html,<script>1</script>"];
    for (const u of mustBlock) { const v = await gate(pg, u); ok(/^BLOCKED/.test(v), "gate blocks " + u + " → " + v.slice(0, 50)); }
    for (const u of ["https://example.com/a?b=1", "dk://files", "dk://termkit"]) { const v = await gate(pg, u); ok(/^PASS/.test(v), "gate passes " + u + " → " + v.slice(0, 50)); }
    ok(!/AF_UNIX/.test(await gate(pg, "dk://files")), "dk:// verdict no longer claims AF_UNIX verification");
    const hazards = ['<scr<script>ipt>alert(1)</scr</script>ipt>', '<a href=" jav&#x09;ascript:alert(1)">x</a>', '<img src=x onerror=alert(1)>', '<svg onload=alert(1)>', '<meta http-equiv="refresh" content="0;url=https://x">', '<iframe srcdoc="<script>1</script>"></iframe>', '<div style="background:url(javascript:alert(1))">', '<form action="javascript:1"><input></form>', '<base href="https://evil/">'];
    for (const h of hazards) ok(/^BLOCKED/.test(await dom(pg, h)), "dom flags " + h.slice(0, 38));
    ok(/^PASS/.test(await dom(pg, "<p>hello <b>world</b></p>")), "dom clean page passes");
    ok(!/clean page/i.test(await dom(pg, "<p>x</p>")), "dom PASS text no longer claims 'Clean page'");
    const after = await pg.evaluate((h) => { document.getElementById("dom-input").value = h; document.getElementById("btn-omni-fix").click(); return document.getElementById("dom-input").value; }, '<scr<script>ipt>alert(1)</scr</script>ipt><p onclick="x()" title=ok>hi</p>');
    ok(!/<scr|onclick/i.test(after) && /hi/.test(after), "omni-fix sanitizer removes nested-script bypass + handlers (" + after.replace(/\n/g, " ").slice(0, 60) + ")");
    ok(!/^BLOCKED/.test(await dom(pg, after)), "sanitized output re-scans clean");
    // navigation opens for real
    await pg.evaluate(() => { document.getElementById("ambient-url").value = "https://example.com/p"; document.getElementById("btn-ambient-go").click(); });
    ok((await pg.evaluate(() => window.__calls.filter((c) => c[0] === "browserOpen").length)) === 1, "go: https PASS calls browserOpen once");
    ok(/opened in the Homekeeper browser/.test(await pg.$eval("#ambient-status", (e) => e.textContent)) && await pg.$eval("#ambient-status", (e) => e.classList.contains("verdict-pass")), "go: verdict says opened + green");
    await pg.evaluate(() => { document.getElementById("ambient-url").value = "http://insecure.example/"; document.getElementById("btn-ambient-go").click(); });
    ok((await pg.evaluate(() => window.__calls.filter((c) => c[0] === "browserOpen").length)) === 1, "go: blocked URL never reaches browserOpen");
    await pg.evaluate(() => { window.__fail.browserOpen = "ERROR: no activity"; document.getElementById("ambient-url").value = "https://example.org/z"; document.getElementById("btn-ambient-go").click(); });
    ok(/NOT OPENED/.test(await pg.$eval("#ambient-status", (e) => e.textContent)) && await pg.$eval("#ambient-status", (e) => e.classList.contains("verdict-block")), "go: bridge error => NOT OPENED + red, no false PASS");
    ok(errs.length === 0, "live: no console errors " + errs.join("|"));
  }
  { const { pg, errs } = await mk(false);
    await pg.evaluate(() => { document.getElementById("ambient-url").value = "https://example.com/p"; document.getElementById("btn-ambient-go").click(); });
    ok(/NOT OPENED/.test(await pg.$eval("#ambient-status", (e) => e.textContent)), "no bridge: go => NOT OPENED, honest");
    ok(errs.length === 0, "absent: no console errors " + errs.join("|"));
  }
  console.log(`\n${pass} pass, ${fail} fail`); if (fail) console.log("FAILED:", bad.join(" | ")); await br.close(); process.exit(fail ? 1 : 0);
})();
