#!/usr/bin/env python3
"""
Wikimedia Commons Real Landmark Photo Finder & 2:3 Focal Cropper (Part of geo-slice-video skill).

Subcommands:
  1) search: Query Wikimedia Commons for high-resolution real landmark photographs.
     Always returns valid standard thumbnail widths (1280px or 1920px) to avoid HTTP 400 errors.
     Usage:
       python3 fetch_landmark_photos.py search --query "Grand Canyon Arizona" --limit 8

  2) prepare: Download verified photos from a JSON manifest, focal-crop to 900x1350 (2:3 vertical
     with margin for smooth Ken Burns zoom), save into <project>/public/photos/, and assemble a
     visual QA review strip at <project>/raw_data/photos_review_strip.jpg.
     Manifest format:
       [
         { "id": "grand_canyon", "url": "https://...", "cx": 0.50, "cy": 0.50 },
         ...
       ]
     Usage:
       python3 fetch_landmark_photos.py prepare --manifest photos_manifest.json --project-dir /path/to/project
"""

import argparse
import json
import os
import time
import urllib.parse
import urllib.request

import cv2
import numpy as np

HEADERS = {"User-Agent": "GeoSliceVideoBuilder/2.0 (https://commons.wikimedia.org)"}
TARGET_W, TARGET_H = 900, 1350
TARGET_AR = TARGET_W / TARGET_H


def cmd_search(args):
    url = "https://commons.wikimedia.org/w/api.php?" + urllib.parse.urlencode({
        "action": "query",
        "generator": "search",
        "gsrnamespace": "6",
        "gsrsearch": args.query,
        "gsrlimit": str(args.limit),
        "prop": "imageinfo",
        "iiprop": "url|size|mime",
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
        w, h = ii.get("width", 0), ii.get("height", 0)
        mime = ii.get("mime", "")
        thumb = ii.get("thumburl") or ii.get("url", "")
        if mime == "image/jpeg" and w >= 1200 and h >= 900 and (w / max(h, 1)) < 2.3:
            orient = "PORTRAIT" if h > w else "LANDSCAPE"
            print(f"[{orient} {w}x{h}] {p['title']}\n  URL: {thumb}")
            found += 1
    if found == 0:
        print("No matching high-res JPEG found. Try shorter keywords (e.g. landmark name + country).")


def cmd_prepare(args):
    with open(args.manifest, "r", encoding="utf-8") as f:
        items = json.load(f)

    cand_dir = os.path.join(args.project_dir, "raw_data", "photo_candidates")
    dst_dir = os.path.join(args.project_dir, "public", "photos")
    os.makedirs(cand_dir, exist_ok=True)
    os.makedirs(dst_dir, exist_ok=True)

    thumbs = []
    for item in items:
        pid = item["id"]
        url = item["url"]
        cx_frac = float(item.get("cx", 0.5))
        cy_frac = float(item.get("cy", 0.5))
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
        out_path = os.path.join(dst_dir, f"{pid}.jpg")
        cv2.imwrite(out_path, out, [int(cv2.IMWRITE_JPEG_QUALITY), 93])
        thumbs.append(cv2.resize(out, (300, 450)))
        print(f"Cropped {pid}.jpg ({w}x{h} -> {TARGET_W}x{TARGET_H}, focus=({cx_frac},{cy_frac}))")

    if thumbs:
        strip_path = os.path.join(args.project_dir, "raw_data", "photos_review_strip.jpg")
        cv2.imwrite(strip_path, np.hstack(thumbs), [int(cv2.IMWRITE_JPEG_QUALITY), 90])
        print(f"Visual QA review strip saved: {strip_path}")


def main():
    p = argparse.ArgumentParser(description="Wikimedia Commons landmark photo tool")
    sub = p.add_subparsers(dest="cmd", required=True)

    ps = sub.add_parser("search")
    ps.add_argument("--query", required=True)
    ps.add_argument("--limit", type=int, default=10)
    ps.add_argument("--width", type=int, default=1920, choices=[1280, 1920])
    ps.set_defaults(func=cmd_search)

    pp = sub.add_parser("prepare")
    pp.add_argument("--manifest", required=True)
    pp.add_argument("--project-dir", required=True)
    pp.set_defaults(func=cmd_prepare)

    args = p.parse_args()
    args.func(args)


if __name__ == "__main__":
    main()
