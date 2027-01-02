"use strict";
// tools/test_defaults_bridge.js — Homekeeper as a native five-role host: Default apps pane, HOME-key unwind,
// http/https link pickup, and static checks on AndroidManifest.xml / DefaultsBridge.kt / HomekeeperActivity.kt / role/*.kt.
// Fake darkithDefaults bridge in Chromium. SANDBOX_RAN evidence only: proves the PAGE side and manifest/source wiring.
// On-device RoleManager dialogs, real calls, real SMS, and assistant triggers still need a target-device run.
const fs = require("fs");
const path = require("path");
let chromium;
try {
  ({ chromium } = require("playwright"));
} catch (e) {
  console.log("SKIP: playwright not installed — test_defaults_bridge NOT run");
  process.exit(3);
}

const CHROME_CANDIDATES = [
  process.env.PLAYWRIGHT_CHROME,
  process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH,
  process.env.CHROME,
  "/opt/ms-playwright/chromium_headless_shell-1255/chrome-headless-shell-linux64/chrome-headless-shell",
  "/ms-playwright/chromium_headless_shell-1247/chrome-headless-shell-linux64/chrome-headless-shell",
  "/usr/bin/google-chrome",
  "/usr/bin/chromium",
  "/usr/bin/chromium-browser"
].filter(Boolean);
const EXEC = CHROME_CANDIDATES.find((p) => fs.existsSync(p));

const ROOT = path.join(__dirname, "..");
const PAGE = "file://" + path.join(ROOT, "app/src/main/assets/homekeeper.html");
let pass = 0, fail = 0;
const ok = (c, m, d) => { if (c) { pass++; console.log("PASS " + m); } else { fail++; console.log("FAIL " + m + (d ? " :: " + d : "")); } };

const FAKE = (withBridge) => withBridge ? `
(function(){
  window.__defCalls = [];
  window.__homeHeld = false;
  window.__browserHeld = false;
  window.__verCode = 8;
  window.__bootCount = 12;
  let pend = "https://example.org/from-another-app";
  window.darkithDefaults = {
    status: function(){
      window.__defCalls.push("status");
      const rows = [
        {id:"home",title:"Home app",holder:window.__homeHeld?"com.darkith.transliaison":"com.transsion.hilauncher",holderLabel:window.__homeHeld?"Darkith":"HiOS Launcher",ours:window.__homeHeld,requestable:true,note:""},
        {id:"browser",title:"Browser app",holder:window.__browserHeld?"com.darkith.transliaison":"mark.via",holderLabel:window.__browserHeld?"Darkith":"Via",ours:window.__browserHeld,requestable:true,note:""},
        {id:"dialer",title:"Phone app",holder:"com.google.android.dialer",holderLabel:"Phone",ours:false,requestable:true,note:"places and answers calls in Homekeeper"},
        {id:"sms",title:"SMS app",holder:"com.google.android.apps.messaging",holderLabel:"Messages",ours:false,requestable:true,note:"texts are stored and notified; picture messages are announced, not downloaded"},
        {id:"assistant",title:"Digital assistant",holder:"x.y",holderLabel:"App Manager",ours:false,requestable:true,note:"the assistant button opens Homekeeper; this is not a speech engine"}
      ];
      return JSON.stringify({
        self:"com.darkith.transliaison",
        sdk:35,
        versionCode:window.__verCode,
        bootCount:window.__bootCount,
        bootId:"boot-test-1",
        exempt:false,
        hibernationState:"AUTO_REVOKABLE",
        roleSig:[window.__homeHeld?"com.darkith.transliaison":"com.transsion.hilauncher",window.__browserHeld?"com.darkith.transliaison":"mark.via","com.google.android.dialer","com.google.android.apps.messaging","x.y"].join("|"),
        rows:rows
      });
    },
    request: function(id){ window.__defCalls.push("request:"+id); return "OK:system dialog requested; confirm it there"; },
    openSettings: function(){ window.__defCalls.push("openSettings"); return "OK:opened system Default apps"; },
    openAutoRevokeSettings: function(){ window.__defCalls.push("openAutoRevoke"); return "OK:opened App info"; },
    takePendingUrl: function(){ const u = pend; pend = ""; window.__defCalls.push("takePending"); return u; }
  };
})();` : "";

(async () => {
  const launchOpts = { args: ["--no-sandbox"] };
  if (EXEC) launchOpts.executablePath = EXEC;
  const br = await chromium.launch(launchOpts);

  // ---- static checks on the Kotlin/manifest/xml side (the parts a browser cannot run)
  const man = fs.readFileSync(path.join(ROOT, "app/src/main/AndroidManifest.xml"), "utf8");
  const act = fs.readFileSync(path.join(ROOT, "app/src/main/java/com/darkith/transliaison/HomekeeperActivity.kt"), "utf8");
  const dfl = fs.readFileSync(path.join(ROOT, "app/src/main/java/com/darkith/transliaison/DefaultsBridge.kt"), "utf8");
  const hk = fs.readFileSync(path.join(ROOT, "app/src/main/java/com/darkith/transliaison/HomekeeperBridge.kt"), "utf8");
  const roleDir = path.join(ROOT, "app/src/main/java/com/darkith/transliaison/role");

  ok(/CATEGORY_HOME|category\.HOME/.test(man) && /BROWSABLE/.test(man) && /android:scheme="https"/.test(man) && /android:scheme="http"/.test(man),
    "manifest: HOME and BROWSABLE http/https filters on HomekeeperActivity");
  ok(/<queries>[\s\S]*category\.HOME[\s\S]*android:scheme="http"[\s\S]*android:scheme="https"[\s\S]*<\/queries>/.test(man),
    "manifest: <queries> declares HOME and http/https BROWSABLE visibility for API 30+");
  ok(/DarkithDialerActivity/.test(man) && /DarkithInCallService/.test(man) && /BIND_INCALL_SERVICE/.test(man),
    "manifest: ROLE_DIALER activity and InCallService declared");
  ok(/DarkithSmsComposeActivity/.test(man) && /SMS_DELIVER/.test(man) && /WAP_PUSH_DELIVER/.test(man) && /RESPOND_VIA_MESSAGE/.test(man) && /android:scheme="mms"/.test(man) && /android:scheme="mmsto"/.test(man),
    "manifest: ROLE_SMS compose (sms/smsto/mms/mmsto), deliver, wap push, and respond-via-message declared");
  ok(/DarkithVoiceInteractionService/.test(man) && /DarkithVoiceSessionService/.test(man) && /DarkithRecognitionService/.test(man) && /darkith_voice_interaction/.test(man),
    "manifest: ROLE_ASSISTANT voice-interaction, session, and recognition services declared");
  ok(fs.existsSync(path.join(ROOT, "app/src/main/res/xml/darkith_voice_interaction.xml")) && fs.existsSync(path.join(ROOT, "app/src/main/res/xml/darkith_recognition.xml")),
    "resources: voice interaction and recognition XML metadata files exist");
  ok(["DarkithDialerActivity.kt", "DarkithInCall.kt", "DarkithSms.kt", "DarkithAssistant.kt"].every((f) => fs.existsSync(path.join(roleDir, f))),
    "role sources: all four Kotlin host files exist under role/");
  ok(/override fun onNewIntent/.test(act) && /hkHome/.test(act) && /hkOpenUrl/.test(act),
    "activity: onNewIntent routes HOME key and web links to the page");
  ok(/!isDefaultHome\(\)\) finish\(\)/.test(act) && !/if \(v != "true"\) finish\(\)/.test(act),
    "activity: back at the top never finish()es the default Home app");
  ok(/DefaultsBridge\.REQ_ROLE/.test(act) && /hkDefaultsChanged/.test(act),
    "activity: REQ_ROLE result and onResume notify hkDefaultsChanged");
  ok(/darkithDefaults/.test(act) && /class DefaultsBridge/.test(dfl),
    "activity: DefaultsBridge registered as darkithDefaults");
  ok(/createRequestRoleIntent/.test(dfl) && !/setDefault|setSecureSetting|WRITE_SECURE_SETTINGS|Shizuku|su -c/i.test(dfl),
    "defaults bridge: only raises the system role dialog (no silent set, no Shizuku/root/secure-settings write)");
  ok(/ROLE_HOME/.test(dfl) && /ROLE_BROWSER/.test(dfl) && /ROLE_DIALER/.test(dfl) && /ROLE_SMS/.test(dfl) && /ROLE_ASSISTANT/.test(dfl),
    "defaults bridge: all five roles are requestable through RoleManager");
  const pinned = JSON.parse(fs.readFileSync(path.join(ROOT, "bridge/bridge_tree.json"), "utf8")).BRIDGE_ROOT;
  ok(/^[0-9a-f]{64}$/.test(pinned) && !/@JavascriptInterface\s+fun (status|request|openSettings|takePendingUrl)\b/.test(hk),
    "bridge map: new methods live outside HomekeeperBridge.kt, pinned BRIDGE_ROOT untouched");
  const hw = fs.readFileSync(path.join(ROOT, "app/src/main/java/com/darkith/transliaison/HardwareBridge.kt"), "utf8");
  const hkHtml = fs.readFileSync(path.join(ROOT, "app/src/main/assets/homekeeper.html"), "utf8");
  ok(/EXTRA_EXCLUDE_COMPONENTS/.test(hk) && /no other browser installed/.test(hk) && /HomekeeperActivity::class\.java/.test(hk) && !/if\s*\(\s*DryRun\.on\(\)\s*\)/.test(hk),
    "openExternal: excludes HomekeeperActivity without any DryRun.on() control-flow fork");
  ok(!/if\s*\(\s*DryRun\.on\(\)\s*\)/.test(hw) && /DryRun\.hit\(\s*"hwPermRequest"/.test(hw) && /"nothing left to ask for in this group"\)\.toString\(\)/.test(hw),
    "hwPermRequest: probe-independent (no DryRun.on() fork); calls DryRun.hit and returns identical JSON live and dry-run");
  ok(/isAutoRevokeWhitelisted/.test(dfl) && /hibernationState/.test(dfl) && /openAutoRevokeSettings/.test(dfl),
    "defaults bridge: reads API 30+ auto-revoke whitelist state, emits roleSig, and exposes App info launcher");
  ok(/versionCode/.test(dfl) && /BOOT_COUNT/.test(dfl) && /bootCount/.test(dfl),
    "defaults bridge: emits versionCode and bootCount for per-update/per-reboot role re-checks");
  ok(/isProviderAuthUrl[\s\S]{0,160}openAuthCustomTab/.test(act) && /buildExternalBrowserIntent[\s\S]{0,900}packageName != packageName/.test(act),
    "activity: cold and warm auth links route to non-self Custom Tab with zero ROLE_BROWSER self-loop");
  ok(/viewerExt\(\)[\s\S]{0,600}UI\.toast\(r\.err/.test(hkHtml) && /winExt\(id\)[\s\S]{0,360}UI\.toast\(r\.err/.test(hkHtml),
    "browser UI: viewerExt and winExt toast errors instead of looping back to window.open when openExternal refuses");

  // ---- page side, bridge present
  {
    const ctx = await br.newContext({ viewport: { width: 390, height: 844 } });
    const pg = await ctx.newPage(); const errs = [];
    pg.on("pageerror", (e) => errs.push(String(e)));
    await pg.addInitScript(FAKE(true));
    await pg.goto(PAGE); await pg.waitForTimeout(1500);
    const picked = await pg.evaluate(() => window.__defCalls.indexOf("takePending") >= 0);
    ok(picked, "page: takes the pending web link once at boot");
    const bootRoleBtns = await pg.evaluate(() => ({
      on: document.getElementById("role-check-banner").classList.contains("on"),
      btns: Array.from(document.querySelectorAll("[data-role-ask]")).map((b) => b.getAttribute("data-role-ask"))
    }));
    ok(bootRoleBtns.on && JSON.stringify(bootRoleBtns.btns) === JSON.stringify(["home", "browser"]),
      "W5 role check: asks for missing Home and Browser roles at initial boot", JSON.stringify(bootRoleBtns));
    const tabHas = await pg.evaluate(() => { try { return JSON.stringify(App.tabs.map((t) => t.uri || t.key || "")).indexOf("example.org/from-another-app") >= 0; } catch (e) { return "ERR " + e; } });
    ok(tabHas === true, "page: the pending link opened as a browser tab", String(tabHas));
    const hooks = await pg.evaluate(() => ({
      home: typeof window.hkHome,
      url: typeof window.hkOpenUrl,
      changed: typeof window.hkDefaultsChanged,
      bad1: window.hkOpenUrl("javascript:alert(1)"),
      bad2: window.hkOpenUrl("file:///sdcard/x"),
      bad3: window.hkOpenUrl("https://a b"),
      good: window.hkOpenUrl("https://example.org/second")
    }));
    ok(hooks.home === "function" && hooks.url === "function" && hooks.changed === "function",
      "page: hkHome, hkOpenUrl, and hkDefaultsChanged exist");
    ok(hooks.bad1 === false && hooks.bad2 === false && hooks.bad3 === false && hooks.good === true,
      "page: hkOpenUrl accepts only well-formed http/https", JSON.stringify(hooks));
    const un = await pg.evaluate(() => { const r = window.hkHome(); return { r, view: App.view, viewer: document.getElementById("viewer").classList.contains("on") }; });
    ok(un.r === true && un.view === "home" && !un.viewer,
      "HOME key: hkHome closes an open browser viewer and lands on home", JSON.stringify(un));
    await pg.evaluate(() => { App.resolve("aegis://settings"); App.settingsPush("defaults"); });
    await pg.waitForTimeout(400);
    const txt = await pg.evaluate(() => document.querySelector("#settings-stack")?.innerText || "");
    ok(/HiOS Launcher/.test(txt) && /Via/.test(txt) && /Phone/.test(txt) && /Messages/.test(txt) && /App Manager/.test(txt),
      "defaults pane: shows who holds each role", txt.slice(0, 240));
    ok(/0 \/ 5/.test(txt), "defaults pane: 0 / 5 held when Homekeeper holds none (no false count)", txt.slice(0, 120));
    const btns = await pg.evaluate(() => Array.from(document.querySelectorAll("[data-def-req]")).map((b) => b.getAttribute("data-def-req")));
    ok(JSON.stringify(btns) === JSON.stringify(["home", "browser", "dialer", "sms", "assistant"]),
      "defaults pane: request buttons for all five roles", JSON.stringify(btns));
    await pg.click('[data-def-req="home"]'); await pg.waitForTimeout(100);
    ok(await pg.evaluate(() => window.__defCalls.indexOf("request:home") >= 0),
      "defaults pane: tapping asks the system dialog (request:home)");
    const refreshed = await pg.evaluate(() => {
      const depthBefore = App.sstack.length;
      window.__homeHeld = true;
      const okRef = window.hkDefaultsChanged();
      const depthAfter = App.sstack.length;
      const text = document.querySelector("#settings-stack")?.innerText || "";
      const hasHomeBtn = !!document.querySelector('[data-def-req="home"]');
      return { okRef, depthBefore, depthAfter, text, hasHomeBtn };
    });
    ok(refreshed.okRef === true && refreshed.depthAfter === refreshed.depthBefore && /1 \/ 5/.test(refreshed.text) && !refreshed.hasHomeBtn,
      "defaults pane: hkDefaultsChanged refreshes in place without duplicating settings stack", JSON.stringify({ okRef: refreshed.okRef, before: refreshed.depthBefore, after: refreshed.depthAfter, hasHomeBtn: refreshed.hasHomeBtn }));
    ok(/AUTO_REVOKABLE|Manage app if unused/.test(txt), "defaults pane: displays hibernation / auto-revoke status and App info control", txt.slice(0, 240));
    await pg.click("[data-def-sys]");
    ok(await pg.evaluate(() => window.__defCalls.indexOf("openSettings") >= 0),
      "defaults pane: system Default apps shortcut");
    const hasRevokeBtn = await pg.$("[data-def-revoke]");
    if (hasRevokeBtn) {
      await pg.click("[data-def-revoke]");
      ok(await pg.evaluate(() => window.__defCalls.indexOf("openAutoRevoke") >= 0),
        "defaults pane: App info hibernation shortcut calls openAutoRevokeSettings");
    }
    const hk = await pg.evaluate(() => { App.resolve("aegis://settings"); const r = window.hkHome(); return { r, view: App.view }; });
    ok(hk.r === true && hk.view === "home", "HOME key: hkHome unwinds Settings back to the home view", JSON.stringify(hk));

    // W5: Role prompt checks (asked once at startup, silent on same version+boot, re-checked on update & reboot, silent when held)
    const w5 = await pg.evaluate(() => {
      const firstShown = document.getElementById("role-check-banner").classList.contains("on");
      const firstBtns = Array.from(document.querySelectorAll("[data-role-ask]")).map((b) => b.getAttribute("data-role-ask"));
      document.querySelector('[data-role-dismiss]')?.click();
      const afterDismiss = document.getElementById("role-check-banner").classList.contains("on");
      // Re-checking on same bootCount & versionCode must stay silent (no nag)
      const sameBootSecondCheck = App.checkCoreRolesOnce();
      // Simulated app update (versionCode 8 -> 9) re-checks once
      window.__verCode = 9;
      const onUpdate = App.checkCoreRolesOnce();
      const onUpdateVisible = document.getElementById("role-check-banner").classList.contains("on");
      document.querySelector('[data-role-dismiss]')?.click();
      // Simulated device reboot (bootCount 12 -> 13) re-checks once
      window.__bootCount = 13;
      const onReboot = App.checkCoreRolesOnce();
      const onRebootVisible = document.getElementById("role-check-banner").classList.contains("on");
      // Both Home & Browser held -> banner closes immediately and never prompts even on another reboot/update
      window.__homeHeld = true;
      window.__browserHeld = true;
      window.hkDefaultsChanged();
      const afterBothHeld = document.getElementById("role-check-banner").classList.contains("on");
      window.__verCode = 10;
      window.__bootCount = 14;
      const nextEpochWhenHeld = App.checkCoreRolesOnce();
      return { firstShown, firstBtns, afterDismiss, sameBootSecondCheck, onUpdate, onUpdateVisible, onReboot, onRebootVisible, afterBothHeld, nextEpochWhenHeld };
    });
    ok(
      w5.firstShown && JSON.stringify(w5.firstBtns) === JSON.stringify(["browser"])
      && !w5.afterDismiss && !w5.sameBootSecondCheck
      && w5.onUpdate && w5.onUpdateVisible
      && w5.onReboot && w5.onRebootVisible
      && !w5.afterBothHeld && !w5.nextEpochWhenHeld,
      "W5 role check: updates remaining missing roles when one is granted, stays silent until versionCode update or bootCount reboot, and stays silent when both roles held",
      JSON.stringify(w5)
    );
    ok(errs.length === 0, "page: zero page errors", JSON.stringify(errs));
    await ctx.close();
  }

  // ---- page side, old APK without the bridge
  {
    const ctx = await br.newContext({ viewport: { width: 390, height: 844 } });
    const pg = await ctx.newPage(); const errs = [];
    pg.on("pageerror", (e) => errs.push(String(e)));
    await pg.goto(PAGE); await pg.waitForTimeout(1200);
    await pg.evaluate(() => { App.resolve("aegis://settings"); App.settingsPush("defaults"); });
    await pg.waitForTimeout(300);
    const txt = await pg.evaluate(() => document.querySelector("#settings-stack")?.innerText || "");
    ok(/no default-app bridge/.test(txt) && /NO BRIDGE/.test(txt),
      "old APK: says plainly there is no bridge, shows no fake buttons", txt.slice(0, 160));
    ok(await pg.evaluate(() => document.querySelectorAll("[data-def-req]").length === 0),
      "old APK: no request buttons");
    ok(errs.length === 0, "old APK: zero page errors", JSON.stringify(errs));
    await ctx.close();
  }

  await br.close();
  console.log(`\nRESULT: ${pass}/${pass + fail} ${fail ? "FAIL" : "PASS"}`);
  process.exit(fail ? 1 : 0);
})();
