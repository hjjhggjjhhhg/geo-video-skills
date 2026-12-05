import React, { useMemo } from "react";
import * as THREE from "three";
import { LoadedAusAssets } from "../dataLoader";
import { BASE_ELEV_HEIGHT, REF_PEAK, WORLD_H, WORLD_W } from "../geo";

interface Props {
  assets: LoadedAusAssets;
  elevationScale: number;
  cloudTime: number;
  cloudCoverage: number;
  clearX: number;
  clearZ: number;
  clearRadius: number;
}

const VERT_SHADER = /* glsl */ `
  uniform sampler2D uDemMap;
  uniform vec2 uTexSize;
  uniform float uElevMin;
  uniform float uElevMax;
  uniform float uRefPeak;
  uniform float uBaseHeight;
  uniform float uElevationScale;

  varying vec2 vUv;
  varying vec3 vWorldPos;
  varying float vLandMask;

  vec2 sampleDem(vec2 uv) {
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

  void main() {
    vUv = uv;
    vec2 dm = sampleDem(uv);
    float elev = max(0.0, dm.x);
    vLandMask = dm.y;

    float n = elev / uRefPeak;
    float y = (0.68 * n + 0.32 * pow(max(n, 0.0), 0.65)) * uBaseHeight * uElevationScale * smoothstep(0.1, 0.7, vLandMask);

    vec3 pos = position;
    pos.y = y;
    vWorldPos = (modelMatrix * vec4(pos, 1.0)).xyz;
    gl_Position = projectionMatrix * viewMatrix * vec4(vWorldPos, 1.0);
  }
`;

const FRAG_SHADER = /* glsl */ `
  uniform sampler2D uSatMap;
  uniform sampler2D uDemMap;
  uniform vec2 uTexSize;
  uniform float uElevMin;
  uniform float uElevMax;
  uniform float uRefPeak;
  uniform float uBaseHeight;
  uniform float uElevationScale;
  uniform float uCloudTime;
  uniform float uCloudCoverage;
  uniform vec2 uClearXZ;
  uniform float uClearRadius;
  uniform float uWorldW;
  uniform float uWorldH;

  varying vec2 vUv;
  varying vec3 vWorldPos;
  varying float vLandMask;

  float hash(vec2 p) {
    return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
  }
  float noise(vec2 p) {
    vec2 i = floor(p);
    vec2 f = fract(p);
    vec2 u = f * f * (3.0 - 2.0 * f);
    return mix(
      mix(hash(i + vec2(0.0, 0.0)), hash(i + vec2(1.0, 0.0)), u.x),
      mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), u.x),
      u.y
    );
  }
  float fbm(vec2 p) {
    float v = 0.0;
    float a = 0.52;
    mat2 rot = mat2(0.8, 0.6, -0.6, 0.8);
    for (int i = 0; i < 4; i++) {
      v += a * noise(p);
      p = rot * p * 2.05;
      a *= 0.5;
    }
    return v;
  }

  float decodeH(vec2 uv) {
    vec2 f = uv * uTexSize - 0.5;
    vec2 i0 = floor(f);
    vec2 frac = fract(f);
    vec2 c00 = texture2D(uDemMap, clamp((i0 + vec2(0.5, 0.5)) / uTexSize, 0.0, 1.0)).rg;
    vec2 c10 = texture2D(uDemMap, clamp((i0 + vec2(1.5, 0.5)) / uTexSize, 0.0, 1.0)).rg;
    vec2 c01 = texture2D(uDemMap, clamp((i0 + vec2(0.5, 1.5)) / uTexSize, 0.0, 1.0)).rg;
    vec2 c11 = texture2D(uDemMap, clamp((i0 + vec2(1.5, 1.5)) / uTexSize, 0.0, 1.0)).rg;
    float h = mix(
      mix((c00.r * 255.0 * 256.0 + c00.g * 255.0) / 65535.0, (c10.r * 255.0 * 256.0 + c10.g * 255.0) / 65535.0, frac.x),
      mix((c01.r * 255.0 * 256.0 + c01.g * 255.0) / 65535.0, (c11.r * 255.0 * 256.0 + c11.g * 255.0) / 65535.0, frac.x),
      frac.y
    );
    float e = max(0.0, mix(uElevMin, uElevMax, h));
    float n = e / uRefPeak;
    return (0.68 * n + 0.32 * pow(n, 0.65)) * uBaseHeight;
  }

  void main() {
    vec3 satCol = texture2D(uSatMap, vUv).rgb;
    // Slight sunlit vibrancy lift for documentary brilliance
    satCol = pow(max(satCol, vec3(0.001)), vec3(0.88)) * 1.08;

    // Hillshade on Australian landmass
    vec2 st = vec2(1.6 / uTexSize.x, 1.6 / uTexSize.y);
    float hL = decodeH(vUv - vec2(st.x, 0.0));
    float hR = decodeH(vUv + vec2(st.x, 0.0));
    float hD = decodeH(vUv - vec2(0.0, st.y));
    float hU = decodeH(vUv + vec2(0.0, st.y));

    float rm = uElevationScale * 1.45;
    vec3 normal = normalize(vec3(
      -(hR - hL) * rm / (2.0 * st.x * uWorldW),
      1.0,
      (hU - hD) * rm / (2.0 * st.y * uWorldH)
    ));

    vec3 sunDir = normalize(vec3(-0.55, 0.72, -0.42));
    float diff = max(dot(normal, sunDir), 0.0);
    vec3 light = vec3(0.68, 0.71, 0.76) + vec3(0.54, 0.50, 0.45) * diff;
    vec3 col = satCol * mix(vec3(1.0), light, vLandMask * 0.76);

    // Subtle soft cloud shadow projected onto terrain & ocean from the floating cloud deck
    vec2 shadowPos = vWorldPos.xz * 0.42 + vec2(0.18, 0.14) + vec2(uCloudTime * 0.014, -uCloudTime * 0.005);
    float warp = fbm(shadowPos * 0.75 + vec2(3.2, 1.7));
    float cDens = fbm(shadowPos + vec2(warp * 1.35, -warp * 0.85));
    float thresh = mix(0.76, 0.34, uCloudCoverage);
    float cMask = smoothstep(thresh, thresh + 0.28, cDens);
    float distClear = length(vWorldPos.xz - uClearXZ);
    float clearFactor = smoothstep(uClearRadius * 0.45, uClearRadius * 1.25, distClear);
    cMask *= clearFactor;

    col *= (1.0 - cMask * 0.22);

    // Soft outer fade into deep orbital blue-black space
    float ex = smoothstep(0.0, 0.09, vUv.x) * smoothstep(1.0, 0.91, vUv.x);
    float ey = smoothstep(0.0, 0.09, vUv.y) * smoothstep(1.0, 0.91, vUv.y);
    float alpha = ex * ey;

    gl_FragColor = vec4(clamp(col, 0.0, 1.0), alpha);
  }
`;

export const AustraliaSatelliteMesh: React.FC<Props> = ({
  assets,
  elevationScale,
  cloudTime,
  cloudCoverage,
  clearX,
  clearZ,
  clearRadius,
}) => {
  const { meta } = assets.vectors;
  const geometry = useMemo(() => {
    const g = new THREE.PlaneGeometry(WORLD_W, WORLD_H, 400, 300);
    g.rotateX(-Math.PI / 2);
    return g;
  }, []);

  const material = useMemo(
    () =>
      new THREE.ShaderMaterial({
        vertexShader: VERT_SHADER,
        fragmentShader: FRAG_SHADER,
        transparent: true,
        depthWrite: true,
        uniforms: {
          uSatMap: { value: assets.satTexture },
          uDemMap: { value: assets.demTexture },
          uTexSize: { value: new THREE.Vector2(meta.texW, meta.texH) },
          uElevMin: { value: meta.elevMin },
          uElevMax: { value: meta.elevMax },
          uRefPeak: { value: REF_PEAK },
          uBaseHeight: { value: BASE_ELEV_HEIGHT },
          uElevationScale: { value: 1.0 },
          uCloudTime: { value: 0 },
          uCloudCoverage: { value: 0.4 },
          uClearXZ: { value: new THREE.Vector2(0, 0) },
          uClearRadius: { value: 1.5 },
          uWorldW: { value: WORLD_W },
          uWorldH: { value: WORLD_H },
        },
      }),
    [assets, meta]
  );

  material.uniforms.uElevationScale.value = elevationScale;
  material.uniforms.uCloudTime.value = cloudTime;
  material.uniforms.uCloudCoverage.value = cloudCoverage;
  material.uniforms.uClearXZ.value.set(clearX, clearZ);
  material.uniforms.uClearRadius.value = clearRadius;

  return <mesh geometry={geometry} material={material} frustumCulled={false} />;
};
