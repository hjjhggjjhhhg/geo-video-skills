import React, { useMemo } from "react";
import * as THREE from "three";
import { WORLD_H, WORLD_W } from "../geo";

interface Props {
  cloudTime: number;
  cloudCoverage: number; // 0.35 (light scenic wisps) -> 0.98 (dense cloud sea at prologue opening)
  opacity: number;
  clearX: number;
  clearZ: number;
  clearRadius: number;
}

const CLOUD_VERT = /* glsl */ `
  varying vec2 vUv;
  varying vec3 vWorldPos;
  void main() {
    vUv = uv;
    vWorldPos = (modelMatrix * vec4(position, 1.0)).xyz;
    gl_Position = projectionMatrix * viewMatrix * vec4(vWorldPos, 1.0);
  }
`;

const CLOUD_FRAG = /* glsl */ `
  uniform float uTime;
  uniform float uCoverage;
  uniform float uOpacity;
  uniform float uLayerSeed;
  uniform vec2 uClearXZ;
  uniform float uClearRadius;

  varying vec2 vUv;
  varying vec3 vWorldPos;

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
    for (int i = 0; i < 5; i++) {
      v += a * noise(p);
      p = rot * p * 2.04;
      a *= 0.5;
    }
    return v;
  }

  void main() {
    // Domain-warped meteorological cloud bands drifting across the Southern Hemisphere
    vec2 p = vWorldPos.xz * 0.42 + vec2(uTime * 0.014, -uTime * 0.005) + vec2(uLayerSeed * 7.3, uLayerSeed * 4.1);
    float w1 = fbm(p * 0.75 + vec2(3.2, 1.7));
    float w2 = fbm(p * 1.15 - vec2(w1 * 1.1, -w1 * 0.9));
    float dens = fbm(p + vec2(w1 * 1.35, -w2 * 0.95));

    // Add wispy synoptic frontal bands near Southern Ocean & Coral Sea
    float bandBias = smoothstep(0.3, 0.9, abs(vUv.y - 0.48) * 1.7) * 0.08;
    float raw = dens + bandBias;

    float thresh = mix(0.74, 0.28, uCoverage);
    float cloud = smoothstep(thresh, thresh + 0.26, raw);

    // Sunlit volumetric relief inside cloud tops (NW sun direction)
    float densSun = fbm(p + vec2(-0.08, -0.06) + vec2(w1 * 1.35, -w2 * 0.95));
    float lit = clamp((raw - densSun) * 2.8 + 0.65, 0.0, 1.0);
    vec3 shadowCol = vec3(0.64, 0.74, 0.86);
    vec3 brightCol = vec3(0.99, 0.99, 1.00);
    vec3 col = mix(shadowCol, brightCol, smoothstep(0.15, 0.88, lit));

    // Part the clouds gently right over the active destination so landmarks/reefs gleam crisply!
    float distClear = length(vWorldPos.xz - uClearXZ);
    float clearFactor = smoothstep(uClearRadius * 0.35, uClearRadius * 1.30, distClear);
    // Keep dense cloud cover at intro regardless of clear zone
    float effectiveClear = mix(clearFactor, 1.0, smoothstep(0.68, 0.95, uCoverage));

    // Soft outer fade at map boundary
    float edge = smoothstep(0.0, 0.14, vUv.x) * smoothstep(1.0, 0.86, vUv.x) *
                 smoothstep(0.0, 0.14, vUv.y) * smoothstep(1.0, 0.86, vUv.y);

    float alpha = cloud * effectiveClear * edge * uOpacity;
    if (alpha < 0.01) discard;
    gl_FragColor = vec4(col, alpha);
  }
`;

/**
 * Dual-altitude floating satellite cloud deck giving authentic meteorological depth
 * and dramatic "parting the clouds" prologue & coastal flyover aesthetics.
 */
export const SatelliteCloudLayer: React.FC<Props> = ({
  cloudTime,
  cloudCoverage,
  opacity,
  clearX,
  clearZ,
  clearRadius,
}) => {
  const geom = useMemo(() => {
    const g = new THREE.PlaneGeometry(WORLD_W * 1.06, WORLD_H * 1.06, 1, 1);
    g.rotateX(-Math.PI / 2);
    return g;
  }, []);

  const matLow = useMemo(
    () =>
      new THREE.ShaderMaterial({
        vertexShader: CLOUD_VERT,
        fragmentShader: CLOUD_FRAG,
        transparent: true,
        depthWrite: false,
        uniforms: {
          uTime: { value: 0 },
          uCoverage: { value: 0.4 },
          uOpacity: { value: 0.72 },
          uLayerSeed: { value: 0.0 },
          uClearXZ: { value: new THREE.Vector2(0, 0) },
          uClearRadius: { value: 1.5 },
        },
      }),
    []
  );

  const matHigh = useMemo(
    () =>
      new THREE.ShaderMaterial({
        vertexShader: CLOUD_VERT,
        fragmentShader: CLOUD_FRAG,
        transparent: true,
        depthWrite: false,
        uniforms: {
          uTime: { value: 0 },
          uCoverage: { value: 0.3 },
          uOpacity: { value: 0.48 },
          uLayerSeed: { value: 1.0 },
          uClearXZ: { value: new THREE.Vector2(0, 0) },
          uClearRadius: { value: 1.5 },
        },
      }),
    []
  );

  if (opacity <= 0.005) return null;

  matLow.uniforms.uTime.value = cloudTime;
  matLow.uniforms.uCoverage.value = cloudCoverage;
  matLow.uniforms.uOpacity.value = opacity * 0.76;
  matLow.uniforms.uClearXZ.value.set(clearX, clearZ);
  matLow.uniforms.uClearRadius.value = clearRadius;

  matHigh.uniforms.uTime.value = cloudTime * 1.35;
  matHigh.uniforms.uCoverage.value = Math.max(0.15, cloudCoverage - 0.08);
  matHigh.uniforms.uOpacity.value = opacity * 0.48;
  matHigh.uniforms.uClearXZ.value.set(clearX, clearZ);
  matHigh.uniforms.uClearRadius.value = clearRadius * 1.15;

  return (
    <group>
      <mesh geometry={geom} material={matLow} position={[0, 0.58, 0]} renderOrder={15} />
      <mesh geometry={geom} material={matHigh} position={[0, 0.96, 0]} renderOrder={16} />
    </group>
  );
};
