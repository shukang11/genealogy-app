#!/usr/bin/env python3
"""Scan prototypes/*.html and prototypes/*.md for href links and verify target existence.

Rules:
- http:// or https:// → allowed (CDN/external)
- starts with # → allowed (anchor placeholder)
- ends with .html → must exist in prototypes/
- ends with .md   → check prototypes/ first, then ../docs/ (relative to the source file)
- other           → marked as suspicious
"""

import os
import re
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
PROTOTYPES = ROOT / "prototypes"
DOCS = ROOT / "docs"

HREF_RE = re.compile(r'href=(["\'])([^"\']+)\1')

results: list[dict] = []


def resolve_html(href: str, source_dir: Path) -> Path | None:
    """Resolve an .html href relative to source_dir."""
    target = (source_dir / href).resolve()
    if target.exists():
        return target
    return None


def resolve_md(href: str, source_dir: Path) -> Path | None:
    """Resolve an .md href: try source_dir first, then doc_dir (../docs/)."""
    # Try relative to source file
    target = (source_dir / href).resolve()
    if target.exists():
        return target
    # Try in docs/ (mapping ../docs/... -> docs/...)
    p = Path(href)
    parts = p.parts
    try:
        idx = parts.index("docs")
        doc_relative = Path(*parts[idx + 1:])
        target2 = (ROOT / "docs" / doc_relative).resolve()
        if target2.exists():
            return target2
    except ValueError:
        pass
    # Also try via the normalized path
    target2 = (ROOT / href).resolve()
    if target2.exists():
        return target2
    return None


def check_file(filepath: Path) -> None:
    rel = filepath.relative_to(ROOT)
    source_dir = filepath.parent
    text = filepath.read_text(encoding="utf-8")

    hrefs = HREF_RE.findall(text)
    if not hrefs:
        results.append({"file": str(rel), "links": [], "ok": True})
        return

    link_results: list[dict] = []
    for quote, href in hrefs:
        # Strip anchor fragment before checking extension
        path_part = href.split("#")[0]

        entry = {"href": href, "status": "unknown", "detail": ""}

        # Rule: external URLs
        if href.startswith(("http://", "https://")):
            entry["status"] = "ok"
            entry["detail"] = "external URL"
            link_results.append(entry)
            continue

        # Rule: anchor placeholder
        if href.startswith("#"):
            entry["status"] = "ok"
            entry["detail"] = "anchor placeholder"
            link_results.append(entry)
            continue

        # Rule: .html (use path_part to ignore fragments)
        if path_part.endswith(".html"):
            target = resolve_html(path_part, source_dir)
            if target:
                entry["status"] = "ok"
                entry["detail"] = f"-> {target.relative_to(ROOT)}"
            else:
                entry["status"] = "broken"
                entry["detail"] = "file not found"
            link_results.append(entry)
            continue

        # Rule: .md
        if path_part.endswith(".md"):
            target = resolve_md(path_part, source_dir)
            if target:
                entry["status"] = "ok"
                entry["detail"] = f"-> {target.relative_to(ROOT)}"
            else:
                entry["status"] = "broken"
                entry["detail"] = "file not found"
            link_results.append(entry)
            continue

        # Suspicious: not http, not #, not .html, not .md
        entry["status"] = "suspicious"
        entry["detail"] = f"unexpected extension: {Path(path_part).suffix or '(none)'}"
        link_results.append(entry)

    any_bad = any(l["status"] in ("broken", "suspicious") for l in link_results)
    results.append({"file": str(rel), "links": link_results, "ok": not any_bad})


def main() -> None:
    files = sorted(PROTOTYPES.rglob("*.html")) + sorted(PROTOTYPES.rglob("*.md"))
    for f in files:
        check_file(f)

    # Print results
    broken_count = 0
    for r in results:
        icon = "\U00002705" if r["ok"] else "\U0000274C"
        print(f"{icon} {r['file']}")
        if not r["ok"]:
            broken_count += 1
            for link in r["links"]:
                if link["status"] in ("broken", "suspicious"):
                    print(f"   \u26A0 [{link['status']}] {link['href']} \u2014 {link['detail']}")

    print()
    total = len(results)
    good = sum(1 for r in results if r["ok"])
    bad = total - good
    if bad == 0:
        print(f"\U0001F389 \u5168\u90E8 {total} \u4E2A\u6587\u4EF6\u5171 {sum(len(r['links']) for r in results)} \u4E2A\u94FE\u63A5\u5747\u6B63\u5E38")
    else:
        print(f"\U0001F4CA \u603B\u8BA1 {total} \u4E2A\u6587\u4EF6: {good} \u2705, {bad} \u274C ({bad} \u4E2A\u6587\u4EF6\u5B58\u5728\u65AD\u94FE)")


if __name__ == "__main__":
    main()
