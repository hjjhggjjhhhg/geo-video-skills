#!/usr/bin/env python3
"""
Universal 3D Geographic Slice Video Data Builder (Part of geo-slice-video skill).

Driven completely by a region_config.json file. Supports BOTH:
  - sliceAxis = "meridian": North-South vertical cut along central meridian lon0 (X=0 in LAEA)
  - sliceAxis = "parallel": West-East horizontal cut along central parallel lat0 (Y=0 in LAEA)

Also supports two mask modes:
  - mask.mode = "countries" (default): isolate named countries (with geopolitical guardrail on disputed Natural Earth borders)
  - mask.mode = "all-land": borderless natural landmass mask (recommended for continents, subregions, and border-sensitive areas)

Downloads real cloudless Esri World Imagery + AWS Mapzen Terrarium DEM tiles + Natural Earth GeoJSON,
reprojects into a unified Lambert Azimuthal Equal-Area (LAEA) grid, and exports into <project>/public/data/:
  - region_satellite.jpg   (Color-graded, land-masked satellite texture)
  - region_political.png   (Aligned 2D cream basemap: borderless coastline silhouette when drawPoliticalBorders=false)
  - region_mask.png        (Anti-aliased grayscale land mask)
  - region_dem_16bit.png   (R=elev high byte, G=elev low byte, B=land mask)
  - region_zones.png       (R/G/B land-clipped softly feathered region highlight masks)
  - region_dem_float.bin   (Float32 DEM grid in meters; ocean=-9999 for JS slice/profile sampling)
  - region_vectors.json    (Normalized UV coordinates for places, rivers, dividers, transects, slice)
  - raw_data/preview_debug.jpg (4-panel alignment & elevation profile visual QA sheet)

Usage:
  python3 build_region_data.py --config region_config.json --project-dir /path/to/project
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
    mask_mode = mask_cfg.get("mode", "countries")
    if mask_mode == "all-land":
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
    print("     mask.drawPoliticalBorders = false, then focus on an undisputed physical")
    print("     landform (e.g. Peninsular India / Western Ghats & Deccan Plateau) with")
    print("     soft edge fading (mask.softGeoClipPx / mask.edgeFadeFrac).")
    print("  2. Or supply an official compliant boundary file via customCountriesGeojson.")
    print("  3. Only if explicitly confirmed by the user, re-run with --acknowledge-border-risk.")
    print("=" * 78 + "\n")
    if not allow_disputed:
        sys.exit(2)


def lonlat_to_laea(lon_deg, lat_deg, lon0_rad, lat0_rad):
    lon = np.radians(lon_deg)
    lat = np.radians(lat_deg)
    dlon = lon - lon0_rad
    sin_lat0, cos_lat0 = math.sin(lat0_rad), math.cos(lat0_rad)
    sin_lat, cos_lat = np.sin(lat), np.cos(lat)
    cos_dlon = np.cos(dlon)
    denom = 1.0 + sin_lat0 * sin_lat + cos_lat0 * cos_lat * cos_dlon
    k = np.sqrt(2.0 / np.maximum(denom, 1e-12))
    x = k * cos_lat * np.sin(dlon)
    y = k * (cos_lat0 * sin_lat - sin_lat0 * cos_lat * cos_dlon)
    return x, y


def laea_to_lonlat(x, y, lon0_rad, lat0_rad):
    rho = np.hypot(x, y)
    c = 2.0 * np.arcsin(np.clip(rho / 2.0, 0.0, 1.0))
    sin_c = np.sin(c)
    cos_c = np.cos(c)
    sin_lat0, cos_lat0 = math.sin(lat0_rad), math.cos(lat0_rad)

    safe_rho = np.where(rho > 1e-12, rho, 1.0)
    sin_lat = cos_c * sin_lat0 + (y * sin_c * cos_lat0) / safe_rho
    lat = np.where(rho > 1e-12, np.arcsin(np.clip(sin_lat, -1.0, 1.0)), lat0_rad)
    lon = np.where(
        rho > 1e-12,
        lon0_rad + np.arctan2(x * sin_c, safe_rho * cos_lat0 * cos_c - y * sin_lat0 * sin_c),
        lon0_rad,
    )
    return np.degrees(lon), np.degrees(lat)


def lonlat_to_tile_xy(lon_deg, lat_deg, z):
    n = 2 ** z
    tx = (lon_deg + 180.0) / 360.0 * n
    lat_rad = np.radians(np.clip(lat_deg, -85.0, 85.0))
    ty = (1.0 - np.log(np.tan(lat_rad) + 1.0 / np.cos(lat_rad)) / math.pi) / 2.0 * n
    return tx, ty


def download_file(url, dest_path, retries=3):
    if os.path.exists(dest_path) and os.path.getsize(dest_path) > 0:
        return True
    headers = {"User-Agent": "Mozilla/5.0 (GeoSliceBuilder/2.0)"}
    for attempt in range(retries):
        try:
            req = urllib.request.Request(url, headers=headers)
            with urllib.request.urlopen(req, timeout=25) as resp:
                data = resp.read()
            tmp = dest_path + ".tmp"
            with open(tmp, "wb") as f:
                f.write(data)
            os.replace(tmp, dest_path)
            return True
        except Exception as e:
            if attempt == retries - 1:
                print(f"  FAILED {url}: {e}")
                return False
            time.sleep(0.6 * (attempt + 1))
    return False


def main():
    parser = argparse.ArgumentParser(description="Build 3D geographic relief & vector data for geo-slice-video")
    parser.add_argument("--config", required=True, help="Path to region_config.json")
    parser.add_argument("--project-dir", required=True, help="Target Remotion project directory")
    parser.add_argument(
        "--acknowledge-border-risk",
        action="store_true",
        help="Explicitly override the geopolitical guardrail for raw Natural Earth political cutouts",
    )
    args = parser.parse_args()

    with open(args.config, "r", encoding="utf-8") as f:
        cfg = json.load(f)

    check_geopolitical_guardrail(cfg, allow_disputed=args.acknowledge_border_risk)

    raw_dir = os.path.join(args.project_dir, "raw_data")
    out_dir = os.path.join(args.project_dir, "public", "data")
    sat_tile_dir = os.path.join(raw_dir, "tiles_sat")
    dem_tile_dir = os.path.join(raw_dir, "tiles_dem")
    for d in (raw_dir, out_dir, sat_tile_dir, dem_tile_dir):
        os.makedirs(d, exist_ok=True)

    proj = cfg["projection"]
    lon0_deg = float(proj["lon0"])
    lat0_deg = float(proj["lat0"])
    lon0_rad = math.radians(lon0_deg)
    lat0_rad = math.radians(lat0_deg)
    x_min, x_max = float(proj["xMin"]), float(proj["xMax"])
    y_min, y_max = float(proj["yMin"]), float(proj["yMax"])

    slice_cfg = cfg["slice"]
    slice_axis = slice_cfg["axis"]  # "meridian" or "parallel"
    assert slice_axis in ("meridian", "parallel"), "slice.axis must be 'meridian' or 'parallel'"

    tex_w = int(cfg.get("texture", {}).get("width", 2816))
    tex_h = int(round(tex_w * (y_max - y_min) / (x_max - x_min)))
    tex_h = (tex_h // 16) * 16  # multiple of 16

    dem_grid_w = 512
    dem_grid_h = int(round(dem_grid_w * tex_h / tex_w))

    elev_min = float(cfg.get("elevation", {}).get("minMeters", -200.0))
    elev_max = float(cfg.get("elevation", {}).get("maxMeters", 6500.0))
    ref_peak = float(cfg.get("elevation", {}).get("refPeakMeters", 4200.0))
    snow_start = float(cfg.get("elevation", {}).get("snowBoostStartMeters", 1900.0))

    tile_cfg = cfg["tiles"]
    zoom = int(tile_cfg.get("zoom", 6))
    dl_lon_min, dl_lon_max = float(tile_cfg["lonMin"]), float(tile_cfg["lonMax"])
    dl_lat_min, dl_lat_max = float(tile_cfg["latMin"]), float(tile_cfg["latMax"])

    def laea_to_uv(x, y):
        u = (x - x_min) / (x_max - x_min)
        v = (y_max - y) / (y_max - y_min)
        return u, v

    def ring_to_pixels(ring):
        arr = np.asarray(ring, dtype=np.float64)
        x, y = lonlat_to_laea(arr[:, 0], arr[:, 1], lon0_rad, lat0_rad)
        px = np.round((x - x_min) / (x_max - x_min) * (tex_w - 1)).astype(np.int32)
        py = np.round((y_max - y) / (y_max - y_min) * (tex_h - 1)).astype(np.int32)
        return np.stack([px, py], axis=1)

    # [1/6] GeoJSON Baselines (supports custom GeoJSON path for e.g. China standard boundaries!)
    print("[1/6] Preparing GeoJSON boundaries & rivers...")
    custom_countries = cfg.get("customCountriesGeojson")
    countries_path = custom_countries or os.path.join(raw_dir, "countries.geojson")
    rivers_path = os.path.join(raw_dir, "rivers.geojson")

    if not custom_countries:
        if not download_file(
            "https://raw.githubusercontent.com/nvkelso/natural-earth-vector/master/geojson/ne_50m_admin_0_countries.geojson",
            countries_path,
        ):
            raise RuntimeError("Failed to download Natural Earth countries.geojson")
    if not download_file(
        "https://raw.githubusercontent.com/nvkelso/natural-earth-vector/master/geojson/ne_50m_rivers_lake_centerlines.geojson",
        rivers_path,
    ):
        raise RuntimeError("Failed to download Natural Earth rivers.geojson")

    # [2/6] Download Esri Satellite + AWS Terrarium DEM tiles
    tx_min_f, ty_min_f = lonlat_to_tile_xy(dl_lon_min, dl_lat_max, zoom)
    tx_max_f, ty_max_f = lonlat_to_tile_xy(dl_lon_max, dl_lat_min, zoom)
    tx_min, tx_max = int(math.floor(tx_min_f)), int(math.floor(tx_max_f))
    ty_min, ty_max = int(math.floor(ty_min_f)), int(math.floor(ty_max_f))
    n_tiles = 2 ** zoom
    tx_min, tx_max = max(0, tx_min), min(n_tiles - 1, tx_max)
    ty_min, ty_max = max(0, ty_min), min(n_tiles - 1, ty_max)

    coords = [(tx, ty) for ty in range(ty_min, ty_max + 1) for tx in range(tx_min, tx_max + 1)]
    print(f"[2/6] Fetching z={zoom} tiles: x={tx_min}..{tx_max}, y={ty_min}..{ty_max} ({len(coords)} x 2)...")
    tasks = []
    for tx, ty in coords:
        tasks.append((
            f"https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{zoom}/{ty}/{tx}",
            os.path.join(sat_tile_dir, f"{zoom}_{tx}_{ty}.jpg"),
        ))
        tasks.append((
            f"https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{zoom}/{tx}/{ty}.png",
            os.path.join(dem_tile_dir, f"{zoom}_{tx}_{ty}.png"),
        ))

    done, failed = 0, 0
    t0 = time.time()
    with ThreadPoolExecutor(max_workers=20) as ex:
        futs = [ex.submit(download_file, u, p) for u, p in tasks]
        for f in as_completed(futs):
            if f.result():
                done += 1
            else:
                failed += 1
            if (done + failed) % 200 == 0 or (done + failed) == len(tasks):
                print(f"  Progress: {done + failed}/{len(tasks)} ({failed} failed) in {time.time() - t0:.1f}s")
    if failed > max(10, int(len(tasks) * 0.03)):
        raise RuntimeError(f"Too many tile failures: {failed}")

    # [3/6] Stitch Mercator mosaics
    print("[3/6] Stitching Mercator mosaics...")
    mosaic_w = (tx_max - tx_min + 1) * 256
    mosaic_h = (ty_max - ty_min + 1) * 256
    sat_mosaic = np.zeros((mosaic_h, mosaic_w, 3), dtype=np.uint8)
    dem_mosaic = np.zeros((mosaic_h, mosaic_w), dtype=np.float32)

    for ty in range(ty_min, ty_max + 1):
        for tx in range(tx_min, tx_max + 1):
            px, py = (tx - tx_min) * 256, (ty - ty_min) * 256
            sp = os.path.join(sat_tile_dir, f"{zoom}_{tx}_{ty}.jpg")
            if os.path.exists(sp):
                im = cv2.imread(sp, cv2.IMREAD_COLOR)
                if im is not None and im.shape[:2] == (256, 256):
                    sat_mosaic[py:py + 256, px:px + 256] = im
            dp = os.path.join(dem_tile_dir, f"{zoom}_{tx}_{ty}.png")
            if os.path.exists(dp):
                dm = cv2.imread(dp, cv2.IMREAD_COLOR)
                if dm is not None and dm.shape[:2] == (256, 256):
                    b = dm[:, :, 0].astype(np.float32)
                    g = dm[:, :, 1].astype(np.float32)
                    r = dm[:, :, 2].astype(np.float32)
                    dem_mosaic[py:py + 256, px:px + 256] = (r * 256.0 + g + b / 256.0) - 32768.0

    # [4/6] Reproject to LAEA
    print(f"[4/6] Reprojecting to LAEA ({tex_w}x{tex_h})...")
    xs = np.linspace(x_min, x_max, tex_w, dtype=np.float64)
    ys = np.linspace(y_max, y_min, tex_h, dtype=np.float64)
    xx, yy = np.meshgrid(xs, ys)
    lons, lats = laea_to_lonlat(xx, yy, lon0_rad, lat0_rad)
    tx_f, ty_f = lonlat_to_tile_xy(lons, lats, zoom)
    map_x = ((tx_f - tx_min) * 256.0).astype(np.float32)
    map_y = ((ty_f - ty_min) * 256.0).astype(np.float32)

    sat_laea = cv2.remap(sat_mosaic, map_x, map_y, interpolation=cv2.INTER_CUBIC, borderMode=cv2.BORDER_CONSTANT, borderValue=(18, 12, 7))
    dem_laea = cv2.remap(dem_mosaic, map_x, map_y, interpolation=cv2.INTER_LINEAR, borderMode=cv2.BORDER_CONSTANT, borderValue=0.0)

    # [5/6] Land mask, 2D basemap (political or borderless silhouette), color-graded satellite, zones texture
    print("[5/6] Rasterizing land mask, 2D basemap, and land-clipped zones...")
    with open(countries_path, "r", encoding="utf-8") as f:
        countries = json.load(f)

    mask_cfg = cfg.get("mask", {})
    mask_mode = mask_cfg.get("mode", "countries")
    assert mask_mode in ("countries", "all-land"), "mask.mode must be 'countries' or 'all-land'"
    all_land = mask_mode == "all-land"
    draw_borders = bool(mask_cfg.get("drawPoliticalBorders", not all_land))
    allowed_names = set(mask_cfg.get("countryNames", []))
    allowed_iso = set(mask_cfg.get("isoA3", []))
    min_island_px = int(mask_cfg.get("minIslandAreaPx", 160))
    bbox_clip = mask_cfg.get("bboxLonLat")  # [lonMin, lonMax, latMin, latMax]
    soft_clip_px = int(mask_cfg.get("softGeoClipPx", 0))
    edge_fade_frac = float(mask_cfg.get("edgeFadeFrac", 0.08 if all_land else 0.0))

    geo_clip_mask = np.full((tex_h, tex_w), 255, dtype=np.uint8)
    clip_poly = mask_cfg.get("geoClipPolygonLonLat")
    if clip_poly:
        geo_clip_mask[:] = 0
        cv2.fillPoly(geo_clip_mask, [ring_to_pixels(clip_poly)], 255)

    mask_hi = np.zeros((tex_h, tex_w), dtype=np.uint8)
    political = np.full((tex_h, tex_w, 3), (18, 12, 7), dtype=np.uint8)

    for feat in countries["features"]:
        props = feat.get("properties", {})
        name = props.get("NAME") or props.get("ADMIN") or props.get("name") or ""
        iso = props.get("ISO_A3") or props.get("ADM0_A3") or ""
        if not all_land and (allowed_names or allowed_iso):
            if name not in allowed_names and iso not in allowed_iso:
                continue

        geom = feat["geometry"]
        if not geom:
            continue
        polys = geom["coordinates"] if geom["type"] == "MultiPolygon" else [geom["coordinates"]]
        c_mask = np.zeros((tex_h, tex_w), dtype=np.uint8)
        for poly in polys:
            if not poly:
                continue
            outer = poly[0]
            if bbox_clip:
                p_lons = [pt[0] for pt in outer]
                p_lats = [pt[1] for pt in outer]
                if max(p_lons) < bbox_clip[0] or min(p_lons) > bbox_clip[1] or max(p_lats) < bbox_clip[2] or min(p_lats) > bbox_clip[3]:
                    continue
            cv2.fillPoly(c_mask, [ring_to_pixels(outer)], 255)
            for hole in poly[1:]:
                cv2.fillPoly(c_mask, [ring_to_pixels(hole)], 0)

        if not soft_clip_px:
            c_mask = cv2.bitwise_and(c_mask, geo_clip_mask)
        if np.count_nonzero(c_mask) == 0:
            continue

        if not all_land:
            # Remove tiny specks per country (distant micro-islands)
            num_l, labels, stats, _ = cv2.connectedComponentsWithStats(c_mask, connectivity=8)
            for lbl in range(1, num_l):
                if stats[lbl, cv2.CC_STAT_AREA] < min_island_px:
                    c_mask[labels == lbl] = 0
            if np.count_nonzero(c_mask) == 0:
                continue

        mask_hi = cv2.bitwise_or(mask_hi, c_mask)
        if draw_borders:
            political[c_mask > 0] = (200, 223, 232)  # Warm ivory cream BGR
            contours, _ = cv2.findContours(c_mask, cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_NONE)
            cv2.drawContours(political, contours, -1, (148, 168, 178), thickness=2, lineType=cv2.LINE_AA)

    if all_land and min_island_px > 0:
        # Remove tiny specks on the unified natural landmass mask
        num_l, labels, stats, _ = cv2.connectedComponentsWithStats(mask_hi, connectivity=8)
        for lbl in range(1, num_l):
            if stats[lbl, cv2.CC_STAT_AREA] < min_island_px:
                mask_hi[labels == lbl] = 0

    if not draw_borders:
        # Borderless 2D ivory silhouette: coastline outline only, ZERO political country borders
        political[mask_hi > 0] = (200, 223, 232)
        contours, _ = cv2.findContours(mask_hi, cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_NONE)
        cv2.drawContours(political, contours, -1, (148, 168, 178), thickness=2, lineType=cv2.LINE_AA)

    mask_smooth = cv2.GaussianBlur(mask_hi, (3, 3), 0.7).astype(np.float32) / 255.0

    # Optional soft feathering for inland clip polygons and outer frame edges (avoids sharp cut cliffs or border lines)
    if clip_poly and soft_clip_px > 0:
        k = (soft_clip_px | 1)
        soft_clip = cv2.GaussianBlur(geo_clip_mask, (k, k), 0).astype(np.float32) / 255.0
        mask_smooth *= soft_clip
        mask_hi = np.where(mask_smooth > 0.35, 255, 0).astype(np.uint8)

    if edge_fade_frac > 0.0:
        u_grid = np.linspace(0.0, 1.0, tex_w, dtype=np.float32)[None, :]
        v_grid = np.linspace(0.0, 1.0, tex_h, dtype=np.float32)[:, None]
        edge_u = np.minimum(u_grid / edge_fade_frac, (1.0 - u_grid) / edge_fade_frac)
        edge_v = np.minimum(v_grid / edge_fade_frac, (1.0 - v_grid) / edge_fade_frac)
        edge_fade = np.clip(np.minimum(edge_u, edge_v), 0.0, 1.0)
        edge_fade = edge_fade * edge_fade * (3.0 - 2.0 * edge_fade)
        mask_smooth *= edge_fade
        mask_hi = np.where(mask_smooth > 0.35, 255, 0).astype(np.uint8)

    mask_smooth = np.clip(np.round(mask_smooth * 255.0), 0, 255).astype(np.uint8)
    bg_pol = np.array([18.0, 12.0, 7.0], dtype=np.float32)
    alpha_pol = (mask_smooth.astype(np.float32) / 255.0)[:, :, None]
    political = np.clip(political.astype(np.float32) * alpha_pol + bg_pol * (1.0 - alpha_pol), 0, 255).astype(np.uint8)

    # Color-grade satellite imagery cleanly
    sat_f = sat_laea.astype(np.float32) / 255.0
    sat_f = np.power(np.clip(sat_f, 1e-4, 1.0), 0.86)
    sat_f = np.clip((sat_f - 0.5) * 1.14 + 0.51, 0.0, 1.0)
    snow_boost = np.clip((dem_laea - snow_start) / 1400.0, 0.0, 1.0)[:, :, None] * 0.24
    sat_f = np.clip(sat_f + snow_boost, 0.0, 1.0)

    bg_bgr = np.array([20.0 / 255.0, 13.0 / 255.0, 8.0 / 255.0], dtype=np.float32)
    alpha = (mask_smooth.astype(np.float32) / 255.0)[:, :, None]
    sat_out = np.clip((sat_f * alpha + bg_bgr * (1.0 - alpha)) * 255.0, 0, 255).astype(np.uint8)

    dem_clean = np.where(mask_hi > 128, dem_laea, 0.0).astype(np.float32)
    dem_clean = np.clip(dem_clean, elev_min, elev_max)

    norm = np.clip((dem_clean - elev_min) / (elev_max - elev_min), 0.0, 1.0)
    val16 = np.round(norm * 65535.0).astype(np.uint16)
    dem_r = ((val16 >> 8) & 0xFF).astype(np.uint8)
    dem_g = (val16 & 0xFF).astype(np.uint8)
    dem_png = np.stack([mask_smooth, dem_g, dem_r], axis=2)  # BGR -> R=hi, G=lo, B=mask

    # Build up to 3 land-clipped softly feathered highlight zones (R=zone1, G=zone2, B=zone3)
    zones_cfg = cfg.get("highlightZones", [])
    z_channels = [np.zeros((tex_h, tex_w), dtype=np.uint8) for _ in range(3)]
    for idx, zc in enumerate(zones_cfg[:3]):
        poly_ll = zc.get("polygonLonLat", [])
        if len(poly_ll) >= 3:
            blur_k = int(zc.get("featherPx", 55)) | 1
            z = np.zeros((tex_h, tex_w), dtype=np.uint8)
            cv2.fillPoly(z, [ring_to_pixels(poly_ll)], 255)
            z = cv2.GaussianBlur(z, (blur_k, blur_k), 0)
            z_channels[idx] = (z.astype(np.float32) * (mask_smooth.astype(np.float32) / 255.0)).astype(np.uint8)
    # BGR -> R=ch0, G=ch1, B=ch2
    zones_png = np.stack([z_channels[2], z_channels[1], z_channels[0]], axis=2)

    cv2.imwrite(os.path.join(out_dir, "region_satellite.jpg"), sat_out, [int(cv2.IMWRITE_JPEG_QUALITY), 92])
    cv2.imwrite(os.path.join(out_dir, "region_political.png"), political, [int(cv2.IMWRITE_PNG_COMPRESSION), 6])
    cv2.imwrite(os.path.join(out_dir, "region_mask.png"), mask_smooth)
    cv2.imwrite(os.path.join(out_dir, "region_dem_16bit.png"), dem_png)
    cv2.imwrite(os.path.join(out_dir, "region_zones.png"), zones_png)

    dem_small = cv2.resize(dem_clean, (dem_grid_w, dem_grid_h), interpolation=cv2.INTER_AREA).astype(np.float32)
    mask_small = cv2.resize(mask_smooth, (dem_grid_w, dem_grid_h), interpolation=cv2.INTER_AREA).astype(np.uint8)
    np.where(mask_small > 90, dem_small, -9999.0).astype(np.float32).tofile(os.path.join(out_dir, "region_dem_float.bin"))

    # [6/6] Vectors, Rivers, Places, Dividers, Slice & Transect Profiles
    print("[6/6] Exporting vectors, rivers, landmarks, and elevation profiles...")

    def sample_dem_uv(u, v):
        px = int(np.clip(round(u * (tex_w - 1)), 0, tex_w - 1))
        py = int(np.clip(round(v * (tex_h - 1)), 0, tex_h - 1))
        if mask_smooth[py, px] < 90:
            return None
        return float(dem_clean[py, px])

    def sample_laea_line(x1, y1, x2, y2, n=180):
        xs_l = np.linspace(x1, x2, n)
        ys_l = np.linspace(y1, y2, n)
        pts = []
        for xi, yi in zip(xs_l, ys_l):
            u, v = laea_to_uv(xi, yi)
            elev = sample_dem_uv(u, v)
            pts.append({
                "u": round(float(u), 5),
                "v": round(float(v), 5),
                "elev": round(float(elev), 1) if elev is not None else 0.0,
                "land": elev is not None,
            })
        dist_km = round(math.hypot(x2 - x1, y2 - y1) * 6371.0)
        return {"points": pts, "distanceKm": dist_km}

    # Continuous main rivers + Natural Earth secondary rivers
    rivers_out = []
    for mr in cfg.get("mainRivers", []):
        ll = mr["lonLat"]
        pts = []
        for i in range(len(ll) - 1):
            lo0, la0 = ll[i]
            lo1, la1 = ll[i + 1]
            for s in range(4):
                f = s / 4.0
                x, y = lonlat_to_laea(lo0 + (lo1 - lo0) * f, la0 + (la1 - la0) * f, lon0_rad, lat0_rad)
                u, v = laea_to_uv(x, y)
                el = sample_dem_uv(u, v)
                pts.append([round(float(u), 5), round(float(v), 5), round(float(el or 0.0), 1)])
        x, y = lonlat_to_laea(ll[-1][0], ll[-1][1], lon0_rad, lat0_rad)
        u, v = laea_to_uv(x, y)
        el = sample_dem_uv(u, v)
        pts.append([round(float(u), 5), round(float(v), 5), round(float(el or 0.0), 1)])
        rivers_out.append({"name": mr["name"], "zh": mr["zh"], "group": "main", "points": pts})

    sec_map = cfg.get("secondaryRiversNaturalEarth", {})
    if sec_map:
        with open(rivers_path, "r", encoding="utf-8") as f:
            rgj = json.load(f)
        for feat in rgj["features"]:
            nm = (feat["properties"].get("name") or feat["properties"].get("name_en") or "").strip()
            if nm not in sec_map:
                continue
            geom = feat["geometry"]
            lines = geom["coordinates"] if geom["type"] == "MultiLineString" else [geom["coordinates"]]
            for line in lines:
                pts = []
                for pt in line:
                    x, y = lonlat_to_laea(pt[0], pt[1], lon0_rad, lat0_rad)
                    u, v = laea_to_uv(x, y)
                    if 0.0 <= u <= 1.0 and 0.0 <= v <= 1.0:
                        el = sample_dem_uv(u, v)
                        if el is not None:
                            pts.append([round(float(u), 5), round(float(v), 5), round(el, 1)])
                if len(pts) >= 5:
                    if pts[0][2] < pts[-1][2]:
                        pts.reverse()
                    rivers_out.append({"name": nm, "zh": sec_map[nm], "group": "secondary", "points": pts})

    # Places
    places_out = {}
    for pl in cfg.get("places", []):
        x, y = lonlat_to_laea(pl["lon"], pl["lat"], lon0_rad, lat0_rad)
        u, v = laea_to_uv(x, y)
        el = sample_dem_uv(u, v) or 0.0
        places_out[pl["zh"]] = {
            "zh": pl["zh"],
            "lon": pl["lon"],
            "lat": pl["lat"],
            "u": round(float(u), 5),
            "v": round(float(v), 5),
            "elev": round(float(el), 1),
            "type": pl.get("type", "city"),
            "region": pl.get("region", "default"),
        }

    # Dividers
    dividers_out = {}
    for dk, ll_list in cfg.get("dividers", {}).items():
        out_pts = []
        for lon, lat in ll_list:
            x, y = lonlat_to_laea(lon, lat, lon0_rad, lat0_rad)
            u, v = laea_to_uv(x, y)
            el = sample_dem_uv(u, v) or 0.0
            out_pts.append([round(float(u), 5), round(float(v), 5), round(float(el), 1)])
        dividers_out[dk] = out_pts

    # Main Slice Profile (exact straight line in LAEA along X=0 for meridian, or Y=0 for parallel!)
    u_slice = (0.0 - x_min) / (x_max - x_min)
    v_slice = (y_max - 0.0) / (y_max - y_min)
    if slice_axis == "meridian":
        s_start = float(slice_cfg.get("spanStartLaea", y_max * 0.92))
        s_end = float(slice_cfg.get("spanEndLaea", y_min * 0.92))
        main_slice = sample_laea_line(0.0, s_start, 0.0, s_end, n=360)
    else:
        s_start = float(slice_cfg.get("spanStartLaea", x_min * 0.92))
        s_end = float(slice_cfg.get("spanEndLaea", x_max * 0.92))
        main_slice = sample_laea_line(s_start, 0.0, s_end, 0.0, n=360)

    # Feature Transects
    transects_out = {}
    for tk, tspec in cfg.get("transects", {}).items():
        x1, y1 = lonlat_to_laea(tspec["from"][0], tspec["from"][1], lon0_rad, lat0_rad)
        x2, y2 = lonlat_to_laea(tspec["to"][0], tspec["to"][1], lon0_rad, lat0_rad)
        transects_out[tk] = sample_laea_line(x1, y1, x2, y2, n=150)

    vectors = {
        "meta": {
            "regionName": cfg["regionName"],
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
            "refPeakMeters": ref_peak,
            "sliceAxis": slice_axis,
            "sliceLabel": slice_cfg["label"],
            "uSlice": round(u_slice, 6),
            "vSlice": round(v_slice, 6),
            "maskMode": mask_mode,
            "borderless": not draw_borders,
        },
        "places": places_out,
        "rivers": rivers_out,
        "dividers": dividers_out,
        "profiles": {
            "mainSlice": main_slice,
            **transects_out,
        },
    }

    vec_path = os.path.join(out_dir, "region_vectors.json")
    with open(vec_path, "w", encoding="utf-8") as f:
        json.dump(vectors, f, ensure_ascii=False)

    # Save 4-panel visual QA debug collage
    w, h = 900, int(900 * tex_h / tex_w)
    p_sat = cv2.resize(sat_out, (w, h))
    p_pol = cv2.resize(political, (w, h))
    dem_vis = np.clip(dem_clean / max(ref_peak * 0.85, 500.0) * 255.0, 0, 255).astype(np.uint8)
    p_dem = cv2.applyColorMap(cv2.resize(dem_vis, (w, h)), cv2.COLORMAP_TURBO)

    if slice_axis == "meridian":
        mx = int(round(u_slice * (w - 1)))
        cv2.line(p_sat, (mx, 0), (mx, h - 1), (80, 210, 255), 2, cv2.LINE_AA)
    else:
        my = int(round(v_slice * (h - 1)))
        cv2.line(p_sat, (0, my), (w - 1, my), (80, 210, 255), 2, cv2.LINE_AA)

    for rv in rivers_out:
        pts = np.array([[int(p[0] * (w - 1)), int(p[1] * (h - 1))] for p in rv["points"]], dtype=np.int32)
        if len(pts) >= 2:
            cv2.polylines(p_sat, [pts], False, (255, 200, 70), 2 if rv["group"] == "main" else 1, cv2.LINE_AA)
    for pl in places_out.values():
        cv2.circle(p_sat, (int(pl["u"] * (w - 1)), int(pl["v"] * (h - 1))), 4, (60, 80, 255), -1)

    prof_img = np.full((h, w, 3), (20, 14, 10), dtype=np.uint8)
    s_pts = main_slice["points"]
    max_s = max([p["elev"] for p in s_pts] + [500.0])
    margin = 45
    poly = np.array([
        [int(margin + i / max(1, len(s_pts) - 1) * (w - 2 * margin)),
         int(h - margin - (max(0.0, p["elev"]) / (max_s * 1.15)) * (h - 2 * margin))]
        for i, p in enumerate(s_pts)
    ], dtype=np.int32)
    cv2.polylines(prof_img, [poly], False, (90, 210, 255), 2, cv2.LINE_AA)
    cv2.putText(prof_img, f"Slice Profile (max {max_s:.0f}m, {slice_axis})", (35, 42), cv2.FONT_HERSHEY_SIMPLEX, 0.85, (230, 230, 230), 2)

    grid = np.vstack([np.hstack([p_pol, p_sat]), np.hstack([p_dem, prof_img])])
    debug_path = os.path.join(raw_dir, "preview_debug.jpg")
    cv2.imwrite(debug_path, grid, [int(cv2.IMWRITE_JPEG_QUALITY), 88])

    print(f"DONE! Region={cfg['regionName']} | DEM max={dem_clean.max():.1f}m | Slice max={max_s:.1f}m")
    print(f"Inspect QA collage before coding timeline: {debug_path}")


if __name__ == "__main__":
    main()
