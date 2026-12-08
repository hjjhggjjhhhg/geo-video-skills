import React from "react";
import { smoothstep } from "../geo";

export interface EndCreditProps {
  opacity: number;
  progress: number;
  outroBlackOpacity: number;
  workTitle: string; // e.g. "《如果把美国地图切开》"
  creatorLeft?: string; // e.g. "Gemini 4 Neon"
  creatorRight?: string; // e.g. "cancan"
  jointLine?: string; // e.g. "由 Gemini 4 Neon 与 cancan 联合制作"
  disclaimer?: string; // e.g. "仅作自然地貌示意 · 不涉及行政边界"
}

const FONT_STACK = '"Noto Sans CJK SC", "Source Han Sans SC", "Source Han Sans CN", "Noto Sans SC", "WenQuanYi Micro Hei", sans-serif';

export const EndCreditCard: React.FC<EndCreditProps> = ({
  opacity,
  progress,
  outroBlackOpacity,
  workTitle,
  creatorLeft = "Gemini 4 Neon",
  creatorRight = "cancan",
  jointLine,
  disclaimer,
}) => {
  if (opacity <= 0.005 && outroBlackOpacity <= 0.005) return null;
  const lineWidth = smoothstep(0.05, 0.45, progress) * 260;
  const textFade = smoothstep(0.08, 0.38, progress);
  const subFade = smoothstep(0.22, 0.55, progress);
  const jointText = jointLine ?? `由 ${creatorLeft} 与 ${creatorRight} 联合制作`;

  return (
    <div style={{ position: "absolute", inset: 0, pointerEvents: "none", fontFamily: FONT_STACK }}>
      <div
        style={{
          position: "absolute",
          inset: 0,
          opacity,
          background: "radial-gradient(ellipse at 50% 48%, rgba(12,22,38,0.86) 0%, rgba(6,10,18,0.96) 72%)",
          backdropFilter: "blur(6px)",
          display: "flex",
          flexDirection: "column",
          alignItems: "center",
          justifyContent: "center",
          padding: "0 48px",
          textAlign: "center",
        }}
      >
        <div style={{ opacity: textFade, transform: `translateY(${(1 - textFade) * 16}px)`, display: "flex", flexDirection: "column", alignItems: "center" }}>
          <div style={{ padding: "6px 18px", borderRadius: 999, border: "1px solid rgba(244,201,97,0.45)", background: "rgba(244,201,97,0.08)", color: "#f4cf72", fontSize: 14, fontWeight: 600, letterSpacing: "0.22em", marginBottom: 30 }}>
            CO-PRODUCTION · 联合出品
          </div>
          <div style={{ fontSize: 22, fontWeight: 500, color: "rgba(232,238,248,0.78)", letterSpacing: "0.14em", marginBottom: 22 }}>
            {workTitle}
          </div>
          <div style={{ display: "flex", alignItems: "center", justifyContent: "center", gap: 16, flexWrap: "wrap" }}>
            <span style={{ fontSize: 38, fontWeight: 800, background: "linear-gradient(135deg, #fff3c4 0%, #f4c961 52%, #d99b38 100%)", WebkitBackgroundClip: "text", WebkitTextFillColor: "transparent", filter: "drop-shadow(0 4px 16px rgba(244,201,97,0.28))" }}>
              {creatorLeft}
            </span>
            <span style={{ fontSize: 28, fontWeight: 300, color: "rgba(244,201,97,0.75)" }}>×</span>
            <span style={{ fontSize: 38, fontWeight: 800, color: "#ffffff", textShadow: "0 4px 18px rgba(0,0,0,0.7)" }}>
              {creatorRight}
            </span>
          </div>
          <div style={{ marginTop: 26, marginBottom: 24, width: lineWidth, height: 2, background: "linear-gradient(90deg, rgba(244,201,97,0) 0%, rgba(244,201,97,0.95) 50%, rgba(244,201,97,0) 100%)" }} />
          <div style={{ opacity: subFade, fontSize: 23, fontWeight: 600, color: "#f5ebd2", letterSpacing: "0.12em" }}>
            {jointText}
          </div>
          <div style={{ opacity: subFade * 0.72, marginTop: 14, fontSize: 15, color: "rgba(205,216,232,0.78)", letterSpacing: "0.08em" }}>
            Three.js 3D 高程引擎 · Remotion 全程代码生成
          </div>
        </div>
        <div style={{ position: "absolute", bottom: 34, left: 36, right: 36, opacity: subFade * 0.55, fontSize: 12, color: "rgba(195,208,226,0.72)", lineHeight: 1.6 }}>
          影像与高程数据：Esri World Imagery · Mapzen Terrarium DEM · Natural Earth
          <br />
          实景影像：Wikimedia Commons (CC0 / CC BY) · Mixkit Free License
          {disclaimer && (
            <>
              <br />
              {disclaimer}
            </>
          )}
        </div>
      </div>
      {outroBlackOpacity > 0.005 && <div style={{ position: "absolute", inset: 0, background: "#04070d", opacity: outroBlackOpacity }} />}
    </div>
  );
};
