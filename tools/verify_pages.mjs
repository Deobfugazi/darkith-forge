// Fail-closed verification of the generated Pages artifact against canonical README.md.
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';

const dir = process.argv[2] || '_site';
const failures = [];
const requireThat = (ok, message) => { if (!ok) failures.push(message); };
const html = fs.readFileSync(path.join(dir, 'index.html'), 'utf8');
const markdown = fs.readFileSync('README.md', 'utf8');
const sha = crypto.createHash('sha256').update(markdown).digest('hex');

requireThat((html.match(/<!doctype html>/gi) || []).length === 1, 'expected exactly one doctype');
requireThat((html.match(/<\/html>/g) || []).length === 1 && html.trimEnd().endsWith('</html>'), 'trailing or duplicate HTML document content');
requireThat(!/Constructing…|Loading source…|Loading canonical README…/.test(html), 'loading placeholder remains');
requireThat(html.includes('data-prerendered="1"'), 'document is not pre-rendered');
requireThat(html.includes('<meta name="readme-sha256" content="' + sha + '">'), 'README SHA meta mismatch');
requireThat(html.includes('data-source-sha256="' + sha + '"'), 'article README SHA mismatch');
requireThat(fs.readFileSync(path.join(dir, 'README.md'), 'utf8') === markdown, 'published README differs from canonical');
for (const name of ['sw.js', 'set-tolerance-window.svg', '.nojekyll']) requireThat(fs.existsSync(path.join(dir, name)), 'missing published asset: ' + name);

const scripts = [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)];
requireThat(scripts.length === 1, 'expected one inline reader script, found ' + scripts.length);
try { new Function(scripts[0][1]); } catch (e) { failures.push('reader script syntax: ' + e.message); }
const articleMatch = html.match(/<article id="doc"[^>]*>([\s\S]*)<\/article>/);
requireThat(!!articleMatch, 'article#doc missing');
const article = articleMatch ? articleMatch[1] : '';
const lines = markdown.replace(/\r/g, '').split('\n');
const inventory = { headings: 0, fences: 0, tables: 0, details: 0, summaries: 0, images: 0 };
const plain = [], codeBlocks = [];
let inFence = false, fenceChar = '', fenceLength = 0;
for (let i = 0; i < lines.length; i++) {
  const line = lines[i], t = line.trimStart();
  if (!inFence && (t.startsWith(String.fromCharCode(96).repeat(3)) || t.startsWith('~~~'))) {
    inFence = true; fenceChar = t[0]; fenceLength = 0;
    while (t[fenceLength] === fenceChar) fenceLength++;
    inventory.fences++; codeBlocks.push([]); continue;
  }
  if (inFence) {
    const z = line.trim();
    if (z.length >= fenceLength && [...z].every(ch => ch === fenceChar)) inFence = false;
    else codeBlocks[codeBlocks.length - 1].push(line);
    continue;
  }
  if (/^#{1,6}\s/.test(line)) inventory.headings++;
  if (/^\s*\|.*\|\s*$/.test(line) && i + 1 < lines.length && /^\s*\|?\s*:?-{2,}:?\s*(\|\s*:?-{2,}:?\s*)*\|?\s*$/.test(lines[i + 1])) inventory.tables++;
  if (line.trim() === '<details>') inventory.details++;
  if (/^<summary>/.test(line.trim())) inventory.summaries++;
  inventory.images += (line.match(/!\[[^\]]*\]\([^\s)]+\)/g) || []).length;
  plain.push(line);
}
const count = re => (article.match(re) || []).length;
requireThat(count(/<h[1-6] id="/g) === inventory.headings, 'heading count mismatch');
requireThat(count(/<pre><code>/g) === inventory.fences, 'code block count mismatch');
requireThat(count(/<table>/g) === inventory.tables, 'table count mismatch');
requireThat(count(/<details>/g) === inventory.details && count(/<\/details>/g) === inventory.details, 'details count mismatch');
requireThat(count(/<summary>/g) === inventory.summaries, 'summary count mismatch');
requireThat(count(/<img /g) === inventory.images, 'image count mismatch');
requireThat(inventory.headings > 20 && inventory.tables > 5, 'README parser inventory unexpectedly small');

const toc = (html.match(/<div id="toc">([\s\S]*?)<\/div>/) || ['', ''])[1];
const tocCount = (toc.match(/<a /g) || []).length;
const h123 = (article.match(/<h[123] id=/g) || []).length;
requireThat(tocCount === h123 && h123 > 0, 'TOC does not cover h1-h3 headings');

const decode = s => s.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&amp;/g, '&');
const flat = s => s.replace(/\s+/g, '');
const pageText = decode(article.replace(/<[^>]*>/g, ' ')).toLowerCase();
const pageTokens = new Set(pageText.match(/[a-z0-9_]+/g) || []);
const strip = s => s.replace(/!\[[^\]]*\]\([^)]+\)/g, ' ').replace(/\[([^\]]+)\]\([^)]+\)/g, '$1').replace(/<\/?(details|summary|strong)>/g, ' ').replace(/^\s*(?:[-*+]|\d+\.)\s+/, '').replace(/^>\s?/, '').replace(/^#{1,6}\s*/, '').replace(/[*]/g, '').replace(/\\\|/g, '|');
let checked = 0, missing = 0;
for (const line of plain) {
  if (/^\s*\|?\s*:?-{2,}:?\s*(\|\s*:?-{2,}:?\s*)*\|?\s*$/.test(line) || /^---+$/.test(line.trim())) continue;
  const parts = /^\s*\|/.test(line) ? line.trim().replace(/^\|/, '').replace(/\|$/, '').split(/(?<!\\)\|/) : [line];
  for (const part of parts) {
    const tokens = strip(part).toLowerCase().match(/[a-z0-9_]+/g) || [];
    if (!tokens.length) continue;
    checked++;
    const absent = tokens.filter(token => token.length >= 4 && !pageTokens.has(token));
    if (absent.length) { missing++; if (missing <= 5) failures.push('source tokens missing: ' + absent.slice(0, 5).join(', ') + ' from ' + part.trim().slice(0, 70)); }
  }
}
const renderedCode = [...article.matchAll(/<pre><code>([\s\S]*?)<\/code><\/pre>/g)].map(x => flat(decode(x[1])));
codeBlocks.forEach((block, i) => {
  if (renderedCode[i] !== flat(block.join('\n'))) failures.push('code block #' + (i + 1) + ' differs from README');
});
const ids = [...article.matchAll(/ id="([^"]*)"/g)].map(x => x[1]);
requireThat(ids.length === new Set(ids).size, 'duplicate IDs in article');
const badAnchors = [...article.matchAll(/href="#([^"]*)"/g)].map(x => x[1]).filter(id => !ids.includes(id));
requireThat(badAnchors.length === 0, 'dangling in-page anchors: ' + badAnchors.slice(0, 5).join(', '));

console.log('verify_pages: headings=' + inventory.headings + ' tables=' + inventory.tables + ' code=' + inventory.fences + ' details=' + inventory.details + ' images=' + inventory.images + ' lines_checked=' + checked + ' sha=' + sha.slice(0, 12));
if (failures.length) { failures.forEach(x => console.log('FAIL: ' + x)); console.log('verify_pages: ' + failures.length + ' violation(s)'); process.exit(1); }
console.log('verify_pages: PASS');
