import * as THREE from "three";
import { RegionMeta } from "./types";

export const WORLD_H = 10.0;
export const BASE_ELEV_HEIGHT = 0.72; // Safe sculptural ceiling (prevents needle spikes)

export function getWorldWidth(meta: RegionMeta): number {
  return WORLD_H * meta.aspect;
}

export function uvToWorldXZ(
  u: number,
  v: number,
  meta: RegionMeta
): [number, number] {
  const worldW = getWorldWidth(meta);
  return [(u - 0.5) * worldW, (v - 0.5) * WORLD_H];
}

export function getSliceWorldCoord(meta: RegionMeta): number {
  if (meta.sliceAxis === "meridian") {
    return (meta.uSlice - 0.5) * getWorldWidth(meta);
  }
  return (meta.vSlice - 0.5) * WORLD_H;
}

/**
 * Exact elevation shaping formula mirrored in GLSL vertex shader!
 */
export function shapeElevation(
  elevMeters: number,
  refPeakMeters: number
): number {
  if (elevMeters <= 0) return 0;
  const norm = Math.max(0, elevMeters / refPeakMeters);
  const shaped = 0.72 * norm + 0.28 * Math.pow(norm, 0.65);
  return shaped * BASE_ELEV_HEIGHT;
}

export function getWorldY(
  elevMeters: number,
  worldX: number,
  worldZ: number,
  refPeakMeters: number,
  elevationScale: number,
  focusX: number,
  focusZ: number,
  focusBoost: number,
  focusRadius: number
): number {
  const base = shapeElevation(elevMeters, refPeakMeters);
  if (base <= 0) return 0;
  const dx = worldX - focusX;
  const dz = worldZ - focusZ;
  const localMult =
    focusBoost > 0.001
      ? 1.0 + focusBoost * Math.exp(-(dx * dx + dz * dz) / (2.0 * focusRadius * focusRadius))
      : 1.0;
  return base * elevationScale * localMult;
}

export function sampleDemGrid(
  grid: Float32Array,
  gridW: number,
  gridH: number,
  u: number,
  v: number
): { elev: number; isLand: boolean } {
  const fx = Math.max(0, Math.min(gridW - 1, u * (gridW - 1)));
  const fy = Math.max(0, Math.min(gridH - 1, v * (gridH - 1)));
  const x0 = Math.floor(fx);
  const y0 = Math.floor(fy);
  const x1 = Math.min(gridW - 1, x0 + 1);
  const y1 = Math.min(gridH - 1, y0 + 1);
  const tx = fx - x0;
  const ty = fy - y0;

  const vals = [
    grid[y0 * gridW + x0],
    grid[y0 * gridW + x1],
    grid[y1 * gridW + x0],
    grid[y1 * gridW + x1],
  ];
  const weights = [(1 - tx) * (1 - ty), tx * (1 - ty), (1 - tx) * ty, tx * ty];

  let sum = 0;
  let wSum = 0;
  for (let i = 0; i < 4; i++) {
    if (vals[i] > -500) {
      sum += vals[i] * weights[i];
      wSum += weights[i];
    }
  }
  if (wSum < 0.45) return { elev: 0, isLand: false };
  return { elev: sum / wSum, isLand: true };
}

export function projectToScreen(
  worldPos: THREE.Vector3,
  camera: THREE.PerspectiveCamera,
  width: number,
  height: number
): { x: number; y: number; visible: boolean } {
  const projected = worldPos.clone().project(camera);
  const visible =
    projected.z >= -1 &&
    projected.z <= 1 &&
    projected.x >= -1.15 &&
    projected.x <= 1.15 &&
    projected.y >= -1.15 &&
    projected.y <= 1.15;
  return {
    x: (projected.x * 0.5 + 0.5) * width,
    y: (-projected.y * 0.5 + 0.5) * height,
    visible,
  };
}

export const clamp01 = (t: number) => Math.max(0, Math.min(1, t));
export const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
export const lerpVec3 = (
  a: [number, number, number],
  b: [number, number, number],
  t: number
): [number, number, number] => [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)];

export function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = clamp01((x - edge0) / (edge1 - edge0));
  return t * t * (3 - 2 * t);
}

export function smootherstep(edge0: number, edge1: number, x: number): number {
  const t = clamp01((x - edge0) / (edge1 - edge0));
  return t * t * t * (t * (t * 6 - 15) + 10);
}

export function windowFade(
  t: number,
  tInStart: number,
  tInEnd: number,
  tOutStart: number,
  tOutEnd: number
): number {
  return clamp01(smoothstep(tInStart, tInEnd, t) * (1 - smoothstep(tOutStart, tOutEnd, t)));
}
