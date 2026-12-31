"use strict";
// tools/test_nav_gestures.js — jsdom PointerEvent test proving:
//   1. Left edge swipe calls back() and moves forward history onto fwdStack
//   2. Right edge swipe calls forward() and shrinks fwdStack (NOT a duplicate back())
//   3. Rapid native system echo (popstate / hkBack) within 280ms of an edge gesture does NOT double-pop,
//      while hkHome() still unwinds multi-layer state cleanly.
const fs = require("fs");
const path = require("path");
let JSDOM, VirtualConsole;
try {
  ({ JSDOM, VirtualConsole } = require("jsdom"));
} catch (e) {
  console.log("SKIP: jsdom not installed — test_nav_gestures NOT run");
  process.exit(3);
}

const ROOT = path.resolve(__dirname, "..");
const HK = path.join(ROOT, "app/src/main/assets/homekeeper.html");

let pass = 0, fail = 0;
function ok(cond, msg, extra) {
  if (cond) { pass++; console.log("PASS " + msg); }
  else { fail++; console.log("FAIL " + msg + (extra ? " :: " + extra : "")); }
}

const vc = new VirtualConsole();
const dom = new JSDOM(fs.readFileSync(HK, "utf8"), {
  runScripts: "dangerously",
  virtualConsole: vc,
  pretendToBeVisual: true,
  url: "file:///android_asset/homekeeper.html",
  beforeParse(w) {
    w.innerWidth = 360;
    w.innerHeight = 800;
    w.HTMLCanvasElement.prototype.getContext = function () {
      return new Proxy({}, { get: (t, k) => (k === "canvas" ? this : () => {}) });
    };
    if (!w.matchMedia) {
      w.matchMedia = () => ({
        matches: false,
        addListener() {},
        removeListener() {},
        addEventListener() {},
        removeEventListener() {}
      });
    }
    if (!w.PointerEvent) {
      class PolyPointerEvent extends w.Event {
        constructor(type, init = {}) {
          super(type, init);
          this.clientX = Number(init.clientX || 0);
          this.clientY = Number(init.clientY || 0);
          this.pointerId = Number(init.pointerId || 1);
        }
      }
      w.PointerEvent = PolyPointerEvent;
    }
    if (w.Element && !w.Element.prototype.animate) {
      w.Element.prototype.animate = function () {
        const anim = {
          _onf: null,
          finished: Promise.resolve(),
          cancel() { anim._onf = null; },
          finish() { const fn = anim._onf; anim._onf = null; if (fn) fn(); },
          set onfinish(fn) {
            anim._onf = fn;
            if (typeof fn === "function") queueMicrotask(() => { if (anim._onf === fn) fn(); });
          },
          get onfinish() { return anim._onf; }
        };
        return anim;
      };
    }
  }
});

setTimeout(() => {
  const w = dom.window;
  const App = w.App;
  const leftZone = w.document.querySelector(".edge-back.left");
  const rightZone = w.document.querySelector(".edge-back.right");

  function swipe(zone, startX, endX) {
    zone.dispatchEvent(new w.PointerEvent("pointerdown", { bubbles: true, clientX: startX, clientY: 360, pointerId: 7 }));
    zone.dispatchEvent(new w.PointerEvent("pointermove", { bubbles: true, clientX: (startX + endX) / 2, clientY: 360, pointerId: 7 }));
    zone.dispatchEvent(new w.PointerEvent("pointerup", { bubbles: true, clientX: endX, clientY: 360, pointerId: 7 }));
  }

  // Navigate home -> settings -> bridge
  App.nav("settings");
  App.nav("bridge");
  ok(App.view === "bridge" && App.fwdStack.length === 0,
    "setup: navigated home -> settings -> bridge",
    JSON.stringify({ view: App.view, stack: App.navStack, fwd: App.fwdStack }));

  // 1. Left edge swipe back -> settings, fwdStack grows by 1
  swipe(leftZone, 4, 180);
  ok(App.view === "settings" && App.fwdStack.length === 1 && App.fwdStack[0] === "bridge",
    "left edge swipe: went back to settings and pushed bridge to fwdStack",
    JSON.stringify({ view: App.view, stack: App.navStack, fwd: App.fwdStack }));

  // 2. Right edge swipe forward -> bridge, fwdStack shrinks to 0!
  swipe(rightZone, 356, 160);
  ok(App.view === "bridge" && App.fwdStack.length === 0,
    "right edge swipe: went forward to bridge and shrank fwdStack to 0",
    JSON.stringify({ view: App.view, stack: App.navStack, fwd: App.fwdStack }));

  // 3. Gesture echo singularity: wait > 350ms, swipe left once, then simulate native popstate/hkBack echo immediately
  setTimeout(() => {
    swipe(leftZone, 4, 180);
    const viewAfterSwipe = App.view;
    w.dispatchEvent(new w.PopStateEvent("popstate", { state: { hk: 1 } }));
    w.hkBack();
    ok(viewAfterSwipe === "settings" && App.view === "settings",
      "gesture singularity: immediate native popstate/hkBack echo after edge swipe did NOT double-pop to home",
      JSON.stringify({ viewAfterSwipe, viewAfterEcho: App.view, stack: App.navStack }));

    // 4. hkHome unwinds multiple layers immediately without throttling
    App.nav("bridge");
    App.openDrawer();
    const unwound = w.hkHome();
    ok(unwound === true && App.view === "home" && App.drawerP === 0,
      "hkHome: multi-layer HOME unwind bypasses echo throttle cleanly",
      JSON.stringify({ unwound, view: App.view, drawerP: App.drawerP }));

    console.log(`\nRESULT: ${pass}/${pass + fail} ${fail ? "FAIL" : "PASS"}`);
    process.exit(fail ? 1 : 0);
  }, 380);
}, 700);
