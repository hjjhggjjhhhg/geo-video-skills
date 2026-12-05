#!/usr/bin/env python3
"""
License-safe media sourcing for aerial region documentaries.

Sources
  wikimedia : Wikimedia Commons API (CC0 / Public domain / CC BY 1.0-4.0)
  mixkit    : Mixkit Free License (no attribution required)

Commands
  search-wikimedia --query "Sydney Opera House" --kind video --limit 20
  search-mixkit    --category koala --limit 30
  download         --manifest media_manifest.json --project-dir . --credits CREDITS.md

The search commands only *report* candidates. Review thumbnails / licenses
before adding them to the manifest. `download` refuses CC BY-SA, NC, ND and
unknown licenses unless --allow-unknown is passed.

Requires: python3, ffmpeg, Pillow, network access.
"""

import argparse
import html
import json
import os
import re
import subprocess
import sys
import urllib.parse
import urllib.request

UA = "AerialWorldVideo/1.0 (licensed media sourcing; local research)"
ALLOWED = re.compile(r"^(CC0|Public domain|CC BY(?: [0-9.]+(?: AU)?)?|Mixkit Free License)$", re.I)
BAD = re.compile(r"(-SA|NC|ND|NonCommercial|NoDerivatives|ShareAlike)", re.I)


def api_get(url):
    req = urllib.request.Request(url, headers={"User-Agent": UA})
    with urllib.request.urlopen(req, timeout=40) as resp:
        return json.loads(resp.read().decode("utf-8"))


def fetch_html(url):
    req = urllib.request.Request(url, headers={"User-Agent": UA})
    with urllib.request.urlopen(req, timeout=40) as resp:
        return resp.read().decode("utf-8", errors="ignore")


def strip_html(s):
    return html.unescape(re.sub(r"<[^>]+>", "", s or "")).strip()


def license_ok(name):
    name = (name or "").strip()
    if BAD.search(name):
        return False
    return bool(ALLOWED.match(name))


def cmd_search_wikimedia(args):
    kind = "video" if args.kind == "video" else "bitmap"
    search = f'intitle:"{args.query}"' if args.intitle else args.query
    params = {
        "action": "query",
        "generator": "search",
        "gsrsearch": f"filetype:{kind} {search}",
        "gsrnamespace": "6",
        "gsrlimit": str(args.limit),
        "prop": "imageinfo",
        "iiprop": "url|size|mime|extmetadata|dimensions",
        "iiurlwidth": "1920",
        "format": "json",
    }
    url = "https://commons.wikimedia.org/w/api.php?" + urllib.parse.urlencode(params)
    data = api_get(url)
    pages = data.get("query", {}).get("pages", {})
    out = []
    for p in pages.values():
        ii = p.get("imageinfo", [{}])[0]
        md = ii.get("extmetadata", {})
        lic = strip_html(md.get("LicenseShortName", {}).get("value", ""))
        if not license_ok(lic):
            continue
        out.append({
            "title": p.get("title", ""),
            "kind": args.kind,
            "source": "wikimedia",
            "url": ii.get("url"),
            "thumb": ii.get("thumburl") or ii.get("url"),
            "page": ii.get("descriptionurl"),
            "author": strip_html(md.get("Artist", {}).get("value", "")),
            "license": lic,
            "licenseUrl": strip_html(md.get("LicenseUrl", {}).get("value", "")),
            "width": ii.get("width"),
            "height": ii.get("height"),
            "durationSec": ii.get("duration"),
            "bytes": ii.get("size"),
        })
    out.sort(key=lambda x: (-(x.get("width") or 0), -(x.get("durationSec") or 0)))
    print(json.dumps({"query": args.query, "kind": args.kind, "items": out}, ensure_ascii=False, indent=2))
    print(f"# {len(out)} allowed results (CC0 / PD / CC BY / Mixkit only)", file=sys.stderr)


def cmd_search_mixkit(args):
    url = f"https://mixkit.co/free-stock-video/{args.category.strip('/')}/"
    page = fetch_html(url)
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
            "licenseUrl": "https://mixkit.co/license/",
        })
    print(json.dumps({"category": args.category, "items": out}, ensure_ascii=False, indent=2))
    print(f"# {len(out)} Mixkit candidates. Review thumbnails before use.", file=sys.stderr)


def ffmpeg_video(src, dst, start, duration):
    cmd = [
        "ffmpeg", "-y", "-v", "error",
        "-ss", str(max(0.0, float(start))), "-i", src,
        "-t", str(duration), "-an",
        "-vf", "scale=1280:720:force_original_aspect_ratio=increase,crop=1280:720,fps=30",
        "-c:v", "libx264", "-crf", "20", "-preset", "medium",
        "-pix_fmt", "yuv420p", "-movflags", "+faststart", dst,
    ]
    subprocess.run(cmd, check=True)


def download_photo(src, dst):
    from PIL import Image
    tmp = dst + ".src"
    req = urllib.request.Request(src, headers={"User-Agent": UA})
    with urllib.request.urlopen(req, timeout=60) as resp, open(tmp, "wb") as f:
        f.write(resp.read())
    im = Image.open(tmp).convert("RGB")
    w, h = im.size
    target = 16 / 9
    if w / h > target:
        nw = int(h * target)
        im = im.crop(((w - nw) // 2, 0, (w + nw) // 2, h))
    else:
        nh = int(w / target)
        im = im.crop((0, (h - nh) // 2, w, (h + nh) // 2))
    im = im.resize((1600, 900), Image.LANCZOS)
    im.save(dst, quality=90, optimize=True)
    os.remove(tmp)


def cmd_download(args):
    project = os.path.abspath(args.project_dir)
    manifest = json.load(open(args.manifest, encoding="utf-8"))
    video_dir = os.path.join(project, args.video_dir)
    photo_dir = os.path.join(project, args.photo_dir)
    os.makedirs(video_dir, exist_ok=True)
    os.makedirs(photo_dir, exist_ok=True)

    resolved = []
    for item in manifest.get("items", []):
        lic = item.get("license", "")
        if not license_ok(lic) and not args.allow_unknown:
            print(f"SKIP {item.get('id')}: license not allowed: {lic}")
            continue
        ident = item.get("id") or re.sub(r"[^a-z0-9]+", "-", item.get("title", "media").lower())[:40]
        kind = item.get("kind", "video")
        if kind == "video":
            dst = os.path.join(video_dir, f"{ident}.mp4")
            ffmpeg_video(item["url"], dst, item.get("start", 0), args.duration)
        else:
            dst = os.path.join(photo_dir, f"{ident}.jpg")
            download_photo(item.get("thumb") or item["url"], dst)
        resolved.append({**item, "id": ident, "localPath": os.path.relpath(dst, project)})
        print(f"OK {ident} -> {os.path.relpath(dst, project)}")

    out_manifest = os.path.join(project, "raw_data", "media_manifest.json")
    os.makedirs(os.path.dirname(out_manifest), exist_ok=True)
    json.dump({"items": resolved}, open(out_manifest, "w", encoding="utf-8"), ensure_ascii=False, indent=2)

    credits = [
        "# 素材来源与授权\n",
        "本文件由 `fetch_licensed_media.py` 生成。发布时请保留片尾鸣谢或把本文件放入视频简介。\n",
        "| 文件 | 用途/标题 | 来源 | 作者 | 授权 |",
        "| --- | --- | --- | --- | --- |",
    ]
    needs_attr = False
    for it in resolved:
        lic = it.get("license", "")
        if "CC BY" in lic.upper():
            needs_attr = True
        credits.append(
            f"| `{it['localPath']}` | {it.get('title') or it.get('id')} | "
            f"[来源]({it.get('page') or it.get('url')}) | {it.get('author') or '-'} | {lic} |"
        )
    credits.append("\n## 授权说明\n")
    credits.append("- CC0 / Public domain：可自由使用，无需署名。")
    credits.append("- CC BY 2.0/2.5/3.0/4.0：必须署名作者与许可证；已在片尾鸣谢中列出。")
    credits.append("- Mixkit Free License：可商用、免署名；不要转售原始素材。")
    credits.append("- 未使用 CC BY-SA / NC / ND 或来源不明的素材。")
    if needs_attr:
        credits.append("\n> 本片包含 CC BY 素材，**请勿删除片尾鸣谢**。")
    with open(os.path.join(project, args.credits), "w", encoding="utf-8") as f:
        f.write("\n".join(credits) + "\n")
    print(f"Wrote {out_manifest} and {args.credits} ({len(resolved)} items)")


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    sub = ap.add_subparsers(dest="cmd", required=True)

    w = sub.add_parser("search-wikimedia")
    w.add_argument("--query", required=True)
    w.add_argument("--kind", choices=["video", "photo"], default="video")
    w.add_argument("--limit", type=int, default=20)
    w.add_argument("--intitle", action="store_true", help="match the file title only (better for landmarks)")
    w.set_defaults(func=cmd_search_wikimedia)

    m = sub.add_parser("search-mixkit")
    m.add_argument("--category", required=True, help="e.g. koala, kangaroo, coral-reef, australia")
    m.add_argument("--limit", type=int, default=30)
    m.set_defaults(func=cmd_search_mixkit)

    d = sub.add_parser("download")
    d.add_argument("--manifest", required=True)
    d.add_argument("--project-dir", default=".")
    d.add_argument("--video-dir", default="public/videos")
    d.add_argument("--photo-dir", default="public/photos")
    d.add_argument("--credits", default="CREDITS.md")
    d.add_argument("--duration", type=float, default=12.0)
    d.add_argument("--allow-unknown", action="store_true")
    d.set_defaults(func=cmd_download)

    args = ap.parse_args()
    args.func(args)


if __name__ == "__main__":
    main()
