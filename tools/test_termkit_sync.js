/* test_termkit_sync.js — End-to-end UI + adversarial harness for TermKit's
 * one-tap CI/CD APK Sync button, `sync` command (--check, --repo, --no-install),
 * SHA-256 tamper refusal, multi-line paste fix, and HKNav route-files handoff.
 */
const fs = require("fs");
const path = require("path");
const { chromium } = require("playwright");

const DEFAULT_CHROME = "/ms-playwright/chromium_headless_shell-1247/chrome-headless-shell-linux64/chrome-headless-shell";
const CHROME = process.env.CHROME || (fs.existsSync(DEFAULT_CHROME) ? DEFAULT_CHROME : undefined);
const PAGE = path.resolve(process.argv[2] || "app/src/main/assets/darkith-omega-termkit.html");

const GOOD_SHA = "64ffd06aeb156e765ab5d877b13ce7060352bd0730f30420640fe91ecf6fb94a";
const BAD_SHA  = "0000000000000000000000000000000000000000000000000000000000000000";

let pass = 0, fail = 0;
function ok(cond, name, extra) {
  if (cond) {
    pass++;
    console.log("PASS " + name);
  } else {
    fail++;
    console.log("FAIL " + name + (extra ? " -> " + extra : ""));
  }
}

function makeBridgeScript(opts = {}) {
  return `
    window.__net = [];
    window.__sh = [];
    window.__installed = [];
    window.__notifs = [];
    window.__modals = [];
    window.__domAlerts = 0;
    window.__existing = ${JSON.stringify(opts.existing || "")};
    window.__written = {};
    window.__mtimes = {};
    window.__brokenScripts = {};
    window.__deleted = [];
    window.__repoExists = ${Boolean(opts.repoExists)};
    window.__shaOnDisk = ${JSON.stringify(opts.shaOnDisk || GOOD_SHA)};
    window.__shaSidecar = ${JSON.stringify(opts.shaSidecar !== undefined ? opts.shaSidecar : GOOD_SHA)};
    window.__hasNetRun = ${opts.hasNetRun !== false};
    window.__hasAlert = ${opts.hasAlert !== false};
    window.__release404 = ${Boolean(opts.release404)};
    const B = {
      fileRead: function (p) {
        if (Object.prototype.hasOwnProperty.call(window.__written, p)) return window.__written[p];
        return "ERROR: missing " + p;
      },
      fileWrite: function (p, content) {
        window.__written[p] = String(content);
        if (!Object.prototype.hasOwnProperty.call(window.__mtimes, p)) {
          window.__mtimes[p] = Date.now();
        }
        return "OK";
      },
      fileDelete: function (p) {
        if (Object.prototype.hasOwnProperty.call(window.__written, p)) {
          delete window.__written[p];
          window.__deleted.push(p);
          return "OK";
        }
        return "ERROR: missing " + p;
      },
      fileDirs: function () { return "OK"; },
      fileStat: function (p) {
        if (Object.prototype.hasOwnProperty.call(window.__written, p)) {
          return JSON.stringify({
            name: p.split("/").pop(),
            path: p,
            type: "file",
            bytes: String(window.__written[p]).length,
            mtime: Number(window.__mtimes[p] || 0)
          });
        }
        return "ERROR: not found";
      },
      fileList: function (p) {
        return JSON.stringify(Object.keys(window.__written).filter((k) => k.startsWith(p)).map((k) => ({ name: k.split("/").pop(), type: "file", bytes: window.__written[k].length })));
      },
      shellExecT: function (c) {
        window.__sh.push(c);
        if (c.indexOf("sh -n ") >= 0) {
          const mm = /sh -n '([^']+)'/.exec(c);
          const sp = mm ? mm[1] : "";
          if (window.__brokenScripts[sp] || /SYNTAX_BROKEN/.test(window.__written[sp] || "")) {
            return "exit=2\\nsyntax error near unexpected token\\n";
          }
          return "exit=0\\n";
        }
        if (c.indexOf("printf") >= 0 && c.indexOf("$HOME") >= 0) return "exit=0\\n/sdcard/Darkith\\n";
        if (c.indexOf(".darkith-git.json") >= 0) return window.__repoExists ? "exit=0\\n" : "exit=1\\n";
        if (c.indexOf("grep -F") >= 0 && c.indexOf("ls ") >= 0) return "exit=0\\n" + window.__existing;
        if (c.indexOf("sha256sum") >= 0) {
          if (window.__shaOnDisk === "MISSING") return "exit=127\\n";
          return "exit=0\\n" + window.__shaOnDisk + "  /sdcard/Download/Homekeeper_OMEGA.apk\\n";
        }
        return "exit=0\\nok: " + c.split("\\n").filter(Boolean).slice(-3, -2).join(" ") + "\\n";
      },
      shellExec: function (c) { return B.shellExecT(c); },
      notifPost: function (t, b) { window.__notifs.push([t, b]); return "OK"; },
      installApkNative: function (p) {
        window.__installed.push(p);
        return "installer opened for " + p;
      }
    };
    if (window.__hasAlert) {
      window.alert = {
        raise: function (sev, cls, title, body, optsCsv) {
          window.__modals.push({ sev, cls, title, body, optsCsv });
          return "ALLOW";
        },
        version: function () { return "alert-bridge-1"; }
      };
    } else {
      window.alert = function () { window.__domAlerts++; };
    }
    if (window.__hasNetRun) {
      B.netRun = function (json) {
        const o = JSON.parse(json);
        window.__net.push(o);
        if (o.op === "git") {
          return JSON.stringify({ ok: true, out: "git " + o.sub + " ok -> " + o.dir });
        }
        if (o.op === "curl") {
          if (o.url.indexOf("/commits/main") >= 0) {
            return JSON.stringify({ ok: true, status: 200, text: JSON.stringify({
              sha: "11582e7abcdef0123456789",
              commit: { committer: { date: "2026-12-23T17:59:56Z" }, message: "docs: update live state" }
            })});
          }
          if (o.url.indexOf("/releases/tags/apk-latest") >= 0) {
            if (window.__release404) return JSON.stringify({ ok: false, err: "HTTP 404 from github.com: <head><meta charset=\\"utf-8\\"><link rel=\\"dns-prefetch\\" href=\\"//x\\"></head>" });
            return JSON.stringify({ ok: true, status: 200, text: JSON.stringify({
              assets: [
                { name: "Homekeeper_OMEGA.apk", url: "https://api.github.com/repos/Deobfugazi/darkith-forge/releases/assets/101", size: 36258068, updated_at: "2026-12-23T17:21:06Z" },
                { name: "Homekeeper_OMEGA.apk.sha256", url: "https://api.github.com/repos/Deobfugazi/darkith-forge/releases/assets/102", size: 86, updated_at: "2026-12-23T17:21:06Z" }
              ]
            })});
          }
          if (o.url.indexOf("/releases/assets/102") >= 0 || o.url.endsWith(".sha256")) {
            if (!window.__shaSidecar) return JSON.stringify({ ok: false, status: 404, err: "not found" });
            return JSON.stringify({ ok: true, status: 200, text: window.__shaSidecar + "  Homekeeper_OMEGA.apk\\n" });
          }
          if (o.url.indexOf("/actions/runs") >= 0) {
            return JSON.stringify({ ok: true, status: 200, text: JSON.stringify({
              workflow_runs: [{ name: "build-apk", head_sha: "2fcd166", status: "completed", conclusion: "success", updated_at: "2026-12-23T17:21:10Z" }]
            })});
          }
          if (o.url.endsWith(".sha256")) {
            if (!window.__shaSidecar) return JSON.stringify({ ok: false, status: 404, err: "not found" });
            return JSON.stringify({ ok: true, status: 200, text: window.__shaSidecar + "  Homekeeper_OMEGA.apk\\n" });
          }
          if (o.saveTo) {
            return JSON.stringify({ ok: true, status: 200, bytes: 36258068, saved: o.saveTo });
          }
          return JSON.stringify({ ok: true, status: 200, text: "OK" });
        }
        return JSON.stringify({ ok: false, err: "unknown" });
      };
    }
    window.darkith = B;
  `;
}

(async () => {
  const br = await chromium.launch({
    executablePath: CHROME,
    args: ["--no-sandbox", "--disable-dev-shm-usage"]
  });

  async function openTerm(opts = {}) {
    const ctx = await br.newContext({ viewport: { width: 390, height: 844 } });
    const pg = await ctx.newPage();
    const errs = [];
    pg.on("pageerror", (e) => errs.push(String(e)));
    await pg.addInitScript(makeBridgeScript(opts));
    await pg.goto("file://" + PAGE);
    await pg.waitForTimeout(450);
    return { ctx, pg, errs };
  }

  const lines = (pg) => pg.$$eval(".tk-line", (els) => els.map((e) => e.textContent).join("\n"));
  const run = async (pg, cmd) => {
    await pg.fill("#term-input", cmd);
    await pg.press("#term-input", "Enter");
    await pg.waitForTimeout(600);
  };

  /* 1. One-tap Sync APK button: download + SHA-256 PASS + installApkNative */
  {
    const { ctx, pg, errs } = await openTerm();
    const btn = pg.locator("#btn-ci-sync");
    ok(await btn.count() === 1, "termkit: #btn-ci-sync button exists");
    await btn.click({ force: true });
    await pg.waitForTimeout(400);
    const out = await lines(pg);
    const st = await pg.evaluate(() => ({ net: window.__net, inst: window.__installed }));
    ok(st.net.some((x) => /^\/sdcard\/Download\/Homekeeper_OMEGA_\d{8}-\d{6}_64ffd06a\.apk$/.test(x.saveTo || "")),
      "sync btn: streams APK to a NEW dated file name (never the old fixed name)", JSON.stringify(st.net.map((x) => x.saveTo).filter(Boolean)));
    ok(!st.net.some((x) => x.saveTo === "/sdcard/Download/Homekeeper_OMEGA.apk"),
      "sync btn: never overwrites Homekeeper_OMEGA.apk");
    ok(/sha256\s*:\s*PASS/i.test(out), "sync btn: verifies SHA-256 PASS", out.slice(-300));
    ok(st.inst.length === 1 && /^\/sdcard\/Download\/Homekeeper_OMEGA_\d{8}-\d{6}_64ffd06a\.apk$/.test(st.inst[0]),
      "sync btn: calls installApkNative after verified SHA-256", JSON.stringify(st.inst));

    /* 2. sync --check */
    await run(pg, "sync --check");
    const out2 = await lines(pg);
    ok(/11582e7/.test(out2) && /36258068/.test(out2) && /build-apk.*2fcd166.*success/i.test(out2),
      "sync --check: displays live main commit, APK size, and build-apk status", out2.slice(-400));

    /* 3. sync --repo (clone when absent) */
    await pg.evaluate(() => { window.__net.length = 0; window.__repoExists = false; });
    await run(pg, "sync --repo");
    const g1 = await pg.evaluate(() => window.__net.find((x) => x.op === "git"));
    ok(g1 && g1.sub === "clone" && g1.repo === "Deobfugazi/darkith-forge",
      "sync --repo: clones when .darkith-git.json absent", JSON.stringify(g1));

    /* 4. sync --repo (pull when present) */
    await pg.evaluate(() => { window.__net.length = 0; window.__repoExists = true; });
    await run(pg, "sync --repo");
    const g2 = await pg.evaluate(() => window.__net.find((x) => x.op === "git"));
    ok(g2 && g2.sub === "pull", "sync --repo: pulls when .darkith-git.json exists", JSON.stringify(g2));

    /* 5. sync --no-install */
    await pg.evaluate(() => { window.__installed.length = 0; });
    await run(pg, "sync --no-install");
    const inst2 = await pg.evaluate(() => window.__installed.length);
    ok(inst2 === 0 && /--no-install/.test(await lines(pg)),
      "sync --no-install: downloads & verifies without opening installer");

    /* 6. Multi-line paste runs sequentially instead of collapsing into one broken command */
    await pg.evaluate(() => { window.__sh.length = 0; });
    await pg.evaluate(() => {
      const inp = document.getElementById("term-input");
      const dt = new DataTransfer();
      dt.setData("text/plain", "# comment line\ncd /sdcard/Download\n\necho hello_paste\n");
      inp.dispatchEvent(new ClipboardEvent("paste", { clipboardData: dt, bubbles: true, cancelable: true }));
    });
    await pg.waitForTimeout(450);
    const outPaste = await lines(pg);
    const shLog = await pg.evaluate(() => window.__sh.slice());
    ok(/paste 2 lines/.test(outPaste) && !shLog.some((c) => c.includes("cd /sdcard/Download echo hello_paste")),
      "paste: splits multi-line paste sequentially and skips comments", outPaste.slice(-300));

    /* 7. route-files + route-clinic context menu uses HKNav.go */
    const navRes = await pg.evaluate(() => {
      const captured = [];
      window.HKNav = { go: (k, q) => { captured.push({ k, q }); return "ok"; } };
      document.querySelector('[data-ctx="route-files"]').click();
      document.querySelector('[data-ctx="route-clinic"]').click();
      return captured;
    });
    ok(navRes.length === 2 && navRes[0].k === "files" && /path=/.test(navRes[0].q) && navRes[1].k === "clinic",
      "route-files & route-clinic: delegate cleanly to HKNav.go", JSON.stringify(navRes));

    /* 7b. bench install + bench run writes exact darkith_adversarial_omega.sh to /sdcard/Darkith/scripts */
    await pg.evaluate(() => { window.__sh.length = 0; });
    await run(pg, "bench run");
    const expectedBench = fs.readFileSync(path.resolve("tools/bench/darkith_adversarial_omega.sh"), "utf8");
    const benchState = await pg.evaluate(() => ({ written: window.__written, sh: window.__sh.slice() }));
    const wOmega = benchState.written["/sdcard/Darkith/scripts/darkith_adversarial_omega.sh"];
    const wDl = benchState.written["/sdcard/Download/darkith_adversarial_omega.sh"];
    const wDlAlias = benchState.written["/sdcard/Download/darkith_adversarial.sh"];
    ok(wOmega === expectedBench && !wDl && !wDlAlias,
      "bench run: writes byte-identical darkith_adversarial_omega.sh to /sdcard/Darkith/scripts (not Download)",
      "omega=" + (wOmega ? wOmega.length : 0) + " dl=" + Boolean(wDl) + " expect=" + expectedBench.length);
    ok(benchState.sh.some((c) => c.indexOf("sh '/sdcard/Darkith/scripts/darkith_adversarial_omega.sh'") >= 0 || c.indexOf("sh /sdcard/Darkith/scripts/darkith_adversarial_omega.sh") >= 0),
      "bench run: executes /sdcard/Darkith/scripts/darkith_adversarial_omega.sh via sh",
      JSON.stringify(benchState.sh));

    ok(errs.length === 0, "termkit live: zero page errors", JSON.stringify(errs));
    await ctx.close();
  }

  /* 8. Adversarial: tampered SHA-256 MUST refuse to open installer! */
  {
    const { ctx, pg, errs } = await openTerm({ shaOnDisk: BAD_SHA, shaSidecar: GOOD_SHA });
    await run(pg, "sync");
    const out = await lines(pg);
    const inst = await pg.evaluate(() => window.__installed.length);
    ok(/BLOCKED.*MISMATCH/i.test(out) && inst === 0,
      "tamper: SHA-256 mismatch prints BLOCKED and NEVER opens installer", JSON.stringify({ inst, tail: out.slice(-260) }));
    ok(errs.length === 0, "tamper: zero page errors", JSON.stringify(errs));
    await ctx.close();
  }

  /* 9. Adversarial: missing sha256sum reports SKIP honestly (never PASS) */
  {
    const { ctx, pg, errs } = await openTerm({ shaOnDisk: "MISSING", shaSidecar: GOOD_SHA });
    await run(pg, "sync --no-install");
    const out = await lines(pg);
    ok(/sha256\s*:\s*SKIP/i.test(out) && !/sha256\s*:\s*PASS/i.test(out),
      "missing sha256sum: reports SKIP honestly, never PASS", out.slice(-260));
    ok(errs.length === 0, "missing sha256sum: zero page errors", JSON.stringify(errs));
    await ctx.close();
  }

  /* 10. Adversarial: missing netRun reports BLOCKED (never PASS) */
  {
    const { ctx, pg, errs } = await openTerm({ hasNetRun: false });
    await run(pg, "sync");
    const out = await lines(pg);
    ok(/\[BLOCKED\]/.test(out) && !/PASS/.test(out),
      "absent netRun: sync reports BLOCKED, never PASS", out.slice(-260));
    ok(errs.length === 0, "absent netRun: zero page errors", JSON.stringify(errs));
    await ctx.close();
  }

  /* 11. Update watcher + native AlertBridge: ready -> ping & modal once; installed marker only after installer handoff */
  {
    const { ctx, pg, errs } = await openTerm();
    await pg.waitForTimeout(4600);
    const btnTxt = await pg.$eval("#btn-ci-sync", (e) => e.textContent);
    const banHidden = await pg.$eval("#tk-update-banner", (e) => e.hidden);
    const banState = await pg.$eval("#tk-update-banner", (e) => e.dataset.state);
    ok(/update ready/i.test(btnTxt), "watch: button shows 'update ready' when CI build differs from installed", btnTxt);
    ok(!banHidden && banState === "ready", "watch: contextual update banner appears with state=ready", `${banHidden}/${banState}`);
    let st = await pg.evaluate(() => ({ n: window.__notifs.slice(), m: window.__modals.slice() }));
    ok(st.n.length === 1 && /64ffd06a/.test(st.n[0][1]), "watch: exactly one notifPost for new build", JSON.stringify(st.n));
    ok(st.m.length === 1 && st.m[0].sev === "NOTICE" && st.m[0].cls === "update.ready" && /64ffd06a/.test(st.m[0].body),
      "watch: exactly one native AlertBridge NOTICE/update.ready dialog", JSON.stringify(st.m));
    await run(pg, "sync --watch");
    st = await pg.evaluate(() => ({ n: window.__notifs.length, m: window.__modals.length }));
    ok(st.n === 1 && st.m === 1, "watch: second check of same build does NOT ping or modal again", JSON.stringify(st));
    const w = await lines(pg);
    ok(/UPDATE READY/.test(w) && /no baseline/.test(w), "watch: says no baseline honestly, never claims current", w.slice(-320));
    ok(/main\s*:\s*11582e7/.test(w), "watch: reports main head", w.slice(-320));
    const dl0 = await pg.evaluate(() => window.__net.filter((x) => x.saveTo).length);
    ok(dl0 === 0, "watch: auto OFF downloads nothing", String(dl0));
    await run(pg, "sync");
    await run(pg, "sync --watch");
    const w2 = await lines(pg);
    ok(/up to date with the latest CI build/.test(w2), "watch: after verified install handoff build counts as installed", w2.slice(-320));
    ok(/Sync APK$/.test(await pg.$eval("#btn-ci-sync", (e) => e.textContent)), "watch: badge clears after install handoff");
    ok(await pg.$eval("#tk-update-banner", (e) => e.hidden), "watch: banner hides after install handoff");
    ok(errs.length === 0, "watch: zero page errors", JSON.stringify(errs));
    await ctx.close();
  }

  /* 12. --auto on: downloads + verifies under dated name, pings + native modal, never installs by itself */
  {
    const { ctx, pg, errs } = await openTerm();
    await pg.waitForTimeout(500);
    await run(pg, "sync --auto on");
    await pg.waitForTimeout(300);
    const st = await pg.evaluate(() => ({
      net: window.__net.filter((x) => x.saveTo).map((x) => x.saveTo),
      inst: window.__installed.length,
      nt: window.__notifs.map((x) => x[0]),
      ms: window.__modals.map((x) => x.sev + ":" + x.cls)
    }));
    ok(st.net.length === 1 && /Homekeeper_OMEGA_\d{8}-\d{6}_64ffd06a\.apk$/.test(st.net[0]),
      "auto: one verified download under dated name immediately on enable", JSON.stringify(st.net));
    ok(st.inst === 0, "auto: NEVER opens installer by itself", String(st.inst));
    ok(st.nt.some((t) => /downloaded/i.test(t)), "auto: notifPost reports verified download", JSON.stringify(st.nt));
    ok(st.ms.includes("NOTICE:update.downloaded"), "auto: native AlertBridge raises NOTICE/update.downloaded", JSON.stringify(st.ms));
    ok((await pg.$eval("#btn-upd-auto", (e) => e.getAttribute("aria-pressed"))) === "true", "auto: banner Auto chip synced ON");
    ok((await pg.$eval("#ctx-val-sync-auto", (e) => e.textContent)) === "ON", "auto: menu toggle synced ON");
    ok((await pg.$eval("#tk-update-banner", (e) => e.dataset.state)) === "verified", "auto: banner shows state=verified");
    await run(pg, "sync --auto off");
    ok(/OFF/.test(await lines(pg)) && (await pg.$eval("#ctx-val-sync-auto", (e) => e.textContent)) === "OFF", "auto: turns OFF across CLI & UI");
    ok(errs.length === 0, "auto: zero page errors", JSON.stringify(errs));
    await ctx.close();
  }

  /* 13. auto + tampered file: BLOCKED, CRITICAL native modal, installer untouched */
  {
    const { ctx, pg, errs } = await openTerm({ shaOnDisk: BAD_SHA, shaSidecar: GOOD_SHA });
    await pg.waitForTimeout(500);
    await run(pg, "sync --auto on");
    const st = await pg.evaluate(() => ({
      inst: window.__installed.length,
      nt: window.__notifs.map((x) => x.join(" | ")),
      ms: window.__modals.map((x) => x.sev + ":" + x.cls + ":" + x.body)
    }));
    ok(st.inst === 0 && st.nt.some((t) => /needs you/i.test(t) && /MISMATCH/.test(t)),
      "auto+tamper: BLOCKED notif, installer untouched", JSON.stringify(st.nt));
    ok(st.ms.some((x) => /^CRITICAL:update\.blocked:[\s\S]*MISMATCH/.test(x)),
      "auto+tamper: native AlertBridge raises CRITICAL/update.blocked", JSON.stringify(st.ms));
    ok((await pg.$eval("#tk-update-banner", (e) => e.dataset.state)) === "blocked",
      "auto+tamper: banner visibly marks blocked state");
    ok(errs.length === 0, "auto+tamper: zero page errors", JSON.stringify(errs));
    await ctx.close();
  }

  /* 14. Same build already on disk is reused, not downloaded again */
  {
    const { ctx, pg, errs } = await openTerm({ existing: "Homekeeper_OMEGA_20261228-221400_64ffd06a.apk\n" });
    await pg.waitForTimeout(500);
    await run(pg, "sync --no-install");
    const dls = await pg.evaluate(() => window.__net.filter((x) => x.saveTo).length);
    const o = await lines(pg);
    ok(dls === 0 && /same build already downloaded/.test(o),
      "reuse: existing dated build is re-hashed, not re-downloaded", o.slice(-300));
    ok(errs.length === 0, "reuse: zero page errors", JSON.stringify(errs));
    await ctx.close();
  }

  /* 15. --mark is the Operator's statement and clears banner */
  {
    const { ctx, pg, errs } = await openTerm();
    await pg.waitForTimeout(500);
    await run(pg, "sync --mark");
    ok(/your statement, not something I verified/.test(await lines(pg)), "mark: labelled as the Operator's statement");
    ok(await pg.$eval("#tk-update-banner", (e) => e.hidden), "mark: hides update banner");
    ok(errs.length === 0, "mark: zero page errors", JSON.stringify(errs));
    await ctx.close();
  }

  /* 16. Elevated One-Shot Menu toggles, persistence across reload, alert mute, dismiss & 360px layout */
  {
    const ctx = await br.newContext({ viewport: { width: 360, height: 800 } });
    const pg = await ctx.newPage();
    const errs = [];
    pg.on("pageerror", (e) => errs.push(String(e)));
    await pg.addInitScript(makeBridgeScript());
    await pg.goto("file://" + PAGE);
    await pg.waitForTimeout(500);
    await pg.click("#btn-ctx-open");
    await pg.waitForTimeout(150);
    await pg.click('[data-ctx="toggle-sync-alert"]');
    await pg.click('[data-ctx="toggle-sync-auto"]');
    await pg.waitForTimeout(300);
    const afterFlip = await pg.evaluate(() => ({
      autoVal: document.getElementById("ctx-val-sync-auto").textContent,
      alertVal: document.getElementById("ctx-val-sync-alert").textContent,
      modals: window.__modals.length
    }));
    ok(afterFlip.autoVal === "ON" && afterFlip.alertVal === "OFF",
      "menu toggles: flip Auto ON and Native Alerts OFF without closing menu", JSON.stringify(afterFlip));
    ok(afterFlip.modals === 0, "menu toggles: muted Native Alerts suppresses update.ready/downloaded modal", String(afterFlip.modals));
    await pg.reload();
    await pg.waitForTimeout(500);
    const persisted = await pg.evaluate(() => ({
      autoVal: document.getElementById("ctx-val-sync-auto").textContent,
      alertVal: document.getElementById("ctx-val-sync-alert").textContent
    }));
    ok(persisted.autoVal === "ON" && persisted.alertVal === "OFF",
      "menu toggles: Auto & Alert toggle state persists across reload", JSON.stringify(persisted));
    await run(pg, "sync --alert test");
    ok(/ALLOW/.test(await lines(pg)), "sync --alert test: probes native AlertBridge even when routine alerts muted");
    await pg.click("#btn-upd-dismiss");
    ok(await pg.$eval("#tk-update-banner", (e) => e.hidden), "banner dismiss: hides banner for current build");
    const layoutChk = await pg.evaluate(() => {
      const overflow = document.documentElement.scrollWidth - document.documentElement.clientWidth;
      const tabsW = document.querySelector("#tk-mode-bar .tk-tabs").getBoundingClientRect().width;
      return { overflow, tabsW };
    });
    ok(layoutChk.overflow <= 1 && layoutChk.tabsW >= 200, "layout 360x800: zero overflow and mode tabs stay visible", JSON.stringify(layoutChk));
    await pg.click("#btn-ctx-open");
    await pg.waitForTimeout(100);
    const minGrpH = await pg.evaluate(() => Math.min(...[...document.querySelectorAll(".ctx-group-btn")].map((e) => Math.round(e.getBoundingClientRect().height))));
    ok(minGrpH >= 32, "layout 360x800: context menu group headers never flex-squish", String(minGrpH));
    ok(errs.length === 0, "menu toggles: zero page errors", JSON.stringify(errs));
    await ctx.close();
  }

  /* 17. Absent native alert engine: honest report, NEVER calls blocking browser window.alert() */
  {
    const { ctx, pg, errs } = await openTerm({ hasAlert: false });
    await pg.waitForTimeout(500);
    await run(pg, "sync --alert test");
    await run(pg, "sync --watch");
    const o = await lines(pg);
    const domAlerts = await pg.evaluate(() => window.__domAlerts);
    ok(/no native alert engine on this build/.test(o) && domAlerts === 0,
      "absent AlertBridge: honest report, never calls blocking browser alert()", JSON.stringify({ domAlerts, tail: o.slice(-260) }));
    ok(errs.length === 0, "absent AlertBridge: zero page errors", JSON.stringify(errs));
    await ctx.close();
  }

  /* 18. Nested same-origin iframe mode: strictly verifies window.parent.alert.raise fallback */
  {
    const http = require("http");
    const htmlBytes = fs.readFileSync(PAGE);
    const srv = http.createServer((req, res) => {
      if (req.url === "/termkit.html") { res.writeHead(200, { "Content-Type": "text/html; charset=utf-8" }); res.end(htmlBytes); return; }
      res.writeHead(200, { "Content-Type": "text/html; charset=utf-8" });
      res.end(`<!doctype html><html><body><iframe id="tkf" src="/termkit.html" style="width:390px;height:844px;border:0"></iframe></body></html>`);
    });
    await new Promise((r) => srv.listen(0, "127.0.0.1", r));
    const port = srv.address().port;
    const ctx = await br.newContext({ viewport: { width: 390, height: 844 } });
    const pg = await ctx.newPage();
    const errs = [];
    pg.on("pageerror", (e) => errs.push(String(e)));
    await pg.addInitScript(() => {
      if (window === window.top) {
        window.__parentModals = [];
        window.alert = { raise: (sev, cls, title, body, opts) => { window.__parentModals.push({ sev, cls, title, body, opts }); return "ALLOW"; } };
        window.darkith = {
          netRun: () => JSON.stringify({ ok: false, err: "stub" }),
          shellExecT: () => "exit=0\n",
          shellExec: () => "exit=0\n"
        };
      }
    });
    await pg.goto(`http://127.0.0.1:${port}/`);
    await pg.waitForTimeout(600);
    const f = pg.frames().find((x) => x.url().includes("/termkit.html"));
    ok(!!f, "iframe fallback: child termkit frame loaded");
    if (f) {
      await f.evaluate(() => { window.alert = function () { window.__domAlerts = (window.__domAlerts || 0) + 1; }; });
      await f.fill("#term-input", "sync --alert test");
      await f.press("#term-input", "Enter");
      await pg.waitForTimeout(400);
      const pm = await pg.evaluate(() => window.__parentModals);
      const da = await f.evaluate(() => window.__domAlerts || 0);
      ok(pm.length === 1 && pm[0].sev === "NOTICE" && pm[0].cls === "update.test" && da === 0,
        "iframe fallback: reaches parent.alert.raise strictly with zero blocking DOM alerts", JSON.stringify({ pm, da }));
    }
    ok(errs.length === 0, "iframe fallback: zero page errors", JSON.stringify(errs));
    await ctx.close();
    await new Promise((r) => srv.close(r));
  }

  /* 19. Authenticated API asset URL (works on BOTH private and public GitHub repos) */
  {
    const { ctx, pg, errs } = await openTerm();
    await pg.waitForTimeout(500);
    await run(pg, "sync --no-install");
    const reqs = await pg.evaluate(() => window.__net.slice());
    const apkDl = reqs.find((x) => x.saveTo);
    const shaReq = reqs.find((x) => (x.url || "").indexOf("/releases/assets/102") >= 0);
    ok(apkDl && apkDl.url === "https://api.github.com/repos/Deobfugazi/darkith-forge/releases/assets/101" && apkDl.headers && apkDl.headers.Accept === "application/octet-stream",
      "api asset: downloads APK via REST API asset endpoint with Accept: application/octet-stream", JSON.stringify(apkDl));
    ok(shaReq && shaReq.headers && shaReq.headers.Accept === "application/octet-stream",
      "api asset: fetches sha256 sidecar via REST API asset endpoint", JSON.stringify(shaReq));
    ok(errs.length === 0, "api asset: zero page errors", JSON.stringify(errs));
    await ctx.close();
  }

  /* 20. HTML 404 scrubbing: NEVER dumps raw <head>/<meta> HTML into terminal */
  {
    const { ctx, pg, errs } = await openTerm({ release404: true, shaSidecar: "" });
    await pg.waitForTimeout(500);
    await run(pg, "sync --watch");
    const out = await lines(pg);
    ok(!/<head|<meta\s+charset|<link\s+rel=/i.test(out),
      "html 404: scrubs raw HTML tags from terminal output", out.slice(-300));
    ok(/HTML error page|private without token|sync --check/i.test(out),
      "html 404: explains private repo/missing release clearly", out.slice(-300));
    ok(errs.length === 0, "html 404: zero page errors", JSON.stringify(errs));
    await ctx.close();
  }

  /* 21. W3: go <name> picks newest copy, refuses broken sh -n without fallback, and rerun works */
  {
    const { ctx, pg, errs } = await openTerm();
    await pg.evaluate(() => {
      window.__written["/sdcard/Download/demo.sh"] = "echo old\n";
      window.__mtimes["/sdcard/Download/demo.sh"] = 1000;
      window.__written["/sdcard/Darkith/scripts/demo.sh"] = "echo newest\n";
      window.__mtimes["/sdcard/Darkith/scripts/demo.sh"] = 5000;
      window.__written["/sdcard/Download/broken.sh"] = "echo valid_older\n";
      window.__mtimes["/sdcard/Download/broken.sh"] = 1000;
      window.__written["/sdcard/Darkith/scripts/broken.sh"] = "SYNTAX_BROKEN\n";
      window.__mtimes["/sdcard/Darkith/scripts/broken.sh"] = 9000;
      window.__sh.length = 0;
    });
    await run(pg, "go demo arg1");
    let shExecs = await pg.evaluate(() => window.__sh.slice());
    ok(shExecs.some((c) => c.indexOf("sh '/sdcard/Darkith/scripts/demo.sh' 'arg1'") >= 0)
       && !shExecs.some((c) => c.indexOf("/sdcard/Download/demo.sh") >= 0 && c.indexOf("sh -n") < 0),
      "W3 go: picks newest copy by mtime (/sdcard/Darkith/scripts/demo.sh)", JSON.stringify(shExecs));

    await pg.evaluate(() => { window.__sh.length = 0; });
    await run(pg, "rerun");
    shExecs = await pg.evaluate(() => window.__sh.slice());
    ok(shExecs.some((c) => c.indexOf("sh '/sdcard/Darkith/scripts/demo.sh' 'arg1'") >= 0),
      "W3 rerun: re-executes last valid go script with args", JSON.stringify(shExecs));

    await pg.evaluate(() => { window.__sh.length = 0; });
    await run(pg, "go broken");
    const outBroken = await lines(pg);
    shExecs = await pg.evaluate(() => window.__sh.slice());
    ok(/\[BLOCKED\].*refused broken script/i.test(outBroken)
       && !shExecs.some((c) => c.indexOf("sh '/sdcard/Download/broken.sh'") >= 0)
       && !shExecs.some((c) => c.indexOf("sh '/sdcard/Darkith/scripts/broken.sh'") >= 0),
      "W3 go: refuses broken newest script (sh -n failed) without falling back to older copy", JSON.stringify(shExecs));
    ok(errs.length === 0, "W3 go/rerun: zero page errors", JSON.stringify(errs));
    await ctx.close();
  }

  /* 22. W3: clean lists only app-written files, asks once, and leaves untracked user files untouched */
  {
    const { ctx, pg, errs } = await openTerm();
    await pg.evaluate(() => {
      window.__written["/sdcard/Darkith/user_notes.txt"] = "user data do not delete";
      window.__mtimes["/sdcard/Darkith/user_notes.txt"] = 1234;
    });
    await run(pg, "bench install");
    await run(pg, "savelog");
    await run(pg, "clean");
    const previewOut = await lines(pg);
    const beforeConfirm = await pg.evaluate(() => ({
      hasBench: Boolean(window.__written["/sdcard/Darkith/scripts/darkith_adversarial_omega.sh"]),
      hasUser: Boolean(window.__written["/sdcard/Darkith/user_notes.txt"])
    }));
    ok(/Ask once/i.test(previewOut)
       && /\/sdcard\/Darkith\/scripts\/darkith_adversarial_omega\.sh/.test(previewOut)
       && !/user_notes\.txt/.test(previewOut)
       && beforeConfirm.hasBench && beforeConfirm.hasUser,
      "W3 clean: lists tracked app-written files, asks once, deletes nothing before confirmation", JSON.stringify(beforeConfirm));

    await run(pg, "clean --yes");
    const afterConfirm = await pg.evaluate(() => ({
      hasBench: Boolean(window.__written["/sdcard/Darkith/scripts/darkith_adversarial_omega.sh"]),
      hasUser: Boolean(window.__written["/sdcard/Darkith/user_notes.txt"]),
      deleted: window.__deleted.slice()
    }));
    ok(!afterConfirm.hasBench && afterConfirm.hasUser
       && afterConfirm.deleted.includes("/sdcard/Darkith/scripts/darkith_adversarial_omega.sh")
       && !afterConfirm.deleted.includes("/sdcard/Darkith/user_notes.txt"),
      "W3 clean --yes: removes ONLY app-written tracked files and keeps untracked user files", JSON.stringify(afterConfirm));

    const routed = await pg.evaluate(() => {
      window.__routed = [];
      window.route = (u) => { window.__routed.push(u); return { ok: true }; };
      const inp = document.getElementById("term-input");
      inp.value = "echo visit https://github.com/login";
      document.getElementById("term-form").dispatchEvent(new Event("submit", { cancelable: true, bubbles: true }));
      const lnk = [...document.querySelectorAll("a.tk-link")].find((a) => a.dataset.tkUrl === "https://github.com/login");
      if (lnk) lnk.click();
      return { found: Boolean(lnk), routed: window.__routed };
    });
    ok(routed.found && routed.routed[0] === "https://github.com/login",
      "W1/W3 linkifyNode: terminal URLs render clickable .tk-link and delegate to window.route", JSON.stringify(routed));
    ok(errs.length === 0, "W3 clean/link: zero page errors", JSON.stringify(errs));
    await ctx.close();
  }

  console.log(`\nRESULT: ${pass}/${pass + fail}` + (fail ? ` FAIL (${fail})` : " PASS"));
  await br.close();
  process.exit(fail ? 1 : 0);
})();
