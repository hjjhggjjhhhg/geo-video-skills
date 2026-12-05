import React from "react";
import { ProfileData } from "../types";

export interface ProfileCardConfig {
  progress: number;
  opacity: number;
  leftName: string;
  leftElev: string;
  rightName: string;
  rightElev: string;
  midPeakName?: string;
  midPeakElev?: string;
  distanceText: string;
  maxScaleMeters?: number;
}

export const ElevationProfileCard: React.FC<{
  card: ProfileCardConfig;
  data: ProfileData;
}> = ({ card, data }) => {
  const { points } = data;
  if (!points.length || card.opacity <= 0.01) return null;

  const svgW = 590;
  const svgH = 128;
  const padL = 16;
  const padR = 16;
  const padT = 18;
  const padB = 12;
  const plotW = svgW - padL - padR;
  const plotH = svgH - padT - padB;

  const maxElev = Math.max(card.maxScaleMeters ?? 2500, ...points.map((p) => p.elev));
  const count = Math.max(2, Math.floor(card.progress * (points.length - 1)) + 1);
  const coords = points.slice(0, count).map((p, idx) => [
    padL + (idx / (points.length - 1)) * plotW,
    padT + plotH - (Math.max(0, p.elev) / maxElev) * plotH,
  ] as [number, number]);

  const lineD = coords.map(([x, y], i) => `${i === 0 ? "M" : "L"}${x.toFixed(1)},${y.toFixed(1)}`).join(" ");
  const areaD =
    coords.length >= 2
      ? `${lineD} L${coords[coords.length - 1][0].toFixed(1)},${(padT + plotH).toFixed(1)} L${coords[0][0].toFixed(1)},${(padT + plotH).toFixed(1)} Z`
      : "";

  let peakIdx = 0;
  let peakVal = -1;
  points.forEach((p, idx) => {
    if (p.elev > peakVal) {
      peakVal = p.elev;
      peakIdx = idx;
    }
  });
  const peakX = padL + (peakIdx / (points.length - 1)) * plotW;
  const peakY = padT + plotH - (Math.max(0, peakVal) / maxElev) * plotH;
  const showPeak = card.midPeakName && card.progress >= peakIdx / (points.length - 1);
  const lastCoord = coords[coords.length - 1];

  return (
    <div
      style={{
        position: "absolute",
        left: 0,
        right: 0,
        bottom: 64,
        display: "flex",
        justifyContent: "center",
        pointerEvents: "none",
        opacity: card.opacity,
        transform: `translateY(${(1 - card.opacity) * 18}px)`,
      }}
    >
      <div
        style={{
          width: 632,
          padding: "14px 20px",
          borderRadius: 14,
          background: "linear-gradient(180deg, rgba(10,16,26,0.72) 0%, rgba(7,11,18,0.88) 100%)",
          border: "1px solid rgba(242, 201, 107, 0.24)",
          boxShadow: "0 14px 36px rgba(0,0,0,0.52)",
          backdropFilter: "blur(8px)",
        }}
      >
        <svg width={svgW} height={svgH} viewBox={`0 0 ${svgW} ${svgH}`} style={{ display: "block", margin: "0 auto", overflow: "visible" }}>
          <defs>
            <linearGradient id="profFillGrad" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#f3c55f" stopOpacity="0.48" />
              <stop offset="100%" stopColor="#f3c55f" stopOpacity="0.03" />
            </linearGradient>
          </defs>
          <line x1={padL} y1={padT + plotH} x2={padL + plotW} y2={padT + plotH} stroke="rgba(255,255,255,0.16)" strokeWidth={1} />
          <line x1={padL} y1={padT + plotH * 0.5} x2={padL + plotW} y2={padT + plotH * 0.5} stroke="rgba(255,255,255,0.08)" strokeWidth={1} strokeDasharray="4 4" />
          {areaD && <path d={areaD} fill="url(#profFillGrad)" />}
          {lineD && <path d={lineD} fill="none" stroke="#f6cc68" strokeWidth={2.6} strokeLinejoin="round" strokeLinecap="round" />}
          {showPeak && (
            <g>
              <line x1={peakX} y1={peakY} x2={peakX} y2={padT + plotH} stroke="rgba(246,204,104,0.45)" strokeWidth={1} strokeDasharray="3 3" />
              <circle cx={peakX} cy={peakY} r={4} fill="#fff3c4" stroke="#f6cc68" strokeWidth={1.5} />
              <text x={peakX + 8} y={Math.max(12, peakY + 4)} fill="#f8d882" fontSize={13} fontWeight={600}>
                {card.midPeakName} {card.midPeakElev}
              </text>
            </g>
          )}
          {lastCoord && <circle cx={lastCoord[0]} cy={lastCoord[1]} r={4.2} fill="#fff7db" stroke="#f3c55f" strokeWidth={2} />}
        </svg>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", marginTop: 6, padding: "0 14px", color: "#f2ebd8", fontSize: 15, fontWeight: 600 }}>
          <span>{card.leftName} <span style={{ color: "#f6cc68", marginLeft: 4 }}>{card.leftElev}</span></span>
          <span style={{ opacity: card.progress > 0.88 ? 1 : 0.35 }}>{card.rightName} <span style={{ color: "#f6cc68", marginLeft: 4 }}>{card.rightElev}</span></span>
        </div>
        <div style={{ textAlign: "center", marginTop: 5, fontSize: 13, color: "rgba(220, 226, 236, 0.72)", letterSpacing: "0.04em" }}>
          {card.distanceText}
        </div>
      </div>
    </div>
  );
};
