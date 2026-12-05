import React, { useMemo } from "react";
import * as THREE from "three";

/**
 * Helper: builds a clean quaternion aligning local +Z (forward) to `dir`
 * while keeping local +Y as upright as possible (optional bank roll for airplanes).
 */
export function orientationFromTangent(
  tangent: THREE.Vector3,
  bankRad = 0
): THREE.Quaternion {
  const fwd = tangent.clone().normalize();
  const upRef = Math.abs(fwd.y) > 0.96 ? new THREE.Vector3(0, 0, 1) : new THREE.Vector3(0, 1, 0);
  const right = new THREE.Vector3().crossVectors(upRef, fwd).normalize();
  const up = new THREE.Vector3().crossVectors(fwd, right).normalize();
  const m = new THREE.Matrix4().makeBasis(right, up, fwd);
  const q = new THREE.Quaternion().setFromRotationMatrix(m);
  if (Math.abs(bankRad) > 0.001) {
    const qBank = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), bankRad);
    q.multiply(qBank);
  }
  return q;
}

interface VehicleTransformProps {
  position: THREE.Vector3;
  tangent: THREE.Vector3;
  scale?: number;
  opacity?: number;
  bankRad?: number;
}

/**
 * 1. Sleek 3D Jet Airliner / Aerial Survey Plane (local +Z = nose forward)
 */
export const PlaneModel: React.FC<
  VehicleTransformProps & { livery?: "survey" | "airliner"; groundY?: number }
> = ({ position, tangent, scale = 0.55, opacity = 1, bankRad = 0, livery = "airliner", groundY }) => {
  const quat = useMemo(() => orientationFromTangent(tangent, bankRad), [tangent, bankRad]);
  if (opacity <= 0.01) return null;

  const accent = livery === "survey" ? "#f7c95c" : "#2589f5";
  const noseCol = livery === "survey" ? "#ffe99e" : "#ffffff";
  const dropH = groundY !== undefined ? Math.max(0.05, position.y - groundY) : 0;

  return (
    <group>
      {/* Vertical altitude tether & shadow pulse on the terrain below */}
      {groundY !== undefined && dropH > 0.08 && (
        <group position={[position.x, groundY, position.z]}>
          <mesh position={[0, dropH * 0.5, 0]} renderOrder={18}>
            <cylinderGeometry args={[0.007, 0.007, dropH, 6]} />
            <meshBasicMaterial color={accent} transparent opacity={opacity * 0.38} depthTest={false} />
          </mesh>
          <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.025, 0]} renderOrder={18}>
            <ringGeometry args={[0.05 * scale, 0.14 * scale, 18]} />
            <meshBasicMaterial color={accent} transparent opacity={opacity * 0.55} side={THREE.DoubleSide} depthTest={false} />
          </mesh>
        </group>
      )}

      <group position={position} quaternion={quat} scale={[scale, scale, scale]} renderOrder={22}>
        {/* Fuselage */}
        <mesh rotation={[Math.PI / 2, 0, 0]}>
          <cylinderGeometry args={[0.10, 0.11, 1.25, 12]} />
          <meshStandardMaterial color="#f5f8ff" emissive="#c4d6f0" emissiveIntensity={0.35} roughness={0.3} metalness={0.25} transparent opacity={opacity} />
        </mesh>
        {/* Nose cone */}
        <mesh position={[0, 0, 0.78]} rotation={[Math.PI / 2, 0, 0]}>
          <coneGeometry args={[0.10, 0.32, 12]} />
          <meshStandardMaterial color={noseCol} emissive={accent} emissiveIntensity={0.3} roughness={0.25} transparent opacity={opacity} />
        </mesh>
        {/* Cockpit glass */}
        <mesh position={[0, 0.055, 0.54]}>
          <boxGeometry args={[0.12, 0.06, 0.18]} />
          <meshStandardMaterial color="#162844" emissive="#4cb5ff" emissiveIntensity={0.5} roughness={0.15} transparent opacity={opacity} />
        </mesh>
        {/* Tail cone */}
        <mesh position={[0, 0.02, -0.78]} rotation={[-Math.PI / 2, 0, 0]}>
          <coneGeometry args={[0.11, 0.34, 12]} />
          <meshStandardMaterial color="#e8eef8" emissive="#9cb4d6" emissiveIntensity={0.25} transparent opacity={opacity} />
        </mesh>
        {/* Swept Main Wings (swept cleanly BACKWARD toward -Z, winglets fused to tips!) */}
        <group position={[-0.08, -0.01, 0.14]} rotation={[0, -0.36, 0]}>
          <mesh position={[-0.44, 0, 0]}>
            <boxGeometry args={[0.92, 0.036, 0.27]} />
            <meshStandardMaterial color="#f0f5ff" emissive="#b5cbe8" emissiveIntensity={0.32} roughness={0.3} transparent opacity={opacity} />
          </mesh>
          <mesh position={[-0.90, 0.07, 0]} rotation={[0, 0, 0.25]}>
            <boxGeometry args={[0.032, 0.16, 0.22]} />
            <meshStandardMaterial color={accent} emissive={accent} emissiveIntensity={0.68} transparent opacity={opacity} />
          </mesh>
        </group>
        <group position={[0.08, -0.01, 0.14]} rotation={[0, 0.36, 0]}>
          <mesh position={[0.44, 0, 0]}>
            <boxGeometry args={[0.92, 0.036, 0.27]} />
            <meshStandardMaterial color="#f0f5ff" emissive="#b5cbe8" emissiveIntensity={0.32} roughness={0.3} transparent opacity={opacity} />
          </mesh>
          <mesh position={[0.90, 0.07, 0]} rotation={[0, 0, -0.25]}>
            <boxGeometry args={[0.032, 0.16, 0.22]} />
            <meshStandardMaterial color={accent} emissive={accent} emissiveIntensity={0.68} transparent opacity={opacity} />
          </mesh>
        </group>
        {/* Under-wing twin jet engines */}
        <mesh position={[-0.34, -0.09, 0.06]} rotation={[Math.PI / 2, 0, 0]}>
          <cylinderGeometry args={[0.055, 0.05, 0.24, 10]} />
          <meshStandardMaterial color="#2b3a50" emissive={accent} emissiveIntensity={0.25} transparent opacity={opacity} />
        </mesh>
        <mesh position={[0.34, -0.09, 0.06]} rotation={[Math.PI / 2, 0, 0]}>
          <cylinderGeometry args={[0.055, 0.05, 0.24, 10]} />
          <meshStandardMaterial color="#2b3a50" emissive={accent} emissiveIntensity={0.25} transparent opacity={opacity} />
        </mesh>
        {/* Vertical Tail Fin */}
        <mesh position={[0, 0.22, -0.68]} rotation={[-0.38, 0, 0]}>
          <boxGeometry args={[0.035, 0.38, 0.26]} />
          <meshStandardMaterial color={accent} emissive={accent} emissiveIntensity={0.55} transparent opacity={opacity} />
        </mesh>
        {/* Horizontal Stabilizers */}
        <mesh position={[0, 0.04, -0.72]}>
          <boxGeometry args={[0.56, 0.028, 0.16]} />
          <meshStandardMaterial color="#eef4ff" emissive="#a8c0df" emissiveIntensity={0.25} transparent opacity={opacity} />
        </mesh>
        {/* Glowing engine contrail plumes */}
        <mesh position={[-0.34, -0.08, -0.46]} rotation={[-Math.PI / 2, 0, 0]}>
          <coneGeometry args={[0.045, 0.72, 8]} />
          <meshBasicMaterial color={accent} transparent opacity={opacity * 0.48} />
        </mesh>
        <mesh position={[0.34, -0.08, -0.46]} rotation={[-Math.PI / 2, 0, 0]}>
          <coneGeometry args={[0.045, 0.72, 8]} />
          <meshBasicMaterial color={accent} transparent opacity={opacity * 0.48} />
        </mesh>
      </group>
    </group>
  );
};

/**
 * 2. Detailed Expedition Car / Off-road SUV (local +Z = front headlights)
 */
export const CarModel: React.FC<VehicleTransformProps & { color?: string }> = ({
  position,
  tangent,
  scale = 0.45,
  opacity = 1,
  color = "#ef473a",
}) => {
  const quat = useMemo(() => orientationFromTangent(tangent), [tangent]);
  if (opacity <= 0.01) return null;

  return (
    <group position={position} quaternion={quat} scale={[scale, scale, scale]} renderOrder={22}>
      {/* Chassis / Lower Body */}
      <mesh position={[0, 0.16, 0]}>
        <boxGeometry args={[0.42, 0.18, 0.88]} />
        <meshStandardMaterial color={color} emissive={color} emissiveIntensity={0.42} roughness={0.32} metalness={0.2} transparent opacity={opacity} />
      </mesh>
      {/* Upper Cabin */}
      <mesh position={[0, 0.32, -0.06]}>
        <boxGeometry args={[0.36, 0.16, 0.48]} />
        <meshStandardMaterial color="#18283e" emissive="#5ec6ff" emissiveIntensity={0.38} roughness={0.18} transparent opacity={opacity} />
      </mesh>
      {/* Roof + Gold Expedition Rack */}
      <mesh position={[0, 0.415, -0.06]}>
        <boxGeometry args={[0.34, 0.035, 0.44]} />
        <meshStandardMaterial color="#f5d16b" emissive="#f5c249" emissiveIntensity={0.45} transparent opacity={opacity} />
      </mesh>
      {/* 4 Wheels */}
      {[
        [-0.22, 0.085, 0.26],
        [0.22, 0.085, 0.26],
        [-0.22, 0.085, -0.26],
        [0.22, 0.085, -0.26],
      ].map(([wx, wy, wz], idx) => (
        <mesh key={idx} position={[wx, wy, wz]} rotation={[0, 0, Math.PI / 2]}>
          <cylinderGeometry args={[0.095, 0.095, 0.08, 10]} />
          <meshStandardMaterial color="#151922" roughness={0.85} transparent opacity={opacity} />
        </mesh>
      ))}
      {/* Glowing Headlights + Forward Beam Cone */}
      <mesh position={[-0.13, 0.17, 0.45]}>
        <sphereGeometry args={[0.045, 8, 8]} />
        <meshBasicMaterial color="#fff8c9" transparent opacity={opacity} />
      </mesh>
      <mesh position={[0.13, 0.17, 0.45]}>
        <sphereGeometry args={[0.045, 8, 8]} />
        <meshBasicMaterial color="#fff8c9" transparent opacity={opacity} />
      </mesh>
      <mesh position={[0, 0.16, 0.72]} rotation={[-Math.PI / 2, 0, 0]}>
        <coneGeometry args={[0.20, 0.50, 10]} />
        <meshBasicMaterial color="#ffe899" transparent opacity={opacity * 0.28} />
      </mesh>
    </group>
  );
};

/**
 * 3. Articulated Multi-Car Trans-Siberian Train (Locomotive + Passenger Carriages)
 * Each car gets its own exact position & tangent along the curved railway track!
 */
export interface TrainCarTransform {
  position: THREE.Vector3;
  tangent: THREE.Vector3;
}

export const TrainModel: React.FC<{
  cars: TrainCarTransform[];
  scale?: number;
  opacity?: number;
}> = ({ cars, scale = 0.42, opacity = 1 }) => {
  if (opacity <= 0.01 || cars.length === 0) return null;

  return (
    <group renderOrder={22}>
      {cars.map((car, idx) => {
        const quat = orientationFromTangent(car.tangent);
        const isLoco = idx === 0;
        return (
          <group key={idx} position={car.position} quaternion={quat} scale={[scale, scale, scale]}>
            {/* Main Car Body */}
            <mesh position={[0, 0.21, 0]}>
              <boxGeometry args={[0.32, 0.28, isLoco ? 0.96 : 0.86]} />
              <meshStandardMaterial
                color={isLoco ? "#d9342b" : "#e8eef5"}
                emissive={isLoco ? "#c92a22" : "#627f9e"}
                emissiveIntensity={isLoco ? 0.45 : 0.30}
                roughness={0.32}
                transparent
                opacity={opacity}
              />
            </mesh>
            {/* Dark Slate Roof */}
            <mesh position={[0, 0.37, 0]}>
              <boxGeometry args={[0.30, 0.055, isLoco ? 0.92 : 0.84]} />
              <meshStandardMaterial color="#2a3548" emissive="#405372" emissiveIntensity={0.25} transparent opacity={opacity} />
            </mesh>
            {/* Golden Trans-Siberian Stripe */}
            <mesh position={[0, 0.16, 0]}>
              <boxGeometry args={[0.335, 0.06, isLoco ? 0.94 : 0.84]} />
              <meshStandardMaterial color="#f6c953" emissive="#f6c953" emissiveIntensity={0.55} transparent opacity={opacity} />
            </mesh>
            {/* Warm Illuminated Cabin Windows Strip */}
            <mesh position={[0, 0.26, isLoco ? 0.08 : 0]}>
              <boxGeometry args={[0.336, 0.075, isLoco ? 0.62 : 0.68]} />
              <meshBasicMaterial color={isLoco ? "#9ce2ff" : "#ffe79b"} transparent opacity={opacity * 0.92} />
            </mesh>
            {/* Undercarriage Bogies */}
            <mesh position={[0, 0.05, 0]}>
              <boxGeometry args={[0.26, 0.08, isLoco ? 0.82 : 0.72]} />
              <meshStandardMaterial color="#151b26" transparent opacity={opacity} />
            </mesh>
            {/* Locomotive Front Nose & Glowing Headlight Beam */}
            {isLoco && (
              <>
                <mesh position={[0, 0.24, 0.51]}>
                  <sphereGeometry args={[0.07, 10, 10]} />
                  <meshBasicMaterial color="#fff9d6" transparent opacity={opacity} />
                </mesh>
                <mesh position={[0, 0.22, 0.92]} rotation={[-Math.PI / 2, 0, 0]}>
                  <coneGeometry args={[0.26, 0.78, 12]} />
                  <meshBasicMaterial color="#ffe99c" transparent opacity={opacity * 0.32} />
                </mesh>
              </>
            )}
          </group>
        );
      })}
    </group>
  );
};

/**
 * 4. Crisp Miniature River Boat with Glowing Cyan Downstream V-Wake (local +Z = bow)
 */
export const BoatModel: React.FC<VehicleTransformProps> = ({
  position,
  tangent,
  scale = 0.42,
  opacity = 1,
}) => {
  const quat = useMemo(() => orientationFromTangent(tangent), [tangent]);
  if (opacity <= 0.01) return null;

  return (
    <group position={position} quaternion={quat} scale={[scale, scale, scale]} renderOrder={21}>
      {/* Hull Rear */}
      <mesh position={[0, 0.08, -0.06]}>
        <boxGeometry args={[0.32, 0.14, 0.58]} />
        <meshStandardMaterial color="#f4f8ff" emissive="#a4d4ff" emissiveIntensity={0.42} roughness={0.28} transparent opacity={opacity} />
      </mesh>
      {/* Pointed Bow */}
      <mesh position={[0, 0.09, 0.38]} rotation={[Math.PI / 2, Math.PI / 4, 0]}>
        <coneGeometry args={[0.225, 0.34, 4]} />
        <meshStandardMaterial color="#ffffff" emissive="#b5e3ff" emissiveIntensity={0.45} transparent opacity={opacity} />
      </mesh>
      {/* Deck Trim */}
      <mesh position={[0, 0.165, -0.02]}>
        <boxGeometry args={[0.28, 0.03, 0.52]} />
        <meshStandardMaterial color="#f4c961" emissive="#f4c961" emissiveIntensity={0.4} transparent opacity={opacity} />
      </mesh>
      {/* Wheelhouse Cabin */}
      <mesh position={[0, 0.26, -0.08]}>
        <boxGeometry args={[0.22, 0.16, 0.30]} />
        <meshStandardMaterial color="#18385c" emissive="#4dc8ff" emissiveIntensity={0.55} transparent opacity={opacity} />
      </mesh>
      {/* Glowing Cyan Downstream V-Wake */}
      <mesh position={[-0.18, 0.02, -0.66]} rotation={[0, -0.24, 0]}>
        <boxGeometry args={[0.055, 0.02, 0.72]} />
        <meshBasicMaterial color="#9aeaff" transparent opacity={opacity * 0.65} />
      </mesh>
      <mesh position={[0.18, 0.02, -0.66]} rotation={[0, 0.24, 0]}>
        <boxGeometry args={[0.055, 0.02, 0.72]} />
        <meshBasicMaterial color="#9aeaff" transparent opacity={opacity * 0.65} />
      </mesh>
    </group>
  );
};

/**
 * 5. Iconic Russian Arctic Nuclear Icebreaker (Red/Black Hull, White Terraced Bridge, Yellow Helipad, Ice Wake)
 */
export const IcebreakerModel: React.FC<VehicleTransformProps> = ({
  position,
  tangent,
  scale = 0.62,
  opacity = 1,
}) => {
  const quat = useMemo(() => orientationFromTangent(tangent), [tangent]);
  if (opacity <= 0.01) return null;

  return (
    <group position={position} quaternion={quat} scale={[scale, scale, scale]} renderOrder={23}>
      {/* Vermilion-Red Main Hull */}
      <mesh position={[0, 0.14, 0]}>
        <boxGeometry args={[0.48, 0.22, 1.15]} />
        <meshStandardMaterial color="#e6392e" emissive="#cc2b20" emissiveIntensity={0.48} roughness={0.32} transparent opacity={opacity} />
      </mesh>
      {/* Reinforced Black Ice-Breaking Bow Belt & Sloped Prow */}
      <mesh position={[0, 0.15, 0.76]} rotation={[Math.PI / 2, Math.PI / 4, 0]}>
        <coneGeometry args={[0.34, 0.44, 4]} />
        <meshStandardMaterial color="#1b2230" emissive="#36465e" emissiveIntensity={0.35} transparent opacity={opacity} />
      </mesh>
      <mesh position={[0, 0.06, 0.05]}>
        <boxGeometry args={[0.50, 0.09, 1.16]} />
        <meshStandardMaterial color="#181f2b" transparent opacity={opacity} />
      </mesh>
      {/* White Terraced Superstructure */}
      <mesh position={[0, 0.34, -0.02]}>
        <boxGeometry args={[0.40, 0.20, 0.68]} />
        <meshStandardMaterial color="#f5f8fc" emissive="#c6d9f2" emissiveIntensity={0.38} transparent opacity={opacity} />
      </mesh>
      {/* Upper Bridge Deck + Cyan Bridge Windows */}
      <mesh position={[0, 0.49, 0.08]}>
        <boxGeometry args={[0.42, 0.12, 0.34]} />
        <meshStandardMaterial color="#ffffff" emissive="#d8ecff" emissiveIntensity={0.42} transparent opacity={opacity} />
      </mesh>
      <mesh position={[0, 0.50, 0.26]}>
        <boxGeometry args={[0.36, 0.055, 0.03]} />
        <meshBasicMaterial color="#7ce3ff" transparent opacity={opacity} />
      </mesh>
      {/* Radar Mast & Twin Funnels */}
      <mesh position={[0, 0.68, 0.06]}>
        <cylinderGeometry args={[0.025, 0.045, 0.32, 8]} />
        <meshStandardMaterial color="#253145" emissive="#f4c961" emissiveIntensity={0.35} transparent opacity={opacity} />
      </mesh>
      <mesh position={[0, 0.54, -0.18]}>
        <boxGeometry args={[0.16, 0.20, 0.18]} />
        <meshStandardMaterial color="#e6392e" emissive="#d13025" emissiveIntensity={0.42} transparent opacity={opacity} />
      </mesh>
      {/* Yellow Stern Helipad */}
      <mesh position={[0, 0.265, -0.45]} rotation={[-Math.PI / 2, 0, 0]}>
        <circleGeometry args={[0.15, 16]} />
        <meshBasicMaterial color="#ffd95a" transparent opacity={opacity} />
      </mesh>
      {/* Luminous Broken-Ice Channel Wake Behind Stern */}
      <mesh position={[-0.24, 0.02, -1.12]} rotation={[0, -0.18, 0]}>
        <boxGeometry args={[0.10, 0.025, 1.18]} />
        <meshBasicMaterial color="#b5f4ff" transparent opacity={opacity * 0.72} />
      </mesh>
      <mesh position={[0.24, 0.02, -1.12]} rotation={[0, 0.18, 0]}>
        <boxGeometry args={[0.10, 0.025, 1.18]} />
        <meshBasicMaterial color="#b5f4ff" transparent opacity={opacity * 0.72} />
      </mesh>
      <mesh position={[0, 0.015, -1.15]}>
        <boxGeometry args={[0.36, 0.018, 1.12]} />
        <meshBasicMaterial color="#5ad8ff" transparent opacity={opacity * 0.35} />
      </mesh>
    </group>
  );
};
