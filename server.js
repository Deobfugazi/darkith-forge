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

// Cache homekeeper.html with browser-safe asset URL rewriting so Android's
// file:///android_asset/ stays untouched on disk while loading cleanly over HTTP.
let homekeeperHtml = null;
function getHomekeeperHtml() {
  if (homekeeperHtml === null) {
    const raw = fs.readFileSync(HOMEKEEPER_PATH, 'utf8');
    homekeeperHtml = raw.replace(
      "const uri='file:///android_asset/'+file+query;",
      "const uri='/assets/'+file+query;"
    );
  }
  return homekeeperHtml;
}

app.get('/health', (_req, res) => {
  res.json({ status: 'ok', surfaces: rootHtmlFiles.size });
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
const APK_PATH = path.join(ROOT_DIR, 'app-signed.apk');
const crypto = require('node:crypto');
let cachedApkSha = null;
function getApkSha256() {
  const stat = fs.statSync(APK_PATH);
  const key = `${stat.size}:${stat.mtimeMs}`;
  if (cachedApkSha && cachedApkSha.key === key) {
    return cachedApkSha.hash;
  }
  const hash = crypto.createHash('sha256').update(fs.readFileSync(APK_PATH)).digest('hex');
  cachedApkSha = { key, hash };
  return hash;
}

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
  if (!fs.existsSync(APK_PATH)) {
    return res.status(404).type('text/plain').send('APK not built on disk');
  }
  res.setHeader('Cache-Control', 'no-store');
  return res.type('text/plain').send(`${getApkSha256()}  Homekeeper_OMEGA.apk\n`);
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
