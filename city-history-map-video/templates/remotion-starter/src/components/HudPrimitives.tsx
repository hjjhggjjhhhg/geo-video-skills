import React from "react";
import { Img, Sequence, staticFile, useVideoConfig } from "remotion";
import { Video } from "@remotion/media";

const isVideoFile = (src: string, mediaType?: "video" | "photo") =>
  mediaType === "video" || /\.(mp4|webm|mov)(\?|$)/i.test(src);
import { clamp01, formatCoordDMS, metersPerPixel, type CameraState } from "../geo/projection";
import { FONT_SANS, FONT_SERIF } from "./MapPrimitives";

export interface DynastyEntry {
  short: string;
  years: number;
  highlight?: boolean;
}

export const HeroTitleOverlay: React.FC<{
  imageSrc: string;
  mediaType?: "video" | "photo";
  videoStart?: number;
  startFrame?: number;
  durationInFrames?: number;
  cityName: string;
  hookLine1: string;
  hookLine2: string;
  tagline: string;
  mediaCaption?: string;
  aiCaption?: string;
  opacity: number;
  t: number;
}> = ({
  imageSrc,
  mediaType,
  videoStart = 0,
  startFrame = 0,
  durationInFrames,
  cityName,
  hookLine1,
  hookLine2,
  tagline,
  mediaCaption,
  aiCaption,
  opacity,
  t,
}) => {
  const { fps } = useVideoConfig();
  if (opacity <= 0.01) return null;
  const captionText = mediaCaption ?? aiCaption ?? "";
  const mediaStyle: React.CSSProperties = {
    width: "100%",
    height: "100%",
    objectFit: "cover",
    transform: `scale(${1.02 + t * 0.005})`,
  };
  return (
    <div style={{ position: "absolute", inset: 0, opacity, overflow: "hidden", pointerEvents: "none" }}>
      {isVideoFile(imageSrc, mediaType) ? (
        <Sequence from={startFrame} durationInFrames={Math.max(1, durationInFrames ?? Math.round(fps * 12))} layout="none">
          <Video src={staticFile(imageSrc)} muted trimBefore={Math.round(videoStart * fps)} style={mediaStyle} />
        </Sequence>
      ) : (
        <Img src={staticFile(imageSrc)} style={mediaStyle} />
      )}
      <div
        style={{
          position: "absolute",
          inset: 0,
          background: "linear-gradient(90deg, rgba(10,13,18,0.88) 0%, rgba(10,13,18,0.52) 44%, rgba(10,13,18,0.08) 78%)",
        }}
      />
      <div style={{ position: "absolute", left: 108, top: 185, display: "flex", flexDirection: "column" }}>
        <div style={{ fontFamily: FONT_SERIF, fontSize: 46, fontWeight: 700, color: "#FFF2D2", textShadow: "0 4px 18px rgba(0,0,0,0.85)", letterSpacing: "4px" }}>
          一张地图看懂
        </div>
        <div
          style={{
            fontFamily: FONT_SERIF,
            fontSize: 148,
            fontWeight: 900,
            lineHeight: 1.06,
            marginTop: 6,
            background: "linear-gradient(180deg, #FFF3B8 0%, #F5C85E 52%, #C98A28 100%)",
            WebkitBackgroundClip: "text",
            WebkitTextFillColor: "transparent",
            filter: "drop-shadow(0 8px 22px rgba(0,0,0,0.9))",
            letterSpacing: "10px",
          }}
        >
          {cityName}
        </div>
        <div style={{ marginTop: 22, fontFamily: FONT_SANS, fontSize: 34, fontWeight: 600, color: "#F8F3E6", lineHeight: 1.55, textShadow: "0 3px 14px rgba(0,0,0,0.9)" }}>
          {hookLine1}
          <br />
          {hookLine2}
        </div>
        <div
          style={{
            marginTop: 32,
            alignSelf: "flex-start",
            background: "#A82820",
            borderRadius: 8,
            padding: "11px 30px",
            fontFamily: FONT_SERIF,
            fontSize: 25,
            fontWeight: 700,
            color: "#FFF4DC",
            letterSpacing: "4px",
            boxShadow: "0 8px 24px rgba(0,0,0,0.55)",
          }}
        >
          {tagline}
        </div>
      </div>
      {captionText && (
        <div style={{ position: "absolute", right: 28, bottom: 22, fontFamily: FONT_SANS, fontSize: 14, color: "rgba(255,248,230,0.68)" }}>
          {captionText}
        </div>
      )}
    </div>
  );
};

export const ChapterSealHeader: React.FC<{
  num: string;
  title: string;
  subtitle: string;
  opacity: number;
}> = ({ num, title, subtitle, opacity }) => {
  if (opacity <= 0.01) return null;
  return (
    <div
      style={{
        position: "absolute",
        left: 56,
        top: 48,
        display: "flex",
        alignItems: "center",
        gap: 20,
        opacity,
        transform: `translateX(${(1 - opacity) * -18}px)`,
      }}
    >
      <div
        style={{
          width: 82,
          height: 82,
          borderRadius: 8,
          background: "linear-gradient(145deg, #B52E24 0%, #8F1E18 100%)",
          boxShadow: "0 10px 26px rgba(0,0,0,0.55), inset 0 0 0 1px rgba(255,220,170,0.28)",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          fontFamily: FONT_SERIF,
          fontSize: 48,
          fontWeight: 800,
          color: "#FFF7E6",
        }}
      >
        {num}
      </div>
      <div style={{ display: "flex", flexDirection: "column" }}>
        <div style={{ fontFamily: FONT_SERIF, fontSize: 48, fontWeight: 800, color: "#FFF8E8", letterSpacing: "3px", textShadow: "0 3px 14px rgba(0,0,0,0.9), 0 0 3px #000" }}>
          {title}
        </div>
        <div style={{ fontFamily: FONT_SANS, fontSize: 21, fontWeight: 600, color: "#F0CE84", marginTop: 2, textShadow: "0 2px 10px rgba(0,0,0,0.95)" }}>
          {subtitle}
        </div>
      </div>
    </div>
  );
};

export const EraPill: React.FC<{ label: string; visible: boolean }> = ({ label, visible }) => {
  if (!visible || !label) return null;
  return (
    <div
      style={{
        position: "absolute",
        left: 56,
        top: 48,
        background: "rgba(16, 18, 22, 0.84)",
        border: "1.3px solid rgba(218, 178, 102, 0.65)",
        borderRadius: 8,
        padding: "10px 24px",
        fontFamily: FONT_SERIF,
        fontSize: 28,
        fontWeight: 700,
        color: "#F8EBD0",
        letterSpacing: "2px",
        boxShadow: "0 8px 24px rgba(0,0,0,0.5)",
      }}
    >
      {label}
    </div>
  );
};

export const TelemetryScaleBar: React.FC<{ cam: CameraState; visible: boolean }> = ({ cam, visible }) => {
  if (!visible) return null;
  const mpp = metersPerPixel(cam.lat, cam.zoom);
  const niceKm = [1, 2, 5, 10, 20, 50, 100, 200, 500].find((km) => (km * 1000) / mpp >= 78) ?? 200;
  const scaleBarPx = Math.min(180, Math.max(55, (niceKm * 1000) / mpp));
  return (
    <div
      style={{
        position: "absolute",
        right: 48,
        top: 46,
        background: "rgba(14, 17, 22, 0.72)",
        border: "1px solid rgba(218, 184, 114, 0.35)",
        borderRadius: 8,
        padding: "8px 16px",
        display: "flex",
        alignItems: "center",
        gap: 18,
        fontFamily: FONT_SANS,
        fontSize: 13,
        color: "#E4D6B8",
      }}
    >
      <span>
        {formatCoordDMS(cam.lat, true)} &nbsp; {formatCoordDMS(cam.lon, false)}
      </span>
      <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
        <div style={{ width: scaleBarPx, height: 6, borderLeft: "1.5px solid #F5CE72", borderRight: "1.5px solid #F5CE72", borderBottom: "1.5px solid #F5CE72" }} />
        <span style={{ color: "#FFD878", fontWeight: 700 }}>{niceKm} km</span>
      </div>
    </div>
  );
};

export const BambooQuoteCard: React.FC<{ slips: string[]; source: string; opacity: number }> = ({
  slips,
  source,
  opacity,
}) => {
  if (opacity <= 0.01) return null;
  return (
    <div style={{ position: "absolute", inset: 0, display: "flex", alignItems: "center", justifyContent: "center", opacity, pointerEvents: "none" }}>
      <div
        style={{
          background: "rgba(18, 15, 12, 0.90)",
          border: "1.5px solid rgba(218, 178, 102, 0.65)",
          borderRadius: 14,
          padding: "42px 54px 30px",
          boxShadow: "0 24px 70px rgba(0,0,0,0.75)",
          transform: `scale(${0.94 + 0.06 * opacity})`,
          display: "flex",
          flexDirection: "column",
          alignItems: "center",
          gap: 24,
        }}
      >
        <div style={{ display: "flex", flexDirection: "row-reverse", gap: 22 }}>
          {slips.map((line, i) => (
            <div
              key={i}
              style={{
                width: 68,
                minHeight: 310,
                padding: "24px 0",
                borderRadius: 8,
                background: "linear-gradient(180deg, #D5B572 0%, #C6A05B 52%, #B58C48 100%)",
                boxShadow: "inset 0 0 0 1px rgba(92,62,22,0.35), 0 6px 18px rgba(0,0,0,0.45)",
                position: "relative",
                display: "flex",
                flexDirection: "column",
                alignItems: "center",
                justifyContent: "center",
                gap: 8,
              }}
            >
              <div style={{ position: "absolute", top: 20, left: 0, right: 0, height: 2, background: "rgba(92,58,20,0.42)" }} />
              <div style={{ position: "absolute", bottom: 20, left: 0, right: 0, height: 2, background: "rgba(92,58,20,0.42)" }} />
              {Array.from(line).map((ch, j) => (
                <span key={j} style={{ fontFamily: FONT_SERIF, fontSize: 34, fontWeight: 700, color: "#1E1409", lineHeight: 1.05 }}>
                  {ch}
                </span>
              ))}
            </div>
          ))}
        </div>
        <div style={{ fontFamily: FONT_SANS, fontSize: 18, color: "#DFC99B", letterSpacing: "1px" }}>—— {source}</div>
      </div>
    </div>
  );
};

export const DynastyDashboard: React.FC<{
  entries: DynastyEntry[];
  count: number;
  label: string;
  opacity: number;
  showBars?: boolean;
  barBenchmark?: number;
  barFootnote?: string;
}> = ({ entries, count, label, opacity, showBars = false, barBenchmark = 100, barFootnote }) => {
  if (opacity <= 0.01) return null;
  const maxYears = Math.max(barBenchmark * 1.1, ...entries.map((e) => e.years));
  const cols = entries.length <= 6 ? entries.length : Math.ceil(entries.length / 2);

  return (
    <div
      style={{
        position: "absolute",
        right: 48,
        top: 52,
        width: showBars ? 460 : 420,
        background: "rgba(15, 18, 24, 0.88)",
        border: "1.3px solid rgba(220, 180, 102, 0.6)",
        borderRadius: 12,
        padding: "18px 22px 20px",
        boxShadow: "0 20px 54px rgba(0,0,0,0.68)",
        opacity,
      }}
    >
      <div style={{ fontFamily: FONT_SANS, fontSize: 17, color: "#D6C59E", letterSpacing: "1px" }}>{label}</div>
      {!showBars ? (
        <>
          <div style={{ fontFamily: FONT_SERIF, fontSize: 64, fontWeight: 900, color: "#F7C862", textAlign: "center", lineHeight: 1.12, margin: "6px 0 14px", textShadow: "0 4px 16px rgba(0,0,0,0.6)" }}>
            {count}
          </div>
          <div style={{ display: "grid", gridTemplateColumns: `repeat(${cols}, 1fr)`, gap: 8 }}>
            {entries.map((d, idx) => {
              const unlocked = idx < count;
              return (
                <div
                  key={`${d.short}-${idx}`}
                  style={{
                    height: 36,
                    borderRadius: 5,
                    background: unlocked ? "linear-gradient(180deg, #B93026 0%, #8E1F18 100%)" : "rgba(255,255,255,0.08)",
                    border: unlocked ? "1px solid rgba(255,222,165,0.5)" : "1px solid rgba(255,255,255,0.14)",
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "center",
                    fontFamily: FONT_SERIF,
                    fontSize: 16,
                    fontWeight: 700,
                    color: unlocked ? "#FFF7E6" : "transparent",
                  }}
                >
                  {d.short}
                </div>
              );
            })}
          </div>
        </>
      ) : (
        <div style={{ marginTop: 14, display: "flex", flexDirection: "column", gap: 10 }}>
          {entries.map((d) => {
            const barW = (d.years / maxYears) * 100;
            const hi = d.highlight ?? d.years >= barBenchmark;
            return (
              <div key={d.short} style={{ display: "flex", alignItems: "center", gap: 10 }}>
                <span style={{ width: 52, fontFamily: FONT_SERIF, fontSize: 18, fontWeight: 700, color: "#FFF2D6" }}>{d.short}</span>
                <div style={{ flex: 1, height: 18, background: "rgba(255,255,255,0.08)", borderRadius: 4, overflow: "hidden", position: "relative" }}>
                  <div style={{ position: "absolute", left: `${(barBenchmark / maxYears) * 100}%`, top: 0, bottom: 0, borderLeft: "1.5px dashed rgba(255,220,130,0.65)" }} />
                  <div style={{ width: `${barW}%`, height: "100%", background: hi ? "linear-gradient(90deg, #D9A744, #F7CF6E)" : "linear-gradient(90deg, #B53226, #E55A44)", borderRadius: 4 }} />
                </div>
                <span style={{ width: 62, textAlign: "right", fontFamily: FONT_SANS, fontSize: 15, fontWeight: 700, color: hi ? "#FFE28A" : "#FF9888" }}>
                  {d.years}年
                </span>
              </div>
            );
          })}
          {barFootnote && <div style={{ fontSize: 13, color: "#C8B894", fontFamily: FONT_SANS, marginTop: 4, textAlign: "right" }}>{barFootnote}</div>}
        </div>
      )}
    </div>
  );
};

export const ElevationProfileCard: React.FC<{
  title: string;
  totalKm: number;
  points: { elev: number }[];
  labels: { frac: number; label: string }[];
  progress: number;
  opacity: number;
}> = ({ title, totalKm, points, labels, progress, opacity }) => {
  if (opacity <= 0.01 || points.length < 2) return null;
  const maxE = Math.max(200, Math.ceil((Math.max(...points.map((p) => p.elev)) * 1.15) / 100) * 100);
  const W = 500, H = 132, padL = 42, padR = 16, padT = 22, padB = 28;
  const plotW = W - padL - padR, plotH = H - padT - padB;
  const coords = points.map((p, i) => [
    padL + (i / (points.length - 1)) * plotW,
    padT + plotH - (Math.min(maxE, p.elev) / maxE) * plotH,
  ] as [number, number]);
  const activeIdx = Math.min(coords.length - 1, Math.floor(clamp01(progress) * (coords.length - 1)));
  const drawn = coords.slice(0, activeIdx + 1);
  const lineD = drawn.map((c, i) => `${i === 0 ? "M" : "L"} ${c[0].toFixed(1)} ${c[1].toFixed(1)}`).join(" ");
  const areaD = drawn.length > 1 ? `${lineD} L ${drawn[drawn.length - 1][0].toFixed(1)} ${(padT + plotH).toFixed(1)} L ${padL} ${(padT + plotH).toFixed(1)} Z` : "";
  const curPt = coords[activeIdx];
  const curElev = points[activeIdx]?.elev ?? 0;

  return (
    <div style={{ position: "absolute", left: 52, bottom: 158, width: 536, background: "rgba(15, 18, 24, 0.88)", border: "1px solid rgba(218, 178, 102, 0.52)", borderRadius: 10, padding: "14px 18px 10px", boxShadow: "0 14px 36px rgba(0,0,0,0.55)", opacity }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", marginBottom: 4, gap: 12 }}>
        <span style={{ fontFamily: FONT_SERIF, fontSize: 18, fontWeight: 700, color: "#FFE7A8", whiteSpace: "nowrap" }}>{title}</span>
        <span style={{ fontFamily: FONT_SANS, fontSize: 12.5, color: "#C6B692", whiteSpace: "nowrap" }}>
          Mapzen DEM · {totalKm} km · {Math.round(curElev)} m
        </span>
      </div>
      <svg width={W} height={H}>
        <defs>
          <linearGradient id="elevFill" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="rgba(255,210,104,0.52)" />
            <stop offset="100%" stopColor="rgba(255,210,104,0.04)" />
          </linearGradient>
        </defs>
        {[0, Math.round(maxE / 2), maxE].map((m) => {
          const y = padT + plotH - (m / maxE) * plotH;
          return (
            <g key={m}>
              <line x1={padL} y1={y} x2={W - padR} y2={y} stroke="rgba(255,255,255,0.12)" strokeDasharray="3 4" />
              <text x={padL - 6} y={y + 4} textAnchor="end" fontSize={11} fill="#A69A80" fontFamily={FONT_SANS}>{m}m</text>
            </g>
          );
        })}
        {areaD && <path d={areaD} fill="url(#elevFill)" />}
        {lineD && <path d={lineD} fill="none" stroke="#FFD66B" strokeWidth={2.5} strokeLinejoin="round" />}
        {labels.map((mk) => (
          <text key={mk.label} x={padL + mk.frac * plotW} y={H - 6} textAnchor="middle" fontSize={12} fontWeight={600} fill={progress >= mk.frac ? "#FFF1CC" : "rgba(255,255,255,0.28)"} fontFamily={FONT_SANS}>
            {mk.label}
          </text>
        ))}
        {curPt && <circle cx={curPt[0]} cy={curPt[1]} r={5} fill="#FFF7D6" stroke="#B62D24" strokeWidth={2} />}
      </svg>
    </div>
  );
};

export const ComparisonTableCard: React.FC<{
  title: string;
  rows: { col1: string; col2: string; badge: string; ok?: boolean }[];
  opacity: number;
}> = ({ title, rows, opacity }) => {
  if (opacity <= 0.01) return null;
  return (
    <div style={{ position: "absolute", right: 48, top: 52, width: 440, background: "rgba(15, 18, 24, 0.90)", border: "1.3px solid rgba(224, 184, 102, 0.62)", borderRadius: 12, padding: "18px 22px", boxShadow: "0 20px 52px rgba(0,0,0,0.68)", opacity }}>
      <div style={{ fontFamily: FONT_SERIF, fontSize: 24, fontWeight: 800, color: "#FFE59E", marginBottom: 12 }}>{title}</div>
      {rows.map((r, i) => (
        <div key={i} style={{ display: "flex", justifyContent: "space-between", alignItems: "center", padding: "9px 0", borderTop: "1px solid rgba(255,255,255,0.10)", fontFamily: FONT_SANS, fontSize: 16 }}>
          <span style={{ color: "#E6C782", fontWeight: 700, width: 72 }}>{r.col1}</span>
          <span style={{ color: "#EFE8D8", flex: 1 }}>{r.col2}</span>
          <span style={{ color: r.ok ? "#7EE8A8" : "#FF7462", fontWeight: 800, background: r.ok ? "rgba(76,204,128,0.16)" : "rgba(240,68,52,0.18)", padding: "2px 10px", borderRadius: 5 }}>
            {r.badge}
          </span>
        </div>
      ))}
    </div>
  );
};

export const BigCalligraphyBanner: React.FC<{ text: string; sub: string; opacity: number }> = ({ text, sub, opacity }) => {
  if (opacity <= 0.01) return null;
  return (
    <div style={{ position: "absolute", left: 0, right: 0, top: 155, display: "flex", flexDirection: "column", alignItems: "center", opacity, transform: `scale(${0.95 + 0.05 * opacity})` }}>
      <div style={{ fontFamily: FONT_SERIF, fontSize: 96, fontWeight: 900, letterSpacing: "18px", background: "linear-gradient(180deg, #FFF5C4 0%, #F4C55C 60%, #CA8C2A 100%)", WebkitBackgroundClip: "text", WebkitTextFillColor: "transparent", filter: "drop-shadow(0 6px 20px rgba(0,0,0,0.92))" }}>
        {text}
      </div>
      <div style={{ marginTop: 6, fontFamily: FONT_SANS, fontSize: 22, fontWeight: 600, color: "#FFF4DC", letterSpacing: "4px", textShadow: "0 2px 10px rgba(0,0,0,0.95)" }}>
        {sub}
      </div>
    </div>
  );
};

export const PhotoCard: React.FC<{
  src: string;
  mediaType?: "video" | "photo";
  videoStart?: number;
  startFrame?: number;
  durationInFrames?: number;
  title: string;
  sub: string;
  opacity: number;
  position?: "top-right" | "bottom-right" | "top-left-below";
}> = ({ src, mediaType, videoStart = 0, startFrame = 0, durationInFrames, title, sub, opacity, position = "top-right" }) => {
  const { fps } = useVideoConfig();
  if (opacity <= 0.01) return null;
  const pos: React.CSSProperties =
    position === "top-right" ? { right: 48, top: 56 } : position === "bottom-right" ? { right: 48, bottom: 165 } : { left: 48, top: 155 };
  const mediaStyle: React.CSSProperties = {
    width: "100%",
    height: "100%",
    objectFit: "cover",
    transform: `scale(${1.0 + opacity * 0.04})`,
  };
  return (
    <div style={{ position: "absolute", ...pos, width: 440, background: "rgba(14, 16, 20, 0.92)", border: "1.5px solid rgba(224, 186, 110, 0.62)", borderRadius: 10, overflow: "hidden", boxShadow: "0 20px 52px rgba(0,0,0,0.72)", opacity, transform: `translateY(${(1 - opacity) * 14}px)` }}>
      <div style={{ width: "100%", height: 270, overflow: "hidden" }}>
        {isVideoFile(src, mediaType) ? (
          <Sequence from={startFrame} durationInFrames={Math.max(1, durationInFrames ?? Math.round(fps * 10))} layout="none">
            <Video src={staticFile(src)} muted trimBefore={Math.round(videoStart * fps)} style={mediaStyle} />
          </Sequence>
        ) : (
          <Img src={staticFile(src)} style={mediaStyle} />
        )}
      </div>
      <div style={{ padding: "10px 16px 12px", display: "flex", justifyContent: "space-between", alignItems: "baseline" }}>
        <span style={{ fontFamily: FONT_SERIF, fontSize: 20, fontWeight: 700, color: "#FFF4D8" }}>{title}</span>
        <span style={{ fontFamily: FONT_SANS, fontSize: 13, color: "#C8B894" }}>{sub}</span>
      </div>
    </div>
  );
};

export const FullscreenCutaway: React.FC<{
  src: string;
  mediaType?: "video" | "photo";
  videoStart?: number;
  startFrame?: number;
  durationInFrames?: number;
  caption: string;
  opacity: number;
  progress: number;
}> = ({
  src,
  mediaType,
  videoStart = 0,
  startFrame = 0,
  durationInFrames,
  caption,
  opacity,
  progress,
}) => {
  const { fps } = useVideoConfig();
  if (opacity <= 0.01) return null;
  const mediaStyle: React.CSSProperties = {
    width: "100%",
    height: "100%",
    objectFit: "cover",
    transform: `scale(${1.03 + 0.06 * clamp01(progress)})`,
  };
  return (
    <div style={{ position: "absolute", inset: 0, opacity, overflow: "hidden", pointerEvents: "none" }}>
      {isVideoFile(src, mediaType) ? (
        <Sequence from={startFrame} durationInFrames={Math.max(1, durationInFrames ?? Math.round(fps * 10))} layout="none">
          <Video src={staticFile(src)} muted trimBefore={Math.round(videoStart * fps)} style={mediaStyle} />
        </Sequence>
      ) : (
        <Img src={staticFile(src)} style={mediaStyle} />
      )}
      <div style={{ position: "absolute", inset: 0, background: "linear-gradient(180deg, rgba(8,10,14,0.28) 0%, rgba(8,10,14,0.05) 55%, rgba(8,10,14,0.68) 100%)" }} />
      <div style={{ position: "absolute", right: 28, bottom: 22, fontFamily: FONT_SANS, fontSize: 14, color: "rgba(255,248,232,0.72)", textShadow: "0 1px 4px rgba(0,0,0,0.9)" }}>
        {caption}
      </div>
    </div>
  );
};

export const TimelineScrubber: React.FC<{ visible: boolean; pos: number; label: string; dots: number[] }> = ({
  visible,
  pos,
  label,
  dots,
}) => {
  if (!visible) return null;
  return (
    <div style={{ position: "absolute", left: 260, right: 260, bottom: 102, height: 44 }}>
      <div style={{ position: "absolute", left: 0, right: 0, bottom: 6, height: 1.5, background: "rgba(255,244,218,0.45)" }} />
      <div style={{ position: "absolute", left: 0, width: `${pos * 100}%`, bottom: 6, height: 2, background: "linear-gradient(90deg, rgba(245,200,94,0.4), #FFD66B)" }} />
      {[0, 0.2, 0.4, 0.6, 0.8, 1.0].map((tk) => (
        <div key={tk} style={{ position: "absolute", left: `${tk * 100}%`, bottom: 2, width: 1.5, height: 10, background: "rgba(255,244,218,0.45)" }} />
      ))}
      {dots.map((dp, idx) => (
        <div key={idx} style={{ position: "absolute", left: `${dp * 100}%`, bottom: 3, width: 8, height: 8, marginLeft: -4, borderRadius: "50%", background: "#F5C65C", boxShadow: "0 0 8px rgba(255,210,100,0.8)" }} />
      ))}
      <div style={{ position: "absolute", left: `${pos * 100}%`, bottom: 10, transform: "translateX(-50%)", display: "flex", flexDirection: "column", alignItems: "center" }}>
        <div style={{ fontFamily: FONT_SANS, fontSize: 20, fontWeight: 700, color: "#FFF4D6", whiteSpace: "nowrap", textShadow: "0 2px 8px rgba(0,0,0,0.95)", marginBottom: 4 }}>
          {label}
        </div>
        <div style={{ width: 0, height: 0, borderLeft: "7px solid transparent", borderRight: "7px solid transparent", borderTop: "11px solid #FFD262", filter: "drop-shadow(0 2px 4px rgba(0,0,0,0.8))" }} />
      </div>
    </div>
  );
};

export const SubtitleBar: React.FC<{ text?: string | null }> = ({ text }) => {
  if (!text) return null;
  return (
    <div style={{ position: "absolute", left: 110, right: 110, bottom: 38, textAlign: "center" }}>
      <span
        style={{
          fontFamily: FONT_SANS,
          fontSize: 34,
          fontWeight: 600,
          color: "#FFFFFF",
          letterSpacing: "1px",
          lineHeight: 1.35,
          textShadow: "0 2px 10px rgba(0,0,0,0.95), -2px -2px 0 #0B0D11, 2px -2px 0 #0B0D11, -2px 2px 0 #0B0D11, 2px 2px 0 #0B0D11, 0 0 6px #000",
        }}
      >
        {text}
      </span>
    </div>
  );
};

export const EndingCtaCard: React.FC<{ tagline: string; question: string; prompt: string; opacity: number }> = ({
  tagline,
  question,
  prompt,
  opacity,
}) => {
  if (opacity <= 0.01) return null;
  return (
    <div style={{ position: "absolute", inset: 0, opacity }}>
      <div style={{ position: "absolute", left: 56, top: 52, background: "#A82820", borderRadius: 8, padding: "12px 30px", fontFamily: FONT_SERIF, fontSize: 28, fontWeight: 800, color: "#FFF5E0", letterSpacing: "4px", boxShadow: "0 10px 28px rgba(0,0,0,0.6)" }}>
        {tagline}
      </div>
      <div style={{ position: "absolute", top: 185, left: "50%", transform: `translateX(-50%) scale(${0.95 + 0.05 * opacity})`, width: 780, background: "rgba(14, 17, 22, 0.90)", border: "1.6px solid rgba(226, 186, 108, 0.72)", borderRadius: 14, padding: "36px 48px", textAlign: "center", boxShadow: "0 24px 68px rgba(0,0,0,0.78)" }}>
        <div style={{ fontFamily: FONT_SERIF, fontSize: 50, fontWeight: 800, color: "#FFF3D2", letterSpacing: "3px" }}>{question}</div>
        <div style={{ fontFamily: FONT_SANS, fontSize: 24, color: "#DFCFA8", marginTop: 14, letterSpacing: "1.5px" }}>{prompt}</div>
      </div>
    </div>
  );
};

export const AttributionWatermark: React.FC<{ visible: boolean }> = ({ visible }) => {
  if (!visible) return null;
  return (
    <div style={{ position: "absolute", right: 24, bottom: 10, fontFamily: FONT_SANS, fontSize: 12, color: "rgba(255,248,232,0.52)", textShadow: "0 1px 4px rgba(0,0,0,0.9)" }}>
      底图 真实地形（高程 AWS Terrain / Mapzen） · 卫星 © Esri / EOX Sentinel-2 · 城址、势力与行军为示意
    </div>
  );
};
