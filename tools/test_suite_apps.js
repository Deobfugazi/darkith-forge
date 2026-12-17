/* Adversarial tests for the four Ω suite apps and the shell that hosts them.

   Run: node tools/test_suite_apps.js

   These pages run inside a sandboxed iframe owned by homekeeper.html, so their
   navigation cannot be a link: a relative href 404s inside the frame and an
   aegis:// href is never intercepted. Navigation is a postMessage the shell
   validates against its installed-app allow-list.

   What is proven here, in order of how it has actually broken before:
     1. no element points at a file that does not ship
     2. every nav control either opens a real app or is named as not installed
     3. the shell opens the right window, keeps the query handoff, and refuses
        every malformed or hostile message
     4. bridge calls match the Kotlin signatures, including argument order
     5. no duplicate element ids (a doubled clock overlay has shipped before)
*/
"use strict";
const fs = require("fs");
const path = require("path");
const { JSDOM, VirtualConsole } = require("jsdom");

const ROOT = path.join(__dirname, "..");
const ASSETS = path.join(ROOT, "app", "src", "main", "assets");
const APPS = [
  "darkith-omega-termkit",
  "darkith-omega-diamondkeep",
  "darkith-omega-omni-player",
  "darkith-omega-file-commander",
];
const INSTALLED = ["files", "browser", "termkit", "media"];

let failed = 0;
let total = 0;
function check(name, ok, detail) {
  total++;
  if (ok) {
    console.log("  ok    " + name);
  } else {
    failed++;
    console.log("  FAIL  " + name + (detail ? "  <- " + detail : ""));
  }
}
function section(title) {
  console.log("\n" + title);
}

/* Canvas is only used for cosmetic backgrounds; jsdom has no 2d context and the
   unmodified pages fail identically, so stub it rather than let it mask a real
   error. Everything else is left alone so genuine faults still surface. */
function stubCanvas(window) {
  const noop = () => {};
  window.HTMLCanvasElement.prototype.getContext = function () {
    return new Proxy({}, {
      get: (t, k) => (k === "canvas" ? this : k === "measureText" ? () => ({ width: 10 }) : noop),
    });
  };
}

function loadApp(name) {
  const errors = [];
  const vc = new VirtualConsole();
  vc.on("jsdomError", (e) => {
    const msg = e.message.split("\n")[0];
    if (!/Not implemented|canvas|clearRect/i.test(msg)) errors.push(msg);
  });
  const dom = new JSDOM(fs.readFileSync(path.join(ASSETS, name + ".html"), "utf8"), {
    runScripts: "dangerously",
    virtualConsole: vc,
    pretendToBeVisual: true,
    url: "file:///android_asset/" + name + ".html",
    beforeParse(window) {
      window.__sent = [];
      Object.defineProperty(window, "parent", {
        value: { postMessage: (m) => window.__sent.push(m) },
        configurable: true,
      });
      stubCanvas(window);
    },
  });
  return { dom, window: dom.window, errors };
}

/* The shell is the host, not a guest: it needs a real window (no parent stub)
   and enough time for its boot to finish before App exists. */
function loadShell() {
  const vc = new VirtualConsole();
  vc.on("jsdomError", (e) => {
    const msg = e.message.split("\n")[0];
    if (!/Not implemented|canvas|clearRect/i.test(msg)) console.error("  shell: " + msg);
  });
  const dom = new JSDOM(fs.readFileSync(path.join(ASSETS, "homekeeper.html"), "utf8"), {
    runScripts: "dangerously",
    virtualConsole: vc,
    pretendToBeVisual: true,
    url: "file:///android_asset/homekeeper.html",
    beforeParse(window) {
      stubCanvas(window);
      window.matchMedia = window.matchMedia || (() => ({
        matches: false, addListener() {}, removeListener() {},
        addEventListener() {}, removeEventListener() {},
      }));
    },
  });
  return dom;
}

/* ---------------------------------------------------------------- 1. links */
function testNoDeadLinks() {
  section("[1] no element references a file that does not ship");
  for (const name of APPS) {
    const { dom, window } = loadApp(name);
    const dead = [];
    for (const el of window.document.querySelectorAll("[href],[src]")) {
      for (const attr of ["href", "src"]) {
        const value = el.getAttribute(attr);
        if (!value) continue;
        if (/^(https?:|data:|javascript:|mailto:|tel:|#|blob:|about:)/.test(value)) continue;
        const target = value.split("?")[0].split("#")[0];
        if (!fs.existsSync(path.join(ASSETS, target))) dead.push(attr + '="' + value + '"');
      }
    }
    check(name + ": 0 dead href/src", dead.length === 0, dead.join(", "));
    dom.window.close();
  }
}

/* ------------------------------------------------------------ 2. nav wiring */
async function testNavControls() {
  section("[2] every nav control opens a real app or is named as absent");
  for (const name of APPS) {
    const { dom, window } = loadApp(name);
    const doc = window.document;
    const controls = [...doc.querySelectorAll("[data-hk-nav]")];
    check(name + ": has nav controls", controls.length > 0, String(controls.length));
    check(name + ": HKNav present", typeof window.HKNav === "object");

    const absent = window.HKNav ? window.HKNav.ABSENT : {};
    const known = (k) => k === "home" || INSTALLED.includes(k) || !!absent[k];
    const unknown = controls.map((c) => c.getAttribute("data-hk-nav")).filter((k) => !known(k));
    check(name + ": every nav key is known", unknown.length === 0, unknown.join(","));

    // Clicking a control must message the shell, never navigate the frame.
    window.__sent.length = 0;
    for (const c of controls) {
      c.dispatchEvent(new window.MouseEvent("click", { bubbles: true, cancelable: true }));
    }
    const sent = window.__sent.filter((m) => m && m.__hk === "nav").map((m) => m.key);
    const expected = controls
      .map((c) => c.getAttribute("data-hk-nav"))
      .filter((k) => !absent[k] && k !== "home");
    check(
      name + ": installed controls emit nav messages",
      expected.every((k) => sent.includes(k)),
      "sent=" + sent.join(",") + " expected=" + expected.join(",")
    );
    check(
      name + ": absent apps never emit a nav message",
      sent.every((k) => !absent[k]),
      sent.join(",")
    );
    check(name + ": no control navigated the frame away", window.location.href.includes(name));

    // The nav tiles are <a> elements without href, which are not focusable on
    // their own. They must still be reachable and activatable from the keyboard.
    const unfocusable = controls.filter((c) => c.getAttribute("tabindex") !== "0");
    check(name + ": every nav control is a tab stop", unfocusable.length === 0, String(unfocusable.length));
    const roleless = controls.filter((c) => c.getAttribute("role") !== "link");
    check(name + ": every nav control exposes a role", roleless.length === 0, String(roleless.length));

    window.__sent.length = 0;
    const first = controls.find((c) => !absent[c.getAttribute("data-hk-nav")] && c.getAttribute("data-hk-nav") !== "home");
    if (first) {
      first.dispatchEvent(new window.KeyboardEvent("keydown", { key: "Enter", bubbles: true, cancelable: true }));
      await new Promise((r) => setTimeout(r, 50));
      check(
        name + ": Enter activates a nav control",
        window.__sent.some((m) => m && m.__hk === "nav"),
        String(window.__sent.length)
      );
    } else {
      // DiamondKeep is the router and reaches the suite through the shell, so it
      // legitimately has no installed in-app nav target. Say so rather than pass
      // this file by having nothing to test.
      console.log("  note  " + name + ": no installed in-app nav target (router reaches suite via shell)");
    }

    // The status strings are what the UI shows, so they must be specific.
    check(name + ": absent app reports not-installed", /^not-installed/.test(window.HKNav.go("code")));
    check(name + ": unknown key is reported", /^unknown/.test(window.HKNav.go("no-such-app")));
    dom.window.close();
  }
}

/* ------------------------------------------------------- 3. shell behaviour */
async function testShell() {
  section("[3] shell opens the right window and refuses hostile input");
  const vc = new VirtualConsole();
  vc.on("jsdomError", () => {});
  const dom = new JSDOM(fs.readFileSync(path.join(ASSETS, "homekeeper.html"), "utf8"), {
    runScripts: "dangerously",
    virtualConsole: vc,
    pretendToBeVisual: true,
    url: "file:///android_asset/homekeeper.html",
    beforeParse: stubCanvas,
  });
  const window = dom.window;
  await new Promise((r) => setTimeout(r, 1800));
  const App = window.App;
  const send = (data) => window.dispatchEvent(new window.MessageEvent("message", { data }));
  const nav = (key, query) => send({ __hk: "nav", key: key, query: query || "" });

  await App.resolve("aegis://asset/darkith-omega-termkit.html");
  await new Promise((r) => setTimeout(r, 150));

  const before = App.winList().length;
  nav("files");
  await new Promise((r) => setTimeout(r, 200));
  const opened = App.winList();
  check("nav opens a window", opened.length > before);
  check(
    "nav opened the requested app",
    opened.some((w) => /file-commander/.test(w.uri || "")),
    opened.map((w) => w.uri).join(" | ")
  );

  nav("files", "?path=%2Fsdcard%2FDarkith");
  await new Promise((r) => setTimeout(r, 200));
  check(
    "query handoff survives into the window uri",
    App.winList().some((w) => /file-commander/.test(w.uri || "") && /\?path=/.test(w.uri || "")),
    App.winList().map((w) => w.uri).join(" | ")
  );

  const visible = App.winList().filter((w) => !w.min).length;
  nav("home");
  await new Promise((r) => setTimeout(r, 150));
  check("home closes rather than refuses", App.winList().filter((w) => !w.min).length < visible);

  const baseline = App.winList().length;
  const attacks = [
    { __hk: "nav", key: "../../etc/passwd" },
    { __hk: "nav", key: "file-commander.html" },
    { __hk: "nav", key: "constructor" },
    { __hk: "nav", key: "__proto__" },
    { __hk: "nav", key: "toString" },
    { __hk: "nav", key: "code" },
    { __hk: "nav" },
    { __hk: "other", key: "files" },
    null,
    "string",
    42,
    { key: "files" },
  ];
  for (const a of attacks) send(a);
  await new Promise((r) => setTimeout(r, 250));
  check(
    "no window opened by any malformed or hostile message",
    App.winList().length === baseline,
    baseline + " -> " + App.winList().length
  );

  // A query that is not a query must not be spliced into the uri.
  nav("files", "javascript:alert(1)");
  await new Promise((r) => setTimeout(r, 200));
  check(
    "non-query payload is not spliced into a uri",
    !App.winList().some((w) => /javascript:/.test(w.uri || "")),
    App.winList().map((w) => w.uri).join(" | ")
  );

  /* The browser app asks the shell to open a page. The shell is the only place
     that can reach the native WebView, and it must refuse anything that is not
     http(s) or aegis, or a hostile frame could launch an intent. */
  const webview = [];
  window.darkith = { browserOpen: (u) => { webview.push(u); return "OK"; } };
  send({ __hk: "open", url: "https://example.com/page" });
  check("open: http(s) reaches the native browser", webview.length === 1 && webview[0] === "https://example.com/page", JSON.stringify(webview));

  webview.length = 0;
  for (const bad of ["javascript:alert(1)", "file:///sdcard/secret", "intent://x#Intent;end", "data:text/html,<script>", "", null, undefined]) {
    send({ __hk: "open", url: bad });
  }
  send({ __hk: "open" });
  send({ __hk: "open", url: 42 });
  check("open: every hostile or empty url is refused", webview.length === 0, JSON.stringify(webview));
  dom.window.close();
}

/* ------------------------------------------------------------ 4. bridge API */
function bridgeSignatures() {
  const kt = fs.readFileSync(
    path.join(ROOT, "app", "src", "main", "java", "com", "darkith", "transliaison", "HomekeeperBridge.kt"),
    "utf8"
  );
  const sigs = {};
  const re = /@JavascriptInterface\s*(?:@\w+\s*)*fun\s+(\w+)\s*\(([^)]*)\)/g;
  let m;
  while ((m = re.exec(kt))) {
    sigs[m[1]] = m[2].split(",").filter((p) => p.trim()).map((p) => p.split(":")[0].trim());
  }
  return sigs;
}

function testBridgeCalls() {
  section("[4] bridge calls match the Kotlin signatures");
  const sigs = bridgeSignatures();
  check("bridge exposes openWith(path, mime, pkg)", (sigs.openWith || []).join(",") === "path,mime,pkg");

  for (const name of APPS) {
    const src = fs.readFileSync(path.join(ASSETS, name + ".html"), "utf8");
    const called = new Set();
    for (const m of src.matchAll(/\b(?:call|hkBridge)\(\s*"(\w+)"/g)) called.add(m[1]);
    for (const m of src.matchAll(/\bhas\(\s*"(\w+)"/g)) called.add(m[1]);
    const ghosts = [...called].filter((c) => !sigs[c]);
    check(name + ": every bridge method exists", ghosts.length === 0, ghosts.join(","));
  }

  // openWith is the one call whose argument ORDER has been wrong before.
  const fc = fs.readFileSync(path.join(ASSETS, "darkith-omega-file-commander.html"), "utf8");
  const call = fc.match(/hkBridge\("openWith",\s*([^)]*)\)/);
  check("file-commander calls openWith", !!call);
  if (call) {
    const args = call[1].split(",").map((s) => s.trim());
    check("openWith receives 3 arguments", args.length === 3, args.join("|"));
    check("openWith arg 2 is the mime type", /route\.mime/.test(args[1]), args[1]);
    check("openWith arg 3 is the package", /appKey/.test(args[2]), args[2]);
  }
}

/* --------------------------------------- 4b. the browser actually loads a page
   A verdict banner is not a page. The browser app used to validate the URL,
   paint PASS, and never call the native WebView, so nothing ever loaded. These
   checks fail if that regression comes back. */
function testBrowserLoadsPages() {
  section("[4b] browser hands URLs to the native WebView");
  const src = fs.readFileSync(path.join(ASSETS, "darkith-omega-diamondkeep.html"), "utf8");

  check("browser references browserOpen", /browserOpen/.test(src));
  check("browser has a postMessage fallback for the shell", /__hk:\s*"open"/.test(src));
  check("navigateTo calls openNative", /function navigateTo[\s\S]{0,900}?openNative\(/.test(src));

  const { dom, window } = loadApp("darkith-omega-diamondkeep");
  const calls = [];
  window.darkith = { browserOpen: (u) => { calls.push(u); return "OK"; } };

  const input = window.document.querySelector("#ambient-url");
  check("browser has a URL bar", !!input);
  if (input) {
    input.value = "https://example.com";
    window.eval("navigateTo('https://example.com')");
    check("navigateTo reaches browserOpen", calls.length === 1, "calls=" + calls.length);
    check("browserOpen gets the URL", calls[0] === "https://example.com", String(calls[0]));

    calls.length = 0;
    window.eval("navigateTo('javascript:alert(1)')");
    check("a dangerous URL never reaches the WebView", calls.length === 0, "calls=" + calls.length);
  }

  // Without a bridge the page must ask the shell rather than silently no-op.
  window.__sent.length = 0;
  delete window.darkith;
  window.eval("navigateTo('https://example.org')");
  const opened = window.__sent.filter((m) => m && m.__hk === "open");
  check("no bridge: asks the shell to open", opened.length === 1, JSON.stringify(window.__sent));
  dom.window.close();

  /* aegis:// is this app's own router. It must never be handed to a WebView:
     the native browser prefixed https:// and produced https://aegis://... */
  const g = loadApp("darkith-omega-diamondkeep");
  const gCalls = [];
  g.window.darkith = { browserOpen: (u) => { gCalls.push(u); return "OK"; } };
  g.window.eval("navigateTo('aegis://asset/darkith-omega-termkit.html')");
  check("aegis:// never reaches the native WebView", gCalls.length === 0, JSON.stringify(gCalls));
  const aegisSent = g.window.__sent.filter((m) => m && m.__hk === "open");
  check(
    "aegis:// is handed to the shell router instead",
    aegisSent.length === 1 && /^aegis:\/\//.test(aegisSent[0].url),
    JSON.stringify(g.window.__sent)
  );
  g.dom.window.close();
}

/* ------------------------------------- 4c. the bridge is reachable from a frame
   The shell hosts every app in an iframe. If the page only looks at its own
   window for the bridge it finds nothing, falls back to demo data, and every
   file action is a silent no-op — which looks exactly like "the app does not
   run". These checks fail if that regression comes back. */
function testBridgeReachableFromFrame() {
  section("[4c] every app finds the bridge when hosted in a frame");
  for (const name of APPS) {
    const src = fs.readFileSync(path.join(ASSETS, name + ".html"), "utf8");
    const i = src.indexOf("/* HKB:BEGIN"), j = src.indexOf("/* HKB:END */");
    check(name + ": has an HKB block", i >= 0 && j > i);
    if (i < 0 || j < i) continue;

    const vc = new VirtualConsole();
    vc.on("jsdomError", () => {});
    const dom = new JSDOM("<!doctype html><body></body>", {
      runScripts: "dangerously", virtualConsole: vc, url: "file:///android_asset/x.html",
    });
    const w = dom.window;
    const calls = [];
    // The bridge lives on the PARENT only, exactly as it does inside the shell.
    const parent = { darkith: { version: () => "9.9.9", fileList: (p) => { calls.push(p); return "[]"; } } };
    w.parent = parent;
    w.eval(src.slice(i, j));

    check(name + ": HKB sees a parent-only bridge", w.HKB.live() === true);
    const v = w.HKB.call("version");
    check(name + ": a real call returns the device answer", v.ok && v.out === "9.9.9", JSON.stringify(v));
    w.HKB.call("fileList", "/sdcard");
    check(name + ": the call actually reached the bridge", calls.length === 1 && calls[0] === "/sdcard", JSON.stringify(calls));
    dom.window.close();
  }
}

/* ------------------------------------------------------------- 5. structure */
function testStructure() {
  section("[5] no duplicate element ids");
  for (const name of APPS) {
    const { dom, window, errors } = loadApp(name);
    const doc = window.document;
    const ids = [...doc.querySelectorAll("[id]")].map((e) => e.id);
    const dupes = [...new Set(ids.filter((id, i) => ids.indexOf(id) !== i))];
    check(name + ": ids are unique", dupes.length === 0, dupes.join(","));
    check(name + ": exactly one clock overlay", doc.querySelectorAll("#omega-clock").length === 1);
    check(name + ": loads without uncaught errors", errors.length === 0, errors.slice(0, 2).join(" | "));
    dom.window.close();
  }
}

/* ------------------------------------------------- 6. generated-state gates */
/* ------------------------------------------------- 7. shell wiring + gestures */
async function testShellWiring() {
  section("[7] shell wiring: tiles, edge-swipe back, removal of fake duplicates");

  const { window } = loadShell();
  await new Promise((r) => setTimeout(r, 1800));
  const App = window.App;
  const doc = window.document;
  const W = window.innerWidth;

  // The four suite apps must be reachable from the home screen. Before this
  // wiring they existed on disk but no tile pointed at them.
  const tiles = (App.apps || []).filter((a) => /^aegis:\/\/asset\//.test(a.action || ""));
  check("home exposes one tile per suite app", tiles.length === APPS.length, String(tiles.length));
  const tileFiles = tiles.map((t) => t.action.split("/").pop());
  check(
    "every home tile names a file that ships",
    tileFiles.every((f) => fs.existsSync(path.join(ASSETS, f))),
    tileFiles.join(", ")
  );
  check(
    "every suite app has a home tile",
    APPS.every((n) => tileFiles.includes(n + ".html")),
    tileFiles.join(", ")
  );

  // These two tiles were fake duplicates of real apps: a Files tile on a bare
  // aegis://fs/ and a Web tile on an external https:// url. Opening either left
  // the shell rather than the app, so they were removed.
  check(
    "no tile points at a bare aegis://fs/",
    !(App.apps || []).some((a) => a.action === "aegis://fs/" || a.action === "aegis://fs")
  );
  check(
    "no tile points at an external https:// url",
    !(App.apps || []).some((a) => /^https?:\/\//.test(a.action || ""))
  );

  // Edge-swipe back. The iframe swallows touches, so these strips sit above the
  // frame; a tap near the edge must pass through, not be eaten.
  const layer = doc.querySelector("#edge-layer");
  check("edge layer exists", !!layer);
  if (!layer) return;

  App.syncEdgeLayer();
  check("strips are inert on the home screen", layer.classList.contains("idle"));

  await App.resolve("aegis://asset/darkith-omega-omni-player.html");
  await new Promise((r) => setTimeout(r, 200));
  check("strips arm once an app is on screen", !layer.classList.contains("idle"));

  let backs = 0;
  let forwards = 0;
  const realBack = App.back;
  const realForward = App.forward;
  App.back = function () { backs++; return true; };
  App.forward = function () { forwards++; return true; };

  const mk = (type, x, y) =>
    new window.PointerEvent(type, { clientX: x, clientY: y, pointerId: 1, bubbles: true, cancelable: true });
  /* Returns which of the two the gesture drove, so a strip wired to the wrong
     one is a failure rather than a pass: both counters must be read. */
  const swipe = (sel, x0, x1, dy) => {
    backs = 0;
    forwards = 0;
    const z = doc.querySelector(sel);
    if (!z) return { back: false, forward: false };
    z.dispatchEvent(mk("pointerdown", x0, 300));
    z.dispatchEvent(mk("pointermove", (x0 + x1) / 2, 300 + (dy || 0) / 2));
    z.dispatchEvent(mk("pointermove", x1, 300 + (dy || 0)));
    z.dispatchEvent(mk("pointerup", x1, 300 + (dy || 0)));
    return { back: backs > 0, forward: forwards > 0 };
  };

  const leftSwipe = swipe(".edge-back.left", 5, W * 0.4, 0);
  check("right-swipe from the left edge goes back", leftSwipe.back && !leftSwipe.forward, JSON.stringify(leftSwipe));
  const rightSwipe = swipe(".edge-back.right", W - 5, W - W * 0.4, 0);
  check("left-swipe from the right edge goes forward", rightSwipe.forward && !rightSwipe.back, JSON.stringify(rightSwipe));
  check("a tap near the edge does not go back", !swipe(".edge-back.left", 5, W * 0.005, 0).back);
  check("a small drag does not go back", !swipe(".edge-back.left", 5, W * 0.06, 0).back);
  check("a mostly-vertical drag does not go back", !swipe(".edge-back.left", 5, W * 0.03, 140).back);
  check(
    "gesture indicators are cleared afterwards",
    doc.querySelectorAll(".edge-back.on, #edge-hint.on").length === 0,
    String(doc.querySelectorAll(".edge-back.on, #edge-hint.on").length)
  );

  App.back = realBack;
  App.forward = realForward;
  App.winList().slice().forEach((w) => App.winClose(w.id));
  App.syncEdgeLayer();
  check("strips go inert again after every window closes", layer.classList.contains("idle"));
}

async function testGeneratedState() {
  section("[6] generated state is current and single-valued");
  const { spawnSync } = require("child_process");
  const gen = spawnSync("python3", [path.join(ROOT, "build", "inject_synchrony.py"), "--check"], {
    encoding: "utf8",
  });
  check(
    "inject_synchrony --check passes",
    gen.status === 0,
    (gen.stdout || gen.stderr || "").trim().split("\n").pop()
  );

  // The shell's allow-list is the security boundary for nav: it is what stops
  // "../../etc/passwd" from being resolved as an asset. Every entry must name a
  // file that ships, and every suite app that ships should be reachable.
  const shell = fs.readFileSync(path.join(ASSETS, "homekeeper.html"), "utf8");
  // Accept both the bare literal and the null-prototype form: the invariant is a
  // declared allow-list, not the spelling that declares it.
  const table = shell.match(/const APP_ASSETS\s*=\s*(?:Object\.assign\(\s*Object\.create\(null\)\s*,\s*)?\{([^}]*)\}/);
  check("shell declares an app allow-list", !!table);
  /* A plain object inherits from Object.prototype, so APP_ASSETS["__proto__"] is
     an object rather than undefined and the key "resolves" to a route nobody
     declared. The allow-list must own exactly its four keys and nothing else. */
  const nullProto = /const APP_ASSETS\s*=\s*Object\.assign\(\s*Object\.create\(null\)\s*,/.test(shell);
  check("allow-list inherits no keys (null prototype)", nullProto,
        nullProto ? "" : "APP_ASSETS is a plain object: __proto__/constructor resolve as apps");
  if (table) {
    const entries = [...table[1].matchAll(/(\w+)\s*:\s*["']([^"']+)["']/g)].map((m) => [m[1], m[2]]);
    const missing = entries.filter(([, f]) => !fs.existsSync(path.join(ASSETS, f)));
    check("every allow-list entry ships", missing.length === 0, missing.map(([k, f]) => k + "->" + f).join(", "));
    check(
      "allow-list covers exactly the suite apps",
      entries.length === APPS.length,
      entries.map(([k]) => k).join(",") + " vs " + APPS.length + " apps"
    );
  }

  // Opening a suite app with a handoff query must keep its human name. The title
  // lookup compares the resolved file, not the full uri, or every ?file= handoff
  // opens a tab titled "darkith-omega-file-commander.html".
  const shellDom = loadShell();
  const shellWin = shellDom.window;
  await shellWin.App.resolve("aegis://asset/darkith-omega-file-commander.html?file=%2Fsdcard%2Fx.txt");
  await new Promise((r) => setTimeout(r, 150));
  const opened = shellWin.App.winList().pop() || {};
  check("query handoff keeps the app's name", opened.title === "File Commander", String(opened.title));
  check(
    "query handoff keeps the query on the uri",
    /\?file=%2Fsdcard%2Fx\.txt$/.test(opened.uri || ""),
    String(opened.uri)
  );

  // The generator owns the clock. A second one means a stray was hand-stamped
  // outside the markers, which is how two overlapping overlays shipped.
  for (const name of APPS) {
    const src = fs.readFileSync(path.join(ASSETS, name + ".html"), "utf8");
    const clocks = (src.match(/id="omega-clock"/g) || []).length;
    check(name + ": exactly one generated clock in source", clocks === 1, String(clocks));
  }
}

/* A tile that renders is not a tile that opens. The dock, conveyor and vertical
   conveyor all emit `data-act="app" data-id=… data-action=…`, and the delegated
   handler answers with `case'app': resolve(d.action)`. Nothing above this point
   clicks one, so a tile could render with a dead or misdirected action and every
   other check would stay green. This drives the real element instead. */
async function testTilesActuallyOpen() {
  section("[6] tapping each tile opens its own app");
  const { window } = loadShell();
  const doc = window.document;
  const App = window.App;
  window.darkith = new Proxy({}, {
    get: () => () => ({ ok: true, v: "" }),
    has: () => true,
  });
  App.renderDock();
  await new Promise((r) => setTimeout(r, 250));

  const want = {
    app_browser: "darkith-omega-diamondkeep.html",
    app_omni: "darkith-omega-omni-player.html",
    app_files: "darkith-omega-file-commander.html",
    app_termkit: "darkith-omega-termkit.html",
  };

  for (const [id, file] of Object.entries(want)) {
    App.winList().slice().forEach((w) => { try { App.winClose(w.id) } catch (_) {} });
    const tile = doc.querySelector('[data-act="app"][data-id="' + id + '"]');
    check("a real tile is rendered for " + id, !!tile);
    if (!tile) continue;
    /* The element's own action attribute must name the app, or the click is a
       lie even if some other path would have opened the right thing. */
    check(
      id + " tile carries its own action",
      String(tile.getAttribute("data-action")).indexOf(file) >= 0,
      String(tile.getAttribute("data-action"))
    );
    tile.dispatchEvent(new window.MouseEvent("click", { bubbles: true, cancelable: true }));
    await new Promise((r) => setTimeout(r, 60));
    const opened = App.winList().filter((w) => !w.bin);
    check(
      "tapping " + id + " opens " + file,
      opened.length === 1 && String(opened[0].uri).indexOf(file) >= 0,
      JSON.stringify(opened.map((w) => w.uri))
    );
  }
}

/* Every suite app must open by every key a caller can pass, land in the in-frame
   viewer (where window.darkith exists), and never be handed to the native WebView.
   The Omni tile is app_omni while its asset key is "media"; a strict tile lookup
   reported "not installed" for an app that ships in the APK. */
async function testAllFourAppsOpen() {
  section("all four suite apps open by every key form");
  const { window } = loadShell();
  const App = window.App;
  const calls = [];
  window.darkith = new Proxy({}, {
    get: (_t, name) => (...a) => { calls.push(String(name)); return { ok: true, v: "" }; },
    has: () => true,
  });
  const keys = [
    ["termkit", "darkith-omega-termkit.html"],
    ["browser", "darkith-omega-diamondkeep.html"],
    ["files", "darkith-omega-file-commander.html"],
    ["media", "darkith-omega-omni-player.html"],
    ["omni", "darkith-omega-omni-player.html"],
  ];
  for (const [key, file] of keys) {
    calls.length = 0;
    /* Apps open as floating windows (the v5.5.9 layer replaces openTab), so the
       proof is a window whose uri names the asset, not a viewer tab. */
    App.winList().slice().forEach((w) => { try { App.winClose(w.id) } catch (_) {} });
    try { App.closeDrawer() } catch (_) {}
    await App.openSuiteApp(key);
    const opened = App.winList().filter((w) => !w.bin);
    check(
      "openSuiteApp('" + key + "') opens " + file,
      opened.length === 1 && String(opened[0].uri).indexOf(file) >= 0,
      JSON.stringify(opened.map((w) => w.uri))
    );
    check(
      "openSuiteApp('" + key + "') stays in-frame (never the native browser)",
      calls.indexOf("browserOpen") < 0,
      JSON.stringify(calls)
    );
  }

  /* The allow-list is a lookup table, and a plain object inherits from
     Object.prototype: APP_ASSETS["__proto__"] is not undefined, it is an object,
     so the key "resolved" and opened aegis://asset/[object Object]. An inherited
     key is not an installed app. Non-strings are refused outright, so an object
     with a hostile toString cannot smuggle a key either. */
  const hostile = ["__proto__", "constructor", "prototype", "toString", "valueOf",
                   "hasOwnProperty", "../../etc/passwd", "<script>x</script>",
                   { toString: () => "termkit" }, ["termkit"], null, undefined, 0, true];
  for (const bad of hostile) {
    calls.length = 0;
    App.winList().slice().forEach((w) => { try { App.winClose(w.id) } catch (_) {} });
    let threw = null;
    try { await App.openSuiteApp(bad); } catch (e) { threw = e && e.message; }
    const opened = App.winList().filter((w) => !w.bin);
    const label = typeof bad === "string" ? JSON.stringify(bad) : Object.prototype.toString.call(bad);
    check(
      "openSuiteApp refuses inherited/foreign key " + label,
      !threw && opened.length === 0,
      (threw ? "threw " + threw : "") + " opened=" + JSON.stringify(opened.map((w) => w.uri))
    );
  }
}

/* ------------------------------------------------------------------- driver */
(async () => {
  testNoDeadLinks();
  await testNavControls();
  await testShell();
  testBridgeCalls();
  testBrowserLoadsPages();
  testBridgeReachableFromFrame();
  testStructure();
  await testGeneratedState();
  await testShellWiring();
  await testTilesActuallyOpen();
  await testAllFourAppsOpen();

  console.log("\n" + (failed ? failed + " FAILURES" : "ALL PASS") + " (" + total + " checks)");
  process.exit(failed ? 1 : 0);
})().catch((e) => {
  console.error("harness crashed:", e);
  process.exit(1);
});
