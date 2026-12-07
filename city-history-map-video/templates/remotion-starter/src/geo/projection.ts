import type { CSSProperties } from "react";

export interface LayerBounds {
  name: string;
  z: number;
  width: number;
  height: number;
  lonMin: number;
  lonMax: number;
  latMin: number;
  latMax: number;
  nx0: number;
  nx1: number;
  ny0: number;
  ny1: number;
}

export interface CameraState {
  lon: number;
  lat: number;
  /** Web Mercator continuous zoom level (e.g. 6.2 = East China, 8.8 = Jianghuai, 11.8 = Nanjing City) */
  zoom: number;
  /** 0..1 opacity of warm parchment terrain relief */
  terrainOpacity: number;
  /** 0..1 opacity of satellite imagery */
  satOpacity: number;
  /** 0..1 subtle dark atmospheric grade over map for legibility / somber moments */
  dim: number;
  /** 0..1 subtle desaturation (e.g., 1937 solemn remembrance) */
  desaturate?: number;
}

export interface CameraKeyframe extends CameraState {
  t: number;
}

export const SCREEN_W = 1920;
export const SCREEN_H = 1080;

export function lonToNormX(lon: number): number {
  return (lon + 180.0) / 360.0;
}

export function latToNormY(lat: number): number {
  const clamped = Math.max(-85.0511, Math.min(85.0511, lat));
  const rad = (clamped * Math.PI) / 180.0;
  return (1.0 - Math.log(Math.tan(rad) + 1.0 / Math.cos(rad)) / Math.PI) / 2.0;
}

export function clamp01(v: number): number {
  return Math.max(0, Math.min(1, v));
}

export function smootherstep(t: number): number {
  const x = clamp01(t);
  return x * x * x * (x * (x * 6 - 15) + 10);
}

export function easeOutCubic(t: number): number {
  const x = clamp01(t);
  return 1 - Math.pow(1 - x, 3);
}

export function easeInOutCubic(t: number): number {
  const x = clamp01(t);
  return x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2;
}

/**
 * Evaluate smooth continuous camera state at time tSec.
 * Uses smootherstep easing and interpolates in Web Mercator (nx, ny) space
 * with smooth zoom interpolation so map glides feel effortless and cinematic.
 */
export function evaluateCamera(tSec: number, keyframes: CameraKeyframe[]): CameraState {
  if (keyframes.length === 0) {
    return { lon: 118.7969, lat: 32.0603, zoom: 11.5, terrainOpacity: 0, satOpacity: 1, dim: 0.15, desaturate: 0 };
  }
  if (tSec <= keyframes[0].t) {
    return { ...keyframes[0], desaturate: keyframes[0].desaturate ?? 0 };
  }
  const last = keyframes[keyframes.length - 1];
  if (tSec >= last.t) {
    return { ...last, desaturate: last.desaturate ?? 0 };
  }

  let i = 0;
  for (let k = 0; k < keyframes.length - 1; k++) {
    if (tSec >= keyframes[k].t && tSec <= keyframes[k + 1].t) {
      i = k;
      break;
    }
  }
  const a = keyframes[i];
  const b = keyframes[i + 1];
  const span = Math.max(1e-6, b.t - a.t);
  const u = smootherstep((tSec - a.t) / span);

  return {
    lon: a.lon + (b.lon - a.lon) * u,
    lat: a.lat + (b.lat - a.lat) * u,
    zoom: a.zoom + (b.zoom - a.zoom) * u,
    terrainOpacity: a.terrainOpacity + (b.terrainOpacity - a.terrainOpacity) * u,
    satOpacity: a.satOpacity + (b.satOpacity - a.satOpacity) * u,
    dim: a.dim + (b.dim - a.dim) * u,
    desaturate: (a.desaturate ?? 0) + ((b.desaturate ?? 0) - (a.desaturate ?? 0)) * u,
  };
}

/**
 * Project a WGS84 (lon, lat) point into exact 1920x1080 screen pixel coordinates!
 * World pixel size at zoom Z is 256 * 2^Z (standard Web Mercator tile scale).
 */
export function projectPoint(
  lon: number,
  lat: number,
  cam: CameraState,
  width = SCREEN_W,
  height = SCREEN_H
): [number, number] {
  const worldPx = 256.0 * Math.pow(2.0, cam.zoom);
  const cx = lonToNormX(cam.lon) * worldPx;
  const cy = latToNormY(cam.lat) * worldPx;
  const px = lonToNormX(lon) * worldPx;
  const py = latToNormY(lat) * worldPx;
  return [width * 0.5 + (px - cx), height * 0.5 + (py - cy)];
}

/**
 * Compute exact CSS positioning & size for a pre-stitched Web Mercator raster layer
 * so it registers to 0.00px with projectPoint()!
 */
export function computeBasemapStyle(
  bounds: LayerBounds,
  cam: CameraState,
  opacity: number,
  width = SCREEN_W,
  height = SCREEN_H
): CSSProperties {
  const worldPx = 256.0 * Math.pow(2.0, cam.zoom);
  const cx = lonToNormX(cam.lon) * worldPx;
  const cy = latToNormY(cam.lat) * worldPx;

  const left = width * 0.5 + bounds.nx0 * worldPx - cx;
  const top = height * 0.5 + bounds.ny0 * worldPx - cy;
  const drawW = (bounds.nx1 - bounds.nx0) * worldPx;
  const drawH = (bounds.ny1 - bounds.ny0) * worldPx;

  return {
    position: "absolute",
    left: 0,
    top: 0,
    width: `${drawW}px`,
    height: `${drawH}px`,
    transform: `translate3d(${left}px, ${top}px, 0)`,
    transformOrigin: "0 0",
    opacity,
    pointerEvents: "none",
    willChange: "transform, opacity",
  };
}

/** Meters per screen pixel at given lat & Mercator zoom */
export function metersPerPixel(lat: number, zoom: number): number {
  return (156543.03392 * Math.cos((lat * Math.PI) / 180.0)) / Math.pow(2.0, zoom);
}

/** Format decimal degrees as cartographic DMS string e.g. 32°03'N */
export function formatCoordDMS(val: number, isLat: boolean): string {
  const dir = isLat ? (val >= 0 ? "N" : "S") : val >= 0 ? "E" : "W";
  const abs = Math.abs(val);
  const deg = Math.floor(abs);
  const minFloat = (abs - deg) * 60;
  const min = Math.floor(minFloat);
  const sec = Math.floor((minFloat - min) * 60);
  return `${deg}°${String(min).padStart(2, "0")}'${String(sec).padStart(2, "0")}"${dir}`;
}

/** Build smooth Catmull-Rom cubic Bezier SVG path string from screen points */
export function buildSmoothSvgPath(pts: [number, number][], closed = false): string {
  if (pts.length < 2) return "";
  if (pts.length === 2) {
    return `M ${pts[0][0].toFixed(1)} ${pts[0][1].toFixed(1)} L ${pts[1][0].toFixed(1)} ${pts[1][1].toFixed(1)}`;
  }

  let d = `M ${pts[0][0].toFixed(1)} ${pts[0][1].toFixed(1)}`;
  const n = pts.length;
  const segs = closed ? n : n - 1;

  for (let i = 0; i < segs; i++) {
    const p0 = pts[(i - 1 + n) % n];
    const p1 = pts[i % n];
    const p2 = pts[(i + 1) % n];
    const p3 = pts[(i + 2) % n];

    const c0 = !closed && i === 0 ? p1 : p0;
    const c3 = !closed && i === n - 2 ? p2 : p3;

    const cp1x = p1[0] + (p2[0] - c0[0]) / 6;
    const cp1y = p1[1] + (p2[1] - c0[1]) / 6;
    const cp2x = p2[0] - (c3[0] - p1[0]) / 6;
    const cp2y = p2[1] - (c3[1] - p1[1]) / 6;

    d += ` C ${cp1x.toFixed(1)} ${cp1y.toFixed(1)}, ${cp2x.toFixed(1)} ${cp2y.toFixed(1)}, ${p2[0].toFixed(1)} ${p2[1].toFixed(1)}`;
  }
  if (closed) d += " Z";
  return d;
}

/** Build straight SVG polygon/polyline path (ideal for crisp city walls) */
export function buildPolyPath(pts: [number, number][], closed = true): string {
  if (pts.length < 2) return "";
  const parts = pts.map((p, idx) => `${idx === 0 ? "M" : "L"} ${p[0].toFixed(1)} ${p[1].toFixed(1)}`);
  if (closed) parts.push("Z");
  return parts.join(" ");
}

/** Approximate polyline pixel length for exact stroke-dashoffset animation */
export function polylineLength(pts: [number, number][], closed = false): number {
  let total = 0;
  for (let i = 1; i < pts.length; i++) {
    total += Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]);
  }
  if (closed && pts.length > 2) {
    total += Math.hypot(pts[0][0] - pts[pts.length - 1][0], pts[0][1] - pts[pts.length - 1][1]);
  }
  return Math.max(1, total);
}

/**
 * Evaluate a quadratic Bezier arc between two screen points (from -> to) with perpendicular bend,
 * returning sampled polyline up to progress [0..1] + tip position & angle for an arrowhead!
 */
export function evaluateCurvedArrow(
  p0: [number, number],
  p2: [number, number],
  bend: number,
  progress: number,
  steps = 36
): { path: string; tip: [number, number]; angleDeg: number; length: number } {
  const dx = p2[0] - p0[0];
  const dy = p2[1] - p0[1];
  const dist = Math.hypot(dx, dy) || 1;
  // Perpendicular normal
  const nx = -dy / dist;
  const ny = dx / dist;
  const cx = (p0[0] + p2[0]) * 0.5 + nx * dist * bend;
  const cy = (p0[1] + p2[1]) * 0.5 + ny * dist * bend;

  const uMax = clamp01(progress);
  const sampled: [number, number][] = [];
  const nSteps = Math.max(2, Math.ceil(steps * uMax));
  for (let i = 0; i <= nSteps; i++) {
    const t = (uMax * i) / nSteps;
    const mt = 1 - t;
    const x = mt * mt * p0[0] + 2 * mt * t * cx + t * t * p2[0];
    const y = mt * mt * p0[1] + 2 * mt * t * cy + t * t * p2[1];
    sampled.push([x, y]);
  }

  // Exact derivative at t = uMax for smooth arrowhead rotation
  const t = uMax;
  const tx = 2 * (1 - t) * (cx - p0[0]) + 2 * t * (p2[0] - cx);
  const ty = 2 * (1 - t) * (cy - p0[1]) + 2 * t * (p2[1] - cy);
  const angleDeg = (Math.atan2(ty, tx) * 180) / Math.PI;

  const tip = sampled[sampled.length - 1];
  return {
    path: buildPolyPath(sampled, false),
    tip,
    angleDeg,
    length: polylineLength(sampled, false),
  };
}
