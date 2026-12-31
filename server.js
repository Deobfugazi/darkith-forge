const express = require('express');
const fs = require('node:fs');
const path = require('node:path');

const app = express();
const PORT = Number(process.env.PORT) || 3000;
const HOST = process.env.HOST || '0.0.0.0';

const ROOT_DIR = __dirname;
const ASSETS_DIR = path.join(ROOT_DIR, 'app', 'src', 'main', 'assets');
const HOMEKEEPER_PATH = path.join(ASSETS_DIR, 'homekeeper.html');

// Allowlist root-level standalone HTML studio surfaces (never expose dotfiles, code, or configs)
const rootHtmlFiles = new Set(
  fs
    .readdirSync(ROOT_DIR, { withFileTypes: true })
    .filter((entry) => entry.isFile() && entry.name.toLowerCase().endsWith('.html'))
    .map((entry) => entry.name)
);

// Cache base homekeeper.html with browser-safe asset URL rewriting (mtime-checked) so Android's
// file:///android_asset/ stays untouched on disk while loading cleanly over HTTP.
const APK_PATH = path.join(ROOT_DIR, 'app-signed.apk');
const crypto = require('node:crypto');
let cachedApkSha = null;
function getApkInfo() {
  if (!fs.existsSync(APK_PATH)) {
    return null;
  }
  const stat = fs.statSync(APK_PATH);
  const key = `${stat.size}:${stat.mtimeMs}`;
  if (!cachedApkSha || cachedApkSha.key !== key) {
    const hash = crypto.createHash('sha256').update(fs.readFileSync(APK_PATH)).digest('hex');
    cachedApkSha = { key, hash, size: stat.size, mtime: stat.mtime.toISOString() };
  }
  return cachedApkSha;
}

const WEB_APK_INJECT = `
<style>
#web-apk-chip{display:inline-flex;align-items:center;gap:6px;margin-top:4px;padding:4px 10px;border-radius:999px;border:1px solid rgba(232,194,104,.55);background:rgba(232,194,104,.16);color:#e8c268;font:700 11px ui-monospace,Menlo,monospace;cursor:pointer;vertical-align:middle}
#web-apk-chip:active{transform:scale(.96)}
#web-apk-modal{position:fixed;inset:0;z-index:9999;display:none;align-items:center;justify-content:center;padding:16px;background:rgba(0,0,0,.78)}
#web-apk-modal.on{display:flex}
#web-apk-card{width:100%;max-width:410px;background:#0e121b;color:#f0f2f5;border:1px solid rgba(232,194,104,.45);border-radius:18px;padding:16px;box-shadow:0 20px 60px rgba(0,0,0,.7);font-family:ui-sans-serif,system-ui,sans-serif}
#web-apk-card h3{margin:0 0 6px;font-size:16px;color:#e8c268}
#web-apk-meta{font:11px/1.45 ui-monospace,Menlo,monospace;color:#9aa3b2;word-break:break-all;background:rgba(255,255,255,.04);padding:8px 10px;border-radius:10px;border:1px solid rgba(255,255,255,.08);margin-bottom:10px}
#web-apk-prog{height:8px;border-radius:99px;background:rgba(255,255,255,.1);overflow:hidden;margin:8px 0;display:none}
#web-apk-prog i{display:block;height:100%;width:0%;background:linear-gradient(90deg,#e8c268,#7ee787);transition:width .12s}
#web-apk-status{font:11.5px/1.4 ui-monospace,Menlo,monospace;color:#7ee787;min-height:18px;margin-bottom:10px;word-break:break-word}
.web-apk-btns{display:flex;gap:8px;flex-wrap:wrap}
.web-apk-btn{flex:1 1 140px;min-height:40px;border-radius:11px;border:1px solid rgba(255,255,255,.16);background:rgba(255,255,255,.07);color:#f0f2f5;font:700 12.5px inherit;cursor:pointer;display:inline-flex;align-items:center;justify-content:center;text-decoration:none;padding:0 12px}
.web-apk-btn.pri{background:#e8c268;color:#111;border-color:#e8c268}
</style>
<div id="web-apk-modal" role="dialog" aria-modal="true" aria-label="Download Homekeeper APK">
  <div id="web-apk-card">
    <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:6px">
      <h3>Homekeeper_OMEGA.apk</h3>
      <button type="button" id="web-apk-x" style="width:30px;height:30px;border-radius:99px;border:1px solid rgba(255,255,255,.18);background:rgba(255,255,255,.06);color:#f0f2f5;cursor:pointer">✕</button>
    </div>
    <div id="web-apk-meta">Checking live APK build…</div>
    <div id="web-apk-prog"><i></i></div>
    <div id="web-apk-status"></div>
    <div class="web-apk-btns">
      <button type="button" id="web-apk-go" class="web-apk-btn pri">⬇ Download &amp; Verify APK</button>
      <a id="web-apk-raw" class="web-apk-btn" href="/download/Homekeeper_OMEGA.apk" download="Homekeeper_OMEGA.apk">Direct Link</a>
    </div>
  </div>
</div>
<script>(function(){
if(typeof window.HomekeeperBridge!=='undefined')return;
function mount(){
  var top=document.getElementById('home-top');
  var env=document.getElementById('env-info');
  if(top&&!document.getElementById('web-apk-chip')){
    var b=document.createElement('button');
    b.type='button';b.id='web-apk-chip';b.textContent='⬇ Get APK';
    b.onclick=openModal;
    top.insertBefore(b,env||null);
  }
}
var modal=document.getElementById('web-apk-modal');
var meta=document.getElementById('web-apk-meta');
var prog=document.getElementById('web-apk-prog');
var bar=prog&&prog.firstElementChild;
var st=document.getElementById('web-apk-status');
var go=document.getElementById('web-apk-go');
var x=document.getElementById('web-apk-x');
function openModal(){
  if(!modal)return;
  modal.classList.add('on');
  fetch('/api/apk-info',{cache:'no-store'}).then(function(r){return r.json()}).then(function(d){
    if(!d||!d.exists){meta.textContent='APK not built on disk yet.';return;}
    meta.innerHTML='File: Homekeeper_OMEGA.apk<br>Size: '+(d.size/1048576).toFixed(2)+' MB ('+d.size+' bytes)<br>SHA-256: '+d.sha256;
  }).catch(function(){meta.textContent='Unable to query /api/apk-info';});
}
if(x)x.onclick=function(){modal.classList.remove('on');};
if(modal)modal.onclick=function(e){if(e.target===modal)modal.classList.remove('on');};
if(go)go.onclick=async function(){
  go.disabled=true;st.style.color='#e8c268';st.textContent='Fetching APK stream from server…';
  prog.style.display='block';bar.style.width='0%';
  try{
    var expected='';
    try{var hr=await fetch('/download/Homekeeper_OMEGA.apk.sha256',{cache:'no-store'});if(hr.ok)expected=(await hr.text()).trim().split(/\\s+/)[0].toLowerCase();}catch(_){}
    var resp=await fetch('/download/Homekeeper_OMEGA.apk',{cache:'no-store'});
    if(!resp.ok)throw new Error('HTTP '+resp.status);
    var total=Number(resp.headers.get('content-length'))||0;
    var reader=resp.body&&resp.body.getReader?resp.body.getReader():null;
    var chunks=[];var loaded=0;
    if(reader){
      while(true){
        var step=await reader.read();
        if(step.done)break;
        chunks.push(step.value);loaded+=step.value.byteLength;
        if(total>0){var pct=Math.min(100,Math.round(loaded*100/total));bar.style.width=pct+'%';st.textContent='Downloading '+pct+'% ('+(loaded/1048576).toFixed(1)+' / '+(total/1048576).toFixed(1)+' MB)';}
      }
    }else{
      var ab0=await resp.arrayBuffer();chunks.push(new Uint8Array(ab0));loaded=ab0.byteLength;bar.style.width='100%';
    }
    var blob=new Blob(chunks,{type:'application/vnd.android.package-archive'});
    var gotHash='';
    if(window.crypto&&crypto.subtle){
      st.textContent='Verifying SHA-256 ('+loaded+' bytes)…';
      var digest=await crypto.subtle.digest('SHA-256',await blob.arrayBuffer());
      gotHash=Array.from(new Uint8Array(digest)).map(function(n){return n.toString(16).padStart(2,'0')}).join('');
      if(expected&&gotHash!==expected)throw new Error('SHA-256 mismatch: '+gotHash);
    }
    var url=URL.createObjectURL(blob);
    var a=document.createElement('a');a.href=url;a.download='Homekeeper_OMEGA.apk';
    document.body.appendChild(a);a.click();a.remove();
    setTimeout(function(){URL.revokeObjectURL(url);},60000);
    st.style.color='#7ee787';
    st.textContent='Saved Homekeeper_OMEGA.apk ('+loaded+' bytes'+(gotHash?', SHA-256 OK: '+gotHash.slice(0,16)+'…':'')+')';
  }catch(err){
    st.style.color='#ff6b78';
    st.textContent='Stream fallback needed: '+(err&&err.message?err.message:err)+' — tap Direct Link.';
  }finally{go.disabled=false;}
};
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',mount);else mount();
setTimeout(mount,400);
})();</script></body>`;

let homekeeperHtml = null;
let homekeeperHtmlKey = null;
function getHomekeeperHtml() {
  const st = fs.statSync(HOMEKEEPER_PATH);
  const key = `${st.size}:${st.mtimeMs}`;
  if (homekeeperHtml === null || homekeeperHtmlKey !== key) {
    const raw = fs
      .readFileSync(HOMEKEEPER_PATH, 'utf8')
      .replace("const uri='file:///android_asset/'+file+query;", "const uri='/assets/'+file+query;");
    const idx = raw.lastIndexOf('</body>');
    homekeeperHtml = idx >= 0
      ? raw.slice(0, idx) + WEB_APK_INJECT + raw.slice(idx + 7)
      : raw + WEB_APK_INJECT;
    homekeeperHtmlKey = key;
  }
  return homekeeperHtml;
}

app.get('/health', (_req, res) => {
  res.json({ status: 'ok', surfaces: rootHtmlFiles.size, apkReady: fs.existsSync(APK_PATH) });
});

app.get('/api/apk-info', (_req, res) => {
  const info = getApkInfo();
  if (!info) return res.status(404).json({ exists: false });
  return res.json({ exists: true, filename: 'Homekeeper_OMEGA.apk', size: info.size, sha256: info.hash, mtime: info.mtime });
});

app.get('/apk', (_req, res) => {
  const info = getApkInfo();
  const sha = info ? info.hash : 'MISSING';
  const mb = info ? (info.size / 1048576).toFixed(2) : '0.00';
  const bytes = info ? info.size : 0;
  res.type('html').send(`<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Darkith Homekeeper Ω APK</title><style>body{margin:0;min-height:100vh;display:flex;align-items:center;justify-content:center;background:#05060a;color:#f0f2f5;font-family:system-ui,sans-serif;padding:16px}.card{max-width:440px;width:100%;background:#0e121b;border:1px solid rgba(232,194,104,.45);border-radius:18px;padding:20px}h1{margin:0 0 8px;font-size:20px;color:#e8c268}.meta{font:12px/1.5 ui-monospace,Menlo,monospace;color:#9aa3b2;background:rgba(255,255,255,.04);padding:10px 12px;border-radius:12px;word-break:break-all;margin:12px 0}.btn{display:inline-flex;align-items:center;justify-content:center;width:100%;min-height:46px;border-radius:12px;background:#e8c268;color:#111;font-weight:800;text-decoration:none;border:0;font-size:14px;cursor:pointer;margin-top:8px}.btn.sec{background:rgba(255,255,255,.08);color:#f0f2f5;border:1px solid rgba(255,255,255,.16)}</style></head><body><div class="card"><h1>Homekeeper_OMEGA.apk</h1><div class="meta">Size: ${mb} MB (${bytes} bytes)<br>SHA-256: ${sha}</div><a class="btn" href="/download/Homekeeper_OMEGA.apk" download="Homekeeper_OMEGA.apk">⬇ Download Homekeeper_OMEGA.apk</a><a class="btn sec" href="/download/Homekeeper_OMEGA.apk.sha256" download="Homekeeper_OMEGA.apk.sha256">Download SHA-256</a><a class="btn sec" href="/">Open Web Preview</a></div></body></html>`);
});

app.get('/favicon.ico', (_req, res) => {
  res.status(204).end();
});

app.get(['/', '/index.html', '/homekeeper.html', '/assets/homekeeper.html'], (_req, res) => {
  res.type('html').send(getHomekeeperHtml());
});

// Serve packaged Android WebView assets (suite apps, vendor scripts, games)
app.use('/assets', express.static(ASSETS_DIR, { dotfiles: 'ignore' }));

// Direct signed APK download routes (BYTE-CLOSURE: serves the live compiled app-signed.apk + sha256)
app.get(['/download/Homekeeper_OMEGA.apk', '/download/app-signed.apk', '/Homekeeper_OMEGA.apk'], (_req, res) => {
  if (!fs.existsSync(APK_PATH)) {
    return res.status(404).type('text/plain').send('APK not built on disk');
  }
  return res.sendFile(APK_PATH, {
    headers: {
      'Content-Type': 'application/vnd.android.package-archive',
      'Content-Disposition': 'attachment; filename="Homekeeper_OMEGA.apk"',
      'Cache-Control': 'no-store'
    }
  });
});

app.get(['/download/Homekeeper_OMEGA.apk.sha256', '/Homekeeper_OMEGA.apk.sha256'], (_req, res) => {
  const info = getApkInfo();
  if (!info) {
    return res.status(404).type('text/plain').send('APK not built on disk');
  }
  res.setHeader('Cache-Control', 'no-store');
  return res.type('text/plain').send(`${info.hash}  Homekeeper_OMEGA.apk\n`);
});

// Serve root-level standalone HTML studio apps via explicit allowlist
app.get('/:file', (req, res, next) => {
  const filename = req.params.file;
  if (rootHtmlFiles.has(filename)) {
    return res.sendFile(path.join(ROOT_DIR, filename));
  }
  return next();
});

app.use((_req, res) => {
  res.status(404).type('text/plain').send('Not found');
});

app.listen(PORT, HOST, () => {
  console.log(`Darkith Forge serving on http://${HOST}:${PORT}`);
});
