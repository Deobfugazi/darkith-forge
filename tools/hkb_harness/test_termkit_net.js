/* test_termkit_net.js — proves Termkit's cd, git, curl and wget reach the device.
 *
 * The question is the Operator's: does Termkit do this itself, or does it hand a
 * line to a shell that has no git in PATH and forget the directory?
 */
const { chromium } = require("playwright-core");

const PAGE = "/workspace/project/darkith-forge/app/src/main/assets/darkith-omega-termkit.html";

// Mirrors the real bridge contract: shellExecT answers "exit=<n>\n<out>",
// shellSetCwd moves the bridge cwd, netRun carries git and curl.
const BRIDGE = `
  window.__calls = [];
  window.__net = [];
  window.__cwd = "/sdcard";
  const LISTING = [
    { name: "app", isDirectory: true },
    { name: "build.sh", isDirectory: false },
    { name: "omega_gate.sh", isDirectory: false }
  ];
  window.darkith = {
    fileList: function (p) { window.__listPath = p; return JSON.stringify(LISTING); },
    fileStat: function (p) { return JSON.stringify({ name: "build.sh", size: 4096 }); },
    shellSetCwd: function (p) {
      window.__setCwd = (window.__setCwd || []).concat([p]);
      if (p.indexOf("/sdcard") !== 0) return "ERROR: not a directory: " + p;
      window.__cwd = p; return "OK cwd=" + p;
    },
    shellExecT: function (c, s) {
      window.__calls.push(c);
      if (/^ps /.test(c)) return "exit=0\\n  PID   RSS NAME\\n 1042 184000 HomekeeperLauncher\\n";
      return "exit=0\\nran: " + c + "\\n";
    },
    shellExec: function (c) { window.__calls.push(c); return "exit=0\\nran: " + c + "\\n"; },
    netRun: function (json) {
      const o = JSON.parse(json);
      window.__net.push(o);
      if (o.op === "token") {
        if (o.action === "set") return JSON.stringify({ ok: true, out: "saved" });
        if (o.action === "clear") return JSON.stringify({ ok: true, out: "cleared" });
        return JSON.stringify({ ok: true, out: "token: not set" });
      }
      if (o.op === "git") {
        if (o.sub === "clone") return JSON.stringify({ ok: true, out: "cloned " + o.repo + " -> " + o.dir });
        if (o.sub === "push") return JSON.stringify({ ok: true, out: "pushed abc1234: " + (o.message || "") });
        if (o.sub === "doctor") return JSON.stringify({ ok: true, out: "network: online" });
        return JSON.stringify({ ok: true, out: "git " + o.sub + " at " + o.dir });
      }
      if (o.op === "curl") {
        if (o.saveTo) return JSON.stringify({ ok: true, status: 200, bytes: 1234, saved: o.saveTo });
        return JSON.stringify({ ok: true, status: 200, text: "BODY" });
      }
      return JSON.stringify({ ok: false, err: "unknown op" });
    }
  };
`;

let pass = 0, fail = 0;
const ok = (c, n, extra) => {
  if (c) pass++; else fail++;
  console.log((c ? "PASS " : "FAIL ") + n + (c || !extra ? "" : "\n     " + extra));
};

(async () => {
  const br = await chromium.launch({
    executablePath: process.env.CHROME || "/usr/bin/chromium",
    args: ["--no-sandbox", "--disable-dev-shm-usage"]
  });
  const pg = await (await br.newContext({ viewport: { width: 390, height: 844 } })).newPage();
  const errs = [];
  pg.on("pageerror", (e) => errs.push(String(e)));
  await pg.addInitScript(BRIDGE);
  await pg.goto("file://" + PAGE);
  await pg.waitForTimeout(800);

  const run = async (cmd) => {
    await pg.fill("#term-input", cmd);
    await pg.press("#term-input", "Enter");
    await pg.waitForTimeout(320);
    return pg.evaluate(() => ({
      lines: [...document.querySelectorAll(".tk-line")].map((e) => e.textContent),
      net: window.__net.slice(),
      calls: window.__calls.slice(),
      cwd: window.__cwd,
      setCwd: window.__setCwd || [],
      listPath: window.__listPath || null
    }));
  };
  const clearNet = () => pg.evaluate(() => { window.__net.length = 0; window.__calls.length = 0; });
  const tail = (r, n) => r.lines.slice(-(n || 6)).join(" / ");

  /* ---- cd is page state, not a shell process ---- */
  let r = await run("cd /sdcard/Darkith/repos/darkith-forge");
  ok(r.cwd === "/sdcard/Darkith/repos/darkith-forge", "cd moves the bridge cwd", JSON.stringify(r.cwd));
  ok(!r.calls.some((c) => /^cd /.test(c)), "cd is never sent to the shell", JSON.stringify(r.calls));

  r = await run("pwd");
  ok(/\/sdcard\/Darkith\/repos\/darkith-forge/.test(tail(r, 2)), "pwd reports the real cwd", tail(r, 2));

  r = await run("cd ..");
  ok(r.cwd === "/sdcard/Darkith/repos", "cd .. pops one level", r.cwd);

  r = await run("cd /data/local/tmp");
  ok(/not a directory/.test(tail(r, 2)) && r.cwd === "/sdcard/Darkith/repos",
    "cd outside /sdcard is refused and the cwd does not move", tail(r, 2) + " cwd=" + r.cwd);

  /* ---- SPI-8: ~ is the SD card, not the app's private filesDir ---- */
  r = await run("cd ~");
  ok(r.cwd === "/sdcard/Darkith", "cd ~ lands on the SD card (SPI-8), not filesDir", r.cwd);

  r = await run("cd ~/repos/darkith-forge");
  ok(r.cwd === "/sdcard/Darkith/repos/darkith-forge", "cd ~/sub expands against the SD card", r.cwd);

  await clearNet();
  r = await run("wget ~/x.bundle https://example.com/x.bundle");
  ok(!r.net.length, "wget refuses a second positional instead of silently dropping it", JSON.stringify(r.net));

  await clearNet();
  r = await run("wget -O ~/x.bundle https://example.com/x.bundle");
  ok(r.net[0] && r.net[0].saveTo === "/sdcard/Darkith/x.bundle", "wget -O expands ~ against the SD card", JSON.stringify(r.net[0] && r.net[0].saveTo));

  /* ---- ls is the device's listing, not a fixed string ---- */
  await run("cd /sdcard/Darkith");
  r = await run("ls");
  ok(r.listPath === "/sdcard/Darkith", "ls asks the bridge for the cwd", String(r.listPath));
  ok(/app\//.test(tail(r, 2)) && /build\.sh/.test(tail(r, 2)), "ls prints the real entries, directories marked", tail(r, 2));
  ok(!/evidence_ledger\.json/.test(tail(r, 2)), "ls no longer prints the old hardcoded listing", tail(r, 2));

  /* ---- git goes to netRun, never to the shell ---- */
  await clearNet();
  r = await run("git clone Deobfugazi/darkith-forge");
  ok(r.net.length === 1 && r.net[0].op === "git" && r.net[0].sub === "clone", "git clone reaches netRun", JSON.stringify(r.net));
  ok(r.net[0] && r.net[0].dir === "/sdcard/Darkith/repos/darkith-forge", "git clone defaults under /sdcard/Darkith/repos", JSON.stringify(r.net[0] && r.net[0].dir));
  ok(!r.calls.some((c) => /^git /.test(c)), "git is never handed to the shell (no git binary in PATH)", JSON.stringify(r.calls));

  await clearNet();
  r = await run("git clone https://github.com/o/r.git@dev mydir");
  ok(r.net[0] && r.net[0].repo === "o/r" && r.net[0].branch === "dev", "git clone parses URL and branch", JSON.stringify(r.net[0]));

  await clearNet();
  await run("cd /sdcard/Darkith/repos/darkith-forge");
  r = await run("git push -m 'from phone'");
  ok(r.net[0] && r.net[0].sub === "push" && r.net[0].message === "from phone", "git push passes the message", JSON.stringify(r.net[0]));
  ok(r.net[0] && r.net[0].dir === "/sdcard/Darkith/repos/darkith-forge", "git push uses the tracked cwd", JSON.stringify(r.net[0] && r.net[0].dir));

  await clearNet();
  r = await run("git token set ghp_example_token_value");
  ok(r.net[0] && r.net[0].action === "set", "git token set reaches the bridge vault", JSON.stringify(r.net[0]));
  ok(!r.lines.join(" ").includes("ghp_example_token_value"), "the token is never echoed to the screen", tail(r, 4));

  await clearNet();
  r = await run("git doctor");
  ok(r.net[0] && r.net[0].sub === "doctor", "git doctor reaches netRun", JSON.stringify(r.net));

  /* ---- curl and wget ---- */
  await clearNet();
  r = await run("curl https://example.com/");
  ok(r.net[0] && r.net[0].op === "curl" && /BODY/.test(tail(r, 2)), "curl prints the response body", tail(r, 2));
  ok(!r.calls.some((c) => /^curl /.test(c)), "curl is never handed to the shell", JSON.stringify(r.calls));

  await clearNet();
  r = await run("wget https://example.com/darkith-apps.bundle");
  ok(r.net[0] && r.net[0].saveTo === "/sdcard/Darkith/repos/darkith-forge/darkith-apps.bundle",
    "wget saves under the cwd", JSON.stringify(r.net[0] && r.net[0].saveTo));
  ok(/saved 1234 bytes/.test(tail(r, 2)), "wget reports the saved size", tail(r, 2));

  await clearNet();
  r = await run("curl -o /data/local/tmp/x https://example.com/x");
  ok(r.net.length === 0 && /under \/sdcard/.test(tail(r, 2)), "curl -o outside /sdcard is refused before the bridge", tail(r, 2));

  /* ---- the shell still works for everything else ---- */
  await clearNet();
  r = await run("uname -a");
  ok(r.calls.some((c) => /^uname -a$/.test(c)), "ordinary commands still go to the shell", JSON.stringify(r.calls));

  ok(errs.length === 0, "no page errors", errs.join(" | "));

  await br.close();
  console.log("\nRESULT: " + pass + "/" + (pass + fail) + (fail ? " — FAILURES" : " PASS"));
  process.exit(fail ? 1 : 0);
})();
