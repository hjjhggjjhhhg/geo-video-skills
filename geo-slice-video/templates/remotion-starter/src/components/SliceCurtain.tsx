import React, { useMemo } from "react";
import * as THREE from "three";
import { LoadedRegionAssets } from "../dataLoader";
import { getSliceWorldCoord, getWorldY, sampleDemGrid, uvToWorldXZ } from "../geo";

interface Props {
  assets: LoadedRegionAssets;
  elevationScale: number;
  opacity: number;
  focusX?: number;
  focusZ?: number;
  focusBoost?: number;
  focusRadius?: number;
}

const CURTAIN_VERT = /* glsl */ `
  attribute float aElev;
  attribute float aTopFrac;
  varying float vElev;
  varying float vTopFrac;
  void main() {
    vElev = aElev;
    vTopFrac = aTopFrac;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const CURTAIN_FRAG = /* glsl */ `
  uniform float uOpacity;
  uniform float uRefPeak;
  varying float vElev;
  varying float vTopFrac;
  void main() {
    vec3 lowCol = vec3(0.45, 0.49, 0.36);
    vec3 midCol = vec3(0.76, 0.59, 0.42);
    vec3 highCol = vec3(0.84, 0.56, 0.40);
    vec3 peakCol = vec3(0.95, 0.87, 0.76);

    float t1 = smoothstep(uRefPeak * 0.02, uRefPeak * 0.22, vElev);
    float t2 = smoothstep(uRefPeak * 0.22, uRefPeak * 0.55, vElev);
    float t3 = smoothstep(uRefPeak * 0.55, uRefPeak * 0.82, vElev);

    vec3 col = mix(lowCol, midCol, t1);
    col = mix(col, highCol, t2);
    col = mix(col, peakCol, t3 * 0.45);
    col += vec3(sin(vTopFrac * 26.0) * 0.035);
    col *= mix(0.42, 1.06, pow(vTopFrac, 0.65));
    col = mix(col, vec3(0.98, 0.88, 0.62), smoothstep(0.955, 1.0, vTopFrac) * 0.72);

    float alpha = uOpacity * mix(0.68, 0.96, smoothstep(0.0, 0.14, vTopFrac));
    gl_FragColor = vec4(col, alpha);
  }
`;

/**
 * Dual-axis vertical geological cross-section wall:
 *   - meridian: runs North->South along X = sliceCoord (faces West)
 *   - parallel: runs West->East along Z = sliceCoord (faces South)
 */
export const SliceCurtain: React.FC<Props> = ({
  assets,
  elevationScale,
  opacity,
  focusX = 0,
  focusZ = 0,
  focusBoost = 0,
  focusRadius = 1.5,
}) => {
  const { meta } = assets.vectors;
  const sliceCoord = getSliceWorldCoord(meta);
  const isMeridian = meta.sliceAxis === "meridian";

  const samples = useMemo(() => {
    const count = 420;
    const out: { x: number; z: number; elev: number; isLand: boolean }[] = [];
    for (let i = 0; i < count; i++) {
      const f = 0.03 + (i / (count - 1)) * 0.94;
      const u = isMeridian ? meta.uSlice : f;
      const v = isMeridian ? f : meta.vSlice;
      const [x, z] = uvToWorldXZ(u, v, meta);
      const s = sampleDemGrid(assets.demGrid, meta.demGridW, meta.demGridH, u, v);
      out.push({ x, z, elev: Math.max(0, s.elev), isLand: s.isLand });
    }
    return out;
  }, [assets.demGrid, meta, isMeridian]);

  const geometry = useMemo(() => {
    const positions: number[] = [];
    const elevs: number[] = [];
    const topFracs: number[] = [];
    const indices: number[] = [];
    const baseBottomY = -0.26;
    let vIdx = 0;

    for (let i = 0; i < samples.length - 1; i++) {
      const a = samples[i];
      const b = samples[i + 1];
      if (!a.isLand && !b.isLand) continue;

      const ya = a.isLand
        ? getWorldY(a.elev, a.x, a.z, meta.refPeakMeters, elevationScale, focusX, focusZ, focusBoost, focusRadius) + 0.004
        : baseBottomY * 0.18;
      const yb = b.isLand
        ? getWorldY(b.elev, b.x, b.z, meta.refPeakMeters, elevationScale, focusX, focusZ, focusBoost, focusRadius) + 0.004
        : baseBottomY * 0.18;

      const ax = isMeridian ? sliceCoord - 0.003 : a.x;
      const az = isMeridian ? a.z : sliceCoord + 0.003;
      const bx = isMeridian ? sliceCoord - 0.003 : b.x;
      const bz = isMeridian ? b.z : sliceCoord + 0.003;

      positions.push(ax, ya, az, ax, baseBottomY, az, bx, yb, bz, bx, baseBottomY, bz);
      elevs.push(a.elev, a.elev, b.elev, b.elev);
      topFracs.push(1.0, 0.0, 1.0, 0.0);
      indices.push(vIdx, vIdx + 1, vIdx + 2, vIdx + 2, vIdx + 1, vIdx + 3);
      vIdx += 4;
    }

    const geom = new THREE.BufferGeometry();
    geom.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
    geom.setAttribute("aElev", new THREE.Float32BufferAttribute(elevs, 1));
    geom.setAttribute("aTopFrac", new THREE.Float32BufferAttribute(topFracs, 1));
    geom.setIndex(indices);
    return geom;
  }, [samples, meta.refPeakMeters, isMeridian, sliceCoord, elevationScale, focusX, focusZ, focusBoost, focusRadius]);

  const material = useMemo(
    () =>
      new THREE.ShaderMaterial({
        vertexShader: CURTAIN_VERT,
        fragmentShader: CURTAIN_FRAG,
        transparent: true,
        depthWrite: true,
        side: THREE.DoubleSide,
        uniforms: {
          uOpacity: { value: 0 },
          uRefPeak: { value: meta.refPeakMeters },
        },
      }),
    [meta.refPeakMeters]
  );

  if (opacity <= 0.005) return null;
  material.uniforms.uOpacity.value = opacity;

  return <mesh geometry={geometry} material={material} frustumCulled={false} />;
};
