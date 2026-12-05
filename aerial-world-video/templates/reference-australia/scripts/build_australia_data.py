#!/usr/bin/env python3
"""
Build real high-resolution Australia satellite imagery (preserving the Great Barrier Reef
turquoise coral sea & surrounding oceans!), Mapzen Terrarium DEM, and flight-path vectors
in a unified Lambert Azimuthal Equal-Area (LAEA) projection centered on Australia (134°E, 26.5°S).
"""

import json
import math
import os
import time
import urllib.request
from concurrent.futures import ThreadPoolExecutor, as_completed

import cv2
import numpy as np

BASE_DIR = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
RAW_DIR = os.path.join(BASE_DIR, "raw_data")
OUT_DIR = os.path.join(BASE_DIR, "public", "data")
SAT_DIR = os.path.join(RAW_DIR, "tiles_sat")
DEM_DIR = os.path.join(RAW_DIR, "tiles_dem")

for d in (RAW_DIR, OUT_DIR, SAT_DIR, DEM_DIR):
    os.makedirs(d, exist_ok=True)

# LAEA centered on Australia
LON0_DEG = 134.5
LAT0_DEG = -26.5
LON0 = math.radians(LON0_DEG)
LAT0 = math.radians(LAT0_DEG)

# Generous ocean frame around Australia + Great Barrier Reef + Tasmania (16:10 canvas aspect)
X_MIN, X_MAX = -0.46, 0.46  # 0.92 rad (~5860 km)
Y_MIN, Y_MAX = -0.35, 0.34  # 0.69 rad (~4396 km)
TEX_W = 2816
TEX_H = 2112  # exact aspect 4:3 (1.3333)
DEM_GRID_W = 512
DEM_GRID_H = 384

ELEV_MIN = -200.0
ELEV_MAX = 2600.0
REF_PEAK = 2228.0  # Mount Kosciuszko

# z=7 gives crisp Sydney Harbour, Great Barrier Reef coral rings, Uluru rock, and Great Ocean Road!
ZOOM = 7
LON_DL_MIN, LON_DL_MAX = 105.0, 164.0
LAT_DL_MIN, LAT_DL_MAX = -52.0, -7.0


def lonlat_to_laea(lon_deg, lat_deg):
    lon = np.radians(lon_deg)
    lat = np.radians(lat_deg)
    dlon = lon - LON0
    sin_lat0, cos_lat0 = math.sin(LAT0), math.cos(LAT0)
    sin_lat, cos_lat = np.sin(lat), np.cos(lat)
    cos_dlon = np.cos(dlon)
    denom = 1.0 + sin_lat0 * sin_lat + cos_lat0 * cos_lat * cos_dlon
    k = np.sqrt(2.0 / np.maximum(denom, 1e-12))
    x = k * cos_lat * np.sin(dlon)
    y = k * (cos_lat0 * sin_lat - sin_lat0 * cos_lat * cos_dlon)
    return x, y


def laea_to_lonlat(x, y):
    rho = np.hypot(x, y)
    c = 2.0 * np.arcsin(np.clip(rho / 2.0, 0.0, 1.0))
    sin_c, cos_c = np.sin(c), np.cos(c)
    sin_lat0, cos_lat0 = math.sin(LAT0), math.cos(LAT0)
    safe_rho = np.where(rho > 1e-12, rho, 1.0)
    sin_lat = cos_c * sin_lat0 + (y * sin_c * cos_lat0) / safe_rho
    lat = np.where(rho > 1e-12, np.arcsin(np.clip(sin_lat, -1.0, 1.0)), LAT0)
    lon = np.where(
        rho > 1e-12,
        LON0 + np.arctan2(x * sin_c, safe_rho * cos_lat0 * cos_c - y * sin_lat0 * sin_c),
        LON0,
    )
    return np.degrees(lon), np.degrees(lat)


def lonlat_to_tile_xy(lon_deg, lat_deg, z):
    n = 2 ** z
    tx = (lon_deg + 180.0) / 360.0 * n
    lat_rad = np.radians(np.clip(lat_deg, -85.0, 85.0))
    ty = (1.0 - np.log(np.tan(lat_rad) + 1.0 / np.cos(lat_rad)) / math.pi) / 2.0 * n
    return tx, ty


def laea_to_uv(x, y):
    return (x - X_MIN) / (X_MAX - X_MIN), (Y_MAX - y) / (Y_MAX - Y_MIN)


def download_file(url, dest_path, retries=3):
    if os.path.exists(dest_path) and os.path.getsize(dest_path) > 0:
        return True
    headers = {"User-Agent": "Mozilla/5.0 (AerialAustraliaDoc/1.0)"}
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
    print("[1/5] Fetching Natural Earth countries GeoJSON...")
    countries_path = os.path.join(RAW_DIR, "countries.geojson")
    if not download_file(
        "https://raw.githubusercontent.com/nvkelso/natural-earth-vector/master/geojson/ne_50m_admin_0_countries.geojson",
        countries_path,
    ):
        raise RuntimeError("Could not download countries.geojson")

    tx_min_f, ty_min_f = lonlat_to_tile_xy(LON_DL_MIN, LAT_DL_MAX, ZOOM)
    tx_max_f, ty_max_f = lonlat_to_tile_xy(LON_DL_MAX, LAT_DL_MIN, ZOOM)
    tx_min, tx_max = int(math.floor(tx_min_f)), int(math.floor(tx_max_f))
    ty_min, ty_max = int(math.floor(ty_min_f)), int(math.floor(ty_max_f))

    coords = [(tx, ty) for ty in range(ty_min, ty_max + 1) for tx in range(tx_min, tx_max + 1)]
    print(f"[2/5] Fetching z={ZOOM} Esri Satellite & Mapzen DEM tiles ({len(coords)} x 2 = {len(coords)*2})...")

    tasks = []
    for tx, ty in coords:
        tasks.append((
            f"https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{ZOOM}/{ty}/{tx}",
            os.path.join(SAT_DIR, f"{ZOOM}_{tx}_{ty}.jpg"),
        ))
        tasks.append((
            f"https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{ZOOM}/{tx}/{ty}.png",
            os.path.join(DEM_DIR, f"{ZOOM}_{tx}_{ty}.png"),
        ))

    done, failed = 0, 0
    t0 = time.time()
    with ThreadPoolExecutor(max_workers=24) as ex:
        futs = [ex.submit(download_file, u, p) for u, p in tasks]
        for f in as_completed(futs):
            if f.result():
                done += 1
            else:
                failed += 1
            if (done + failed) % 250 == 0 or (done + failed) == len(tasks):
                print(f"  Progress: {done + failed}/{len(tasks)} ({failed} failed) in {time.time() - t0:.1f}s")

    print("[3/5] Stitching mosaics & reprojecting to LAEA...")
    mw = (tx_max - tx_min + 1) * 256
    mh = (ty_max - ty_min + 1) * 256
    sat_m = np.zeros((mh, mw, 3), dtype=np.uint8)
    dem_m = np.zeros((mh, mw), dtype=np.float32)

    for ty in range(ty_min, ty_max + 1):
        for tx in range(tx_min, tx_max + 1):
            px, py = (tx - tx_min) * 256, (ty - ty_min) * 256
            sp = os.path.join(SAT_DIR, f"{ZOOM}_{tx}_{ty}.jpg")
            if os.path.exists(sp):
                im = cv2.imread(sp, cv2.IMREAD_COLOR)
                if im is not None and im.shape[:2] == (256, 256):
                    sat_m[py:py + 256, px:px + 256] = im
            dp = os.path.join(DEM_DIR, f"{ZOOM}_{tx}_{ty}.png")
            if os.path.exists(dp):
                dm = cv2.imread(dp, cv2.IMREAD_COLOR)
                if dm is not None and dm.shape[:2] == (256, 256):
                    b = dm[:, :, 0].astype(np.float32)
                    g = dm[:, :, 1].astype(np.float32)
                    r = dm[:, :, 2].astype(np.float32)
                    dem_m[py:py + 256, px:px + 256] = (r * 256.0 + g + b / 256.0) - 32768.0

    xs = np.linspace(X_MIN, X_MAX, TEX_W, dtype=np.float64)
    ys = np.linspace(Y_MAX, Y_MIN, TEX_H, dtype=np.float64)
    xx, yy = np.meshgrid(xs, ys)
    lons, lats = laea_to_lonlat(xx, yy)
    tx_f, ty_f = lonlat_to_tile_xy(lons, lats, ZOOM)
    map_x = ((tx_f - tx_min) * 256.0).astype(np.float32)
    map_y = ((ty_f - ty_min) * 256.0).astype(np.float32)

    sat_laea = cv2.remap(sat_m, map_x, map_y, interpolation=cv2.INTER_CUBIC, borderMode=cv2.BORDER_CONSTANT, borderValue=(26, 15, 7))
    dem_laea = cv2.remap(dem_m, map_x, map_y, interpolation=cv2.INTER_LINEAR, borderMode=cv2.BORDER_CONSTANT, borderValue=0.0)

    print("[4/5] Building Australia land mask & ocean/coral-reef feathered satellite imagery...")
    with open(countries_path, "r", encoding="utf-8") as f:
        countries = json.load(f)

    def ring_to_pixels(ring):
        arr = np.asarray(ring, dtype=np.float64)
        x, y = lonlat_to_laea(arr[:, 0], arr[:, 1])
        px = np.round((x - X_MIN) / (X_MAX - X_MIN) * (TEX_W - 1)).astype(np.int32)
        py = np.round((Y_MAX - y) / (Y_MAX - Y_MIN) * (TEX_H - 1)).astype(np.int32)
        return np.stack([px, py], axis=1)

    aus_land_mask = np.zeros((TEX_H, TEX_W), dtype=np.uint8)
    other_land_mask = np.zeros((TEX_H, TEX_W), dtype=np.uint8)

    for feat in countries["features"]:
        props = feat.get("properties", {})
        name = props.get("NAME") or props.get("ADMIN") or ""
        iso = props.get("ISO_A3") or ""
        geom = feat["geometry"]
        if not geom:
            continue
        polys = geom["coordinates"] if geom["type"] == "MultiPolygon" else [geom["coordinates"]]
        target = aus_land_mask if (name == "Australia" or iso == "AUS") else other_land_mask
        for poly in polys:
            if not poly:
                continue
            outer = poly[0]
            p_lons = [pt[0] for pt in outer]
            p_lats = [pt[1] for pt in outer]
            if max(p_lons) < 102 or min(p_lons) > 168 or max(p_lats) < -48 or min(p_lats) > -5:
                continue
            cv2.fillPoly(target, [ring_to_pixels(outer)], 255)
            for hole in poly[1:]:
                cv2.fillPoly(target, [ring_to_pixels(hole)], 0)

    # Gently darken non-Australian northern islands (Papua New Guinea / Indonesia) so focus stays 100% on Australia!
    other_soft = cv2.GaussianBlur(other_land_mask, (41, 41), 0).astype(np.float32) / 255.0
    aus_soft = cv2.GaussianBlur(aus_land_mask, (5, 5), 0.8).astype(np.float32) / 255.0

    # Color grade satellite imagery: rich terracotta Outback, luminous emerald coast, vivid turquoise Great Barrier Reef!
    sat_f = sat_laea.astype(np.float32) / 255.0
    sat_f = np.power(np.clip(sat_f, 1e-4, 1.0), 0.88)
    sat_f = np.clip((sat_f - 0.5) * 1.15 + 0.505, 0.0, 1.0)

    # Deepen deep ocean slightly while keeping shallow turquoise Great Barrier Reef vivid!
    # In BGR, turquoise shallow reef has high G and B relative to deep navy ocean.
    ocean_mask = 1.0 - aus_soft
    reef_vividity = np.clip((sat_f[:, :, 1] - sat_f[:, :, 2]) * 2.5, 0.0, 1.0) * ocean_mask
    sat_f[:, :, 0] = np.clip(sat_f[:, :, 0] + reef_vividity * 0.12, 0.0, 1.0)  # B
    sat_f[:, :, 1] = np.clip(sat_f[:, :, 1] + reef_vividity * 0.14, 0.0, 1.0)  # G

    # Blend out non-Australian neighboring landmasses smoothly into deep ocean tone
    deep_ocean_bgr = np.array([42.0 / 255.0, 23.0 / 255.0, 10.0 / 255.0], dtype=np.float32)
    sat_f = sat_f * (1.0 - other_soft[:, :, None] * 0.88) + deep_ocean_bgr * (other_soft[:, :, None] * 0.88)

    # Smooth radial-rounded edge fade so the ocean frame dissolves seamlessly into deep space navy
    u_grid = np.linspace(0, 1, TEX_W, dtype=np.float32)[None, :]
    v_grid = np.linspace(0, 1, TEX_H, dtype=np.float32)[:, None]
    edge_u = np.minimum(u_grid / 0.14, (1.0 - u_grid) / 0.14)
    edge_v = np.minimum(v_grid / 0.14, (1.0 - v_grid) / 0.14)
    edge_fade = np.clip(np.minimum(edge_u, edge_v), 0.0, 1.0)
    edge_fade = edge_fade * edge_fade * (3.0 - 2.0 * edge_fade)
    space_bgr = np.array([22.0 / 255.0, 12.0 / 255.0, 6.0 / 255.0], dtype=np.float32)
    sat_f = sat_f * edge_fade[:, :, None] + space_bgr * (1.0 - edge_fade[:, :, None])

    sat_out = np.clip(sat_f * 255.0, 0, 255).astype(np.uint8)

    # Clean DEM: only Australian land gets positive 3D relief; oceans remain smooth sea level 0m!
    dem_clean = np.where(aus_land_mask > 128, np.clip(dem_laea, 0.0, ELEV_MAX), 0.0).astype(np.float32)
    norm = np.clip((dem_clean - ELEV_MIN) / (ELEV_MAX - ELEV_MIN), 0.0, 1.0)
    val16 = np.round(norm * 65535.0).astype(np.uint16)
    dem_r = ((val16 >> 8) & 0xFF).astype(np.uint8)
    dem_g = (val16 & 0xFF).astype(np.uint8)
    dem_b = (aus_soft * 255.0).astype(np.uint8)  # B channel = Australian land mask for subtle coastal polish
    dem_png = np.stack([dem_b, dem_g, dem_r], axis=2)

    cv2.imwrite(os.path.join(OUT_DIR, "australia_satellite.jpg"), sat_out, [int(cv2.IMWRITE_JPEG_QUALITY), 92])
    cv2.imwrite(os.path.join(OUT_DIR, "australia_dem_16bit.png"), dem_png)

    dem_small = cv2.resize(dem_clean, (DEM_GRID_W, DEM_GRID_H), interpolation=cv2.INTER_AREA).astype(np.float32)
    dem_small.tofile(os.path.join(OUT_DIR, "australia_dem_float.bin"))

    print("[5/5] Exporting Australian landmarks & aerial tour route...")

    def sample_dem_uv(u, v):
        px = int(np.clip(round(u * (TEX_W - 1)), 0, TEX_W - 1))
        py = int(np.clip(round(v * (TEX_H - 1)), 0, TEX_H - 1))
        return float(dem_clean[py, px])

    # Key cities & aerial stops around Australia
    STOPS_RAW = [
        ("悉尼", "Sydney", 151.209, -33.868, "stop", "33.87°S · 151.21°E"),
        ("蓝山", "Blue Mountains", 150.311, -33.715, "landmark", "33.72°S · 150.31°E"),
        ("布里斯班", "Brisbane", 153.025, -27.470, "city", "27.47°S · 153.03°E"),
        ("大堡礁", "Great Barrier Reef", 147.699, -18.287, "stop", "18.29°S · 147.70°E"),
        ("凯恩斯", "Cairns", 145.778, -16.919, "city", "16.92°S · 145.78°E"),
        ("达尔文", "Darwin", 130.845, -12.463, "city", "12.46°S · 130.85°E"),
        ("乌鲁鲁", "Uluru", 131.036, -25.344, "stop", "25.34°S · 131.04°E"),
        ("爱丽丝泉", "Alice Springs", 133.880, -23.698, "city", "23.70°S · 133.88°E"),
        ("珀斯", "Perth", 115.860, -31.952, "stop", "31.95°S · 115.86°E"),
        ("罗特尼斯岛", "Rottnest Island", 115.525, -32.006, "landmark", "32.01°S · 115.53°E"),
        ("阿德莱德", "Adelaide", 138.600, -34.928, "city", "34.93°S · 138.60°E"),
        ("十二门徒岩", "Twelve Apostles", 143.104, -38.665, "stop", "38.67°S · 143.10°E"),
        ("墨尔本", "Melbourne", 144.963, -37.814, "stop", "37.81°S · 144.96°E"),
        ("菲利普岛", "Phillip Island", 145.230, -38.490, "landmark", "38.49°S · 145.23°E"),
        ("堪培拉", "Canberra", 149.130, -35.280, "city", "35.28°S · 149.13°E"),
        ("塔斯马尼亚", "Tasmania", 146.808, -42.040, "stop", "42.04°S · 146.81°E"),
        ("霍巴特", "Hobart", 147.327, -42.882, "city", "42.88°S · 147.33°E"),
    ]

    places = {}
    for zh, en, lon, lat, kind, coord_str in STOPS_RAW:
        x, y = lonlat_to_laea(lon, lat)
        u, v = laea_to_uv(x, y)
        el = sample_dem_uv(u, v)
        places[zh] = {
            "zh": zh,
            "en": en,
            "lon": lon,
            "lat": lat,
            "u": round(float(u), 5),
            "v": round(float(v), 5),
            "elev": round(float(el), 1),
            "kind": kind,
            "coordStr": coord_str,
        }

    # Counter-clockwise scenic aerial tour loop:
    # Sydney -> Brisbane/Gold Coast -> Great Barrier Reef -> Uluru -> Perth/Rottnest -> Great Australian Bight -> Twelve Apostles -> Melbourne -> Tasmania -> back toward Sydney
    ROUTE_WAYPOINTS_LL = [
        (151.209, -33.868),  # 0: Sydney
        (153.40, -28.00),    # Gold Coast
        (152.50, -24.50),    # Southern Reef
        (149.80, -20.50),    # Whitsundays
        (147.699, -18.287),  # 4: Great Barrier Reef
        (142.00, -21.00),    # Queensland Outback
        (136.50, -23.50),    # Central Desert
        (131.036, -25.344),  # 7: Uluru
        (123.50, -28.20),    # Western Plateau
        (115.860, -31.952),  # 9: Perth & Rottnest
        (121.80, -33.90),    # Esperance turquoise coast
        (131.00, -32.20),    # Great Australian Bight
        (138.600, -34.928),  # Adelaide
        (143.104, -38.665),  # 13: Twelve Apostles / Great Ocean Road
        (144.963, -37.814),  # 14: Melbourne
        (146.808, -42.040),  # 15: Tasmania
        (149.50, -37.50),    # Snowy Mountains coast
        (151.209, -33.868),  # 17: Back to Sydney (closed loop!)
    ]

    route_uv = []
    for lon, lat in ROUTE_WAYPOINTS_LL:
        x, y = lonlat_to_laea(lon, lat)
        u, v = laea_to_uv(x, y)
        route_uv.append([round(float(u), 5), round(float(v), 5), round(sample_dem_uv(u, v), 1)])

    vectors = {
        "meta": {
            "lon0": LON0_DEG,
            "lat0": LAT0_DEG,
            "xMin": X_MIN,
            "xMax": X_MAX,
            "yMin": Y_MIN,
            "yMax": Y_MAX,
            "texW": TEX_W,
            "texH": TEX_H,
            "aspect": round(TEX_W / TEX_H, 6),
            "demGridW": DEM_GRID_W,
            "demGridH": DEM_GRID_H,
            "elevMin": ELEV_MIN,
            "elevMax": ELEV_MAX,
            "refPeak": REF_PEAK,
        },
        "places": places,
        "route": route_uv,
    }

    with open(os.path.join(OUT_DIR, "australia_vectors.json"), "w", encoding="utf-8") as f:
        json.dump(vectors, f, ensure_ascii=False)

    # Save visual QA preview
    pw, ph = 1280, int(1280 * TEX_H / TEX_W)
    prev = cv2.resize(sat_out, (pw, ph))
    pts = np.array([[int(p[0] * (pw - 1)), int(p[1] * (ph - 1))] for p in route_uv], dtype=np.int32)
    cv2.polylines(prev, [pts], False, (80, 210, 255), 3, cv2.LINE_AA)
    for pl in places.values():
        px, py = int(pl["u"] * (pw - 1)), int(pl["v"] * (ph - 1))
        col = (60, 210, 255) if pl["kind"] == "stop" else (240, 240, 240)
        cv2.circle(prev, (px, py), 6 if pl["kind"] == "stop" else 4, col, -1)
    qa_path = os.path.join(RAW_DIR, "preview_australia_qa.jpg")
    cv2.imwrite(qa_path, prev, [int(cv2.IMWRITE_JPEG_QUALITY), 90])

    print(f"ALL AUSTRALIA DATA READY! DEM max={dem_clean.max():.1f}m | QA: {qa_path}")


if __name__ == "__main__":
    main()
