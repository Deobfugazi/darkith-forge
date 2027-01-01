/* tools/test_forge_admission.js — Adversarial browser test for Darkith Forge Admission (2027-01-01).
 *
 * Verifies in real headless Chromium (360x800 and 390x844):
 *  1. PermKit.scan() returns offlineOnly=true & 0 recommended perms for pure offline HTML.
 *  2. PermKit.scan() accurately detects internet, vibrate, camera, mic, location usage.
 *  3. PermKit.sheet() opens with "Least-Privilege Permissions", 0 checked boxes for offline HTML,
 *     and Cancel (#pk-x) resolves cleanly to null (NEVER all 25 permissions).
 *  4. App.evaluateForgeAdmission() returns CAN FORGE / BLOCKED / RESTRICTED accurately.
 *  5. App.forgeHtmlSha256() matches Node crypto.createHash('sha256') byte-for-byte.
 *  6. window.__dkUpdate.version === '2.1.0-omega' and LOCAL.versionCode === 8.
 *  7. #cb-actions wraps cleanly at 360x800 and 390x844 with zero left-clipping on Versions.
 */
'use strict';

const assert = require('assert');
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');
const { pathToFileURL } = require('url');
const { chromium } = require('playwright');

const DEFAULT_CHROME = '/ms-playwright/chromium_headless_shell-1247/chrome-headless-shell-linux64/chrome-headless-shell';
const CHROME = process.env.CHROME || (fs.existsSync(DEFAULT_CHROME) ? DEFAULT_CHROME : undefined);
const ROOT = path.resolve(__dirname, '..');
const HK_URL = pathToFileURL(path.join(ROOT, 'app/src/main/assets/homekeeper.html')).href;

(async () => {
  const browser = await chromium.launch({ headless: true, executablePath: CHROME });
  const results = [];
  const check = (name, ok, detail) => {
    results.push({ name, ok, detail });
    console.log(`${ok ? 'PASS' : 'FAIL'} ${name}${detail ? ' — ' + detail : ''}`);
  };

  try {
    for (const vp of [{ width: 360, height: 800 }, { width: 390, height: 844 }]) {
      const ctx = await browser.newContext({ viewport: vp });
      const page = await ctx.newPage();
      await page.goto(HK_URL, { waitUntil: 'load' });
      await page.waitForTimeout(300);

      if (vp.width === 360) {
        const pkg = await page.evaluate(() => ({
          ver: window.__dkUpdate && window.__dkUpdate.version,
          localVer: window.__dkUpdate && window.__dkUpdate.LOCAL && window.__dkUpdate.LOCAL.versionName,
          localCode: window.__dkUpdate && window.__dkUpdate.LOCAL && window.__dkUpdate.LOCAL.versionCode,
        }));
        check('canonical_version_sync', pkg.ver === '2.1.0-omega' && pkg.localVer === '2.1.0-omega' && pkg.localCode === 8, JSON.stringify(pkg));

        const offlineScan = await page.evaluate(() => {
          const sc = PermKit.scan('<!doctype html><html><body><h1>Pure offline calculator</h1><script>var x=1+2;</script></body></html>');
          return { profile: sc.profile, rec: PermKit.recommended(sc), offlineOnly: sc.offlineOnly, infoLen: sc.info.length };
        });
        check('permkit_offline_zero_perms', offlineScan.profile === 'offline-only' && offlineScan.offlineOnly === true && offlineScan.rec.length === 0 && offlineScan.infoLen === 0, JSON.stringify(offlineScan));

        const subsetScan = await page.evaluate(() => {
          const html = '<script>fetch("https://x.test");navigator.vibrate(15);bcall("fileRead","/sdcard/a.txt");bcall("getInstalledApps");</script>';
          const sc = PermKit.scan(html);
          return { profile: sc.profile, rec: PermKit.recommended(sc).sort() };
        });
        check('permkit_adaptive_subset_matches_bridges', subsetScan.profile === 'adaptive-subset' && JSON.stringify(subsetScan.rec) === JSON.stringify(['internet', 'query_all_packages', 'storage', 'vibrate']), JSON.stringify(subsetScan));

        const capScan = await page.evaluate(() => {
          const html = '<img src="https://example.com/a.png"><script>navigator.vibrate(20);navigator.geolocation.getCurrentPosition(()=>{});navigator.mediaDevices.getUserMedia({video:true,audio:true});</script>';
          const sc = PermKit.scan(html);
          return PermKit.recommended(sc).sort();
        });
        const expected = ['camera', 'internet', 'location', 'mic', 'vibrate'];
        check('permkit_detects_real_apis', JSON.stringify(capScan) === JSON.stringify(expected), JSON.stringify(capScan));

        const fullScan = await page.evaluate(() => {
          const hkLike = '<script>/* HomekeeperBridge */ bcall("forgeChimera","{}","x","y","z"); bcall("fileRead","/sdcard/x"); bcall("shellExec","id");</script>';
          const sc = PermKit.scan(hkLike);
          return { profile: sc.profile, isFull: sc.isFullHomekeeper, recLen: PermKit.recommended(sc).length, catLen: PermKit.CAT.length };
        });
        check('permkit_full_homekeeper_auto_profile', fullScan.profile === 'full-homekeeper' && fullScan.isFull === true && fullScan.recLen === fullScan.catLen && fullScan.catLen >= 30, JSON.stringify(fullScan));

        const sheetTest = await page.evaluate(async () => {
          const sc = PermKit.scan('<html><body>Offline</body></html>');
          const p = PermKit.sheet(sc, 'OfflineCalc');
          const root = document.getElementById('perm');
          const title = (root.querySelector('.sheet-t') || {}).textContent || '';
          const checked = root.querySelectorAll('input[type="checkbox"]:checked').length;
          const btnText = (document.getElementById('pk-go') || {}).textContent || '';
          const catLen = PermKit.CAT.length;
          document.getElementById('pk-full').click();
          const afterFull = root.querySelectorAll('input[type="checkbox"]:checked').length;
          document.getElementById('pk-x').click();
          const cancelResult = await p;
          return { title, checked, afterFull, catLen, btnText, cancelResult };
        });
        check(
          'permkit_sheet_adaptive_full_preset_and_cancel_null',
          sheetTest.title === 'Adaptive Permissions' && sheetTest.checked === 0 && sheetTest.afterFull === sheetTest.catLen && sheetTest.catLen >= 30 && /Forge Selected Permissions \(0\)/.test(sheetTest.btnText) && sheetTest.cancelResult === null,
          JSON.stringify(sheetTest)
        );

        const sheetOfflinePreset = await page.evaluate(async () => {
          const sc = PermKit.scan('<script>fetch("https://x.test");navigator.vibrate(10);</script>');
          const p = PermKit.sheet(sc, 'NetApp');
          const initialChecked = document.getElementById('perm').querySelectorAll('input[type="checkbox"]:checked').length;
          document.getElementById('pk-none').click();
          const afterNone = document.getElementById('perm').querySelectorAll('input[type="checkbox"]:checked').length;
          document.getElementById('pk-go').click();
          const chosen = await p;
          return { initialChecked, afterNone, chosen };
        });
        check(
          'permkit_offline_preset_clears_all',
          sheetOfflinePreset.initialChecked === 2 && sheetOfflinePreset.afterNone === 0 && Array.isArray(sheetOfflinePreset.chosen) && sheetOfflinePreset.chosen.length === 0,
          JSON.stringify(sheetOfflinePreset)
        );

        const adm = await page.evaluate(() => ({
          okOffline: App.evaluateForgeAdmission({ buildMethod: 'forgeChimera', code: '<h1>hi</h1>', pkg: 'com.darkith.shim.hi', perms: [], netCount: 0 }),
          noBridge: App.evaluateForgeAdmission({ buildMethod: null, code: '<h1>hi</h1>', pkg: 'com.darkith.shim.hi', perms: [], netCount: 0 }),
          hostCollide: App.evaluateForgeAdmission({ buildMethod: 'forgeChimera', code: '<h1>hi</h1>', pkg: 'com.darkith.transliaison.bad', perms: [], netCount: 0 }),
          netRestricted: App.evaluateForgeAdmission({ buildMethod: 'forgeChimera', code: '<img src="https://x">', pkg: 'com.darkith.shim.hi', perms: [], netCount: 1 }),
        }));
        check(
          'forge_admission_states_accurate',
          adm.okOffline.eligibility === 'CAN FORGE'
            && adm.noBridge.eligibility === 'BLOCKED: missing prerequisite'
            && adm.hostCollide.blocked === true
            && adm.netRestricted.missing.some((m) => m.includes('RESTRICTED')),
          JSON.stringify({ ok: adm.okOffline.eligibility, nb: adm.noBridge.eligibility, hc: adm.hostCollide.blocked })
        );

        const sample = '<!doctype html><html><body>Darkith Ω Lineage Test</body></html>';
        const expectedSha = crypto.createHash('sha256').update(sample, 'utf8').digest('hex');
        const gotSha = await page.evaluate((s) => App.forgeHtmlSha256(s), sample);
        check('forge_html_sha256_exact', gotSha === expectedSha, `${gotSha.slice(0, 12)} == ${expectedSha.slice(0, 12)}`);
      }

      const clip = await page.evaluate(() => {
        App.nav('codebase');
        App.mintedApps.push({ id: 'st_clip_probe', label: 'ClipProbe', action: 'aegis://app/st_clip_probe', glyph: '', category: 'Minted' });
        App.editingAppId = 'st_clip_probe';
        App.renderStudioActions();
        const host = document.getElementById('cb-actions');
        const hr = host.getBoundingClientRect();
        const btns = Array.from(host.querySelectorAll('button')).map((b) => {
          const r = b.getBoundingClientRect();
          return { text: b.textContent.trim(), leftClip: r.left < hr.left - 1, rightClip: r.right > hr.right + 1, left: Math.round(r.left), right: Math.round(r.right) };
        });
        const styles = getComputedStyle(host);
        App.mintedApps = App.mintedApps.filter((a) => a.id !== 'st_clip_probe');
        return { wrap: styles.flexWrap, hostLeft: Math.round(hr.left), hostRight: Math.round(hr.right), btns };
      });
      const anyClipped = clip.btns.some((b) => b.leftClip || b.rightClip);
      const hasVersions = clip.btns.some((b) => /Versions/.test(b.text));
      check(
        `cb_actions_unclipped_${vp.width}x${vp.height}`,
        clip.wrap === 'wrap' && hasVersions && !anyClipped,
        `wrap=${clip.wrap} count=${clip.btns.length} anyClipped=${anyClipped}`
      );

      await ctx.close();
    }
  } finally {
    await browser.close();
  }

  const failed = results.filter((r) => !r.ok);
  console.log(`\nForge admission browser tests: ${results.length - failed.length}/${results.length} PASS`);
  if (failed.length) process.exit(1);
})();
