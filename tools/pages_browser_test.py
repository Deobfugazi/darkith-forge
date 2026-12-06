#!/usr/bin/env python3
"""Acceptance test for the generated Pages artifact with JavaScript disabled and enabled."""
import sys, os, threading, http.server, functools, re
from playwright.sync_api import sync_playwright

site = os.path.abspath(sys.argv[1] if len(sys.argv) > 1 else '_site')
markdown = open('README.md', encoding='utf-8').read()
without_fences = re.sub(r'(?ms)^(\x60{3,}|~~~).*?^\1', '', markdown)
n_headings = len(re.findall(r'^#{1,6}\s', without_fences, re.M))
lines = markdown.splitlines()
n_tables = n_code = 0
inside = False
fence = ''
fence_len = 0
for i, line in enumerate(lines):
    t = line.lstrip()
    if not inside and (t.startswith('\x60\x60\x60') or t.startswith('~~~')):
        inside = True; fence = t[0]; fence_len = len(t) - len(t.lstrip(fence)); n_code += 1; continue
    if inside:
        z = line.strip()
        if len(z) >= fence_len and set(z) == {fence}: inside = False
        continue
    if re.match(r'^\s*\|.*\|\s*$', line) and i + 1 < len(lines) and re.match(r'^\s*\|?\s*:?-{2,}:?\s*(\|\s*:?-{2,}:?\s*)*\|?\s*$', lines[i + 1]): n_tables += 1
n_details = markdown.count('<details>')

handler = functools.partial(http.server.SimpleHTTPRequestHandler, directory=site)
handler.log_message = lambda *a, **k: None
server = http.server.ThreadingHTTPServer(('127.0.0.1', 0), handler)
threading.Thread(target=server.serve_forever, daemon=True).start()
url = 'http://127.0.0.1:%d/' % server.server_port
failures = []
def check(condition, message):
    print(('PASS ' if condition else 'FAIL ') + message)
    if not condition: failures.append(message)

try:
    with sync_playwright() as p:
        browser = p.chromium.launch()
        context = browser.new_context(java_script_enabled=False)
        page = context.new_page()
        page.goto(url)
        check(page.locator('#doc h1,#doc h2,#doc h3,#doc h4,#doc h5,#doc h6').count() == n_headings, 'no-JS: all headings are present')
        check(page.locator('#doc table').count() == n_tables, 'no-JS: all Markdown tables are present')
        check(page.locator('#doc details').count() == n_details, 'no-JS: all context blocks are present')
        check(page.locator('#doc pre code').count() == n_code, 'no-JS: all code blocks are present')
        check(page.locator('#toc a').count() > 20, 'no-JS: TOC is present')
        body = page.locator('body').inner_text()
        check(not any(x in body for x in ('Constructing', 'Loading source', 'Loading canonical')), 'no-JS: no loading placeholder')
        check(len(body) > 60000, 'no-JS: complete guide text is present')
        context.close()

        context = browser.new_context(viewport={'width': 1200, 'height': 900})
        page = context.new_page()
        errors = []
        page.on('console', lambda msg: errors.append(msg.text) if msg.type == 'error' else None)
        page.on('pageerror', lambda error: errors.append(str(error)))
        page.goto(url); page.wait_for_timeout(500)
        check(page.locator('#doc h2').count() > 5, 'JS: document is available')
        page.fill('#q', 'ergonomic'); page.wait_for_timeout(200)
        visible = page.locator('#doc > :not(.hidden)').count()
        total = page.locator('#doc > *').count()
        check(0 < visible < total, 'JS: search filters content')
        check('matching' in page.locator('#status').inner_text(), 'JS: search status updates')
        page.click('#clear'); page.wait_for_timeout(100)
        check(page.locator('#doc > .hidden').count() == 0, 'JS: clear restores content')
        page.select_option('#size', '1.3')
        check('1.3rem' in page.evaluate("document.documentElement.style.getPropertyValue('--size')"), 'JS: XL text size applies')
        page.select_option('#theme', 'light')
        check(page.evaluate("document.documentElement.dataset.theme") == 'light', 'JS: light theme applies')
        page.click('#contrast')
        check(page.get_attribute('#contrast', 'aria-pressed') == 'true', 'JS: high contrast toggles')
        page.click('#wide')
        check(page.get_attribute('#wide', 'aria-pressed') == 'true', 'JS: wide layout toggles')
        page.click('#expand')
        check(page.evaluate("[...document.querySelectorAll('details')].every(x=>x.open)"), 'JS: expand opens details')
        page.click('#expand')
        check(page.evaluate("[...document.querySelectorAll('details')].every(x=>!x.open)"), 'JS: collapse closes details')
        link = page.locator('#toc a').nth(5)
        href = link.get_attribute('href')
        link.click(); page.wait_for_timeout(100)
        check(page.evaluate('location.hash') == href, 'JS: TOC navigation works')
        check(page.locator('#doc .tip, #doc abbr').count() > 0, 'JS: glossary annotations exist')
        page.keyboard.press('Escape'); page.keyboard.press('/')
        check(page.evaluate("document.activeElement.id") == 'q', 'JS: slash focuses search')
        check(not errors, 'JS: no browser console or page errors')
        context.close()
        browser.close()
finally:
    server.shutdown()
    server.server_close()

print('PASS' if not failures else 'FAIL: %d browser checks' % len(failures))
sys.exit(1 if failures else 0)
