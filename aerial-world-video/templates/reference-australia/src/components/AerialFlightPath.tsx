import React, { useMemo } from "react";
import * as THREE from "three";
import { LoadedAusAssets } from "../dataLoader";
import { shapeElevation, uvToWorldXZ } from "../geo";

interface Props {
  assets: LoadedAusAssets;
  progress: number; // 0..1 along the closed Australian loop
  opacity: number;
  timeSec: number;
  elevationScale: number;
}

export const AerialFlightPath: React.FC<Props> = ({
  assets,
  progress,
  opacity,
  timeSec,
  elevationScale,
}) => {
  const { route } = assets.vectors;

  const fullCurve = useMemo(() => {
    const pts = route.map(([u, v, elev]) => {
      const [x, z] = uvToWorldXZ(u, v);
      const y = shapeElevation(elev) * elevationScale + 0.14;
      return new THREE.Vector3(x, y, z);
    });
    return new THREE.CatmullRomCurve3(pts, false, "centripetal", 0.5);
  }, [route, elevationScale]);

  const { tubeGeom, headPos, trailDots } = useMemo(() => {
    if (progress <= 0.005 || opacity <= 0.01) {
      return { tubeGeom: null, headPos: null, trailDots: [] as THREE.Vector3[] };
    }
    const samples = Math.max(12, Math.round(progress * 260));
    const subPts: THREE.Vector3[] = [];
    for (let i = 0; i <= samples; i++) {
      subPts.push(fullCurve.getPoint((i / samples) * progress));
    }
    const subCurve = new THREE.CatmullRomCurve3(subPts);
    const geom = new THREE.TubeGeometry(subCurve, samples, 0.022, 6, false);
    const head = fullCurve.getPoint(progress);

    // Subtle energy glints streaming along the flight trajectory
    const dots: THREE.Vector3[] = [];
    for (let k = 0; k < 4; k++) {
      const tp = ((timeSec * 0.12 + k * 0.25) % 1.0) * progress;
      if (tp > 0.02 && tp < progress - 0.01) {
        dots.push(fullCurve.getPoint(tp));
      }
    }
    return { tubeGeom: geom, headPos: head, trailDots: dots };
  }, [fullCurve, progress, opacity, timeSec]);

  if (!tubeGeom || opacity <= 0.01) return null;
  const pulseScale = 1.0 + 0.35 * Math.sin(timeSec * 5.0);

  return (
    <group>
      {/* Glowing golden aerial corridor */}
      <mesh geometry={tubeGeom} renderOrder={20}>
        <meshBasicMaterial
          color="#f7cf6a"
          transparent
          opacity={opacity * 0.88}
          depthTest={false}
        />
      </mesh>

      {/* Streaming trajectory glints */}
      {trailDots.map((p, idx) => (
        <mesh key={idx} position={p} renderOrder={21}>
          <sphereGeometry args={[0.036, 10, 10]} />
          <meshBasicMaterial
            color="#fff6d4"
            transparent
            opacity={opacity * 0.85}
            depthTest={false}
          />
        </mesh>
      ))}

      {/* Active aircraft beacon & expanding radar ring */}
      {headPos && (
        <group position={headPos}>
          <mesh renderOrder={22}>
            <sphereGeometry args={[0.065, 16, 16]} />
            <meshBasicMaterial
              color="#fff9e2"
              transparent
              opacity={opacity}
              depthTest={false}
            />
          </mesh>
          <mesh
            rotation={[-Math.PI / 2, 0, 0]}
            scale={[pulseScale, pulseScale, 1]}
            renderOrder={21}
          >
            <ringGeometry args={[0.11, 0.155, 32]} />
            <meshBasicMaterial
              color="#f8d474"
              transparent
              opacity={opacity * 0.65}
              side={THREE.DoubleSide}
              depthTest={false}
            />
          </mesh>
        </group>
      )}
    </group>
  );
};
