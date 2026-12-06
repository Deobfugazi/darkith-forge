#!/usr/bin/env python3
"""Build the public Darkith launchpad from the canonical root README.md."""
from __future__ import annotations
import argparse
import hashlib
import html
import re
from pathlib import Path
import mistune

ROOT = Path(__file__).resolve().parents[1]
TEMPLATE = ROOT / "docs" / "index.html"
OUTPUT = ROOT / "docs" / "_site" / "index.html"
SOURCE = ROOT / "README.md"


def slugify(value: str) -> str:
    value = re.sub(r"<[^>]+>", "", value).lower()
    value = re.sub(r"[^\w\s-]", "", value, flags=re.UNICODE).strip()
    return re.sub(r"-+", "-", re.sub(r"\s+", "-", value)) or "section"


class DarkithRenderer(mistune.HTMLRenderer):
    def __init__(self):
        super().__init__(escape=False)
        self._heading_ids: dict[str, int] = {}

    def link(self, text: str, url: str, title: str | None = None) -> str:
        if url and not url.startswith(("#", "http://", "https://", "mailto:", "tel:", "data:")):
            url = "https://github.com/Deobfugazi/darkith-forge/blob/main/" + url.removeprefix("./")
        href = html.escape(url, quote=True)
        title_attr = f' title="{html.escape(title, quote=True)}"' if title else ""
        return f'<a href="{href}"{title_attr}>{text}</a>'

    def heading(self, text: str, level: int, **attrs):
        plain = re.sub(r"<[^>]+>", "", text)
        base = slugify(plain)
        count = self._heading_ids.get(base, 0)
        self._heading_ids[base] = count + 1
        ident = base if count == 0 else f"{base}-{count + 1}"
        return f'<h{level} id="{html.escape(ident, quote=True)}">{text}</h{level}>\n'


def build() -> tuple[str, str]:
    source = SOURCE.read_text(encoding="utf-8")
    template = TEMPLATE.read_text(encoding="utf-8")
    digest = hashlib.sha256(source.encode("utf-8")).hexdigest()
    renderer = DarkithRenderer()
    parser = mistune.create_markdown(
        renderer=renderer,
        plugins=["table", "strikethrough", "task_lists", "url", "footnotes"],
    )
    rendered = parser(source)
    if "{{DARKITH_README_HTML}}" not in template:
        raise SystemExit("Launchpad template is missing the README insertion marker")
    output = template.replace("{{DARKITH_README_HTML}}", rendered)
    output = output.replace("{{DARKITH_README_SHA256}}", digest)
    output = output.replace("{{DARKITH_README_BYTES}}", str(len(source.encode("utf-8"))))
    return output, digest


def main() -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("--check", action="store_true", help="verify generated output is current")
    args = ap.parse_args()
    output, digest = build()
    if args.check:
        if not OUTPUT.exists() or OUTPUT.read_text(encoding="utf-8") != output:
            print("FAIL: docs/_site/index.html is not the deterministic rendering of README.md")
            return 1
        print(f"PASS: launchpad matches README.md sha256={digest}")
        return 0
    OUTPUT.parent.mkdir(parents=True, exist_ok=True)
    OUTPUT.write_text(output, encoding="utf-8", newline="\n")
    print(f"BUILT: {OUTPUT.relative_to(ROOT)} from README.md sha256={digest}")
    return 0

if __name__ == "__main__":
    raise SystemExit(main())
