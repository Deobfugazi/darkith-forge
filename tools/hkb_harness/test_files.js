/* test_files.js — proves the ported File Commander against the real contract.
 *
 * Every case asserts behaviour the Operator cares about: no invented files, no
 * PASS without the device showing the change, no fake archive entries, and no
 * shell injection through a filename.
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

  const mk = async (withBridge) => {
    const pg = await (await br.newContext({ viewport: { width: 390, height: 844 } })).newPage();
    const errs = [];
    pg.on("pageerror", (e) => errs.push(String(e)));
    pg.on("dialog", (d) => d.dismiss());
    if (withBridge) await pg.addInitScript(FAKE);
    await pg.goto("file://" + process.argv[2]);
    await pg.waitForTimeout(400);
    return { pg, errs };
  };

  const log = (pg) => pg.$eval("#exec-log", (e) => e.textContent);
  const names = (pg, side) => pg.$$eval(`#list-${side} .tc-row`, (els) => els.map((e) => e.dataset.file));
  // Selection toggles on click, so this makes the named row selected and no
  // other row selected — idempotent, the way a user would expect it.
  const sel = (pg, name) => pg.evaluate((n) => {
    const rows = [...document.querySelectorAll("#list-l .tc-row")];
    const target = rows.find((x) => x.dataset.file === n);
    if (!target) return false;
    rows.forEach((r) => {
      const isSel = r.classList.contains("is-selected");
      if (r === target ? !isSel : isSel) r.click();
    });
    return target.classList.contains("is-selected");
  }, name);
  const cmd = async (pg, c) => {
    await pg.evaluate((c) => document.querySelector(`[data-cmd="${c}"]`).click(), c);
    await pg.waitForTimeout(450);
  };

  /* ---- 1. no bridge: nothing may be invented and nothing may claim PASS ---- */
  {
    const { pg, errs } = await mk(false);
    const l = await names(pg, "l"), r = await names(pg, "r");
    ok(l.length === 0 && r.length === 0, "absent bridge: no invented files in either pane");
    ok(/BLOCKED/.test(await log(pg)), "absent bridge: banner says BLOCKED");
    ok(/BLOCKED/.test(await pg.$eval("#stats-l", (e) => e.textContent)), "absent bridge: pane says BLOCKED");
    await cmd(pg, "MKDIR");
    const m = await log(pg);
    ok(/BLOCKED/.test(m) && !/PASS/.test(m), "absent bridge: an operation reports BLOCKED, never PASS");
    ok(errs.length === 0, "absent bridge: no page errors " + JSON.stringify(errs));
    await pg.close();
  }

  /* ---- 2. live bridge: real behaviour, verified ---- */
  {
    const { pg, errs } = await mk(true);
    const l = await names(pg, "l");
    ok(l.includes("notes.txt") && l.includes("apps") && !l.includes("homekeeper.html"),
      "live: pane shows the device's real entries only");
    ok((await pg.evaluate(() => window.__pwn)) === undefined &&
       (await pg.$$eval("#list-l img", (e) => e.length)) === 0,
      "live: a filename containing HTML is shown as text, not executed");

    await cmd(pg, "MKDIR");
    ok(/MKDIR \[PASS\]/.test(await log(pg)) && (await names(pg, "l")).some((n) => /^omega_/.test(n)),
      "mkdir: real directory created and listed");

    // copy a file into the other pane
    await sel(pg, "notes.txt");
    await cmd(pg, "COPY");
    ok(/COPY \[PASS 1\/1\]/.test(await log(pg)) && (await names(pg, "r")).includes("notes.txt"),
      "copy: file copied and visible in the other pane");

    // copying onto an existing name must be refused, never silently overwritten
    await sel(pg, "notes.txt");
    await cmd(pg, "COPY");
    ok(/already exists/.test(await log(pg)) && /FAILED/.test(await log(pg)),
      "copy: existing destination is refused, never overwritten");

    // a folder cannot go through fileCopy; it must use cp -r with quoted paths
    await pg.evaluate(() => { window.__calls.length = 0; });
    await sel(pg, "apps");
    await cmd(pg, "COPY");
    const calls = await pg.evaluate(() => window.__calls.filter((c) => c[0] === "sh").map((c) => c[1]));
    ok(calls.some((c) => c === "cp -r '/sdcard/Darkith/apps' '/sdcard/Download/apps'") &&
       (await names(pg, "r")).includes("apps"),
      "copy: folder goes through cp -r with quoted paths");

    // an honest failure is reported with its reason
    await pg.evaluate(() => { window.__fail.copy = "boom"; });
    await sel(pg, "run.sh");
    await cmd(pg, "COPY");
    const f = await log(pg);
    ok(/FAILED/.test(f) && /boom/.test(f) && !/PASS/.test(f),
      "copy: a bridge error is reported as FAILED with its reason");
    await pg.evaluate(() => { delete window.__fail.copy; });

    // move falls back to mv when renameTo fails, and is verified by re-listing
    await pg.evaluate(() => { window.__fail.move = true; window.__calls.length = 0; });
    await sel(pg, "run.sh");
    await cmd(pg, "MOVE");
    const c2 = await pg.evaluate(() => window.__calls.map((c) => c[0] + ":" + (c[1] || "")));
    ok(c2.some((c) => c.startsWith("sh:mv ")) && /MOVE \[PASS 1\/1\]/.test(await log(pg)) &&
       !(await names(pg, "l")).includes("run.sh") && (await names(pg, "r")).includes("run.sh"),
      "move: falls back to mv when rename fails, and the result is verified by re-listing");
    await pg.evaluate(() => { delete window.__fail.move; });

    // delete must arm first, then remove
    await sel(pg, "notes.txt");
    await cmd(pg, "DELETE");
    ok(/armed/.test(await log(pg)) && (await names(pg, "l")).includes("notes.txt"),
      "delete: first press only arms, nothing is removed");
    await cmd(pg, "DELETE");
    ok(!(await names(pg, "l")).includes("notes.txt"), "delete: second press removes it");

    // an unreadable file must never open an empty editor
    await pg.evaluate(() => { window.__calls.length = 0; });
    await sel(pg, "x.bin");
    await cmd(pg, "EDIT_SRC");
    ok(/not opened/.test(await log(pg)) &&
       (await pg.$eval("#dlg-editor", (e) => getComputedStyle(e).display)) === "none" &&
       !(await pg.evaluate(() => window.__calls.some((c) => c[0] === "fileWrite"))),
      "edit: an unreadable file never opens the editor, so it cannot be overwritten with empty text");

    // a readable file opens with its real content and saves only when read back
    await sel(pg, "a'b.sh");
    await cmd(pg, "EDIT_SRC");
    ok((await pg.$eval("#dlg-editor", (e) => e.value)) === "echo q\n",
      "edit: editor shows the file's real content");
    await pg.fill("#dlg-editor", "echo changed\n");
    await pg.evaluate(() => document.getElementById("btn-save-src").click());
    await pg.waitForTimeout(400);
    ok(/SAVED, read back identical/.test(await log(pg)) &&
       (await pg.evaluate(() => window.__fs["/sdcard/Darkith/a'b.sh"].content)) === "echo changed\n",
      "edit: save writes and verifies by reading back");

    // a quote in the filename must be shell-quoted, not executed
    await pg.evaluate(() => { window.__calls.length = 0; });
    await sel(pg, "a'b.sh");
    await cmd(pg, "EXEC");
    const c3 = await pg.evaluate(() => window.__calls.filter((c) => c[0] === "sh").map((c) => c[1]));
    ok(c3.some((c) => c === "sh '/sdcard/Darkith/a'\\''b.sh'") && /exit 0/.test(await log(pg)),
      "exec: a quote in the filename is shell-quoted, not injected");

    // zip must verify the archive on disk
    await sel(pg, "apps");
    await cmd(pg, "ZIP");
    ok(/PACKED \[PASS\]/.test(await log(pg)) && (await names(pg, "l")).some((n) => /^darkith_pack_.*\.tar\.gz$/.test(n)),
      "zip: archive verified on disk before PASS");

    // a failing tar must not invent an archive entry
    await pg.evaluate(() => { window.__fail.sh = "tar: no space"; });
    await sel(pg, "apps");
    await cmd(pg, "ZIP");
    const z = await log(pg);
    ok(/ZIP · FAILED/.test(z) && /no space/.test(z), "zip: tool failure is FAILED with its message");
    ok((await names(pg, "l")).filter((n) => /darkith_pack/.test(n)).length === 1,
      "zip: failed run added nothing to the list");
    await pg.evaluate(() => { delete window.__fail.sh; });

    // a listing error empties the pane and states the reason
    await pg.evaluate(() => { window.__fail.list = "permission denied"; });
    await pg.evaluate(() => document.querySelector("[data-up='L']").click());
    await pg.waitForTimeout(300);
    ok(/BLOCKED · permission denied/.test(await pg.$eval("#stats-l", (e) => e.textContent)) &&
       (await names(pg, "l")).length === 0,
      "list error: pane shows BLOCKED with the reason and no stale entries");

    ok(errs.length === 0, "live: no page errors " + JSON.stringify(errs));
    await pg.close();
  }

  console.log(fail ? `RESULT: FAIL (${fail})` : `RESULT: ${pass}/${pass} PASS`);
  await br.close();
  process.exit(fail ? 1 : 0);
})();
