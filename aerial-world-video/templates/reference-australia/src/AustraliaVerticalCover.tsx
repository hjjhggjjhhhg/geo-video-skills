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

const VerticalCamera: React.FC = () => {
  const { camera } = useThree();
  const persp = camera as THREE.PerspectiveCamera;
  persp.position.set(0, 15.2, 9.4);
  persp.lookAt(0, 0.0, 0.15);
  persp.fov = 46;
  persp.updateProjectionMatrix();
  persp.updateMatrixWorld(true);
  return null;
};

/**
 * 1080x1920 vertical social cover for 《航拍澳大利亚》.
 * Satellite cloud map + golden route + three content cards + big poster type.
 */
export const AustraliaVerticalCover: React.FC = () => {
  const { width, height } = useVideoConfig();
  const [assets, setAssets] = useState<LoadedAusAssets | null>(null);
  const [handle] = useState(() => delayRender("Loading assets for vertical cover"));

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
    { file: "photos/06_uluru.jpg", label: "乌鲁鲁" },
    { file: "photos/03_koala.jpg", label: "考拉" },
  ];

  return (
    <AbsoluteFill
      style={{
        background:
          "radial-gradient(ellipse at 52% 42%, #123153 0%, #071525 58%, #02060d 100%)",
        fontFamily: FONT_STACK,
        overflow: "hidden",
      }}
    >
      {assets && (
        <ThreeCanvas
          width={width}
          height={height}
          gl={{ antialias: true, alpha: true }}
          camera={{ fov: 46, near: 0.1, far: 200, position: [0, 15.2, 9.4] }}
        >
          <VerticalCamera />
          <AustraliaSatelliteMesh
            assets={assets}
            elevationScale={1.4}
            cloudTime={12.0}
            cloudCoverage={0.46}
            clearX={1.2}
            clearZ={0.3}
            clearRadius={3.6}
          />
          <SatelliteCloudLayer
            cloudTime={12.0}
            cloudCoverage={0.46}
            opacity={0.92}
            clearX={1.2}
            clearZ={0.3}
            clearRadius={3.6}
          />
          <AerialFlightPath
            assets={assets}
            progress={1.0}
            opacity={0.95}
            timeSec={12.0}
            elevationScale={1.4}
          />
        </ThreeCanvas>
      )}

      {/* Top scrim for the poster type */}
      <div
        style={{
          position: "absolute",
          inset: 0,
          background:
            "linear-gradient(180deg, rgba(2,7,14,0.94) 0%, rgba(2,7,14,0.72) 24%, rgba(2,7,14,0.18) 46%, rgba(2,7,14,0) 58%)",
        }}
      />
      {/* Bottom scrim for cards and the credit line */}
      <div
        style={{
          position: "absolute",
          inset: 0,
          background:
            "linear-gradient(0deg, rgba(2,7,14,0.97) 0%, rgba(2,7,14,0.82) 18%, rgba(2,7,14,0.22) 38%, rgba(2,7,14,0) 52%)",
        }}
      />

      {/* Poster type block */}
      <div
        style={{
          position: "absolute",
          left: 64,
          right: 64,
          top: 76,
          display: "flex",
          flexDirection: "column",
          alignItems: "flex-start",
        }}
      >
        <div
          style={{
            display: "flex",
            alignItems: "center",
            gap: 12,
            flexWrap: "wrap",
          }}
        >
          <div
            style={{
              padding: "9px 20px",
              borderRadius: 999,
              background: "rgba(244,201,97,0.14)",
              border: "1.5px solid rgba(244,201,97,0.6)",
              color: "#f9dc8c",
              fontSize: 21,
              fontWeight: 700,
              letterSpacing: "0.14em",
            }}
          >
            高清卫星航拍 · 纪录片
          </div>
          <div
            style={{
              padding: "9px 18px",
              borderRadius: 999,
              background: "rgba(127,230,197,0.1)",
              border: "1.5px solid rgba(127,230,197,0.5)",
              color: "#9ff3d8",
              fontSize: 20,
              fontWeight: 700,
              letterSpacing: "0.1em",
            }}
          >
            3:06
          </div>
        </div>

        <div
          style={{
            marginTop: 30,
            fontSize: 37,
            fontWeight: 800,
            color: "#f4cf72",
            letterSpacing: "0.14em",
            textShadow: "0 4px 18px rgba(0,0,0,0.9)",
          }}
        >
          被海洋隔离 3000 万年
        </div>

        <div
          style={{
            marginTop: 8,
            fontSize: 172,
            fontWeight: 900,
            lineHeight: 1.02,
            letterSpacing: "0.05em",
            background:
              "linear-gradient(180deg, #ffffff 0%, #fff3cf 47%, #efba4f 100%)",
            WebkitBackgroundClip: "text",
            WebkitTextFillColor: "transparent",
            filter: "drop-shadow(0 12px 36px rgba(0,0,0,0.92))",
          }}
        >
          澳大利亚
        </div>

        <div
          style={{
            marginTop: 6,
            fontSize: 48,
            fontWeight: 700,
            color: "#f5f8ff",
            letterSpacing: "0.06em",
            textShadow: "0 4px 18px rgba(0,0,0,0.9)",
          }}
        >
          地球最孤独的大陆
        </div>
        <div
          style={{
            marginTop: 10,
            fontSize: 29,
            fontWeight: 600,
            color: "#8fe9cf",
            letterSpacing: "0.05em",
            textShadow: "0 3px 14px rgba(0,0,0,0.92)",
          }}
        >
          长出了最不像地球的生命
        </div>
      </div>

      {/* Content proof cards */}
      <div
        style={{
          position: "absolute",
          left: 64,
          right: 64,
          bottom: 214,
          display: "flex",
          gap: 18,
        }}
      >
        {cards.map((c) => (
          <div
            key={c.label}
            style={{
              flex: 1,
              height: 196,
              borderRadius: 18,
              overflow: "hidden",
              position: "relative",
              border: "2px solid rgba(244,201,97,0.5)",
              boxShadow: "0 18px 40px rgba(0,0,0,0.78)",
              background: "#08111d",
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
                  "linear-gradient(180deg, rgba(0,0,0,0) 45%, rgba(3,8,16,0.92) 100%)",
              }}
            />
            <div
              style={{
                position: "absolute",
                left: 14,
                bottom: 12,
                right: 10,
                fontSize: 21,
                fontWeight: 800,
                color: "#fff6da",
                letterSpacing: "0.04em",
                textShadow: "0 2px 10px rgba(0,0,0,0.95)",
              }}
            >
              {c.label}
            </div>
          </div>
        ))}
      </div>

      {/* Bottom proof line */}
      <div
        style={{
          position: "absolute",
          left: 64,
          right: 64,
          bottom: 118,
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
          gap: 20,
        }}
      >
        <div
          style={{
            fontSize: 25,
            fontWeight: 700,
            color: "#f3e7c3",
            letterSpacing: "0.08em",
          }}
        >
          3 分钟 · 11 段实拍 · 卫星视角
        </div>
        <div
          style={{
            fontSize: 21,
            fontWeight: 600,
            color: "rgba(210,225,242,0.78)",
            letterSpacing: "0.06em",
            textAlign: "right",
          }}
        >
          AERIAL AUSTRALIA
        </div>
      </div>

      <div
        style={{
          position: "absolute",
          left: 64,
          right: 64,
          bottom: 54,
          fontSize: 17,
          color: "rgba(200,214,232,0.58)",
          letterSpacing: "0.05em",
          textAlign: "center",
        }}
      >
        Gemini 4 Neon × cancan · 卫星影像 Esri / Mapzen DEM
      </div>
    </AbsoluteFill>
  );
};
