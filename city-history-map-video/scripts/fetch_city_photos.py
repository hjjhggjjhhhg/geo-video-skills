#!/usr/bin/env python3
"""
Universal Wikimedia Commons landmark photo searcher, downloader, and visual QA review strip builder.

Usage:
  # Search landscape CC0 / CC BY photos for a landmark:
  python3 fetch_city_photos.py search --query "Giant Wild Goose Pagoda Xian" --limit 8

  # Download verified manifest entries into public/photos/ and build raw_data/wiki_photos_review.jpg:
  python3 fetch_city_photos.py download --manifest photos_manifest.json --project-dir .
"""

import argparse
import json
import urllib.parse
import urllib.request
from pathlib import Path

from PIL import Image, ImageDraw

HEADERS = {"User-Agent": "CityHistoryMapDoc/1.0 (educational historical documentary)"}


def cmd_search(query: str, limit: int):
    params = urllib.parse.urlencode({
        "action": "query",
        "generator": "search",
        "gsrnamespace": "6",
        "gsrsearch": query,
        "gsrlimit": str(limit),
        "prop": "imageinfo",
        "iiprop": "url|size|mime|extmetadata",
        "iiurlwidth": "1280",
        "format": "json",
    })
    url = f"https://commons.wikimedia.org/w/api.php?{params}"
    req = urllib.request.Request(url, headers=HEADERS)
    with urllib.request.urlopen(req, timeout=20) as resp:
        data = json.loads(resp.read().decode("utf-8"))

    pages = data.get("query", {}).get("pages", {})
    found = []
    for p in pages.values():
        ii = (p.get("imageinfo") or [{}])[0]
        w, h = ii.get("width", 0), ii.get("height", 0)
        mime = ii.get("mime", "")
        meta = ii.get("extmetadata", {})
        lic = (meta.get("LicenseShortName", {}) or {}).get("value", "")
        if mime in ("image/jpeg", "image/png") and w >= 1000 and w > h:
            found.append({
                "title": p.get("title"),
                "w": w,
                "h": h,
                "license": lic,
                "url": ii.get("thumburl") or ii.get("url"),
            })
    print(json.dumps(found, indent=2, ensure_ascii=False))


def cmd_download(manifest_path: Path, project_dir: Path):
    """
    manifest.json format:
    [
      {"id": "bell_tower", "url": "https://...", "license": "CC BY-SA 4.0", "credit": "..."}
    ]
    """
    items = json.loads(manifest_path.read_text(encoding="utf-8"))
    out_dir = project_dir / "public" / "photos"
    raw_dir = project_dir / "raw_data"
    out_dir.mkdir(parents=True, exist_ok=True)
    raw_dir.mkdir(parents=True, exist_ok=True)

    downloaded = []
    for it in items:
        pid = it["id"]
        out = out_dir / f"wiki_{pid}.jpg"
        for attempt in range(3):
            try:
                req = urllib.request.Request(it["url"], headers=HEADERS)
                with urllib.request.urlopen(req, timeout=25) as r:
                    out.write_bytes(r.read())
                im = Image.open(out).convert("RGB")
                im.save(out, quality=90)
                print(f"OK {pid}: {im.size} [{it.get('license', '')}]")
                downloaded.append((pid, out, it.get("license", "")))
                break
            except Exception as e:
                if attempt == 2:
                    print(f"FAIL {pid}: {e}")

    if downloaded:
        pw, ph = 480, 320
        cols = 3
        rows = (len(downloaded) + cols - 1) // cols
        sheet = Image.new("RGB", (pw * cols, ph * rows), (18, 20, 24))
        for i, (pid, p, lic) in enumerate(downloaded):
            im = Image.open(p).convert("RGB")
            im.thumbnail((pw, ph), Image.LANCZOS)
            bg = Image.new("RGB", (pw, ph), (22, 24, 28))
            bg.paste(im, ((pw - im.width) // 2, (ph - im.height) // 2))
            d = ImageDraw.Draw(bg)
            d.rectangle([0, 0, pw, 28], fill=(12, 14, 18))
            d.text((8, 6), f"wiki_{pid}.jpg [{lic}]", fill=(240, 210, 140))
            sheet.paste(bg, ((i % cols) * pw, (i // cols) * ph))
        review = raw_dir / "wiki_photos_review.jpg"
        sheet.save(review, quality=88)
        print(f"Saved photo QA review strip: {review}")


def main():
    ap = argparse.ArgumentParser()
    sub = ap.add_subparsers(dest="cmd", required=True)
    s1 = sub.add_parser("search")
    s1.add_argument("--query", required=True)
    s1.add_argument("--limit", type=int, default=8)
    s2 = sub.add_parser("download")
    s2.add_argument("--manifest", required=True)
    s2.add_argument("--project-dir", default=".")
    args = ap.parse_args()
    if args.cmd == "search":
        cmd_search(args.query, args.limit)
    else:
        cmd_download(Path(args.manifest).resolve(), Path(args.project_dir).resolve())


if __name__ == "__main__":
    main()
