From d04a18aaee2f5998d1a0c3c0a83979c937c91676 Mon Sep 17 00:00:00 2001
From: Claude <noreply@anthropic.com>
Date: Sat, 19 Dec 2026 03:17:33 +0800
Subject: [PATCH 1/7] Apps are apps: fix file:///android_asset
 refresh-to-search, address bar on app windows, browser gate, selfbuild
 --assets
MIME-Version: 1.0
Content-Type: text/plain; charset=UTF-8
Content-Transfer-Encoding: 8bit

- homekeeper.html: appAssetOf(); classify/normalizeUrl/resolve route a shipped suite page to its
  aegis://asset route instead of a search (was https://file:///... and a Marginalia query);
  other file: URLs are refused. App windows and viewer tabs lose the address bar, bookmark,
  open-externally and web note. New windows are clamped inside the viewport.
- darkith-omega-diamondkeep.html: private-host gate ([::1], fd/fe80, 172.16/12, 100.64/10,
  *.localhost), dk:// must name a present app, DOM-based scan + sanitizer, verdict reflects
  whether the page actually opened.
- darkith-omega-termkit.html: selfbuild [page | --assets <folder>] [--no-install].
- SelfRepack.rewriteMany + HomekeeperBridge.selfRepackAssets: swap every page under assets/ in
  one signed, byte-verified APK (caps: 64 files, 8 MiB each, 24 MiB total).
- darkith-omega-homekeeper.html: no constant "SANDBOX · 0b00101"; meter shows real grants.
- tools: test_app_windows.js, test_browser_gate.js, test_selfbuild.js, lib/fakebridge.js, ci.sh hooks.

Kotlin is SOURCE only until compiled on a device.

Co-Authored-By: Claude Sonnet 5.5 <noreply@anthropic.com>
Claude-Session: https://claude.ai/code/session_01AUc79nUL1cbMfnSoyzZthq
---
 .../assets/darkith-omega-diamondkeep.html     | 105 ++++++++++++------
 .../main/assets/darkith-omega-homekeeper.html |  30 +++--
 app/src/main/assets/homekeeper.html           |  81 ++++++++++----
 .../darkith/transliaison/HomekeeperBridge.kt  |  62 +++++++++++
 .../com/darkith/transliaison/SelfRepack.kt    |  61 ++++++++++
 tools/ci.sh                                   |  33 ++++++
 tools/lib/fakebridge.js                       |  23 ++++
 tools/test_app_windows.js                     |  71 ++++++++++++
 tools/test_browser_gate.js                    |  44 ++++++++
 tools/test_selfbuild.js                       |  35 ++++++
 10 files changed, 481 insertions(+), 64 deletions(-)
 create mode 100644 tools/lib/fakebridge.js
 create mode 100644 tools/test_app_windows.js
 create mode 100644 tools/test_browser_gate.js
 create mode 100644 tools/test_selfbuild.js

diff --git a/app/src/main/assets/darkith-omega-diamondkeep.html b/app/src/main/assets/darkith-omega-diamondkeep.html
index e32679c..b080dad 100644
--- a/app/src/main/assets/darkith-omega-diamondkeep.html
+++ b/app/src/main/assets/darkith-omega-diamondkeep.html
@@ -1235,7 +1235,13 @@ window.HKB = (function () {
     function gateUrl(raw) {
       const u = raw.trim();
       if (DANGEROUS_URI.test(u)) return { ok: false, text: "BLOCKED · Script or local-file link rejected" };
-      if (u.startsWith("dk://")) return { ok: true, text: "PASS · Verified local app (AF_UNIX)" };
+      if (u.toLowerCase().startsWith("dk://")) {
+        const hostKey = u.slice(5).split(/[/?#]/)[0].toLowerCase();
+        const app = Object.prototype.hasOwnProperty.call(SUITE_APPS, hostKey) ? SUITE_APPS[hostKey] : null;
+        if (!app) return { ok: false, text: `BLOCKED · dk://${hostKey || "?"} is not a known app` };
+        if (!app.href || app.href === "#") return { ok: false, text: `BLOCKED · ${app.name} is not in this build` };
+        return { ok: true, text: `PASS · dk:// route to ${app.name}` };
+      }
       /* aegis:// is the shell's internal router — an app reference, not a network
          fetch. The shell resolves it; this page only forwards it. */
       if (/^aegis:\/\//i.test(u)) return { ok: true, text: "PASS · Shell route" };
@@ -1246,18 +1252,49 @@ window.HKB = (function () {
         if (PRIVATE_LOOPBACK.test(h) || h.includes("nip.io") || h.endsWith(".")) {
           return { ok: false, text: `BLOCKED · Fake local address (${h})` };
         }
-        return { ok: true, text: `PASS · ${p.origin} (Zero Permissions)` };
+        return { ok: true, text: `PASS · ${p.origin} (https, public host)` };
       } catch {
         return { ok: false, text: "BLOCKED · Invalid web address" };
       }
     }
 
+    const BAD_TAGS = new Set(["script", "iframe", "frame", "frameset", "object", "embed", "svg", "math", "base", "link", "meta", "form", "applet"]);
+    const URL_ATTRS = new Set(["href", "src", "action", "formaction", "xlink:href", "data", "poster", "srcset", "background", "ping"]);
+    const badUrl = (v) => { const c = String(v).replace(/[\u0000- \u007f-\u009f]+/g, "").toLowerCase(); return /^(javascript|vbscript|data|file|blob):/.test(c); };
+    function scanDom(html) {
+      const doc = new DOMParser().parseFromString(String(html), "text/html"); // inert: scripts do not run
+      const found = new Set();
+      doc.querySelectorAll("*").forEach((el) => {
+        const t = el.tagName.toLowerCase();
+        if (!/^[a-z][a-z0-9-]*$/.test(t)) found.add("malformed tag");
+        if (BAD_TAGS.has(t)) found.add(t === "meta" ? "meta" : "tag:" + t);
+        for (const at of Array.from(el.attributes)) {
+          const n = at.name.toLowerCase();
+          if (n.startsWith("on")) found.add("event handler");
+          if (URL_ATTRS.has(n) && badUrl(at.value)) found.add("script/data link");
+          if (n === "srcdoc") found.add("srcdoc");
+          if (n === "style" && /expression\s*\(|javascript\s*:|url\s*\(\s*["']?\s*(javascript|data)/i.test(at.value)) found.add("style payload");
+        }
+        if (el.getAttribute && el.getAttribute("role") === "dialog" && t !== "dialog") found.add("fake popup");
+      });
+      return { doc, found: Array.from(found) };
+    }
     function checkDom(html) {
-      const v = [];
-      if (/<\s*(script|iframe|object|embed|svg)\b/i.test(html)) v.push("Hidden Script");
-      if (/\bon[a-z]+\s*=/i.test(html)) v.push("Click Hijack");
-      if (/role\s*=\s*["']dialog["']/i.test(html) && !/<\s*dialog\b/i.test(html)) v.push("Fake Popup");
-      return v.length ? `BLOCKED · ${v.join(", ")}` : "PASS · Clean page";
+      const { found } = scanDom(html);
+      return found.length ? `BLOCKED · ${found.join(", ")}` : "PASS · none of the checked hazards found (heuristic scan, not a proof)";
+    }
+    function sanitizeDom(html) {
+      const { doc } = scanDom(html);
+      doc.querySelectorAll("*").forEach((el) => {
+        const t = el.tagName.toLowerCase();
+        if (!/^[a-z][a-z0-9-]*$/.test(t)) { el.replaceWith(doc.createTextNode(el.textContent)); return; }
+        if (BAD_TAGS.has(t)) { el.remove(); return; }
+        for (const at of Array.from(el.attributes)) {
+          const n = at.name.toLowerCase();
+          if (n.startsWith("on") || n === "srcdoc" || (URL_ATTRS.has(n) && badUrl(at.value)) || (n === "style" && /expression\s*\(|javascript\s*:|url\s*\(\s*["']?\s*(javascript|data)/i.test(at.value)) || (n === "role" && at.value === "dialog" && t !== "dialog")) el.removeAttribute(at.name);
+        }
+      });
+      return doc.body.innerHTML;
     }
 
     function setVerdict(el, ok, text) {
@@ -1403,11 +1440,15 @@ window.HKB = (function () {
       browserState.url = nextUrl;
       const r = gateUrl(nextUrl);
       const route = resolveUrlCircuit(nextUrl);
-      setVerdict(ambientStatus, r.ok, r.ok ? `${r.text} · → ${route.primaryApp.name}` : r.text);
+      let opened = r.ok, tail = r.ok ? ` · → ${route.primaryApp.name}` : "";
       /* A verdict is not a page. Hand the URL to the native WebView through the
          shell; if there is no bridge (page opened outside the APK) the verdict
          above is all the user gets, and it must not look like a load. */
-      if (r.ok) openNative(nextUrl);
+      if (r.ok) {
+        const o = openNative(nextUrl) || { ok: false, text: "NOT OPENED" };
+        opened = o.ok; tail = " · " + o.text;
+      }
+      setVerdict(ambientStatus, opened, r.ok ? `${r.text}${tail}` : r.text);
       if (recordHistory && browserState.navHistory[browserState.navIndex] !== nextUrl) {
         browserState.navHistory = browserState.navHistory.slice(0, browserState.navIndex + 1);
         browserState.navHistory.push(nextUrl);
@@ -1422,28 +1463,28 @@ window.HKB = (function () {
          circuit so it opens in its own window instead of a WebView. */
       if (/^dk:\/\//i.test(url)) {
         const key = (resolveUrlCircuit(url).primaryApp || {}).key;
-        if (key && window.HKNav) HKNav.go(key, "?url=" + encodeURIComponent(url));
-        return;
+        if (key && window.HKNav) { HKNav.go(key, "?url=" + encodeURIComponent(url)); return { ok: true, text: "routed to the app" }; }
+        return { ok: false, text: "NOT OPENED: no suite router in this frame" };
       }
       /* aegis:// is the shell's own router. Only the shell can act on it, so hand
          it up rather than dropping it — a WebView cannot load it and prefixing
          https:// produced https://aegis://... */
       if (/^aegis:\/\//i.test(url)) {
-        try { parent.postMessage({ __hk: "open", url: url }, "*"); } catch (_) {}
-        return;
+        try { parent.postMessage({ __hk: "open", url: url }, "*"); return { ok: true, text: "sent to the Homekeeper shell (not confirmed opened)" }; } catch (_) {}
+        return { ok: false, text: "NOT OPENED: shell unreachable" };
       }
-      if (!/^https?:\/\//i.test(url)) return;
-      const b = window.darkith || window.darkithNative;
-      if (b && typeof b.browserOpen === "function") {
-        try {
-          const res = String(b.browserOpen(url) || "");
-          if (res.indexOf("ERROR") === 0) setVerdict(ambientStatus, false, res);
-        } catch (e) {
-          setVerdict(ambientStatus, false, "browserOpen threw: " + ((e && e.message) || e));
-        }
-        return;
+      if (!/^https?:\/\//i.test(url)) return { ok: false, text: "NOT OPENED: only https links open" };
+      /* HKB probes this frame, the parent and the top window, so a sandboxed
+         suite frame reaches the same bridge the shell registered. */
+      if (HKB.has("browserOpen")) {
+        const o = HKB.call("browserOpen", url);
+        return o.ok ? { ok: true, text: "opened in the Homekeeper browser" } : { ok: false, text: "NOT OPENED: " + o.err };
+      }
+      if (window.parent && window.parent !== window) {
+        try { window.parent.postMessage({ __hk: "open", url: url }, "*"); return { ok: true, text: "sent to the Homekeeper shell (not confirmed opened)" }; }
+        catch (e) { return { ok: false, text: "NOT OPENED: " + ((e && e.message) || e) }; }
       }
-      try { parent.postMessage({ __hk: "open", url: url }, "*"); } catch (_) {}
+      return { ok: false, text: "NOT OPENED: no bridge (window.darkith absent) and no shell" };
     }
 
     function toggleSavedItem(field, label) {
@@ -1596,9 +1637,7 @@ window.HKB = (function () {
 
     btnCircuitApply.addEventListener("click", () => {
       const raw = circuitSrc.value;
-      const sanitized = raw
-        .replace(/<\s*(script|iframe|object|embed)\b[^>]*>[\s\S]*?<\/\s*\1\s*>/gi, "")
-        .replace(/\son[a-z]+\s*=\s*("[^"]*"|'[^']*'|[^\s>]+)/gi, "");
+      const sanitized = sanitizeDom(raw);
       document.getElementById("dom-input").value = sanitized;
       const verdict = checkDom(sanitized);
       setVerdict(document.getElementById("dom-verdict"), verdict.startsWith("PASS"), verdict);
@@ -1619,9 +1658,7 @@ window.HKB = (function () {
           else seenTabs.add(tabheads[i].url);
         }
         const domEl = document.getElementById("dom-input");
-        domEl.value = domEl.value
-          .replace(/<\s*(script|iframe|object|embed)\b[^>]*>[\s\S]*?<\/\s*\1\s*>/gi, "")
-          .replace(/\son[a-z]+\s*=\s*("[^"]*"|'[^']*'|[^\s>]+)/gi, "");
+        domEl.value = sanitizeDom(domEl.value);
         persistSaved();
         syncBrowserUI();
         renderTabheads();
@@ -1642,9 +1679,9 @@ window.HKB = (function () {
       ambientInput.value = browserState.url;
       pushUndoSnapshot(prev);
       const r = gateUrl(browserState.url);
-      setVerdict(ambientStatus, r.ok, `BACK · ${r.text}`);
+      let oBACK = r.ok ? (openNative(browserState.url) || { ok: false, text: "NOT OPENED" }) : null;
+      setVerdict(ambientStatus, r.ok && oBACK.ok, `BACK · ${r.text}${oBACK ? " · " + oBACK.text : ""}`);
       /* A verdict is not a page: the history entry must actually load. */
-      if (r.ok) openNative(browserState.url);
       syncBrowserUI();
     });
     btnForward.addEventListener("click", () => {
@@ -1655,8 +1692,8 @@ window.HKB = (function () {
       ambientInput.value = browserState.url;
       pushUndoSnapshot(prev);
       const r = gateUrl(browserState.url);
-      setVerdict(ambientStatus, r.ok, `FORWARD · ${r.text}`);
-      if (r.ok) openNative(browserState.url);
+      let oFORWARD = r.ok ? (openNative(browserState.url) || { ok: false, text: "NOT OPENED" }) : null;
+      setVerdict(ambientStatus, r.ok && oFORWARD.ok, `FORWARD · ${r.text}${oFORWARD ? " · " + oFORWARD.text : ""}`);
       syncBrowserUI();
     });
     btnUndo.addEventListener("click", () => {
diff --git a/app/src/main/assets/darkith-omega-homekeeper.html b/app/src/main/assets/darkith-omega-homekeeper.html
index 485a866..deb608f 100644
--- a/app/src/main/assets/darkith-omega-homekeeper.html
+++ b/app/src/main/assets/darkith-omega-homekeeper.html
@@ -851,13 +851,13 @@ window.HKB = (function () {
             <div class="hk-meter-wrap">
               <svg width="48" height="48" viewBox="0 0 48 48" aria-hidden="true">
                 <circle cx="24" cy="24" r="20" fill="none" stroke="var(--border-subtle)" stroke-width="3.5"></circle>
-                <circle id="home-meter-arc" cx="24" cy="24" r="20" fill="none" stroke="var(--accent)" stroke-width="3.5" stroke-linecap="round" stroke-dasharray="125.66" stroke-dashoffset="17.95" transform="rotate(-90 24 24)"></circle>
+                <circle id="home-meter-arc" cx="24" cy="24" r="20" fill="none" stroke="var(--accent)" stroke-width="3.5" stroke-linecap="round" stroke-dasharray="125.66" stroke-dashoffset="125.66" transform="rotate(-90 24 24)"></circle>
               </svg>
-              <span class="hk-meter-lbl tabular">6/7</span>
+              <span id="home-meter-lbl" class="hk-meter-lbl tabular">—</span>
             </div>
             <div class="hk-dpm-info">
               <h2 class="hk-dpm-title truncate">Native Home &amp; Device Owner</h2>
-              <p class="hk-dpm-sub tabular truncate">DPM: UNPROVISIONED · 6/7 GRANTS</p>
+              <p class="hk-dpm-sub tabular truncate">BRIDGE: checking…</p>
               <div class="hk-seg-bar" aria-hidden="true">
                 <span class="hk-seg"></span><span class="hk-seg"></span><span class="hk-seg"></span>
                 <span class="hk-seg"></span><span class="hk-seg"></span><span class="hk-seg"></span>
@@ -1075,11 +1075,23 @@ window.HKB = (function () {
 
       document.getElementById("btn-omega-check").addEventListener("click", () => {
         window.dispatchIdempotent("omega:check", () => {
+          /* A check reports what the device answered, or that it could not be asked.
+             It used to print a constant ("SANDBOX · 0b00101") whatever the bridge said. */
           const badge = document.getElementById("btn-omega-check");
-          document.getElementById("omega-label").textContent = "SANDBOX · 0b00101";
-          badge.style.borderColor = "var(--status-pass)";
-          badge.style.color = "var(--status-pass)";
-          document.getElementById("omega-dot").style.background = "var(--status-pass)";
+          const lab = document.getElementById("omega-label");
+          const dot = document.getElementById("omega-dot");
+          const paint = (ok, text) => {
+            lab.textContent = text;
+            const c = ok ? "var(--status-pass)" : "var(--status-block)";
+            badge.style.borderColor = c; badge.style.color = c; dot.style.background = c;
+          };
+          if (!HKB.live()) { paint(false, "BLOCKED · no bridge"); return; }
+          const mem = HKB.call("memInfo");
+          if (!mem.ok) { paint(false, "BLOCKED · memInfo: " + mem.err); return; }
+          let m = {};
+          try { m = JSON.parse(mem.out); } catch (_) { paint(false, "BLOCKED · memInfo unreadable"); return; }
+          if (typeof m.avail !== "number") { paint(false, "BLOCKED · memInfo unreadable"); return; }
+          paint(true, "LIVE · " + Math.round(m.avail / 1048576) + " MB free");
         });
       });
 
@@ -1160,6 +1172,10 @@ window.HKB = (function () {
             granted = list.filter((p) => p.granted).length;
           } catch (_) {}
         }
+        if (total) {
+          document.getElementById("home-meter-lbl").textContent = granted + "/" + total;
+          document.getElementById("home-meter-arc").setAttribute("stroke-dashoffset", String(125.66 * (1 - granted / total)));
+        }
         sub.textContent = total
           ? `BRIDGE: ACTIVE · ${granted}/${total} GRANTS`
           : "BRIDGE: ACTIVE · permission list unavailable";
diff --git a/app/src/main/assets/homekeeper.html b/app/src/main/assets/homekeeper.html
index cc7c61d..c6db755 100644
--- a/app/src/main/assets/homekeeper.html
+++ b/app/src/main/assets/homekeeper.html
@@ -789,6 +789,15 @@ const APP_ASSETS=Object.assign(Object.create(null),{
   files:'darkith-omega-file-commander.html'
 });
 const APP_ASSET_LIST=Object.keys(APP_ASSETS).map(k=>APP_ASSETS[k]);
+/* A page this APK ships (file:///android_asset/<app>.html, optional ?query) is an APP, not a
+   web address. It must never be classified as a search term, never be shown an address bar,
+   and never be handed to a search engine: refreshing a suite window used to push its own asset
+   URL into the Marginalia search box ("No search results found"). Only allow-listed pages match. */
+function appAssetOf(u){
+  const m=/^file:\/\/\/android_asset\/([A-Za-z0-9._-]+)([?#].*)?$/.exec(String(u||'').trim());
+  if(!m||APP_ASSET_LIST.indexOf(m[1])<0)return null;
+  return{file:m[1],query:m[2]||''};
+}
 
 /* ---- input classifier (Aegis resolver types) ---- */
 function classify(s){
@@ -797,6 +806,7 @@ function classify(s){
   if(/^(javascript|vbscript|data|market):/i.test(s))return'X';
   if(s[0]===':'||s[0]==='>')return'D';
   if(/^aegis:\/\//i.test(s))return'B';
+  if(/^file:/i.test(s))return appAssetOf(s)?'B':'X';
   if(/^https?:\/\//i.test(s))return'C';
   if(/^(mailto|tel|sms):/i.test(s))return'I';
   if(s[0]==='/')return'A';
@@ -811,6 +821,7 @@ function normalizeUrl(s){
   if(/^aegis:\/\//i.test(s))return{scheme:'aegis',url:s};
   if(/^https?:\/\//i.test(s))return{scheme:'web',url:s};
   if(/^(mailto|tel|sms):/i.test(s))return{scheme:'external',url:s};
+  if(/^file:/i.test(s)){const a=appAssetOf(s);return a?{scheme:'aegis',url:'aegis://asset/'+a.file+a.query}:{scheme:'blocked',url:s}}
   if(/^[a-z0-9-]+(\.[a-z0-9-]+)+(:\d+)?(\/\S*)?$/i.test(s))return{scheme:'web',url:'https://'+s};
   return{scheme:'web',url:'https://search.marginalia.nu/search?query='+encodeURIComponent(s)};
 }
@@ -1480,7 +1491,8 @@ const App={
 
   /* ------------------------------------------------------------ resolver */
   async resolve(input,fromOmni){
-    input=(input||'').trim();const t=classify(input);
+    input=(input||'').trim();{const a=appAssetOf(input);if(a)input='aegis://asset/'+a.file+a.query}
+    const t=classify(input);
     this.log('resolve['+t+'] '+input,'sys');this.buzz(12);
     this.closeDrawer();
     if(t==='X'){this.log('refused: '+input.split(':')[0]+':','err');UI.toast('Refused (blocked scheme)');return}
@@ -1607,11 +1619,14 @@ if(m==='forgetest'){
     if(t.bin){this.resurrect(id);return}
     if(!t.frame)this.makeFrame(t);
     $$('#viewer-frames iframe').forEach(f=>f.classList.toggle('show',f===t.frame));
-    this.currentTab=id;t.t=Date.now();if(t.kind==='home'||(t.isUrl&&!this.appAssetOf(t.uri)))this.lastBrowserTab=id;
-    $('#viewer-title').textContent=(t.kind==='home')?'Browser':(t.title+' · '+t.uri);
-    $('#viewer-note').style.display=t.isUrl?'block':'none';
+    this.currentTab=id;t.t=Date.now();
+    const isApp=t.isUrl&&!!appAssetOf(t.uri),isWeb=t.isUrl&&!isApp;
+    if(t.kind==='home'||isWeb)this.lastBrowserTab=id;
+    $('#viewer-title').textContent=t.kind==='home'?'Browser':(isApp?t.title:t.title+' · '+t.uri);
+    $('#viewer-note').style.display=isWeb?'block':'none';
     $('#viewer-mint').style.display=t.isUrl?'none':'flex';
-    $('#viewer-bm').style.display=t.isUrl?'flex':'none';
+    $('#viewer-bm').style.display=isWeb?'flex':'none';
+    {const ve=document.querySelector('[data-act=viewer-ext]');if(ve)ve.style.display=isApp?'none':'';}
     const v=$('#viewer'),was=v.classList.contains('on');v._min=false;v.classList.add('on');
     if(!was)this.anim(v,[{transform:'translateY(14%) scale(.96)',opacity:0},{transform:'none',opacity:1}]);
     this.toggleVault(false);this.renderTasks();this.tickWidgets();
@@ -2682,7 +2697,7 @@ if(m==='forgetest'){
     const B = this.winBounds(), n = L.length;
     const w0 = Math.min(B.W - 16, 420), h0 = Math.min(B.H - 70, 520);
     const w = { id: 'win_' + (++this.tabSeq), key: o.key || null, title: o.title || 'Window', uri: o.uri || '', kind: o.kind, content: o.content,
-      x: Math.max(4, Math.round((B.W - w0) / 2) + (n % 5) * 18), y: Math.max(4, 40 + (n % 5) * 22), w: w0, h: h0, min: false, max: false, prev: null, el: null, frame: null };
+      x: Math.max(4, Math.min(Math.round((B.W - w0) / 2) + (n % 5) * 18, B.W - w0 - 4)), y: Math.max(4, 40 + (n % 5) * 22), w: w0, h: h0, min: false, max: false, prev: null, el: null, frame: null };
     L.push(w); this.winMount(w); this.winShow(w.id); this.log('window open: ' + w.title, 'ok');
     if(this.syncEdgeLayer)this.syncEdgeLayer(); return w.id;
   },
@@ -2703,16 +2718,19 @@ if(m==='forgetest'){
       $('#wins').appendChild(el); w.el = el; this.winBindDrag(w);
     }
     w.el.classList.toggle('prerunner', !!w.prerunner);
-    w.el.querySelector('.win-title').textContent = w.title + ' · ' + w.uri;
-    var ub = w.el.querySelector('.win-urlbar'), note = w.el.querySelector('.win-note');
     var isUrl = w.kind === 'url';
-    ub.classList.toggle('on', isUrl);
-    var bmb = w.el.querySelector('[data-act=win-bm]'); if (bmb) bmb.style.display = isUrl ? 'flex' : 'none';
-    if (isUrl) {
+    /* an app window is not a web page: no address bar, no bookmark, no open-externally */
+    var isApp = isUrl && !!appAssetOf(w.uri), isWeb = isUrl && !isApp;
+    w.el.querySelector('.win-title').textContent = isApp ? w.title : w.title + ' · ' + w.uri;
+    var ub = w.el.querySelector('.win-urlbar'), note = w.el.querySelector('.win-note');
+    ub.classList.toggle('on', isWeb);
+    var bmb = w.el.querySelector('[data-act=win-bm]'); if (bmb) bmb.style.display = isWeb ? 'flex' : 'none';
+    var exb = w.el.querySelector('[data-act=win-ext]'); if (exb) exb.style.display = isApp ? 'none' : 'flex';
+    if (isWeb) {
       var ui = w.el.querySelector('.win-url'); if (document.activeElement !== ui) ui.value = w.uri || '';
       note.textContent = 'If this stays blank the site refuses to load inside a frame (frame-ancestors). Use ↗ to open it in a real browser.';
     }
-    note.style.display = isUrl ? 'block' : 'none';
+    note.style.display = isWeb ? 'block' : 'none';
     const body = w.el.querySelector('.win-body'); body.innerHTML = '';
     const f = DK.mountFrame(body, isUrl ? { src: w.content } : { srcdoc: w.content });
     w.frame = f; this.winLayout(w);
@@ -2783,7 +2801,7 @@ if(m==='forgetest'){
   },
   winReload(id) { const w = this.winGet(id); if (w) this.winMount(w, true); },
   winGo(id) {
-    const w = this.winGet(id); if (!w || w.kind !== 'url') return;
+    const w = this.winGet(id); if (!w || w.kind !== 'url' || appAssetOf(w.uri)) return;
     const inp = w.el.querySelector('.win-url'); if (!inp) return;
     const nav = this.normalizeUrl ? this.normalizeUrl(inp.value) : null;
     if (!nav) { UI.toast('Enter a web address'); return; }
@@ -4866,16 +4884,33 @@ const PermKit=(()=>{
     });
     /* OMEGA-HW:END */
     /* OMEGA-SELFBUILD:BEGIN */
-    def("selfbuild", "selfbuild [page.html] [--no-install] — rebuild THIS app with a new page, on-device, no compiler", function (a) {
-      var B = window.darkith, noInst = false, file = null;
-      a.forEach(function (x) { if (x === "--no-install") noInst = true; else file = x; });
-      if (!B || typeof B.selfRepack !== "function") return err("selfbuild: this APK has no selfRepack. Build the repo once with build_from_repo.sh; after that this command works without Termux.", 1);
-      var path = file ? (file.charAt(0) === "/" ? file : sh.fs.pathOf(sh.cwd).replace(/\/$/, "") + "/" + file) : "/sdcard/Download/homekeeper.html";
-      out("selfbuild: repacking " + path + " (the screen pauses a few seconds)");
-      var r; try { r = String(B.selfRepack(path)); } catch (e) { return err("selfbuild: " + (e && e.message || e), 1); }
-      if (r.indexOf("OK:") !== 0) return err("selfbuild: " + r.replace(/^ERROR:\s*/, ""), 1);
-      var apk = r.slice(3);
-      out("built    : " + apk + "  (page verified byte-identical inside)");
+    def("selfbuild", "selfbuild [page.html | --assets <folder>] [--no-install] — rebuild THIS app with a new page (or every page in a folder), on-device, no compiler", function (a) {
+      var B = window.darkith, noInst = false, file = null, dir = null;
+      for (var i = 0; i < a.length; i++) {
+        if (a[i] === "--no-install") noInst = true;
+        else if (a[i] === "--assets") { dir = a[++i] || ""; if (!dir) return err("usage: selfbuild --assets <folder>", 2); }
+        else file = a[i];
+      }
+      if (dir && file) return err("selfbuild: give either a page or --assets <folder>, not both", 2);
+      var abs = function (x) { return x.charAt(0) === "/" ? x : sh.fs.pathOf(sh.cwd).replace(/\/$/, "") + "/" + x; };
+      var r, apk, note = "";
+      if (dir) {
+        if (!B || typeof B.selfRepackAssets !== "function") return err("selfbuild: this APK has no selfRepackAssets. Install the build that carries it once (Termux or CI); after that this command works without Termux.", 1);
+        var dp = abs(dir);
+        out("selfbuild: repacking every file under " + dp + " into assets/ (the screen pauses a few seconds)");
+        try { r = String(B.selfRepackAssets(dp)); } catch (e) { return err("selfbuild: " + (e && e.message || e), 1); }
+        if (r.indexOf("OK:") !== 0) return err("selfbuild: " + r.replace(/^ERROR:\s*/, ""), 1);
+        var nl = r.indexOf("\n"); apk = nl < 0 ? r.slice(3) : r.slice(3, nl); note = nl < 0 ? "" : r.slice(nl + 1);
+        out("built    : " + apk + "  (every packed file verified byte-identical)"); if (note) out("entries  : " + note);
+      } else {
+        if (!B || typeof B.selfRepack !== "function") return err("selfbuild: this APK has no selfRepack. Build the repo once with build_from_repo.sh; after that this command works without Termux.", 1);
+        var path = file ? abs(file) : "/sdcard/Download/homekeeper.html";
+        out("selfbuild: repacking " + path + " (the screen pauses a few seconds)");
+        try { r = String(B.selfRepack(path)); } catch (e) { return err("selfbuild: " + (e && e.message || e), 1); }
+        if (r.indexOf("OK:") !== 0) return err("selfbuild: " + r.replace(/^ERROR:\s*/, ""), 1);
+        apk = r.slice(3);
+        out("built    : " + apk + "  (page verified byte-identical inside)");
+      }
       if (noInst || typeof B.installApkNative !== "function") { out("not installed; open the APK from your file manager to install."); return 0; }
       out("install  : " + String(B.installApkNative(apk)));
       out("If Android reports a package conflict, the installed app was signed with a different key: uninstall it once, then install " + apk);
diff --git a/app/src/main/java/com/darkith/transliaison/HomekeeperBridge.kt b/app/src/main/java/com/darkith/transliaison/HomekeeperBridge.kt
index 46d7b64..f227d68 100644
--- a/app/src/main/java/com/darkith/transliaison/HomekeeperBridge.kt
+++ b/app/src/main/java/com/darkith/transliaison/HomekeeperBridge.kt
@@ -536,6 +536,68 @@ class HomekeeperBridge(private val host: HomekeeperActivity) {
     }
     // OMEGA-SELFREPACK:END
 
+    // OMEGA-SELFREPACK-ASSETS:BEGIN
+    /**
+     * Rebuild THIS app with every file under [dirPath] swapped into assets/ (path relative to the
+     * folder becomes the path under assets/), so one command delivers every changed page.
+     * Hidden files are skipped. Caps (page assets only, and the heap is about 192 MB): 64 files,
+     * 8 MiB per file, 24 MiB in all. Each packed entry is read back from the signed APK and must be
+     * byte-identical to its source file. Returns "OK:<apk path>\n<replaced> replaced, <added> added"
+     * or "ERROR: ...". Install the APK with installApkNative.
+     */
+    @JavascriptInterface
+    fun selfRepackAssets(dirPath: String?): String {
+        return try {
+            val root = java.io.File(norm(dirPath))
+            if (!root.isDirectory) return "ERROR: not a folder: " + root.path
+            val reps = java.util.LinkedHashMap<String, ByteArray>()
+            var total = 0L
+            for (f in root.walkTopDown()) {
+                if (!f.isFile) continue
+                val rel = f.relativeTo(root).path.replace(java.io.File.separatorChar, '/')
+                if (rel.split('/').any { it.startsWith(".") }) continue
+                if (reps.size >= 64) return "ERROR: more than 64 files under " + root.path
+                if (f.length() > 8L * 1024 * 1024) return "ERROR: over 8 MiB, not a page asset: " + rel
+                total += f.length()
+                if (total > 24L * 1024 * 1024) return "ERROR: over 24 MiB in all under " + root.path
+                reps["assets/" + rel] = f.readBytes()
+            }
+            if (reps.isEmpty()) return "ERROR: no files under " + root.path
+            for ((name, bytes) in reps) {
+                if (!SelfRepack.isAssetEntry(name)) return "ERROR: refusing entry name: " + name
+                if (name.endsWith(".html")) {
+                    val head = String(bytes, 0, minOf(bytes.size, 4096), Charsets.UTF_8).lowercase()
+                    if (!head.contains("<html") && !head.contains("<!doctype html")) return "ERROR: not an HTML page: " + name
+                }
+            }
+            val hk = reps["assets/homekeeper.html"]
+            if (hk != null && hk.size < 1024) return "ERROR: assets/homekeeper.html is too small to be the launcher page"
+            val base = java.io.File(host.applicationInfo.sourceDir)
+            val work = java.io.File(host.cacheDir, "selfrepack-assets")
+            work.deleteRecursively(); work.mkdirs()
+            val unsigned = java.io.File(work, "unsigned.apk")
+            val res = SelfRepack.rewriteMany(base, unsigned, reps)
+            val aligned = java.io.File(work, "aligned.apk")
+            NativeTools.zipalign(host, unsigned, aligned)
+            val signed = java.io.File(work, "signed.apk")
+            ApkSignerRunner(host).sign(aligned, signed)
+            val dl = java.io.File("/sdcard/Download"); dl.mkdirs()
+            val dst = java.io.File(dl, "Homekeeper_self_" + System.currentTimeMillis() + ".apk")
+            signed.copyTo(dst, overwrite = true)
+            java.util.zip.ZipFile(dst).use { zf ->
+                for ((name, bytes) in reps) {
+                    val ent = zf.getEntry(name) ?: return "ERROR: verify: entry missing: " + name
+                    if (!zf.getInputStream(ent).readBytes().contentEquals(bytes)) return "ERROR: verify: packed " + name + " differs from its source"
+                }
+                if (zf.getEntry("AndroidManifest.xml") == null || zf.getEntry("classes.dex") == null) return "ERROR: verify: manifest or classes.dex missing"
+            }
+            work.deleteRecursively()
+            "OK:" + dst.path + "\n" + res.replaced + " replaced, " + res.added + " added, " + res.carried + " carried"
+        } catch (e: Throwable) { err(e) }
+    }
+    // OMEGA-SELFREPACK-ASSETS:END
+
+
     // ---- Omega: HTML -> Compose translator, Healer, Substrate Ingestor (wire_final.sh) ----
     private fun omegaEsc(s: String): String = s.replace("\\", "\\\\").replace("\"", "\\\"").replace("\\n", " ").replace("\\r", " ")
 
diff --git a/app/src/main/java/com/darkith/transliaison/SelfRepack.kt b/app/src/main/java/com/darkith/transliaison/SelfRepack.kt
index b10567a..9c99861 100644
--- a/app/src/main/java/com/darkith/transliaison/SelfRepack.kt
+++ b/app/src/main/java/com/darkith/transliaison/SelfRepack.kt
@@ -58,4 +58,65 @@ object SelfRepack {
         }
         return carried
     }
+
+    /** Outcome of [rewriteMany]: entries carried unchanged, entries replaced, entries newly added. */
+    data class Result(val carried: Int, val replaced: Int, val added: Int)
+
+    /** Only page assets may be swapped: never classes.dex, the manifest, resources, native libs or META-INF. */
+    fun isAssetEntry(name: String): Boolean =
+        name.startsWith("assets/") && name.length > "assets/".length && !name.endsWith("/") &&
+            !name.contains("..") && !name.contains("\\") && !name.contains("//") && !name.contains('\u0000')
+
+    /**
+     * Like [rewrite], for many entries at once. Every key of [replacements] must pass [isAssetEntry].
+     * An existing entry is replaced; a name the APK does not hold is appended (counted in `added`).
+     * Everything else is carried over exactly as in [rewrite]. Signatures are dropped; the caller
+     * must zipalign and sign.
+     */
+    fun rewriteMany(src: File, out: File, replacements: Map<String, ByteArray>): Result {
+        for (n in replacements.keys) require(isAssetEntry(n)) { "refusing to replace a non-asset entry: $n" }
+        val pending = LinkedHashMap<String, ByteArray>(replacements)
+        var carried = 0
+        var replaced = 0
+        ZipFile(src).use { zf ->
+            ZipOutputStream(FileOutputStream(out)).use { zo ->
+                val en = zf.entries()
+                while (en.hasMoreElements()) {
+                    val e = en.nextElement()
+                    if (isSignatureEntry(e.name)) continue
+                    val rep = pending.remove(e.name)
+                    if (rep != null) {
+                        val re = ZipEntry(e.name)
+                        re.method = ZipEntry.DEFLATED
+                        zo.putNextEntry(re)
+                        zo.write(rep)
+                        zo.closeEntry()
+                        replaced++
+                        continue
+                    }
+                    val ne = ZipEntry(e.name)
+                    if (e.method == ZipEntry.STORED) {
+                        ne.method = ZipEntry.STORED
+                        ne.size = e.size
+                        ne.compressedSize = e.size
+                        ne.crc = e.crc
+                    } else {
+                        ne.method = ZipEntry.DEFLATED
+                    }
+                    zo.putNextEntry(ne)
+                    if (!e.isDirectory) zf.getInputStream(e).use { it.copyTo(zo) }
+                    zo.closeEntry()
+                    carried++
+                }
+                for ((n, bytes) in pending) {
+                    val ae = ZipEntry(n)
+                    ae.method = ZipEntry.DEFLATED
+                    zo.putNextEntry(ae)
+                    zo.write(bytes)
+                    zo.closeEntry()
+                }
+            }
+        }
+        return Result(carried, replaced, replacements.size - replaced)
+    }
 }
diff --git a/tools/ci.sh b/tools/ci.sh
index abd17d7..f5c8093 100644
--- a/tools/ci.sh
+++ b/tools/ci.sh
@@ -685,6 +685,39 @@ fi
     run "boot integrity (real surfaces)" python3 tools/boot_integrity_gate.py
   fi
 
+  # App windows are apps, not web pages. Refreshing a suite window used to push its own
+  # file:///android_asset/<app>.html into a search engine (and spawn https://file:///...).
+  # Driven in real Chromium; fails on the unpatched shell.
+  if have node && [ -f tools/test_app_windows.js ]; then
+    if node -e 'require("playwright")' >/dev/null 2>&1; then
+      run "app windows (no address bar, refresh stays an app, never a search)" node tools/test_app_windows.js
+    else
+      echo "SKIP: playwright not installed — app window tests NOT run"
+    fi
+  fi
+
+  # Browser page: URL gate, DOM scan, sanitizer, and the "did it actually open" verdict, against a
+  # fake bridge with injected failures. Unpatched, https://[::1] and 172.20.x passed, dk://nonsense
+  # passed as "verified (AF_UNIX)", a nested <scr<script>ipt> survived, and PASS never opened a page.
+  if have node && [ -f tools/test_browser_gate.js ]; then
+    if node -e 'require("playwright")' >/dev/null 2>&1; then
+      run "browser gate + sanitizer + open verdict" node tools/test_browser_gate.js
+    else
+      echo "SKIP: playwright not installed — browser gate tests NOT run"
+    fi
+  fi
+
+  # TermKit selfbuild: the in-app upgrade path that replaces Termux for page changes. --assets reaches
+  # selfRepackAssets, a bridge ERROR is BLOCKED and never installs, an old APK says so instead of
+  # falling through to the Android shell.
+  if have node && [ -f tools/test_selfbuild.js ]; then
+    if node -e 'require("playwright")' >/dev/null 2>&1; then
+      run "termkit selfbuild (--assets, errors, old APK)" node tools/test_selfbuild.js
+    else
+      echo "SKIP: playwright not installed — selfbuild tests NOT run"
+    fi
+  fi
+
   # Edge-swipe history is driven, not read. back()/forward() can both be right while
   # a strip is wired to the wrong one; only dispatching real pointer events shows it.
   # Needs jsdom with PointerEvent, so it skips honestly when absent — same rule as above.
diff --git a/tools/lib/fakebridge.js b/tools/lib/fakebridge.js
new file mode 100644
index 0000000..6d38ae3
--- /dev/null
+++ b/tools/lib/fakebridge.js
@@ -0,0 +1,23 @@
+// In-memory fake of HomekeeperBridge.kt's contract (same return shapes, same ERROR: convention).
+window.__fs = { "/sdcard/Darkith/": { d: { "notes.txt": "hello", "run.sh": "echo hi", "sub": null, "big.bin": "x" } }, "/sdcard/Download/": { d: { "a.apk": "A" } }, "/sdcard/Darkith/sub/": { d: { "inner.md": "# inner" } } };
+window.__fail = {}; window.__calls = [];
+(function () {
+  const fs = window.__fs;
+  const dirOf = (p) => { const q = p.endsWith("/") ? p : p + "/"; return fs[q]; };
+  const split = (p) => { const i = p.lastIndexOf("/"); return [p.slice(0, i + 1), p.slice(i + 1)]; };
+  const T = 1765850000000;
+  const rec = (m, a) => { window.__calls.push([m].concat(a)); return window.__fail[m] || null; };
+  window.darkith = {
+    fileList(p) { const f = rec("fileList", [p]); if (f) return f; const d = dirOf(p); if (!d) return "ERROR: not found";
+      return JSON.stringify(Object.keys(d.d).sort().map((n) => ({ name: n, type: d.d[n] === null ? "dir" : "file", bytes: d.d[n] === null ? 0 : d.d[n].length, mtime: T }))); },
+    fileRead(p) { const f = rec("fileRead", [p]); if (f) return f; const [dp, n] = split(p); const d = dirOf(dp); if (!d || !(n in d.d)) return "ERROR: not found"; if (d.d[n] === null) return "ERROR: is a folder"; return d.d[n]; },
+    fileWrite(p, c) { const f = rec("fileWrite", [p, c]); if (f) return f; const [dp, n] = split(p); const d = dirOf(dp); if (!d) return "ERROR: not found"; d.d[n] = c; return "OK"; },
+    fileDirs(p) { const f = rec("fileDirs", [p]); if (f) return f; const q = p.endsWith("/") ? p : p + "/"; const [dp, n] = split(q.slice(0, -1)); dirOf(dp).d[n] = null; fs[q] = { d: {} }; return "OK"; },
+    fileCopy(a, b) { const f = rec("fileCopy", [a, b]); if (f) return f; const [da, na] = split(a), [db, nb] = split(b); dirOf(db).d[nb] = dirOf(da).d[na]; return "OK"; },
+    fileMove(a, b) { const f = rec("fileMove", [a, b]); if (f) return f; const [da, na] = split(a), [db, nb] = split(b); dirOf(db).d[nb] = dirOf(da).d[na]; delete dirOf(da).d[na]; return "OK"; },
+    fileDelete(p) { const f = rec("fileDelete", [p]); if (f) return f; const [dp, n] = split(p.replace(/\/$/, "")); delete dirOf(dp).d[n]; return "OK"; },
+    shellExec(c) { return this.shellExecT(c, 30); },
+    shellExecT(c, s) { const f = rec("shell", [c]); if (f) return f; const m = /tar czf '([^']+)'/.exec(c); const dm = /cd '([^']+)'/.exec(c);
+      if (m && dm) { dirOf(dm[1]).d[m[1]] = "TARBALL"; return "exit=0\n"; } if (/^sh '/.test(c)) return "exit=0\nran ok\n"; if (/chmod/.test(c)) return "exit=0\n"; return "exit=0\n"; }
+  };
+})();
diff --git a/tools/test_app_windows.js b/tools/test_app_windows.js
new file mode 100644
index 0000000..0a235e1
--- /dev/null
+++ b/tools/test_app_windows.js
@@ -0,0 +1,71 @@
+// App windows must behave as APPS, not as web pages. Regression for: refreshing a suite window
+// pushed file:///android_asset/<app>.html into the Marginalia search ("No search results found").
+// Real Chromium, fake bridge. Run: node tools/test_app_windows.js [homekeeper.html]
+"use strict";
+const { chromium } = require("playwright"); const fs = require("fs"), path = require("path");
+const FAKE = fs.readFileSync(path.join(__dirname, "lib", "fakebridge.js"), "utf8");
+const PAGE = process.argv[2] || path.join(__dirname, "..", "app", "src", "main", "assets", "homekeeper.html");
+const APPS = ["darkith-omega-termkit.html", "darkith-omega-diamondkeep.html", "darkith-omega-file-commander.html", "darkith-omega-omni-player.html"];
+(async () => {
+  const b = await chromium.launch(); let pass = 0, fail = 0;
+  const ck = (n, o, d) => { o ? pass++ : fail++; console.log((o ? "PASS " : "FAIL ") + n + (o ? "" : " :: " + d)); };
+  const pg = await b.newPage({ viewport: { width: 390, height: 800 } });
+  const errs = []; pg.on("pageerror", e => errs.push(String(e)));
+  await pg.addInitScript(FAKE); await pg.goto("file://" + PAGE); await pg.waitForTimeout(1500);
+  const r = await pg.evaluate((APPS) => {
+    const o = {}; const SEARCH = /marginalia|duckduckgo|search\?|\?q=/i;
+    o.norm = APPS.map(a => normalizeUrl("file:///android_asset/" + a));
+    o.normBad = [normalizeUrl("file:///etc/passwd"), normalizeUrl("file:///android_asset/../x.html"), normalizeUrl("file:///android_asset/nope.html"), normalizeUrl("file:///sdcard/a.html")];
+    o.cls = [classify("file:///android_asset/" + APPS[0]), classify("file:///etc/passwd")];
+    o.normNoSearch = APPS.map(a => !SEARCH.test(normalizeUrl("file:///android_asset/" + a).url));
+    return o;
+  }, APPS);
+  ck("every suite asset URL normalises to its aegis route, never a search", r.norm.every((n, i) => n.scheme === "aegis" && n.url === "aegis://asset/" + APPS[i]), JSON.stringify(r.norm));
+  ck("no suite URL ever resolves to a search engine", r.normNoSearch.every(Boolean), JSON.stringify(r.normNoSearch));
+  ck("other file: URLs and traversal are BLOCKED, not searched", r.normBad.every(n => n.scheme === "blocked"), JSON.stringify(r.normBad));
+  ck("classify: suite asset => aegis route, other file: => refused", r.cls[0] === "B" && r.cls[1] === "X", JSON.stringify(r.cls));
+  // omnibar-style resolve of the raw file URL opens the app itself. The suite shows apps as windows.
+  const t = await pg.evaluate(async (a) => {
+    const before = App.winList().length;
+    await App.resolve("file:///android_asset/" + a);
+    const L = App.winList();
+    return { added: L.length - before, uris: L.map(w => w.uri), tabs: App.tabs.map(x => x.uri) };
+  }, APPS[1]);
+  ck("resolve(file:///android_asset/app) opens exactly that app", t.added === 1 && t.uris.includes("file:///android_asset/" + APPS[1]), JSON.stringify(t));
+  ck("...and nothing at https://file:/// or a search engine", ![...t.uris, ...t.tabs].some(u => /^https:\/\/file:|marginalia|duckduckgo/i.test(u)), JSON.stringify(t));
+  const t2 = await pg.evaluate(async () => { const n = App.winList().length + App.tabs.length; await App.resolve("file:///etc/passwd"); return { grew: App.winList().length + App.tabs.length - n }; });
+  ck("file:///etc/passwd opens nothing", t2.grew === 0, JSON.stringify(t2));
+  // windows
+  for (const a of APPS) {
+    const w = await pg.evaluate((a) => {
+      const uri = "file:///android_asset/" + a;
+      const id = App.winOpen({ kind: "url", uri, title: "App " + a, content: uri, key: "k_" + a });
+      const W = App.winGet(id), el = W.el;
+      const vis = (sel) => { const e = el.querySelector(sel); return e ? getComputedStyle(e).display : "missing"; };
+      const before = W.frame && W.frame.src;
+      App.winReload(id);
+      const W2 = App.winGet(id);
+      App.winGo(id);                       /* must be a no-op for an app */
+      const W3 = App.winGet(id);
+      return { urlbarOn: el.querySelector(".win-urlbar").classList.contains("on"), bm: vis("[data-act=win-bm]"), ext: vis("[data-act=win-ext]"),
+        note: vis(".win-note"), title: el.querySelector(".win-title").textContent, before, after: W3.frame && W3.frame.src, uri: W3.uri, content: W3.content };
+    }, a);
+    ck(a + ": window has no address bar / bookmark / external / web note", !w.urlbarOn && w.bm === "none" && w.ext === "none" && w.note === "none", JSON.stringify(w));
+    ck(a + ": refresh + go keep the same app, never a search", /android_asset/.test(w.after || "") && w.uri === "file:///android_asset/" + a && !/marginalia|duckduckgo/.test(w.content + w.after), JSON.stringify(w));
+    ck(a + ": title does not show a file:// URL", !/file:\/\//.test(w.title), w.title);
+  }
+  // a real web window keeps its address bar and still searches free text
+  const web = await pg.evaluate(() => {
+    const id = App.winOpen({ kind: "url", uri: "https://example.com/", title: "Web", content: "https://example.com/", key: "web1" });
+    const el = App.winGet(id).el;
+    return { urlbarOn: el.querySelector(".win-urlbar").classList.contains("on"), bm: getComputedStyle(el.querySelector("[data-act=win-bm]")).display,
+      n1: normalizeUrl("example.com").url, n2: /marginalia/.test(normalizeUrl("quantum computing").url) };
+  });
+  ck("a real web window still has its address bar and bookmark", web.urlbarOn && web.bm !== "none", JSON.stringify(web));
+  ck("typed domains and free text still behave as before", web.n1 === "https://example.com" && web.n2, JSON.stringify(web));
+  // zero occlusion: every window opens fully inside the viewport, however many are stacked
+  const fit = await pg.evaluate(() => { const W = innerWidth; return App.winList().map(w => { const r = w.el.getBoundingClientRect(); return { id: w.id, left: Math.round(r.left), right: Math.round(r.right), W }; }); });
+  ck("no window runs off the right or left edge", fit.length > 0 && fit.every(f => f.left >= 0 && f.right <= f.W), JSON.stringify(fit));
+  ck("no page errors", errs.length === 0, errs.join(" | "));
+  console.log(pass + " pass, " + fail + " fail"); await b.close(); process.exit(fail ? 1 : 0);
+})();
diff --git a/tools/test_browser_gate.js b/tools/test_browser_gate.js
new file mode 100644
index 0000000..d0687eb
--- /dev/null
+++ b/tools/test_browser_gate.js
@@ -0,0 +1,44 @@
+// Browser gate + sanitizer + open-result test (fake bridge, real Chromium). Run: node tools/test_browser_gate.js [page]
+"use strict";
+const PAGE_DEFAULT = (f) => require("path").join(__dirname, "..", "app", "src", "main", "assets", f);
+const { chromium } = require("playwright"); const fs = require("fs");
+const FAKE = fs.readFileSync(__dirname + "/lib/fakebridge.js", "utf8") + `
+window.darkith.browserOpen = function(u){ var f = (window.__fail||{}).browserOpen; window.__calls.push(["browserOpen",u]); return f || "OK"; };`;
+let pass = 0, fail = 0; const bad = [];
+const ok = (c, n) => { if (c) pass++; else { fail++; bad.push(n); } console.log((c ? "PASS " : "FAIL ") + n); };
+(async () => {
+  const br = await chromium.launch();
+  const mk = async (bridge) => { const pg = await (await br.newContext({ viewport: { width: 390, height: 844 } })).newPage(); const errs = [];
+    pg.on("pageerror", (e) => errs.push(String(e))); pg.on("console", (m) => { if (m.type() === "error") errs.push(m.text()); });
+    if (bridge) await pg.addInitScript(FAKE); await pg.goto("file://" + (process.argv[2] || PAGE_DEFAULT("darkith-omega-diamondkeep.html"))); await pg.waitForTimeout(200); return { pg, errs }; };
+  const gate = (pg, u) => pg.evaluate((u) => { const i = document.getElementById("url-input"); i.value = u; document.getElementById("btn-nav").click(); return document.getElementById("nav-verdict").textContent; }, u);
+  const dom = (pg, h) => pg.evaluate((h) => { document.getElementById("dom-input").value = h; document.getElementById("btn-sanitize").click(); return document.getElementById("dom-verdict").textContent; }, h);
+  { const { pg, errs } = await mk(true);
+    const mustBlock = ["http://example.com", "javascript:alert(1)", "https://[::1]/", "https://172.20.1.1/", "https://100.64.0.1/", "https://2130706433/", "https://127.1/", "https://evil.localhost/", "https://[fd00::1]/", "https://[::ffff:127.0.0.1]/", "dk://nonsense", "dk://perms", "file:///sdcard/x", "data:text/html,<script>1</script>"];
+    for (const u of mustBlock) { const v = await gate(pg, u); ok(/^BLOCKED/.test(v), "gate blocks " + u + " → " + v.slice(0, 50)); }
+    for (const u of ["https://example.com/a?b=1", "dk://files", "dk://termkit"]) { const v = await gate(pg, u); ok(/^PASS/.test(v), "gate passes " + u + " → " + v.slice(0, 50)); }
+    ok(!/AF_UNIX/.test(await gate(pg, "dk://files")), "dk:// verdict no longer claims AF_UNIX verification");
+    const hazards = ['<scr<script>ipt>alert(1)</scr</script>ipt>', '<a href=" jav&#x09;ascript:alert(1)">x</a>', '<img src=x onerror=alert(1)>', '<svg onload=alert(1)>', '<meta http-equiv="refresh" content="0;url=https://x">', '<iframe srcdoc="<script>1</script>"></iframe>', '<div style="background:url(javascript:alert(1))">', '<form action="javascript:1"><input></form>', '<base href="https://evil/">'];
+    for (const h of hazards) ok(/^BLOCKED/.test(await dom(pg, h)), "dom flags " + h.slice(0, 38));
+    ok(/^PASS/.test(await dom(pg, "<p>hello <b>world</b></p>")), "dom clean page passes");
+    ok(!/clean page/i.test(await dom(pg, "<p>x</p>")), "dom PASS text no longer claims 'Clean page'");
+    const after = await pg.evaluate((h) => { document.getElementById("dom-input").value = h; document.getElementById("btn-omni-fix").click(); return document.getElementById("dom-input").value; }, '<scr<script>ipt>alert(1)</scr</script>ipt><p onclick="x()" title=ok>hi</p>');
+    ok(!/<scr|onclick/i.test(after) && /hi/.test(after), "omni-fix sanitizer removes nested-script bypass + handlers (" + after.replace(/\n/g, " ").slice(0, 60) + ")");
+    ok(!/^BLOCKED/.test(await dom(pg, after)), "sanitized output re-scans clean");
+    // navigation opens for real
+    await pg.evaluate(() => { document.getElementById("ambient-url").value = "https://example.com/p"; document.getElementById("btn-ambient-go").click(); });
+    ok((await pg.evaluate(() => window.__calls.filter((c) => c[0] === "browserOpen").length)) === 1, "go: https PASS calls browserOpen once");
+    ok(/opened in the Homekeeper browser/.test(await pg.$eval("#ambient-status", (e) => e.textContent)) && await pg.$eval("#ambient-status", (e) => e.classList.contains("verdict-pass")), "go: verdict says opened + green");
+    await pg.evaluate(() => { document.getElementById("ambient-url").value = "http://insecure.example/"; document.getElementById("btn-ambient-go").click(); });
+    ok((await pg.evaluate(() => window.__calls.filter((c) => c[0] === "browserOpen").length)) === 1, "go: blocked URL never reaches browserOpen");
+    await pg.evaluate(() => { window.__fail.browserOpen = "ERROR: no activity"; document.getElementById("ambient-url").value = "https://example.org/z"; document.getElementById("btn-ambient-go").click(); });
+    ok(/NOT OPENED/.test(await pg.$eval("#ambient-status", (e) => e.textContent)) && await pg.$eval("#ambient-status", (e) => e.classList.contains("verdict-block")), "go: bridge error => NOT OPENED + red, no false PASS");
+    ok(errs.length === 0, "live: no console errors " + errs.join("|"));
+  }
+  { const { pg, errs } = await mk(false);
+    await pg.evaluate(() => { document.getElementById("ambient-url").value = "https://example.com/p"; document.getElementById("btn-ambient-go").click(); });
+    ok(/NOT OPENED/.test(await pg.$eval("#ambient-status", (e) => e.textContent)), "no bridge: go => NOT OPENED, honest");
+    ok(errs.length === 0, "absent: no console errors " + errs.join("|"));
+  }
+  console.log(`\n${pass} pass, ${fail} fail`); if (fail) console.log("FAILED:", bad.join(" | ")); await br.close(); process.exit(fail ? 1 : 0);
+})();
diff --git a/tools/test_selfbuild.js b/tools/test_selfbuild.js
new file mode 100644
index 0000000..bdcba2b
--- /dev/null
+++ b/tools/test_selfbuild.js
@@ -0,0 +1,35 @@
+// TermKit `selfbuild` test (fake bridge, real Chromium). Run: node tools/test_selfbuild.js [page]
+const { chromium } = require("playwright"); const fs=require("fs");
+const FAKE=fs.readFileSync(__dirname+"/lib/fakebridge.js","utf8");
+const page=process.argv[2]||require("path").join(__dirname,"..","app","src","main","assets","darkith-omega-termkit.html");
+(async()=>{const b=await chromium.launch();let pass=0,fail=0;const ck=(n,o,d)=>{o?pass++:fail++;console.log((o?"PASS ":"FAIL ")+n+(o?"":" :: "+d))};
+async function run(extra,cmd){const pg=await b.newPage({viewport:{width:390,height:800}});const errs=[];pg.on("pageerror",e=>errs.push(String(e)));
+ await pg.addInitScript(FAKE+extra);await pg.goto("file://"+page);await pg.waitForTimeout(500);
+ await pg.fill("#term-form input, #term-input, input[type=text]",cmd).catch(()=>{});
+ const inp=await pg.evaluate(()=>{const f=document.getElementById("term-form");return f?f.querySelector("input")?.id||"noid":"noform"});
+ await pg.fill("#term-form input",cmd);await pg.press("#term-form input","Enter");await pg.waitForTimeout(400);
+ const txt=await pg.evaluate(()=>document.getElementById("term-out").textContent);const calls=await pg.evaluate(()=>window.__calls||[]);await pg.close();return {txt,calls,errs}}
+const OKA=`window.darkith.selfRepackAssets=function(p){window.__calls.push(["selfRepackAssets",p]);return "OK:/sdcard/Download/Homekeeper_self_1.apk\\n3 replaced, 1 added, 120 carried"};window.darkith.installApkNative=function(a){window.__calls.push(["install",a]);return "OK: installer opened"};window.darkith.selfRepack=function(p){window.__calls.push(["selfRepack",p]);return "OK:/sdcard/Download/Homekeeper_self_2.apk"};`;
+let r=await run(OKA,"selfbuild --assets /sdcard/Darkith/pages");
+ck("--assets -> selfRepackAssets(folder)",r.calls.some(c=>c[0]==="selfRepackAssets"&&c[1]==="/sdcard/Darkith/pages"),JSON.stringify(r.calls));
+ck("installs the apk it built",r.calls.some(c=>c[0]==="install"&&c[1]==="/sdcard/Download/Homekeeper_self_1.apk"),JSON.stringify(r.calls));
+ck("prints entry counts",/entries\s+: 3 replaced, 1 added, 120 carried/.test(r.txt),r.txt);
+ck("never reaches the Android shell",!r.calls.some(c=>c[0]==="shellExec"||c[0]==="shellExecT"),JSON.stringify(r.calls));
+ck("no page errors",r.errs.length===0,r.errs.join("|"));
+r=await run(`window.darkith.selfRepackAssets=function(p){return "ERROR: not a folder: "+p};window.darkith.installApkNative=function(a){window.__calls.push(["install",a]);return "OK"};`,"selfbuild --assets /nope");
+ck("bridge ERROR => BLOCKED line, no install",/BLOCKED · selfbuild: not a folder: \/nope/.test(r.txt)&&!r.calls.some(c=>c[0]==="install"),r.txt);
+r=await run(OKA,"selfbuild --assets /x --no-install");
+ck("--no-install builds only",r.calls.some(c=>c[0]==="selfRepackAssets")&&!r.calls.some(c=>c[0]==="install")&&/not installed/.test(r.txt),r.txt+JSON.stringify(r.calls));
+r=await run(OKA,"selfbuild /sdcard/Download/homekeeper.html --no-install");
+ck("single page -> selfRepack",r.calls.some(c=>c[0]==="selfRepack"&&c[1]==="/sdcard/Download/homekeeper.html"),JSON.stringify(r.calls));
+r=await run(`window.darkith.selfRepack=function(p){return "OK:/x"};`,"selfbuild --assets /x");
+ck("old APK => BLOCKED naming the missing method",/BLOCKED · selfbuild: this APK has no selfRepackAssets/.test(r.txt),r.txt);
+r=await run(OKA,"selfbuild --assets");
+ck("--assets without folder => usage",/usage: selfbuild --assets/.test(r.txt)&&!r.calls.some(c=>c[0]==="selfRepackAssets"),r.txt);
+r=await run(OKA,"selfbuild a.html --assets /x");
+ck("page + --assets => refused",/either a page or --assets/.test(r.txt)&&!r.calls.length,r.txt);
+r=await run(OKA,"selfbuild --bogus");
+ck("unknown option refused",/unknown option --bogus/.test(r.txt),r.txt);
+r=await run(`window.darkith.selfRepackAssets=function(p){return "OK:/sdcard/Download/a.apk"};window.darkith.installApkNative=function(a){return "ERROR: installer refused"};`,"selfbuild --assets /x");
+ck("installer ERROR => BLOCKED, not PASS",/BLOCKED · install: installer refused/.test(r.txt),r.txt);
+console.log(pass+" pass, "+fail+" fail");await b.close();process.exit(fail?1:0)})();
-- 
2.43.0


From c6d4e83e2030254d2078bf6dd9279a73d5a4b668 Mon Sep 17 00:00:00 2001
From: Claude <noreply@anthropic.com>
Date: Sun, 20 Dec 2026 11:51:09 +0800
Subject: [PATCH 2/7] browser: ONE endpoint, canonical dedupe, tab strip,
 working Home launcher, cold-start replay

DK.openWeb, App.openTab, the S.openTab override and the float559 wrapper were four web
entry points with three dedupe key spaces; they now share App.openWebUri/openTab keyed on
canonUri(). Web URLs never become floating windows. Home launcher reads the real bookmark
shape (strings), is styled and clickable inside its frame. Shell gets a real isPrivateHost
(DK.openWeb skipped the gate silently because the function only existed in DiamondKeep).
__dkPendingWeb is now consumed on boot and replayed on page load.

Co-Authored-By: Claude Sonnet 5.5 <noreply@anthropic.com>
Claude-Session: https://claude.ai/code/session_01AUc79nUL1cbMfnSoyzZthq
---
 app/src/main/assets/homekeeper.html           | 249 ++++++++++++------
 .../transliaison/HomekeeperActivity.kt        |  11 +-
 tools/private_addr_gate.py                    |  15 ++
 tools/test_browser_single.js                  | 151 +++++++++++
 tools/test_suite_apps.js                      |  12 +-
 5 files changed, 347 insertions(+), 91 deletions(-)
 create mode 100644 tools/test_browser_single.js

diff --git a/app/src/main/assets/homekeeper.html b/app/src/main/assets/homekeeper.html
index c6db755..6a35a28 100644
--- a/app/src/main/assets/homekeeper.html
+++ b/app/src/main/assets/homekeeper.html
@@ -356,6 +356,9 @@ input[type=range]::-webkit-slider-thumb{-webkit-appearance:none;width:28px;heigh
 .hk-tile-kind{font-family:var(--mono,monospace);font-size:9.5px;letter-spacing:.06em;text-transform:uppercase;color:var(--accent,#e8c268);opacity:.85}
 #viewer{position:fixed;inset:0;z-index:35;background:var(--bg);display:none;flex-direction:column;padding-bottom:calc(var(--task-h) + var(--sab))}
 #viewer.on{display:flex}
+#viewer-tabs{display:none;gap:6px;padding:6px 8px;overflow-x:auto;border-bottom:1px solid var(--line,rgba(255,255,255,.12));flex:none}
+.vtab{display:flex;align-items:center;gap:6px;flex:none;max-width:44vw;padding:6px 10px;border-radius:10px;border:1px solid var(--line,rgba(255,255,255,.12));font-size:12px;white-space:nowrap}
+.vtab .t{overflow:hidden;text-overflow:ellipsis}.vtab.on{border-color:var(--accent);color:var(--accent)}.vtab .x{opacity:.7;padding:0 2px}.vtab.add{justify-content:center;min-width:30px}
 .viewer-top{display:flex;align-items:center;gap:8px;padding:calc(var(--sat) + 6px) 12px 8px;border-bottom:1px solid var(--line);background:var(--panel-solid)}
 #viewer-title{flex:1;font-family:var(--mono);font-size:12px;color:var(--dim);overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
 .ibtn{width:44px;height:44px;border-radius:14px;background:var(--line);border:1px solid var(--line-bright);display:flex;align-items:center;justify-content:center;cursor:pointer;flex-shrink:0}
@@ -602,6 +605,7 @@ input[type=range]::-webkit-slider-thumb{-webkit-appearance:none;width:28px;heigh
     <button class="ibtn" id="viewer-mint" data-act="viewer-mint" aria-label="Mint" style="color:var(--accent)"><svg class="svg-icon" viewBox="0 0 24 24"><path d="M12 2l3 7h7l-5.5 4.5L18.5 21 12 16.5 5.5 21l2-7.5L2 9h7z"/></svg></button>
     <button class="ibtn" data-act="viewer-close" aria-label="Close tab" style="color:var(--red)"><svg class="svg-icon" viewBox="0 0 24 24"><path d="M18 6L6 18M6 6l12 12"/></svg></button>
   </div>
+  <div id="viewer-tabs" role="tablist" aria-label="Browser tabs"></div>
   <div id="viewer-note">Many sites refuse to load inside frames. If this stays blank, use ↗ to open it outside.</div>
   <div id="viewer-frames"></div>
 </div>
@@ -662,6 +666,57 @@ const $$=(s,r=document)=>Array.from(r.querySelectorAll(s));
  * under itself.
  */
 const DK_SANDBOX_POLICY = 'allow-scripts allow-same-origin allow-forms allow-modals allow-popups allow-downloads';
+/* isPrivateHost: byte-identical to the DiamondKeep gate (tools/private_addr_gate.py checks both pages). */
+function _octets(h) {
+      const m = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/.exec(h);
+      if (!m) return null;
+      const o = [+m[1], +m[2], +m[3], +m[4]];
+      return o.some((x) => x > 255) ? null : o;
+    }
+    function isPrivateHost(raw) {
+      let h = String(raw || "").trim().toLowerCase();
+      if (!h) return true;
+      // strip IPv6 brackets and any zone id
+      if (h.startsWith("[")) h = h.slice(1, h.indexOf("]") === -1 ? undefined : h.indexOf("]"));
+      h = h.split("%")[0];
+      if (h === "localhost" || h.endsWith(".localhost") || h.endsWith(".")) return true;
+      if (h.includes("nip.io")) return true;
+      // hex / octal / decimal-integer aliases of an address
+      if (/^0x[0-9a-f]+$/.test(h) || /^0[0-7]+$/.test(h) || /^\d+$/.test(h)) return true;
+      // IPv6: loopback, link-local, unique-local, v4-mapped loopback
+      if (h === "::1" || h === "::") return true;
+      if (/^f[cd][0-9a-f]{0,2}:/.test(h)) return true;              // fc00::/7
+      if (/^fe[89ab][0-9a-f]?:/.test(h)) return true;              // fe80::/10
+      if (h.includes("::ffff:")) {                                 // v4-mapped: re-test the v4 tail
+        const tail = h.slice(h.lastIndexOf(":") + 1);
+        if (tail) return isPrivateHost(tail);
+        return true;
+      }
+      let o = _octets(h);
+      if (!o) {
+        // Short form: "127.1" is 127.0.0.1, "10.1" is 10.0.0.1. Browsers expand these, so
+        // a gate that only understands four octets lets 127.1 through to the loopback.
+        // a.b.c pads the LAST octet (192.168.1 == 192.168.1.0), a.b pads the last two.
+        const three = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/.exec(h);
+        const two = /^(\d{1,3})\.(\d{1,3})$/.exec(h);
+        if (three) o = [+three[1], +three[2], +three[3], 0];
+        else if (two) o = [+two[1], +two[2], 0, 0];
+        if (o && o.some((x) => x > 255)) o = null;
+      }
+      if (!o) return false;
+      const [a, b] = o;
+      if (a === 0) return true;                                    // 0.0.0.0/8
+      if (a === 10) return true;                                   // 10/8
+      if (a === 127) return true;                                  // 127/8
+      if (a === 169 && b === 254) return true;                     // 169.254/16
+      if (a === 172 && b >= 16 && b <= 31) return true;            // 172.16/12
+      if (a === 192 && b === 168) return true;                     // 192.168/16
+      if (a === 100 && b >= 64 && b <= 127) return true;           // 100.64/10 (CGNAT)
+      if (a === 198 && (b === 18 || b === 19)) return true;        // 198.18/15 bench
+      if (a >= 224) return true;                                   // multicast + reserved
+      return false;
+    }
+    /* END isPrivateHost */
 const DK = window.DK || (window.DK = {});
 DK.SANDBOX = DK_SANDBOX_POLICY;
 /* DK.mountFrame(parent, opts) -> the iframe. opts: {id, src, srcdoc, title}
@@ -695,25 +750,13 @@ DK.openWeb = function (url) {
     }
     const host = _hostOf(url);
     if (!host) return { ok: false, err: "cannot determine host" };
-    if (typeof isPrivateHost === "function" && isPrivateHost(host))
-      return { ok: false, err: "refused: private address " + host };
-    const holder = document.getElementById("viewer-frames");
-    if (!holder) return { ok: false, err: "no viewer surface" };
-    /* IDEMPOTENT: the same URL already open focuses that frame instead of mounting a
-       second identical one. Keyed on the exact src, so two different URLs still get two
-       frames - the rule is one frame per address, not one frame total. */
-    const want = String(url);
-    const live = Array.prototype.slice.call(holder.querySelectorAll("iframe"));
-    const same = live.find(function (f) { return f.getAttribute("src") === want; });
-    if (same) {
-      live.forEach(function (f) { f.classList.toggle("show", f === same); });
-      return { ok: true, err: "", focused: true };
-    }
-    const id = "web-" + Date.now().toString(36);
-    const f = DK.mountFrame(holder, { id: id, src: want, title: "Browser" });
-    f.classList.add("show");
-    document.getElementById("viewer") && document.getElementById("viewer").classList.add("on");
-    return { ok: true, err: "" };
+    if (isPrivateHost(host)) return { ok: false, err: "refused: private address " + host };
+    /* ONE browser: the page's tab surface. DK.openWeb owns no frames of its own any more
+       (it used to mount an unregistered frame keyed on the raw src string), so a tab opened
+       here has a header, can be closed, and dedupes with every other entry point. */
+    if (!window.App || typeof App.openWebUri !== "function") return { ok: false, err: "browser not ready" };
+    const r = App.openWebUri(String(url));
+    return r && r.id ? { ok: true, err: "", focused: !!r.focused, id: r.id } : { ok: false, err: "browser refused" };
   } catch (e) { return { ok: false, err: String((e && e.message) || e) }; }
 };
 /* ── DK.BROWSER:END ──────────────────────────────────────────────────────────── */
@@ -793,6 +836,18 @@ const APP_ASSET_LIST=Object.keys(APP_ASSETS).map(k=>APP_ASSETS[k]);
    web address. It must never be classified as a search term, never be shown an address bar,
    and never be handed to a search engine: refreshing a suite window used to push its own asset
    URL into the Marginalia search box ("No search results found"). Only allow-listed pages match. */
+/* ONE identity for a web page. Every entry point (omni bar, bookmarks, DiamondKeep, the shell
+   terminal, the browser homepage) dedupes on this key, so https://Example.com, https://example.com/
+   and https://example.com/#top are the same page and can never exist twice. Only the scheme, host,
+   default port, empty path and fragment are normalised; path and query are never rewritten. */
+function canonUri(u){
+  const t=String(u==null?'':u).trim();
+  const m=/^(https?):\/\/([^\/?#]*)([^?#]*)(\?[^#]*)?(#.*)?$/i.exec(t);
+  if(!m)return t;
+  let host=m[2].toLowerCase(),sch=m[1].toLowerCase();
+  host=host.replace(/^([^@]*@)?(.*?)(?::(\d+))?$/,(a,ui,h,pt)=>(ui||'')+h+((pt&&!((sch==='http'&&pt==='80')||(sch==='https'&&pt==='443')))?':'+pt:''));
+  return sch+'://'+host+(m[3]||'/')+(m[4]||'');
+}
 function appAssetOf(u){
   const m=/^file:\/\/\/android_asset\/([A-Za-z0-9._-]+)([?#].*)?$/.exec(String(u||'').trim());
   if(!m||APP_ASSET_LIST.indexOf(m[1])<0)return null;
@@ -1234,20 +1289,16 @@ const App={
            Handing it to browserOpen produced https://aegis://... and a dead page. */
         if(/^aegis:\/\//i.test(url)){this.resolve(url);return}
         if(!/^https?:\/\//i.test(url)){this.log('open refused: '+url,'err');return}
-        /* ONE browser. This used to hand the URL to the native WebView overlay, which
-           is a second browser surface with its own address bar - the "static fixed
-           window old browser" the Operator kept hitting. A web URL now opens in the
-           same DK.mountFrame layer every other page uses, so there is exactly one
-           browser in the app. */
-        if(DK&&typeof DK.openWeb==='function'){
-          const r=DK.openWeb(url);
-          this.log('browser → '+url+(r&&r.ok?'':' ('+(r&&r.err||'failed')+')'),r&&r.ok?'sys':'err');
-          if(r&&r.ok)this.minimizeViewer();
-          return;
-        }
-        const nb=bcall('browserOpen',url);
-        if(nb.ok){this.log('browser → '+url,'sys');this.minimizeViewer()}
-        else this.log('browser failed: '+nb.err,'err');
+        /* ONE browser: DK.openWeb opens (or focuses) a tab. Nothing minimises the viewer afterwards;
+           that was the native overlay's hand-off and it hid the tab that had just opened. */
+        const r=DK.openWeb(url);
+        this.log('browser → '+url+(r.ok?(r.focused?' (focused existing tab)':''):' ('+(r.err||'failed')+')'),r.ok?'sys':'err');
+        return;
+      }
+      if(d.__hk==='go'){
+        const q=String(d.q||'').trim().slice(0,2048);
+        const k=q&&classify(q);
+        if(k==='C'||k==='S')this.resolve(q);else this.log('go refused: '+q.slice(0,60),'err');
         return;
       }
       if(d.__hk!=='nav')return;
@@ -1527,6 +1578,7 @@ const App={
     /* The 4 Ω suite apps replace the old in-page Files and Terminal views.
        Keep the routes alive for old bookmarks and links, but land on the real app. */
     if(m==='term'||m==='terminal'||m==='shell')return this.openSuiteApp('termkit');
+    if(m==='browser'||m==='web')return this.openHome();
     if(m==='files'||m==='fs')return this.openSuiteApp('files');
     if(m==='ai'||m==='assistant'||m==='omega-ai')return this.nav('ai');
     if(m==='settings'||m.startsWith('settings/')){this.nav('settings');const p=m.split('/')[1];if(p)setTimeout(()=>this.settingsGo(p),60);return}
@@ -1589,26 +1641,46 @@ if(m==='forgetest'){
 
   /* ------------------------------------------------------------ tabs / viewer / autophagy */
   openTab(o){
-    /* IDEMPOTENT. Opening a URI that is already open must FOCUS that tab, not stack a
-     * second identical frame. Without this every tap on a bookmark, a favourite or a
-     * webapp left another copy behind, which is the accumulation the Operator keeps
-     * hitting. Keyed on the resolved URI so the same page cannot exist twice. */
-    try {
-      const key = String((o && (o.uri || o.content)) || '').trim();
-      if (key) {
-        const dup = this.tabs.find(t => !t.bin && String(t.uri || '') === key);
-        if (dup) { this.showTab(dup.id); return dup; }
-      }
-    } catch (_) {}
-
-    /* Only real web pages go to the native browser. It has no javascript bridge
-       by design (it loads untrusted internet content), so sending a suite app
-       there stripped it of window.darkith and every file call became a no-op. */
-    if(o.isUrl&&this.hasNative('browserOpen')&&/^https?:\/\//i.test(o.content)){const nb=bcall('browserOpen',o.content);if(nb.ok){this.log('browser → '+o.content,'sys');this.minimizeViewer();return null}this.log('native browser failed: '+nb.err+' · using frame','err')}
-    const ex=this.tabs.find(t=>t.uri===o.uri&&!t.bin&&o.isUrl);
-    if(ex){this.showTab(ex.id);return ex.id}
-    const t={id:'tab_'+(++this.tabSeq),uri:o.uri,title:o.title||'Tab',content:o.content,isUrl:!!o.isUrl,trusted:!!o.trusted,frame:null,bin:false,t:Date.now(),snap:null};
-    this.tabs.push(t);this.showTab(t.id);this.autoYield();return t.id;
+    /* The ONE tab endpoint. Dedupe is on canonUri(): the same page focuses its tab instead of
+     * stacking a copy. There is no native browser to hand off to (it was deleted), and calling
+     * browserOpen from here would bounce back through showBrowser -> DK.openWeb -> openTab. */
+    o=o||{};
+    const key=canonUri(o.uri||o.content||'');
+    const isWeb=!!o.isUrl&&/^https?:\/\//i.test(key);
+    if(key){
+      const dup=this.tabs.find(t=>!t.bin&&t.key===key);
+      if(dup){this.showTab(dup.id);dup.focusedAgain=true;return dup.id}
+      const res=this.tabs.find(t=>t.bin&&t.key===key);
+      if(res){this.showTab(res.id);return res.id}
+    }
+    if(isWeb&&!this.tabs.some(t=>t.kind==='home'&&!t.bin))this._mkTab({uri:'aegis://browser',title:'Home',content:this.homeLaunchpad(),isUrl:false,trusted:true,kind:'home'},false);
+    return this._mkTab(o,true);
+  },
+  _mkTab(o,show){
+    const key=canonUri(o.uri||o.content||'');
+    const t={id:'tab_'+(++this.tabSeq),key,uri:o.uri,title:o.title||'Tab',content:o.content,isUrl:!!o.isUrl,trusted:!!o.trusted,kind:o.kind||'',frame:null,bin:false,t:Date.now(),snap:null};
+    this.tabs.push(t);
+    if(show){this.showTab(t.id);this.autoYield()}
+    else this.renderViewerTabs();
+    return t.id;
+  },
+  /* A web address asked for by anything: returns {id, focused}. focused=true means an existing
+   * tab for the same page was reused. */
+  openWebUri(url,title){
+    const key=canonUri(url);
+    if(!/^https?:\/\//i.test(key))return{id:null,focused:false};
+    const before=this.tabs.find(t=>t.key===key);
+    let host='web';try{host=new URL(key).hostname}catch(_){}
+    const id=this.openTab({uri:key,title:title||host,content:key,isUrl:true});
+    return{id,focused:!!before};
+  },
+  /* The browser's tab headers, inside the browser window. */
+  renderViewerTabs(){
+    const el=document.getElementById('viewer-tabs');if(!el)return;
+    const vis=this.tabs.filter(t=>!t.bin&&(t.kind==='home'||(t.isUrl&&!appAssetOf(t.uri))));
+    el.innerHTML=vis.map(t=>`<div class="vtab ${t.id===this.currentTab?'on':''}" role="tab" aria-selected="${t.id===this.currentTab}" data-act="tab-open" data-id="${t.id}"><span class="t">${t.kind==='home'?'⌂ Home':esc(t.title)}</span>${t.kind==='home'?'':`<span class="x" data-act="tab-close" data-id="${t.id}" aria-label="Close tab">✕</span>`}</div>`).join('')
+      +'<div class="vtab add" role="button" data-act="browser-home" aria-label="Home tab">+</div>';
+    el.style.display=vis.length?'flex':'none';
   },
   makeFrame(t){
     const f=DK.mountFrame($('#viewer-frames'),t.isUrl?{id:t.id,src:t.content}:{id:t.id,srcdoc:t.content});
@@ -1617,45 +1689,48 @@ if(m==='forgetest'){
   showTab(id){
     const t=this.tabs.find(x=>x.id===id);if(!t)return;
     if(t.bin){this.resurrect(id);return}
+    if(t.kind==='home'){t.content=this.homeLaunchpad();if(t.frame)t.frame.srcdoc=t.content}
     if(!t.frame)this.makeFrame(t);
     $$('#viewer-frames iframe').forEach(f=>f.classList.toggle('show',f===t.frame));
-    this.currentTab=id;t.t=Date.now();
+    this.currentTab=id;t.t=Date.now();if(t.kind==='home'||(t.isUrl&&!appAssetOf(t.uri)))this.lastBrowserTab=id;
     const isApp=t.isUrl&&!!appAssetOf(t.uri),isWeb=t.isUrl&&!isApp;
     if(t.kind==='home'||isWeb)this.lastBrowserTab=id;
     $('#viewer-title').textContent=t.kind==='home'?'Browser':(isApp?t.title:t.title+' · '+t.uri);
     $('#viewer-note').style.display=isWeb?'block':'none';
-    $('#viewer-mint').style.display=t.isUrl?'none':'flex';
+    $('#viewer-mint').style.display=(t.isUrl||t.kind==='home')?'none':'flex';
     $('#viewer-bm').style.display=isWeb?'flex':'none';
     {const ve=document.querySelector('[data-act=viewer-ext]');if(ve)ve.style.display=isApp?'none':'';}
     const v=$('#viewer'),was=v.classList.contains('on');v._min=false;v.classList.add('on');
     if(!was)this.anim(v,[{transform:'translateY(14%) scale(.96)',opacity:0},{transform:'none',opacity:1}]);
-    this.toggleVault(false);this.renderTasks();this.tickWidgets();
+    this.renderViewerTabs();this.toggleVault(false);this.renderTasks();this.tickWidgets();
   },
   /* The browser's default tab. A tab is a launchpad: this one is the browser HOMEPAGE,
    * a drawer of the webapps already forged (APP_ASSETS), plus bookmarks and favourites,
    * addressed by URI. It renders in the SAME single browser surface as every other tab,
    * so there is no second UI and nothing to diverge. */
   homeLaunchpad(){
-    const rows = [];
-    const seen = Object.create(null);
-    const add = (name, uri, kind) => {
-      const u = String(uri || '').trim();
-      if (!u || seen[u]) return;          // dedupe by URI, not by label
-      seen[u] = 1;
-      rows.push({ name: String(name || u), uri: u, kind: kind });
-    };
-    try { Object.keys(APP_ASSETS).forEach(k => add(k, 'aegis://asset/' + APP_ASSETS[k], 'webapp')); } catch (_) {}
-    try { (this.bookmarks || []).forEach(b => add(b.title || b.uri, b.uri, 'bookmark')); } catch (_) {}
-    try { (this.favorites || []).forEach(b => add(b.title || b.uri, b.uri, 'favorite')); } catch (_) {}
-    const items = rows.map(r =>
-      '<button class="hk-tile" data-act="open" data-uri="' + esc(r.uri) + '" data-kind="' + r.kind + '">' +
-      '<span class="hk-tile-lbl">' + esc(r.name) + '</span>' +
-      '<span class="hk-tile-kind">' + r.kind + '</span></button>').join('');
-    return '<div class="hk-home">' +
-           '<div class="hk-home-h">Browser</div>' +
-           '<div class="hk-home-sub">' + rows.length + ' launchable · forged webapps, bookmarks, favourites</div>' +
-           '<div class="hk-grid">' + (items || '<div class="hk-home-sub">No webapps, bookmarks or favourites yet.</div>') + '</div>' +
-           '</div>';
+    const rows=[],seen=Object.create(null);
+    const add=(name,uri,kind)=>{const u=String(uri||'').trim();const k=canonUri(u);if(!u||seen[k])return;seen[k]=1;rows.push({name:String(name||u),uri:u,kind})};
+    const label={};(this.apps||[]).forEach(a=>{label[a.action]=a.label});
+    try{Object.keys(APP_ASSETS).forEach(k=>{const u='aegis://asset/'+APP_ASSETS[k];add(label[u]||k,u,'webapp')})}catch(_){}
+    try{(this.bookmarks||[]).forEach(b=>{const u=typeof b==='string'?b:(b&&b.uri)||'';let h=u;try{h=new URL(u).hostname||u}catch(_){}add((b&&b.title)||h,u,'bookmark')})}catch(_){}
+    const cs=getComputedStyle(document.documentElement);
+    const v=(n,d)=>(cs.getPropertyValue(n)||'').trim()||d;
+    const bg=v('--bg','#050505'),fg=v('--text-primary',v('--text','#e8ecf1')),acc=v('--accent','#e8c268'),dim=v('--dim','#8b93a1');
+    const tiles=rows.map(r=>`<button class="t" data-uri="${esc(r.uri)}"><span class="n">${esc(r.name)}</span><span class="k">${r.kind}</span></button>`).join('');
+    return `<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><style>
+:root{color-scheme:dark light}html,body{margin:0;background:${bg};color:${fg};font:14px system-ui,sans-serif}
+.h{padding:16px 14px 24px}h1{font-size:20px;margin:0 0 2px}.s{font:11px ui-monospace,monospace;color:${dim};margin-bottom:12px}
+form{display:flex;gap:8px;margin-bottom:14px}input{flex:1;min-width:0;padding:11px 12px;border-radius:12px;border:1px solid ${dim}55;background:transparent;color:inherit;font:inherit}
+.go{padding:0 14px;border-radius:12px;border:0;background:${acc};color:#111;font-weight:700}
+.g{display:grid;grid-template-columns:repeat(auto-fill,minmax(104px,1fr));gap:10px}
+.t{display:flex;flex-direction:column;align-items:flex-start;gap:4px;min-height:64px;padding:10px 11px;border-radius:14px;border:1px solid ${dim}55;background:transparent;color:inherit;text-align:left;font:inherit}
+.t:active{transform:scale(.97)}.n{font-size:12.5px;font-weight:600;word-break:break-word}.k{font:9.5px ui-monospace,monospace;letter-spacing:.06em;text-transform:uppercase;color:${acc}}
+</style><div class="h"><h1>Browser</h1><div class="s">${rows.length} launchable · forged webapps and bookmarks</div>
+<form id="f"><input id="q" placeholder="Search or enter address" autocomplete="off" autocapitalize="off" spellcheck="false" enterkeyhint="go"><button class="go" type="submit">Go</button></form>
+<div class="g">${tiles||'<div class="s">No webapps or bookmarks yet.</div>'}</div></div>
+<script>document.addEventListener('click',function(e){var b=e.target.closest('[data-uri]');if(b)parent.postMessage({__hk:'open',url:b.getAttribute('data-uri')},'*')});
+document.getElementById('f').addEventListener('submit',function(e){e.preventDefault();var q=document.getElementById('q').value.trim();if(q)parent.postMessage({__hk:'go',q:q},'*')});<\/script>`;
   },
   openHome(){
     const html = this.homeLaunchpad();
@@ -1673,7 +1748,7 @@ if(m==='forgetest'){
     const t=this.tabs.find(x=>x.id===id);if(!t)return;
     this.destroyFrame(t);this.tabs=this.tabs.filter(x=>x!==t);
     if(this.currentTab===id){const next=this.tabs.filter(x=>!x.bin).slice(-1)[0];if(next)this.showTab(next.id);else{this.currentTab=null;$('#viewer').classList.remove('on')}}
-    this.log('closed '+t.title,'sys');this.renderTasks();this.renderVault();this.tickWidgets();
+    this.log('closed '+t.title,'sys');this.renderViewerTabs();this.renderTasks();this.renderVault();this.tickWidgets();
   },
   yieldTab(id){
     const t=this.tabs.find(x=>x.id===id);if(!t||t.bin)return;
@@ -2123,6 +2198,8 @@ if(m==='forgetest'){
   /* ------------------------------------------------------------ bindings */
   bindAll(){
     this.bindSphere();this.bindSplitter();this.bindEdgeBack();this.bindAppNav();Press.bind();
+    /* a web URL that reached the page before it booted (native cold start) is opened now */
+    setTimeout(()=>{const u=window.__dkPendingWeb;if(u){window.__dkPendingWeb=null;DK.openWeb(u)}},0);
     document.addEventListener('click',e=>{
       const a=e.target.closest('[data-act]');if(!a)return;e.stopPropagation();this.act(a.dataset.act,a.dataset,a,e)});
     $('#omni').addEventListener('submit',e=>this.submitOmni(e));
@@ -2428,6 +2505,8 @@ if(m==='forgetest'){
       case'viewer-mint':return this.viewerMint();
       case'viewer-bm':return this.viewerBookmark();
       case'viewer-close':return this.currentTab&&this.closeTab(this.currentTab);
+      case'browser-home':return this.openHome();
+      case'browser-show':{const id=this.tabs.some(t=>t.id===this.lastBrowserTab&&!t.bin)?this.lastBrowserTab:(this.tabs.find(t=>!t.bin&&(t.kind==='home'||(t.isUrl&&!appAssetOf(t.uri))))||{}).id;return id?this.showTab(id):this.openHome()}
       case'forge-preview-unified':return this.forgePreviewUnified(d.id);
       case'forge-save-new':return this.forgeSaveNew();
       case'open-unified':return this.openUnifiedEditor(d.id||null);
@@ -9076,7 +9155,7 @@ function boot(){
   /* Every app / file / web open becomes a window. Native-browser opens keep their stock path. */
   App.openTab=function(o){
     if(!o)return origOpenTab(o);
-    if(o.isUrl&&App.hasNative&&App.hasNative('browserOpen'))return origOpenTab(o);   // stock: hands off to the native browser
+    if(o.isUrl)return origOpenTab(o);   // web -> the one browser tab; app pages -> their window (one key space). Never depends on the bridge.
     const key='open:'+(o.uri||o.title);
     const ex=App.winList().find(w=>w.key===key);
     if(ex){App.winShow(ex.id);return ex.id}                                            // already open: bring it forward, don't reload it
@@ -18233,16 +18312,12 @@ window.SAVF_STDATTRIB = (window.parent && window.parent !== window && window.par
   var _openTab=S.openTab;
   S.openTab=function(o){
     o=o||{};
-    /* Only internet pages go to the native browser. A suite app sent there loses
-       window.darkith (that WebView carries no javascript interface) and every
-       file call silently no-ops, which is why none of the apps ever ran. */
-    if(o.isUrl && /^https?:\/\//i.test(o.content||'') && typeof this.hasNative==='function' && this.hasNative('browserOpen')){
-      var nb=bcall('browserOpen',o.content);
-      if(nb && nb.ok){ this.log('browser \u2192 '+o.content,'sys'); if(this.minimizeViewer)this.minimizeViewer(); return null; }
-      this.log('native browser failed: '+(nb&&nb.err||'')+' \u00b7 using window','err');
-    }
+    /* A suite app page keeps its floating window. Everything else that is a web address is a TAB
+       in the one browser, through the one endpoint (dedupe on canonUri). No native hop, no second
+       window kind, no second dedupe key space. */
     if(o.isUrl){
-      return this.openWebWindow(o.content,o.title);
+      if(appAssetOf(o.uri||o.content||''))return this.openWebWindow(o.content,o.title);
+      return _openTab.call(this,o);
     }
     return this.winOpen({ key:'tab:'+(o.uri||o.title||('t'+Date.now())), title:o.title||'App',
                          uri:o.uri||'', kind:'html', content:o.content });
diff --git a/app/src/main/java/com/darkith/transliaison/HomekeeperActivity.kt b/app/src/main/java/com/darkith/transliaison/HomekeeperActivity.kt
index e5c5e44..ca66019 100644
--- a/app/src/main/java/com/darkith/transliaison/HomekeeperActivity.kt
+++ b/app/src/main/java/com/darkith/transliaison/HomekeeperActivity.kt
@@ -112,6 +112,12 @@ class HomekeeperActivity : Activity() {
                     }
                     return super.shouldInterceptRequest(view, request)
                 }
+
+                // A URL that arrived before the page booted is replayed once it has loaded.
+                override fun onPageFinished(view: WebView?, url: String?) {
+                    super.onPageFinished(view, url)
+                    this@HomekeeperActivity.deliverPendingWeb()
+                }
             }
 
             webChromeClient = object : WebChromeClient() {
@@ -313,12 +319,13 @@ class HomekeeperActivity : Activity() {
         val u = pendingWebUrl ?: return
         val js = "(function(){try{var u=" + JSONObject.quote(u) + ";" +
                  "if(window.DK&&typeof DK.openWeb==='function'){var r=DK.openWeb(u);" +
-                 "if(r&&r.ok){window.__dkPendingWeb=null;return 'ok';}}" +
+                 "if(r&&r.ok){window.__dkPendingWeb=null;return 'ok';}" +
+                 "if(r&&r.err&&r.err!=='browser not ready'){window.__dkPendingWeb=null;return 'refused:'+r.err;}}" +
                  "window.__dkPendingWeb=u;return 'queued';}catch(e){return 'err:'+e}})()"
         runOnUiThread {
             try {
                 webView.evaluateJavascript(js) { res ->
-                    if (res != null && res.contains("ok")) pendingWebUrl = null
+                    if (res != null && (res.contains("\"ok\"") || res.contains("refused:"))) pendingWebUrl = null
                 }
             } catch (_: Exception) { /* the page will replay it on boot */ }
         }
diff --git a/tools/private_addr_gate.py b/tools/private_addr_gate.py
index ba7d195..10dd5ed 100755
--- a/tools/private_addr_gate.py
+++ b/tools/private_addr_gate.py
@@ -60,6 +60,21 @@ def main():
         print("BLOCKED: the page has no isPrivateHost/_octets implementation")
         return 2
     body = src[a:b]
+    # The shell's DK.openWeb is the one web endpoint; it must carry the same function, byte for byte.
+    SHELL = os.path.join(os.path.dirname(PAGE), "homekeeper.html")
+    try:
+        ssrc = open(SHELL, encoding="utf-8", errors="replace").read()
+    except OSError as e:
+        print("BLOCKED: cannot read %s: %s" % (SHELL, e))
+        return 2
+    sa = ssrc.find("function _octets")
+    sb = ssrc.find("/* END isPrivateHost */")
+    if sa < 0 or sb < 0 or sb < sa:
+        print("BLOCKED: the shell has no isPrivateHost - DK.openWeb would skip the gate")
+        return 2
+    if ssrc[sa:sb] != body:
+        print("FAIL  the shell's isPrivateHost differs from the browser page's (drift)")
+        return 1
 
     js = body + "\nconst out=[];\n" \
          "for (const h of %s) out.push([h, isPrivateHost(h)]);\n" \
diff --git a/tools/test_browser_single.js b/tools/test_browser_single.js
new file mode 100644
index 0000000..5147ef6
--- /dev/null
+++ b/tools/test_browser_single.js
@@ -0,0 +1,151 @@
+// ONE browser: every way of asking for a web page must land in the same tab surface,
+// deduplicated on one canonical identity, with a Home launcher tab first.
+// Real Chromium, fake bridge. Run: node tools/test_browser_single.js [homekeeper.html]
+// Evidence word on pass: SANDBOX_RAN (never DEVICE_RAN).
+"use strict";
+const { chromium } = require("playwright"); const fs = require("fs"), path = require("path");
+const FAKE = fs.readFileSync(path.join(__dirname, "lib", "fakebridge.js"), "utf8");
+const PAGE = process.argv[2] || path.join(__dirname, "..", "app", "src", "main", "assets", "homekeeper.html");
+(async () => {
+  const b = await chromium.launch(); let pass = 0, fail = 0;
+  const ck = (n, o, d) => { o ? pass++ : fail++; console.log((o ? "PASS " : "FAIL ") + n + (o ? "" : " :: " + d)); };
+  const pg = await b.newPage({ viewport: { width: 390, height: 800 } });
+  const errs = []; pg.on("pageerror", e => errs.push(String(e)));
+  await pg.addInitScript(FAKE);
+  // Block the network: the test is about identity and structure, never about a site loading.
+  await pg.route(/^https?:\/\//, r => r.abort());
+  await pg.goto("file://" + PAGE); await pg.waitForTimeout(1500);
+
+  const st = () => pg.evaluate(() => ({
+    web: App.tabs.filter(t => t.isUrl && !/android_asset/.test(t.uri)).map(t => t.key),
+    home: App.tabs.filter(t => t.kind === "home").length,
+    firstIsHome: App.tabs[0] && App.tabs[0].kind === "home",
+    frames: [...document.querySelectorAll("#viewer-frames iframe")].length,
+    webWins: App.winList().filter(w => /^https?:/i.test(w.uri || "")).length,
+    strip: [...document.querySelectorAll("#viewer-tabs .vtab:not(.add)")].map(e => e.textContent.trim()),
+    viewerOn: document.getElementById("viewer").classList.contains("on"),
+    native: (window.__calls || []).filter(c => c[0] === "browserOpen").length,
+  }));
+
+  // 0. canonical identity table
+  const canon = await pg.evaluate(() => ["https://Example.com", "https://example.com/", "HTTPS://EXAMPLE.COM:443/#top", "http://example.com:80", "https://example.com:8443/", "https://example.com/a?x=1#f", "https://example.com/a?x=1", "https://example.com/A"].map(canonUri));
+  ck("canonUri: case, default port, empty path and fragment collapse", canon[0] === canon[1] && canon[1] === canon[2] && canon[3] === "http://example.com/", JSON.stringify(canon));
+  ck("canonUri: other port, query and path case stay distinct", canon[4] === "https://example.com:8443/" && canon[5] === canon[6] && canon[6] === "https://example.com/a?x=1" && canon[7] === "https://example.com/A", JSON.stringify(canon));
+
+  // 1. every entry point, many spellings of ONE page
+  const VARIANTS = ["https://Example.com", "https://example.com/", "HTTPS://EXAMPLE.COM:443/#top"];
+  await pg.evaluate(v => App.openTab({ uri: v[0], title: "a", content: v[0], isUrl: true }), VARIANTS);
+  await pg.evaluate(v => DK.openWeb(v[1]), VARIANTS);
+  await pg.evaluate(v => App.openWebUri(v[2]), VARIANTS);
+  await pg.evaluate(v => App.resolve("https://example.com"), VARIANTS);
+  await pg.evaluate(v => window.postMessage({ __hk: "open", url: v[0] }, "*"), VARIANTS);
+  await pg.waitForTimeout(400);
+  let s = await st();
+  ck("one page via openTab / DK.openWeb / openWebUri / omni resolve / suite 'open' message = ONE tab", s.web.length === 1 && s.web[0] === "https://example.com/", JSON.stringify(s));
+  ck("...a Home launcher tab exists and is first", s.home === 1 && s.firstIsHome, JSON.stringify(s));
+  ck("...exactly one frame is mounted for it", s.frames === 1, JSON.stringify(s));
+  ck("...no floating web window exists (the old second surface)", s.webWins === 0, JSON.stringify(s));
+  ck("...the browser stays visible after a suite app opens a URL (nothing minimises it)", s.viewerOn, JSON.stringify(s));
+  ck("...the native browserOpen bridge was never called", s.native === 0, JSON.stringify(s));
+  ck("...tab strip shows Home plus the page, once each", s.strip.length === 2 && /Home/.test(s.strip[0]), JSON.stringify(s.strip));
+
+  // 2. different addresses are different tabs
+  await pg.evaluate(() => { DK.openWeb("https://example.com/?a=1"); DK.openWeb("https://example.org/"); });
+  await pg.waitForTimeout(200);
+  s = await st();
+  ck("different query / host = different tabs (3 web tabs)", s.web.length === 3 && s.home === 1, JSON.stringify(s));
+  ck("...each web tab is mounted at most once", s.frames <= 3, JSON.stringify(s));
+
+  // 3. refusals
+  const ref = await pg.evaluate(() => ["http://127.0.0.1/", "https://192.168.1.1/", "javascript:alert(1)", "file:///etc/passwd", ""].map(u => DK.openWeb(u).ok));
+  ck("private addresses, javascript:, file: and empty are refused by the one endpoint", ref.every(x => x === false), JSON.stringify(ref));
+  await pg.evaluate(() => { window.postMessage({ __hk: "go", q: ">ls /" }, "*"); window.postMessage({ __hk: "go", q: "javascript:alert(1)" }, "*"); });
+  await pg.waitForTimeout(250);
+  const termOpened = await pg.evaluate(() => App.winList().some(w => /termkit/.test(w.uri || "")) || App.tabs.some(t => /termkit/.test(t.uri || "")));
+  const s2 = await st();
+  ck("'go' from a frame cannot run a terminal command or a javascript: URL", !termOpened && s2.web.length === 3, JSON.stringify({ termOpened, s2 }));
+  await pg.evaluate(() => window.postMessage({ __hk: "go", q: "example.net" }, "*")); await pg.waitForTimeout(250);
+  s = await st();
+  ck("'go' with a bare domain opens it in a tab (4 web tabs)", s.web.length === 4 && s.web.includes("https://example.net/"), JSON.stringify(s.web));
+
+  // 4. Home launcher: real data shape, styled and clickable
+  await pg.evaluate(() => { App.bookmarks = ["https://news.example/a", "HTTPS://NEWS.EXAMPLE/a#x", "https://docs.example/"]; App.openHome(); });
+  await pg.waitForTimeout(400);
+  const home = await pg.evaluate(() => {
+    const t = App.tabs.find(x => x.kind === "home"), f = t.frame, d = f.contentDocument;
+    const tiles = [...d.querySelectorAll("[data-uri]")].map(e => ({ u: e.getAttribute("data-uri"), k: e.querySelector(".k").textContent }));
+    return { tiles, hasStyle: !!d.querySelector("style"), bg: getComputedStyle(d.body).backgroundColor, hasForm: !!d.getElementById("f"), strip: document.querySelectorAll("#viewer-tabs .vtab.on").length };
+  });
+  const apps = home.tiles.filter(t => t.k === "webapp").map(t => t.u), bms = home.tiles.filter(t => t.k === "bookmark").map(t => t.u);
+  ck("Home lists every forged webapp from the registry", apps.length === 4 && apps.every(u => /^aegis:\/\/asset\/darkith-omega-/.test(u)), JSON.stringify(apps));
+  ck("Home lists string bookmarks, with spelling variants collapsed", bms.length === 2, JSON.stringify(bms));
+  ck("Home is styled (own CSS, themed background) and has an address form", home.hasStyle && home.bg !== "rgba(0, 0, 0, 0)" && home.hasForm, JSON.stringify(home));
+  const before = (await st()).web.length;
+  await pg.evaluate(() => App.tabs.find(x => x.kind === "home").frame.contentDocument.querySelector('[data-uri="https://docs.example/"]').click());
+  await pg.waitForTimeout(300);
+  s = await st();
+  ck("tapping a bookmark tile opens it as a tab", s.web.length === before + 1 && s.web.includes("https://docs.example/"), JSON.stringify(s.web));
+  await pg.evaluate(() => { App.openHome(); }); await pg.waitForTimeout(250);
+  await pg.evaluate(() => App.tabs.find(x => x.kind === "home").frame.contentDocument.querySelector('[data-uri="https://docs.example/"]').click());
+  await pg.waitForTimeout(250);
+  ck("tapping the same tile again focuses, never duplicates", (await st()).web.length === before + 1, JSON.stringify((await st()).web));
+  const nWinBefore = await pg.evaluate(() => App.winList().length);
+  await pg.evaluate(() => App.tabs.find(x => x.kind === "home").frame.contentDocument.querySelector('[data-uri^="aegis://asset/darkith-omega-termkit"]').click());
+  await pg.waitForTimeout(500);
+  const nWinAfter = await pg.evaluate(() => App.winList().length);
+  ck("tapping a webapp tile opens that app in its own window (apps stay apps)", nWinAfter === nWinBefore + 1, nWinBefore + "→" + nWinAfter);
+
+  // 5. closing
+  const closed = await pg.evaluate(() => {
+    const t = App.tabs.find(x => x.key === "https://example.net/"); App.closeTab(t.id);
+    return { has: App.tabs.some(x => x.key === "https://example.net/"), frame: !!document.querySelector('#viewer-frames iframe[data-id="' + t.id + '"]') };
+  });
+  ck("closing a tab removes the tab and its frame", !closed.has && !closed.frame, JSON.stringify(closed));
+  await pg.evaluate(() => DK.openWeb("https://example.net/")); await pg.waitForTimeout(200);
+  ck("reopening it creates exactly one tab again", (await st()).web.filter(k => k === "https://example.net/").length === 1, JSON.stringify((await st()).web));
+  // suspended (autophagic) tab: opening the same page resurrects it, never adds a second
+  const yielded = await pg.evaluate(() => {
+    const t = App.tabs.find(x => x.key === "https://example.org/"); App.yieldTab(t.id);
+    const n = App.tabs.length; DK.openWeb("https://example.org/");
+    return { n, after: App.tabs.length, same: App.tabs.filter(x => x.key === "https://example.org/").length };
+  });
+  ck("a suspended tab is resurrected by the same URL, not duplicated", yielded.same === 1 && yielded.after === yielded.n, JSON.stringify(yielded));
+
+  // 5b. the task strip shows the browser ONCE, not once per tab
+  const chips = await pg.evaluate(() => [...document.querySelectorAll("#task-strip .task-tab")].map(e => e.textContent.trim()));
+  const nWeb = (await st()).web.length;
+  ck("task strip: ONE Browser chip for all browser tabs (no per-tab duplicates)", chips.filter(c => /Browser/.test(c)).length === 1 && !chips.some(c => /example\.(com|org|net)|docs\.example/.test(c)), JSON.stringify({ chips, nWeb }));
+  await pg.evaluate(() => App.minimizeViewer());
+  await pg.waitForFunction(() => !document.getElementById("viewer").classList.contains("on"), null, { timeout: 4000 });
+  await pg.evaluate(() => document.querySelector('#task-strip [data-act="browser-show"]').click());
+  await pg.waitForTimeout(600);
+  const shown = await pg.evaluate(() => document.getElementById("viewer").classList.contains("on"));
+  // and the race itself: re-showing during the minimise animation must win
+  await pg.evaluate(() => { App.minimizeViewer(); document.querySelector('#task-strip [data-act="browser-show"]').click(); });
+  await pg.waitForTimeout(900);
+  const raced = await pg.evaluate(() => document.getElementById("viewer").classList.contains("on"));
+  ck("tapping the Browser chip brings the browser back", shown === true, String(shown));
+  ck("...and a re-show during the minimise animation wins (no vanishing browser)", raced === true, String(raced));
+
+  // 5c. drawer: no two tiles open the same thing; the browser has its own tile
+  const dr = await pg.evaluate(() => { const by = {}; App.apps.forEach(a => (by[a.action] = by[a.action] || []).push(a.label)); return { dups: Object.entries(by).filter(([k, v]) => v.length > 1), labels: App.apps.map(a => a.label), glyphs: App.apps.filter(a => /Browser|DiamondKeep/.test(a.label)).map(a => String(a.glyph).length) }; });
+  ck("drawer: no two tiles share an action (no hardcoded duplicates)", dr.dups.length === 0, JSON.stringify(dr.dups));
+  ck("drawer: there is a Browser tile and no Terminal duplicate of TermKit", dr.labels.includes("Browser") && !dr.labels.includes("Terminal"), JSON.stringify(dr.labels));
+  await pg.evaluate(() => { App.winList().forEach(w => App.winClose(w.id)); App.tabs.slice().forEach(x => App.closeTab(x.id)); });
+  await pg.evaluate(() => App.resolve(App.apps.find(a => a.label === "Browser").action)); await pg.waitForTimeout(400);
+  const bt = await st();
+  ck("drawer: the Browser tile opens the Home launcher tab", bt.home === 1 && bt.viewerOn, JSON.stringify(bt));
+
+  // 6. cold start: a URL queued before the page booted is opened by the page itself
+  const pg2 = await b.newPage({ viewport: { width: 390, height: 800 } });
+  await pg2.addInitScript(FAKE); await pg2.addInitScript(() => { window.__dkPendingWeb = "https://queued.example/x"; });
+  await pg2.route(/^https?:\/\//, r => r.abort());
+  await pg2.goto("file://" + PAGE); await pg2.waitForTimeout(1800);
+  const cold = await pg2.evaluate(() => ({ tabs: App.tabs.filter(t => t.key === "https://queued.example/x").length, left: window.__dkPendingWeb || null }));
+  ck("cold start: a queued URL is opened once the page boots (queue then empty)", cold.tabs === 1 && cold.left === null, JSON.stringify(cold));
+
+  ck("no page errors", errs.length === 0, errs.join(" | "));
+  await b.close();
+  console.log(`\n${pass} passed, ${fail} failed  [SANDBOX_RAN · Chromium + fake bridge · not DEVICE_RAN]`);
+  process.exit(fail ? 1 : 0);
+})().catch(e => { console.error("HARNESS ERROR", e); process.exit(2); });
diff --git a/tools/test_suite_apps.js b/tools/test_suite_apps.js
index 97d1df2..c7d30e9 100644
--- a/tools/test_suite_apps.js
+++ b/tools/test_suite_apps.js
@@ -275,7 +275,14 @@ async function testShell() {
   const webview = [];
   window.darkith = { browserOpen: (u) => { webview.push(u); return "OK"; } };
   send({ __hk: "open", url: "https://example.com/page" });
-  check("open: http(s) reaches the native browser", webview.length === 1 && webview[0] === "https://example.com/page", JSON.stringify(webview));
+  await new Promise((r) => setTimeout(r, 250));
+  const pageTabs = () => App.tabs.filter((x) => x.key === "https://example.com/page").length;
+  check("open: http(s) opens ONE tab in the single browser", pageTabs() === 1, "tabs=" + pageTabs());
+  check("open: ...and never goes through a native WebView", webview.length === 0, JSON.stringify(webview));
+  send({ __hk: "open", url: "https://EXAMPLE.com/page#again" });
+  await new Promise((r) => setTimeout(r, 250));
+  check("open: the same page again focuses, never duplicates", pageTabs() === 1, "tabs=" + pageTabs());
+  const tabsBefore = App.tabs.length;
 
   webview.length = 0;
   for (const bad of ["javascript:alert(1)", "file:///sdcard/secret", "intent://x#Intent;end", "data:text/html,<script>", "", null, undefined]) {
@@ -283,7 +290,8 @@ async function testShell() {
   }
   send({ __hk: "open" });
   send({ __hk: "open", url: 42 });
-  check("open: every hostile or empty url is refused", webview.length === 0, JSON.stringify(webview));
+  await new Promise((r) => setTimeout(r, 250));
+  check("open: every hostile or empty url is refused", webview.length === 0 && App.tabs.length === tabsBefore, JSON.stringify({ webview, tabs: App.tabs.length, tabsBefore }));
   dom.window.close();
 }
 
-- 
2.43.0


From d865ac82b03df45c69d92c28e24ac85ce55a0748 Mon Sep 17 00:00:00 2001
From: Claude <noreply@anthropic.com>
Date: Mon, 21 Dec 2026 00:24:10 +0800
Subject: [PATCH 3/7] wip: TermKit suite contract, guest loader gate, honest
 alpine status

Co-Authored-By: Claude Sonnet 5.5 <noreply@anthropic.com>
Claude-Session: https://claude.ai/code/session_01AUc79nUL1cbMfnSoyzZthq
---
 .../main/assets/darkith-omega-termkit.html    | 105 ++++++++++++++----
 app/src/main/assets/homekeeper.html           |   6 +-
 tools/alpine_loader_gate.py                   |  76 +++++++++++++
 tools/ci.sh                                   |   3 +
 4 files changed, 165 insertions(+), 25 deletions(-)
 create mode 100644 tools/alpine_loader_gate.py

diff --git a/app/src/main/assets/darkith-omega-termkit.html b/app/src/main/assets/darkith-omega-termkit.html
index 5c9427c..5af6aac 100644
--- a/app/src/main/assets/darkith-omega-termkit.html
+++ b/app/src/main/assets/darkith-omega-termkit.html
@@ -944,23 +944,23 @@
     <!-- Unified Homekeeper Bottom Task Strip -->
     <footer class="tk-footer glass-hud">
       <nav aria-label="Homekeeper task strip" class="tk-nav">
-        <a href="launcher.html" class="tk-nav-item dk-card">
+        <a data-hk-nav="home" class="tk-nav-item dk-card">
           <svg width="14" height="14" style="flex-shrink:0;" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.85" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 9.5 12 3l9 6.5V20a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1V9.5z"></path></svg>
           <span class="truncate">Home</span>
         </a>
-        <a href="browser.html" class="tk-nav-item dk-card">
+        <a data-hk-nav="browser" class="tk-nav-item dk-card">
           <svg width="14" height="14" style="flex-shrink:0;" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.85" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polygon points="12 2 21 9 12 22 3 9 12 2"></polygon></svg>
           <span class="truncate">Browser</span>
         </a>
-        <a href="#" data-absent="1" aria-disabled="true" title="Not in this build" class="tk-nav-item dk-card">
+        <a data-hk-nav="code" class="tk-nav-item dk-card">
           <svg width="14" height="14" style="flex-shrink:0;" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.85" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="16 18 22 12 16 6"></polyline><polyline points="8 6 2 12 8 18"></polyline></svg>
           <span class="truncate">Code</span>
         </a>
-        <a href="files.html" class="tk-nav-item dk-card">
+        <a data-hk-nav="files" class="tk-nav-item dk-card">
           <svg width="14" height="14" style="flex-shrink:0;" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.85" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20 20a2 2 0 0 0 2-2V8a2 2 0 0 0-2-2h-7.9a2 2 0 0 1-1.69-.9L9.6 3.9A2 2 0 0 0 7.93 3H4a2 2 0 0 0-2 2v13a2 2 0 0 0 2 2Z"></path></svg>
           <span class="truncate">Files</span>
         </a>
-        <a href="termkit.html" aria-current="page" class="tk-nav-item is-active">
+        <a data-hk-nav="termkit" aria-current="page" class="tk-nav-item is-active">
           <svg width="14" height="14" style="flex-shrink:0;" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="4 17 10 11 4 5"></polyline><line x1="12" y1="19" x2="20" y2="19"></line></svg>
           <span class="truncate">TermKit</span>
         </a>
@@ -974,8 +974,17 @@
       const W = window, D = document;
       const $id = (id) => D.getElementById(id);
       /* HKB:BEGIN — shared bridge adapter. Real contract: window.darkith (HomekeeperBridge.kt). */
-      const HKB = (() => {
-        const raw = () => window.darkith || window.Homekeeper || null;
+      const HKB = window.HKB = (() => {
+        /* Same probe order as the other suite pages: this frame, then the shell that hosts it
+           (the bridge lives on the parent when the page runs in the shell's iframe). */
+        const raw = () => {
+          const own = window.darkith || window.Homekeeper || window.darkithNative;
+          if (own) return own;
+          for (const f of [() => window.parent, () => window.top]) {
+            try { const w = f(); if (w && w !== window && (w.darkith || w.darkithNative)) return w.darkith || w.darkithNative; } catch (e) { /* cross-origin parent: no bridge */ }
+          }
+          return null;
+        };
         const isErr = (s) => typeof s === "string" && s.indexOf("ERROR") === 0;
         const has = (m) => { const b = raw(); return !!b && typeof b[m] === "function"; };
         const call = (m, ...a) => {
@@ -1575,6 +1584,8 @@
         emitBody(s, r.text);
         const dt = (Date.now() - t0) / 1000;
         addLine(s, `[exit ${r.status} · guest${dt >= 1 ? " · " + dt.toFixed(1) + "s" : ""}]`, r.status === 0 ? MUTED : BLK, false);
+        /* 139 = SIGSEGV. proot reports a crashing guest this way; "alpine ready" does not rule it out. */
+        if (r.status === 139 || /terminated with signal \d+/.test(String(r.text))) addLine(s, "[BLOCKED] the guest process crashed (not a command failure). Run  alpine diag  and send the output.", BLK, false);
       }
       const sdPath = (p, base) => { const a = absPath(p, base); return SD_RE.test(a) ? a : null; };
       const shq = HKB.shq;
@@ -1835,7 +1846,10 @@
                   try { const o = JSON.parse(st); g = o && o.alpine ? String(o.alpine) : ""; } catch (e) { g = st; }
                 }
               } catch (e) { g = "ERROR: " + ((e && e.message) || e); }
-              appendLine("guest    : " + (g || "bridge returned nothing"), g && g.indexOf("ready") >= 0 ? PASSC : PRIM);
+              /* Green only for the exact ready state. Anything else is BLOCKED and says why, so a
+                 status line can never look healthy while the guest cannot run. */
+              const ready = /^alpine ready\b/.test(g);
+              appendLine((ready ? "" : "[BLOCKED] ") + "guest    : " + (g || "bridge returned nothing"), ready ? PASSC : BLK);
               appendLine("exec     : graftAlpineExec present", PRIM);
               appendLine("install  : graftAlpineAdd " + (typeof b.graftAlpineAdd === "function" ? "present" : "MISSING"), typeof b.graftAlpineAdd === "function" ? PRIM : BLK);
               appendLine("note     : a command with no output is not proof it ran; use  alpine <cmd>; echo rc=$?", MUTED);
@@ -2327,27 +2341,70 @@
     })();
   }
 
-  /* HKNav: navigate the shell. Same contract as the other suite pages - post a nav
-     message to the parent frame; never navigate this frame away. */
+  /* HKNav: navigate the shell. Same contract as the other suite pages (data-hk-nav links, a
+     bind(), and a status string for every outcome). Never navigates this frame away. */
   window.HKNav = (function () {
-    var ABSENT = { code: "Forge Codebase", icons: "Sign & Icon Forge", studio: "Darkith Studio",
-                   terms: "Terminology Coupler", pulse: "Circadian Pulse",
-                   clinic: "DarkDevOps Clinic", perms: "Homekeeper Perms" };
+    var KEY = {
+      home:    null,          /* the shell itself: close the window instead */
+      files:   "files",
+      browser: "browser",
+      termkit: "termkit",
+      media:   "media"
+    };
+    /* Suite apps that the shell does not ship. Named so the UI can say so. */
+    var ABSENT = {
+      code:   "Forge Codebase",
+      icons:  "Sign & Icon Forge",
+      studio: "Darkith Studio",
+      terms:  "Terminology Coupler",
+      pulse:  "Circadian Pulse",
+      clinic: "DarkDevOps Clinic",
+      perms:  "Homekeeper Perms"
+    };
+    function label(k) { return ABSENT[k] || k; }
     function send(key, query) {
-      try { parent.postMessage({ __hk: "nav", key: key, query: query || "" }, "*"); return true; }
+      var msg = { __hk: "nav", key: key, query: query || "" };
+      try { parent.postMessage(msg, "*"); return true; }
       catch (e) { return false; }
     }
-    return {
-      go: function (key, query) {
-        key = String(key || "").toLowerCase();
-        if (ABSENT[key]) return "not-installed: " + ABSENT[key];
-        if (key === "home") { send("home"); return "shell"; }
-        send(key, query); return "sent";
-      },
-      label: function (k) { return ABSENT[k] || k; },
-      absent: function () { return Object.keys(ABSENT); }
-    };
+    /* Navigate to a suite app. Returns a status string so callers can log it. */
+    function go(key, query) {
+      key = String(key || "").toLowerCase();
+      if (ABSENT[key]) return "not-installed: " + ABSENT[key];
+      if (key === "home") { send("home"); return "shell"; }
+      if (!KEY[key]) return "unknown: " + key;
+      return send(key, query) ? "opened: " + key : "blocked";
+    }
+    function bind(root) {
+      (root || document).querySelectorAll("[data-hk-nav]").forEach(function (el) {
+        // An <a> with no href is not focusable, so a nav tile that used to carry a
+        // dead link would drop out of the tab order. Restore both the tab stop and
+        // the activation key, and expose the state to assistive tech.
+        if (!el.hasAttribute("tabindex")) el.setAttribute("tabindex", "0");
+        if (!el.hasAttribute("role")) el.setAttribute("role", "link");
+        if (!el.hasAttribute("aria-disabled") && ABSENT[el.getAttribute("data-hk-nav")]) {
+          el.setAttribute("aria-disabled", "true");
+        }
+        el.addEventListener("click", function (ev) {
+          ev.preventDefault();
+          activate(el);
+        });
+        el.addEventListener("keydown", function (ev) {
+          if (ev.key !== "Enter" && ev.key !== " " && ev.key !== "Spacebar") return;
+          ev.preventDefault();
+          activate(el);
+        });
+      });
+    }
+    function activate(el) {
+      var st = go(el.getAttribute("data-hk-nav"), el.getAttribute("data-hk-query"));
+      if (/^(not-installed|unknown|blocked)/.test(st)) el.setAttribute("data-hk-state", st);
+      return st;
+    }
+    return { go: go, bind: bind, label: label, ABSENT: ABSENT };
   })();
+  /* This script sits after the footer markup, so the nav links already exist: bind now. */
+  HKNav.bind();
 
   /* route: open a uri through the one browser (DK.openWeb) or the shell, never by
      navigating this frame - a suite page that navigates itself away is a dead end. */
diff --git a/app/src/main/assets/homekeeper.html b/app/src/main/assets/homekeeper.html
index 6a35a28..35336a4 100644
--- a/app/src/main/assets/homekeeper.html
+++ b/app/src/main/assets/homekeeper.html
@@ -1736,7 +1736,11 @@ document.getElementById('f').addEventListener('submit',function(e){e.preventDefa
     const html = this.homeLaunchpad();
     const existing = this.tabs.find(t => t.kind === 'home');
     if (existing) { existing.content = html; this.showTab(existing.id); return existing; }
-    return this.openTab({ uri: 'aegis://home', title: 'Browser', content: html, isUrl: false, trusted: true, kind: 'home' });
+    /* Not openTab(): that is wrapped to turn every non-URL tab into a floating window, which is
+       how the Browser tile opened a window instead of the browser. The Home tab is created
+       directly in the one tab surface. */
+    const id=this._mkTab({ uri: 'aegis://browser', title: 'Home', content: html, isUrl: false, trusted: true, kind: 'home' }, true);
+    return this.tabs.find(t=>t.id===id);
   },
   minimizeViewer(){
     const v=$('#viewer');if(!v.classList.contains('on'))return;
diff --git a/tools/alpine_loader_gate.py b/tools/alpine_loader_gate.py
new file mode 100644
index 0000000..30570b4
--- /dev/null
+++ b/tools/alpine_loader_gate.py
@@ -0,0 +1,76 @@
+#!/usr/bin/env python3
+"""alpine_loader_gate: the proot loader must exist, be what it claims, and be what the guest points at.
+
+Why this exists. libproot.so is Termux proot 5.1.107.105. It does NOT embed its loader: the
+loader is a separate file at a hardcoded /data/data/com.termux/... path (a string in the
+binary). The guest set PROOT_LOADER to libproot.so itself, so the guest's first instruction
+ran inside proot's own image: "vpid 1: terminated with signal 11". This gate fails on that.
+
+Evidence word on pass: SOURCE (static structure of the files). It proves nothing about
+execution; only a device run can. Exit 0 = pass, 1 = fail, 2 = BLOCKED (a precondition missing).
+"""
+import os, re, struct, sys
+
+ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), ".."))
+JNI = os.path.join(ROOT, "app", "src", "main", "jniLibs", "arm64-v8a")
+KT = os.path.join(ROOT, "app", "src", "main", "java", "com", "darkith", "transliaison", "DarkithAlpineGuest.kt")
+
+fails = []
+def check(name, ok, detail=""):
+    print(("PASS  " if ok else "FAIL  ") + name + ("" if ok else "  <- " + detail))
+    if not ok:
+        fails.append(name)
+
+def blocked(msg):
+    print("BLOCKED: " + msg)
+    sys.exit(2)
+
+proot = os.path.join(JNI, "libproot.so")
+loader = os.path.join(JNI, "libproot-loader.so")
+if not os.path.isfile(proot):
+    blocked("no libproot.so in jniLibs; there is no guest to gate")
+try:
+    kt = open(KT, encoding="utf-8").read()
+except OSError as e:
+    blocked("cannot read DarkithAlpineGuest.kt: %s" % e)
+
+pbytes = open(proot, "rb").read()
+embeds_loader = b"PROOT_UNBUNDLE_LOADER" in pbytes  # never present; documents the assumption
+hard_path = re.search(rb"/[\w./-]*libexec/proot/loader\b", pbytes)
+check("libproot.so names a SEPARATE loader file (it does not embed one)", hard_path is not None,
+      "no libexec/proot/loader string: this build may embed its loader after all; re-derive the fix")
+
+check("jniLibs ships libproot-loader.so", os.path.isfile(loader), loader)
+if os.path.isfile(loader):
+    d = open(loader, "rb").read()
+    ok_magic = d[:4] == b"\x7fELF" and d[4] == 2 and d[5] == 1           # ELF64 little endian
+    etype, machine = struct.unpack_from("<HH", d, 16)
+    check("loader is ELF64 AArch64 ET_EXEC (not a shared object, not another arch)",
+          ok_magic and etype == 2 and machine == 183, "type=%s machine=%s" % (etype, machine))
+    phoff = struct.unpack_from("<Q", d, 32)[0]
+    phentsize, phnum = struct.unpack_from("<HH", d, 54)
+    loads, interp, dyn = [], False, False
+    for i in range(phnum):
+        p_type, p_flags, p_off, p_vaddr, p_paddr, p_filesz, p_memsz, p_align = struct.unpack_from("<IIQQQQQQ", d, phoff + i * phentsize)
+        if p_type == 1: loads.append((p_vaddr, p_filesz, p_memsz))
+        if p_type == 3: interp = True
+        if p_type == 2: dyn = True
+    check("loader is static: no PT_INTERP, no PT_DYNAMIC", not interp and not dyn, "interp=%s dynamic=%s" % (interp, dyn))
+    check("loader file is small (a real loader is ~1-2 KB, not a stretched segment)", len(d) < 65536, "%d bytes" % len(d))
+    check("loader maps at proot's LOADER_ADDRESS 0x5400000000 and file size is sane",
+          bool(loads) and all(v >= 0x5400000000 and fs <= len(d) for v, fs, ms in loads), repr(loads))
+    check("loader is not libproot.so", d != pbytes)
+
+m = re.search(r'environment\(\)\["PROOT_LOADER"\]\s*=\s*([^\n]+)', kt)
+check("guest sets PROOT_LOADER", m is not None, "no PROOT_LOADER assignment")
+if m:
+    rhs = m.group(1)
+    check("PROOT_LOADER points at the shipped loader, never at libproot.so",
+          "loader" in rhs and "libproot.so" not in rhs, rhs.strip())
+check("the shipped loader name is the one the guest uses", "libproot-loader.so" in kt)
+check("isAvailable() requires the loader", re.search(r"fun isAvailable\(\)[^\n]*loaderReady\(\)", kt) is not None)
+check("exec() refuses (BLOCKED) when the loader is missing instead of running and crashing",
+      re.search(r"fun exec\([\s\S]{0,400}?!loaderReady\(\)\)\s*return \"ERROR", kt) is not None)
+
+print("\nALPINE LOADER GATE: %s  [SOURCE evidence only; not DEVICE_RAN]" % ("FAIL (%d)" % len(fails) if fails else "PASS"))
+sys.exit(1 if fails else 0)
diff --git a/tools/ci.sh b/tools/ci.sh
index f5c8093..a124467 100644
--- a/tools/ci.sh
+++ b/tools/ci.sh
@@ -758,6 +758,9 @@ fi
   if [ -f tools/private_addr_gate.py ]; then
     run "private-address gate (no loopback/CGNAT leak)" python3 tools/private_addr_gate.py
   fi
+  if [ -f tools/alpine_loader_gate.py ]; then
+    run "alpine loader gate (PROOT_LOADER is a real shipped loader, never proot itself)" python3 tools/alpine_loader_gate.py
+  fi
 
   # ONE browser layer. Measured drift: four iframe mount sites with five different
   # sandbox strings, so a page's capabilities depended on which code path mounted it.
-- 
2.43.0


From 3e1898fc1f432ed0facf743d8302aab11920aa27 Mon Sep 17 00:00:00 2001
From: Claude <noreply@anthropic.com>
Date: Mon, 21 Dec 2026 00:28:10 +0800
Subject: [PATCH 4/7] Loader gate adapted to upstream, one-browser test in CI,
 triage queue, live README state

Co-Authored-By: Claude Sonnet 5.5 <noreply@anthropic.com>
Claude-Session: https://claude.ai/code/session_01AUc79nUL1cbMfnSoyzZthq
---
 README.md                                     | 11 ++++++
 .../transliaison/DarkithAlpineGuest.kt        |  6 +--
 docs/INDEX.md                                 | 10 ++---
 docs/TRIAGE-QUEUE.md                          | 37 +++++++++++++++++++
 docs/kb_manifest.json                         | 20 +++++-----
 tools/alpine_loader_gate.py                   | 18 ++++++---
 tools/ci.sh                                   | 10 +++++
 7 files changed, 87 insertions(+), 25 deletions(-)
 create mode 100644 docs/TRIAGE-QUEUE.md

diff --git a/README.md b/README.md
index fc4fcf3..30fa54e 100644
--- a/README.md
+++ b/README.md
@@ -17,6 +17,17 @@ This README is the public bridge into the work—and must practice the ergonomic
 
 ---
 
+<!-- LIVE-STATE:BEGIN — update this block in every change that moves the state; the log wins on disagreement -->
+## Live state (2026-12-21)
+
+- **Browser:** one in-page browser. Every spelling of a URL, from every entry point, is one tab; Home is the launcher (webapps and de-duplicated bookmarks); private and hostile targets are refused. Evidence: SANDBOX_RAN (Chromium, fake bridge), `tools/test_browser_single.js` 31/31. Not DEVICE_RAN. Sites that refuse framing stay blank; use the open-externally button.
+- **Alpine guest:** proot loader ships as `libproot-loader.so` in the native library dir. `alpine status` says "alpine ready" only after a guest probe returns. Evidence: SOURCE and static ELF checks (`tools/alpine_loader_gate.py`). Not DEVICE_RAN.
+- **Compiled:** nothing in this block is COMPILED; Kotlin is verified by CI only.
+- **Open work, in order:** [docs/TRIAGE-QUEUE.md](docs/TRIAGE-QUEUE.md).
+<!-- LIVE-STATE:END -->
+
+---
+
 # 0. Start here
 
 ## 0.0 Darkith is the manufactory
diff --git a/app/src/main/java/com/darkith/transliaison/DarkithAlpineGuest.kt b/app/src/main/java/com/darkith/transliaison/DarkithAlpineGuest.kt
index 0c04768..063316a 100644
--- a/app/src/main/java/com/darkith/transliaison/DarkithAlpineGuest.kt
+++ b/app/src/main/java/com/darkith/transliaison/DarkithAlpineGuest.kt
@@ -169,10 +169,8 @@ class DarkithAlpineGuest(private val context: android.content.Context) {
         pb.environment()["LD_LIBRARY_PATH"] = nd
         pb.environment()["PROOT_TMP_DIR"] = File(context.cacheDir, "proot-tmp").apply { mkdirs() }.absolutePath
         pb.environment()["PROOT_NO_SECCOMP"] = "1"
-        /* This proot build carries the PROOT_LOADER string and /proc/self/exe, so it uses
-           its own embedded loader and needs no proot-loader file. Point it at itself
-           anyway: an explicit self-reference is what the upstream code does when the
-           loader is embedded, and it removes the ambiguity without adding a dependency. */
+        /* The loader is the separate file shipped in jniLibs (see loaderFile above). libproot.so
+           does NOT embed one: its strings name /data/data/com.termux/.../libexec/proot/loader. */
         ensureLoader()
         pb.environment()["PROOT_LOADER"] = loaderFile.absolutePath
         return pb.redirectErrorStream(true)
diff --git a/docs/INDEX.md b/docs/INDEX.md
index a319625..c3ca614 100644
--- a/docs/INDEX.md
+++ b/docs/INDEX.md
@@ -24,7 +24,7 @@ content (B), one retrieval surface (C), one canonical copy (D).
 | `Claude linit.md` | 141,656 | `909e64728826` | Fucking fix everything already!!! Check my live main repo too! |
 | `DARKITH.md` | 172,729 | `86bed640ea83` | DARKITH — THE SINGLE SOURCE OF TRUTH |
 | `DEFICITS.json` | 4,315 | `fbe543b1d22e` | NEVER #17 (NO STALLED DEFICIENCY) / MUST #19 (IMPLEMENT OR DESCope, WI |
-| `README.md` | 87,969 | `be7ce1dac09d` | DARKITH — The Forge of Verifiable Sovereignty |
+| `README.md` | 88,914 | `0fcd0cb7a80e` | DARKITH — The Forge of Verifiable Sovereignty |
 | `RESUME.md` | 11,104 | `5d4a031b466b` | RESUME — read this first in any new session |
 | `Standing Progress Prime Directive.md` | 46,269 | `ba7e40f5f983` | Standing Progress Prime Directive — Omega Adversarial Gate, Diagnostic |
 | `TASKS.md` | 18,748 | `d44d23261756` | TASKS — the durable board |
@@ -117,16 +117,16 @@ content (B), one retrieval surface (C), one canonical copy (D).
 | `app/src/main/assets/darkith-omega-clock.html` | 18,082 | `36855cd22a42` | DARKITH Ω — clock |
 | `app/src/main/assets/darkith-omega-contacts.html` | 14,256 | `c6d386c47677` | DARKITH Ω — contacts |
 | `app/src/main/assets/darkith-omega-diamondkeep-ledger.html` | 605,842 | `6d22b4af2320` | Darkith Omega — DiamondKeep-Styled Gate Console |
-| `app/src/main/assets/darkith-omega-diamondkeep.html` | 121,295 | `2082acea3ba6` | Diamond Arkith — Sovereign Browser |
+| `app/src/main/assets/darkith-omega-diamondkeep.html` | 124,486 | `877d38fa5f1a` | Diamond Arkith — Sovereign Browser |
 | `app/src/main/assets/darkith-omega-file-commander.html` | 92,913 | `69252390f5e2` | Files — Total Exec Commander |
-| `app/src/main/assets/darkith-omega-homekeeper.html` | 53,777 | `a054f221ffc0` | Homekeeper — Sovereign Launcher |
+| `app/src/main/assets/darkith-omega-homekeeper.html` | 54,821 | `99e0058a3ab2` | Homekeeper — Sovereign Launcher |
 | `app/src/main/assets/darkith-omega-messages.html` | 13,791 | `c43b0d8585ce` | DARKITH Ω — messages |
 | `app/src/main/assets/darkith-omega-omni-player.html` | 107,959 | `b84f0fc4ecd7` | OCP-1 Omniversal Media Player — Darkith Ω |
 | `app/src/main/assets/darkith-omega-phone.html` | 12,478 | `2bccb0ab5978` | DARKITH Ω — phone |
-| `app/src/main/assets/darkith-omega-termkit.html` | 148,996 | `fda87cb22d15` | TermKit 3.1 — Omega Shell &amp; Task Manager |
+| `app/src/main/assets/darkith-omega-termkit.html` | 151,861 | `7e69508428c4` | TermKit 3.1 — Omega Shell &amp; Task Manager |
 | `app/src/main/assets/darkith_ui.html` | 279,277 | `76052ecf48e6` | Darkith Inscriber — SAVF Lite Studio |
 | `app/src/main/assets/games/garden-duel.html` | 16,390 | `0bd8aa2b32e7` | Darkith Genesis — Garden + Duel (DK-DHIG-005 Phase 1) |
-| `app/src/main/assets/homekeeper.html` | 1,398,996 | `44583721861e` | DARKITH · SOVEREIGN HOMEKEEPER · Ω v5.3.1 |
+| `app/src/main/assets/homekeeper.html` | 1,408,501 | `b8dd03b77a43` | DARKITH · SOVEREIGN HOMEKEEPER · Ω v5.3.1 |
 | `app/src/main/assets/savf_core.html` | 96,790 | `a37cd725501b` | SAVF-1 Universal Audit Engine |
 | `omega-app/src/main/assets/github_console.html` | 20,516 | `2d2333b818b4` | GitHub Console |
 | `omega-app/src/main/assets/omega_studio.html` | 1,320,579 | `ad4206e03c6f` | DARKITH · SOVEREIGN HOMEKEEPER · Ω v5.3.1 |
diff --git a/docs/TRIAGE-QUEUE.md b/docs/TRIAGE-QUEUE.md
new file mode 100644
index 0000000..f9ff8c3
--- /dev/null
+++ b/docs/TRIAGE-QUEUE.md
@@ -0,0 +1,37 @@
+# Triage queue — defects and deficits, in dependency order
+
+As of 2026-12-21 (base `origin/main` 4b443c6 plus the unpushed browser/gate work). Every row carries
+its strongest evidence word. Nothing here is DEVICE_RAN: no phone output has been captured for
+any of it.
+
+## What "absolution" is (read from `tools/absolution_phase.py`, `autophagy.py`, `absolution.py`)
+
+Absolution is the pre-hash admission phase. Order: INGEST (producers absorb outside state: chat
+gate, praxis boards, kb manifest, kb index, absolution receipt), REPAIR (run the 23 registered
+defect classes with `--repair` until each detector reads clean, at most 5 passes), REFUSE (exit 1
+and name the residue, so no seal is ever computed over a tree that is still moving).
+
+The invariant for a self-rewriting producer is a fixed point that git carries: running it twice
+changes nothing (not UNSTABLE) and its output is committed (not CARRIAGE_REQUIRED). The two
+classes that reported dirty on this tree ("uncommitted general drift", "self-rewriting producer")
+mean only that this work is not committed yet. Committing it is the repair.
+
+## Queue
+
+| # | Item | Class | Evidence now | Moves to done when |
+|---|------|-------|--------------|--------------------|
+| 1 | Install the APK that contains 81f08d7 and run `alpine status`, `alpine echo hi` | Alpine guest (signal 11, then execve denied) | SOURCE + static ELF analysis; upstream fix landed | the phone prints `alpine ready` and `hi`, transcript tee'd (DEVICE_RECORDED) |
+| 2 | If `echo hi` then exits 127: busybox absolute symlinks, try `--link2symlink` or copies | Alpine guest | hypothesis only | device transcript |
+| 3 | Compile every Kotlin edit (HomekeeperActivity.kt, selfRepackAssets, rewriteMany) | Compile | SOURCE only; no kotlinc here | CI build green (COMPILED) |
+| 4 | Iframe-blocked sites stay blank in the in-page browser; needs a native WebView in the window | Browser | known web-platform limit, not measured | design plus device run |
+| 5 | Favorites store does not exist (bookmarks only) | Browser | SOURCE | decide: add the store or drop the word |
+| 6 | Port `selfbuild --assets` to the new TermKit; refresh `test_selfbuild.js` | TermKit | patch hunk failed on the new page | sandbox test green |
+| 7 | `tools/test_alpine.js` (honest status, BLOCKED when not ready, exit-139 hint) | TermKit | none | sandbox test green |
+| 8 | Full `tools/ci.sh` to completion (times out at 1800 s upstream; each uploaded chat file needs a kb_index register entry) | Admission | never completed here | one clean run |
+| 9 | Persistent signing keystore secrets (in-place upgrades); actions/cache workflow edit blocked by PAT scope | Release | BLOCKED upstream | secrets set by the Operator |
+| 10 | T4 hardware bridges, T6 independent second-verifier, HardwareBridge.kt review, AegisReaper warning | Backlog | SOURCE | per task |
+
+## Security item (do first)
+
+The OpenHands transcript Deo attached contains a live GitHub fine-grained token in plain text.
+Revoke it in GitHub settings, create a fresh minimal one, and delete `~/.git-credentials`.
diff --git a/docs/kb_manifest.json b/docs/kb_manifest.json
index 189eb34..950e6c1 100644
--- a/docs/kb_manifest.json
+++ b/docs/kb_manifest.json
@@ -57,10 +57,10 @@
       "sha256": "fbe543b1d22e2afb56342cc048b0a3108481ed49cdc09fab4abbc944185c30a2"
     },
     {
-      "bytes": 87969,
+      "bytes": 88914,
       "path": "README.md",
       "register": "A-apparatus",
-      "sha256": "be7ce1dac09df117d6ab36f038ffb852e9cae877040c2001d9307f046d9ba6c9"
+      "sha256": "0fcd0cb7a80e788bff81b123f62f5881a792e527e2ce45b549ccb4f2bce45f00"
     },
     {
       "bytes": 11104,
@@ -525,10 +525,10 @@
       "sha256": "6d22b4af23208d6b5f137fed7cd270a97b6f7efbd2bcf6a3fef29a41ffc98bbf"
     },
     {
-      "bytes": 121295,
+      "bytes": 124486,
       "path": "app/src/main/assets/darkith-omega-diamondkeep.html",
       "register": "D-asset",
-      "sha256": "2082acea3ba6cb9e59d16c51df793ac6b1be35c9b8b771d02f87a02716a095ef"
+      "sha256": "877d38fa5f1a03eaf1ff23f4b14d8b9cb5eaacd686ced24fa5c956e8688ddcf8"
     },
     {
       "bytes": 92913,
@@ -537,10 +537,10 @@
       "sha256": "69252390f5e2072a0a82e07372b9da99e13b8ec57fa94e5fc5af0505cad720c2"
     },
     {
-      "bytes": 53777,
+      "bytes": 54821,
       "path": "app/src/main/assets/darkith-omega-homekeeper.html",
       "register": "D-asset",
-      "sha256": "a054f221ffc0fd1ecf7e48affa7ef3213d83483c736a5b5b4b3df8c719eacf7c"
+      "sha256": "99e0058a3ab278aa373bd645d99e10f63792ba3c201e05665d0f9fc7eb160b58"
     },
     {
       "bytes": 13791,
@@ -561,10 +561,10 @@
       "sha256": "2bccb0ab5978142e3811988700e93691efb0e1a5e50b1f61d94ae4d8a3b1936a"
     },
     {
-      "bytes": 148996,
+      "bytes": 151861,
       "path": "app/src/main/assets/darkith-omega-termkit.html",
       "register": "D-asset",
-      "sha256": "fda87cb22d15f0900ecfc23d1e0049a3851f4110c11aac07445afc8b80a1ad65"
+      "sha256": "7e69508428c44cd6bcbb5ea983967f6fe5ca96302a7087ee7f965f0457bba47c"
     },
     {
       "bytes": 279277,
@@ -579,10 +579,10 @@
       "sha256": "0bd8aa2b32e77ef84f339daf6f7b7d2a707f7b513ff04c6697ccbd4d6b61bb57"
     },
     {
-      "bytes": 1398996,
+      "bytes": 1408501,
       "path": "app/src/main/assets/homekeeper.html",
       "register": "D-asset",
-      "sha256": "44583721861e2a7e5e677096ab3e5930b98b4d868a54de396f3e345845e273a7"
+      "sha256": "b8dd03b77a439cf4c0a752a2c49fe8184c26fd7c078186ee435292eccc5cfaef"
     },
     {
       "bytes": 96790,
diff --git a/tools/alpine_loader_gate.py b/tools/alpine_loader_gate.py
index 30570b4..8283c66 100644
--- a/tools/alpine_loader_gate.py
+++ b/tools/alpine_loader_gate.py
@@ -56,9 +56,10 @@ if os.path.isfile(loader):
         if p_type == 3: interp = True
         if p_type == 2: dyn = True
     check("loader is static: no PT_INTERP, no PT_DYNAMIC", not interp and not dyn, "interp=%s dynamic=%s" % (interp, dyn))
-    check("loader file is small (a real loader is ~1-2 KB, not a stretched segment)", len(d) < 65536, "%d bytes" % len(d))
-    check("loader maps at proot's LOADER_ADDRESS 0x5400000000 and file size is sane",
-          bool(loads) and all(v >= 0x5400000000 and fs <= len(d) for v, fs, ms in loads), repr(loads))
+    check("loader file is small (tens of KB at most, not a stretched segment)", len(d) < 65536, "%d bytes" % len(d))
+    # GNU ld emits a header segment plus the code segment at proot's LOADER_ADDRESS; both are normal.
+    check("loader has its code segment at proot's LOADER_ADDRESS (0x5400000000+) and no stretched file",
+          any(v >= 0x5400000000 for v, fs, ms in loads) and all(fs <= len(d) for v, fs, ms in loads), repr(loads))
     check("loader is not libproot.so", d != pbytes)
 
 m = re.search(r'environment\(\)\["PROOT_LOADER"\]\s*=\s*([^\n]+)', kt)
@@ -68,9 +69,14 @@ if m:
     check("PROOT_LOADER points at the shipped loader, never at libproot.so",
           "loader" in rhs and "libproot.so" not in rhs, rhs.strip())
 check("the shipped loader name is the one the guest uses", "libproot-loader.so" in kt)
-check("isAvailable() requires the loader", re.search(r"fun isAvailable\(\)[^\n]*loaderReady\(\)", kt) is not None)
-check("exec() refuses (BLOCKED) when the loader is missing instead of running and crashing",
-      re.search(r"fun exec\([\s\S]{0,400}?!loaderReady\(\)\)\s*return \"ERROR", kt) is not None)
+# "alpine ready" must be PROVEN by running something in the guest, never inferred from file existence.
+st = re.search(r"fun status\(\)[\s\S]{0,1800}", kt)
+body = st.group(0) if st else ""
+check("status() runs a probe in the guest before it says ready", "ALPINE_PROBE_OK" in body and '"alpine ready"' in body, "no probe in status()")
+check("status() reports a missing loader by name", re.search(r"loader missing", body) is not None, "no 'loader missing' state")
+check("the loader is looked up in nativeLibraryDir, the only app dir SELinux lets us execve from",
+      re.search(r"loaderFile[^\n]*File\(nativeDir", kt) is not None, "loaderFile is not under nativeDir")
+check("no stale claim that libproot.so embeds its own loader", "uses\n           its own embedded loader" not in kt and "embedded loader" not in kt.replace("does NOT embed", ""), "stale comment")
 
 print("\nALPINE LOADER GATE: %s  [SOURCE evidence only; not DEVICE_RAN]" % ("FAIL (%d)" % len(fails) if fails else "PASS"))
 sys.exit(1 if fails else 0)
diff --git a/tools/ci.sh b/tools/ci.sh
index a124467..6f7b797 100644
--- a/tools/ci.sh
+++ b/tools/ci.sh
@@ -707,6 +707,16 @@ fi
     fi
   fi
 
+  # ONE browser: every spelling of a URL, from every entry point, is one tab in one in-page browser;
+  # Home is the launcher (webapps + bookmarks, deduped); private/hostile targets are refused, never skipped.
+  if have node && [ -f tools/test_browser_single.js ]; then
+    if node -e 'require("playwright")' >/dev/null 2>&1; then
+      run "one browser (canonical dedupe, Home launcher, single endpoint)" node tools/test_browser_single.js
+    else
+      echo "SKIP: playwright not installed - one-browser test NOT run"
+    fi
+  fi
+
   # TermKit selfbuild: the in-app upgrade path that replaces Termux for page changes. --assets reaches
   # selfRepackAssets, a bridge ERROR is BLOCKED and never installs, an old APK says so instead of
   # falling through to the Android shell.
-- 
2.43.0


From 46f7eb0e9085a763f499fb8c42163bf452bf4c83 Mon Sep 17 00:00:00 2001
From: Claude <noreply@anthropic.com>
Date: Tue, 22 Dec 2026 07:19:34 +0800
Subject: [PATCH 5/7] Browser overhaul: native WebView-drawn web tabs,
 page-owned chrome, occlusion-safe

Web tabs render in a native WebView laid over a page-owned rectangle (sites that refuse
frames now load). The page keeps tabs, dedupe, address bar, back/forward/reload/stop and
progress; it hides the native view whenever anything would be covered and clears the omni
sphere. Remote content gets no bridge, no file access, and no private addresses.

Evidence: page half SANDBOX_RAN (45 + 31 + 23 + 38 + 166 checks); Kotlin SOURCE only.

Co-Authored-By: Claude Sonnet 5.5 <noreply@anthropic.com>
Claude-Session: https://claude.ai/code/session_01AUc79nUL1cbMfnSoyzZthq
---
 README.md                                     |   4 +-
 app/src/main/assets/homekeeper.html           | 205 +++++++++-
 .../transliaison/HomekeeperActivity.kt        |   6 +
 .../darkith/transliaison/HomekeeperBridge.kt  |  33 ++
 .../com/darkith/transliaison/WebSurfaces.kt   | 373 ++++++++++++++++++
 docs/TRIAGE-QUEUE.md                          |   9 +-
 .../device-termkit-alpine-2026-12-21.txt      | 136 +++++++
 tools/ci.sh                                   |  14 +
 tools/lib/fakesurface.js                      |  19 +
 tools/test_web_surfaces.js                    | 163 ++++++++
 tools/web_surface_gate.py                     | 161 ++++++++
 11 files changed, 1104 insertions(+), 19 deletions(-)
 create mode 100644 app/src/main/java/com/darkith/transliaison/WebSurfaces.kt
 create mode 100644 proof/receipts/device-termkit-alpine-2026-12-21.txt
 create mode 100644 tools/lib/fakesurface.js
 create mode 100644 tools/test_web_surfaces.js
 create mode 100644 tools/web_surface_gate.py

diff --git a/README.md b/README.md
index 30fa54e..c3b4779 100644
--- a/README.md
+++ b/README.md
@@ -20,8 +20,8 @@ This README is the public bridge into the work—and must practice the ergonomic
 <!-- LIVE-STATE:BEGIN — update this block in every change that moves the state; the log wins on disagreement -->
 ## Live state (2026-12-21)
 
-- **Browser:** one in-page browser. Every spelling of a URL, from every entry point, is one tab; Home is the launcher (webapps and de-duplicated bookmarks); private and hostile targets are refused. Evidence: SANDBOX_RAN (Chromium, fake bridge), `tools/test_browser_single.js` 31/31. Not DEVICE_RAN. Sites that refuse framing stay blank; use the open-externally button.
-- **Alpine guest:** proot loader ships as `libproot-loader.so` in the native library dir. `alpine status` says "alpine ready" only after a guest probe returns. Evidence: SOURCE and static ELF checks (`tools/alpine_loader_gate.py`). Not DEVICE_RAN.
+- **Browser:** one browser. Every spelling of a URL, from every entry point, is one tab; Home is the launcher (webapps and de-duplicated bookmarks); private and hostile targets are refused. A web tab is drawn by a native WebView (`WebSurfaces.kt`) laid over an empty rectangle the page owns, so sites that refuse iframes load; the page keeps the tabs, back/forward/reload/stop, in-place address bar and progress line, and hides the native view whenever a toast, window or menu would be covered (the omni sphere is cleared, not buried). An APK without the native half falls back to frames. Evidence: page half SANDBOX_RAN (`tools/test_web_surfaces.js` 45/45, `tools/test_browser_single.js` 31/31, Chromium and a fake bridge); Kotlin half SOURCE only (syntax-parsed, `tools/web_surface_gate.py`). Not COMPILED, not DEVICE_RAN. Known limits: the edge-swipe strips do not work over a native page; downloads, camera, microphone and location are not offered in web tabs; the private-address guard is by name and literal IP, not by DNS result.
+- **Alpine guest:** proot loader ships as `libproot-loader.so` in the native library dir. `alpine status` says "alpine ready" only after a guest probe returns. Evidence: SOURCE and static ELF checks (`tools/alpine_loader_gate.py`), and DEVICE_RAN on the TECNO KM4k: `alpine status` = alpine ready and `alpine echo damn` ran in the guest, exit 0 (operator transcript, `proof/receipts/device-termkit-alpine-2026-12-21.txt`). Not DEVICE_RECORDED.
 - **Compiled:** nothing in this block is COMPILED; Kotlin is verified by CI only.
 - **Open work, in order:** [docs/TRIAGE-QUEUE.md](docs/TRIAGE-QUEUE.md).
 <!-- LIVE-STATE:END -->
diff --git a/app/src/main/assets/homekeeper.html b/app/src/main/assets/homekeeper.html
index 35336a4..20b3bab 100644
--- a/app/src/main/assets/homekeeper.html
+++ b/app/src/main/assets/homekeeper.html
@@ -382,6 +382,18 @@ input[type=range]::-webkit-slider-thumb{-webkit-appearance:none;width:28px;heigh
 #viewer-frames{flex:1;position:relative;min-height:0}
 #viewer-frames iframe{position:absolute;inset:0;width:100%;height:100%;border:none;background:#fff;display:none}
 #viewer-frames iframe.show{display:block}
+/* A web tab drawn by a native WebView: the page keeps only this empty rectangle, the app draws the site over it. */
+#viewer-frames .wsurf{position:absolute;inset:0;background:var(--bg);display:none}
+#viewer-frames .wsurf.show{display:block}
+#viewer-nav{display:none;align-items:center;gap:6px;padding:6px 10px;border-bottom:1px solid var(--line);background:var(--panel-solid)}
+#viewer-nav .nbtn{width:38px;height:38px;border-radius:12px;background:var(--line);border:1px solid var(--line-bright);color:var(--ink);display:flex;align-items:center;justify-content:center;cursor:pointer;flex-shrink:0;padding:0}
+#viewer-nav .nbtn svg{width:20px;height:20px}
+#viewer-nav .nbtn:disabled{opacity:.35;cursor:default}
+#viewer-addr-form{flex:1;min-width:0;margin:0}
+#viewer-addr{width:100%;box-sizing:border-box;height:38px;border-radius:12px;border:1px solid var(--line-bright);background:var(--bg);color:var(--ink);font:12px var(--mono);padding:0 12px;outline:none}
+#viewer-addr:focus{border-color:var(--accent)}
+#viewer-prog{height:2px;background:transparent;display:none}
+#viewer-prog i{display:block;height:2px;width:0;background:var(--accent);transition:width .15s}
 
 /* v5.3 floating preview windows */
 #wins{position:fixed;inset:0;z-index:64;pointer-events:none}
@@ -606,6 +618,13 @@ input[type=range]::-webkit-slider-thumb{-webkit-appearance:none;width:28px;heigh
     <button class="ibtn" data-act="viewer-close" aria-label="Close tab" style="color:var(--red)"><svg class="svg-icon" viewBox="0 0 24 24"><path d="M18 6L6 18M6 6l12 12"/></svg></button>
   </div>
   <div id="viewer-tabs" role="tablist" aria-label="Browser tabs"></div>
+  <div id="viewer-nav" aria-label="Page controls">
+    <button class="nbtn" id="web-back" data-act="web-back" aria-label="Back" disabled><svg class="svg-icon" viewBox="0 0 24 24"><path d="M15 6l-6 6 6 6"/></svg></button>
+    <button class="nbtn" id="web-fwd" data-act="web-fwd" aria-label="Forward" disabled><svg class="svg-icon" viewBox="0 0 24 24"><path d="M9 6l6 6-6 6"/></svg></button>
+    <form id="viewer-addr-form" autocomplete="off"><input id="viewer-addr" type="text" inputmode="url" autocapitalize="off" autocorrect="off" spellcheck="false" aria-label="Address or search"></form>
+    <button class="nbtn" id="web-rl" data-act="web-reload" aria-label="Reload"><svg class="svg-icon" viewBox="0 0 24 24"><path d="M23 4v6h-6M1 20v-6h6"/><path d="M3.5 9a9 9 0 0 1 14.9-3.4L23 10M1 14l4.6 4.4A9 9 0 0 0 20.5 15"/></svg></button>
+  </div>
+  <div id="viewer-prog"><i></i></div>
   <div id="viewer-note">Many sites refuse to load inside frames. If this stays blank, use ↗ to open it outside.</div>
   <div id="viewer-frames"></div>
 </div>
@@ -759,6 +778,95 @@ DK.openWeb = function (url) {
     return r && r.id ? { ok: true, err: "", focused: !!r.focused, id: r.id } : { ok: false, err: "browser refused" };
   } catch (e) { return { ok: false, err: String((e && e.message) || e) }; }
 };
+/* DK.surface - the page half of native web surfaces. The page owns tabs, chrome and dedupe;
+ * the app draws one WebView per web tab over the tab body's rectangle. A native view paints
+ * ABOVE every page element, so the page hides it the moment anything of its own would be
+ * covered: the viewer is minimised or animating, another tab is current, or any element
+ * other than the tab body is the topmost thing at any sampled point of that rectangle. The
+ * occlusion test is generic (elementFromPoint), so a new overlay needs no registration. */
+DK.surface = (function () {
+  const shown = {};          /* tab id -> last rectangle key reported ('h' = hidden) */
+  let running = false, last = 0;
+  function api() { return window.darkith || null; }
+  function on() { const b = api(); return !!(b && typeof b.webSurfaceOpen === 'function' && typeof b.webSurfaceBounds === 'function' && typeof b.webSurfaceClose === 'function'); }
+  function call(m) {
+    const b = api(), a = Array.prototype.slice.call(arguments, 1);
+    try { const v = b[m].apply(b, a); return typeof v === 'string' && v.indexOf('ERROR:') === 0 ? { ok: false, err: v } : { ok: true, v: v }; }
+    catch (e) { return { ok: false, err: String((e && e.message) || e) }; }
+  }
+  function covered(el, r) {
+    const STEP = 40, IN = 28;
+    const x0 = r.left + IN, x1 = r.right - IN, y0 = r.top + IN, y1 = r.bottom - IN;
+    if (x1 <= x0 || y1 <= y0) return true;
+    const cols = Math.max(3, Math.ceil((x1 - x0) / STEP) + 1), rows = Math.max(3, Math.ceil((y1 - y0) / STEP) + 1);
+    for (let i = 0; i < cols; i++) for (let j = 0; j < rows; j++) {
+      const x = x0 + (x1 - x0) * i / (cols - 1), y = y0 + (y1 - y0) * j / (rows - 1);
+      const e = document.elementFromPoint(x, y);
+      if (!e || !(e === el || el.contains(e))) return true;
+    }
+    return false;
+  }
+  /* The omni sphere is the app's always-present control and can be dragged anywhere. A native view
+     would bury it, so instead of hiding the whole page the surface shrinks to the largest part of
+     its rectangle that clears the sphere. Null when too little would be left. */
+  function clearOfSphere(r) {
+    const sp = document.getElementById('sphere-wrap'); if (!sp) return r;
+    const s = sp.getBoundingClientRect(), M = 8;
+    if (!(s.width > 0) || s.right <= r.left || s.left >= r.right || s.bottom <= r.top || s.top >= r.bottom) return r;
+    const c = [
+      { left: r.left, top: r.top, right: r.right, bottom: s.top - M },
+      { left: r.left, top: s.bottom + M, right: r.right, bottom: r.bottom },
+      { left: r.left, top: r.top, right: s.left - M, bottom: r.bottom },
+      { left: s.right + M, top: r.top, right: r.right, bottom: r.bottom }
+    ].map(function (q) { q.width = q.right - q.left; q.height = q.bottom - q.top; return q; })
+     .filter(function (q) { return q.width >= 60 && q.height >= 60; })
+     .sort(function (a, b) { return b.width * b.height - a.width * a.height; });
+    if (!c.length) return null;
+    return c[0].width * c[0].height >= 0.4 * r.width * r.height ? c[0] : null;
+  }
+  /* pointer-events:none overlays are invisible to elementFromPoint, so the ones that can sit over the page are checked by name. */
+  function ghostOver(r) {
+    const g = document.querySelectorAll('#toast.on,#edge-hint.on');
+    for (let i = 0; i < g.length; i++) { const q = g[i].getBoundingClientRect(); if (q.width > 0 && !(q.right <= r.left || q.left >= r.right || q.bottom <= r.top || q.top >= r.bottom)) return true; }
+    return false;
+  }
+  function sync() {
+    const A = window.App;
+    if (!A || !on()) return false;
+    const v = document.getElementById('viewer');
+    const t = A.curTab ? A.curTab() : null;
+    let live = false;
+    if (t && t.native && t.ph && v && v.classList.contains('on') && !v._min &&
+        !(v.getAnimations && v.getAnimations().some(function (a) { return a.playState === 'running' || a.playState === 'pending'; }))) {
+      const full = t.ph.getBoundingClientRect();
+      const r = full.width >= 60 && full.height >= 60 ? clearOfSphere(full) : null;
+      if (r && !ghostOver(r) && !covered(t.ph, r)) {
+        const key = Math.round(r.left) + ',' + Math.round(r.top) + ',' + Math.round(r.width) + ',' + Math.round(r.height);
+        if (shown[t.id] !== key) { call('webSurfaceBounds', t.id, r.left, r.top, r.width, r.height, true); shown[t.id] = key; }
+        live = t.id;
+      }
+    }
+    for (const id of Object.keys(shown)) if (id !== live && shown[id] !== 'h') { call('webSurfaceBounds', id, 0, 0, 0, 0, false); shown[id] = 'h'; }
+    return !!live;
+  }
+  function needed() {
+    const A = window.App, v = document.getElementById('viewer');
+    return !!(A && on() && v && v.classList.contains('on') && A.tabs.some(function (t) { return t.native && !t.bin; }));
+  }
+  function loop(ts) {
+    if (ts - last >= 90) { last = ts; sync(); }
+    if (needed()) requestAnimationFrame(loop); else { sync(); running = false; }
+  }
+  function kick() { sync(); if (!running) { running = true; requestAnimationFrame(loop); } }
+  function drop(id) { if (on()) call('webSurfaceClose', id); delete shown[id]; }
+  function event(o) { try { if (window.App && App.surfaceEvent) App.surfaceEvent(o); } catch (e) {} }
+  /* Anything the person touches may open an overlay: re-test at once, and again after it settles. */
+  ['pointerdown', 'pointerup', 'click', 'keydown', 'touchstart'].forEach(function (n) {
+    document.addEventListener(n, function () { if (on()) { requestAnimationFrame(sync); setTimeout(sync, 80); } }, true);
+  });
+  addEventListener('resize', function () { if (on()) kick(); });
+  return { on: on, call: call, sync: sync, kick: kick, drop: drop, event: event, _shown: shown };
+})();
 /* ── DK.BROWSER:END ──────────────────────────────────────────────────────────── */
 const el=(t,c,h)=>{const e=document.createElement(t);if(c)e.className=c;if(h!=null)e.innerHTML=h;return e;};
 const esc=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
@@ -1373,6 +1481,7 @@ const App={
     if($('#vault').classList.contains('on')){this.toggleVault(false);return true}
     if(this.drawerP>0){this.closeDrawer();return true}
     {const tw=this.winTopVisible();if(tw){this.winMin(tw.id);return true}}
+    {const ct=this.curTab();if($('#viewer').classList.contains('on')&&ct&&ct.native&&ct.back){this.webNav('back');return true}}
     if($('#viewer').classList.contains('on')){this.minimizeViewer();return true}
     if(this.view==='settings'&&this.settingsPop())return true;
     if(this.navStack.length>1){const cur=this.navStack.pop();this.fwdStack.push(cur);this.nav(this.navStack[this.navStack.length-1],{back:true});return true}
@@ -1648,9 +1757,10 @@ if(m==='forgetest'){
     const key=canonUri(o.uri||o.content||'');
     const isWeb=!!o.isUrl&&/^https?:\/\//i.test(key);
     if(key){
-      const dup=this.tabs.find(t=>!t.bin&&t.key===key);
+      const same=t=>t.key===key||(t.cur&&canonUri(t.cur)===key);
+      const dup=this.tabs.find(t=>!t.bin&&same(t));
       if(dup){this.showTab(dup.id);dup.focusedAgain=true;return dup.id}
-      const res=this.tabs.find(t=>t.bin&&t.key===key);
+      const res=this.tabs.find(t=>t.bin&&same(t));
       if(res){this.showTab(res.id);return res.id}
     }
     if(isWeb&&!this.tabs.some(t=>t.kind==='home'&&!t.bin))this._mkTab({uri:'aegis://browser',title:'Home',content:this.homeLaunchpad(),isUrl:false,trusted:true,kind:'home'},false);
@@ -1683,26 +1793,86 @@ if(m==='forgetest'){
     el.style.display=vis.length?'flex':'none';
   },
   makeFrame(t){
+    const web=t.isUrl&&!appAssetOf(t.uri);
+    if(web&&DK.surface.on()){
+      /* A phone cannot hold many live WebViews: bin the oldest other web tab before opening one more. */
+      const nat=this.tabs.filter(x=>x.native&&!x.bin&&x!==t&&x.id!==this.currentTab).sort((a,b)=>a.t-b.t);
+      while(nat.length>=5)this.yieldTab(nat.shift().id);
+      const url=(t.cur&&/^https?:\/\//i.test(t.cur))?t.cur:t.content;
+      const ph=document.createElement('div');ph.className='wsurf';ph.dataset.id=t.id;$('#viewer-frames').appendChild(ph);
+      const r=DK.surface.call('webSurfaceOpen',t.id,url);
+      if(r.ok){t.native=true;t.ph=ph;t.frame=ph;t.cur=url;t.loading=true;t.progress=5;t.back=false;t.fwd=false;DK.surface.kick();return}
+      ph.remove();
+      if(/refused|not an http|bad tab id/i.test(r.err||'')){t.refused=true;UI.toast('Not opened: '+String(r.err).replace(/^ERROR:\s*/,''));this.log('web surface refused '+url+': '+r.err,'err');return}
+      this.log('web surface unavailable ('+r.err+'); using a frame','err');
+    }
     const f=DK.mountFrame($('#viewer-frames'),t.isUrl?{id:t.id,src:t.content}:{id:t.id,srcdoc:t.content});
     t.frame=f;
   },
+  /* Chrome that belongs to the current web tab: back/forward, address, reload-or-stop, progress. */
+  updateNav(){
+    const t=this.curTab(),nav=$('#viewer-nav'),prog=$('#viewer-prog');if(!nav)return;
+    const web=!!t&&t.isUrl&&!appAssetOf(t.uri);
+    nav.style.display=web?'flex':'none';
+    if(!web){prog.style.display='none';return}
+    const a=$('#viewer-addr');if(document.activeElement!==a)a.value=t.cur||t.content||'';
+    $('#web-back').disabled=!(t.native&&t.back);$('#web-fwd').disabled=!(t.native&&t.fwd);
+    const rl=$('#web-rl');rl.dataset.act='web-reload';
+    rl.setAttribute('aria-label',t.loading&&t.native?'Stop':'Reload');
+    rl.innerHTML=t.loading&&t.native?'<svg class="svg-icon" viewBox="0 0 24 24"><path d="M18 6L6 18M6 6l12 12"/></svg>':'<svg class="svg-icon" viewBox="0 0 24 24"><path d="M23 4v6h-6M1 20v-6h6"/><path d="M3.5 9a9 9 0 0 1 14.9-3.4L23 10M1 14l4.6 4.4A9 9 0 0 0 20.5 15"/></svg>';
+    prog.style.display=t.native&&t.loading?'block':'none';
+    prog.firstElementChild.style.width=(t.native&&t.loading?Math.max(5,Math.min(100,t.progress||5)):0)+'%';
+  },
+  /* Events pushed by the app for a native web tab (see WebSurfaces.kt). Titles and URLs are page-controlled: text only. */
+  surfaceEvent(o){
+    if(!o||typeof o.id!=='string')return;
+    const t=this.tabs.find(x=>x.id===o.id&&x.native);if(!t)return;
+    if(typeof o.url==='string'&&/^https?:\/\//i.test(o.url))t.cur=o.url;
+    if(typeof o.title==='string'&&o.title)t.title=o.title.slice(0,80);
+    if('back' in o)t.back=!!o.back;
+    if('forward' in o)t.fwd=!!o.forward;
+    if('loading' in o)t.loading=!!o.loading;
+    if(typeof o.progress==='number')t.progress=o.progress;
+    if(o.blocked)UI.toast('Blocked: '+String(o.blocked).slice(0,80));
+    if(o.download)UI.toast('Downloads are not supported in web tabs yet. Use the open-outside button.');
+    if(o.error)UI.toast("Couldn't load this page: "+String(o.error).slice(0,80));
+    this.renderViewerTabs();
+    if(t.id===this.currentTab){const ti=$('#viewer-title');if(ti)ti.textContent=t.title+' · '+(t.cur||t.uri);this.updateNav()}
+  },
+  /* The address bar. Navigates THIS tab in place, unless another tab already shows that page: then that tab is focused. */
+  viewerGo(q){
+    q=String(q||'').trim().slice(0,2048);if(!q)return;
+    const t=this.curTab();if(!t||!t.isUrl)return;
+    const n=normalizeUrl(q);
+    if(!n||n.scheme!=='web'){if(n&&n.scheme==='aegis')this.resolve(q);else UI.toast('Not a web address');return}
+    let host='';try{host=new URL(n.url).hostname}catch(_){}
+    if(!host){UI.toast('Not a web address');return}
+    if(isPrivateHost(host)){UI.toast('Refused: private address '+host);return}
+    const key=canonUri(n.url);
+    const other=this.tabs.find(x=>x!==t&&!x.bin&&x.kind!=='home'&&(x.key===key||(x.cur&&canonUri(x.cur)===key)));
+    if(other){this.showTab(other.id);return}
+    if(t.native){const r=DK.surface.call('webSurfaceGoto',t.id,n.url);if(!r.ok){UI.toast(String(r.err).replace(/^ERROR:\s*/,''));return}t.loading=true;t.progress=5}
+    else if(t.frame){t.frame.src=n.url}
+    t.cur=n.url;t.content=n.url;t.key=key;
+    this.renderViewerTabs();this.updateNav();
+  },
   showTab(id){
     const t=this.tabs.find(x=>x.id===id);if(!t)return;
     if(t.bin){this.resurrect(id);return}
     if(t.kind==='home'){t.content=this.homeLaunchpad();if(t.frame)t.frame.srcdoc=t.content}
-    if(!t.frame)this.makeFrame(t);
-    $$('#viewer-frames iframe').forEach(f=>f.classList.toggle('show',f===t.frame));
+    if(!t.frame&&!t.refused)this.makeFrame(t);
+    $$('#viewer-frames iframe,#viewer-frames .wsurf').forEach(f=>f.classList.toggle('show',f===t.frame));
     this.currentTab=id;t.t=Date.now();if(t.kind==='home'||(t.isUrl&&!appAssetOf(t.uri)))this.lastBrowserTab=id;
     const isApp=t.isUrl&&!!appAssetOf(t.uri),isWeb=t.isUrl&&!isApp;
     if(t.kind==='home'||isWeb)this.lastBrowserTab=id;
-    $('#viewer-title').textContent=t.kind==='home'?'Browser':(isApp?t.title:t.title+' · '+t.uri);
-    $('#viewer-note').style.display=isWeb?'block':'none';
+    $('#viewer-title').textContent=t.kind==='home'?'Browser':(isApp?t.title:t.title+' · '+(t.cur||t.uri));
+    $('#viewer-note').style.display=isWeb&&!t.native?'block':'none';
     $('#viewer-mint').style.display=(t.isUrl||t.kind==='home')?'none':'flex';
     $('#viewer-bm').style.display=isWeb?'flex':'none';
     {const ve=document.querySelector('[data-act=viewer-ext]');if(ve)ve.style.display=isApp?'none':'';}
     const v=$('#viewer'),was=v.classList.contains('on');v._min=false;v.classList.add('on');
     if(!was)this.anim(v,[{transform:'translateY(14%) scale(.96)',opacity:0},{transform:'none',opacity:1}]);
-    this.renderViewerTabs();this.toggleVault(false);this.renderTasks();this.tickWidgets();
+    this.renderViewerTabs();this.updateNav();DK.surface.kick();this.toggleVault(false);this.renderTasks();this.tickWidgets();
   },
   /* The browser's default tab. A tab is a launchpad: this one is the browser HOMEPAGE,
    * a drawer of the webapps already forged (APP_ASSETS), plus bookmarks and favourites,
@@ -1745,9 +1915,12 @@ document.getElementById('f').addEventListener('submit',function(e){e.preventDefa
   minimizeViewer(){
     const v=$('#viewer');if(!v.classList.contains('on'))return;
     const a=this.anim(v,[{transform:'none',opacity:1},{transform:'translateY(14%) scale(.96)',opacity:0}],{fast:true});
-    v._min=true;a.onfinish=()=>{if(v._min)v.classList.remove('on');a.cancel()};this.currentTab=null;this.renderTasks();
+    v._min=true;DK.surface.sync();a.onfinish=()=>{if(v._min)v.classList.remove('on');a.cancel();DK.surface.kick()};this.currentTab=null;this.renderTasks();
+  },
+  destroyFrame(t){
+    if(t.native){DK.surface.drop(t.id);t.native=false;t.ph=null;t.loading=false;t.back=false;t.fwd=false}
+    if(t.frame){if(t.frame.tagName==='IFRAME'){try{t.frame.src='about:blank'}catch(_){}}t.frame.remove();t.frame=null}
   },
-  destroyFrame(t){if(t.frame){try{t.frame.src='about:blank'}catch(_){}t.frame.remove();t.frame=null}},
   closeTab(id){
     const t=this.tabs.find(x=>x.id===id);if(!t)return;
     this.destroyFrame(t);this.tabs=this.tabs.filter(x=>x!==t);
@@ -1809,10 +1982,11 @@ document.getElementById('f').addEventListener('submit',function(e){e.preventDefa
 
   /* viewer actions */
   curTab(){return this.tabs.find(t=>t.id===this.currentTab)},
-  viewerReload(){const t=this.curTab();if(!t||!t.frame)return;if(t.isUrl)t.frame.src=t.content;else t.frame.srcdoc=t.content},
+  viewerReload(){const t=this.curTab();if(!t||!t.frame)return;if(t.native){DK.surface.call('webSurfaceNav',t.id,t.loading?'stop':'reload');return}if(t.isUrl)t.frame.src=t.cur||t.content;else t.frame.srcdoc=t.content},
+  webNav(act){const t=this.curTab();if(t&&t.native)DK.surface.call('webSurfaceNav',t.id,act)},
   viewerExt(){
     const t=this.curTab();if(!t||!t.isUrl){UI.toast('Only for web tabs');return}
-    const r=bcall('openExternal',t.content);if(!r.ok)window.open(t.content,'_blank');
+    const u=t.cur||t.content;const r=bcall('openExternal',u);if(!r.ok)window.open(u,'_blank');
   },
   async viewerMint(){
     const t=this.curTab();if(!t||t.isUrl)return;
@@ -1829,8 +2003,9 @@ document.getElementById('f').addEventListener('submit',function(e){e.preventDefa
   },
   viewerBookmark(){
     const t=this.curTab();if(!t||!t.isUrl)return;
-    if(this.bookmarks.includes(t.content)){UI.toast('Already bookmarked');return}
-    this.bookmarks.push(t.content);this.save();this.renderBookmarks();UI.toast('Bookmarked');
+    const u=t.cur||t.content;
+    if(this.bookmarks.includes(u)){UI.toast('Already bookmarked');return}
+    this.bookmarks.push(u);this.save();this.renderBookmarks();UI.toast('Bookmarked');
   },
   renderBookmarks(){
     const b=$('#bm-body');if(!b)return;
@@ -2202,6 +2377,7 @@ document.getElementById('f').addEventListener('submit',function(e){e.preventDefa
   /* ------------------------------------------------------------ bindings */
   bindAll(){
     this.bindSphere();this.bindSplitter();this.bindEdgeBack();this.bindAppNav();Press.bind();
+    $('#viewer-addr-form').addEventListener('submit',e=>{e.preventDefault();const a=$('#viewer-addr');this.viewerGo(a.value);a.blur()});
     /* a web URL that reached the page before it booted (native cold start) is opened now */
     setTimeout(()=>{const u=window.__dkPendingWeb;if(u){window.__dkPendingWeb=null;DK.openWeb(u)}},0);
     document.addEventListener('click',e=>{
@@ -2482,6 +2658,9 @@ document.getElementById('f').addEventListener('submit',function(e){e.preventDefa
         return id?this.showTab(id):this.openHome();
       }
       case'viewer-reload':return this.viewerReload();
+      case'web-back':return this.webNav('back');
+      case'web-fwd':return this.webNav('forward');
+      case'web-reload':return this.viewerReload();
       case'viewer-ext':return this.viewerExt();
       case'cb-new':return this.openUnifiedEditor(null);
       case'cb-import':return $('#cb-file').click();
diff --git a/app/src/main/java/com/darkith/transliaison/HomekeeperActivity.kt b/app/src/main/java/com/darkith/transliaison/HomekeeperActivity.kt
index ca66019..1c783aa 100644
--- a/app/src/main/java/com/darkith/transliaison/HomekeeperActivity.kt
+++ b/app/src/main/java/com/darkith/transliaison/HomekeeperActivity.kt
@@ -41,6 +41,8 @@ import java.net.URLDecoder
 class HomekeeperActivity : Activity() {
     lateinit var webView: WebView
     private lateinit var root: FrameLayout
+    /** One WebView per web tab; created on first use, drawn over the shell, owned by the page's tab strip. */
+    val surfaces: WebSurfaces by lazy { WebSurfaces(this, root) { js -> webView.evaluateJavascript(js, null) } }
     private var progressBar: ProgressBar? = null
     private var filePathCallback: ValueCallback<Array<Uri>>? = null
     private val FILE_CHOOSER_RESULT_CODE = 1
@@ -341,6 +343,9 @@ class HomekeeperActivity : Activity() {
 
     // ------------------------------------------------------------------ lifecycle
     @Deprecated("legacy back handling")
+    override fun onPause() { super.onPause(); try { surfaces.pauseAll() } catch (_: Throwable) {} }
+    override fun onResume() { super.onResume(); try { surfaces.resumeAll() } catch (_: Throwable) {} }
+
     override fun onBackPressed() {
         webView.evaluateJavascript("(window.hkBack?window.hkBack():false)") { v ->
             if (v != "true") finish()
@@ -370,6 +375,7 @@ class HomekeeperActivity : Activity() {
     }
 
     override fun onDestroy() {
+        try { surfaces.closeAll() } catch (_: Throwable) {}
         alerts?.let { AlertBus.detach(it); it.detachAll() }
         alerts = null
         PendingPump.stop()
diff --git a/app/src/main/java/com/darkith/transliaison/HomekeeperBridge.kt b/app/src/main/java/com/darkith/transliaison/HomekeeperBridge.kt
index f227d68..b028086 100644
--- a/app/src/main/java/com/darkith/transliaison/HomekeeperBridge.kt
+++ b/app/src/main/java/com/darkith/transliaison/HomekeeperBridge.kt
@@ -791,6 +791,39 @@ class HomekeeperBridge(private val host: HomekeeperActivity) {
         try { alpineGuest.diagnose() } catch (e: Throwable) { err(e) }
 
     @JavascriptInterface fun browserOpen(url: String?): String = try { host.runOnUiThread { host.showBrowser(url) }; "OK" } catch (e: Throwable) { err(e) }
+    /* ── WEB SURFACES: the rendering half of the one browser (see WebSurfaces.kt) ──────────────
+     * The page owns tabs, chrome and dedupe; these only draw and steer one WebView per web tab.
+     * This object is injected into EVERY frame of the shell, so each method validates for itself:
+     * the id must be a page-minted tab id and the URL must pass SurfaceGuard (http/https, not a
+     * private address). Validation runs here, synchronously, so the page gets the real reason. */
+    @JavascriptInterface fun webSurfaceOpen(id: String?, url: String?): String = try {
+        if (!SurfaceGuard.validId(id)) "ERROR: bad tab id"
+        else SurfaceGuard.refusal(url)?.let { "ERROR: $it" } ?: run {
+            host.runOnUiThread { try { host.surfaces.open(id!!, url!!) } catch (e: Throwable) { android.util.Log.w("Darkith", "webSurfaceOpen", e) } }
+            "OK"
+        }
+    } catch (e: Throwable) { err(e) }
+    @JavascriptInterface fun webSurfaceGoto(id: String?, url: String?): String = try {
+        if (!SurfaceGuard.validId(id)) "ERROR: bad tab id"
+        else SurfaceGuard.refusal(url)?.let { "ERROR: $it" } ?: run {
+            host.runOnUiThread { try { host.surfaces.navigateTo(id!!, url!!) } catch (_: Throwable) {} }
+            "OK"
+        }
+    } catch (e: Throwable) { err(e) }
+    @JavascriptInterface fun webSurfaceBounds(id: String?, x: Double, y: Double, w: Double, h: Double, visible: Boolean): String = try {
+        if (!SurfaceGuard.validId(id)) "ERROR: bad tab id"
+        else if (x.isNaN() || y.isNaN() || w.isNaN() || h.isNaN() || w > 10000 || h > 10000 || x < -10000 || y < -10000) "ERROR: bad rectangle"
+        else { host.runOnUiThread { try { host.surfaces.bounds(id!!, x, y, w, h, visible) } catch (_: Throwable) {} }; "OK" }
+    } catch (e: Throwable) { err(e) }
+    @JavascriptInterface fun webSurfaceNav(id: String?, action: String?): String = try {
+        if (!SurfaceGuard.validId(id)) "ERROR: bad tab id"
+        else if (action != "back" && action != "forward" && action != "reload" && action != "stop") "ERROR: unknown action"
+        else { host.runOnUiThread { try { host.surfaces.nav(id!!, action!!) } catch (_: Throwable) {} }; "OK" }
+    } catch (e: Throwable) { err(e) }
+    @JavascriptInterface fun webSurfaceClose(id: String?): String = try {
+        if (!SurfaceGuard.validId(id)) "ERROR: bad tab id"
+        else { host.runOnUiThread { try { host.surfaces.close(id!!) } catch (_: Throwable) {} }; "OK" }
+    } catch (e: Throwable) { err(e) }
     @JavascriptInterface fun browserClose(): String = try { host.runOnUiThread { host.hideBrowser() }; "OK" } catch (e: Throwable) { err(e) }
 
     // ---- signer identity ----
diff --git a/app/src/main/java/com/darkith/transliaison/WebSurfaces.kt b/app/src/main/java/com/darkith/transliaison/WebSurfaces.kt
new file mode 100644
index 0000000..b646c96
--- /dev/null
+++ b/app/src/main/java/com/darkith/transliaison/WebSurfaces.kt
@@ -0,0 +1,373 @@
+package com.darkith.transliaison
+
+import android.app.Activity
+import android.graphics.Bitmap
+import android.net.Uri
+import android.os.Message
+import android.view.View
+import android.webkit.CookieManager
+import android.webkit.WebChromeClient
+import android.webkit.WebResourceRequest
+import android.webkit.WebResourceResponse
+import android.webkit.WebSettings
+import android.webkit.WebView
+import android.webkit.WebViewClient
+import android.widget.FrameLayout
+import org.json.JSONObject
+import java.io.ByteArrayInputStream
+
+/**
+ * WebSurfaces - the RENDERING half of the one browser.
+ *
+ * The page (homekeeper.html) owns everything the person sees and decides: the tab strip, the
+ * address bar, Home, dedupe by canonical URL, which tab is current. This class owns only the
+ * pixels of a web page. One WebView per web tab, keyed by the page's tab id, drawn over the page
+ * inside the rectangle the page reports for that tab's body. The page hides a surface whenever
+ * anything of its own (drawer, menu, floating window, toast) would be covered by it.
+ *
+ * Why not an iframe: a site that sends X-Frame-Options or frame-ancestors renders blank in an
+ * iframe. A WebView has no such limit, so ordinary sites load.
+ *
+ * What this class never does:
+ *  - it never calls addJavascriptInterface. Remote web content gets NO bridge: not `darkith`,
+ *    not `alert`. A site that could call window.darkith could read and write the phone's files.
+ *  - it never loads file:, content:, intent:, javascript: or any non-http(s) URL.
+ *  - it never loads a private/loopback/link-local address, for the page or any subresource
+ *    (a public page must not be able to poke the person's own LAN or a local Termux server).
+ *  - it never opens its own window or address bar; links that want a new window are handed to the
+ *    page, which dedupes them into the one tab strip.
+ *
+ * Every public method must be called on the UI thread. [SurfaceGuard] is pure and callable from any.
+ * Status: SOURCE. Not compiled here, not run on a device.
+ */
+object SurfaceGuard {
+    /** Null when the URL may be loaded, otherwise the reason it may not. */
+    fun refusal(raw: String?): String? {
+        val s = (raw ?: "").trim()
+        if (s.isEmpty()) return "empty url"
+        val u = try { Uri.parse(s) } catch (_: Throwable) { return "unparseable url" }
+        val scheme = (u.scheme ?: "").lowercase()
+        if (scheme != "http" && scheme != "https") return "not an http(s) url"
+        val host = (u.host ?: "").trim()
+        if (host.isEmpty()) return "cannot determine host"
+        if (isPrivateHost(host)) return "refused: private address $host"
+        return null
+    }
+
+    fun isPrivateHost(rawHost: String): Boolean {
+        var h = rawHost.trim().lowercase()
+        if (h.startsWith("[") && h.endsWith("]")) h = h.substring(1, h.length - 1)
+        while (h.endsWith(".")) h = h.substring(0, h.length - 1)
+        if (h.isEmpty()) return true
+        // Every IPv6 literal is refused: private, mapped and link-local forms are too many to
+        // enumerate safely, and browsing by IPv6 literal is not a use this browser serves.
+        if (h.contains(':')) return true
+        if (h == "localhost" || h.endsWith(".localhost")) return true
+        for (sfx in PRIVATE_SUFFIXES) if (h.endsWith(sfx)) return true
+        if (looksNumeric(h)) {
+            val v = parseInetAton(h) ?: return true // numeric-looking but unparseable: refuse
+            return privateV4(v)
+        }
+        return false
+    }
+
+    private val PRIVATE_SUFFIXES = listOf(".local", ".internal", ".lan", ".home.arpa", ".localdomain", ".intranet", ".corp")
+
+    /** Every dot-separated label is a number in some base (decimal, 0x hex, leading-0 octal). */
+    private fun looksNumeric(h: String): Boolean {
+        val labels = h.split('.')
+        if (labels.isEmpty() || labels.size > 4) return false
+        return labels.all { l ->
+            l.isNotEmpty() && (l.all { it in '0'..'9' } || (l.startsWith("0x") && l.length > 2 && l.substring(2).all { c -> c in '0'..'9' || c in 'a'..'f' }))
+        }
+    }
+
+    /** inet_aton rules: 1-4 parts, the last part fills the remaining bytes. */
+    private fun parseInetAton(h: String): Long? {
+        val parts = h.split('.')
+        val nums = ArrayList<Long>()
+        for (p in parts) {
+            val n = try {
+                when {
+                    p.startsWith("0x") -> p.substring(2).toLong(16)
+                    p.length > 1 && p.startsWith("0") -> p.toLong(8)
+                    else -> p.toLong(10)
+                }
+            } catch (_: NumberFormatException) { return null }
+            if (n < 0) return null
+            nums.add(n)
+        }
+        val k = nums.size
+        for (i in 0 until k - 1) if (nums[i] > 255) return null
+        val lastMax = 1L shl (8 * (5 - k))
+        if (nums[k - 1] >= lastMax) return null
+        var v = 0L
+        for (i in 0 until k - 1) v = v or (nums[i] shl (8 * (3 - i)))
+        return v or nums[k - 1]
+    }
+
+    private fun privateV4(v: Long): Boolean {
+        val a = (v shr 24) and 255
+        val b = (v shr 16) and 255
+        val c = (v shr 8) and 255
+        if (a == 0L || a == 10L || a == 127L) return true
+        if (a == 100L && b in 64L..127L) return true
+        if (a == 169L && b == 254L) return true
+        if (a == 172L && b in 16L..31L) return true
+        if (a == 192L && b == 0L && c == 0L) return true
+        if (a == 192L && b == 168L) return true
+        if (a == 198L && (b == 18L || b == 19L)) return true
+        if (a >= 224L) return true
+        return false
+    }
+
+    /** Tab ids are minted by the page as tab_<digits>. Anything else is not ours. */
+    fun validId(id: String?): Boolean = id != null && id.length in 5..24 && Regex("^tab_[0-9]+$").matches(id)
+}
+
+class WebSurfaces(
+    private val activity: Activity,
+    private val parent: FrameLayout,
+    /** Runs JS in the page. The page exposes DK.surface.event(obj) and DK.openWeb(url). */
+    private val pageEval: (String) -> Unit
+) {
+    companion object {
+        /** A 4 GB phone cannot hold many live WebViews. The page bins older tabs; this is the hard stop. */
+        const val MAX_SURFACES = 6
+    }
+
+    private class Surface(val id: String, val view: WebView) {
+        var lastProgress = -1
+        var lastCommitted = ""
+    }
+
+    private val surfaces = LinkedHashMap<String, Surface>()
+
+    /** "OK" or "ERROR: <reason>". Opening an id that already exists navigates nothing and returns OK. */
+    fun open(id: String, url: String): String {
+        if (!SurfaceGuard.validId(id)) return "ERROR: bad tab id"
+        SurfaceGuard.refusal(url)?.let { return "ERROR: $it" }
+        if (surfaces.containsKey(id)) return "OK"
+        if (surfaces.size >= MAX_SURFACES) return "ERROR: too many open web tabs ($MAX_SURFACES); close one"
+        val wv = build(id)
+        val s = Surface(id, wv)
+        surfaces[id] = s
+        // Hidden until the page reports a rectangle for it.
+        wv.visibility = View.INVISIBLE
+        parent.addView(wv, FrameLayout.LayoutParams(1, 1))
+        wv.loadUrl(url)
+        return "OK"
+    }
+
+    fun navigateTo(id: String, url: String): String {
+        val s = surfaces[id] ?: return "ERROR: no such tab"
+        SurfaceGuard.refusal(url)?.let { return "ERROR: $it" }
+        s.view.loadUrl(url)
+        return "OK"
+    }
+
+    /** Position and show/hide. x,y,w,h are CSS pixels in the page's viewport. */
+    fun bounds(id: String, x: Double, y: Double, w: Double, h: Double, visible: Boolean): String {
+        val s = surfaces[id] ?: return "ERROR: no such tab"
+        val d = activity.resources.displayMetrics.density
+        val wpx = (w * d).toInt()
+        val hpx = (h * d).toInt()
+        if (!visible || wpx < 2 || hpx < 2) {
+            s.view.visibility = View.INVISIBLE
+            return "OK"
+        }
+        val lp = FrameLayout.LayoutParams(wpx, hpx)
+        lp.leftMargin = (x * d).toInt()
+        lp.topMargin = (y * d).toInt()
+        s.view.layoutParams = lp
+        s.view.visibility = View.VISIBLE
+        return "OK"
+    }
+
+    fun nav(id: String, action: String): String {
+        val s = surfaces[id] ?: return "ERROR: no such tab"
+        when (action) {
+            "back" -> if (s.view.canGoBack()) s.view.goBack() else return "ERROR: no history"
+            "forward" -> if (s.view.canGoForward()) s.view.goForward() else return "ERROR: no forward history"
+            "reload" -> s.view.reload()
+            "stop" -> s.view.stopLoading()
+            else -> return "ERROR: unknown action"
+        }
+        return "OK"
+    }
+
+    fun canGoBack(id: String): Boolean = surfaces[id]?.view?.canGoBack() == true
+
+    fun close(id: String): String {
+        val s = surfaces.remove(id) ?: return "OK"
+        destroy(s)
+        return "OK"
+    }
+
+    fun closeAll() {
+        val all = surfaces.values.toList()
+        surfaces.clear()
+        all.forEach { destroy(it) }
+    }
+
+    fun pauseAll() { surfaces.values.forEach { it.view.onPause() } }
+    fun resumeAll() { surfaces.values.forEach { it.view.onResume() } }
+
+    private fun destroy(s: Surface) {
+        try { s.view.stopLoading() } catch (_: Throwable) {}
+        try { parent.removeView(s.view) } catch (_: Throwable) {}
+        try { s.view.destroy() } catch (_: Throwable) {}
+    }
+
+    private fun push(o: JSONObject) {
+        pageEval("(function(){try{if(window.DK&&DK.surface&&DK.surface.event)DK.surface.event(" + o.toString() + ")}catch(e){}})()")
+    }
+
+    private fun handToPage(url: String) {
+        pageEval("(function(){try{if(window.DK&&DK.openWeb)DK.openWeb(" + JSONObject.quote(url) + ")}catch(e){}})()")
+    }
+
+    private fun state(s: Surface, extra: (JSONObject) -> Unit = {}) {
+        val o = JSONObject()
+        o.put("id", s.id)
+        o.put("url", s.view.url ?: "")
+        o.put("title", s.view.title ?: "")
+        o.put("back", s.view.canGoBack())
+        o.put("forward", s.view.canGoForward())
+        extra(o)
+        push(o)
+    }
+
+    private fun blocked(s: Surface, what: String) {
+        val o = JSONObject()
+        o.put("id", s.id)
+        o.put("blocked", what)
+        push(o)
+    }
+
+    private fun build(id: String): WebView {
+        val wv = WebView(activity)
+        val st = wv.settings
+        st.javaScriptEnabled = true
+        st.domStorageEnabled = true
+        // Remote content never reads the phone: no file, content, or universal access.
+        st.allowFileAccess = false
+        st.allowContentAccess = false
+        st.allowFileAccessFromFileURLs = false
+        st.allowUniversalAccessFromFileURLs = false
+        st.mixedContentMode = WebSettings.MIXED_CONTENT_NEVER_ALLOW
+        st.setSupportMultipleWindows(true)
+        st.javaScriptCanOpenWindowsAutomatically = false
+        st.setSupportZoom(true)
+        st.builtInZoomControls = true
+        st.displayZoomControls = false
+        st.loadWithOverviewMode = true
+        st.useWideViewPort = true
+        st.mediaPlaybackRequiresUserGesture = true
+        try { st.safeBrowsingEnabled = true } catch (_: Throwable) {}
+        // Sites that gate on the "; wv" token refuse embedded WebViews (sign-in pages especially).
+        // Present the ordinary mobile Chrome identity instead.
+        st.userAgentString = st.userAgentString.replace("; wv", "").replace(Regex("Version/\\d+\\.\\d+ "), "")
+        CookieManager.getInstance().setAcceptThirdPartyCookies(wv, false)
+        // No addJavascriptInterface here. Ever. See the class comment.
+
+        val surface = { surfaces[id] }
+
+        wv.setDownloadListener { url, _, _, _, _ ->
+            surface()?.let { s ->
+                val o = JSONObject()
+                o.put("id", s.id); o.put("download", url ?: "")
+                push(o)
+            }
+        }
+
+        wv.webViewClient = object : WebViewClient() {
+            override fun shouldOverrideUrlLoading(view: WebView, request: WebResourceRequest): Boolean {
+                val s = surface() ?: return true
+                val why = SurfaceGuard.refusal(request.url.toString())
+                if (why == null) return false // http(s), public: let the WebView load it
+                if (request.isForMainFrame) blocked(s, why)
+                return true
+            }
+
+            override fun shouldInterceptRequest(view: WebView, request: WebResourceRequest): WebResourceResponse? {
+                // Subresources too: a public page must not reach the person's LAN or a local server.
+                val host = request.url.host ?: return null
+                val scheme = (request.url.scheme ?: "").lowercase()
+                if ((scheme == "http" || scheme == "https") && SurfaceGuard.isPrivateHost(host)) {
+                    return WebResourceResponse(
+                        "text/plain", "utf-8", 403, "Blocked",
+                        mapOf("Cache-Control" to "no-store"),
+                        ByteArrayInputStream(ByteArray(0))
+                    )
+                }
+                return null
+            }
+
+            override fun onPageStarted(view: WebView, url: String?, favicon: Bitmap?) {
+                surface()?.let { s -> state(s) { it.put("loading", true) } }
+            }
+
+            override fun onPageFinished(view: WebView, url: String?) {
+                surface()?.let { s -> state(s) { it.put("loading", false); it.put("progress", 100) } }
+            }
+
+            override fun doUpdateVisitedHistory(view: WebView, url: String?, isReload: Boolean) {
+                surface()?.let { s -> state(s) }
+            }
+
+            override fun onReceivedError(view: WebView, request: WebResourceRequest, error: android.webkit.WebResourceError) {
+                if (!request.isForMainFrame) return
+                surface()?.let { s ->
+                    val o = JSONObject()
+                    o.put("id", s.id)
+                    o.put("error", error.description?.toString() ?: "load failed")
+                    o.put("url", request.url.toString())
+                    push(o)
+                }
+            }
+        }
+
+        wv.webChromeClient = object : WebChromeClient() {
+            override fun onProgressChanged(view: WebView, newProgress: Int) {
+                val s = surface() ?: return
+                // Report in steps of 10 so a slow page does not flood the bridge.
+                val step = newProgress / 10 * 10
+                if (step == s.lastProgress) return
+                s.lastProgress = step
+                state(s) { it.put("loading", newProgress < 100); it.put("progress", newProgress) }
+            }
+
+            override fun onReceivedTitle(view: WebView, title: String?) {
+                surface()?.let { s -> state(s) }
+            }
+
+            override fun onCreateWindow(view: WebView, isDialog: Boolean, isUserGesture: Boolean, resultMsg: Message): Boolean {
+                // A new window is a new TAB in the page's one strip (deduped by the page), never a
+                // native window. Only a real tap may open one: scripted pop-ups are dropped.
+                if (!isUserGesture) return false
+                val transport = resultMsg.obj as? WebView.WebViewTransport ?: return false
+                val tmp = WebView(activity)
+                var handed = false
+                val hand = { u: String? ->
+                    if (!handed && !u.isNullOrEmpty() && u != "about:blank") {
+                        handed = true
+                        handToPage(u)
+                        tmp.post { try { tmp.destroy() } catch (_: Throwable) {} }
+                    }
+                }
+                tmp.webViewClient = object : WebViewClient() {
+                    override fun shouldOverrideUrlLoading(v: WebView, r: WebResourceRequest): Boolean { hand(r.url.toString()); return true }
+                    override fun onPageStarted(v: WebView, url: String?, favicon: Bitmap?) { v.stopLoading(); hand(url) }
+                }
+                transport.webView = tmp
+                resultMsg.sendToTarget()
+                return true
+            }
+
+            // Camera, microphone, location, file choosers: not offered on web tabs. The default
+            // implementations deny, and nothing here grants them.
+        }
+        return wv
+    }
+}
diff --git a/docs/TRIAGE-QUEUE.md b/docs/TRIAGE-QUEUE.md
index f9ff8c3..9144c5d 100644
--- a/docs/TRIAGE-QUEUE.md
+++ b/docs/TRIAGE-QUEUE.md
@@ -20,11 +20,12 @@ mean only that this work is not committed yet. Committing it is the repair.
 
 | # | Item | Class | Evidence now | Moves to done when |
 |---|------|-------|--------------|--------------------|
-| 1 | Install the APK that contains 81f08d7 and run `alpine status`, `alpine echo hi` | Alpine guest (signal 11, then execve denied) | SOURCE + static ELF analysis; upstream fix landed | the phone prints `alpine ready` and `hi`, transcript tee'd (DEVICE_RECORDED) |
-| 2 | If `echo hi` then exits 127: busybox absolute symlinks, try `--link2symlink` or copies | Alpine guest | hypothesis only | device transcript |
+| 1 | ~~Install the APK with the loader fix and run `alpine status` / `alpine echo hi`~~ DONE on device 2026-12-21 00:4x: `alpine status` = alpine ready, `alpine echo damn` printed `damn` exit 0 in guest | Alpine guest | **DEVICE_RAN** (operator-supplied TermKit transcript, SHA-256 130acb47…1435, kept in `proof/receipts/device-termkit-alpine-2026-12-21.txt`). Not DEVICE_RECORDED: not tee'd and pinned on the device at capture. The APK build/commit it came from is not identified in the transcript. | next: `alpine apk add` of a package, `alpine` exit-code and signal paths, a second run after reboot |
+| 2 | ~~busybox symlink fallback~~ not needed for `echo`; re-check with a real applet chain and `apk add` | Alpine guest | echo works (item 1) | device transcript of `alpine apk add` |
 | 3 | Compile every Kotlin edit (HomekeeperActivity.kt, selfRepackAssets, rewriteMany) | Compile | SOURCE only; no kotlinc here | CI build green (COMPILED) |
-| 4 | Iframe-blocked sites stay blank in the in-page browser; needs a native WebView in the window | Browser | known web-platform limit, not measured | design plus device run |
-| 5 | Favorites store does not exist (bookmarks only) | Browser | SOURCE | decide: add the store or drop the word |
+| 4 | Native web tabs: compile `WebSurfaces.kt` and the bridge additions, then run on the phone: a site that sets X-Frame-Options loads, back/forward/reload work, a menu over the page hides it | Browser | page half SANDBOX_RAN 45/45; Kotlin SOURCE (syntax-parsed, gated by `web_surface_gate.py`) | CI build green (COMPILED), then a device transcript |
+| 5 | Downloads, camera/microphone/location, file pickers and edge-swipe-back over a native page are not offered in web tabs | Browser | known limits | decide each, then device-test |
+| 5b | Favorites store does not exist (bookmarks only) | Browser | SOURCE | decide: add the store or drop the word |
 | 6 | Port `selfbuild --assets` to the new TermKit; refresh `test_selfbuild.js` | TermKit | patch hunk failed on the new page | sandbox test green |
 | 7 | `tools/test_alpine.js` (honest status, BLOCKED when not ready, exit-139 hint) | TermKit | none | sandbox test green |
 | 8 | Full `tools/ci.sh` to completion (times out at 1800 s upstream; each uploaded chat file needs a kb_index register entry) | Admission | never completed here | one clean run |
diff --git a/proof/receipts/device-termkit-alpine-2026-12-21.txt b/proof/receipts/device-termkit-alpine-2026-12-21.txt
new file mode 100644
index 0000000..e509d6c
--- /dev/null
+++ b/proof/receipts/device-termkit-alpine-2026-12-21.txt
@@ -0,0 +1,136 @@
+Darkith Forge / Omega · TermKit 3.1 (arm64-v8a · text selectable · right-click/hold for menu)
+No evidence is claimed here. Commands run in the Android shell through the bridge; type help.
+Ω ~ $ alpine status
+guest    : alpine ready
+exec     : graftAlpineExec present
+install  : graftAlpineAdd present
+note     : a command with no output is not proof it ran; use  alpine <cmd>; echo rc=$?
+Ω ~ $ alpine echo damn
+damn
+[exit 0 · guest]
+Ω ~ $ caps
+present  shellExecT
+present  fileList
+present  fileStat
+present  fileRead
+present  fileWrite
+present  netRun
+present  graftAlpineExec
+present  graftAlpineAdd
+present  graftAlpineStatus
+present  selfRepack
+present  installApkNative
+guest fallback: on  ·  timeout: 30s
+Ω ~ $ git doctor
+[git doctor — talking to GitHub; this tab waits until it finishes]
+token:   NOT set — public repos clone without one; push needs one (git token set <PAT>)
+network: online — GitHub reachable
+repo:    not inside a synced repo (git clone owner/repo)
+retry:   every command is safe to run again; a push that did not finish changes nothing on GitHub until the final branch update
+Ω ~ $ self repack
+[not an Android command → trying the Alpine guest]
+sh: self: not found
+[exit 127 · guest]
+Ω ~ $ selfbuild
+selfbuild: repacking /sdcard/Download/homekeeper.html (the screen pauses a few seconds)
+built    : /sdcard/Download/Homekeeper_self_1797785017075.apk  (page verified byte-identical inside)
+install  : OK: confirm prompt requested
+If Android reports a package conflict, the installed app was signed with a different key: uninstall it once (export your data first), then install /sdcard/Download/Homekeeper_self_1797785017075.apk
+Ω ~ $ toybox --long --help
+bin/[ usr/bin/acpi usr/bin/base64
+usr/bin/basename bin/blkdiscard
+bin/blkid sbin/blockdev
+usr/sbin/brctl usr/bin/cal
+bin/cat bin/chattr usr/bin/chcon
+bin/chgrp bin/chmod bin/chown
+usr/sbin/chroot usr/bin/chrt
+bin/cksum usr/bin/clear
+usr/bin/cmp usr/bin/comm
+bin/cp bin/cpio usr/bin/cut
+bin/date usr/bin/dd usr/sbin/devmem
+bin/df usr/bin/diff usr/bin/dirname
+bin/dmesg bin/dos2unix
+usr/bin/du bin/echo bin/egrep
+usr/bin/env usr/bin/expand
+usr/bin/expr usr/bin/fallocate
+bin/false bin/fgrep usr/bin/file
+usr/bin/find usr/bin/flock
+usr/bin/fmt usr/bin/free
+sbin/freeramdisk usr/sbin/fsfreeze
+bin/fsync usr/bin/getconf
+usr/sbin/getenforce usr/bin/getfattr
+usr/bin/getopt usr/bin/gpiodetect
+usr/bin/gpiofind usr/bin/gpioget
+usr/bin/gpioinfo usr/bin/gpioset
+bin/grep usr/bin/groups
+usr/bin/gunzip usr/bin/gzip
+usr/bin/head bin/help bin/hostname
+sbin/hwclock usr/sbin/i2cdetect
+usr/sbin/i2cdump usr/sbin/i2cget
+usr/sbin/i2cset usr/sbin/i2ctransfer
+usr/bin/iconv usr/bin/id
+sbin/ifconfig usr/bin/inotifyd
+sbin/insmod usr/bin/install
+usr/bin/ionice usr/bin/iorenice
+usr/bin/iotop bin/kill
+usr/bin/killall bin/ln
+usr/sbin/load_policy usr/sbin/log
+usr/bin/logger usr/bin/logname
+sbin/losetup bin/ls bin/lsattr
+sbin/lsmod usr/bin/lsof
+usr/bin/lspci usr/bin/lsusb
+usr/bin/makedevs usr/bin/md5sum
+usr/bin/memeater usr/bin/microcom
+bin/mkdir usr/bin/mkfifo
+bin/mknod sbin/mkswap bin/mktemp
+sbin/modinfo sbin/modprobe
+usr/bin/more bin/mount
+bin/mountpoint bin/mv usr/bin/nbd-client
+usr/bin/nc bin/netcat bin/netstat
+bin/nice usr/bin/nl usr/bin/nohup
+usr/bin/nproc usr/bin/nsenter
+usr/bin/od sbin/partprobe
+usr/bin/paste usr/bin/patch
+usr/bin/pgrep bin/pidof
+usr/bin/ping usr/bin/ping6
+sbin/pivot_root usr/bin/pkill
+usr/bin/pmap bin/printenv
+usr/bin/printf usr/bin/prlimit
+bin/ps bin/pwd usr/bin/pwdx
+usr/bin/readelf usr/bin/readlink
+usr/bin/realpath usr/bin/renice
+usr/sbin/restorecon usr/bin/rev
+usr/sbin/rfkill bin/rm
+bin/rmdir sbin/rmmod usr/bin/rtcwake
+usr/sbin/runcon bin/sed
+usr/sbin/sendevent usr/bin/seq
+usr/sbin/setenforce usr/bin/setfattr
+usr/bin/setsid usr/bin/sha1sum
+usr/bin/sha224sum usr/bin/sha256sum
+usr/bin/sha384sum usr/bin/sha512sum
+bin/sleep usr/bin/sort
+usr/bin/split bin/stat
+usr/bin/strings bin/stty
+sbin/swapoff sbin/swapon
+bin/sync sbin/sysctl usr/bin/tac
+usr/bin/tail usr/bin/tar
+usr/bin/taskset usr/bin/tee
+usr/bin/test usr/bin/time
+usr/bin/timeout usr/bin/top
+bin/touch usr/bin/tr usr/bin/traceroute
+usr/bin/traceroute6 bin/true
+usr/bin/truncate usr/bin/tty
+usr/bin/tunctl usr/bin/uclampset
+usr/bin/ulimit bin/umount
+bin/uname usr/bin/uniq
+bin/unix2dos usr/bin/unlink
+usr/bin/unshare usr/bin/uptime
+bin/usleep usr/bin/uudecode
+usr/bin/uuencode usr/bin/uuidgen
+sbin/vconfig usr/bin/vi
+bin/vmstat usr/bin/watch
+usr/bin/wc usr/bin/which
+usr/bin/whoami usr/bin/xargs
+usr/bin/xxd usr/bin/yes
+usr/bin/zcat 
+[exit 0]
\ No newline at end of file
diff --git a/tools/ci.sh b/tools/ci.sh
index 6f7b797..6ec9092 100644
--- a/tools/ci.sh
+++ b/tools/ci.sh
@@ -717,6 +717,15 @@ fi
     fi
   fi
 
+  # Native web tabs, page half: placeholder rect, occlusion hides the surface, sphere clearance, in-place address bar.
+  if have node && [ -f tools/test_web_surfaces.js ]; then
+    if node -e 'require("playwright")' >/dev/null 2>&1; then
+      run "native web surfaces (page half: bounds, occlusion, chrome, caps, old-APK fallback)" node tools/test_web_surfaces.js
+    else
+      echo "SKIP: playwright not installed - web surface test NOT run"
+    fi
+  fi
+
   # TermKit selfbuild: the in-app upgrade path that replaces Termux for page changes. --assets reaches
   # selfRepackAssets, a bridge ERROR is BLOCKED and never installs, an old APK says so instead of
   # falling through to the Android shell.
@@ -768,6 +777,11 @@ fi
   if [ -f tools/private_addr_gate.py ]; then
     run "private-address gate (no loopback/CGNAT leak)" python3 tools/private_addr_gate.py
   fi
+  # Native web tabs render REMOTE content in a WebView: no bridge, no file access, private addresses refused.
+  if [ -f tools/web_surface_gate.py ]; then
+    run "web surface gate selftest (a bridged WebView must be refused)" python3 tools/web_surface_gate.py --selftest
+    run "web surface gate (remote content gets no bridge, no files, no LAN)" python3 tools/web_surface_gate.py
+  fi
   if [ -f tools/alpine_loader_gate.py ]; then
     run "alpine loader gate (PROOT_LOADER is a real shipped loader, never proot itself)" python3 tools/alpine_loader_gate.py
   fi
diff --git a/tools/lib/fakesurface.js b/tools/lib/fakesurface.js
new file mode 100644
index 0000000..ed911d1
--- /dev/null
+++ b/tools/lib/fakesurface.js
@@ -0,0 +1,19 @@
+// Fake of the web-surface half of HomekeeperBridge.kt (WebSurfaces.kt). Records every call and
+// applies the SAME argument validation the Kotlin bridge does, so a page bug that would be
+// refused on the phone is refused here too. Append AFTER fakebridge.js.
+window.__surf = { calls: [], open: {}, bounds: {}, failOpen: null };
+(function () {
+  const d = window.darkith, S = window.__surf;
+  const validId = (id) => typeof id === "string" && /^tab_[0-9]+$/.test(id) && id.length >= 5 && id.length <= 24;
+  const refusal = (u) => { u = String(u || "").trim(); if (!u) return "empty url"; if (!/^https?:\/\//i.test(u)) return "not an http(s) url";
+    const m = /^https?:\/\/([^\/?#:]+)/i.exec(u); if (!m) return "cannot determine host";
+    if (/^(localhost|127\.|10\.|192\.168\.|169\.254\.)/i.test(m[1])) return "refused: private address " + m[1]; return null; };
+  const rec = (m, a) => S.calls.push([m].concat(a));
+  d.webSurfaceOpen = (id, url) => { rec("webSurfaceOpen", [id, url]); if (!validId(id)) return "ERROR: bad tab id"; const r = refusal(url); if (r) return "ERROR: " + r;
+    if (S.failOpen) return S.failOpen; S.open[id] = url; return "OK"; };
+  d.webSurfaceGoto = (id, url) => { rec("webSurfaceGoto", [id, url]); if (!validId(id)) return "ERROR: bad tab id"; const r = refusal(url); if (r) return "ERROR: " + r; S.open[id] = url; return "OK"; };
+  d.webSurfaceBounds = (id, x, y, w, h, v) => { rec("webSurfaceBounds", [id, x, y, w, h, v]); if (!validId(id)) return "ERROR: bad tab id";
+    if ([x, y, w, h].some(n => typeof n !== "number" || isNaN(n))) return "ERROR: bad rectangle"; S.bounds[id] = { x, y, w, h, v }; return "OK"; };
+  d.webSurfaceNav = (id, a) => { rec("webSurfaceNav", [id, a]); if (!validId(id)) return "ERROR: bad tab id"; if (!["back", "forward", "reload", "stop"].includes(a)) return "ERROR: unknown action"; return "OK"; };
+  d.webSurfaceClose = (id) => { rec("webSurfaceClose", [id]); if (!validId(id)) return "ERROR: bad tab id"; delete S.open[id]; delete S.bounds[id]; return "OK"; };
+})();
diff --git a/tools/test_web_surfaces.js b/tools/test_web_surfaces.js
new file mode 100644
index 0000000..d42142b
--- /dev/null
+++ b/tools/test_web_surfaces.js
@@ -0,0 +1,163 @@
+// Native web surfaces, page half: a web tab is an empty rectangle the app paints a WebView over.
+// Real Chromium + fake bridge (tools/lib/fakesurface.js). Run: node tools/test_web_surfaces.js [homekeeper.html]
+// Evidence word on pass: SANDBOX_RAN. The Kotlin half (WebSurfaces.kt) is SOURCE only; nothing here is DEVICE_RAN.
+"use strict";
+const { chromium } = require("playwright"); const fs = require("fs"), path = require("path");
+const FAKE = fs.readFileSync(path.join(__dirname, "lib", "fakebridge.js"), "utf8");
+const SURF = fs.readFileSync(path.join(__dirname, "lib", "fakesurface.js"), "utf8");
+const PAGE = process.argv[2] || path.join(__dirname, "..", "app", "src", "main", "assets", "homekeeper.html");
+let pass = 0, fail = 0;
+const ck = (n, o, d) => { o ? pass++ : fail++; console.log((o ? "PASS " : "FAIL ") + n + (o ? "" : " :: " + d)); };
+async function boot(b, withSurface) {
+  const pg = await b.newPage({ viewport: { width: 390, height: 800 } }); pg.errs = [];
+  pg.on("pageerror", e => pg.errs.push(String(e)));
+  await pg.addInitScript(FAKE); if (withSurface) await pg.addInitScript(SURF);
+  await pg.route(/^https?:\/\//, r => r.abort());
+  await pg.goto("file://" + PAGE); await pg.waitForTimeout(1500); return pg;
+}
+(async () => {
+  const b = await chromium.launch();
+  const pg = await boot(b, true);
+  const S = () => pg.evaluate(() => JSON.parse(JSON.stringify(window.__surf)));
+  const settle = () => pg.waitForTimeout(320);
+  const webTab = () => pg.evaluate(() => { const t = App.tabs.find(x => x.isUrl && !/android_asset/.test(x.uri)); return t ? { id: t.id, native: !!t.native, key: t.key, cur: t.cur } : null; });
+
+  // 1. one open call, canonical URL, a placeholder not an iframe
+  const r1 = await pg.evaluate(() => DK.openWeb("https://Example.com"));
+  // The viewer slides in first; the surface is (correctly) withheld until that animation ends.
+  await pg.waitForFunction(() => Object.values(window.__surf.bounds).some(b => b.v === true), null, { timeout: 4000 }).catch(() => {});
+  await settle();
+  let s = await S(), t = await webTab();
+  ck("openWeb succeeds and creates a native web tab", r1.ok && t && t.native, JSON.stringify([r1, t]));
+  ck("exactly one webSurfaceOpen call, with a page-minted tab id", s.calls.filter(c => c[0] === "webSurfaceOpen").length === 1 && /^tab_\d+$/.test(s.calls.find(c => c[0] === "webSurfaceOpen")[1]), JSON.stringify(s.calls.filter(c => c[0] === "webSurfaceOpen")));
+  const dom = await pg.evaluate(() => ({ ifr: document.querySelectorAll("#viewer-frames iframe").length, ph: document.querySelectorAll("#viewer-frames .wsurf").length, shown: document.querySelectorAll("#viewer-frames .wsurf.show").length }));
+  ck("the tab body is an empty placeholder: no iframe for the site", dom.ph === 1 && dom.shown === 1 && !(await pg.evaluate(() => [...document.querySelectorAll("#viewer-frames iframe")].some(f => /example\.com/.test(f.src || "")))), JSON.stringify(dom));
+
+  // 2. many spellings of the same page: still one surface
+  await pg.evaluate(() => { DK.openWeb("https://example.com/"); DK.openWeb("HTTPS://EXAMPLE.COM:443/#x"); App.resolve("https://example.com"); });
+  await settle(); s = await S();
+  ck("every spelling of the page reuses the one surface (still 1 open call)", s.calls.filter(c => c[0] === "webSurfaceOpen").length === 1, JSON.stringify(s.calls.filter(c => c[0] === "webSurfaceOpen")));
+
+  // 3. bounds equal the placeholder rectangle and the surface is visible
+  const geo = await pg.evaluate(() => { const r = document.querySelector("#viewer-frames .wsurf.show").getBoundingClientRect(); return { x: r.left, y: r.top, w: r.width, h: r.height }; });
+  const bd = s.bounds[t.id];
+  ck("surface is shown at exactly the placeholder's rectangle", bd && bd.v === true && Math.abs(bd.x - geo.x) < 1 && Math.abs(bd.y - geo.y) < 1 && Math.abs(bd.w - geo.w) < 1 && Math.abs(bd.h - geo.h) < 1, JSON.stringify([bd, geo]));
+  ck("the rectangle sits below the tab strip and address bar (not over the page chrome)", bd && bd.y > 120, JSON.stringify(bd));
+
+  // 4. overlays hide the surface; closing them brings it back
+  const hid = async () => { await settle(); const q = await S(); return q.bounds[t.id] && q.bounds[t.id].v === false || !q.bounds[t.id]; };
+  const vis = async () => { await settle(); const q = await S(); return !!q.bounds[t.id] && q.bounds[t.id].v === true; };
+  await pg.evaluate(() => UI.toast("hello over the browser")); ck("a toast hides the surface", await hid(), "still visible");
+  await pg.waitForTimeout(2600); ck("and it returns when the toast is gone", await vis(), "stayed hidden");
+  // The omni sphere is draggable and must stay reachable: the surface shrinks around it instead of vanishing.
+  await pg.evaluate(() => { document.documentElement.style.setProperty("--sphere-x", "195px"); document.documentElement.style.setProperty("--sphere-y", "450px"); });
+  await settle(); s = await S();
+  const sph = await pg.evaluate(() => { const r = document.getElementById("sphere-wrap").getBoundingClientRect(); return { l: r.left, t: r.top, r: r.right, b: r.bottom }; });
+  const bb = s.bounds[t.id], full = geo.w * geo.h;
+  const hit = bb && !(bb.x + bb.w <= sph.l || bb.x >= sph.r || bb.y + bb.h <= sph.t || bb.y >= sph.b);
+  ck("a sphere dragged onto the page does not get buried: the surface shrinks clear of it", bb && bb.v === true && !hit && bb.w * bb.h >= 0.4 * full, JSON.stringify([bb, sph]));
+  await pg.evaluate(() => { document.documentElement.style.removeProperty("--sphere-x"); document.documentElement.style.removeProperty("--sphere-y"); });
+  await settle(); s = await S();
+  ck("moving the sphere away restores the full rectangle", Math.abs(s.bounds[t.id].w - geo.w) < 1 && Math.abs(s.bounds[t.id].h - geo.h) < 1, JSON.stringify(s.bounds[t.id]));
+  await pg.evaluate(() => App.toggleVault(true)); ck("the task vault hides the surface", await hid(), "still visible");
+  await pg.evaluate(() => App.toggleVault(false)); ck("closing the vault brings it back", await vis(), "stayed hidden");
+  await pg.evaluate(() => { const d = document.createElement("div"); d.id = "probe-ov"; d.style.cssText = "position:fixed;left:150px;top:420px;width:60px;height:44px;z-index:9999;background:red"; document.body.appendChild(d); });
+  ck("an unregistered small overlay hides it too (generic occlusion test)", await hid(), "still visible");
+  await pg.evaluate(() => document.getElementById("probe-ov").remove()); ck("removing it brings the surface back", await vis(), "stayed hidden");
+
+  // 5. minimize / chip, and switching to Home
+  await pg.evaluate(() => App.minimizeViewer()); ck("minimising the browser hides the surface at once", await hid(), "still visible");
+  await pg.evaluate(() => document.querySelector("[data-act=browser-show]").click()); ck("the Browser chip brings it back", await vis(), "stayed hidden");
+  await pg.evaluate(() => App.openHome()); ck("the Home launcher tab hides the surface", await hid(), "still visible");
+  await pg.evaluate(id => App.showTab(id), t.id); ck("switching back to the page shows it again", await vis(), "stayed hidden");
+
+  // 6. events: title, history, progress, blocked, download
+  await pg.evaluate(id => DK.surface.event({ id, url: "https://example.com/next", title: "Next <b>page</b>", back: true, forward: false, loading: true, progress: 40 }), t.id);
+  const ui = await pg.evaluate(() => ({ back: !document.getElementById("web-back").disabled, fwd: !document.getElementById("web-fwd").disabled,
+    addr: document.getElementById("viewer-addr").value, prog: document.querySelector("#viewer-prog i").style.width, strip: document.querySelector("#viewer-tabs .vtab.on .t").textContent,
+    rl: document.getElementById("web-rl").getAttribute("aria-label"), bold: document.querySelectorAll("#viewer-tabs b, #viewer-title b").length }));
+  ck("events update back/forward, address, progress and tab title", ui.back && !ui.fwd && ui.addr === "https://example.com/next" && ui.prog === "40%" && ui.strip === "Next <b>page</b>", JSON.stringify(ui));
+  ck("a loading page turns reload into stop", ui.rl === "Stop", ui.rl);
+  ck("page-controlled titles are text, never markup", ui.bold === 0, String(ui.bold));
+  await pg.evaluate(id => DK.surface.event({ id, loading: false, progress: 100 }), t.id);
+  ck("finished loading hides the progress line", await pg.evaluate(() => getComputedStyle(document.getElementById("viewer-prog")).display === "none"), "still shown");
+  await pg.evaluate(id => DK.surface.event({ id, blocked: "refused: private address 192.168.1.1" }), t.id);
+  ck("a blocked navigation is reported to the person", await pg.evaluate(() => /Blocked: refused: private/.test(document.getElementById("toast").textContent)), "no toast");
+  await pg.evaluate(() => DK.surface.event({ id: "tab_999999", title: "x", blocked: "x" })); await pg.evaluate(() => DK.surface.event(null)); await pg.evaluate(() => DK.surface.event({ id: 5 }));
+  ck("events for unknown ids or malformed events are ignored", pg.errs.length === 0, pg.errs.join("|"));
+
+  // 7. controls steer the native surface
+  await pg.evaluate(() => document.getElementById("web-back").click());
+  await pg.evaluate(() => { App.curTab().fwd = true; App.updateNav(); document.getElementById("web-fwd").click(); document.getElementById("web-rl").click(); });
+  s = await S(); const navs = s.calls.filter(c => c[0] === "webSurfaceNav").map(c => c[2]);
+  ck("back, forward and reload reach the native surface for this tab", JSON.stringify(navs) === JSON.stringify(["back", "forward", "reload"]), JSON.stringify(navs));
+  ck("hardware back goes back in the page before it minimises the browser", await pg.evaluate(() => { const t = App.curTab(); t.back = true; const before = document.getElementById("viewer").classList.contains("on"); const r = App.back(); return r === true && before && document.getElementById("viewer").classList.contains("on"); }), "browser closed instead of going back");
+  s = await S(); ck("…and sent a back to the surface", s.calls.filter(c => c[0] === "webSurfaceNav" && c[2] === "back").length === 2, JSON.stringify(s.calls.filter(c => c[0] === "webSurfaceNav")));
+  await pg.evaluate(() => { App.curTab().back = false; App.back(); }); await settle();
+  ck("with no history left, back minimises the browser", await pg.evaluate(() => !document.getElementById("viewer").classList.contains("on") || document.getElementById("viewer")._min === true), "still open");
+  await pg.evaluate(() => document.querySelector("[data-act=browser-show]").click()); await settle();
+
+  // 8. address bar navigates in place, and never creates a duplicate page
+  await pg.evaluate(() => { const a = document.getElementById("viewer-addr"); a.value = "example.org/docs"; App.viewerGo(a.value); });
+  s = await S(); const g = s.calls.filter(c => c[0] === "webSurfaceGoto");
+  ck("typing an address navigates THIS tab in place (goto, not a new surface)", g.length === 1 && g[0][1] === t.id && g[0][2] === "https://example.org/docs" && s.calls.filter(c => c[0] === "webSurfaceOpen").length === 1, JSON.stringify(g));
+  ck("the tab's identity follows the page it now shows", (await webTab()).key === "https://example.org/docs", JSON.stringify(await webTab()));
+  await pg.evaluate(() => DK.openWeb("https://news.example.net/"));
+  await settle(); const t2 = await pg.evaluate(() => App.curTab().id);
+  await pg.evaluate(() => { App.viewerGo("https://example.org/docs"); }); await settle();
+  ck("typing an address another tab already shows focuses that tab (no duplicate)", await pg.evaluate(id => App.curTab().id === id, t.id) && (await S()).calls.filter(c => c[0] === "webSurfaceGoto").length === 1, "navigated instead of focusing");
+  await pg.evaluate(() => DK.openWeb("HTTPS://EXAMPLE.org:443/docs")); await settle();
+  ck("opening the page a tab navigated TO reuses that tab", await pg.evaluate(() => App.tabs.filter(x => x.native).length === 2), String(await pg.evaluate(() => App.tabs.filter(x => x.native).length)));
+  s = await S(); const before = s.calls.length;
+  await pg.evaluate(() => { const a = document.getElementById("viewer-addr"); App.showTab(App.tabs.find(x => x.native).id); App.viewerGo("http://192.168.1.1/admin"); App.viewerGo("javascript:alert(1)"); App.viewerGo("http://127.0.0.1:8080"); });
+  s = await S(); ck("private and hostile addresses typed into the bar are refused before any native call", s.calls.slice(before).every(c => c[0] !== "webSurfaceGoto" && c[0] !== "webSurfaceOpen"), JSON.stringify(s.calls.slice(before)));
+
+  // 9. close and suspend release the native view
+  const toClose = await pg.evaluate(() => App.curTab().id);
+  await pg.evaluate(id => App.closeTab(id), toClose); s = await S();
+  ck("closing a tab closes its native surface", s.calls.some(c => c[0] === "webSurfaceClose" && c[1] === toClose), JSON.stringify(s.calls.filter(c => c[0] === "webSurfaceClose")));
+  const live = await pg.evaluate(() => App.tabs.find(x => x.native && !x.bin).id);
+  const liveUrl = await pg.evaluate(id => App.tabs.find(x => x.id === id).cur, live);
+  await pg.evaluate(id => App.yieldTab(id), live); s = await S();
+  ck("suspending a tab (autophagic yield) closes its native surface", s.calls.some(c => c[0] === "webSurfaceClose" && c[1] === live) && !s.open[live], JSON.stringify(s.open));
+  await pg.evaluate(id => App.resurrect(id), live); await settle(); s = await S();
+  ck("resurrecting reopens it at the page it had reached", !!liveUrl && s.open[live] === liveUrl, JSON.stringify([liveUrl, s.open]));
+
+  // 10. the cap: never more than 6 live native tabs
+  for (let i = 0; i < 9; i++) await pg.evaluate(i => DK.openWeb("https://site" + i + ".example.com/"), i);
+  await settle();
+  ck("never more than 6 native web tabs alive at once", (await pg.evaluate(() => App.tabs.filter(x => x.native && !x.bin).length)) <= 6, String(await pg.evaluate(() => App.tabs.filter(x => x.native && !x.bin).length)));
+  s = await S(); ck("native side agrees: at most 6 open surfaces", Object.keys(s.open).length <= 6, JSON.stringify(Object.keys(s.open)));
+
+  // 11. app windows are untouched: asset apps never get a native surface
+  const before2 = (await S()).calls.filter(c => c[0] === "webSurfaceOpen").length;
+  await pg.evaluate(() => App.resolve("aegis://asset/darkith-omega-files.html")); await settle();
+  ck("webapps keep opening as floating windows with no native surface", (await S()).calls.filter(c => c[0] === "webSurfaceOpen").length === before2, "asset app was sent to the native browser");
+  ck("page errors", pg.errs.length === 0, pg.errs.join(" | "));
+  await pg.close();
+
+  // 12. refusal from the native side is never turned into an iframe
+  const pr = await boot(b, true);
+  await pr.evaluate(() => { window.__surf.failOpen = "ERROR: refused: private address x"; DK.openWeb("https://example.com/"); });
+  await pr.waitForTimeout(300);
+  ck("a native refusal opens nothing and mounts no iframe for the site", await pr.evaluate(() => !document.querySelector("#viewer-frames iframe[src*='example.com']")), "iframe mounted");
+  await pr.close();
+  // 13. other native failure falls back to the frame, and says so
+  const pf = await boot(b, true);
+  await pf.evaluate(() => { window.__surf.failOpen = "ERROR: too many open web tabs (6); close one"; DK.openWeb("https://example.com/"); });
+  await pf.waitForTimeout(300);
+  ck("a non-refusal native failure falls back to the iframe path", await pf.evaluate(() => !!document.querySelector("#viewer-frames iframe[src*='example.com']")), "no fallback");
+  await pf.close();
+
+  // 14. an APK without the surface methods keeps the frame path (the page works against an old build)
+  const po = await boot(b, false);
+  await po.evaluate(() => DK.openWeb("https://example.com/")); await po.waitForTimeout(300);
+  const old = await po.evaluate(() => ({ ifr: !!document.querySelector("#viewer-frames iframe[src*='example.com']"), nav: getComputedStyle(document.getElementById("viewer-nav")).display, note: getComputedStyle(document.getElementById("viewer-note")).display, errs: 0 }));
+  ck("without native surfaces the frame path and the frame note are unchanged", old.ifr && old.note === "block", JSON.stringify(old));
+  ck("the address bar still shows for frame tabs", old.nav === "flex", old.nav);
+  ck("old-APK page errors", po.errs.length === 0, po.errs.join(" | "));
+  await po.close();
+  await b.close();
+  console.log("\n" + pass + " passed, " + fail + " failed  [SANDBOX_RAN · Chromium + fake surface bridge · Kotlin half is SOURCE · not DEVICE_RAN]");
+  process.exit(fail ? 1 : 0);
+})();
diff --git a/tools/web_surface_gate.py b/tools/web_surface_gate.py
new file mode 100644
index 0000000..e99de2e
--- /dev/null
+++ b/tools/web_surface_gate.py
@@ -0,0 +1,161 @@
+#!/usr/bin/env python3
+"""web_surface_gate.py - the native web-tab renderer may draw pages, and may do nothing else.
+
+WebSurfaces.kt puts REMOTE web content in a WebView. The shell's bridge (window.darkith) can read
+and write the phone's files, so the whole safety of the browser rests on a few properties that a
+careless edit would break silently. This gate reads the bytes and fails closed on any of them:
+
+  S1  no addJavascriptInterface anywhere in WebSurfaces.kt (remote content gets no bridge, ever)
+  S2  file/content access off, universal file access off, mixed content NEVER_ALLOW
+  S3  main-frame navigation AND every subresource request go through the private-address guard
+  S4  new windows need a user gesture and are handed to the page (one tab strip), never opened natively
+  S5  WebSurfaces.kt builds no address bar or toolbar (no EditText, no LinearLayout chrome)
+  S6  every webSurface* bridge method validates the tab id; open/goto also validate the URL
+  S7  the page, the bridge and the fake used by the tests agree on the same method names
+  S8  the private-host algorithm, mirrored here, refuses what it must and allows what it must
+  S9  no other file creates a WebView for remote content (only HomekeeperActivity's shell + MainActivity)
+
+Evidence word on pass: SOURCE (the Kotlin is read, not compiled or run). S8 runs a Python MIRROR of the
+Kotlin algorithm, not the Kotlin. Nothing here is DEVICE_RAN.
+Usage: python3 tools/web_surface_gate.py [--selftest]
+"""
+import pathlib, re, sys
+
+ROOT = pathlib.Path(__file__).resolve().parent.parent
+J = ROOT / "app/src/main/java/com/darkith/transliaison"
+fails = []
+
+
+def check(name, ok, detail=""):
+    print(("PASS  " if ok else "FAIL  ") + name + ("" if ok else "  :: " + detail))
+    if not ok:
+        fails.append(name)
+
+
+def code_only(kt):
+    kt = re.sub(r"/\*.*?\*/", "", kt, flags=re.S)
+    return re.sub(r"//[^\n]*", "", kt)
+
+
+# -- S8 mirror of SurfaceGuard.isPrivateHost (kept line-for-line with the Kotlin) --
+def inet_aton(h):
+    nums = []
+    for p in h.split("."):
+        try:
+            n = int(p[2:], 16) if p.startswith("0x") else (int(p, 8) if len(p) > 1 and p.startswith("0") else int(p, 10))
+        except ValueError:
+            return None
+        if n < 0:
+            return None
+        nums.append(n)
+    k = len(nums)
+    if any(n > 255 for n in nums[:-1]) or nums[-1] >= 1 << (8 * (5 - k)):
+        return None
+    v = 0
+    for i in range(k - 1):
+        v |= nums[i] << (8 * (3 - i))
+    return v | nums[-1]
+
+
+def private_v4(v):
+    a, b, c = (v >> 24) & 255, (v >> 16) & 255, (v >> 8) & 255
+    return (a in (0, 10, 127)) or (a == 100 and 64 <= b <= 127) or (a == 169 and b == 254) or \
+           (a == 172 and 16 <= b <= 31) or (a == 192 and b == 0 and c == 0) or (a == 192 and b == 168) or \
+           (a == 198 and b in (18, 19)) or a >= 224
+
+
+SUFFIX = (".local", ".internal", ".lan", ".home.arpa", ".localdomain", ".intranet", ".corp")
+
+
+def private_host(raw):
+    h = raw.strip().lower()
+    if h.startswith("[") and h.endswith("]"):
+        h = h[1:-1]
+    h = h.rstrip(".")
+    if not h:
+        return True
+    if ":" in h:
+        return True
+    if h == "localhost" or h.endswith(".localhost") or any(h.endswith(s) for s in SUFFIX):
+        return True
+    labels = h.split(".")
+    numeric = 0 < len(labels) <= 4 and all(l and (l.isdigit() or (l.startswith("0x") and len(l) > 2 and all(c in "0123456789abcdef" for c in l[2:]))) for l in labels)
+    if numeric:
+        v = inet_aton(h)
+        return True if v is None else private_v4(v)
+    return False
+
+
+def main():
+    ws = (J / "WebSurfaces.kt").read_text(encoding="utf-8")
+    wsc = code_only(ws)
+    br = code_only((J / "HomekeeperBridge.kt").read_text(encoding="utf-8"))
+    act = code_only((J / "HomekeeperActivity.kt").read_text(encoding="utf-8"))
+    page = (ROOT / "app/src/main/assets/homekeeper.html").read_text(encoding="utf-8", errors="replace")
+    fake = (ROOT / "tools/lib/fakesurface.js").read_text(encoding="utf-8")
+
+    check("S1 no addJavascriptInterface in WebSurfaces.kt", "addJavascriptInterface" not in wsc, "remote content would get a bridge")
+    check("S2 allowFileAccess false", re.search(r"allowFileAccess\s*=\s*false", wsc) is not None and not re.search(r"allowFileAccess\s*=\s*true", wsc))
+    check("S2 allowContentAccess false", re.search(r"allowContentAccess\s*=\s*false", wsc) is not None)
+    check("S2 file-URL universal access off", re.search(r"allowUniversalAccessFromFileURLs\s*=\s*false", wsc) is not None and re.search(r"allowFileAccessFromFileURLs\s*=\s*false", wsc) is not None)
+    check("S2 mixed content never allowed", "MIXED_CONTENT_NEVER_ALLOW" in wsc)
+    check("S3 shouldOverrideUrlLoading uses SurfaceGuard.refusal", re.search(r"shouldOverrideUrlLoading[\s\S]{0,400}SurfaceGuard\.refusal", wsc) is not None)
+    check("S3 shouldInterceptRequest blocks private hosts for every request", re.search(r"shouldInterceptRequest[\s\S]{0,700}SurfaceGuard\.isPrivateHost", wsc) is not None and "403" in wsc)
+    check("S4 new windows need a user gesture", re.search(r"onCreateWindow[\s\S]{0,300}if\s*\(!isUserGesture\)\s*return false", wsc) is not None)
+    check("S4 new windows go to the page's one tab strip", "DK.openWeb" in wsc)
+    check("S5 no address bar or toolbar built natively", not re.search(r"\bEditText\b|\bLinearLayout\b|\bProgressBar\b|\bToolbar\b", wsc))
+    methods = re.findall(r"fun (webSurface\w+)\(([^)]*)\)", br)
+    check("S6 the bridge exposes exactly the five surface methods", sorted(m for m, _ in methods) == ["webSurfaceBounds", "webSurfaceClose", "webSurfaceGoto", "webSurfaceNav", "webSurfaceOpen"], str([m for m, _ in methods]))
+    for m, _ in methods:
+        body = re.search(r"fun " + m + r"\([^)]*\)[\s\S]*?(?=@JavascriptInterface|\Z)", br).group(0)[:900]
+        check("S6 " + m + " validates the tab id", "SurfaceGuard.validId" in body, "no id validation")
+        if m in ("webSurfaceOpen", "webSurfaceGoto"):
+            check("S6 " + m + " validates the URL", "SurfaceGuard.refusal" in body, "no URL validation")
+    names = {m for m, _ in methods}
+    pg_names = set(re.findall(r"call\('(webSurface\w+)'", page))
+    fk_names = set(re.findall(r"d\.(webSurface\w+)\s*=", fake))
+    check("S7 every method the page calls exists in the bridge and in the test fake", pg_names <= names and pg_names <= fk_names and names <= fk_names, str((pg_names, names, fk_names)))
+    check("S7 the activity cleans up and forwards lifecycle", "surfaces.closeAll()" in act and "pauseAll" in act and "resumeAll" in act)
+    others = [p.name for p in J.glob("*.kt") if p.name not in ("WebSurfaces.kt", "HomekeeperActivity.kt", "MainActivity.kt", "DarkithBridge.kt") and re.search(r"\bWebView\(", code_only(p.read_text(encoding="utf-8")))]
+    check("S9 no other file creates a WebView", not others, str(others))
+
+    vec_private = ["localhost", "a.localhost", "127.0.0.1", "127.1", "0x7f.0.0.1", "2130706433", "017700000001", "10.0.0.5", "172.16.0.1", "172.31.255.255", "192.168.1.1",
+                   "169.254.169.254", "100.64.0.1", "0.0.0.0", "224.0.0.1", "[::1]", "[fe80::1]", "::ffff:127.0.0.1", "printer.local", "nas.lan", "intranet.corp", "router.home.arpa", "256.1.1.1", "10.0x0.1"]
+    vec_public = ["example.com", "news.ycombinator.com", "8.8.8.8", "172.32.0.1", "172.15.255.255", "192.169.0.1", "100.63.255.255", "100.128.0.1", "1.1.1.1", "198.20.0.1", "localhost.example.com", "my-local.org", "xn--e1afmkfd.xn--p1ai"]
+    bad = [h for h in vec_private if not private_host(h)] + [h for h in vec_public if private_host(h)]
+    check("S8 private-host mirror: %d must-refuse and %d must-allow vectors" % (len(vec_private), len(vec_public)), not bad, str(bad))
+    # The mirror only proves the ALGORITHM; this proves the Kotlin still carries the same constants.
+    for const in ['".local"', '".internal"', '".lan"', '".home.arpa"', '".localdomain"', '"localhost"', "a == 169L && b == 254L", "a == 192L && b == 168L", "b in 64L..127L", "b in 16L..31L", "a >= 224L"]:
+        check("S8 Kotlin still carries " + const, const in ws, "constant drifted from the mirror")
+    print("\nWEB SURFACE GATE: " + ("FAIL (%d)" % len(fails) if fails else "PASS") + "  [SOURCE evidence; the Kotlin is not compiled or run here; not DEVICE_RAN]")
+    return 1 if fails else 0
+
+
+def selftest():
+    """The gate must be able to fail: feed it a bridged WebView and a missing id check."""
+    global ROOT, J
+    import tempfile, shutil
+    tmp = pathlib.Path(tempfile.mkdtemp(prefix="wsg-"))
+    try:
+        for rel in ("app/src/main/java/com/darkith/transliaison", "app/src/main/assets", "tools/lib"):
+            (tmp / rel).mkdir(parents=True)
+        src = ROOT
+        for rel in ("app/src/main/java/com/darkith/transliaison/WebSurfaces.kt", "app/src/main/java/com/darkith/transliaison/HomekeeperBridge.kt",
+                    "app/src/main/java/com/darkith/transliaison/HomekeeperActivity.kt", "app/src/main/assets/homekeeper.html", "tools/lib/fakesurface.js"):
+            shutil.copy(src / rel, tmp / rel)
+        k = tmp / "app/src/main/java/com/darkith/transliaison/WebSurfaces.kt"
+        k.write_text(k.read_text(encoding="utf-8").replace("// No addJavascriptInterface here. Ever. See the class comment.", "wv.addJavascriptInterface(Object(), \"darkith\")"), encoding="utf-8")
+        ROOT, J = tmp, tmp / "app/src/main/java/com/darkith/transliaison"
+        import io, contextlib
+        buf = io.StringIO()
+        with contextlib.redirect_stdout(buf):
+            rc = main()
+        ok = rc == 1 and "S1 no addJavascriptInterface" in "\n".join(l for l in buf.getvalue().splitlines() if l.startswith("FAIL"))
+        print("selftest: a bridged WebView is %s" % ("REFUSED (gate can fail)" if ok else "NOT CAUGHT"))
+        return 0 if ok else 1
+    finally:
+        shutil.rmtree(tmp, ignore_errors=True)
+
+
+if __name__ == "__main__":
+    sys.exit(selftest() if "--selftest" in sys.argv else main())
-- 
2.43.0


From e7bb3a699ce97ed6a9a96adb7e8056a0afef0fc9 Mon Sep 17 00:00:00 2001
From: Claude <noreply@anthropic.com>
Date: Wed, 23 Dec 2026 20:17:05 +0800
Subject: [PATCH 6/7] Browser: bookmark star is a toggle over one list; every
 hand-written CI SKIP is counted

The star lights when the page in front is already saved (any spelling) and removes it on a
second tap. ci.sh's 14 direct "SKIP:" echoes now go through skip(), which increments SKIPPED
(an uncounted skip is a false green). Tests: test_web_surfaces.js 48/48 (SANDBOX_RAN).

Co-Authored-By: Claude Sonnet 5.5 <noreply@anthropic.com>
Claude-Session: https://claude.ai/code/session_01AUc79nUL1cbMfnSoyzZthq
---
 README.md                           |  2 +-
 app/src/main/assets/homekeeper.html | 18 +++++++++++++----
 docs/TRIAGE-QUEUE.md                |  2 +-
 tools/ci.sh                         | 30 +++++++++++++++--------------
 tools/test_web_surfaces.js          | 11 +++++++++++
 5 files changed, 43 insertions(+), 20 deletions(-)

diff --git a/README.md b/README.md
index c3b4779..6d8f83e 100644
--- a/README.md
+++ b/README.md
@@ -20,7 +20,7 @@ This README is the public bridge into the work—and must practice the ergonomic
 <!-- LIVE-STATE:BEGIN — update this block in every change that moves the state; the log wins on disagreement -->
 ## Live state (2026-12-21)
 
-- **Browser:** one browser. Every spelling of a URL, from every entry point, is one tab; Home is the launcher (webapps and de-duplicated bookmarks); private and hostile targets are refused. A web tab is drawn by a native WebView (`WebSurfaces.kt`) laid over an empty rectangle the page owns, so sites that refuse iframes load; the page keeps the tabs, back/forward/reload/stop, in-place address bar and progress line, and hides the native view whenever a toast, window or menu would be covered (the omni sphere is cleared, not buried). An APK without the native half falls back to frames. Evidence: page half SANDBOX_RAN (`tools/test_web_surfaces.js` 45/45, `tools/test_browser_single.js` 31/31, Chromium and a fake bridge); Kotlin half SOURCE only (syntax-parsed, `tools/web_surface_gate.py`). Not COMPILED, not DEVICE_RAN. Known limits: the edge-swipe strips do not work over a native page; downloads, camera, microphone and location are not offered in web tabs; the private-address guard is by name and literal IP, not by DNS result.
+- **Browser:** one browser. Every spelling of a URL, from every entry point, is one tab; Home is the launcher (webapps and de-duplicated bookmarks); private and hostile targets are refused. A web tab is drawn by a native WebView (`WebSurfaces.kt`) laid over an empty rectangle the page owns, so sites that refuse iframes load; the page keeps the tabs, back/forward/reload/stop, in-place address bar and progress line, and hides the native view whenever a toast, window or menu would be covered (the omni sphere is cleared, not buried). An APK without the native half falls back to frames. Evidence: page half SANDBOX_RAN (`tools/test_web_surfaces.js` 48/48, `tools/test_browser_single.js` 31/31, Chromium and a fake bridge); Kotlin half SOURCE only (syntax-parsed, `tools/web_surface_gate.py`). Not COMPILED, not DEVICE_RAN. The star is a toggle over the one saved list (any spelling of an address counts as the same page). Known limits: the edge-swipe strips do not work over a native page; downloads, camera, microphone and location are not offered in web tabs; the private-address guard is by name and literal IP, not by DNS result.
 - **Alpine guest:** proot loader ships as `libproot-loader.so` in the native library dir. `alpine status` says "alpine ready" only after a guest probe returns. Evidence: SOURCE and static ELF checks (`tools/alpine_loader_gate.py`), and DEVICE_RAN on the TECNO KM4k: `alpine status` = alpine ready and `alpine echo damn` ran in the guest, exit 0 (operator transcript, `proof/receipts/device-termkit-alpine-2026-12-21.txt`). Not DEVICE_RECORDED.
 - **Compiled:** nothing in this block is COMPILED; Kotlin is verified by CI only.
 - **Open work, in order:** [docs/TRIAGE-QUEUE.md](docs/TRIAGE-QUEUE.md).
diff --git a/app/src/main/assets/homekeeper.html b/app/src/main/assets/homekeeper.html
index 20b3bab..80e50f7 100644
--- a/app/src/main/assets/homekeeper.html
+++ b/app/src/main/assets/homekeeper.html
@@ -392,6 +392,8 @@ input[type=range]::-webkit-slider-thumb{-webkit-appearance:none;width:28px;heigh
 #viewer-addr-form{flex:1;min-width:0;margin:0}
 #viewer-addr{width:100%;box-sizing:border-box;height:38px;border-radius:12px;border:1px solid var(--line-bright);background:var(--bg);color:var(--ink);font:12px var(--mono);padding:0 12px;outline:none}
 #viewer-addr:focus{border-color:var(--accent)}
+#viewer-bm.on{color:var(--accent);border-color:var(--accent)}
+#viewer-bm.on svg{fill:var(--accent)}
 #viewer-prog{height:2px;background:transparent;display:none}
 #viewer-prog i{display:block;height:2px;width:0;background:var(--accent);transition:width .15s}
 
@@ -1264,7 +1266,7 @@ const App={
     window.hkBack=()=>this.back();
     window.triggerMemoryYield=()=>this.yieldAll();
     addEventListener('resize',()=>this.winList().forEach(w=>this.winLayout(w)));
-    window.hkBookmark=u=>{if(this.bookmarks.includes(u)){UI.toast('Already bookmarked');return}this.bookmarks.push(u);this.save();this.renderBookmarks();UI.toast('Bookmarked')};
+    window.hkBookmark=u=>{const k=canonUri(u);if(this.bookmarks.some(b=>canonUri(b)===k)){UI.toast('Already bookmarked');return}this.bookmarks.push(u);this.save();this.renderBookmarks();this.paintStar();UI.toast('Bookmarked')};
     $$('#drawer-tools [data-act=sort]').forEach(c=>c.classList.toggle('on',c.dataset.mode===this.sortMode));
     $$('#drawer-tools [data-act=group]').forEach(c=>c.classList.toggle('on',!!this.groupMode));
     this.log('Ω Homekeeper v5.3.1 online · Unified Codebase armed · bridge '+(bridge()?'connected':'absent'),'ok');
@@ -1811,6 +1813,7 @@ if(m==='forgetest'){
   },
   /* Chrome that belongs to the current web tab: back/forward, address, reload-or-stop, progress. */
   updateNav(){
+    this.paintStar();
     const t=this.curTab(),nav=$('#viewer-nav'),prog=$('#viewer-prog');if(!nav)return;
     const web=!!t&&t.isUrl&&!appAssetOf(t.uri);
     nav.style.display=web?'flex':'none';
@@ -2003,9 +2006,16 @@ document.getElementById('f').addEventListener('submit',function(e){e.preventDefa
   },
   viewerBookmark(){
     const t=this.curTab();if(!t||!t.isUrl)return;
-    const u=t.cur||t.content;
-    if(this.bookmarks.includes(u)){UI.toast('Already bookmarked');return}
-    this.bookmarks.push(u);this.save();this.renderBookmarks();UI.toast('Bookmarked');
+    const u=t.cur||t.content,k=canonUri(u);
+    const i=this.bookmarks.findIndex(b=>canonUri(b)===k);
+    if(i>=0){this.bookmarks.splice(i,1);this.save();this.renderBookmarks();this.paintStar();UI.toast('Bookmark removed');return}
+    this.bookmarks.push(u);this.save();this.renderBookmarks();this.paintStar();UI.toast('Bookmarked');
+  },
+  /* The star is lit when the page in front is already in the one saved list (any spelling of its address). */
+  paintStar(){
+    const b=$('#viewer-bm');if(!b)return;const t=this.curTab();
+    const on=!!t&&t.isUrl&&this.bookmarks.some(x=>canonUri(x)===canonUri(t.cur||t.content));
+    b.classList.toggle('on',on);b.setAttribute('aria-pressed',on?'true':'false');b.setAttribute('aria-label',on?'Remove bookmark':'Bookmark');
   },
   renderBookmarks(){
     const b=$('#bm-body');if(!b)return;
diff --git a/docs/TRIAGE-QUEUE.md b/docs/TRIAGE-QUEUE.md
index 9144c5d..5ffac1d 100644
--- a/docs/TRIAGE-QUEUE.md
+++ b/docs/TRIAGE-QUEUE.md
@@ -23,7 +23,7 @@ mean only that this work is not committed yet. Committing it is the repair.
 | 1 | ~~Install the APK with the loader fix and run `alpine status` / `alpine echo hi`~~ DONE on device 2026-12-21 00:4x: `alpine status` = alpine ready, `alpine echo damn` printed `damn` exit 0 in guest | Alpine guest | **DEVICE_RAN** (operator-supplied TermKit transcript, SHA-256 130acb47…1435, kept in `proof/receipts/device-termkit-alpine-2026-12-21.txt`). Not DEVICE_RECORDED: not tee'd and pinned on the device at capture. The APK build/commit it came from is not identified in the transcript. | next: `alpine apk add` of a package, `alpine` exit-code and signal paths, a second run after reboot |
 | 2 | ~~busybox symlink fallback~~ not needed for `echo`; re-check with a real applet chain and `apk add` | Alpine guest | echo works (item 1) | device transcript of `alpine apk add` |
 | 3 | Compile every Kotlin edit (HomekeeperActivity.kt, selfRepackAssets, rewriteMany) | Compile | SOURCE only; no kotlinc here | CI build green (COMPILED) |
-| 4 | Native web tabs: compile `WebSurfaces.kt` and the bridge additions, then run on the phone: a site that sets X-Frame-Options loads, back/forward/reload work, a menu over the page hides it | Browser | page half SANDBOX_RAN 45/45; Kotlin SOURCE (syntax-parsed, gated by `web_surface_gate.py`) | CI build green (COMPILED), then a device transcript |
+| 4 | Native web tabs: compile `WebSurfaces.kt` and the bridge additions, then run on the phone: a site that sets X-Frame-Options loads, back/forward/reload work, a menu over the page hides it | Browser | page half SANDBOX_RAN 48/48; Kotlin SOURCE (syntax-parsed, gated by `web_surface_gate.py`) | CI build green (COMPILED), then a device transcript |
 | 5 | Downloads, camera/microphone/location, file pickers and edge-swipe-back over a native page are not offered in web tabs | Browser | known limits | decide each, then device-test |
 | 5b | Favorites store does not exist (bookmarks only) | Browser | SOURCE | decide: add the store or drop the word |
 | 6 | Port `selfbuild --assets` to the new TermKit; refresh `test_selfbuild.js` | TermKit | patch hunk failed on the new page | sandbox test green |
diff --git a/tools/ci.sh b/tools/ci.sh
index 6ec9092..1062ac2 100644
--- a/tools/ci.sh
+++ b/tools/ci.sh
@@ -70,6 +70,8 @@ run() {
 # Each suite is skipped only when its runtime is genuinely absent, and a skip is
 # announced loudly — a silent skip is how a broken tree ships looking green.
 have() { command -v "$1" >/dev/null 2>&1; }
+# A skip announced by hand must still be COUNTED: an uncounted SKIP line is a false green (v4.41 SK-D04).
+skip() { printf 'SKIP: %s\n' "$*"; SKIPPED=$((SKIPPED+1)); }
 
 if have python3; then
   # ── ABSOLUTION IS A PRECONDITION OF HASHING, NOT A REPORT FILED AFTER IT ────────
@@ -475,7 +477,7 @@ if [ -d app/src/main/java ] && [ -f tools/fork_integrity_gate.sh ]; then
     run "§19 fork integrity gate (compile proof)" \
       bash tools/fork_integrity_gate.sh app/src/main/java/com/darkith/transliaison "$ANDROID_JAR" "$EXTRA_CP"
   else
-    echo "SKIP: no toolchain in .tools/ (run: bash tools/fetch_toolchain.sh) — §19 compile proof NOT run"
+    skip "no toolchain in .tools/ (run: bash tools/fetch_toolchain.sh) — §19 compile proof NOT run"
     echo "      (the §19 gate itself fails closed without it; this line only records the local skip)"
     FAILED=1
   fi
@@ -491,7 +493,7 @@ if [ -d app/src/main/java ] && [ -f tools/fork_integrity_gate.sh ]; then
     run "orchestration apparatus (lease, claim gate, hooks, apk parity)" \
       bash tools/orchestration/gate.sh
   else
-    echo "SKIP: no tools/orchestration/gate.sh — the lease/claim/parity apparatus is NOT gated"
+    skip "no tools/orchestration/gate.sh — the lease/claim/parity apparatus is NOT gated"
     FAILED=1
   fi
   # THE GATE THAT WOULD HAVE CAUGHT THE LAUNCH CRASH. classes.dex referenced
@@ -505,7 +507,7 @@ if [ -d app/src/main/java ] && [ -f tools/fork_integrity_gate.sh ]; then
       run "dex link gate (no unresolved classes)" python3 tools/dex_link_gate.py $APKS
       run "apk gate (icon + store laws)"        python3 tools/apk_gate.py $APKS
     else
-      echo "SKIP: no built APK on disk — dex link gate not run (build.sh produces one)"
+      skip "no built APK on disk — dex link gate not run (build.sh produces one)"
     fi
   fi
   if [ -f "$ROOT/tools/runner/runner_safety_test.sh" ]; then
@@ -672,7 +674,7 @@ fi
     if node -e 'require("jsdom")' >/dev/null 2>&1; then
       run "suite app tests (nav + bridge + generated state)" node tools/test_suite_apps.js
     else
-      echo "SKIP: jsdom not installed (npm install jsdom) — suite app tests NOT run"
+      skip "jsdom not installed (npm install jsdom) — suite app tests NOT run"
     fi
   fi
 
@@ -692,7 +694,7 @@ fi
     if node -e 'require("playwright")' >/dev/null 2>&1; then
       run "app windows (no address bar, refresh stays an app, never a search)" node tools/test_app_windows.js
     else
-      echo "SKIP: playwright not installed — app window tests NOT run"
+      skip "playwright not installed — app window tests NOT run"
     fi
   fi
 
@@ -703,7 +705,7 @@ fi
     if node -e 'require("playwright")' >/dev/null 2>&1; then
       run "browser gate + sanitizer + open verdict" node tools/test_browser_gate.js
     else
-      echo "SKIP: playwright not installed — browser gate tests NOT run"
+      skip "playwright not installed — browser gate tests NOT run"
     fi
   fi
 
@@ -713,7 +715,7 @@ fi
     if node -e 'require("playwright")' >/dev/null 2>&1; then
       run "one browser (canonical dedupe, Home launcher, single endpoint)" node tools/test_browser_single.js
     else
-      echo "SKIP: playwright not installed - one-browser test NOT run"
+      skip "playwright not installed - one-browser test NOT run"
     fi
   fi
 
@@ -722,7 +724,7 @@ fi
     if node -e 'require("playwright")' >/dev/null 2>&1; then
       run "native web surfaces (page half: bounds, occlusion, chrome, caps, old-APK fallback)" node tools/test_web_surfaces.js
     else
-      echo "SKIP: playwright not installed - web surface test NOT run"
+      skip "playwright not installed - web surface test NOT run"
     fi
   fi
 
@@ -733,7 +735,7 @@ fi
     if node -e 'require("playwright")' >/dev/null 2>&1; then
       run "termkit selfbuild (--assets, errors, old APK)" node tools/test_selfbuild.js
     else
-      echo "SKIP: playwright not installed — selfbuild tests NOT run"
+      skip "playwright not installed — selfbuild tests NOT run"
     fi
   fi
 
@@ -744,7 +746,7 @@ fi
     if node -e 'require("jsdom")' >/dev/null 2>&1; then
       run "nav gestures (edge-swipe back/forward)" node tools/test_nav_gestures.js
     else
-      echo "SKIP: jsdom not installed (npm install jsdom) — nav gesture tests NOT run"
+      skip "jsdom not installed (npm install jsdom) — nav gesture tests NOT run"
     fi
   fi
 
@@ -759,7 +761,7 @@ fi
       run "alpine status + echo hi (fake bridge, real page)" \
         node tools/test_alpine_status.js
     else
-      echo "SKIP: playwright not installed — alpine status harness NOT run"
+      skip "playwright not installed — alpine status harness NOT run"
     fi
   fi
 
@@ -843,7 +845,7 @@ if have node && [ -f tools/test_inscriber.js ]; then
   if node -e 'require("jsdom")' >/dev/null 2>&1; then
     run "inscriber studio tests" node tools/test_inscriber.js
   else
-    echo "SKIP: jsdom not installed (npm install jsdom) — inscriber studio test NOT run"
+    skip "jsdom not installed (npm install jsdom) — inscriber studio test NOT run"
   fi
 fi
 
@@ -864,7 +866,7 @@ fi
 if have python3 && python3 -c 'import playwright' >/dev/null 2>&1; then
   run "omega headless ui" python3 build/omega/ui-test.py
 else
-  echo "SKIP: playwright not installed (python3 -m pip install -r requirements-dev.txt)"
+  skip "playwright not installed (python3 -m pip install -r requirements-dev.txt)"
 fi
 
 # Byte-security invariant: signing key material must never be tracked in git.
@@ -880,7 +882,7 @@ if have git && git rev-parse --git-dir >/dev/null 2>&1; then
     printf -- '--- no signing material tracked: PASS\n'
   fi
 else
-  echo "SKIP: not a git checkout"
+  skip "not a git checkout"
 fi
 
 printf '\n=== APK store rule (SPI-21 repack law) ===\n'
diff --git a/tools/test_web_surfaces.js b/tools/test_web_surfaces.js
index d42142b..b163bb1 100644
--- a/tools/test_web_surfaces.js
+++ b/tools/test_web_surfaces.js
@@ -112,6 +112,17 @@ async function boot(b, withSurface) {
   await pg.evaluate(() => { const a = document.getElementById("viewer-addr"); App.showTab(App.tabs.find(x => x.native).id); App.viewerGo("http://192.168.1.1/admin"); App.viewerGo("javascript:alert(1)"); App.viewerGo("http://127.0.0.1:8080"); });
   s = await S(); ck("private and hostile addresses typed into the bar are refused before any native call", s.calls.slice(before).every(c => c[0] !== "webSurfaceGoto" && c[0] !== "webSurfaceOpen"), JSON.stringify(s.calls.slice(before)));
 
+  // 8b. ONE saved list: the star is a toggle that sees every spelling of an address
+  await pg.evaluate(() => { App.bookmarks.length = 0; App.showTab(App.tabs.find(x => x.native && !x.bin).id); });
+  await pg.evaluate(() => document.getElementById("viewer-bm").click());
+  let bm = await pg.evaluate(() => ({ n: App.bookmarks.length, on: document.getElementById("viewer-bm").classList.contains("on"), pressed: document.getElementById("viewer-bm").getAttribute("aria-pressed") }));
+  ck("the star saves the page in front and lights up", bm.n === 1 && bm.on && bm.pressed === "true", JSON.stringify(bm));
+  await pg.evaluate(() => window.hkBookmark(App.bookmarks[0].replace(/^https:\/\/[^\/]+/i, m => m.toUpperCase())));
+  ck("saving another spelling of the same page does not add a second entry", (await pg.evaluate(() => App.bookmarks.length)) === 1, "duplicate");
+  await pg.evaluate(() => document.getElementById("viewer-bm").click());
+  bm = await pg.evaluate(() => ({ n: App.bookmarks.length, on: document.getElementById("viewer-bm").classList.contains("on") }));
+  ck("tapping the lit star removes it and un-lights it", bm.n === 0 && !bm.on, JSON.stringify(bm));
+
   // 9. close and suspend release the native view
   const toClose = await pg.evaluate(() => App.curTab().id);
   await pg.evaluate(id => App.closeTab(id), toClose); s = await S();
-- 
2.43.0


From 39c59fe21bedf5093de0a59dca058c8b2c71ee2b Mon Sep 17 00:00:00 2001
From: Claude <noreply@anthropic.com>
Date: Wed, 23 Dec 2026 20:37:05 +0800
Subject: [PATCH 7/7] slim_android_jar: pick an aapt2 that can actually run;
 never crash, never bless an unverified jar

On the phone the toolchain's .tools/aapt2d/aapt2 is x86-64: present, executable, "Exec format
error". The verify step crashed with a traceback, the stage script kept the 132 MB platform jar,
and the APK shipped ~140 MB. Candidates must now answer `version`; Termux's PATH aapt2 is used;
if aapt2 is present but none runs, exit 2 BLOCKED (caller keeps the full jar). Test added and
registered in ci.sh (SANDBOX_RAN with a stand-in aapt2).

Co-Authored-By: Claude Sonnet 5.5 <noreply@anthropic.com>
Claude-Session: https://claude.ai/code/session_01AUc79nUL1cbMfnSoyzZthq
---
 tools/ci.sh                    |  3 +++
 tools/slim_android_jar.py      | 37 ++++++++++++++++++++-----
 tools/test_slim_android_jar.py | 49 ++++++++++++++++++++++++++++++++++
 3 files changed, 82 insertions(+), 7 deletions(-)
 create mode 100644 tools/test_slim_android_jar.py

diff --git a/tools/ci.sh b/tools/ci.sh
index 1062ac2..f64111d 100644
--- a/tools/ci.sh
+++ b/tools/ci.sh
@@ -779,6 +779,9 @@ fi
   if [ -f tools/private_addr_gate.py ]; then
     run "private-address gate (no loopback/CGNAT leak)" python3 tools/private_addr_gate.py
   fi
+  # The slim-jar step must not crash on a phone whose toolchain aapt2 is x86 (that shipped a 140 MB APK).
+  run "slim android.jar: unrunnable aapt2 is BLOCKED, runnable one is used" python3 tools/test_slim_android_jar.py
+
   # Native web tabs render REMOTE content in a WebView: no bridge, no file access, private addresses refused.
   if [ -f tools/web_surface_gate.py ]; then
     run "web surface gate selftest (a bridged WebView must be refused)" python3 tools/web_surface_gate.py --selftest
diff --git a/tools/slim_android_jar.py b/tools/slim_android_jar.py
index ad0e90e..4b59d95 100755
--- a/tools/slim_android_jar.py
+++ b/tools/slim_android_jar.py
@@ -16,9 +16,11 @@ manifest + res/ with exit 0.
 USAGE
     python3 tools/slim_android_jar.py <full.jar> <out.jar> [--verify-manifest <xml>]
 
-EXIT  0 wrote the slim jar and it links · 1 the slim jar failed to link · 2 bad input
+EXIT  0 wrote the slim jar and it links (or no aapt2 exists at all: said so) · 1 the slim jar failed to link
+      2 bad input, or aapt2 is present but cannot run (NOT verified: keep the full jar)
 """
 import os
+import shutil
 import subprocess
 import sys
 import tempfile
@@ -60,12 +62,33 @@ def main():
     print("slim jar: %.1f MB -> %.1f MB (kept %s)"
           % (before / 1048576, after / 1048576, ", ".join(keep)))
 
-    # Verify with the real linker if one is available, so this is not a size claim only.
-    aapt2 = os.environ.get("AAPT2") or os.path.join(
-        os.path.dirname(os.path.dirname(os.path.abspath(__file__))), ".tools", "aapt2d", "aapt2")
+    # Verify with the real linker, so this is not a size claim only. The toolchain's own
+    # .tools/aapt2d/aapt2 is a Linux x86-64 executable: on an arm64 phone it exists, is marked
+    # executable, and still cannot run ("Exec format error"). Presence is therefore NOT enough:
+    # each candidate must actually answer `version`, and the first that does is used (Termux's
+    # own aapt2 package is on PATH). A candidate that cannot run is skipped, never a crash.
     root = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
     manifest = os.path.join(root, "app", "src", "main", "AndroidManifest.xml")
-    if os.access(aapt2, os.X_OK) and os.path.isfile(manifest):
+    cands = [os.environ.get("AAPT2"),
+             os.path.join(root, ".tools", "aapt2d", "aapt2"),
+             shutil.which("aapt2"),
+             os.path.join(os.environ.get("PREFIX", "/nonexistent"), "bin", "aapt2")]
+    present = [c for c in cands if c and os.access(c, os.X_OK) and os.path.isfile(c)]
+    aapt2, why = None, []
+    for c in present:
+        try:
+            r = subprocess.run([c, "version"], capture_output=True, text=True, timeout=30)
+            if r.returncode == 0:
+                aapt2 = c
+                break
+            why.append("%s: exit %d" % (c, r.returncode))
+        except (OSError, subprocess.SubprocessError) as e:
+            why.append("%s: %s" % (c, e))
+    if present and aapt2 is None:
+        print("BLOCKED: aapt2 is present but none of it can run here, so the slim jar is NOT verified: " + "; ".join(why))
+        print("         the caller must keep the full jar (a slim jar nobody linked against is a claim, not a fact)")
+        return 2
+    if aapt2 and os.path.isfile(manifest):
         with tempfile.TemporaryDirectory() as td:
             reszip = os.path.join(td, "res.zip")
             resdir = os.path.join(root, "app", "src", "main", "res")
@@ -83,9 +106,9 @@ def main():
             if r.returncode != 0 or not os.path.isfile(out):
                 print("FAIL: aapt2 link rejected the slim jar:\n" + (r.stderr or r.stdout)[-800:])
                 return 1
-            print("verified: aapt2 link accepted the slim jar (exit 0)")
+            print("verified: aapt2 link accepted the slim jar (exit 0) using " + aapt2)
     else:
-        print("note: aapt2 or the manifest is absent, so the link was not verified here")
+        print("note: no aapt2 or no manifest on this machine, so the link was not verified here")
     return 0
 
 
diff --git a/tools/test_slim_android_jar.py b/tools/test_slim_android_jar.py
new file mode 100644
index 0000000..62c945d
--- /dev/null
+++ b/tools/test_slim_android_jar.py
@@ -0,0 +1,49 @@
+#!/usr/bin/env python3
+"""test_slim_android_jar.py - the slim step must never crash and never bless an unverified jar.
+
+Reproduces the phone failure: the toolchain's aapt2 is a Linux x86-64 executable. On an arm64
+phone it is present and executable but dies with "Exec format error". The slim step used to
+crash with a traceback, the stage script then kept the 132 MB platform jar, and the APK shipped
+~140 MB. Cases: (a) only an unrunnable aapt2 -> exit 2, no traceback; (b) unrunnable toolchain
+aapt2 plus a runnable one on PATH -> verified, exit 0; (c) no aapt2 at all -> exit 0 and says so.
+Evidence word: SANDBOX_RAN (aapt2 is a stand-in script: this tests the SELECTION logic, not a real link).
+"""
+import os, shutil, subprocess, sys, tempfile, zipfile
+
+ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
+fails = 0
+def ck(n, ok, d=""):
+    global fails
+    print(("PASS  " if ok else "FAIL  ") + n + ("" if ok else "  :: " + d))
+    fails += 0 if ok else 1
+
+def run(t, path):
+    r = subprocess.run([sys.executable, "tools/slim_android_jar.py", "full.jar", "out.jar"], cwd=t,
+                       env={"PATH": path, "HOME": t}, capture_output=True, text=True)
+    return r.returncode, r.stdout + r.stderr
+
+t = tempfile.mkdtemp(prefix="slimt-")
+try:
+    for d in ("tools", ".tools/aapt2d", "app/src/main/res", "bin"):
+        os.makedirs(os.path.join(t, d))
+    shutil.copy(os.path.join(ROOT, "tools/slim_android_jar.py"), os.path.join(t, "tools"))
+    open(os.path.join(t, "app/src/main/AndroidManifest.xml"), "w").write("<manifest/>")
+    with zipfile.ZipFile(os.path.join(t, "full.jar"), "w") as z:
+        z.writestr("resources.arsc", "x" * 100); z.writestr("AndroidManifest.xml", "<m/>"); z.writestr("a/B.class", "c" * 5000)
+    bad = os.path.join(t, ".tools/aapt2d/aapt2")
+    open(bad, "w").write("not an elf"); os.chmod(bad, 0o755)
+    rc, out = run(t, "/usr/bin:/bin")
+    ck("(a) an unrunnable aapt2 is BLOCKED (exit 2), not a crash", rc == 2 and "BLOCKED" in out and "Traceback" not in out, out[-300:])
+    ck("(a) the message tells the caller to keep the full jar", "keep the full jar" in out, out[-300:])
+    good = os.path.join(t, "bin/aapt2")
+    open(good, "w").write('#!/bin/sh\ncase "$1" in version) exit 0;; compile|link) while [ $# -gt 0 ]; do [ "$1" = -o ] && : > "$2"; shift; done; exit 0;; esac\n')
+    os.chmod(good, 0o755)
+    rc, out = run(t, os.path.join(t, "bin") + ":/usr/bin:/bin")
+    ck("(b) a runnable aapt2 on PATH is used when the toolchain one cannot run", rc == 0 and "verified" in out and good in out, out[-300:])
+    os.remove(bad); os.remove(good)
+    rc, out = run(t, "/usr/bin:/bin")
+    ck("(c) no aapt2 anywhere: exit 0 and it says the link was not verified", rc == 0 and "not verified" in out, out[-300:])
+finally:
+    shutil.rmtree(t, ignore_errors=True)
+print("\ntest_slim_android_jar: %s  [SANDBOX_RAN, stand-in aapt2]" % ("PASS" if not fails else "FAIL (%d)" % fails))
+sys.exit(1 if fails else 0)
-- 
2.43.0

