import React from "react";
import { Img, Sequence, staticFile, useVideoConfig } from "remotion";
import { Video } from "@remotion/media";
import { lerp } from "../geo";

export interface PhotoCutawayState {
  file: string;
  type?: "video" | "photo";
  videoStart?: number;
  startFrame?: number;
  durationInFrames?: number;
  title: string;
  subtitle: string;
  footerText?: string;
  opacity: number;
  progress: number;
  zoomFrom?: number;
  zoomTo?: number;
  panXFrom?: number;
  panXTo?: number;
}

// 仅使用免费可商用简体中文字体（SIL OFL 1.1：思源黑体 / Noto Sans CJK SC），禁止使用苹方、微软雅黑、冬青黑体等商用版权字体
const FONT_STACK =
  '"Noto Sans CJK SC", "Source Han Sans SC", "Source Han Sans CN", "Noto Sans SC", "WenQuanYi Micro Hei", sans-serif';

export const PhotoCutaway: React.FC<{ active: PhotoCutawayState }> = ({ active }) => {
  const { fps } = useVideoConfig();
  if (active.opacity <= 0.005) return null;
  const scale = lerp(active.zoomFrom ?? 1.0, active.zoomTo ?? 1.08, active.progress);
  const panX = lerp(active.panXFrom ?? 0, active.panXTo ?? 0, active.progress);
  const isVideo = active.type === "video" || /\.(mp4|webm|mov)(\?|$)/i.test(active.file);
  const mediaStyle: React.CSSProperties = {
    width: "100%",
    height: "100%",
    objectFit: "cover",
    transform: `scale(${scale.toFixed(4)}) translateX(${panX.toFixed(2)}%)`,
    transformOrigin: "center center",
  };

  return (
    <div style={{ position: "absolute", inset: 0, opacity: active.opacity, overflow: "hidden", background: "#070c14", fontFamily: FONT_STACK, pointerEvents: "none" }}>
      {isVideo ? (
        <Sequence
          from={active.startFrame ?? 0}
          durationInFrames={Math.max(1, active.durationInFrames ?? Math.round(fps * 6))}
          layout="none"
        >
          <Video
            src={staticFile(active.file)}
            muted
            trimBefore={Math.round((active.videoStart ?? 0) * fps)}
            style={mediaStyle}
          />
        </Sequence>
      ) : (
        <Img src={staticFile(active.file)} style={mediaStyle} />
      )}
      <div style={{ position: "absolute", inset: 0, background: "linear-gradient(180deg, rgba(6,10,18,0.62) 0%, rgba(6,10,18,0.12) 26%, rgba(6,10,18,0.0) 68%, rgba(6,10,18,0.58) 100%)" }} />
      <div style={{ position: "absolute", top: 132, left: 36, right: 36, textAlign: "center", transform: `translateY(${(1 - active.opacity) * 10}px)` }}>
        <div style={{ display: "inline-block", padding: "4px 14px", marginBottom: 10, borderRadius: 999, background: "rgba(9,15,25,0.48)", border: "1px solid rgba(246,204,104,0.55)", color: "#f6d47a", fontSize: 13.5, fontWeight: 600, letterSpacing: "0.14em" }}>
          实景风貌
        </div>
        <div style={{ fontSize: 34, fontWeight: 700, color: "#ffe494", letterSpacing: "0.08em", textShadow: "0 3px 16px rgba(0,0,0,0.92), 0 1px 4px rgba(0,0,0,0.95)" }}>
          {active.title}
        </div>
        <div style={{ marginTop: 8, fontSize: 17.5, fontWeight: 500, color: "rgba(246,248,252,0.94)", letterSpacing: "0.05em", textShadow: "0 2px 10px rgba(0,0,0,0.95)" }}>
          {active.subtitle}
        </div>
      </div>
      {active.footerText && (
        <div style={{ position: "absolute", left: 26, bottom: 22, fontSize: 13, color: "rgba(235,240,248,0.56)", textShadow: "0 1px 6px rgba(0,0,0,0.9)", letterSpacing: "0.06em" }}>
          {active.footerText}
        </div>
      )}
    </div>
  );
};
