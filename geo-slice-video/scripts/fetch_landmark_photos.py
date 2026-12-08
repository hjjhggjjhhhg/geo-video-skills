#!/usr/bin/env python3
"""
Wikimedia Commons & Mixkit Real Landmark Media Finder (VIDEO-FIRST, photo fallback)
and 2:3 Focal Cropper (Part of geo-slice-video skill).

Default search priority:
  1. Real-world licensed VIDEO (Wikimedia Commons CC0/PD/CC BY, or Mixkit Free License)
  2. Real-world licensed PHOTO (Wikimedia Commons CC0/PD/CC BY) when no accurate video exists

Subcommands:
  1) search: Query Wikimedia Commons (defaults to --kind video; use --kind photo as fallback).
     Usage:
       python3 fetch_landmark_photos.py search --query "Grand Canyon Arizona" --limit 10
       python3 fetch_landmark_photos.py search --query "Grand Canyon Arizona" --kind photo --limit 10

  2) search-mixkit: Query Mixkit Free License stock videos by category.
     Usage:
       python3 fetch_landmark_photos.py search-mixkit --category mountains --limit 20

  3) prepare: Download verified videos/photos from a JSON manifest, focal-crop to 900x1350
     (2:3 vertical with margin for smooth motion/zoom), save videos into <project>/public/videos/
     and photos into <project>/public/photos/, and assemble a visual QA review strip at
     <project>/raw_data/photos_review_strip.jpg.
     Manifest format:
       [
         { "id": "grand_canyon", "kind": "video", "url": "https://...", "start": 0, "cx": 0.50, "cy": 0.50, "license": "CC BY 3.0" },
         { "id": "rockies", "kind": "photo", "url": "https://...", "cx": 0.50, "cy": 0.50, "license": "CC0" }
       ]
     Usage:
       python3 fetch_landmark_photos.py prepare --manifest photos_manifest.json --project-dir /path/to/project
"""

import argparse
import html
import json
import os
import re
import subprocess
import sys
import time
import urllib.parse
import urllib.request

import cv2
import numpy as np

HEADERS = {"User-Agent": "GeoSliceVideoBuilder/3.0 (https://commons.wikimedia.org)"}
TARGET_W, TARGET_H = 900, 1350
TARGET_AR = TARGET_W / TARGET_H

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


def cmd_search(args):
    ft = "video" if args.kind == "video" else "bitmap"
    q = f'intitle:"{args.query}"' if args.intitle else args.query
    url = "https://commons.wikimedia.org/w/api.php?" + urllib.parse.urlencode({
        "action": "query",
        "generator": "search",
        "gsrnamespace": "6",
        "gsrsearch": f"filetype:{ft} {q}",
        "gsrlimit": str(args.limit),
        "prop": "imageinfo",
        "iiprop": "url|size|mime|extmetadata|dimensions",
        "iiurlwidth": str(args.width),  # Must be standard Wikimedia width: 1280 or 1920
        "format": "json",
    })
    req = urllib.request.Request(url, headers=HEADERS)
    with urllib.request.urlopen(req, timeout=25) as r:
        data = json.loads(r.read().decode("utf-8"))

    pages = data.get("query", {}).get("pages", {})
    found = 0
    for p in pages.values():
        ii = (p.get("imageinfo") or [{}])[0]
        w, h = ii.get("width", 0) or 0, ii.get("height", 0) or 0
        mime = ii.get("mime", "")
        meta = ii.get("extmetadata", {})
        lic = strip_html((meta.get("LicenseShortName", {}) or {}).get("value", ""))
        author = strip_html((meta.get("Artist", {}) or {}).get("value", ""))
        if not license_ok(lic):
            continue

        if args.kind == "video":
            if w >= 640 and h >= 480:
                dur = ii.get("duration") or 0
                orient = "PORTRAIT" if h > w else "LANDSCAPE"
                print(
                    f"[VIDEO {orient} {w}x{h} {dur:.1f}s | {lic} | {author}] {p['title']}\n"
                    f"  URL: {ii.get('url', '')}\n"
                    f"  THUMB: {ii.get('thumburl') or ii.get('url', '')}"
                )
                found += 1
        else:
            thumb = ii.get("thumburl") or ii.get("url", "")
            if mime == "image/jpeg" and w >= 1200 and h >= 900 and (w / max(h, 1)) < 2.3:
                orient = "PORTRAIT" if h > w else "LANDSCAPE"
                print(
                    f"[PHOTO {orient} {w}x{h} | {lic} | {author}] {p['title']}\n"
                    f"  URL: {thumb}"
                )
                found += 1

    if found == 0:
        if args.kind == "video":
            print(
                "No matching licensed video found on Wikimedia. "
                "Try shorter keywords, `search-mixkit`, or fallback to `--kind photo`."
            )
        else:
            print("No matching high-res licensed JPEG found. Try shorter keywords (e.g. landmark name + country).")


def cmd_search_mixkit(args):
    url = f"https://mixkit.co/free-stock-video/{args.category.strip('/')}/"
    req = urllib.request.Request(url, headers=HEADERS)
    with urllib.request.urlopen(req, timeout=25) as r:
        page = r.read().decode("utf-8", errors="ignore")
    m = re.search(r'data-algolia-analytics-items-value="([^"]+)"', page)
    ids = []
    if m:
        try:
            items = json.loads(html.unescape(m.group(1)))
            ids = [str(it["item_id"]) for it in items if it.get("item_type") == "video"]
        except Exception:
            ids = []
    out = []
    for vid in ids[: args.limit]:
        out.append({
            "id": vid,
            "kind": "video",
            "source": "mixkit",
            "category": args.category,
            "url": f"https://assets.mixkit.co/videos/{vid}/{vid}-720.mp4",
            "url1080": f"https://assets.mixkit.co/videos/{vid}/{vid}-1080.mp4",
            "thumb": f"https://assets.mixkit.co/videos/{vid}/{vid}-thumb-360-0.jpg",
            "page": url,
            "author": "Mixkit contributor",
            "license": "Mixkit Free License",
        })
    print(json.dumps(out, indent=2, ensure_ascii=False))
    print(f"# {len(out)} Mixkit video candidates. Review thumbnails before use.", file=sys.stderr)


def _prepare_video(url: str, dst_mp4: str, thumb_jpg: str, start: float, duration: float, cx_frac: float, cy_frac: float):
    # Scale to cover 900x1350, then focal-crop around (cx_frac, cy_frac)
    vf = (
        f"scale={TARGET_W}:{TARGET_H}:force_original_aspect_ratio=increase,"
        f"crop={TARGET_W}:{TARGET_H}:"
        f"max(0\\,min(iw-{TARGET_W}\\,iw*{cx_frac:.4f}-{TARGET_W}/2)):"
        f"max(0\\,min(ih-{TARGET_H}\\,ih*{cy_frac:.4f}-{TARGET_H}/2)),"
        f"fps=30"
    )
    cmd = [
        "ffmpeg", "-y", "-v", "error",
        "-ss", str(max(0.0, float(start))),
        "-i", url,
        "-t", str(duration),
        "-an",
        "-vf", vf,
        "-c:v", "libx264", "-crf", "20", "-preset", "medium",
        "-pix_fmt", "yuv420p", "-movflags", "+faststart",
        dst_mp4,
    ]
    subprocess.run(cmd, check=True)
    subprocess.run(
        [
            "ffmpeg", "-y", "-v", "error",
            "-ss", "0.5", "-i", dst_mp4,
            "-frames:v", "1", "-q:v", "3",
            thumb_jpg,
        ],
        check=True,
    )


def cmd_prepare(args):
    with open(args.manifest, "r", encoding="utf-8") as f:
        raw = json.load(f)
    items = raw.get("items", raw) if isinstance(raw, dict) else raw

    cand_dir = os.path.join(args.project_dir, "raw_data", "photo_candidates")
    dst_photo_dir = os.path.join(args.project_dir, "public", "photos")
    dst_video_dir = os.path.join(args.project_dir, "public", "videos")
    os.makedirs(cand_dir, exist_ok=True)
    os.makedirs(dst_photo_dir, exist_ok=True)
    os.makedirs(dst_video_dir, exist_ok=True)

    thumbs = []
    for item in items:
        pid = item["id"]
        url = item["url"]
        lic = item.get("license", "")
        if lic and not license_ok(lic) and not args.allow_unknown:
            print(f"SKIP {pid}: license not allowed ({lic})")
            continue
        cx_frac = float(item.get("cx", 0.5))
        cy_frac = float(item.get("cy", 0.5))
        kind = item.get("kind") or ("video" if re.search(r"\.(mp4|webm|ogv|mov)(\?|$)", url, re.I) else "photo")

        if kind == "video":
            out_mp4 = os.path.join(dst_video_dir, f"{pid}.mp4")
            thumb_jpg = os.path.join(cand_dir, f"{pid}_thumb.jpg")
            _prepare_video(
                url,
                out_mp4,
                thumb_jpg,
                start=float(item.get("start", 0.0)),
                duration=float(item.get("duration", args.duration)),
                cx_frac=cx_frac,
                cy_frac=cy_frac,
            )
            thumb_img = cv2.imread(thumb_jpg)
            if thumb_img is not None:
                thumbs.append(cv2.resize(thumb_img, (300, 450)))
            print(f"Prepared VIDEO {pid}.mp4 (-> {TARGET_W}x{TARGET_H}, focus=({cx_frac},{cy_frac}))")
            continue

        raw_path = os.path.join(cand_dir, f"{pid}_raw.jpg")
        if not (os.path.exists(raw_path) and os.path.getsize(raw_path) > 10000):
            for attempt in range(3):
                try:
                    req = urllib.request.Request(url, headers=HEADERS)
                    with urllib.request.urlopen(req, timeout=30) as resp:
                        data = resp.read()
                    with open(raw_path, "wb") as wf:
                        wf.write(data)
                    print(f"Downloaded {pid} ({len(data)//1024} KB)")
                    break
                except Exception as e:
                    print(f"Retry {pid} ({attempt+1}/3): {e}")
                    time.sleep(1.5)

        img = cv2.imread(raw_path)
        if img is None:
            raise RuntimeError(f"Failed to read downloaded image for {pid}: {raw_path}")

        h, w = img.shape[:2]
        ar = w / h
        if ar > TARGET_AR:
            crop_h = h
            crop_w = int(round(h * TARGET_AR))
            cx = int(round(w * cx_frac))
            x0 = max(0, min(w - crop_w, cx - crop_w // 2))
            cropped = img[0:crop_h, x0:x0 + crop_w]
        else:
            crop_w = w
            crop_h = int(round(w / TARGET_AR))
            cy = int(round(h * cy_frac))
            y0 = max(0, min(h - crop_h, cy - crop_h // 2))
            cropped = img[y0:y0 + crop_h, 0:crop_w]

        out = cv2.resize(cropped, (TARGET_W, TARGET_H), interpolation=cv2.INTER_LANCZOS4)
        out_path = os.path.join(dst_photo_dir, f"{pid}.jpg")
        cv2.imwrite(out_path, out, [int(cv2.IMWRITE_JPEG_QUALITY), 93])
        thumbs.append(cv2.resize(out, (300, 450)))
        print(f"Cropped PHOTO {pid}.jpg ({w}x{h} -> {TARGET_W}x{TARGET_H}, focus=({cx_frac},{cy_frac}))")

    if thumbs:
        strip_path = os.path.join(args.project_dir, "raw_data", "photos_review_strip.jpg")
        cv2.imwrite(strip_path, np.hstack(thumbs), [int(cv2.IMWRITE_JPEG_QUALITY), 90])
        print(f"Visual QA review strip saved: {strip_path}")


def main():
    p = argparse.ArgumentParser(description="Video-first Wikimedia Commons & Mixkit landmark media tool")
    sub = p.add_subparsers(dest="cmd", required=True)

    ps = sub.add_parser("search", help="Search Wikimedia Commons (defaults to video first)")
    ps.add_argument("--query", required=True)
    ps.add_argument("--kind", choices=["video", "photo"], default="video")
    ps.add_argument("--limit", type=int, default=10)
    ps.add_argument("--width", type=int, default=1920, choices=[1280, 1920])
    ps.add_argument("--intitle", action="store_true")
    ps.set_defaults(func=cmd_search)

    pm = sub.add_parser("search-mixkit", help="Search Mixkit Free License videos")
    pm.add_argument("--category", required=True)
    pm.add_argument("--limit", type=int, default=20)
    pm.set_defaults(func=cmd_search_mixkit)

    pp = sub.add_parser("prepare", help="Download and 2:3 crop videos/photos from manifest")
    pp.add_argument("--manifest", required=True)
    pp.add_argument("--project-dir", required=True)
    pp.add_argument("--duration", type=float, default=6.0)
    pp.add_argument("--allow-unknown", action="store_true")
    pp.set_defaults(func=cmd_prepare)

    args = p.parse_args()
    args.func(args)


if __name__ == "__main__":
    main()
