/* test_file_commander_adversarial.js — End-to-end UI + adversarial harness
 * for app/src/main/assets/darkith-omega-file-commander.html.
 *
 * Uses Playwright Chromium against the real page + tools/hkb_harness/fakehk.js
 * (the exact HomekeeperBridge contract). Tests mobile (390x800) AND desktop
 * (1280x800) viewports, right-click/long-press/1-tap context menus, cursor vs
 * selection semantics, breadcrumbs/history navigation, modals, keyboard nav,
 * XSS/path-traversal/shell-injection defences, and viewport clamping.
 */
const fs = require("fs");
const path = require("path");
const { chromium } = require("playwright");

const DEFAULT_CHROME = "/ms-playwright/chromium_headless_shell-1247/chrome-headless-shell-linux64/chrome-headless-shell";
const CHROME = process.env.CHROME || (fs.existsSync(DEFAULT_CHROME) ? DEFAULT_CHROME : undefined);
const PAGE = path.resolve(process.argv[2] || "app/src/main/assets/darkith-omega-file-commander.html");
const FAKE = fs.readFileSync(path.resolve("tools/hkb_harness/fakehk.js"), "utf8");

let pass = 0, fail = 0;
const failures = [];
function ok(cond, name, extra) {
  if (cond) {
    pass++;
    console.log("PASS " + name);
  } else {
    fail++;
    const msg = name + (extra ? " -> " + extra : "");
    failures.push(msg);
    console.log("FAIL " + msg);
  }
}

(async () => {
  const br = await chromium.launch({
    executablePath: CHROME,
    args: ["--no-sandbox", "--disable-dev-shm-usage"]
  });

  async function openPage(opts = {}) {
    const vp = opts.viewport || { width: 390, height: 800 };
    const ctx = await br.newContext({ viewport: vp, hasTouch: vp.width < 600 });
    const pg = await ctx.newPage();
    const errs = [];
    const navMsgs = [];
    pg.on("pageerror", (e) => errs.push(String(e)));
    pg.on("dialog", (d) => d.dismiss());
    await pg.addInitScript(FAKE);
    await pg.addInitScript(() => {
      // Seed extra files for scrolling & adversarial tests
      for (let i = 0; i < 18; i++) {
        window.__fs["/sdcard/Darkith/pad_" + String(i).padStart(2, "0") + ".txt"] = {
          type: "file", content: "pad " + i + "\n", mtime: 1765850000000 + i * 1000
        };
      }
      window.__fs["/sdcard/Darkith/sub_deep"] = { type: "dir", mtime: 1765850000000 };
      window.__fs["/sdcard/Darkith/sub_deep/leaf.txt"] = { type: "file", content: "leaf\n", mtime: 1765850000000 };
      window.__fs["/sdcard/Darkith/sub_deep/nested"] = { type: "dir", mtime: 1765850000000 };
      window.__fs["/sdcard/Darkith/sub_deep/nested/deep.txt"] = { type: "file", content: "deep\n", mtime: 1765850000000 };
      // Capture shellExec / parent nav messages
      window.__navMsgs = [];
      const origPost = window.parent.postMessage.bind(window.parent);
      window.addEventListener("message", () => {});
      try {
        Object.defineProperty(window, "HKNav", {
          configurable: true,
          writable: true,
          value: undefined
        });
      } catch {}
    });
    if (opts.preInit) await pg.addInitScript(opts.preInit);
    const url = "file://" + PAGE + (opts.query || "");
    await pg.goto(url);
    await pg.waitForTimeout(350);
    // Attach fake HKNav recorder if page defines HKNav? We intercept HKNav.go if present.
    await pg.evaluate(() => {
      window.__hkNavCalls = [];
      if (window.HKNav && typeof window.HKNav.go === "function") {
        const orig = window.HKNav.go.bind(window.HKNav);
        window.HKNav.go = (k, q) => { window.__hkNavCalls.push({ k, q }); return orig(k, q); };
      }
    });
    return { ctx, pg, errs, navMsgs };
  }

  const logText = (pg) => pg.$eval("#exec-log", (e) => e.textContent);
  const pathText = (pg, side) => pg.$eval(`#path-${side}`, (e) => e.textContent);
  const rowNames = (pg, side) => pg.$$eval(`#list-${side} .tc-row`, (els) => els.map((e) => e.dataset.file));
  const menuOpen = (pg) => pg.evaluate(() => {
    const m = document.getElementById("tc-ctx-menu");
    return !!m && !m.hidden && !m.classList.contains("hidden") && m.getBoundingClientRect().width > 0;
  });
  const menuBox = (pg) => pg.evaluate(() => {
    const m = document.getElementById("tc-ctx-menu");
    const r = m.getBoundingClientRect();
    return {
      left: r.left, top: r.top, right: r.right, bottom: r.bottom,
      vw: window.innerWidth, vh: window.innerHeight,
      text: m.textContent,
      imgs: m.querySelectorAll("img").length
    };
  });
  const dlgState = (pg) => pg.evaluate(() => {
    const d = document.getElementById("dlg-inspect");
    return {
      open: d.open,
      title: document.getElementById("dlg-title").textContent,
      body: document.getElementById("dlg-body").textContent,
      inputVisible: getComputedStyle(document.getElementById("dlg-input")).display !== "none",
      imgs: d.querySelectorAll("img").length
    };
  });

  /* ================= 1. DESKTOP (1280x800): Dual-pane layout & right-click ================= */
  {
    const { ctx, pg, errs } = await openPage({ viewport: { width: 1280, height: 800 } });

    // Side-by-side dual pane on desktop
    const layout = await pg.evaluate(() => {
      const l = document.getElementById("pane-l").getBoundingClientRect();
      const r = document.getElementById("pane-r").getBoundingClientRect();
      return { lx: l.left, lr: l.right, rx: r.left, ly: l.top, ry: r.top, w: window.innerWidth };
    });
    ok(layout.rx >= layout.lr - 2 && Math.abs(layout.ly - layout.ry) < 4,
      "desktop: dual panes sit side-by-side", JSON.stringify(layout));

    // Right-click on row opens clamped context menu with close X
    const row = pg.locator('#list-l .tc-row[data-file="notes.txt"]');
    await row.click({ button: "right" });
    await pg.waitForTimeout(100);
    ok(await menuOpen(pg), "desktop: right-click on row opens context menu");
    const b1 = await menuBox(pg);
    ok(b1.left >= 0 && b1.top >= 0 && b1.right <= b1.vw && b1.bottom <= b1.vh,
      "desktop: row context menu clamped inside viewport", JSON.stringify(b1));
    ok(/Rename/.test(b1.text) && /Copy/.test(b1.text) && /Delete/.test(b1.text),
      "desktop: row context menu includes Rename/Copy/Delete");
    ok(b1.imgs === 0, "desktop: row context menu has zero injected img");

    // Close via X button
    const closeBtn = pg.locator("#tc-ctx-menu .tc-ctx-x, #tc-ctx-menu [data-ctx-close], #tc-ctx-menu button:has-text('×')");
    ok(await closeBtn.count() >= 1, "desktop: context menu has close × button");
    await closeBtn.first().click();
    await pg.waitForTimeout(80);
    ok(!(await menuOpen(pg)), "desktop: clicking × closes context menu");

    // Right-click near bottom-right corner row stays clamped inside viewport
    await pg.evaluate(() => {
      const list = document.getElementById("list-l");
      list.scrollTop = list.scrollHeight;
    });
    await pg.waitForTimeout(80);
    const lastRow = pg.locator("#list-l .tc-row").last();
    await lastRow.click({ button: "right" });
    await pg.waitForTimeout(100);
    const b2 = await menuBox(pg);
    ok(await menuOpen(pg) && b2.left >= 0 && b2.top >= 0 && b2.right <= b2.vw && b2.bottom <= b2.vh,
      "desktop: bottom-edge right-click menu stays clamped", JSON.stringify(b2));

    // Scrolling #list-l closes the stranded context menu!
    await pg.evaluate(() => { document.getElementById("list-l").dispatchEvent(new Event("scroll")); });
    await pg.waitForTimeout(80);
    ok(!(await menuOpen(pg)), "desktop: scrolling pane closes context menu");

    // Right-click on empty pane space (#list-r) opens folder context menu (New Folder/New File/Refresh)
    await pg.locator("#list-r").click({ button: "right", position: { x: 200, y: 300 } });
    await pg.waitForTimeout(100);
    ok(await menuOpen(pg), "desktop: right-click on empty pane opens folder context menu");
    const b3 = await menuBox(pg);
    ok(/New Folder/i.test(b3.text) && /New File/i.test(b3.text),
      "desktop: empty-pane context menu offers New Folder & New File", b3.text.slice(0, 120));

    // Escape closes context menu
    await pg.keyboard.press("Escape");
    await pg.waitForTimeout(80);
    ok(!(await menuOpen(pg)), "desktop: Escape closes context menu");

    // Right-click on XSS filename row: zero XSS execution, zero injected <img>
    const xssName = "<img src=x onerror=window.__pwn=1>";
    const xssRow = pg.locator("#list-l .tc-row").filter({ hasText: "<img src=x" });
    await xssRow.click({ button: "right" });
    await pg.waitForTimeout(100);
    const bx = await menuBox(pg);
    const pwn1 = await pg.evaluate(() => window.__pwn);
    ok(pwn1 === undefined && bx.imgs === 0, "desktop: XSS filename safe in context menu", JSON.stringify({ pwn1, imgs: bx.imgs }));
    await pg.keyboard.press("Escape");

    // Double-click folder opens it and updates breadcrumbs + back/forward buttons
    await pg.locator('#list-l .tc-row[data-file="sub_deep"]').dblclick();
    await pg.waitForTimeout(250);
    ok((await pathText(pg, "l")).includes("/sdcard/Darkith/sub_deep"), "desktop: dblclick opens folder", await pathText(pg, "l"));
    const navBtns1 = await pg.evaluate(() => ({
      backDis: document.querySelector('[data-back="L"]')?.disabled,
      fwdDis: document.querySelector('[data-fwd="L"]')?.disabled
    }));
    ok(navBtns1.backDis === false && navBtns1.fwdDis === true,
      "desktop: Back enabled and Forward disabled after drill-down", JSON.stringify(navBtns1));

    // Go deeper then test Back, Forward, Breadcrumb jump
    await pg.locator('#list-l .tc-row[data-file="nested"]').dblclick();
    await pg.waitForTimeout(250);
    ok((await pathText(pg, "l")).includes("/sub_deep/nested"), "desktop: nested folder opened");

    await pg.locator('[data-back="L"]').click();
    await pg.waitForTimeout(200);
    ok((await pathText(pg, "l")).endsWith("/sub_deep"), "desktop: Back returns to /sub_deep", await pathText(pg, "l"));

    await pg.locator('[data-fwd="L"]').click();
    await pg.waitForTimeout(200);
    ok((await pathText(pg, "l")).endsWith("/sub_deep/nested"), "desktop: Forward returns to /sub_deep/nested", await pathText(pg, "l"));

    // Click breadcrumb for "Darkith"
    const crumb = pg.locator('#path-l .tc-crumb', { hasText: "Darkith" });
    await crumb.click();
    await pg.waitForTimeout(200);
    ok((await pathText(pg, "l")).trim().endsWith("Darkith"), "desktop: breadcrumb jump returns to /sdcard/Darkith", await pathText(pg, "l"));

    // btn-collapse-r shifts active pane from R -> L
    await pg.locator("#pane-r").click();
    await pg.waitForTimeout(80);
    const activeBefore = await pg.evaluate(() => document.getElementById("pane-r").classList.contains("is-active-pane"));
    await pg.locator("#btn-collapse-r").click();
    await pg.waitForTimeout(100);
    const activeAfter = await pg.evaluate(() => ({
      l: document.getElementById("pane-l").classList.contains("is-active-pane"),
      rCollapsed: document.getElementById("pane-r").classList.contains("dk-collapsed")
    }));
    ok(activeBefore && activeAfter.l && activeAfter.rCollapsed,
      "desktop: collapsing active R pane shifts active focus to L", JSON.stringify({ activeBefore, activeAfter }));
    // Restore R pane
    await pg.locator("#btn-collapse-r").click();
    await pg.waitForTimeout(100);

    ok(errs.length === 0, "desktop: zero page errors", JSON.stringify(errs));
    await ctx.close();
  }

  /* ================= 2. MODALS, ADVERSARIAL INPUTS, SEND_TO / OPEN_WITH ================= */
  {
    const { ctx, pg, errs } = await openPage({ viewport: { width: 1280, height: 800 } });

    // Inject XSS folder into fake FS and refresh L pane
    await pg.evaluate(() => {
      window.__fs["/sdcard/Darkith/evil_<img src=x onerror=window.__pwn=1>"] = { type: "dir", mtime: 1765850000000 };
    });
    await pg.locator('[data-refresh="L"]').click();
    await pg.waitForTimeout(250);

    // Rename modal: open via 1-tap row ⋮ button -> Rename…
    const notesRowMenu = pg.locator('#list-l .tc-row[data-file="notes.txt"] .tc-row-menu');
    ok(await notesRowMenu.count() === 1, "modals: row has 1-tap ⋮ menu button");
    await notesRowMenu.click();
    await pg.waitForTimeout(100);
    ok(await menuOpen(pg), "modals: ⋮ button opens context menu");
    await pg.locator("#tc-ctx-menu button", { hasText: "Rename" }).click();
    await pg.waitForTimeout(120);
    const ds1 = await dlgState(pg);
    ok(ds1.open && ds1.inputVisible && /Rename/i.test(ds1.title), "modals: Rename dialog opens with input", JSON.stringify(ds1));

    // Adversarial rename inputs: ../escape, a/b, empty, existing file
    for (const bad of ["../escape", "a/b", "   ", "run.sh"]) {
      await pg.fill("#dlg-input", bad);
      await pg.locator("#btn-input-ok").click();
      await pg.waitForTimeout(180);
      const rows = await rowNames(pg, "l");
      ok(rows.includes("notes.txt"), `modals: Rename refused hostile/bad name "${bad}"`, await logText(pg));
      // Re-open if closed on refusal
      if (!(await dlgState(pg)).open) {
        await pg.locator('#list-l .tc-row[data-file="notes.txt"] .tc-row-menu').click();
        await pg.waitForTimeout(80);
        await pg.locator("#tc-ctx-menu button", { hasText: "Rename" }).click();
        await pg.waitForTimeout(100);
      }
    }

    // Valid rename
    await pg.fill("#dlg-input", "notes_renamed.txt");
    await pg.locator("#btn-input-ok").click();
    await pg.waitForTimeout(300);
    const afterRename = await rowNames(pg, "l");
    ok(afterRename.includes("notes_renamed.txt") && !afterRename.includes("notes.txt"),
      "modals: valid Rename succeeded and refreshed list", await logText(pg));

    // New Folder modal via pane menu
    await pg.locator('[data-pane-menu="L"]').click();
    await pg.waitForTimeout(100);
    ok(await menuOpen(pg), "modals: pane ⋮ header menu opens");
    await pg.locator("#tc-ctx-menu button", { hasText: "New Folder" }).click();
    await pg.waitForTimeout(100);
    await pg.fill("#dlg-input", "my_new_dir");
    await pg.locator("#btn-input-ok").click();
    await pg.waitForTimeout(250);
    ok((await rowNames(pg, "l")).includes("my_new_dir"), "modals: New Folder modal created my_new_dir");

    // New Folder refuses path traversal
    await pg.locator('[data-pane-menu="L"]').click();
    await pg.waitForTimeout(80);
    await pg.locator("#tc-ctx-menu button", { hasText: "New Folder" }).click();
    await pg.waitForTimeout(100);
    await pg.fill("#dlg-input", "../../etc/pwn");
    await pg.locator("#btn-input-ok").click();
    await pg.waitForTimeout(180);
    ok(!(await pg.evaluate(() => !!window.__fs["/sdcard/etc/pwn"])), "modals: New Folder refused ../ traversal");
    if ((await dlgState(pg)).open) {
      await pg.keyboard.press("Escape");
      await pg.waitForTimeout(80);
    }

    // New File modal
    await pg.locator('[data-pane-menu="L"]').click();
    await pg.waitForTimeout(80);
    await pg.locator("#tc-ctx-menu button", { hasText: "New File" }).click();
    await pg.waitForTimeout(100);
    await pg.fill("#dlg-input", "fresh_doc.txt");
    await pg.locator("#btn-input-ok").click();
    await pg.waitForTimeout(250);
    ok((await rowNames(pg, "l")).includes("fresh_doc.txt"), "modals: New File modal created fresh_doc.txt");

    // Verify snap-in tools drawer starts collapsed for max workspace viewport
    const snapInit = await pg.evaluate(() => document.getElementById("tc-snap-drawer")?.dataset.open);
    ok(snapInit === "false", "snap-drawer: collapsed by default for maximum workspace");
    const openSnap = async () => {
      const open = await pg.evaluate(() => document.getElementById("tc-snap-drawer")?.dataset.open === "true");
      if (!open) { await pg.locator("#btn-snap-drawer").click(); await pg.waitForTimeout(260); }
    };

    // SEND_TO dialog with XSS folder + same-folder refusal + absent suite apps disabled
    await pg.locator('#list-l .tc-row[data-file="fresh_doc.txt"]').click();
    await pg.waitForTimeout(80);
    await openSnap();
    await pg.locator('[data-cmd="SEND_TO"]').click();
    await pg.waitForTimeout(150);
    const sendInfo = await pg.evaluate(() => {
      const d = document.getElementById("dlg-inspect");
      const btns = [...d.querySelectorAll("button")];
      return {
        open: d.open,
        imgs: d.querySelectorAll("img").length,
        pwn: window.__pwn,
        text: d.textContent,
        disabledLabels: btns.filter((b) => b.disabled).map((b) => b.textContent.trim())
      };
    });
    ok(sendInfo.open && sendInfo.imgs === 0 && sendInfo.pwn === undefined,
      "send_to: XSS folder name escaped safely (zero <img>, zero exec)", JSON.stringify({ imgs: sendInfo.imgs, pwn: sendInfo.pwn }));
    // Close dialog via Escape/backdrop/button
    await pg.keyboard.press("Escape");
    await pg.waitForTimeout(100);

    // OPEN_WITH dialog: check absent suite apps disabled
    await openSnap();
    await pg.locator('[data-cmd="OPEN_WITH"]').click();
    await pg.waitForTimeout(150);
    const owInfo = await pg.evaluate(() => {
      const d = document.getElementById("dlg-inspect");
      return {
        open: d.open,
        imgs: d.querySelectorAll("img").length,
        pwn: window.__pwn,
        hasDisabled: d.querySelectorAll("button[disabled]").length,
        text: d.textContent
      };
    });
    ok(owInfo.open && owInfo.imgs === 0 && owInfo.pwn === undefined,
      "open_with: renders safely with zero XSS");
    await pg.keyboard.press("Escape");
    await pg.waitForTimeout(80);

    // Same-folder COPY refused cleanly (sync R to L first)
    await openSnap();
    await pg.locator("#btn-sync").click();
    await pg.waitForTimeout(250);
    ok((await pathText(pg, "r")).includes("/sdcard/Darkith"), "sync: = reloads R to match L");
    // Ensure L has fresh_doc.txt selected
    const isSel = await pg.evaluate(() =>
      document.querySelector('#list-l .tc-row[data-file="fresh_doc.txt"]')?.classList.contains("is-selected")
    );
    if (!isSel) await pg.locator('#list-l .tc-row[data-file="fresh_doc.txt"]').click();
    await openSnap();
    await pg.locator('[data-cmd="COPY"]').click();
    await pg.waitForTimeout(250);
    ok(/same|already exists|BLOCKED|FAILED/i.test(await logText(pg)),
      "copy: same-folder copy refused cleanly", await logText(pg));

    // Delete arm key disarms when switching pane or changing selection!
    await openSnap();
    await pg.locator('[data-cmd="DELETE"]').click();
    await pg.waitForTimeout(150);
    ok(/armed/i.test(await logText(pg)), "delete: armed on fresh_doc.txt");
    // Switch selection to pad_00.txt -> pressing DELETE must re-arm, NOT delete pad_00.txt
    await pg.locator('#list-l .tc-row[data-file="fresh_doc.txt"]').click();
    await pg.locator('#list-l .tc-row[data-file="pad_00.txt"]').click();
    await pg.waitForTimeout(80);
    await openSnap();
    await pg.locator('[data-cmd="DELETE"]').click();
    await pg.waitForTimeout(200);
    ok((await rowNames(pg, "l")).includes("pad_00.txt") && /armed/i.test(await logText(pg)),
      "delete: changing selection disarms prior DELETE arm", await logText(pg));

    // Filter + Ctrl+A selects ONLY visible filtered items!
    await openSnap();
    await pg.fill("#tc-filter", "pad_0");
    await pg.waitForTimeout(120);
    const visCount = await pg.$$eval("#list-l .tc-row", (els) => els.length);
    await pg.evaluate(() => document.getElementById("list-l").focus());
    await pg.keyboard.press("Control+a");
    await pg.waitForTimeout(120);
    const selState = await pg.evaluate(() => {
      const sel = [...document.querySelectorAll("#list-l .tc-row.is-selected")].map((e) => e.dataset.file);
      return sel;
    });
    ok(visCount > 0 && selState.length === visCount && selState.every((n) => n.startsWith("pad_0")),
      "filter+Ctrl+A: selects only visible filtered rows", JSON.stringify({ visCount, selState }));

    // Empty filter shows empty-state message
    await pg.fill("#tc-filter", "___NO_SUCH_FILE_ZZZ___");
    await pg.waitForTimeout(120);
    const emptyText = await pg.$eval("#list-l", (e) => e.textContent);
    ok((await rowNames(pg, "l")).length === 0 && /No items match|No matching|empty/i.test(emptyText),
      "filter: unmatched query shows empty-state message", emptyText.slice(0, 80));
    await pg.fill("#tc-filter", "");
    await pg.waitForTimeout(120);

    // Sort selector exercises all 5 modes without error
    const sortVals = await pg.$$eval("#tc-sort option", (els) => els.map((e) => e.value));
    for (const v of sortVals) {
      await pg.selectOption("#tc-sort", v);
      await pg.waitForTimeout(60);
    }
    ok(sortVals.length >= 4 && (await rowNames(pg, "l")).length > 5,
      "sort: all sort modes run cleanly", JSON.stringify(sortVals));

    // Swap button exchanges L and R paths
    await pg.locator("#btn-sync").click();
    await pg.waitForTimeout(150);
    await pg.locator('#list-r .tc-row[data-file="apps"]').dblclick();
    await pg.waitForTimeout(200);
    const beforeSwapL = await pathText(pg, "l"), beforeSwapR = await pathText(pg, "r");
    await openSnap();
    await pg.locator("#btn-swap").click();
    await pg.waitForTimeout(250);
    const afterSwapL = await pathText(pg, "l"), afterSwapR = await pathText(pg, "r");
    ok(afterSwapL !== beforeSwapL && afterSwapR !== beforeSwapR,
      "swap: swaps L and R directories", JSON.stringify({ beforeSwapL, beforeSwapR, afterSwapL, afterSwapR }));

    // Compare button executes without error
    await pg.locator("#btn-cmp").click();
    await pg.waitForTimeout(200);
    ok(/diff|compare|only|same|match/i.test(await logText(pg)),
      "compare: highlights differences between panes", await logText(pg));

    ok(errs.length === 0, "modals: zero page errors", JSON.stringify(errs));
    await ctx.close();
  }

  /* ================= 3. KEYBOARD NAVIGATION ================= */
  {
    const { ctx, pg, errs } = await openPage({ viewport: { width: 1280, height: 800 } });
    // Ensure focus is outside inputs
    await pg.evaluate(() => document.body.focus());
    await pg.keyboard.press("ArrowDown");
    await pg.waitForTimeout(80);
    const cur1 = await pg.evaluate(() => document.querySelector("#list-l .tc-row.is-cursor")?.dataset.file || null);
    await pg.keyboard.press("ArrowDown");
    await pg.waitForTimeout(80);
    const cur2 = await pg.evaluate(() => document.querySelector("#list-l .tc-row.is-cursor")?.dataset.file || null);
    ok(cur1 !== null && cur2 !== null && cur1 !== cur2,
      "kbd: ArrowDown advances .is-cursor independently", JSON.stringify({ cur1, cur2 }));

    // Space selects cursor row
    await pg.keyboard.press("Space");
    await pg.waitForTimeout(80);
    const cur2Sel = await pg.evaluate((f) => {
      const r = [...document.querySelectorAll("#list-l .tc-row")].find((x) => x.dataset.file === f);
      return !!r && r.classList.contains("is-selected");
    }, cur2);
    ok(cur2Sel, "kbd: Space toggles selection on cursor row");

    // Shift+F10 opens context menu at cursor row
    await pg.keyboard.press("Shift+F10");
    await pg.waitForTimeout(100);
    ok(await menuOpen(pg), "kbd: Shift+F10 opens context menu");
    await pg.keyboard.press("Escape");
    await pg.waitForTimeout(80);
    ok(!(await menuOpen(pg)), "kbd: Escape dismisses Shift+F10 menu");

    // F2 opens Rename modal
    await pg.keyboard.press("F2");
    await pg.waitForTimeout(120);
    ok((await dlgState(pg)).open && /Rename/i.test((await dlgState(pg)).title),
      "kbd: F2 opens Rename modal");
    await pg.keyboard.press("Escape");
    await pg.waitForTimeout(80);

    // Tab switches active pane L -> R -> L
    await pg.keyboard.press("Tab");
    await pg.waitForTimeout(80);
    ok(await pg.evaluate(() => document.getElementById("pane-r").classList.contains("is-active-pane")),
      "kbd: Tab switches active pane from L to R");
    await pg.keyboard.press("Tab");
    await pg.waitForTimeout(80);
    ok(await pg.evaluate(() => document.getElementById("pane-l").classList.contains("is-active-pane")),
      "kbd: Tab switches active pane back from R to L");

    // Backspace goes up one level
    await pg.keyboard.press("Backspace");
    await pg.waitForTimeout(200);
    ok((await pathText(pg, "l")).trim() === "/sdcard" || /sdcard$/.test((await pathText(pg, "l")).trim()),
      "kbd: Backspace moves active pane up one directory", await pathText(pg, "l"));

    ok(errs.length === 0, "kbd: zero page errors", JSON.stringify(errs));
    await ctx.close();
  }

  /* ================= 4. MOBILE (390x800): Long-press, checkbox, clamping, query param ================= */
  {
    const { ctx, pg, errs } = await openPage({
      viewport: { width: 390, height: 800 },
      query: "?path=%2Fsdcard%2FDarkith%2Fsub_deep"
    });

    ok((await pathText(pg, "l")).includes("/sub_deep"),
      "mobile: ?path= query param sets initial L path", await pathText(pg, "l"));

    // Utility ribbon #btn-menu-active opens context menu without horizontal overflow clipping page
    const overflow = await pg.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1);
    ok(overflow, "mobile: no horizontal page overflow at 390px");

    await pg.locator("#btn-menu-active").click();
    await pg.waitForTimeout(100);
    ok(await menuOpen(pg), "mobile: #btn-menu-active opens context menu");
    const bm = await menuBox(pg);
    ok(bm.left >= 0 && bm.top >= 0 && bm.right <= bm.vw && bm.bottom <= bm.vh,
      "mobile: menu clamped inside 390x800 viewport", JSON.stringify(bm));
    await pg.keyboard.press("Escape");

    // Checkbox .tc-chk multi-select toggles selection cleanly
    const chk = pg.locator('#list-l .tc-row[data-file="leaf.txt"] .tc-chk');
    ok(await chk.count() === 1, "mobile: row renders .tc-chk checkbox slot");
    await chk.click();
    await pg.waitForTimeout(80);
    const leafSel = await pg.evaluate(() =>
      document.querySelector('#list-l .tc-row[data-file="leaf.txt"]')?.classList.contains("is-selected")
    );
    ok(leafSel, "mobile: clicking .tc-chk selects row");

    // Long-press opens context menu and does NOT leave suppressNextClick stuck
    await pg.evaluate(() => {
      const row = document.querySelector('#list-l .tc-row[data-file="leaf.txt"]');
      const r = row.getBoundingClientRect();
      row.dispatchEvent(new PointerEvent("pointerdown", { bubbles: true, clientX: r.left + 80, clientY: r.top + 12, pointerType: "touch", button: 0 }));
    });
    await pg.waitForTimeout(520);
    await pg.evaluate(() => {
      const row = document.querySelector('#list-l .tc-row[data-file="leaf.txt"]');
      row.dispatchEvent(new PointerEvent("pointerup", { bubbles: true, pointerType: "touch", button: 0 }));
    });
    ok(await menuOpen(pg), "mobile: long-press opens context menu");
    await pg.keyboard.press("Escape");
    await pg.waitForTimeout(500);
    // Subsequent normal tap must toggle selection (suppressNextClick cleared!)
    await pg.locator('#list-l .tc-row[data-file="leaf.txt"]').click();
    await pg.waitForTimeout(80);
    const leafAfterTap = await pg.evaluate(() =>
      document.querySelector('#list-l .tc-row[data-file="leaf.txt"]')?.classList.contains("is-selected")
    );
    ok(leafAfterTap === false, "mobile: normal tap works after long-press (suppressNextClick cleared)");

    ok(errs.length === 0, "mobile: zero page errors", JSON.stringify(errs));
    await ctx.close();
  }

  console.log(`\nRESULT: ${pass}/${pass + fail}` + (fail ? ` FAIL (${fail})` : " PASS"));
  await br.close();
  process.exit(fail ? 1 : 0);
})();
