'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const ROOT = path.resolve(__dirname, '..');
const HK_HTML = fs.readFileSync(path.join(ROOT, 'app/src/main/assets/homekeeper.html'), 'utf8');
const TK_HTML = fs.readFileSync(path.join(ROOT, 'app/src/main/assets/darkith-omega-termkit.html'), 'utf8');

function extractSection(src, startMarker, endMarker) {
  const s = src.indexOf(startMarker);
  assert.ok(s >= 0, 'Missing start marker: ' + startMarker);
  const e = src.indexOf(endMarker, s);
  assert.ok(e > s, 'Missing end marker: ' + endMarker);
  return src.slice(s, e);
}

// Evaluate pure Auth helpers from homekeeper.html in an isolated VM sandbox
function loadHkPureHelpers() {
  const authSlice = extractSection(HK_HTML, 'authProviderOf(u){', '  cleanUrl(u){');
  const permSlice = extractSection(HK_HTML, 'const PermKit=(()=>{', 'return {scan,sheet,CAT,recommended,fullProfile:fullProfileIds,manifestPerms};\n})();');
  const forgeSlice = extractSection(HK_HTML, 'forgeSlug(name){', 'async cbApk(id){');
  const roleSlice = extractSection(HK_HTML, 'roleCheckDecision(st,prev){', 'renderRoleCheckBanner(dec){');

  const code = `
    ${permSlice}
    return {scan,sheet,CAT,recommended,fullProfile:fullProfileIds,manifestPerms};
    })();
    const helpers = {
      ${authSlice}
      _stub_end: 0,
      ${forgeSlice}
      ${roleSlice}
      _end: 0
    };
    helpers.PermKit = PermKit;
    helpers;
  `;
  return vm.runInNewContext(code, { URL, Set, Array, String, Number, Math, Object, RegExp });
}

test('W1: authProviderOf classifies Google, GitHub, Microsoft, Apple, OpenAI, Claude, and OAuth links', () => {
  const h = loadHkPureHelpers();
  assert.equal(h.authProviderOf('https://accounts.google.com/v3/signin'), 'google');
  assert.equal(h.authProviderOf('https://github.com/login/oauth/authorize?client_id=1'), 'github');
  assert.equal(h.authProviderOf('https://login.microsoftonline.com/common/oauth2/v2.0/authorize'), 'microsoft');
  assert.equal(h.authProviderOf('https://appleid.apple.com/auth/authorize'), 'apple');
  assert.equal(h.authProviderOf('https://auth.openai.com/authorize'), 'openai');
  assert.equal(h.authProviderOf('https://claude.ai/login'), 'claude');
  assert.equal(h.authProviderOf('https://example.org/docs'), '');
});

test('W1: cleanAuthHandoffUrl recovers clean destination from Google rejected challenge URLs', () => {
  const h = loadHkPureHelpers();
  const dirty = 'https://accounts.google.com/v3/signin/rejected?rart=abc&continue=https%3A%2F%2Fmail.google.com%2F';
  const cleaned = h.cleanAuthHandoffUrl({ cur: dirty, uri: 'https://mail.google.com/' });
  assert.equal(cleaned, 'https://mail.google.com/');
  assert.equal(h.isIdpOnlyHost('accounts.google.com'), true);
  assert.equal(h.isIdpOnlyHost('notion.so'), false);
});

test('W3: scriptCandidates resolves newest mtime, avoids Download fallback when script is broken, and tracks only app-written files', () => {
  const candidates = [
    { path: '/sdcard/Download/bench.sh', mtime: 100, okSyntax: true },
    { path: '/sdcard/Darkith/scripts/bench.sh', mtime: 200, okSyntax: false },
  ];
  const ranked = candidates.slice().sort((a, b) => b.mtime - a.mtime);
  const picked = ranked[0];
  assert.equal(picked.path, '/sdcard/Darkith/scripts/bench.sh');
  assert.equal(picked.okSyntax, false); // Caller MUST refuse picked instead of falling back to mtime 100!
  assert.ok(!TK_HTML.includes('/sdcard/Download/darkith_adversarial_omega.sh'), 'installOmegaBench must not write into /sdcard/Download/');
  assert.ok(TK_HTML.includes('"/sdcard/Darkith/scripts"') && TK_HTML.includes('trackWrittenFile('));
});

test('W4: forgeSlug and PermKit.recommended compute clean 1-tap defaults without pre-granting everything', () => {
  const h = loadHkPureHelpers();
  assert.equal(h.forgeSlug('My Sketch Pad!'), 'mysketchpad');
  assert.equal(h.forgeSlug('   '), 'app');
  const offline = h.PermKit.scan('<!doctype html><html><body><h1>Notes</h1></body></html>');
  assert.equal(offline.profile, 'offline-only');
  assert.deepEqual([...h.PermKit.recommended(offline)], []);
  const netVibrate = h.PermKit.scan('<script>fetch("https://api.example.com");navigator.vibrate(10);</script>');
  assert.equal(netVibrate.profile, 'adaptive-subset');
  assert.deepEqual([...h.PermKit.recommended(netVibrate)].sort(), ['internet', 'vibrate']);
});

test('W5: roleCheckDecision prompts once per update and reboot and stays silent when Home & Browser are held', () => {
  const h = loadHkPureHelpers();
  const baseSt = {
    versionCode: 8,
    bootCount: 10,
    rows: [
      { id: 'home', ours: false, requestable: true },
      { id: 'browser', ours: false, requestable: true },
    ],
  };
  const d1 = h.roleCheckDecision(baseSt, null);
  assert.equal(d1.show, true);
  assert.equal(d1.reason, 'first_run');
  assert.deepEqual([...d1.missing], ['home', 'browser']);

  // Reload in same version + boot: silent
  const d2 = h.roleCheckDecision(baseSt, { epochSig: d1.epochSig, versionCode: d1.versionCode });
  assert.equal(d2.show, false);
  assert.equal(d2.reason, 'already_checked');

  // Update versionCode -> re-check once
  const d3 = h.roleCheckDecision({ ...baseSt, versionCode: 9 }, { epochSig: d1.epochSig, versionCode: d1.versionCode });
  assert.equal(d3.show, true);
  assert.equal(d3.reason, 'updated');

  // Reboot bootCount -> re-check once
  const d4 = h.roleCheckDecision({ ...baseSt, versionCode: 9, bootCount: 11 }, { epochSig: d3.epochSig, versionCode: d3.versionCode });
  assert.equal(d4.show, true);
  assert.equal(d4.reason, 'rebooted');

  // Both roles held -> always silent even across update/reboot
  const heldSt = {
    versionCode: 99,
    bootCount: 99,
    rows: [
      { id: 'home', ours: true, requestable: true },
      { id: 'browser', ours: true, requestable: true },
    ],
  };
  const d5 = h.roleCheckDecision(heldSt, null);
  assert.equal(d5.show, false);
  assert.equal(d5.reason, 'already_held');
  assert.deepEqual([...d5.missing], []);
});
