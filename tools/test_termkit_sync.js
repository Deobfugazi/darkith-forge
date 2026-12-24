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
    window.__written = {};
    window.__repoExists = ${Boolean(opts.repoExists)};
    window.__shaOnDisk = ${JSON.stringify(opts.shaOnDisk || GOOD_SHA)};
    window.__shaSidecar = ${JSON.stringify(opts.shaSidecar !== undefined ? opts.shaSidecar : GOOD_SHA)};
    window.__hasNetRun = ${opts.hasNetRun !== false};
    const B = {
      fileRead: function (p) {
        if (Object.prototype.hasOwnProperty.call(window.__written, p)) return window.__written[p];
        return "ERROR: missing " + p;
      },
      fileWrite: function (p, content) {
        window.__written[p] = String(content);
        return "OK";
      },
      fileList: function (p) {
        return JSON.stringify(Object.keys(window.__written).filter((k) => k.startsWith(p)).map((k) => ({ name: k.split("/").pop(), type: "file", bytes: window.__written[k].length })));
      },
      shellExecT: function (c) {
        window.__sh.push(c);
        if (c.indexOf("printf") >= 0 && c.indexOf("$HOME") >= 0) return "exit=0\\n/sdcard/Darkith\\n";
        if (c.indexOf(".darkith-git.json") >= 0) return window.__repoExists ? "exit=0\\n" : "exit=1\\n";
        if (c.indexOf("sha256sum") >= 0) {
          if (window.__shaOnDisk === "MISSING") return "exit=127\\n";
          return "exit=0\\n" + window.__shaOnDisk + "  /sdcard/Download/Homekeeper_OMEGA.apk\\n";
        }
        return "exit=0\\nok: " + c.split("\\n").filter(Boolean).slice(-3, -2).join(" ") + "\\n";
      },
      shellExec: function (c) { return B.shellExecT(c); },
      installApkNative: function (p) {
        window.__installed.push(p);
        return "installer opened for " + p;
      }
    };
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
            return JSON.stringify({ ok: true, status: 200, text: JSON.stringify({
              assets: [{ name: "Homekeeper_OMEGA.apk", size: 36258068, updated_at: "2026-12-23T17:21:06Z" }]
            })});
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
    ok(st.net.some((x) => x.saveTo === "/sdcard/Download/Homekeeper_OMEGA.apk"),
      "sync btn: streams APK to /sdcard/Download/Homekeeper_OMEGA.apk");
    ok(/sha256\s*:\s*PASS/i.test(out), "sync btn: verifies SHA-256 PASS", out.slice(-300));
    ok(st.inst.length === 1 && st.inst[0] === "/sdcard/Download/Homekeeper_OMEGA.apk",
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

    /* 7b. bench install + bench run writes exact darkith_adversarial_omega.sh to Download */
    await pg.evaluate(() => { window.__sh.length = 0; });
    await run(pg, "bench run");
    const expectedBench = fs.readFileSync(path.resolve("tools/bench/darkith_adversarial_omega.sh"), "utf8");
    const benchState = await pg.evaluate(() => ({ written: window.__written, sh: window.__sh.slice() }));
    const wOmega = benchState.written["/sdcard/Download/darkith_adversarial_omega.sh"];
    const wAlias = benchState.written["/sdcard/Download/darkith_adversarial.sh"];
    ok(wOmega === expectedBench && wAlias === expectedBench,
      "bench run: writes byte-identical darkith_adversarial_omega.sh to both Download targets",
      "omega=" + (wOmega ? wOmega.length : 0) + " alias=" + (wAlias ? wAlias.length : 0) + " expect=" + expectedBench.length);
    ok(benchState.sh.some((c) => c.indexOf("sh /sdcard/Download/darkith_adversarial_omega.sh") >= 0),
      "bench run: executes /sdcard/Download/darkith_adversarial_omega.sh via /system/bin/sh",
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

  console.log(`\nRESULT: ${pass}/${pass + fail}` + (fail ? ` FAIL (${fail})` : " PASS"));
  await br.close();
  process.exit(fail ? 1 : 0);
})();
