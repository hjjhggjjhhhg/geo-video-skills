import React, { useEffect, useState } from "react";
import * as THREE from "three";
import { useThree } from "@react-three/fiber";
import { ThreeCanvas } from "@remotion/three";
import {
  AbsoluteFill,
  Img,
  continueRender,
  delayRender,
  staticFile,
  useVideoConfig,
} from "remotion";
import { loadAusAssets, LoadedAusAssets } from "./dataLoader";
import { AustraliaSatelliteMesh } from "./components/AustraliaSatelliteMesh";
import { SatelliteCloudLayer } from "./components/SatelliteCloudLayer";
import { AerialFlightPath } from "./components/AerialFlightPath";

const FONT_STACK =
  '"Noto Sans CJK SC", "Source Han Sans SC", "Source Han Sans CN", "Noto Sans SC", "WenQuanYi Micro Hei", sans-serif';

const CoverCamera: React.FC = () => {
  const { camera } = useThree();
  const persp = camera as THREE.PerspectiveCamera;
  persp.position.set(-2.0, 10.6, 5.8);
  persp.lookAt(-0.9, 0.0, 0.35);
  persp.fov = 38;
  persp.updateProjectionMatrix();
  persp.updateMatrixWorld(true);
  return null;
};

/**
 * Dedicated 1920x1080 16:9 Cinema Cover Poster for 《航拍澳大利亚》.
 * Combines live 3D satellite cloud map of Australia + golden tour loop + 3 crisp floating feature cards
 * (Sydney Opera House, Koala, Smiling Quokka) + bold documentary typography.
 */
export const AustraliaCoverStill: React.FC = () => {
  const { width, height } = useVideoConfig();
  const [assets, setAssets] = useState<LoadedAusAssets | null>(null);
  const [handle] = useState(() => delayRender("Loading assets for Australia cover"));

  useEffect(() => {
    let mounted = true;
    loadAusAssets()
      .then((loaded) => {
        if (mounted) {
          setAssets(loaded);
          continueRender(handle);
        }
      })
      .catch(() => continueRender(handle));
    return () => {
      mounted = false;
    };
  }, [handle]);

  const cards = [
    { file: "photos/01_sydney_opera.jpg", label: "悉尼歌剧院" },
    { file: "photos/04_great_barrier_reef.jpg", label: "大堡礁心形礁" },
    { file: "photos/03_koala.jpg", label: "国宝考拉" },
    { file: "photos/09_quokka.jpg", label: "微笑短尾矮袋鼠" },
  ];

  return (
    <AbsoluteFill
      style={{
        background:
          "radial-gradient(ellipse at 62% 48%, #102644 0%, #06101e 65%, #02060d 100%)",
        fontFamily: FONT_STACK,
      }}
    >
      {assets && (
        <ThreeCanvas
          width={width}
          height={height}
          gl={{ antialias: true, alpha: true }}
          camera={{ fov: 38, near: 0.1, far: 200, position: [-2.0, 10.6, 5.8] }}
        >
          <CoverCamera />
          <AustraliaSatelliteMesh
            assets={assets}
            elevationScale={1.35}
            cloudTime={12.0}
            cloudCoverage={0.44}
            clearX={1.2}
            clearZ={0.3}
            clearRadius={3.4}
          />
          <SatelliteCloudLayer
            cloudTime={12.0}
            cloudCoverage={0.44}
            opacity={0.92}
            clearX={1.2}
            clearZ={0.3}
            clearRadius={3.4}
          />
          <AerialFlightPath
            assets={assets}
            progress={1.0}
            opacity={0.95}
            timeSec={12.0}
            elevationScale={1.35}
          />
        </ThreeCanvas>
      )}

      {/* Left-side cinematic dark gradient for punchy typography readability */}
      <div
        style={{
          position: "absolute",
          inset: 0,
          background:
            "linear-gradient(90deg, rgba(4,10,20,0.88) 0%, rgba(4,10,20,0.58) 38%, rgba(4,10,20,0.08) 68%, rgba(4,10,20,0.35) 100%)",
        }}
      />
      <div
        style={{
          position: "absolute",
          inset: 0,
          background:
            "linear-gradient(180deg, rgba(4,10,20,0.3) 0%, rgba(4,10,20,0.0) 30%, rgba(4,10,20,0.0) 68%, rgba(4,10,20,0.88) 100%)",
        }}
      />

      {/* Left Hero Title Column */}
      <div
        style={{
          position: "absolute",
          left: 88,
          top: 120,
          maxWidth: 820,
          display: "flex",
          flexDirection: "column",
          alignItems: "flex-start",
        }}
      >
        <div
          style={{
            display: "inline-flex",
            alignItems: "center",
            gap: 14,
            padding: "10px 26px",
            borderRadius: 999,
            background: "rgba(244, 201, 97, 0.14)",
            border: "1.5px solid rgba(244, 201, 97, 0.58)",
            color: "#f9dc8c",
            fontSize: 22,
            fontWeight: 700,
            letterSpacing: "0.18em",
            marginBottom: 34,
          }}
        >
          <span>卫星云图纪录片</span>
          <span style={{ opacity: 0.45 }}>|</span>
          <span>3 分钟空中环澳</span>
        </div>

        <div
          style={{
            fontSize: 124,
            fontWeight: 900,
            lineHeight: 1.08,
            letterSpacing: "0.08em",
            background:
              "linear-gradient(180deg, #ffffff 0%, #fff2c9 52%, #f0be52 100%)",
            WebkitBackgroundClip: "text",
            WebkitTextFillColor: "transparent",
            filter: "drop-shadow(0 10px 30px rgba(0,0,0,0.9))",
          }}
        >
          航拍澳大利亚
        </div>

        <div
          style={{
            marginTop: 18,
            fontSize: 32,
            fontWeight: 600,
            color: "rgba(232, 242, 255, 0.9)",
            letterSpacing: "0.28em",
          }}
        >
          AERIAL AUSTRALIA
        </div>

        <div
          style={{
            width: 480,
            height: 3,
            marginTop: 28,
            marginBottom: 28,
            background:
              "linear-gradient(90deg, rgba(244,201,97,0.95) 0%, rgba(244,201,97,0.15) 100%)",
          }}
        />

        <div
          style={{
            fontSize: 34,
            fontWeight: 600,
            color: "#f8f4e8",
            letterSpacing: "0.08em",
            textShadow: "0 4px 16px rgba(0,0,0,0.9)",
          }}
        >
          穿越云海 · 遇见<span style={{ color: "#f6cc68" }}>传奇地标</span>与
          <span style={{ color: "#7fe6c5" }}>自然生灵</span>
        </div>
      </div>

      {/* Bottom 4 Showcase Preview Cards (Landmarks + Cute Animals) */}
      <div
        style={{
          position: "absolute",
          left: 88,
          right: 88,
          bottom: 102,
          display: "flex",
          gap: 24,
        }}
      >
        {cards.map((c) => (
          <div
            key={c.label}
            style={{
              flex: 1,
              height: 214,
              borderRadius: 16,
              overflow: "hidden",
              position: "relative",
              border: "2px solid rgba(244, 201, 97, 0.45)",
              boxShadow: "0 16px 36px rgba(0,0,0,0.72)",
            }}
          >
            <Img
              src={staticFile(c.file)}
              style={{ width: "100%", height: "100%", objectFit: "cover" }}
            />
            <div
              style={{
                position: "absolute",
                inset: 0,
                background:
                  "linear-gradient(180deg, rgba(0,0,0,0) 48%, rgba(4,9,18,0.88) 100%)",
              }}
            />
            <div
              style={{
                position: "absolute",
                left: 16,
                bottom: 12,
                fontSize: 22,
                fontWeight: 700,
                color: "#fff7df",
                letterSpacing: "0.06em",
                textShadow: "0 2px 10px rgba(0,0,0,0.95)",
              }}
            >
              {c.label}
            </div>
          </div>
        ))}
      </div>

      {/* Bottom Credit Line */}
      <div
        style={{
          position: "absolute",
          left: 88,
          right: 88,
          bottom: 34,
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
          fontSize: 21,
          color: "rgba(235, 224, 196, 0.88)",
          letterSpacing: "0.08em",
        }}
      >
        <span>Gemini 4 Neon × cancan 联合制作</span>
        <span style={{ color: "rgba(185, 205, 228, 0.65)", fontSize: 18 }}>
          真实卫星影像 · 3D 实时云图 · 中文纪录片旁白
        </span>
      </div>
    </AbsoluteFill>
  );
};
