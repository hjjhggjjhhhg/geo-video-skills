#!/usr/bin/env python3
"""
Universal 3-tier Web Mercator basemap builder for historical city map documentaries.

Reads city_config.json and builds:
  - public/maps/macro_terrain.jpg       (AWS Mapzen Terrarium DEM warm parchment relief + Natural Earth water)
  - public/maps/regional_terrain.jpg    (Regional DEM warm parchment relief + Natural Earth water)
  - public/maps/regional_satellite.jpg  (EOX Sentinel-2 cloudless + subtle DEM hillshade)
  - public/maps/city_terrain.jpg        (City-scale carved DEM parchment relief)
  - public/maps/city_satellite.jpg      (Esri World Imagery high-res + subtle DEM hillshade)
  - public/maps/map_bounds.json         (Exact Web Mercator bounds for 0.00px SVG projection lock)
  - raw_data/maps_qa_preview.jpg        (5-panel visual QA sheet with city pin verification)

Usage:
  python3 build_city_maps.py --config city_config.json --project-dir .
"""

import argparse
import concurrent.futures
import io
import json
import math
import urllib.request
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw
from scipy.ndimage import binary_dilation, gaussian_filter, label

HEADERS = {"User-Agent": "CityHistoryMapDoc/1.0 (educational cartography)"}


def lon_to_tile_x(lon: float, z: int) -> int:
    return int(math.floor((lon + 180.0) / 360.0 * (2**z)))


def lat_to_tile_y(lat: float, z: int) -> int:
    lat = max(-85.0511, min(85.0511, lat))
    rad = math.radians(lat)
    return int(
        math.floor(
            (1.0 - math.log(math.tan(rad) + 1.0 / math.cos(rad)) / math.pi)
            / 2.0
            * (2**z)
        )
    )


def tile_x_to_lon(x: float, z: int) -> float:
    return x / (2**z) * 360.0 - 180.0


def tile_y_to_lat(y: float, z: int) -> float:
    n = math.pi - 2.0 * math.pi * y / (2**z)
    return math.degrees(math.atan(0.5 * (math.exp(n) - math.exp(-n))))


def lon_to_norm_x(lon: float) -> float:
    return (lon + 180.0) / 360.0


def lat_to_norm_y(lat: float) -> float:
    lat = max(-85.0511, min(85.0511, lat))
    rad = math.radians(lat)
    return (1.0 - math.log(math.tan(rad) + 1.0 / math.cos(rad)) / math.pi) / 2.0


def fetch_tile(cache_dir: Path, kind: str, z: int, x: int, y: int) -> Image.Image:
    ext = "png" if kind == "terrarium" else "jpg"
    p = cache_dir / f"{kind}_{z}_{x}_{y}.{ext}"
    if p.exists() and p.stat().st_size > 200:
        return Image.open(p).convert("RGB")

    if kind == "terrarium":
        url = f"https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{z}/{x}/{y}.png"
    elif kind == "esri":
        url = f"https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}"
    elif kind == "eox":
        url = f"https://tiles.maps.eox.at/wmts/1.0.0/s2cloudless-2021_3857/default/g/{z}/{y}/{x}.jpg"
    else:
        raise ValueError(f"Unknown tile kind: {kind}")

    for attempt in range(4):
        try:
            req = urllib.request.Request(url, headers=HEADERS)
            with urllib.request.urlopen(req, timeout=22) as resp:
                data = resp.read()
            p.write_bytes(data)
            im = Image.open(io.BytesIO(data))
            if im.mode == "P":
                im = im.convert("RGBA")
            return im.convert("RGB")
        except Exception as e:
            if attempt == 3:
                print(f"[WARN] Failed tile {kind} {z}/{x}/{y}: {e}")
                return Image.new(
                    "RGB",
                    (256, 256),
                    (128, 0, 0) if kind == "terrarium" else (36, 42, 36),
                )


def stitch_tiles(cache_dir: Path, kind: str, z: int, x0: int, x1: int, y0: int, y1: int) -> np.ndarray:
    nx = x1 - x0 + 1
    ny = y1 - y0 + 1
    coords = [(x, y) for y in range(y0, y1 + 1) for x in range(x0, x1 + 1)]
    print(f"Fetching {len(coords)} {kind} tiles (z={z}, x={x0}..{x1}, y={y0}..{y1})...")
    canvas = np.zeros((ny * 256, nx * 256, 3), dtype=np.uint8)

    def _get(xy):
        x, y = xy
        img = fetch_tile(cache_dir, kind, z, x, y)
        return x, y, np.asarray(img, dtype=np.uint8)

    with concurrent.futures.ThreadPoolExecutor(max_workers=16) as ex:
        for x, y, arr in ex.map(_get, coords):
            px = (x - x0) * 256
            py = (y - y0) * 256
            canvas[py : py + 256, px : px + 256] = arr
    return canvas


def decode_terrarium(rgb: np.ndarray) -> np.ndarray:
    r = rgb[:, :, 0].astype(np.float32)
    g = rgb[:, :, 1].astype(np.float32)
    b = rgb[:, :, 2].astype(np.float32)
    return (r * 256.0 + g + b / 256.0) - 32768.0


def compute_hillshade(dem: np.ndarray, pixel_m: float, z_factor: float = 5.0) -> np.ndarray:
    d = gaussian_filter(dem, sigma=0.75) * z_factor
    dy, dx = np.gradient(d, pixel_m)

    def shade(az_deg, alt_deg):
        az = math.radians(az_deg)
        alt = math.radians(alt_deg)
        lx = math.sin(az) * math.cos(alt)
        ly = -math.cos(az) * math.cos(alt)
        lz = math.sin(alt)
        inv = 1.0 / np.sqrt(dx * dx + dy * dy + 1.0)
        return np.clip((-dx * lx - dy * ly + lz) * inv, 0.0, 1.0)

    return np.clip(0.72 * shade(315.0, 36.0) + 0.28 * shade(260.0, 48.0), 0.0, 1.0)


def download_ne_geojson(raw_dir: Path, name: str, url: str):
    p = raw_dir / f"{name}.geojson"
    if p.exists() and p.stat().st_size > 1000:
        return json.loads(p.read_text(encoding="utf-8"))
    try:
        print(f"Downloading {name}...")
        req = urllib.request.Request(url, headers=HEADERS)
        with urllib.request.urlopen(req, timeout=35) as resp:
            raw = resp.read()
        p.write_bytes(raw)
        return json.loads(raw.decode("utf-8"))
    except Exception as e:
        print(f"[WARN] Could not download {name}: {e}")
        return None


def rasterize_geojson_water(lakes_gj, land_gj, bounds: dict, w: int, h: int) -> np.ndarray:
    mask_img = Image.new("L", (w, h), 0)
    draw = ImageDraw.Draw(mask_img)
    nx0, nx1 = bounds["nx0"], bounds["nx1"]
    ny0, ny1 = bounds["ny0"], bounds["ny1"]

    def project_ring(ring):
        return [
            (
                (lon_to_norm_x(lon) - nx0) / (nx1 - nx0) * w,
                (lat_to_norm_y(lat) - ny0) / (ny1 - ny0) * h,
            )
            for lon, lat in ring
        ]

    def draw_geom(geom, fill_val):
        if not geom:
            return
        gtype = geom.get("type")
        coords = geom.get("coordinates", [])
        if gtype == "Polygon" and coords:
            draw.polygon(project_ring(coords[0]), fill=fill_val)
        elif gtype == "MultiPolygon":
            for poly in coords:
                if poly:
                    draw.polygon(project_ring(poly[0]), fill=fill_val)

    if land_gj:
        draw.rectangle([0, 0, w, h], fill=255)
        for feat in land_gj.get("features", []):
            draw_geom(feat.get("geometry"), 0)

    if lakes_gj:
        for feat in lakes_gj.get("features", []):
            draw_geom(feat.get("geometry"), 255)

    return np.asarray(mask_img, dtype=np.uint8) > 127


def render_parchment_terrain(dem: np.ndarray, hs: np.ndarray, water_mask: np.ndarray) -> np.ndarray:
    """Museum-grade warm antique parchment/olive-ochre relief palette."""
    h, w = dem.shape
    elev = np.clip(dem, 0.0, 4200.0)

    stops_m = np.array([0, 15, 60, 180, 480, 1000, 1800, 3000, 4200], dtype=np.float32)
    stops_rgb = np.array(
        [
            [166, 159, 122],  # 0m alluvial plain
            [176, 166, 127],  # 15m basin floor
            [158, 154, 114],  # 60m foothills
            [144, 140, 100],  # 180m hills
            [156, 142, 102],  # 480m low mountains
            [172, 149, 106],  # 1000m loess plateau / mid ranges
            [184, 159, 116],  # 1800m high mountains (Qinling/Taihang/Yanshan)
            [196, 174, 134],  # 3000m alpine ridges (Longmen/West Sichuan)
            [212, 198, 170],  # 4200m snow-dusted high peaks
        ],
        dtype=np.float32,
    )

    base = np.zeros((h, w, 3), dtype=np.float32)
    for c in range(3):
        base[:, :, c] = np.interp(elev, stops_m, stops_rgb[:, c])

    hs_norm = (hs - 0.56) * 1.65
    lit = np.clip(1.0 + hs_norm * 0.52, 0.44, 1.38)
    out = base * lit[:, :, None]

    sun_boost = np.clip(hs_norm, 0.0, 1.0)
    out[:, :, 0] += sun_boost * 14.0
    out[:, :, 1] += sun_boost * 9.0
    out[:, :, 2] -= sun_boost * 4.0

    shad = np.clip(-hs_norm, 0.0, 1.0)
    out[:, :, 0] -= shad * 12.0
    out[:, :, 1] -= shad * 10.0
    out[:, :, 2] -= shad * 6.0

    if water_mask is not None and water_mask.any():
        water_alpha = gaussian_filter(water_mask.astype(np.float32), sigma=0.7)
        shore = binary_dilation(water_mask, iterations=2) & (~water_mask)
        water_col = np.array([46.0, 108.0, 156.0], dtype=np.float32)
        shore_col = np.array([98.0, 118.0, 112.0], dtype=np.float32)
        out = out * (1.0 - water_alpha[:, :, None]) + water_col[None, None, :] * water_alpha[:, :, None]
        shore_a = gaussian_filter(shore.astype(np.float32), sigma=0.6) * 0.35
        out = out * (1.0 - shore_a[:, :, None]) + shore_col[None, None, :] * shore_a[:, :, None]

    return np.clip(out, 0, 255).astype(np.uint8)


def grade_satellite(sat_rgb: np.ndarray, hs: np.ndarray) -> np.ndarray:
    """Documentary dark-rich color grade + subtle DEM hillshade relief boost."""
    arr = sat_rgb.astype(np.float32) * 0.88
    arr[:, :, 0] *= 1.03
    arr[:, :, 1] *= 1.01
    arr[:, :, 2] *= 0.94
    hs_mod = np.clip(0.84 + (hs - 0.52) * 0.65, 0.62, 1.24)
    arr *= hs_mod[:, :, None]
    norm = np.clip((np.clip(arr / 255.0, 0.0, 1.0) - 0.5) * 1.08 + 0.5, 0.0, 1.0)
    return np.clip(norm * 255.0, 0, 255).astype(np.uint8)


def build_layer(
    name: str,
    spec: dict,
    cache_dir: Path,
    out_maps: Path,
    lakes_gj=None,
    land_gj=None,
):
    z = int(spec["z"])
    x0 = lon_to_tile_x(spec["lonMin"], z)
    x1 = lon_to_tile_x(spec["lonMax"], z)
    y0 = lat_to_tile_y(spec["latMax"], z)
    y1 = lat_to_tile_y(spec["latMin"], z)

    actual_lon_min = tile_x_to_lon(x0, z)
    actual_lon_max = tile_x_to_lon(x1 + 1, z)
    actual_lat_max = tile_y_to_lat(y0, z)
    actual_lat_min = tile_y_to_lat(y1 + 1, z)

    w = (x1 - x0 + 1) * 256
    h = (y1 - y0 + 1) * 256
    bounds = {
        "name": name,
        "z": z,
        "width": w,
        "height": h,
        "lonMin": actual_lon_min,
        "lonMax": actual_lon_max,
        "latMin": actual_lat_min,
        "latMax": actual_lat_max,
        "nx0": x0 / (2**z),
        "nx1": (x1 + 1) / (2**z),
        "ny0": y0 / (2**z),
        "ny1": (y1 + 1) / (2**z),
    }

    mid_lat = 0.5 * (actual_lat_min + actual_lat_max)
    pixel_m = 156543.03392 * math.cos(math.radians(mid_lat)) / (2**z)

    dem_rgb = stitch_tiles(cache_dir, "terrarium", z, x0, x1, y0, y1)
    dem = decode_terrarium(dem_rgb)
    hs = compute_hillshade(dem, pixel_m=pixel_m, z_factor=float(spec.get("zFactor", 5.5)))

    sat_kind = spec.get("satellite")
    if sat_kind:
        sat_raw = stitch_tiles(cache_dir, sat_kind, z, x0, x1, y0, y1)
        sat_graded = grade_satellite(sat_raw, hs)
        Image.fromarray(sat_graded).save(out_maps / f"{name}_satellite.jpg", quality=90, optimize=True)
        print(f"Saved {name}_satellite.jpg ({w}x{h})")

    water_mask = None
    if name in ("macro", "regional"):
        water_mask = rasterize_geojson_water(lakes_gj, land_gj, bounds, w, h)
        sea = dem <= 0.1
        labeled, _ = label(sea)
        edge_labels = (
            set(np.unique(labeled[:, -1]))
            | set(np.unique(labeled[0, :]))
            | set(np.unique(labeled[-1, :]))
            | set(np.unique(labeled[:, 0]))
        )
        edge_labels.discard(0)
        ocean_dem = np.isin(labeled, list(edge_labels))
        water_mask = water_mask | ocean_dem

    terrain_rgb = render_parchment_terrain(dem, hs, water_mask)
    Image.fromarray(terrain_rgb).save(out_maps / f"{name}_terrain.jpg", quality=91, optimize=True)
    print(f"Saved {name}_terrain.jpg ({w}x{h})")

    # Report minimum safe camera zoom for 1920x1080 full-bleed edge-to-edge coverage
    min_z_x = math.log2(1920.0 / (256.0 * (bounds["nx1"] - bounds["nx0"])))
    min_z_y = math.log2(1080.0 / (256.0 * (bounds["ny1"] - bounds["ny0"])))
    bounds["minSafeFullBleedZoom"] = round(max(min_z_x, min_z_y) + 0.15, 2)
    print(f"  -> {name} full-bleed safe zoom >= {bounds['minSafeFullBleedZoom']}")
    return bounds


def main():
    ap = argparse.ArgumentParser(description="Build 3-tier Mercator DEM & satellite basemaps from city_config.json")
    ap.add_argument("--config", required=True, help="Path to city_config.json")
    ap.add_argument("--project-dir", default=".", help="Remotion project directory")
    args = ap.parse_args()

    root = Path(args.project_dir).resolve()
    cfg = json.loads(Path(args.config).read_text(encoding="utf-8"))

    raw_dir = root / "raw_data"
    cache_dir = raw_dir / "tile_cache"
    out_maps = root / "public" / "maps"
    cache_dir.mkdir(parents=True, exist_ok=True)
    out_maps.mkdir(parents=True, exist_ok=True)

    lakes_gj = download_ne_geojson(
        raw_dir,
        "ne_10m_lakes",
        "https://raw.githubusercontent.com/nvkelso/natural-earth-vector/master/geojson/ne_10m_lakes.geojson",
    )
    land_gj = download_ne_geojson(
        raw_dir,
        "ne_10m_land",
        "https://raw.githubusercontent.com/nvkelso/natural-earth-vector/master/geojson/ne_10m_land.geojson",
    )

    meta = {}
    for layer_name in ("macro", "regional", "city"):
        meta[layer_name] = build_layer(
            layer_name,
            cfg["layers"][layer_name],
            cache_dir,
            out_maps,
            lakes_gj=lakes_gj if layer_name != "city" else None,
            land_gj=land_gj if layer_name != "city" else None,
        )

    (out_maps / "map_bounds.json").write_text(json.dumps(meta, indent=2), encoding="utf-8")

    # Build 5-panel QA preview sheet with red circle at city center
    c_lon, c_lat = cfg["center"]["lon"], cfg["center"]["lat"]
    panels = [
        ("macro_terrain", out_maps / "macro_terrain.jpg"),
        ("regional_terrain", out_maps / "regional_terrain.jpg"),
        ("regional_satellite", out_maps / "regional_satellite.jpg"),
        ("city_terrain", out_maps / "city_terrain.jpg"),
        ("city_satellite", out_maps / "city_satellite.jpg"),
    ]
    pw, ph = 640, 480
    sheet = Image.new("RGB", (pw * 3, ph * 2), (18, 20, 24))
    for i, (lbl, path) in enumerate(panels):
        if not path.exists():
            continue
        im = Image.open(path).resize((pw, ph), Image.LANCZOS)
        b = meta[lbl.split("_")[0]]
        px = (lon_to_norm_x(c_lon) - b["nx0"]) / (b["nx1"] - b["nx0"]) * pw
        py = (lat_to_norm_y(c_lat) - b["ny0"]) / (b["ny1"] - b["ny0"]) * ph
        d = ImageDraw.Draw(im)
        d.ellipse([px - 7, py - 7, px + 7, py + 7], outline=(255, 78, 56), width=2)
        d.rectangle([8, 8, 280, 36], fill=(14, 16, 20))
        d.text((16, 14), f"{lbl} (minZ={b['minSafeFullBleedZoom']})", fill=(242, 212, 140))
        sheet.paste(im, ((i % 3) * pw, (i // 3) * ph))
    qa_path = raw_dir / "maps_qa_preview.jpg"
    sheet.save(qa_path, quality=88)
    print(f"Saved 5-panel QA preview: {qa_path}")


if __name__ == "__main__":
    main()
