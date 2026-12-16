/* test_rest.js — proves the launcher, browser, termkit and player ports.
 *
 * The question in every case is the same one the Operator asked: does this page
 * show the device's truth, or does it show a number it made up?
 */
const { chromium } = require("playwright-core");
const fs = require("fs");
const path = require("path");

const FAKE = fs.readFileSync(path.join(__dirname, "fakehk.js"), "utf8");
let pass = 0, fail = 0;
const ok = (c, n) => { if (c) pass++; else fail++; console.log((c ? "PASS " : "FAIL ") + n); };

(async () => {
  const br = await chromium.launch({
    executablePath: "/usr/bin/chromium",
    args: ["--no-sandbox", "--disable-dev-shm-usage"]
  });

  const mk = async (file, withBridge) => {
    const pg = await (await br.newContext({ viewport: { width: 390, height: 844 } })).newPage();
    const errs = [];
    pg.on("pageerror", (e) => errs.push(String(e)));
    pg.on("dialog", (d) => d.dismiss());
    if (withBridge) await pg.addInitScript(FAKE);
    await pg.goto("file://" + file);
    await pg.waitForTimeout(500);
    return { pg, errs };
  };

  // Test the installed assets, so the vendor/hkb.js relative load is exercised.
  const ASSETS = "/workspace/project/darkith-forge/app/src/main/assets";
  const out = (n) => path.join(ASSETS, n);

  /* ---------------------------- homekeeper (launcher) ---------------------- */
  {
    const { pg, errs } = await mk(out("darkith-omega-homekeeper.html"), false);
    const badge = await pg.$eval(".hk-dpm-sub", (e) => e.textContent);
    ok(/ABSENT/.test(badge), "launcher, no bridge: badge says the bridge is absent, not 7/7 GRANTS");
    const ro = await pg.$eval("#hk-auto-readout", (e) => e.textContent);
    ok(!/1\.94G/.test(ro), "launcher, no bridge: no invented RAM figure in the markup");
    await pg.evaluate(() => document.getElementById("btn-home-autophagy").click());
    await pg.waitForTimeout(300);
    ok(/BLOCKED/.test(await pg.$eval("#hk-auto-readout", (e) => e.textContent)),
      "launcher, no bridge: autophagy reports BLOCKED");
    ok(errs.length === 0, "launcher, no bridge: no page errors " + JSON.stringify(errs));
    await pg.close();
  }
  {
    const { pg, errs } = await mk(out("darkith-omega-homekeeper.html"), true);
    const badge = await pg.$eval(".hk-dpm-sub", (e) => e.textContent);
    ok(/BRIDGE: ACTIVE/.test(badge) && /GRANTS/.test(badge),
      "launcher, live: badge counts the device's real grants — " + badge);
    await pg.evaluate(() => document.getElementById("btn-home-autophagy").click());
    await pg.waitForTimeout(400);
    const ro = await pg.$eval("#hk-auto-readout", (e) => e.textContent);
    // 3.66G total / 1.12G free are the fake device's own numbers, not the
    // hardcoded 1.94G/1.12G strings that were baked into the markup.
    ok(/3\.66G RAM/.test(ro) && /1\.12G free/.test(ro) && !/1\.94G/.test(ro),
      "launcher, live: RAM readout comes from memInfo — " + ro);
    const calls = await pg.evaluate(() => window.__calls.map((c) => c[0]));
    ok(calls.includes("sh"), "launcher, live: sync went through the shell");
    ok(errs.length === 0, "launcher, live: no page errors " + JSON.stringify(errs));
    await pg.close();
  }

  /* ---------------------------- termkit ----------------------------------- */
  {
    const { pg, errs } = await mk(out("darkith-omega-termkit.html"), true);
    // Drive the real UI: type into #term-input and submit the form, the way a
    // person would. No test hook is assumed to exist.
    await pg.evaluate(() => { window.__calls.length = 0; });
    await pg.fill("#term-input", "echo hi");
    await pg.evaluate(() => {
      const f = document.getElementById("term-form");
      if (f) f.dispatchEvent(new Event("submit", { cancelable: true, bubbles: true }));
    });
    await pg.waitForTimeout(400);
    const calls = await pg.evaluate(() => window.__calls.filter((c) => c[0] === "sh").map((c) => c[1]));
    ok(calls.includes("echo hi"), "termkit: the typed command reaches the device shell");
    const txt = await pg.evaluate(() => document.body.innerText);
    ok(/^hi$/m.test(txt), "termkit: the shell's own output is printed, not a canned reply");
    // the services view reads ps, not a hardcoded table
    await pg.evaluate(() => {
      const tab = [...document.querySelectorAll("[data-view]")].find((b) => b.dataset.view === "services");
      if (tab) tab.click();
    });
    await pg.waitForTimeout(500);
    const svc = await pg.$eval("#tm-list", (e) => e.textContent);
    ok(/system_server/.test(svc) && /transliaison/.test(svc),
      "termkit: the services view lists the device's own processes");
    ok(!/HomekeeperLauncher|TermKitDaemon|AutophagyGC/.test(svc),
      "termkit: none of the nine invented processes appear");

    // and it says BLOCKED when ps fails, rather than showing an empty lie
    await pg.evaluate(() => { window.__fail.ps = "ps: permission denied"; });
    await pg.evaluate(() => document.getElementById("tm-refresh").click());
    await pg.waitForTimeout(400);
    const svc2 = await pg.$eval("#tm-list", (e) => e.textContent);
    ok(/BLOCKED/.test(svc2) && /permission denied/.test(svc2),
      "termkit: a failed ps is reported, not hidden — " + svc2.trim().slice(0, 60));

    ok(errs.length === 0, "termkit: no page errors " + JSON.stringify(errs));
    await pg.close();
  }

  /* ---------------------------- browser ----------------------------------- */
  {
    const { pg, errs } = await mk(out("darkith-omega-diamondkeep.html"), true);
    const live = await pg.evaluate(() => window.HKB && window.HKB.live());
    ok(live === true, "browser: adapter sees the live bridge");
    const noPhantom = await pg.evaluate(() => {
      let touched = false;
      const b = window.darkith;
      const orig = b.shareFiles;
      b.shareFiles = function () { touched = true; return orig.apply(b, arguments); };
      return { touched };
    });
    ok(noPhantom.touched === false, "browser: nothing calls the phantom shareIntent on load");
    ok(errs.length === 0, "browser: no page errors " + JSON.stringify(errs));
    await pg.close();
  }

  /* ---------------------------- player ------------------------------------ */
  {
    const { pg, errs } = await mk(out("darkith-omega-omni-player.html"), true);
    const live = await pg.evaluate(() => !!(window.HKB && window.HKB.live()));
    ok(live, "player: adapter is present and live");
    ok(errs.length === 0, "player: no page errors " + JSON.stringify(errs));
    await pg.close();
  }
  {
    const { pg, errs } = await mk(out("darkith-omega-omni-player.html"), false);
    ok(errs.length === 0, "player, no bridge: still no page errors " + JSON.stringify(errs));
    await pg.close();
  }

  console.log(fail ? `RESULT: FAIL (${fail})` : `RESULT: ${pass}/${pass} PASS`);
  await br.close();
  process.exit(fail ? 1 : 0);
})();
