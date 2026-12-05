import React, { useMemo } from "react";
import * as THREE from "three";
import { LoadedRegionAssets } from "../dataLoader";
import {
  BASE_ELEV_HEIGHT,
  getSliceWorldCoord,
  getWorldWidth,
  WORLD_H,
} from "../geo";

export interface TerrainUniformParams {
  wipeProgress: number; // 0 = 2D political map, 1 = satellite imagery
  elevationScale: number; // 0 = flat, 1.0 = normal 3D, 2.0-2.2 = slice showcase
  hypsoStrength?: number; // Optional exaggerated hypsometric relief tint (0 = natural sat, 0.65-0.82 = vivid elevation bands)
  sliceProgress: number; // 0 = full region, 1 = foreground half dissolved
  focusX: number;
  focusZ: number;
  focusBoost: number;
  focusRadius: number;
  zone0Glow: number; // R channel of region_zones.png
  zone1Glow: number; // G channel of region_zones.png
  zone2Glow: number; // B channel of region_zones.png
}

interface Props {
  assets: LoadedRegionAssets;
  params: TerrainUniformParams;
}

const VERTEX_SHADER = /* glsl */ `
  uniform sampler2D uDemMap;
  uniform vec2 uTexSize;
  uniform float uElevMin;
  uniform float uElevMax;
  uniform float uRefPeak;
  uniform float uBaseHeight;
  uniform float uElevationScale;
  uniform vec2 uFocusXZ;
  uniform float uFocusBoost;
  uniform float uFocusRadius;

  varying vec2 vUv;
  varying vec3 vWorldPos;
  varying float vElevMeters;

  vec2 sampleDemExact(vec2 uv) {
    vec2 f = uv * uTexSize - 0.5;
    vec2 i0 = floor(f);
    vec2 frac = fract(f);
    vec3 c00 = texture2D(uDemMap, clamp((i0 + vec2(0.5, 0.5)) / uTexSize, 0.0, 1.0)).rgb;
    vec3 c10 = texture2D(uDemMap, clamp((i0 + vec2(1.5, 0.5)) / uTexSize, 0.0, 1.0)).rgb;
    vec3 c01 = texture2D(uDemMap, clamp((i0 + vec2(0.5, 1.5)) / uTexSize, 0.0, 1.0)).rgb;
    vec3 c11 = texture2D(uDemMap, clamp((i0 + vec2(1.5, 1.5)) / uTexSize, 0.0, 1.0)).rgb;
    float h00 = (c00.r * 255.0 * 256.0 + c00.g * 255.0) / 65535.0;
    float h10 = (c10.r * 255.0 * 256.0 + c10.g * 255.0) / 65535.0;
    float h01 = (c01.r * 255.0 * 256.0 + c01.g * 255.0) / 65535.0;
    float h11 = (c11.r * 255.0 * 256.0 + c11.g * 255.0) / 65535.0;
    float h = mix(mix(h00, h10, frac.x), mix(h01, h11, frac.x), frac.y);
    float m = mix(mix(c00.b, c10.b, frac.x), mix(c01.b, c11.b, frac.x), frac.y);
    return vec2(mix(uElevMin, uElevMax, h), m);
  }

  float shapeElevation(float elevMeters) {
    if (elevMeters <= 0.0) return 0.0;
    float n = max(0.0, elevMeters / uRefPeak);
    return (0.72 * n + 0.28 * pow(n, 0.65)) * uBaseHeight;
  }

  // Vivid exaggerated hypsometric elevation ramp (scaled relative to uRefPeak):
  // separates emerald lowlands, chartreuse foothills, amber plateaus, terracotta ranges, and glacial snowcaps.
  vec3 hypsometricPalette(float elev) {
    vec3 cDepress = vec3(0.09, 0.36, 0.36);
    vec3 cPlain   = vec3(0.18, 0.56, 0.35);
    vec3 cUpland  = vec3(0.64, 0.72, 0.28);
    vec3 cPlateau = vec3(0.88, 0.65, 0.24);
    vec3 cMount   = vec3(0.84, 0.38, 0.20);
    vec3 cAlpine  = vec3(0.68, 0.22, 0.26);
    vec3 cSnow    = vec3(0.95, 0.98, 1.00);

    float s = max(uRefPeak / 4200.0, 0.45);
    vec3 col = mix(cDepress, cPlain, smoothstep(10.0 * s, 140.0 * s, elev));
    col = mix(col, cUpland, smoothstep(170.0 * s, 420.0 * s, elev));
    col = mix(col, cPlateau, smoothstep(420.0 * s, 820.0 * s, elev));
    col = mix(col, cMount, smoothstep(820.0 * s, 1550.0 * s, elev));
    col = mix(col, cAlpine, smoothstep(1600.0 * s, 2350.0 * s, elev));
    col = mix(col, cSnow, smoothstep(2350.0 * s, 3200.0 * s, elev));
    return col;
  }

  void main() {
    vUv = uv;
    vec2 dem = sampleDemExact(uv);
    float elevMeters = dem.x;
    float mask = dem.y;

    vec3 pos = position;
    float d2 = dot(pos.xz - uFocusXZ, pos.xz - uFocusXZ);
    float localMult = 1.0 + uFocusBoost * exp(-d2 / (2.0 * uFocusRadius * uFocusRadius));
    float y = shapeElevation(elevMeters) * uElevationScale * localMult;

    float edgeTaper = smoothstep(0.18, 0.62, mask);
    float slabDrop = (1.0 - edgeTaper) * -0.055 * smoothstep(0.05, 0.6, uElevationScale);
    pos.y = y * edgeTaper + slabDrop;

    vElevMeters = elevMeters;
    vWorldPos = (modelMatrix * vec4(pos, 1.0)).xyz;
    gl_Position = projectionMatrix * viewMatrix * vec4(vWorldPos, 1.0);
  }
`;

const FRAGMENT_SHADER = /* glsl */ `
  uniform sampler2D uSatMap;
  uniform sampler2D uPolMap;
  uniform sampler2D uDemMap;
  uniform sampler2D uZonesMap;
  uniform vec2 uTexSize;
  uniform float uElevMin;
  uniform float uElevMax;
  uniform float uRefPeak;
  uniform float uBaseHeight;
  uniform float uElevationScale;
  uniform float uHypsoStrength;
  uniform float uWipeProgress;
  uniform float uSliceProgress;
  uniform float uSliceAxis;   // 0.0 = meridian (hide west X < coord), 1.0 = parallel (hide south Z > coord)
  uniform float uSliceCoord;
  uniform vec2 uFocusXZ;
  uniform float uFocusBoost;
  uniform float uFocusRadius;
  uniform vec3 uZoneGlows;
  uniform float uWorldW;
  uniform float uWorldH;

  varying vec2 vUv;
  varying vec3 vWorldPos;
  varying float vElevMeters;

  float decodeElev(vec2 uv) {
    vec2 f = uv * uTexSize - 0.5;
    vec2 i0 = floor(f);
    vec2 frac = fract(f);
    vec2 c00 = texture2D(uDemMap, clamp((i0 + vec2(0.5, 0.5)) / uTexSize, 0.0, 1.0)).rg;
    vec2 c10 = texture2D(uDemMap, clamp((i0 + vec2(1.5, 0.5)) / uTexSize, 0.0, 1.0)).rg;
    vec2 c01 = texture2D(uDemMap, clamp((i0 + vec2(0.5, 1.5)) / uTexSize, 0.0, 1.0)).rg;
    vec2 c11 = texture2D(uDemMap, clamp((i0 + vec2(1.5, 1.5)) / uTexSize, 0.0, 1.0)).rg;
    float h00 = (c00.r * 255.0 * 256.0 + c00.g * 255.0) / 65535.0;
    float h10 = (c10.r * 255.0 * 256.0 + c10.g * 255.0) / 65535.0;
    float h01 = (c01.r * 255.0 * 256.0 + c01.g * 255.0) / 65535.0;
    float h11 = (c11.r * 255.0 * 256.0 + c11.g * 255.0) / 65535.0;
    float h = mix(mix(h00, h10, frac.x), mix(h01, h11, frac.x), frac.y);
    float elev = mix(uElevMin, uElevMax, h);
    if (elev <= 0.0) return 0.0;
    float n = max(0.0, elev / uRefPeak);
    return (0.72 * n + 0.28 * pow(n, 0.65)) * uBaseHeight;
  }

  // Vivid exaggerated hypsometric elevation ramp (scaled relative to uRefPeak):
  // separates emerald lowlands, chartreuse foothills, amber plateaus, terracotta ranges, and glacial snowcaps.
  vec3 hypsometricPalette(float elev) {
    vec3 cDepress = vec3(0.09, 0.36, 0.36);
    vec3 cPlain   = vec3(0.18, 0.56, 0.35);
    vec3 cUpland  = vec3(0.64, 0.72, 0.28);
    vec3 cPlateau = vec3(0.88, 0.65, 0.24);
    vec3 cMount   = vec3(0.84, 0.38, 0.20);
    vec3 cAlpine  = vec3(0.68, 0.22, 0.26);
    vec3 cSnow    = vec3(0.95, 0.98, 1.00);

    float s = max(uRefPeak / 4200.0, 0.45);
    vec3 col = mix(cDepress, cPlain, smoothstep(10.0 * s, 140.0 * s, elev));
    col = mix(col, cUpland, smoothstep(170.0 * s, 420.0 * s, elev));
    col = mix(col, cPlateau, smoothstep(420.0 * s, 820.0 * s, elev));
    col = mix(col, cMount, smoothstep(820.0 * s, 1550.0 * s, elev));
    col = mix(col, cAlpine, smoothstep(1600.0 * s, 2350.0 * s, elev));
    col = mix(col, cSnow, smoothstep(2350.0 * s, 3200.0 * s, elev));
    return col;
  }

  void main() {
    float mask = texture2D(uDemMap, vUv).b;
    if (mask < 0.28) discard;

    // Dual-axis clean slice clipping:
    //   meridian (0.0): keep X >= uSliceCoord (dissolve West)
    //   parallel (1.0): keep Z <= uSliceCoord (dissolve South)
    float sliceAlpha = 1.0;
    float sliceRim = 0.0;
    if (uSliceProgress > 0.001) {
      float keepSide = uSliceAxis < 0.5
        ? smoothstep(uSliceCoord - 0.025, uSliceCoord + 0.012, vWorldPos.x)
        : 1.0 - smoothstep(uSliceCoord - 0.012, uSliceCoord + 0.025, vWorldPos.z);
      sliceAlpha = mix(1.0, keepSide, uSliceProgress);
      if (sliceAlpha < 0.02) discard;
      float seamDist = uSliceAxis < 0.5
        ? abs(vWorldPos.x - uSliceCoord)
        : abs(vWorldPos.z - uSliceCoord);
      sliceRim = exp(-seamDist * 55.0) * sin(uSliceProgress * 3.1415926) * 0.55;
    }

    vec3 polCol = texture2D(uPolMap, vUv).rgb;
    vec3 satCol = texture2D(uSatMap, vUv).rgb;

    float wipeEdge = mix(-0.14, 1.16, uWipeProgress);
    float satMix = 1.0 - smoothstep(wipeEdge - 0.075, wipeEdge + 0.015, vUv.x);
    float wipeGlow = exp(-pow((vUv.x - wipeEdge) * 22.0, 2.0)) *
                     smoothstep(0.0, 0.08, uWipeProgress) *
                     smoothstep(1.0, 0.90, uWipeProgress);

    vec2 stepUv = vec2(1.6 / uTexSize.x, 1.6 / uTexSize.y);
    float hL = decodeElev(vUv - vec2(stepUv.x, 0.0));
    float hR = decodeElev(vUv + vec2(stepUv.x, 0.0));
    float hD = decodeElev(vUv - vec2(0.0, stepUv.y));
    float hU = decodeElev(vUv + vec2(0.0, stepUv.y));

    float d2 = dot(vWorldPos.xz - uFocusXZ, vWorldPos.xz - uFocusXZ);
    float localMult = 1.0 + uFocusBoost * exp(-d2 / (2.0 * uFocusRadius * uFocusRadius));
    float reliefMult = min(uElevationScale * localMult, 1.8) * 1.35;

    vec3 normal = normalize(vec3(
      -(hR - hL) * reliefMult / (2.0 * stepUv.x * uWorldW),
      1.0,
      (hU - hD) * reliefMult / (2.0 * stepUv.y * uWorldH)
    ));

    vec3 liftedSat = pow(max(satCol, vec3(0.001)), vec3(0.80)) * 1.18;
    float lum = dot(liftedSat, vec3(0.299, 0.587, 0.114));
    liftedSat = mix(vec3(lum), liftedSat, 1.14);

    // Optional exaggerated hypsometric relief tint while preserving deep blue inland lakes & real satellite texture
    float isWaterTex = smoothstep(0.22, 0.08, lum) * smoothstep(0.0, 0.06, satCol.b - satCol.r + 0.02);
    vec3 hypso = hypsometricPalette(vElevMeters);
    vec3 satTexMod = hypso * mix(0.62, 1.32, clamp(lum * 1.18, 0.0, 1.0));
    float effHypso = uHypsoStrength * satMix * (1.0 - isWaterTex * 0.85);
    vec3 terrainAlbedo = mix(liftedSat, satTexMod, effHypso);
    terrainAlbedo = mix(terrainAlbedo, vec3(0.06, 0.34, 0.62), isWaterTex * 0.55 * effHypso);

    vec3 keyDir = normalize(vec3(-0.58, 0.72, -0.38));
    vec3 fillDir = normalize(vec3(0.55, 0.52, 0.65));
    float diffKey = max(dot(normal, keyDir), 0.0);
    float diffFill = max(dot(normal, fillDir), 0.0);
    float slope = 1.0 - normal.y;

    float shadeStrength = satMix * smoothstep(0.02, 0.45, uElevationScale);
    vec3 lightFactor = vec3(0.60, 0.63, 0.69) +
                       vec3(0.68, 0.65, 0.59) * diffKey +
                       vec3(0.15, 0.19, 0.25) * diffFill;
    vec3 litSat = terrainAlbedo * mix(vec3(1.0), lightFactor, shadeStrength * mix(0.78, 0.88, effHypso));

    // Subtle elevation contour bands when hypsometric relief is enabled
    float contourStep = max(250.0, uRefPeak * 0.105);
    float contourPhase = abs(fract(max(0.0, vElevMeters) / contourStep + 0.5) - 0.5);
    float contourLine = (1.0 - smoothstep(0.0, 0.055, contourPhase)) *
                        smoothstep(contourStep * 0.3, contourStep * 0.8, vElevMeters) *
                        smoothstep(0.04, 0.22, slope);
    litSat += vec3(1.0, 0.90, 0.62) * contourLine * 0.22 * effHypso;

    float alpineMask = smoothstep(uRefPeak * 0.38, uRefPeak * 0.76, vElevMeters) * shadeStrength;
    litSat = mix(litSat, mix(litSat + vec3(0.24, 0.25, 0.27) * smoothstep(0.35, 0.90, diffKey), vec3(0.96, 0.99, 1.0), effHypso * 0.65), alpineMask * 0.75);

    vec3 zTex = texture2D(uZonesMap, vUv).rgb;
    float zoneAmt = dot(zTex, uZoneGlows * vec3(0.44, 0.38, 0.36));
    litSat = mix(litSat, vec3(0.96, 0.78, 0.36), clamp(zoneAmt, 0.0, 0.52));

    vec3 baseCol = mix(polCol, litSat, satMix) * mix(0.52, 1.0, smoothstep(0.28, 0.66, mask));
    baseCol += vec3(0.95, 0.80, 0.42) * (wipeGlow * 0.34 + sliceRim);

    gl_FragColor = vec4(clamp(baseCol, 0.0, 1.0), smoothstep(0.28, 0.56, mask) * sliceAlpha);
  }
`;

export const RegionTerrainMesh: React.FC<Props> = ({ assets, params }) => {
  const { meta } = assets.vectors;
  const worldW = getWorldWidth(meta);
  const sliceCoord = getSliceWorldCoord(meta);
  const sliceAxisNum = meta.sliceAxis === "meridian" ? 0.0 : 1.0;

  const geometry = useMemo(() => {
    const geom = new THREE.PlaneGeometry(worldW, WORLD_H, 540, 430);
    geom.rotateX(-Math.PI / 2);
    return geom;
  }, [worldW]);

  const material = useMemo(() => {
    return new THREE.ShaderMaterial({
      vertexShader: VERTEX_SHADER,
      fragmentShader: FRAGMENT_SHADER,
      transparent: true,
      depthWrite: true,
      side: THREE.DoubleSide,
      uniforms: {
        uSatMap: { value: assets.satTexture },
        uPolMap: { value: assets.polTexture },
        uDemMap: { value: assets.demTexture },
        uZonesMap: { value: assets.zonesTexture },
        uTexSize: { value: new THREE.Vector2(meta.texW, meta.texH) },
        uElevMin: { value: meta.elevMin },
        uElevMax: { value: meta.elevMax },
        uRefPeak: { value: meta.refPeakMeters },
        uBaseHeight: { value: BASE_ELEV_HEIGHT },
        uElevationScale: { value: 0 },
        uHypsoStrength: { value: 0 },
        uWipeProgress: { value: 0 },
        uSliceProgress: { value: 0 },
        uSliceAxis: { value: sliceAxisNum },
        uSliceCoord: { value: sliceCoord },
        uFocusXZ: { value: new THREE.Vector2(0, 0) },
        uFocusBoost: { value: 0 },
        uFocusRadius: { value: 1.5 },
        uZoneGlows: { value: new THREE.Vector3(0, 0, 0) },
        uWorldW: { value: worldW },
        uWorldH: { value: WORLD_H },
      },
    });
  }, [assets, meta, sliceAxisNum, sliceCoord, worldW]);

  material.uniforms.uWipeProgress.value = params.wipeProgress;
  material.uniforms.uElevationScale.value = params.elevationScale;
  material.uniforms.uHypsoStrength.value = params.hypsoStrength ?? 0;
  material.uniforms.uSliceProgress.value = params.sliceProgress;
  material.uniforms.uFocusXZ.value.set(params.focusX, params.focusZ);
  material.uniforms.uFocusBoost.value = params.focusBoost;
  material.uniforms.uFocusRadius.value = params.focusRadius;
  material.uniforms.uZoneGlows.value.set(params.zone0Glow, params.zone1Glow, params.zone2Glow);

  return <mesh geometry={geometry} material={material} frustumCulled={false} />;
};
