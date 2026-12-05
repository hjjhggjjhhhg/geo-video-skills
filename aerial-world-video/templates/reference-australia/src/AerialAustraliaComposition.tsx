import React, { useEffect, useState } from "react";
import * as THREE from "three";
import { useThree } from "@react-three/fiber";
import { ThreeCanvas } from "@remotion/three";
import { Audio } from "@remotion/media";
import {
  AbsoluteFill,
  continueRender,
  delayRender,
  staticFile,
  useCurrentFrame,
  useVideoConfig,
} from "remotion";
import { loadAusAssets, LoadedAusAssets } from "./dataLoader";
import { getDocFrameState } from "./timeline";
import { AustraliaSatelliteMesh } from "./components/AustraliaSatelliteMesh";
import { SatelliteCloudLayer } from "./components/SatelliteCloudLayer";
import { AerialFlightPath } from "./components/AerialFlightPath";
import { CinemaHud } from "./components/CinemaHud";

const CameraRig: React.FC<{
  pos: [number, number, number];
  target: [number, number, number];
  fov: number;
}> = ({ pos, target, fov }) => {
  const { camera } = useThree();
  const persp = camera as THREE.PerspectiveCamera;
  persp.position.set(pos[0], pos[1], pos[2]);
  persp.lookAt(target[0], target[1], target[2]);
  if (Math.abs(persp.fov - fov) > 1e-4) {
    persp.fov = fov;
    persp.updateProjectionMatrix();
  }
  persp.updateMatrixWorld(true);
  return null;
};

export const AerialAustraliaComposition: React.FC = () => {
  const frame = useCurrentFrame();
  const { width, height } = useVideoConfig();
  const [assets, setAssets] = useState<LoadedAusAssets | null>(null);
  const [handle] = useState(() => delayRender("Loading Australia satellite & DEM assets"));

  useEffect(() => {
    let mounted = true;
    loadAusAssets()
      .then((loaded) => {
        if (mounted) {
          setAssets(loaded);
          continueRender(handle);
        }
      })
      .catch((err) => {
        console.error(err);
        continueRender(handle);
      });
    return () => {
      mounted = false;
    };
  }, [handle]);

  const state = getDocFrameState(frame);
  // Performance optimization: skip heavy 3D draw calls when fullscreen photo fully occludes viewport!
  const render3D = state.maxPhotoOpacity < 0.995 && state.endCredit.blackout < 0.99;

  return (
    <AbsoluteFill
      style={{
        background:
          "radial-gradient(ellipse at 50% 48%, #0d1d34 0%, #050c17 68%, #02050a 100%)",
      }}
    >
      {assets && (
        <>
          <ThreeCanvas
            width={width}
            height={height}
            gl={{ antialias: true, alpha: true, powerPreference: "high-performance" }}
            camera={{
              fov: state.camera.fov,
              near: 0.1,
              far: 200,
              position: state.camera.pos,
            }}
          >
            <CameraRig
              pos={state.camera.pos}
              target={state.camera.target}
              fov={state.camera.fov}
            />
            <group visible={render3D}>
              <AustraliaSatelliteMesh
                assets={assets}
                elevationScale={state.elevationScale}
                cloudTime={state.t}
                cloudCoverage={state.cloudCoverage}
                clearX={state.clearXZ[0]}
                clearZ={state.clearXZ[1]}
                clearRadius={state.clearRadius}
              />
              <SatelliteCloudLayer
                cloudTime={state.t}
                cloudCoverage={state.cloudCoverage}
                opacity={state.cloudOpacity}
                clearX={state.clearXZ[0]}
                clearZ={state.clearXZ[1]}
                clearRadius={state.clearRadius}
              />
              <AerialFlightPath
                assets={assets}
                progress={state.flightProgress}
                opacity={state.flightOpacity}
                timeSec={state.t}
                elevationScale={state.elevationScale}
              />
            </group>
          </ThreeCanvas>

          <CinemaHud assets={assets} state={state} />
        </>
      )}

      {/* 180s Mastered Narration + Auto-Ducked Cinematic Orchestral Soundtrack */}
      <Audio src={staticFile("audio/master_audio.mp3")} volume={0.95} />
    </AbsoluteFill>
  );
};
