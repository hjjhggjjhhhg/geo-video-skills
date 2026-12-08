import React from "react";
import { Img, staticFile } from "remotion";
import {
  buildPolyPath,
  buildSmoothSvgPath,
  clamp01,
  computeBasemapStyle,
  evaluateCurvedArrow,
  LayerBounds,
  polylineLength,
  projectPoint,
  SCREEN_H,
  SCREEN_W,
  type CameraState,
} from "../geo/projection";

// 仅使用免费可商用简体中文字体（SIL OFL 1.1：思源宋体/思源黑体/Noto CJK SC/霞鹜文楷），禁止商用版权系统字体
export const FONT_SERIF = '"Noto Serif CJK SC", "Source Han Serif SC", "Source Han Serif CN", "Noto Serif SC", "LXGW WenKai", serif';
export const FONT_SANS = '"Noto Sans CJK SC", "Source Han Sans SC", "Source Han Sans CN", "Noto Sans SC", "WenQuanYi Micro Hei", sans-serif';

export function projList(pts: [number, number][], cam: CameraState): [number, number][] {
  return pts.map(([lon, lat]) => projectPoint(lon, lat, cam));
}

export function centroid(pts: [number, number][]): [number, number] {
  let sx = 0;
  let sy = 0;
  for (const [x, y] of pts) {
    sx += x;
    sy += y;
  }
  return [sx / Math.max(1, pts.length), sy / Math.max(1, pts.length)];
}

/**
 * Full-bleed 3-tier Mercator basemap stack (macro -> regional -> city).
 * NEVER fades out wider parent layers underneath child layers, and feathers child layers on all 4 edges
 * so there are ZERO black margins and ZERO hard rectangle seams at any zoom level.
 */
export const MultiLayerBasemap: React.FC<{
  bounds: Record<"macro" | "regional" | "city", LayerBounds>;
  cam: CameraState;
  children?: React.ReactNode;
}> = ({ bounds, cam, children }) => {
  const regTerrainBlend = clamp01((cam.zoom - 7.3) / 0.9);
  const cityTerrainBlend = clamp01((cam.zoom - 10.6) / 0.8);
  const citySatBlend = clamp01((cam.zoom - 10.6) / 0.8);

  const macroTerrainOp = cam.terrainOpacity;
  const regTerrainOp = cam.terrainOpacity * regTerrainBlend;
  const cityTerrainOp = cam.terrainOpacity * cityTerrainBlend;
  const regSatOp = cam.satOpacity;
  const citySatOp = cam.satOpacity * citySatBlend;

  const featherStyle: React.CSSProperties = {
    WebkitMaskImage:
      "linear-gradient(to right, transparent 0%, black 4%, black 96%, transparent 100%), linear-gradient(to bottom, transparent 0%, black 4%, black 96%, transparent 100%)",
    WebkitMaskComposite: "source-in",
    maskImage:
      "linear-gradient(to right, transparent 0%, black 4%, black 96%, transparent 100%), linear-gradient(to bottom, transparent 0%, black 4%, black 96%, transparent 100%)",
    maskComposite: "intersect",
  };

  return (
    <div
      style={{
        position: "absolute",
        inset: 0,
        overflow: "hidden",
        backgroundColor: "#14181E",
        filter: cam.desaturate ? `saturate(${1 - cam.desaturate * 0.78})` : undefined,
      }}
    >
      {macroTerrainOp > 0.01 && (
        <Img src={staticFile("maps/macro_terrain.jpg")} style={computeBasemapStyle(bounds.macro, cam, macroTerrainOp)} />
      )}
      {regTerrainOp > 0.01 && (
        <Img
          src={staticFile("maps/regional_terrain.jpg")}
          style={{ ...computeBasemapStyle(bounds.regional, cam, regTerrainOp), ...featherStyle }}
        />
      )}
      {cityTerrainOp > 0.01 && (
        <Img
          src={staticFile("maps/city_terrain.jpg")}
          style={{ ...computeBasemapStyle(bounds.city, cam, cityTerrainOp), ...featherStyle }}
        />
      )}
      {regSatOp > 0.01 && (
        <Img src={staticFile("maps/regional_satellite.jpg")} style={computeBasemapStyle(bounds.regional, cam, regSatOp)} />
      )}
      {citySatOp > 0.01 && (
        <Img
          src={staticFile("maps/city_satellite.jpg")}
          style={{ ...computeBasemapStyle(bounds.city, cam, citySatOp), ...featherStyle }}
        />
      )}
      <div
        style={{
          position: "absolute",
          inset: 0,
          background: `radial-gradient(ellipse at 50% 48%, rgba(10,14,18,${cam.dim * 0.55}) 25%, rgba(8,10,14,${Math.min(0.82, cam.dim + 0.24)}) 100%)`,
          pointerEvents: "none",
        }}
      />
      <svg
        width={SCREEN_W}
        height={SCREEN_H}
        viewBox={`0 0 ${SCREEN_W} ${SCREEN_H}`}
        style={{ position: "absolute", inset: 0, pointerEvents: "none" }}
      >
        <MapSvgDefs />
        {children}
      </svg>
    </div>
  );
};

export const MapSvgDefs: React.FC = () => (
  <defs>
    <filter id="riverGlow" x="-25%" y="-25%" width="150%" height="150%">
      <feGaussianBlur stdDeviation="5.5" />
    </filter>
    <filter id="softBlur" x="-40%" y="-40%" width="180%" height="180%">
      <feGaussianBlur stdDeviation="10" />
    </filter>
    <pattern id="bufferHatch" width="16" height="16" patternUnits="userSpaceOnUse" patternTransform="rotate(38)">
      <line x1="0" y1="0" x2="0" y2="16" stroke="rgba(235,96,62,0.28)" strokeWidth="3" />
    </pattern>
  </defs>
);

/** Dynamic SVG cartographic lat/lon graticule auto-adapting to camera zoom */
export const GraticuleLayer: React.FC<{ cam: CameraState; opacity?: number }> = ({ cam, opacity = 0.14 }) => {
  const gridStep = cam.zoom < 7.5 ? 2.0 : cam.zoom < 10.2 ? 0.5 : 0.1;
  const lonSpan = (360 / Math.pow(2, cam.zoom)) * (SCREEN_W / 256);
  const latSpan = lonSpan * (SCREEN_H / SCREEN_W) * 0.85;
  const lonStart = Math.floor((cam.lon - lonSpan * 0.6) / gridStep) * gridStep;
  const lonEnd = Math.ceil((cam.lon + lonSpan * 0.6) / gridStep) * gridStep;
  const latStart = Math.floor((cam.lat - latSpan * 0.6) / gridStep) * gridStep;
  const latEnd = Math.ceil((cam.lat + latSpan * 0.6) / gridStep) * gridStep;

  const lons: number[] = [];
  for (let lon = lonStart; lon <= lonEnd + 1e-6; lon += gridStep) lons.push(Number(lon.toFixed(3)));
  const lats: number[] = [];
  for (let lat = latStart; lat <= latEnd + 1e-6; lat += gridStep) lats.push(Number(lat.toFixed(3)));

  return (
    <g opacity={opacity}>
      {lons.map((lon) => {
        const [x] = projectPoint(lon, cam.lat, cam);
        if (x < 0 || x > SCREEN_W) return null;
        return (
          <g key={`glon-${lon}`}>
            <line x1={x} y1={0} x2={x} y2={SCREEN_H} stroke="#FFF2D6" strokeWidth={0.8} strokeDasharray="4 8" />
            <text x={x + 5} y={SCREEN_H - 14} fontSize={11} fill="#FFF2D6" fontFamily={FONT_SANS}>
              {lon.toFixed(gridStep < 1 ? 1 : 0)}°E
            </text>
          </g>
        );
      })}
      {lats.map((lat) => {
        const [, y] = projectPoint(cam.lon, lat, cam);
        if (y < 0 || y > SCREEN_H) return null;
        return (
          <g key={`glat-${lat}`}>
            <line x1={0} y1={y} x2={SCREEN_W} y2={y} stroke="#FFF2D6" strokeWidth={0.8} strokeDasharray="4 8" />
            <text x={14} y={y - 5} fontSize={11} fill="#FFF2D6" fontFamily={FONT_SANS}>
              {lat.toFixed(gridStep < 1 ? 1 : 0)}°N
            </text>
          </g>
        );
      })}
    </g>
  );
};

export const FlowingRiver: React.FC<{
  pts: [number, number][];
  progress: number;
  opacity: number;
  width: number;
  t: number;
  label?: string;
  labelIdx?: number;
}> = ({ pts, progress, opacity, width, t, label, labelIdx }) => {
  if (opacity <= 0.01 || progress <= 0.01 || pts.length < 2) return null;
  const d = buildSmoothSvgPath(pts, false);
  const len = polylineLength(pts, false);
  const dashOffset = len * (1 - clamp01(progress));
  const lPt = label && labelIdx !== undefined && pts[labelIdx] ? pts[labelIdx] : pts[Math.floor(pts.length * 0.5)];

  return (
    <g opacity={opacity}>
      <path d={d} fill="none" stroke="rgba(56,188,255,0.48)" strokeWidth={width * 3.4} strokeLinecap="round" strokeDasharray={len} strokeDashoffset={dashOffset} filter="url(#riverGlow)" />
      <path d={d} fill="none" stroke="#5BD6FF" strokeWidth={width} strokeLinecap="round" strokeDasharray={len} strokeDashoffset={dashOffset} />
      <path d={d} fill="none" stroke="#D8F8FF" strokeWidth={Math.max(1.2, width * 0.34)} strokeLinecap="round" strokeDasharray={len} strokeDashoffset={dashOffset} />
      {progress > 0.85 && (
        <path
          d={d}
          fill="none"
          stroke="rgba(255,255,255,0.72)"
          strokeWidth={Math.max(1.2, width * 0.36)}
          strokeLinecap="round"
          strokeDasharray={`10 ${Math.max(36, width * 10)}`}
          strokeDashoffset={-t * 48}
          opacity={0.75}
        />
      )}
      {label && progress > 0.55 && lPt && (
        <text x={lPt[0]} y={lPt[1] - 14} textAnchor="middle" fontFamily={FONT_SERIF} fontSize={24} fontWeight={700} fill="#E2F7FF" stroke="#0A141E" strokeWidth={5.5} paintOrder="stroke" letterSpacing="3px">
          {label}
        </text>
      )}
    </g>
  );
};

export const AnimatedWall: React.FC<{
  pts: [number, number][];
  progress: number;
  opacity: number;
  tone: "red" | "gold" | "amber" | "cyan";
  label?: string;
  sub?: string;
  pulse?: boolean;
  t: number;
  strokeWidth?: number;
}> = ({ pts, progress, opacity, tone, label, sub, pulse = false, t, strokeWidth = 3.2 }) => {
  if (opacity <= 0.01 || progress <= 0.01 || pts.length < 3) return null;
  const d = buildPolyPath(pts, true);
  const len = polylineLength(pts, true);
  const dashOffset = len * (1 - clamp01(progress));
  const [cx, cy] = centroid(pts);

  const pal = {
    red: { fill: "rgba(225,58,42,0.28)", stroke: "#FF5240", glow: "rgba(255,68,48,0.65)", text: "#FFE4DA" },
    gold: { fill: "rgba(244,196,78,0.18)", stroke: "#FFD262", glow: "rgba(255,204,78,0.65)", text: "#FFF3CC" },
    amber: { fill: "rgba(245,140,48,0.24)", stroke: "#FF9F45", glow: "rgba(255,152,58,0.65)", text: "#FFEDD6" },
    cyan: { fill: "rgba(68,195,245,0.22)", stroke: "#6BE6FF", glow: "rgba(75,212,255,0.65)", text: "#E6FAFF" },
  }[tone];

  const fillAlpha = clamp01((progress - 0.25) / 0.75) * (pulse ? 0.75 + 0.25 * Math.sin(t * 4.0) : 1);

  return (
    <g opacity={opacity}>
      <path d={d} fill={pal.fill} opacity={fillAlpha} stroke="none" />
      <path d={d} fill="none" stroke={pal.glow} strokeWidth={strokeWidth * 3.0} strokeLinejoin="round" strokeDasharray={len} strokeDashoffset={dashOffset} filter="url(#riverGlow)" />
      <path d={d} fill="none" stroke={pal.stroke} strokeWidth={strokeWidth} strokeLinejoin="round" strokeDasharray={len} strokeDashoffset={dashOffset} />
      {label && progress > 0.35 && (
        <g opacity={clamp01((progress - 0.35) / 0.3)}>
          <text x={cx} y={cy - (sub ? 6 : 0)} textAnchor="middle" fontFamily={FONT_SERIF} fontSize={24} fontWeight={700} fill={pal.text} stroke="#0C0F14" strokeWidth={5.5} paintOrder="stroke" letterSpacing="1.5px">
            {label}
          </text>
          {sub && (
            <text x={cx} y={cy + 18} textAnchor="middle" fontFamily={FONT_SANS} fontSize={14} fill="#E7D8B6" stroke="#0C0F14" strokeWidth={3.5} paintOrder="stroke">
              {sub}
            </text>
          )}
        </g>
      )}
    </g>
  );
};

export const CampaignArrow: React.FC<{
  from: [number, number];
  to: [number, number];
  bend: number;
  progress: number;
  opacity: number;
  tone: "gold" | "red" | "cyan";
  width?: number;
  dashed?: boolean;
  label?: string;
  labelOffset?: [number, number];
}> = ({ from, to, bend, progress, opacity, tone, width = 5, dashed = false, label, labelOffset = [0, -14] }) => {
  if (opacity <= 0.01 || progress <= 0.02) return null;
  const { path, tip, angleDeg } = evaluateCurvedArrow(from, to, bend, progress, 42);
  const palette = {
    gold: { glow: "rgba(255,198,74,0.65)", stroke: "#FFD36E", head: "#FFE59E" },
    red: { glow: "rgba(240,56,42,0.7)", stroke: "#FF5242", head: "#FF8578" },
    cyan: { glow: "rgba(56,214,255,0.65)", stroke: "#6BE6FF", head: "#C8F7FF" },
  }[tone];
  const mid = evaluateCurvedArrow(from, to, bend, Math.min(0.52, progress * 0.6), 12).tip;

  return (
    <g opacity={opacity}>
      <path d={path} fill="none" stroke={palette.glow} strokeWidth={width * 3.1} strokeLinecap="round" filter="url(#riverGlow)" />
      <path d={path} fill="none" stroke={palette.stroke} strokeWidth={width} strokeLinecap="round" strokeDasharray={dashed ? "14 10" : undefined} />
      <g transform={`translate(${tip[0]}, ${tip[1]}) rotate(${angleDeg})`}>
        <polygon points="14,0 -10,-9 -5,0 -10,9" fill={palette.head} stroke="#111317" strokeWidth={1.2} />
      </g>
      {label && progress > 0.45 && (
        <text x={mid[0] + labelOffset[0]} y={mid[1] + labelOffset[1]} textAnchor="middle" fontFamily={FONT_SANS} fontSize={18} fontWeight={700} fill="#FFF8E8" stroke="#0C0F14" strokeWidth={4.5} paintOrder="stroke" opacity={clamp01((progress - 0.45) / 0.25)}>
          {label}
        </text>
      )}
    </g>
  );
};

export const FactionNode: React.FC<{
  x: number;
  y: number;
  label: string;
  sub?: string;
  tone: "red" | "cyan" | "gold";
  opacity: number;
  t: number;
}> = ({ x, y, label, sub, tone, opacity, t }) => {
  if (opacity <= 0.01) return null;
  const pulse = 1 + 0.22 * Math.sin(t * 4.5);
  const colors = {
    red: { core: "#FF5A45", glow: "rgba(255,72,52,0.55)", ring: "rgba(255,95,75,0.45)" },
    cyan: { core: "#4BE2FF", glow: "rgba(65,220,255,0.55)", ring: "rgba(90,230,255,0.45)" },
    gold: { core: "#FFD166", glow: "rgba(255,205,90,0.55)", ring: "rgba(255,215,110,0.45)" },
  }[tone];

  return (
    <g opacity={opacity}>
      <circle cx={x} cy={y} r={34 * pulse} fill={colors.glow} filter="url(#softBlur)" />
      <circle cx={x} cy={y} r={22 * pulse} fill="none" stroke={colors.ring} strokeWidth={2} />
      <circle cx={x} cy={y} r={10} fill={colors.core} stroke="#FFFDF5" strokeWidth={2} />
      <text x={x} y={y - 24} textAnchor="middle" fontFamily={FONT_SERIF} fontSize={24} fontWeight={700} fill="#FFFFFF" stroke="#0A0D10" strokeWidth={5} paintOrder="stroke">
        {label}
      </text>
      {sub && (
        <text x={x} y={y + 34} textAnchor="middle" fontFamily={FONT_SANS} fontSize={16} fontWeight={600} fill="#F5E7C8" stroke="#0A0D10" strokeWidth={4} paintOrder="stroke">
          {sub}
        </text>
      )}
    </g>
  );
};

export const MapPin: React.FC<{
  x: number;
  y: number;
  label: string;
  sub?: string;
  opacity: number;
  color?: string;
  dotColor?: string;
  size?: number;
  stem?: number;
  align?: "top" | "bottom" | "left" | "right";
}> = ({ x, y, label, sub, opacity, color = "#FFF8E7", dotColor = "#F5CB69", size = 24, stem = 28, align = "top" }) => {
  if (opacity <= 0.01 || x < -200 || x > SCREEN_W + 200 || y < -200 || y > SCREEN_H + 200) return null;
  const dy = align === "top" ? -stem : align === "bottom" ? stem : 0;
  const dx = align === "left" ? -stem : align === "right" ? stem : 0;
  const tx = x + dx;
  const ty = y + dy;
  const anchor = align === "left" ? "end" : align === "right" ? "start" : "middle";

  return (
    <g opacity={opacity}>
      {stem > 0 && (
        <line x1={x} y1={y} x2={tx} y2={ty + (align === "top" ? 6 : align === "bottom" ? -16 : 0)} stroke="rgba(255,244,214,0.82)" strokeWidth={1.6} />
      )}
      <circle cx={x} cy={y} r={5.5} fill={dotColor} stroke="#14161A" strokeWidth={2} />
      <text x={tx} y={ty} textAnchor={anchor} fontFamily={FONT_SERIF} fontSize={size} fontWeight={700} fill={color} stroke="#0D1014" strokeWidth={5.5} paintOrder="stroke" letterSpacing="1.5px">
        {label}
      </text>
      {sub && (
        <text x={tx} y={ty + (align === "top" ? 20 : 22)} textAnchor={anchor} fontFamily={FONT_SANS} fontSize={14} fontWeight={500} fill="#E4D6B5" stroke="#0D1014" strokeWidth={3.5} paintOrder="stroke">
          {sub}
        </text>
      )}
    </g>
  );
};

export const DistanceCaliper: React.FC<{
  from: [number, number];
  to: [number, number];
  progress: number;
  opacity: number;
  label: string;
  labelOffset?: [number, number];
}> = ({ from, to, progress, opacity, label, labelOffset = [88, 0] }) => {
  if (opacity <= 0.01 || progress <= 0.05) return null;
  const end: [number, number] = [
    from[0] + (to[0] - from[0]) * clamp01(progress),
    from[1] + (to[1] - from[1]) * clamp01(progress),
  ];
  return (
    <g opacity={opacity}>
      <line x1={from[0]} y1={from[1]} x2={end[0]} y2={end[1]} stroke="#FFD56B" strokeWidth={3} strokeDasharray="8 6" />
      <circle cx={from[0]} cy={from[1]} r={5} fill="#FFD56B" />
      <circle cx={end[0]} cy={end[1]} r={5} fill="#FFD56B" />
      {progress > 0.6 && (
        <g transform={`translate(${(from[0] + to[0]) * 0.5 + labelOffset[0]}, ${(from[1] + to[1]) * 0.5 + labelOffset[1]})`}>
          <rect x={-100} y={-18} width={200} height={36} rx={6} fill="rgba(16,18,24,0.88)" stroke="#E3B962" strokeWidth={1.3} />
          <text x={0} y={7} textAnchor="middle" fontFamily={FONT_SANS} fontSize={18} fontWeight={700} fill="#FFE29B">
            {label}
          </text>
        </g>
      )}
    </g>
  );
};

export const HatchedZone: React.FC<{
  pts: [number, number][];
  opacity: number;
  label?: string;
}> = ({ pts, opacity, label }) => {
  if (opacity <= 0.01 || pts.length < 3) return null;
  const [cx, cy] = centroid(pts);
  return (
    <g opacity={opacity}>
      <path d={buildPolyPath(pts, true)} fill="url(#bufferHatch)" stroke="rgba(255,112,72,0.75)" strokeWidth={2.4} strokeDasharray="10 6" />
      {label && (
        <text x={cx} y={cy} textAnchor="middle" fontFamily={FONT_SERIF} fontSize={32} fontWeight={700} fill="#FFE0B2" stroke="#140D0B" strokeWidth={6} paintOrder="stroke" letterSpacing="6px">
          {label}
        </text>
      )}
    </g>
  );
};

export const RailPulseLine: React.FC<{
  pts: [number, number][];
  progress: number;
  opacity: number;
  t: number;
}> = ({ pts, progress, opacity, t }) => {
  if (opacity <= 0.01 || progress <= 0.01 || pts.length < 2) return null;
  const d = buildSmoothSvgPath(pts, false);
  const len = polylineLength(pts, false);
  return (
    <g opacity={opacity}>
      <path d={d} fill="none" stroke="rgba(255,212,102,0.45)" strokeWidth={9} filter="url(#riverGlow)" strokeDasharray={len} strokeDashoffset={len * (1 - clamp01(progress))} />
      <path d={d} fill="none" stroke="#FFD670" strokeWidth={3.4} strokeDasharray="10 6" />
      {progress > 0.7 && (
        <path d={d} fill="none" stroke="#FFFFFF" strokeWidth={4} strokeLinecap="round" strokeDasharray="18 140" strokeDashoffset={-t * 110} opacity={0.9} />
      )}
    </g>
  );
};
