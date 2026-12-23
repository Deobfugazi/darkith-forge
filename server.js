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
