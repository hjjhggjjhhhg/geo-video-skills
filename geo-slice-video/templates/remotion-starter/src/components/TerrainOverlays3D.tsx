import React, { useMemo } from "react";
import * as THREE from "three";
import { LoadedRegionAssets } from "../dataLoader";
import { getWorldY, uvToWorldXZ } from "../geo";
import { RegionMeta } from "../types";
import {
  BoatModel,
  CarModel,
  IcebreakerModel,
  PlaneModel,
  TrainCarTransform,
  TrainModel,
} from "./Vehicles3D";

export interface TransectOverlayItem {
  key: string; // key inside vectors.profiles
  progress: number;
  opacity: number;
  radius?: number;
}

export interface DividerOverlayItem {
  key: string; // key inside vectors.dividers
  progress: number;
  opacity: number;
  showCar?: boolean; // Optional expedition SUV tracing the mountain ridge divider
  carColor?: string;
}

export type VehicleKind = "car" | "train" | "plane" | "boat" | "icebreaker";

export interface VehicleTrackItem {
  key: string;
  kind: VehicleKind;
  points: [number, number, number][]; // [u, v, elevMeters]
  progress: number; // 0..1 track ribbon draw progress
  vehicleT: number; // 0..1 vehicle position along track
  opacity: number;
  vehicleOpacity?: number;
  ribbonColor?: string;
  ribbonRadius?: number;
  arcMaxHeight?: number; // > 0 for high-altitude arched flight corridors
  livery?: "survey" | "airliner";
  carColor?: string;
  trainCars?: number;
  bankRad?: number;
}

export interface Overlay3DState {
  elevationScale: number;
  focusX: number;
  focusZ: number;
  focusBoost: number;
  focusRadius: number;
  cameraDist?: number; // Used for responsive miniature vehicle scale: clamp(cameraDist * 0.026, 0.36, 0.84)
  cutLineProgress: number;
  cutLineOpacity: number;
  cutLineSurveyPlane?: boolean; // Optional aerial survey jet sweeping the cut line
  dividers: DividerOverlayItem[];
  transects: TransectOverlayItem[];
  vehicleTracks?: VehicleTrackItem[]; // Optional cars, articulated trains, airliners, boats, icebreakers
  soloRiverNames?: string[]; // Optional highlight subset during an Act
  soloRiverProgress?: number;
  soloRiverOpacity?: number;
  allRiversProgress: number;
  allRiversOpacity: number;
  useRiverBoats?: boolean; // Replace flow dots with downstream-oriented 3D BoatModels + V-wakes
  flowTime: number;
}

function smoothTransectPoints(
  pts: [number, number, number][],
  windowHalf = 2
): [number, number, number][] {
  return pts.map((p, i) => {
    if (i === 0 || i === pts.length - 1) return p;
    const hw = Math.min(windowHalf, i, pts.length - 1 - i);
    let sum = 0;
    let cnt = 0;
    for (let k = i - hw; k <= i + hw; k++) {
      sum += pts[k][2];
      cnt++;
    }
    return [p[0], p[1], sum / cnt];
  });
}

function pointToWorld(
  pt: [number, number, number],
  yOffset: number,
  meta: RegionMeta,
  state: Overlay3DState,
  extraArcY = 0
): THREE.Vector3 {
  const [x, z] = uvToWorldXZ(pt[0], pt[1], meta);
  const y =
    getWorldY(
      pt[2],
      x,
      z,
      meta.refPeakMeters,
      state.elevationScale,
      state.focusX,
      state.focusZ,
      state.focusBoost,
      state.focusRadius
    ) +
    yOffset +
    extraArcY;
  return new THREE.Vector3(x, y, z);
}

function buildTerrainRibbon(
  points: [number, number, number][],
  progress: number,
  radius: number,
  yOffset: number,
  meta: RegionMeta,
  state: Overlay3DState,
  arcMaxHeight = 0
): THREE.TubeGeometry | null {
  if (progress <= 0.005 || points.length < 2) return null;
  const totalSegs = points.length - 1;
  const exactEnd = Math.min(1, progress) * totalSegs;
  const endIdx = Math.floor(exactEnd);
  const frac = exactEnd - endIdx;

  const vecs: THREE.Vector3[] = [];
  for (let i = 0; i <= Math.min(endIdx, totalSegs); i++) {
    const arcY = arcMaxHeight > 0 ? Math.sin((i / totalSegs) * Math.PI) * arcMaxHeight : 0;
    vecs.push(pointToWorld(points[i], yOffset, meta, state, arcY));
  }
  if (endIdx < totalSegs && frac > 0.001) {
    const a = points[endIdx];
    const b = points[endIdx + 1];
    const arcY =
      arcMaxHeight > 0 ? Math.sin(((endIdx + frac) / totalSegs) * Math.PI) * arcMaxHeight : 0;
    vecs.push(
      pointToWorld(
        [a[0] + (b[0] - a[0]) * frac, a[1] + (b[1] - a[1]) * frac, a[2] + (b[2] - a[2]) * frac],
        yOffset,
        meta,
        state,
        arcY
      )
    );
  }
  if (vecs.length < 2) return null;
  const curve = new THREE.CatmullRomCurve3(vecs);
  return new THREE.TubeGeometry(curve, Math.max(8, Math.min(200, vecs.length * 2)), radius, 6, false);
}

function samplePoseAt(
  points: [number, number, number][],
  t: number,
  yOffset: number,
  meta: RegionMeta,
  state: Overlay3DState,
  arcMaxHeight = 0
): { position: THREE.Vector3; tangent: THREE.Vector3; groundY: number } | null {
  if (points.length < 2 || t < 0 || t > 1) return null;
  const evalAt = (tt: number) => {
    const tc = Math.max(0, Math.min(1, tt));
    const f = tc * (points.length - 1);
    const idx = Math.min(points.length - 2, Math.floor(f));
    const frac = f - idx;
    const a = points[idx];
    const b = points[idx + 1];
    const interp: [number, number, number] = [
      a[0] + (b[0] - a[0]) * frac,
      a[1] + (b[1] - a[1]) * frac,
      a[2] + (b[2] - a[2]) * frac,
    ];
    const arcY = arcMaxHeight > 0 ? Math.sin(tc * Math.PI) * arcMaxHeight : 0;
    const p = pointToWorld(interp, yOffset, meta, state, arcY);
    const g = pointToWorld(interp, 0.01, meta, state, 0).y;
    return { p, g };
  };
  const dt = Math.min(0.012, 1 / Math.max(10, points.length - 1));
  const cur = evalAt(t);
  const pPrev = evalAt(Math.max(0, t - dt)).p;
  const pNext = evalAt(Math.min(1, t + dt)).p;
  const tangent = pNext.clone().sub(pPrev);
  if (tangent.lengthSq() < 1e-8) tangent.set(1, 0, 0);
  else tangent.normalize();
  return { position: cur.p, tangent, groundY: cur.g };
}

export const TerrainOverlays3D: React.FC<{
  assets: LoadedRegionAssets;
  state: Overlay3DState;
}> = ({ assets, state }) => {
  const { vectors } = assets;
  const { meta } = vectors;
  const camDist = state.cameraDist ?? 15.0;
  const vScale = Math.max(0.36, Math.min(0.84, camDist * 0.026));

  const cutPts = useMemo(
    () =>
      smoothTransectPoints(
        vectors.profiles.mainSlice.points.map((p) => [p.u, p.v, p.elev] as [number, number, number]),
        2
      ),
    [vectors]
  );

  const cutGeom = useMemo(
    () => (state.cutLineOpacity > 0.01 ? buildTerrainRibbon(cutPts, state.cutLineProgress, 0.02, 0.032, meta, state) : null),
    [cutPts, meta, state]
  );

  const cutPlanePose = useMemo(() => {
    if (!state.cutLineSurveyPlane || state.cutLineOpacity <= 0.01) return null;
    if (state.cutLineProgress <= 0.01 || state.cutLineProgress >= 0.995) return null;
    return samplePoseAt(cutPts, state.cutLineProgress, 0.52, meta, state);
  }, [cutPts, meta, state]);

  const dividerMeshes = useMemo(() => {
    return state.dividers
      .map((d) => {
        const pts = vectors.dividers[d.key];
        if (!pts || d.opacity <= 0.01 || d.progress <= 0.01) return null;
        const geom = buildTerrainRibbon(pts, d.progress, 0.022, 0.06, meta, state);
        const carPose =
          d.showCar && d.progress > 0.01 && d.progress < 0.995
            ? samplePoseAt(pts, d.progress, 0.055, meta, state)
            : null;
        return geom ? { key: d.key, geom, opacity: d.opacity, carPose, carColor: d.carColor } : null;
      })
      .filter(Boolean) as {
      key: string;
      geom: THREE.TubeGeometry;
      opacity: number;
      carPose: ReturnType<typeof samplePoseAt>;
      carColor?: string;
    }[];
  }, [vectors.dividers, meta, state]);

  const transectMeshes = useMemo(() => {
    const tubes: { key: string; geom: THREE.TubeGeometry; opacity: number }[] = [];
    const dots: { key: string; pos: THREE.Vector3; opacity: number }[] = [];
    for (const tr of state.transects) {
      const prof = vectors.profiles[tr.key];
      if (!prof || tr.opacity <= 0.01 || tr.progress <= 0.01) continue;
      const pts = smoothTransectPoints(prof.points.map((p) => [p.u, p.v, p.elev] as [number, number, number]), 3);
      const geom = buildTerrainRibbon(pts, tr.progress, tr.radius ?? 0.012, 0.036, meta, state);
      if (geom) tubes.push({ key: tr.key, geom, opacity: tr.opacity });
      const p0 = samplePoseAt(pts, 0, 0.045, meta, state)?.position;
      const p1 = samplePoseAt(pts, tr.progress, 0.045, meta, state)?.position;
      if (p0) dots.push({ key: `${tr.key}-0`, pos: p0, opacity: tr.opacity });
      if (p1) dots.push({ key: `${tr.key}-1`, pos: p1, opacity: tr.opacity });
    }
    return { tubes, dots };
  }, [vectors.profiles, meta, state]);

  const vehicleTrackMeshes = useMemo(() => {
    return (state.vehicleTracks ?? [])
      .map((vt) => {
        if (vt.opacity <= 0.01 || vt.progress <= 0.005 || vt.points.length < 2) return null;
        const arcH = vt.arcMaxHeight ?? (vt.kind === "plane" ? 1.8 : 0);
        const yOff = vt.kind === "plane" ? 0.30 : vt.kind === "icebreaker" ? 0.03 : 0.042;
        const geom = buildTerrainRibbon(
          vt.points,
          vt.progress,
          vt.ribbonRadius ?? 0.02,
          yOff,
          meta,
          state,
          arcH
        );
        const vOp = vt.vehicleOpacity ?? vt.opacity;
        let pose: ReturnType<typeof samplePoseAt> = null;
        const trainCars: TrainCarTransform[] = [];
        if (vOp > 0.01) {
          if (vt.kind === "train") {
            const count = vt.trainCars ?? 5;
            const spacingT = 0.0155 * (vScale / 0.56);
            for (let i = 0; i < count; i++) {
              const ct = vt.vehicleT - i * spacingT;
              if (ct >= 0 && ct <= 1) {
                const p = samplePoseAt(vt.points, ct, 0.06, meta, state);
                if (p) trainCars.push({ position: p.position, tangent: p.tangent });
              }
            }
          } else if (vt.vehicleT >= 0 && vt.vehicleT <= 1) {
            pose = samplePoseAt(vt.points, vt.vehicleT, yOff + 0.01, meta, state, arcH);
          }
        }
        return { vt, geom, pose, trainCars, vOp };
      })
      .filter(Boolean) as {
      vt: VehicleTrackItem;
      geom: THREE.TubeGeometry | null;
      pose: ReturnType<typeof samplePoseAt>;
      trainCars: TrainCarTransform[];
      vOp: number;
    }[];
  }, [state, meta, vScale]);

  const riverMeshes = useMemo(() => {
    const showSolo = (state.soloRiverOpacity ?? 0) > 0.01 && (state.soloRiverNames?.length ?? 0) > 0;
    const showAll = state.allRiversOpacity > 0.01;
    if (!showSolo && !showAll) return { tubes: [], dots: [], boats: [] };

    const tubes: { key: string; geom: THREE.TubeGeometry; color: string; opacity: number }[] = [];
    const dots: { key: string; pos: THREE.Vector3; opacity: number; scale: number }[] = [];
    const boats: { key: string; pos: THREE.Vector3; tan: THREE.Vector3; opacity: number }[] = [];
    const soloSet = new Set(state.soloRiverNames ?? []);

    vectors.rivers.forEach((rv, idx) => {
      let prog = 0;
      let op = 0;
      const isMain = rv.group === "main";
      if (showAll) {
        prog = state.allRiversProgress;
        op = state.allRiversOpacity * (isMain ? 0.95 : 0.62);
      } else if (showSolo && soloSet.has(rv.name)) {
        prog = state.soloRiverProgress ?? 0;
        op = (state.soloRiverOpacity ?? 0) * (isMain ? 0.96 : 0.48);
      }
      if (op <= 0.01 || prog <= 0.01) return;

      const geom = buildTerrainRibbon(rv.points, prog, isMain ? 0.022 : 0.013, 0.024, meta, state);
      if (geom) tubes.push({ key: `${rv.name}-${idx}`, geom, color: isMain ? "#4dc8ff" : "#3a9ad9", opacity: op });

      if (isMain && prog > 0.15) {
        for (let k = 0; k < 3; k++) {
          const tFlow = ((state.flowTime * (state.useRiverBoats ? 0.14 : 0.24) + k / 3 + idx * 0.17) % 1.0) * prog;
          const pose = samplePoseAt(rv.points, tFlow, 0.05, meta, state);
          if (!pose) continue;
          if (state.useRiverBoats) {
            if (tFlow > 0.04 && tFlow < prog - 0.02) {
              boats.push({ key: `boat-${idx}-${k}`, pos: pose.position, tan: pose.tangent, opacity: op });
            }
          } else {
            dots.push({ key: `dot-${idx}-${k}`, pos: pose.position, opacity: op, scale: showAll ? 0.044 : 0.03 });
          }
        }
      }
    });
    return { tubes, dots, boats };
  }, [vectors.rivers, meta, state]);

  return (
    <group>
      {cutGeom && (
        <mesh geometry={cutGeom} renderOrder={10}>
          <meshBasicMaterial color="#f6cc68" transparent opacity={state.cutLineOpacity} depthTest={false} />
        </mesh>
      )}
      {cutPlanePose && (
        <PlaneModel
          position={cutPlanePose.position}
          tangent={cutPlanePose.tangent}
          groundY={cutPlanePose.groundY}
          scale={vScale * 1.12}
          opacity={state.cutLineOpacity}
          livery="survey"
        />
      )}
      {dividerMeshes.map((d) => (
        <React.Fragment key={d.key}>
          <mesh geometry={d.geom} renderOrder={10}>
            <meshBasicMaterial color="#f5ecd2" transparent opacity={d.opacity * 0.9} depthTest={false} />
          </mesh>
          {d.carPose && (
            <CarModel
              position={d.carPose.position}
              tangent={d.carPose.tangent}
              scale={vScale * 0.92}
              opacity={d.opacity}
              color={d.carColor ?? "#f2992e"}
            />
          )}
        </React.Fragment>
      ))}
      {transectMeshes.tubes.map((t) => (
        <mesh key={t.key} geometry={t.geom} renderOrder={12}>
          <meshBasicMaterial color="#f7d270" transparent opacity={t.opacity} depthTest={false} />
        </mesh>
      ))}
      {transectMeshes.dots.map((d) => (
        <mesh key={d.key} position={d.pos} renderOrder={14}>
          <sphereGeometry args={[0.023, 16, 16]} />
          <meshBasicMaterial color="#fff2c2" transparent opacity={d.opacity} depthTest={false} />
        </mesh>
      ))}
      {vehicleTrackMeshes.map(({ vt, geom, pose, trainCars, vOp }) => (
        <React.Fragment key={vt.key}>
          {geom && (
            <mesh geometry={geom} renderOrder={vt.kind === "plane" ? 15 : 11}>
              <meshBasicMaterial
                color={
                  vt.ribbonColor ??
                  (vt.kind === "train"
                    ? "#ffbe44"
                    : vt.kind === "plane"
                      ? "#7cd4ff"
                      : vt.kind === "icebreaker"
                        ? "#7cf0ff"
                        : "#ff8448")
                }
                transparent
                opacity={vt.opacity * 0.88}
                depthTest={false}
              />
            </mesh>
          )}
          {vt.kind === "train" && trainCars.length > 0 && (
            <TrainModel cars={trainCars} scale={vScale * 0.88} opacity={vOp} />
          )}
          {vt.kind === "car" && pose && (
            <CarModel
              position={pose.position}
              tangent={pose.tangent}
              scale={vScale * 0.95}
              opacity={vOp}
              color={vt.carColor ?? "#e84338"}
            />
          )}
          {vt.kind === "plane" && pose && (
            <PlaneModel
              position={pose.position}
              tangent={pose.tangent}
              groundY={pose.groundY}
              scale={vScale * 1.15}
              opacity={vOp}
              bankRad={vt.bankRad ?? 0.14}
              livery={vt.livery ?? "airliner"}
            />
          )}
          {vt.kind === "boat" && pose && (
            <BoatModel position={pose.position} tangent={pose.tangent} scale={vScale * 0.78} opacity={vOp} />
          )}
          {vt.kind === "icebreaker" && pose && (
            <IcebreakerModel position={pose.position} tangent={pose.tangent} scale={vScale * 1.12} opacity={vOp} />
          )}
        </React.Fragment>
      ))}
      {riverMeshes.tubes.map((t) => (
        <mesh key={t.key} geometry={t.geom} renderOrder={6}>
          <meshBasicMaterial color={t.color} transparent opacity={t.opacity} />
        </mesh>
      ))}
      {riverMeshes.dots.map((d) => (
        <mesh key={d.key} position={d.pos} renderOrder={14}>
          <sphereGeometry args={[d.scale, 12, 12]} />
          <meshBasicMaterial color="#e2f8ff" transparent opacity={d.opacity} depthTest={false} />
        </mesh>
      ))}
      {riverMeshes.boats.map((b) => (
        <BoatModel key={b.key} position={b.pos} tangent={b.tan} scale={vScale * 0.78} opacity={b.opacity} />
      ))}
    </group>
  );
};
