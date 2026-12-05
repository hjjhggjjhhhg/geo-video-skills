import * as THREE from "three";

export const WORLD_H = 10.0;
export const WORLD_W = 13.333333; // 2816 / 2112 = 4:3
export const BASE_ELEV_HEIGHT = 0.56; // Natural sculptural relief for Australia (Mt Kosciuszko 2228m)
export const REF_PEAK = 2228.0;

export function uvToWorldXZ(u: number, v: number): [number, number] {
  return [(u - 0.5) * WORLD_W, (v - 0.5) * WORLD_H];
}

export function shapeElevation(elevMeters: number): number {
  if (elevMeters <= 0) return 0;
  const n = Math.max(0, elevMeters / REF_PEAK);
  return (0.68 * n + 0.32 * Math.pow(n, 0.65)) * BASE_ELEV_HEIGHT;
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
): [number, number, number] => [
  lerp(a[0], b[0], t),
  lerp(a[1], b[1], t),
  lerp(a[2], b[2], t),
];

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
  in0: number,
  in1: number,
  out0: number,
  out1: number
): number {
  return clamp01(smoothstep(in0, in1, t) * (1 - smoothstep(out0, out1, t)));
}
