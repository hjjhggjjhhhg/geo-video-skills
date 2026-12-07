#!/usr/bin/env python3
"""
Sample real AWS Mapzen Terrarium DEM elevation along a city's custom transect waypoints
(defined in city_config.json["transect"]) using cached tiles from build_city_maps.py.

Usage:
  python3 sample_dem_transect.py --config city_config.json --project-dir .
"""

import argparse
import json
import math
from pathlib import Path
import numpy as np
from PIL import Image


def lon_to_nx(lon: float) -> float:
    return (lon + 180.0) / 360.0


def lat_to_ny(lat: float) -> float:
    lat = max(-85.0511, min(85.0511, lat))
    r = math.radians(lat)
    return (1.0 - math.log(math.tan(r) + 1.0 / math.cos(r)) / math.pi) / 2.0


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--config", required=True, help="Path to city_config.json")
    ap.add_argument("--project-dir", default=".", help="Remotion project directory")
    args = ap.parse_args()

    root = Path(args.project_dir).resolve()
    cfg = json.loads(Path(args.config).read_text(encoding="utf-8"))
    tr = cfg.get("transect")
    if not tr or not tr.get("waypoints"):
        print("No transect waypoints configured; skipping.")
        return

    z = int(tr.get("tileZoom", cfg["layers"]["city"]["z"]))
    cache = root / "raw_data" / "tile_cache"
    tile_cache = {}

    def get_elev(lon: float, lat: float) -> float:
        nx = lon_to_nx(lon) * (2**z)
        ny = lat_to_ny(lat) * (2**z)
        tx, ty = int(math.floor(nx)), int(math.floor(ny))
        px = min(255, max(0, int((nx - tx) * 256)))
        py = min(255, max(0, int((ny - ty) * 256)))
        key = (tx, ty)
        if key not in tile_cache:
            p = cache / f"terrarium_{z}_{tx}_{ty}.png"
            if not p.exists():
                return 0.0
            arr = np.asarray(Image.open(p).convert("RGB"), dtype=np.float32)
            tile_cache[key] = (arr[:, :, 0] * 256.0 + arr[:, :, 1] + arr[:, :, 2] / 256.0) - 32768.0
        return float(tile_cache[key][py, px])

    wps = tr["waypoints"]  # [{lon, lat, label}, ...]
    ref_lat = sum(w["lat"] for w in wps) / len(wps)
    cum = [0.0]
    for i in range(1, len(wps)):
        dlon = (wps[i]["lon"] - wps[i - 1]["lon"]) * math.cos(math.radians(ref_lat)) * 111.32
        dlat = (wps[i]["lat"] - wps[i - 1]["lat"]) * 111.32
        cum.append(cum[-1] + math.hypot(dlon, dlat))
    total_km = max(0.01, cum[-1])

    n_pts = int(tr.get("samples", 110))
    points = []
    for i in range(n_pts):
        d_km = total_km * i / (n_pts - 1)
        seg = 0
        for s in range(len(cum) - 1):
            if d_km >= cum[s]:
                seg = s
        seg_len = max(1e-6, cum[seg + 1] - cum[seg])
        u = min(1.0, max(0.0, (d_km - cum[seg]) / seg_len))
        lon = wps[seg]["lon"] + (wps[seg + 1]["lon"] - wps[seg]["lon"]) * u
        lat = wps[seg]["lat"] + (wps[seg + 1]["lat"] - wps[seg]["lat"]) * u
        elev = max(0.0, get_elev(lon, lat))
        points.append({"km": round(d_km, 2), "lon": round(lon, 5), "lat": round(lat, 5), "elev": round(elev, 1)})

    markers = [
        {
            "km": round(cum[i], 2),
            "frac": round(cum[i] / total_km, 4),
            "elev": round(max(0.0, get_elev(w["lon"], w["lat"])), 1),
            "label": w["label"],
            "lon": w["lon"],
            "lat": w["lat"],
        }
        for i, w in enumerate(wps)
    ]

    peak = max(p["elev"] for p in points)
    out = {
        "title": tr.get("title", "城市真实高程剖面"),
        "totalKm": round(total_km, 2),
        "peakElev": round(peak, 1),
        "points": points,
        "markers": markers,
    }
    out_path = root / "public" / "maps" / "dem_transect.json"
    out_path.parent.mkdir(parents=True, exist_ok=True)
    out_path.write_text(json.dumps(out, indent=2, ensure_ascii=False), encoding="utf-8")
    print(f"Saved real DEM transect: {out_path} ({out['totalKm']} km, peak={peak:.1f} m)")


if __name__ == "__main__":
    main()
