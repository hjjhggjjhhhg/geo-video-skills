#!/usr/bin/env python3
"""
Universal Wikimedia Commons & Mixkit landmark media searcher (VIDEO-FIRST, photo fallback),
downloader, and visual QA review strip builder for city-history-map-video.

Default search priority:
  1. Real-world licensed VIDEO (Wikimedia Commons CC0/PD/CC BY, or Mixkit Free License)
  2. Real-world licensed PHOTO (Wikimedia Commons CC0/PD/CC BY) if no accurate video exists

Usage:
  # 1) Search landscape CC0 / PD / CC BY videos FIRST (default --kind video):
  python3 fetch_city_photos.py search --query "Xi'an City Wall" --limit 10

  # 2) Search Mixkit free stock videos by category:
  python3 fetch_city_photos.py search-mixkit --category china --limit 20

  # 3) Fallback to landscape photos ONLY when no suitable video is found:
  python3 fetch_city_photos.py search --query "Giant Wild Goose Pagoda Xian" --kind photo --limit 8

  # 4) Download verified manifest entries (videos -> public/videos/, photos -> public/photos/)
  #    and build raw_data/wiki_photos_review.jpg:
  python3 fetch_city_photos.py download --manifest media_manifest.json --project-dir .
"""

import argparse
import html
import json
import re
import subprocess
import sys
import urllib.parse
import urllib.request
from pathlib import Path

from PIL import Image, ImageDraw

HEADERS = {"User-Agent": "CityHistoryMapDoc/2.0 (educational historical documentary)"}
ALLOWED_LICENSES = re.compile(
    r"^(CC0|Public domain|CC BY(?: [0-9.]+(?: [A-Z]{2})?)?|Mixkit Free License)$", re.I
)
DISALLOWED_LICENSES = re.compile(r"(-SA|NC|ND|NonCommercial|NoDerivatives|ShareAlike)", re.I)


def strip_html(text: str) -> str:
    return html.unescape(re.sub(r"<[^>]+>", "", text or "")).strip()


def license_ok(name: str) -> bool:
    name = (name or "").strip()
    if DISALLOWED_LICENSES.search(name):
        return False
    return bool(ALLOWED_LICENSES.match(name))


def cmd_search(query: str, kind: str, limit: int, intitle: bool = False):
    ft = "video" if kind == "video" else "bitmap"
    q = f'intitle:"{query}"' if intitle else query
    params = urllib.parse.urlencode({
        "action": "query",
        "generator": "search",
        "gsrnamespace": "6",
        "gsrsearch": f"filetype:{ft} {q}",
        "gsrlimit": str(limit),
        "prop": "imageinfo",
        "iiprop": "url|size|mime|extmetadata|dimensions",
        "iiurlwidth": "1280",
        "format": "json",
    })
    url = f"https://commons.wikimedia.org/w/api.php?{params}"
    req = urllib.request.Request(url, headers=HEADERS)
    with urllib.request.urlopen(req, timeout=25) as resp:
        data = json.loads(resp.read().decode("utf-8"))

    pages = data.get("query", {}).get("pages", {})
    found = []
    for p in pages.values():
        ii = (p.get("imageinfo") or [{}])[0]
        w, h = ii.get("width", 0) or 0, ii.get("height", 0) or 0
        mime = ii.get("mime", "")
        meta = ii.get("extmetadata", {})
        lic = strip_html((meta.get("LicenseShortName", {}) or {}).get("value", ""))
        author = strip_html((meta.get("Artist", {}) or {}).get("value", ""))
        if not license_ok(lic):
            continue
        if kind == "video":
            if w >= 640 and w >= h:
                found.append({
                    "kind": "video",
                    "source": "wikimedia",
                    "title": p.get("title"),
                    "w": w,
                    "h": h,
                    "durationSec": ii.get("duration"),
                    "license": lic,
                    "author": author,
                    "url": ii.get("url"),
                    "thumb": ii.get("thumburl") or ii.get("url"),
                    "page": ii.get("descriptionurl"),
                })
        else:
            if mime in ("image/jpeg", "image/png") and w >= 1000 and w > h:
                found.append({
                    "kind": "photo",
                    "source": "wikimedia",
                    "title": p.get("title"),
                    "w": w,
                    "h": h,
                    "license": lic,
                    "author": author,
                    "url": ii.get("thumburl") or ii.get("url"),
                    "page": ii.get("descriptionurl"),
                })

    found.sort(key=lambda x: (-(x.get("w") or 0), -(x.get("durationSec") or 0)))
    print(json.dumps(found, indent=2, ensure_ascii=False))
    if not found and kind == "video":
        print(
            "# 0 licensed landscape videos found on Wikimedia. "
            "Try broader keywords, `search-mixkit`, or fallback to `--kind photo`.",
            file=sys.stderr,
        )


def cmd_search_mixkit(category: str, limit: int):
    url = f"https://mixkit.co/free-stock-video/{category.strip('/')}/"
    req = urllib.request.Request(url, headers=HEADERS)
    with urllib.request.urlopen(req, timeout=25) as resp:
        page = resp.read().decode("utf-8", errors="ignore")
    m = re.search(r'data-algolia-analytics-items-value="([^"]+)"', page)
    ids = []
    if m:
        try:
            items = json.loads(html.unescape(m.group(1)))
            ids = [str(it["item_id"]) for it in items if it.get("item_type") == "video"]
        except Exception:
            ids = []
    out = []
    for vid in ids[:limit]:
        out.append({
            "id": vid,
            "kind": "video",
            "source": "mixkit",
            "category": category,
            "url": f"https://assets.mixkit.co/videos/{vid}/{vid}-720.mp4",
            "url1080": f"https://assets.mixkit.co/videos/{vid}/{vid}-1080.mp4",
            "thumb": f"https://assets.mixkit.co/videos/{vid}/{vid}-thumb-360-0.jpg",
            "page": url,
            "author": "Mixkit contributor",
            "license": "Mixkit Free License",
        })
    print(json.dumps(out, indent=2, ensure_ascii=False))
    print(f"# {len(out)} Mixkit video candidates. Review thumbnails before use.", file=sys.stderr)


def _transcode_video(src_url: str, dst_mp4: Path, thumb_jpg: Path, start: float, duration: float):
    cmd = [
        "ffmpeg", "-y", "-v", "error",
        "-ss", str(max(0.0, float(start))),
        "-i", src_url,
        "-t", str(duration),
        "-an",
        "-vf", "scale=1280:720:force_original_aspect_ratio=increase,crop=1280:720,fps=30",
        "-c:v", "libx264", "-crf", "20", "-preset", "medium",
        "-pix_fmt", "yuv420p", "-movflags", "+faststart",
        str(dst_mp4),
    ]
    subprocess.run(cmd, check=True)
    subprocess.run(
        [
            "ffmpeg", "-y", "-v", "error",
            "-ss", "0.5", "-i", str(dst_mp4),
            "-frames:v", "1", "-q:v", "3",
            str(thumb_jpg),
        ],
        check=True,
    )


def cmd_download(manifest_path: Path, project_dir: Path, duration: float = 10.0, allow_unknown: bool = False):
    """
    manifest.json format (list or {"items": [...]}):
    [
      {"id": "city_wall", "kind": "video", "url": "https://...", "start": 0, "license": "CC BY 3.0", "credit": "..."},
      {"id": "bell_tower", "kind": "photo", "url": "https://...", "license": "CC0", "credit": "..."}
    ]
    """
    raw = json.loads(manifest_path.read_text(encoding="utf-8"))
    items = raw.get("items", raw) if isinstance(raw, dict) else raw
    photo_dir = project_dir / "public" / "photos"
    video_dir = project_dir / "public" / "videos"
    raw_dir = project_dir / "raw_data"
    photo_dir.mkdir(parents=True, exist_ok=True)
    video_dir.mkdir(parents=True, exist_ok=True)
    raw_dir.mkdir(parents=True, exist_ok=True)

    downloaded = []
    for it in items:
        pid = it["id"]
        url = it["url"]
        lic = it.get("license", "")
        if lic and not license_ok(lic) and not allow_unknown:
            print(f"SKIP {pid}: license not allowed ({lic})")
            continue
        kind = it.get("kind") or ("video" if re.search(r"\.(mp4|webm|ogv|mov)(\?|$)", url, re.I) else "photo")
        if kind == "video":
            out = video_dir / f"wiki_{pid}.mp4"
            thumb = raw_dir / f"thumb_wiki_{pid}.jpg"
            try:
                _transcode_video(url, out, thumb, it.get("start", 0.0), float(it.get("duration", duration)))
                print(f"OK VIDEO {pid}: {out.relative_to(project_dir)} [{lic}]")
                downloaded.append((f"VIDEO wiki_{pid}.mp4", thumb, lic))
            except Exception as e:
                print(f"FAIL VIDEO {pid}: {e}")
        else:
            out = photo_dir / f"wiki_{pid}.jpg"
            for attempt in range(3):
                try:
                    req = urllib.request.Request(url, headers=HEADERS)
                    with urllib.request.urlopen(req, timeout=25) as r:
                        out.write_bytes(r.read())
                    im = Image.open(out).convert("RGB")
                    im.save(out, quality=90)
                    print(f"OK PHOTO {pid}: {im.size} [{lic}]")
                    downloaded.append((f"PHOTO wiki_{pid}.jpg", out, lic))
                    break
                except Exception as e:
                    if attempt == 2:
                        print(f"FAIL PHOTO {pid}: {e}")

    if downloaded:
        pw, ph = 480, 320
        cols = 3
        rows = (len(downloaded) + cols - 1) // cols
        sheet = Image.new("RGB", (pw * cols, ph * rows), (18, 20, 24))
        for i, (label, p, lic) in enumerate(downloaded):
            im = Image.open(p).convert("RGB")
            im.thumbnail((pw, ph), Image.LANCZOS)
            bg = Image.new("RGB", (pw, ph), (22, 24, 28))
            bg.paste(im, ((pw - im.width) // 2, (ph - im.height) // 2))
            d = ImageDraw.Draw(bg)
            d.rectangle([0, 0, pw, 28], fill=(12, 14, 18))
            d.text((8, 6), f"{label} [{lic}]", fill=(240, 210, 140))
            sheet.paste(bg, ((i % cols) * pw, (i // cols) * ph))
        review = raw_dir / "wiki_photos_review.jpg"
        sheet.save(review, quality=88)
        print(f"Saved media QA review strip: {review}")


def main():
    ap = argparse.ArgumentParser(description="Video-first Wikimedia Commons & Mixkit media tool")
    sub = ap.add_subparsers(dest="cmd", required=True)

    s1 = sub.add_parser("search", help="Search Wikimedia Commons (defaults to video first)")
    s1.add_argument("--query", required=True)
    s1.add_argument("--kind", choices=["video", "photo"], default="video")
    s1.add_argument("--limit", type=int, default=10)
    s1.add_argument("--intitle", action="store_true")

    s_mix = sub.add_parser("search-mixkit", help="Search Mixkit Free License videos")
    s_mix.add_argument("--category", required=True)
    s_mix.add_argument("--limit", type=int, default=20)

    s2 = sub.add_parser("download", help="Download videos/photos from manifest and build QA review strip")
    s2.add_argument("--manifest", required=True)
    s2.add_argument("--project-dir", default=".")
    s2.add_argument("--duration", type=float, default=10.0)
    s2.add_argument("--allow-unknown", action="store_true")

    args = ap.parse_args()
    if args.cmd == "search":
        cmd_search(args.query, args.kind, args.limit, args.intitle)
    elif args.cmd == "search-mixkit":
        cmd_search_mixkit(args.category, args.limit)
    else:
        cmd_download(
            Path(args.manifest).resolve(),
            Path(args.project_dir).resolve(),
            duration=args.duration,
            allow_unknown=args.allow_unknown,
        )


if __name__ == "__main__":
    main()
