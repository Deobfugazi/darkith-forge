// Build the public Pages artifact from the one canonical source: README.md.
// The complete rendered guide is embedded in index.html before any JS executes.
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';

const out = process.argv[2] || '_site';
const shell = fs.readFileSync('docs/index.html', 'utf8');
const markdown = fs.readFileSync('README.md', 'utf8');
const match = shell.match(/<script>([\s\S]*?)<\/script>/);
if (!match) throw new Error('reader script missing');
const js = match[1];
const start = js.indexOf('const esc=');
const end = js.indexOf('close();return o}');
if (start < 0 || end < 0) throw new Error('cannot locate reader render()');
const rendererSource = js.slice(start, end + 'close();return o}'.length);
const { render, esc } = new Function(rendererSource + '\nreturn {render,esc}')();
const body = render(markdown);
const toc = [...body.matchAll(/<h([123]) id="([^"]*)">([\s\S]*?)<\/h\1>/g)].map(h => {
  const label = h[3].replace(/<[^>]*>/g, '').replace(/&lt;/g,'<').replace(/&gt;/g,'>').replace(/&quot;/g,'"').replace(/&amp;/g,'&');
  return '<a class="' + (h[1] === '3' ? 'sub' : '') + '" href="#' + h[2] + '">' + esc(label) + '</a>';
}).join('');
const sha = crypto.createHash('sha256').update(markdown).digest('hex');
const revision = process.env.GITHUB_SHA || 'local';
let html = shell;
const article = /<article id="doc">[\s\S]*?<\/article>/;
if (!article.test(html)) throw new Error('article#doc placeholder missing');
html = html.replace(article, () => '<article id="doc" data-prerendered="1" data-source="README.md" data-source-sha256="' + sha + '" data-revision="' + revision + '">' + body + '</article>');
html = html.replace(/<div id="toc" class="status">[\s\S]*?<\/div>/, () => '<div id="toc">' + toc + '</div>');
html = html.replace(/<div id="status"[^>]*>[\s\S]*?<\/div>/, '<div id="status" class="status" role="status" aria-live="polite">README loaded. Search, navigate, expand context, and adjust your reading interface.</div>');
html = html.replace('<meta charset="utf-8">', '<meta charset="utf-8"><meta name="readme-sha256" content="' + sha + '">');
if (!html.trimEnd().endsWith('</html>') || (html.match(/<\/html>/g) || []).length !== 1) throw new Error('reader shell has trailing or duplicate document content');

fs.rmSync(out, { recursive: true, force: true });
fs.mkdirSync(out, { recursive: true });
fs.writeFileSync(path.join(out, 'index.html'), html);
fs.copyFileSync('README.md', path.join(out, 'README.md'));
for (const name of ['sw.js', 'set-tolerance-window.svg']) {
  const source = path.join('docs', name);
  if (fs.existsSync(source) && fs.statSync(source).isFile()) fs.copyFileSync(source, path.join(out, name));
}
fs.writeFileSync(path.join(out, '.nojekyll'), '');
console.log('built ' + path.join(out, 'index.html') + ' readme_sha256=' + sha + ' bytes=' + Buffer.byteLength(html));
