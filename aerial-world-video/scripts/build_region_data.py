#!/usr/bin/env python3
"""
Build a real satellite + DEM + vector dataset for an aerial region documentary.

Input : region_config.json  (see templates/region_config.example.json)
Output: <project>/public/data/region_satellite.jpg
        <project>/public/data/region_dem_16bit.png
        <project>/public/data/region_dem_float.bin
        <project>/public/data/region_vectors.json
        <project>/raw_data/preview_region_qa.jpg

Pipeline: Esri World Imagery tiles + Mapzen Terrarium DEM -> LAEA reprojection
-> country/all-land mask -> colour grade + ocean/space edge fade -> 16-bit
DEM (R/G elevation, B land mask) -> places / route in u,v coordinates.

Requires: python3 with numpy, opencv-python; network access to Esri/Mapzen.
No API key is required. Tiles are cached under raw_data/.
"""

import argparse
import json
import math
import os
import sys
import time
import urllib.request
from concurrent.futures import ThreadPoolExecutor, as_completed

import cv2
import numpy as np

COUNTRIES_URL = (
    "https://raw.githubusercontent.com/nvkelso/natural-earth-vector/master/"
    "geojson/ne_50m_admin_0_countries.geojson"
)

# Tier-2 regions where raw Natural Earth admin-0 country cutouts trigger severe border disputes.
DISPUTED_BORDER_GUARD = {
    "india": "Natural Earth embeds the McMahon Line (Zangnan/Arunachal) & Kashmir LoC, sparking strong controversy across both CN and IN audiences.",
    "ind": "Natural Earth embeds the McMahon Line (Zangnan/Arunachal) & Kashmir LoC, sparking strong controversy across both CN and IN audiences.",
    "china": "Natural Earth does NOT match China's official GS standard map (Zangnan, Aksai Chin, Taiwan, South China Sea nine-dash line).",
    "chn": "Natural Earth does NOT match China's official GS standard map (Zangnan, Aksai Chin, Taiwan, South China Sea nine-dash line).",
    "taiwan": "Sensitive sovereignty boundary; use official compliant GeoJSON or borderless natural landmass framing.",
    "twn": "Sensitive sovereignty boundary; use official compliant GeoJSON or borderless natural landmass framing.",
    "pakistan": "Natural Earth Kashmir boundary is actively disputed.",
    "pak": "Natural Earth Kashmir boundary is actively disputed.",
    "ukraine": "Active conflict & contested Crimea/Donbas borders in Natural Earth.",
    "ukr": "Active conflict & contested Crimea/Donbas borders in Natural Earth.",
    "russia": "Active conflict & contested Crimea/Kuril borders in Natural Earth.",
    "rus": "Active conflict & contested Crimea/Kuril borders in Natural Earth.",
    "israel": "Highly sensitive disputed borders (Palestine / Golan Heights).",
    "isr": "Highly sensitive disputed borders (Palestine / Golan Heights).",
    "palestine": "Highly sensitive disputed borders.",
    "pse": "Highly sensitive disputed borders.",
    "syria": "Disputed Golan Heights border.",
    "syr": "Disputed Golan Heights border.",
    "morocco": "Disputed Western Sahara border.",
    "mar": "Disputed Western Sahara border.",
    "western sahara": "Disputed Western Sahara territory.",
    "esh": "Disputed Western Sahara territory.",
    "cyprus": "Divided island with disputed boundary.",
    "cyp": "Divided island with disputed boundary.",
}


def check_geopolitical_guardrail(cfg, allow_disputed=False):
    if cfg.get("customCountriesGeojson"):
        return
    mask_cfg = cfg.get("mask", {})
    if mask_cfg.get("mode", "countries") == "all-land":
        return

    hits = []
    for raw in list(mask_cfg.get("countryNames", [])) + list(mask_cfg.get("isoA3", [])):
        key = str(raw).strip().lower()
        if key in DISPUTED_BORDER_GUARD:
            hits.append((raw, DISPUTED_BORDER_GUARD[key]))

    if not hits:
        return

    print("\n" + "=" * 78)
    print("[GEOPOLITICAL GUARDRAIL] High-sensitivity political border cutout detected!")
    for name, reason in hits:
        print(f"  - {name}: {reason}")
    print("\nRecommended safe alternatives (see references/geopolitical_safety.md):")
    print('  1. Switch to borderless natural geography: set mask.mode = "all-land" and')
    print("     focus on an undisputed natural unit (e.g. Peninsular India / Western Ghats)")
    print("     using mask.geoClipPolygonLonLat + mask.softGeoClipPx (e.g. 120).")
    print("  2. Or supply an official compliant boundary file via customCountriesGeojson.")
    print("  3. Only if explicitly confirmed by the user, re-run with --acknowledge-border-risk.")
    print("=" * 78 + "\n")
    if not allow_disputed:
        sys.exit(2)


def parse_args():
    ap = argparse.ArgumentParser()
    ap.add_argument("--config", required=True, help="region_config.json")
    ap.add_argument("--project-dir", default=".", help="Remotion project root")
    ap.add_argument("--force", action="store_true", help="re-download / rebuild")
    ap.add_argument(
        "--acknowledge-border-risk",
        action="store_true",
        help="Explicitly override the geopolitical guardrail for raw Natural Earth political cutouts",
    )
    return ap.parse_args()


def download_file(url, dest_path, retries=3):
    if os.path.exists(dest_path) and os.path.getsize(dest_path) > 0:
        return True
    os.makedirs(os.path.dirname(dest_path), exist_ok=True)
    headers = {"User-Agent": "AerialWorldVideo/1.0 (documentary data builder)"}
    for attempt in range(retries):
        try:
            req = urllib.request.Request(url, headers=headers)
            with urllib.request.urlopen(req, timeout=30) as resp:
                data = resp.read()
            tmp = dest_path + ".tmp"
            with open(tmp, "wb") as f:
                f.write(data)
            os.replace(tmp, dest_path)
            return True
        except Exception as exc:
            if attempt == retries - 1:
                print(f"  FAILED {url}: {exc}")
                return False
            time.sleep(0.6 * (attempt + 1))
    return False


def lonlat_to_laea(lon_deg, lat_deg, lon0, lat0):
    lon = np.radians(lon_deg)
    lat = np.radians(lat_deg)
    dlon = lon - lon0
    sin_lat0, cos_lat0 = math.sin(lat0), math.cos(lat0)
    sin_lat, cos_lat = np.sin(lat), np.cos(lat)
    cos_dlon = np.cos(dlon)
    denom = 1.0 + sin_lat0 * sin_lat + cos_lat0 * cos_lat * cos_dlon
    k = np.sqrt(2.0 / np.maximum(denom, 1e-12))
    x = k * cos_lat * np.sin(dlon)
    y = k * (cos_lat0 * sin_lat - sin_lat0 * cos_lat * cos_dlon)
    return x, y


def laea_to_lonlat(x, y, lon0, lat0):
    rho = np.hypot(x, y)
    c = 2.0 * np.arcsin(np.clip(rho / 2.0, 0.0, 1.0))
    sin_c, cos_c = np.sin(c), np.cos(c)
    sin_lat0, cos_lat0 = math.sin(lat0), math.cos(lat0)
    safe_rho = np.where(rho > 1e-12, rho, 1.0)
    sin_lat = cos_c * sin_lat0 + (y * sin_c * cos_lat0) / safe_rho
    lat = np.where(rho > 1e-12, np.arcsin(np.clip(sin_lat, -1.0, 1.0)), lat0)
    lon = np.where(
        rho > 1e-12,
        lon0 + np.arctan2(x * sin_c, safe_rho * cos_lat0 * cos_c - y * sin_lat0 * sin_c),
        lon0,
    )
    return np.degrees(lon), np.degrees(lat)


def lonlat_to_tile_xy(lon_deg, lat_deg, z):
    n = 2 ** z
    tx = (lon_deg + 180.0) / 360.0 * n
    lat_rad = np.radians(np.clip(lat_deg, -85.0, 85.0))
    ty = (1.0 - np.log(np.tan(lat_rad) + 1.0 / np.cos(lat_rad)) / math.pi) / 2.0 * n
    return tx, ty


def coord_str(lat, lon):
    ns = "N" if lat >= 0 else "S"
    ew = "E" if lon >= 0 else "W"
    return f"{abs(lat):.2f}°{ns} · {abs(lon):.2f}°{ew}"


def main():
    args = parse_args()
    project = os.path.abspath(args.project_dir)
    cfg = json.load(open(args.config, encoding="utf-8"))
    check_geopolitical_guardrail(cfg, allow_disputed=args.acknowledge_border_risk)

    raw_dir = os.path.join(project, "raw_data")
    out_dir = os.path.join(project, "public", "data")
    sat_dir = os.path.join(raw_dir, "tiles_sat")
    dem_dir = os.path.join(raw_dir, "tiles_dem")
    for d in (raw_dir, out_dir, sat_dir, dem_dir):
        os.makedirs(d, exist_ok=True)

    proj = cfg["projection"]
    lon0_deg, lat0_deg = float(proj["lon0"]), float(proj["lat0"])
    lon0, lat0 = math.radians(lon0_deg), math.radians(lat0_deg)

    bounds = cfg["bounds"]
    x_min, x_max = float(bounds["xMin"]), float(bounds["xMax"])
    y_min, y_max = float(bounds["yMin"]), float(bounds["yMax"])

    # Warn when the LAEA frame reaches past the antimeridian. The far edge
    # will be a dark space band; keep xMax before 180 or accept the band.
    corner_lons, _ = laea_to_lonlat(
        np.array([x_min, x_max, x_min, x_max]),
        np.array([y_min, y_min, y_max, y_max]),
        lon0, lat0,
    )
    if (corner_lons > 180.0).any() or (corner_lons < -180.0).any():
        print(f"  WARNING: LAEA frame crosses ±180 (corner lons {np.round(corner_lons, 1).tolist()}).")
        print("  The far edge will fade to a dark space band. Keep xMax inside the valid range.")

    tex_w = int(cfg["texture"]["width"])
    aspect = (x_max - x_min) / (y_max - y_min)
    tex_h = int(cfg["texture"].get("height") or round(tex_w / aspect))

    zoom = int(cfg["texture"].get("zoom") or 6)
    dl = cfg["download"]
    lon_dl_min, lon_dl_max = float(dl["lonMin"]), float(dl["lonMax"])
    lat_dl_min, lat_dl_max = float(dl["latMin"]), float(dl["latMax"])
    if lon_dl_max > 180.0 or lon_dl_min < -180.0:
        print("  WARNING: download lon range crosses ±180; clamping to [-180, 180].")
        print("  For antimeridian regions, split the config or shift the LAEA center.")
        lon_dl_min = max(-180.0, lon_dl_min)
        lon_dl_max = min(180.0, lon_dl_max)

    elev_cfg = cfg["elevation"]
    elev_min = float(elev_cfg.get("minMeters", -200))
    elev_max = float(elev_cfg["maxMeters"])
    ref_peak = float(elev_cfg.get("refPeakMeters", elev_max))
    dem_grid_w = int(cfg.get("demGridW", 512))
    dem_grid_h = int(round(dem_grid_w / aspect))

    print(f"[1/5] {cfg['regionName']} | LAEA {lon0_deg},{lat0_deg} | texture {tex_w}x{tex_h} | z={zoom}")

    countries_path = os.path.join(raw_dir, "countries.geojson")
    custom = cfg.get("customCountriesGeojson")
    if custom:
        countries_path = custom if os.path.isabs(custom) else os.path.join(project, custom)
        print(f"  using custom GeoJSON: {countries_path}")
    elif not os.path.exists(countries_path):
        if not download_file(COUNTRIES_URL, countries_path):
            raise RuntimeError("Could not download Natural Earth countries GeoJSON")

    tx_min_f, ty_min_f = lonlat_to_tile_xy(lon_dl_min, lat_dl_max, zoom)
    tx_max_f, ty_max_f = lonlat_to_tile_xy(lon_dl_max, lat_dl_min, zoom)
    tx_min, tx_max = int(math.floor(tx_min_f)), int(math.floor(tx_max_f))
    ty_min, ty_max = int(math.floor(ty_min_f)), int(math.floor(ty_max_f))
    max_tile = 2 ** zoom - 1
    tx_min, tx_max = max(0, min(max_tile, tx_min)), max(0, min(max_tile, tx_max))
    ty_min, ty_max = max(0, min(max_tile, ty_min)), max(0, min(max_tile, ty_max))
    coords = [(tx, ty) for ty in range(ty_min, ty_max + 1) for tx in range(tx_min, tx_max + 1)]
    print(f"[2/5] fetching {len(coords)} x 2 tiles ...")

    tasks = []
    for tx, ty in coords:
        tasks.append((
            f"https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{zoom}/{ty}/{tx}",
            os.path.join(sat_dir, f"{zoom}_{tx}_{ty}.jpg"),
        ))
        tasks.append((
            f"https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{zoom}/{tx}/{ty}.png",
            os.path.join(dem_dir, f"{zoom}_{tx}_{ty}.png"),
        ))

    done = failed = 0
    t0 = time.time()
    with ThreadPoolExecutor(max_workers=24) as ex:
        futs = [ex.submit(download_file, u, p) for u, p in tasks]
        for fut in as_completed(futs):
            if fut.result():
                done += 1
            else:
                failed += 1
            if (done + failed) % 250 == 0 or (done + failed) == len(tasks):
                print(f"  {done + failed}/{len(tasks)} ({failed} failed) {time.time() - t0:.1f}s")

    print("[3/5] stitching & reprojecting ...")
    mw = (tx_max - tx_min + 1) * 256
    mh = (ty_max - ty_min + 1) * 256
    sat_m = np.zeros((mh, mw, 3), dtype=np.uint8)
    dem_m = np.zeros((mh, mw), dtype=np.float32)

    for ty in range(ty_min, ty_max + 1):
        for tx in range(tx_min, tx_max + 1):
            px, py = (tx - tx_min) * 256, (ty - ty_min) * 256
            sp = os.path.join(sat_dir, f"{zoom}_{tx}_{ty}.jpg")
            if os.path.exists(sp):
                im = cv2.imread(sp, cv2.IMREAD_COLOR)
                if im is not None and im.shape[:2] == (256, 256):
                    sat_m[py:py + 256, px:px + 256] = im
            dp = os.path.join(dem_dir, f"{zoom}_{tx}_{ty}.png")
            if os.path.exists(dp):
                dm = cv2.imread(dp, cv2.IMREAD_COLOR)
                if dm is not None and dm.shape[:2] == (256, 256):
                    b = dm[:, :, 0].astype(np.float32)
                    g = dm[:, :, 1].astype(np.float32)
                    r = dm[:, :, 2].astype(np.float32)
                    dem_m[py:py + 256, px:px + 256] = (r * 256.0 + g + b / 256.0) - 32768.0

    xs = np.linspace(x_min, x_max, tex_w, dtype=np.float64)
    ys = np.linspace(y_max, y_min, tex_h, dtype=np.float64)
    xx, yy = np.meshgrid(xs, ys)
    lons, lats = laea_to_lonlat(xx, yy, lon0, lat0)
    tx_f, ty_f = lonlat_to_tile_xy(lons, lats, zoom)
    map_x = ((tx_f - tx_min) * 256.0).astype(np.float32)
    map_y = ((ty_f - ty_min) * 256.0).astype(np.float32)

    sat_laea = cv2.remap(
        sat_m, map_x, map_y, interpolation=cv2.INTER_CUBIC,
        borderMode=cv2.BORDER_CONSTANT, borderValue=(23, 12, 6),
    )
    dem_laea = cv2.remap(
        dem_m, map_x, map_y, interpolation=cv2.INTER_LINEAR,
        borderMode=cv2.BORDER_CONSTANT, borderValue=0.0,
    )

    print("[4/5] land mask + colour grade ...")
    with open(countries_path, "r", encoding="utf-8") as f:
        countries = json.load(f)

    def ring_to_pixels(ring):
        arr = np.asarray(ring, dtype=np.float64)
        x, y = lonlat_to_laea(arr[:, 0], arr[:, 1], lon0, lat0)
        px = np.round((x - x_min) / (x_max - x_min) * (tex_w - 1)).astype(np.int32)
        py = np.round((y_max - y) / (y_max - y_min) * (tex_h - 1)).astype(np.int32)
        return np.stack([px, py], axis=1)

    mask_cfg = cfg.get("mask", {})
    names = set(mask_cfg.get("countryNames", []))
    iso = set(mask_cfg.get("isoA3", []))
    mask_mode = mask_cfg.get("mode", "countries")
    assert mask_mode in ("countries", "all-land"), "mask.mode must be 'countries' or 'all-land'"
    all_land = mask_mode == "all-land"
    bbox_clip = mask_cfg.get("bboxLonLat")  # optional [lonMin, lonMax, latMin, latMax]
    clip_poly = mask_cfg.get("geoClipPolygonLonLat")
    soft_clip_px = int(mask_cfg.get("softGeoClipPx", 0))

    geo_clip_mask = np.full((tex_h, tex_w), 255, dtype=np.uint8)
    if clip_poly:
        geo_clip_mask[:] = 0
        cv2.fillPoly(geo_clip_mask, [ring_to_pixels(clip_poly)], 255)

    target_mask = np.zeros((tex_h, tex_w), dtype=np.uint8)
    other_mask = np.zeros((tex_h, tex_w), dtype=np.uint8)

    for feat in countries["features"]:
        props = feat.get("properties", {})
        name = props.get("NAME") or props.get("ADMIN") or ""
        code = props.get("ISO_A3") or ""
        geom = feat.get("geometry")
        if not geom:
            continue
        is_target = all_land or name in names or code in iso
        polys = geom["coordinates"] if geom["type"] == "MultiPolygon" else [geom["coordinates"]]
        for poly in polys:
            if not poly:
                continue
            outer = poly[0]
            plons = [pt[0] for pt in outer]
            plats = [pt[1] for pt in outer]
            if max(plons) < lon_dl_min - 2 or min(plons) > lon_dl_max + 2:
                continue
            if max(plats) < lat_dl_min - 2 or min(plats) > lat_dl_max + 2:
                continue
            in_bbox = True
            if bbox_clip:
                if max(plons) < bbox_clip[0] or min(plons) > bbox_clip[1] or max(plats) < bbox_clip[2] or min(plats) > bbox_clip[3]:
                    in_bbox = False
            target = target_mask if (is_target and in_bbox) else other_mask
            cv2.fillPoly(target, [ring_to_pixels(outer)], 255)
            for hole in poly[1:]:
                cv2.fillPoly(target, [ring_to_pixels(hole)], 0)

    if clip_poly:
        outside_clip = cv2.bitwise_and(target_mask, cv2.bitwise_not(geo_clip_mask))
        other_mask = cv2.bitwise_or(other_mask, outside_clip)
        if not soft_clip_px:
            target_mask = cv2.bitwise_and(target_mask, geo_clip_mask)

    target_soft = cv2.GaussianBlur(target_mask, (5, 5), 0.8).astype(np.float32) / 255.0
    if clip_poly and soft_clip_px > 0:
        k = (soft_clip_px | 1)
        clip_soft = cv2.GaussianBlur(geo_clip_mask, (k, k), 0).astype(np.float32) / 255.0
        target_soft *= clip_soft
        other_soft = np.clip((cv2.GaussianBlur(other_mask, (k, k), 0).astype(np.float32) / 255.0) * (1.0 - clip_soft * 0.85), 0.0, 1.0)
        target_mask = np.where(target_soft > 0.35, 255, 0).astype(np.uint8)
    else:
        other_soft = cv2.GaussianBlur(other_mask, (41, 41), 0).astype(np.float32) / 255.0

    sat_f = sat_laea.astype(np.float32) / 255.0
    sat_f = np.power(np.clip(sat_f, 1e-4, 1.0), 0.90)
    sat_f = np.clip((sat_f - 0.5) * 1.12 + 0.505, 0.0, 1.0)

    deep_ocean = np.array(
        [float(cfg.get("style", {}).get("oceanBgr", 42)) / 255.0,
         float(cfg.get("style", {}).get("oceanBgr2", 23)) / 255.0,
         float(cfg.get("style", {}).get("oceanBgr3", 10)) / 255.0],
        dtype=np.float32,
    )
    sat_f = sat_f * (1.0 - other_soft[:, :, None] * 0.88) + deep_ocean * (other_soft[:, :, None] * 0.88)

    u_grid = np.linspace(0, 1, tex_w, dtype=np.float32)[None, :]
    v_grid = np.linspace(0, 1, tex_h, dtype=np.float32)[:, None]
    edge_u = np.minimum(u_grid / 0.14, (1.0 - u_grid) / 0.14)
    edge_v = np.minimum(v_grid / 0.14, (1.0 - v_grid) / 0.14)
    edge_fade = np.clip(np.minimum(edge_u, edge_v), 0.0, 1.0)
    edge_fade = edge_fade * edge_fade * (3.0 - 2.0 * edge_fade)
    space_bgr = np.array(
        [float(cfg.get("style", {}).get("spaceBgr", 22)) / 255.0,
         float(cfg.get("style", {}).get("spaceBgr2", 12)) / 255.0,
         float(cfg.get("style", {}).get("spaceBgr3", 6)) / 255.0],
        dtype=np.float32,
    )
    sat_f = sat_f * edge_fade[:, :, None] + space_bgr * (1.0 - edge_fade[:, :, None])
    sat_out = np.clip(sat_f * 255.0, 0, 255).astype(np.uint8)

    dem_clean = np.where(target_mask > 128, np.clip(dem_laea, 0.0, elev_max), 0.0).astype(np.float32)
    norm = np.clip((dem_clean - elev_min) / (elev_max - elev_min), 0.0, 1.0)
    val16 = np.round(norm * 65535.0).astype(np.uint16)
    dem_r = ((val16 >> 8) & 0xFF).astype(np.uint8)
    dem_g = (val16 & 0xFF).astype(np.uint8)
    dem_b = (target_soft * 255.0).astype(np.uint8)
    dem_png = np.stack([dem_b, dem_g, dem_r], axis=2)

    prefix = cfg.get("outputPrefix", "region")
    cv2.imwrite(os.path.join(out_dir, f"{prefix}_satellite.jpg"), sat_out, [int(cv2.IMWRITE_JPEG_QUALITY), 92])
    cv2.imwrite(os.path.join(out_dir, f"{prefix}_dem_16bit.png"), dem_png)
    dem_small = cv2.resize(dem_clean, (dem_grid_w, dem_grid_h), interpolation=cv2.INTER_AREA).astype(np.float32)
    dem_small.tofile(os.path.join(out_dir, f"{prefix}_dem_float.bin"))

    print("[5/5] places + route ...")

    def sample_dem_uv(u, v):
        px = int(np.clip(round(u * (tex_w - 1)), 0, tex_w - 1))
        py = int(np.clip(round(v * (tex_h - 1)), 0, tex_h - 1))
        return float(dem_clean[py, px])

    def lonlat_to_uv(lon, lat):
        x, y = lonlat_to_laea(lon, lat, lon0, lat0)
        return (x - x_min) / (x_max - x_min), (y_max - y) / (y_max - y_min)

    places = {}
    for p in cfg.get("places", []):
        lon, lat = float(p["lon"]), float(p["lat"])
        u, v = lonlat_to_uv(lon, lat)
        places[p.get("id") or p["zh"]] = {
            "zh": p["zh"],
            "en": p.get("en", ""),
            "lon": lon,
            "lat": lat,
            "u": round(float(u), 5),
            "v": round(float(v), 5),
            "elev": round(sample_dem_uv(u, v), 1),
            "kind": p.get("kind", "city"),
            "coordStr": p.get("coordStr") or coord_str(lat, lon),
        }

    route_uv = []
    for pt in cfg.get("route", []):
        lon, lat = float(pt[0]), float(pt[1])
        u, v = lonlat_to_uv(lon, lat)
        route_uv.append([round(float(u), 5), round(float(v), 5), round(sample_dem_uv(u, v), 1)])

    if not route_uv and places:
        for p in places.values():
            route_uv.append([p["u"], p["v"], p["elev"]])

    vectors = {
        "meta": {
            "regionName": cfg.get("regionName", ""),
            "regionNameEn": cfg.get("regionNameEn", ""),
            "lon0": lon0_deg,
            "lat0": lat0_deg,
            "xMin": x_min,
            "xMax": x_max,
            "yMin": y_min,
            "yMax": y_max,
            "texW": tex_w,
            "texH": tex_h,
            "aspect": round(tex_w / tex_h, 6),
            "demGridW": dem_grid_w,
            "demGridH": dem_grid_h,
            "elevMin": elev_min,
            "elevMax": elev_max,
            "refPeak": ref_peak,
            "maskMode": mask_mode,
        },
        "places": places,
        "route": route_uv,
    }
    with open(os.path.join(out_dir, f"{prefix}_vectors.json"), "w", encoding="utf-8") as f:
        json.dump(vectors, f, ensure_ascii=False, indent=2)

    pw = 1280
    ph = int(pw * tex_h / tex_w)
    prev = cv2.resize(sat_out, (pw, ph))
    if route_uv:
        pts = np.array([[int(p[0] * (pw - 1)), int(p[1] * (ph - 1))] for p in route_uv], dtype=np.int32)
        cv2.polylines(prev, [pts], False, (80, 210, 255), 3, cv2.LINE_AA)
    for pl in places.values():
        px, py = int(pl["u"] * (pw - 1)), int(pl["v"] * (ph - 1))
        col = (60, 210, 255) if pl["kind"] in ("stop", "landmark") else (240, 240, 240)
        cv2.circle(prev, (px, py), 6 if pl["kind"] == "stop" else 4, col, -1)
    qa_path = os.path.join(raw_dir, "preview_region_qa.jpg")
    cv2.imwrite(qa_path, prev, [int(cv2.IMWRITE_JPEG_QUALITY), 90])

    print(f"DONE | DEM max={dem_clean.max():.1f}m | {len(places)} places | {len(route_uv)} route points")
    print(f"QA: {qa_path}")


if __name__ == "__main__":
    main()
