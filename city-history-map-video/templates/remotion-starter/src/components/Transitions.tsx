import React from "react";
import { Img, staticFile } from "remotion";
import { clamp01, easeInOutCubic, easeOutCubic, SCREEN_H, SCREEN_W } from "../geo/projection";
import { FONT_SANS, FONT_SERIF } from "./MapPrimitives";

/**
 * 1) 开场：各个城市文字左右滚动开局效果 -> 急速定格「开封」-> 走完直接蒙版展开进入真实地图！
 */
export const CityMarqueeIntro: React.FC<{
  t: number;
  endSec: number;
  bgImage: string;
  targetCity: string;
  partBadge: string;
  subHook: string;
  rows: { text: string; dir: 1 | -1; speed: number }[];
}> = ({ t, endSec, bgImage, targetCity, partBadge, subHook, rows }) => {
  // Mask wipe opens the live map cleanly during the last 0.65s of the intro!
  const wipeDur = 0.65;
  const wipeStart = Math.max(0.8, endSec - wipeDur);
  if (t >= endSec + 0.05) return null;

  const wipeProg = t <= wipeStart ? 0 : easeInOutCubic((t - wipeStart) / wipeDur);
  // Iris / vertical split-curtain mask opening directly onto the live map!
  const splitHalf = wipeProg * 56; // opens 0% -> 56% from center outward
  const lockTime = Math.max(1.2, wipeStart - 1.35);
  const lockProg = clamp01((t - lockTime) / 0.45);
  const slam = easeOutCubic(lockProg);

  const rowYs = [130, 295, 500, 725, 895];

  return (
    <div
      style={{
        position: "absolute",
        inset: 0,
        overflow: "hidden",
        pointerEvents: "none",
        // Real CSS clip-path mask transition tearing open horizontally from center to reveal the live map!
        clipPath:
          wipeProg > 0.001
            ? `polygon(0% 0%, ${50 - splitHalf}% 0%, ${50 - splitHalf}% 100%, 0% 100%, 0% 0%, 100% 0%, 100% 100%, ${50 + splitHalf}% 100%, ${50 + splitHalf}% 0%, 100% 0%)`
            : undefined,
      }}
    >
      {/* Subtle atmospheric dark backdrop behind kinetic typography */}
      <Img
        src={staticFile(bgImage)}
        style={{
          position: "absolute",
          inset: 0,
          width: "100%",
          height: "100%",
          objectFit: "cover",
          transform: `scale(${1.06 - t * 0.01})`,
          filter: "brightness(0.28) saturate(0.75) blur(2px)",
        }}
      />
      <div
        style={{
          position: "absolute",
          inset: 0,
          background:
            "radial-gradient(ellipse at 50% 50%, rgba(12,15,22,0.52) 0%, rgba(7,9,13,0.92) 78%)",
        }}
      />

      {/* 5 Alternating Left/Right Kinetic Scrolling City Typography Ribbons */}
      {rows.map((row, idx) => {
        const isCenter = idx === 2;
        const baseSpeed = row.speed;
        // Center row decelerates sharply right into the targetCity lock; outer rows keep gliding & dim gently
        const shiftPx = isCenter
          ? row.dir * (Math.min(t, lockTime) * baseSpeed + Math.max(0, t - lockTime) * 45)
          : row.dir * (t * baseSpeed);
        const dimOthers = isCenter ? 1 - slam * 0.88 : 1 - slam * 0.58;
        const repeated = `${row.text}   ${row.text}   ${row.text}`;

        return (
          <div
            key={idx}
            style={{
              position: "absolute",
              left: -900,
              right: -900,
              top: rowYs[idx] - 58,
              whiteSpace: "nowrap",
              textAlign: "center",
              fontFamily: FONT_SERIF,
              fontSize: isCenter ? 116 : idx % 2 === 0 ? 78 : 88,
              fontWeight: 900,
              letterSpacing: "18px",
              color: idx % 2 === 0 ? "rgba(246, 224, 174, 0.28)" : "rgba(255, 245, 220, 0.16)",
              WebkitTextStroke: isCenter ? "1.5px rgba(245,200,94,0.42)" : "1px rgba(245,200,94,0.16)",
              transform: `translate3d(${shiftPx.toFixed(1)}px, 0, 0)`,
              opacity: Math.max(0.06, dimOthers),
            }}
          >
            {repeated}
          </div>
        );
      })}

      {/* Center Lock-In Focal Slam: 「开封」 + Crimson Seal Badge */}
      {lockProg > 0.01 && (
        <div
          style={{
            position: "absolute",
            inset: 0,
            display: "flex",
            flexDirection: "column",
            alignItems: "center",
            justifyContent: "center",
            opacity: slam,
            transform: `scale(${1.24 - 0.24 * slam})`,
          }}
        >
          <div
            style={{
              background: "linear-gradient(135deg, #BA3025 0%, #8C1D16 100%)",
              border: "1.2px solid rgba(255,222,164,0.58)",
              borderRadius: 8,
              padding: "8px 26px",
              fontFamily: FONT_SANS,
              fontSize: 22,
              fontWeight: 700,
              color: "#FFF4DC",
              letterSpacing: "5px",
              boxShadow: "0 10px 28px rgba(0,0,0,0.65)",
              marginBottom: 14,
            }}
          >
            {partBadge}
          </div>
          <div
            style={{
              fontFamily: FONT_SERIF,
              fontSize: 186,
              fontWeight: 900,
              lineHeight: 1.02,
              letterSpacing: "26px",
              paddingLeft: "26px",
              background: "linear-gradient(180deg, #FFF7C8 0%, #F7CB63 52%, #C98924 100%)",
              WebkitBackgroundClip: "text",
              WebkitTextFillColor: "transparent",
              filter: "drop-shadow(0 12px 34px rgba(0,0,0,0.95))",
            }}
          >
            {targetCity}
          </div>
          <div
            style={{
              marginTop: 14,
              fontFamily: FONT_SANS,
              fontSize: 28,
              fontWeight: 600,
              color: "#F6EBD2",
              letterSpacing: "4px",
              textShadow: "0 3px 16px rgba(0,0,0,0.95)",
            }}
          >
            {subHook}
          </div>
        </div>
      )}

      {/* Leading golden split-edge blades during the mask wipe open */}
      {wipeProg > 0.01 && wipeProg < 0.99 && (
        <>
          <div
            style={{
              position: "absolute",
              top: 0,
              bottom: 0,
              left: `${50 - splitHalf}%`,
              width: 5,
              background: "linear-gradient(180deg, #FFE8A3, #F5C356, #FFE8A3)",
              boxShadow: "0 0 24px rgba(255,205,90,0.95)",
            }}
          />
          <div
            style={{
              position: "absolute",
              top: 0,
              bottom: 0,
              left: `${50 + splitHalf}%`,
              width: 5,
              background: "linear-gradient(180deg, #FFE8A3, #F5C356, #FFE8A3)",
              boxShadow: "0 0 24px rgba(255,205,90,0.95)",
            }}
          />
        </>
      )}
    </div>
  );
};

/**
 * 2) 转场一：不透明叠化转场（CrossDissolveTransition）
 * Smooth cinema opacity dissolve with a deliberate mid-hold plateau (~1.1s readable title hold!)
 */
export const CrossDissolveTransition: React.FC<{
  t: number;
  centerSec: number;
  duration?: number;
  tone?: "gold" | "somber";
  label?: string;
}> = ({ t, centerSec, duration = 1.85, tone = "gold", label }) => {
  const start = centerSec - duration * 0.5;
  const end = centerSec + duration * 0.5;
  if (t < start || t > end) return null;

  const elapsed = t - start;
  const fadeInDur = Math.min(0.36, duration * 0.22);
  const fadeOutDur = Math.min(0.40, duration * 0.24);
  let alpha = 1;
  if (elapsed < fadeInDur) alpha = easeOutCubic(elapsed / fadeInDur);
  else if (elapsed > duration - fadeOutDur) alpha = easeOutCubic((duration - elapsed) / fadeOutDur);

  const u = clamp01(elapsed / duration);
  const bg =
    tone === "somber"
      ? `radial-gradient(ellipse at 50% 50%, rgba(16,20,28,${alpha * 0.90}) 0%, rgba(6,8,12,${alpha * 0.97}) 100%)`
      : `radial-gradient(ellipse at 50% 50%, rgba(56,43,24,${alpha * 0.84}) 0%, rgba(10,12,16,${alpha * 0.96}) 100%)`;

  return (
    <div
      style={{
        position: "absolute",
        inset: 0,
        background: bg,
        pointerEvents: "none",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
      }}
    >
      {label && alpha > 0.08 && (
        <div
          style={{
            fontFamily: FONT_SERIF,
            fontSize: 60,
            fontWeight: 800,
            letterSpacing: "16px",
            paddingLeft: "16px",
            color: tone === "somber" ? "#E6EEF7" : "#FFE7A8",
            opacity: alpha,
            transform: `scale(${0.96 + 0.06 * u})`,
            textShadow: "0 6px 26px rgba(0,0,0,0.9)",
          }}
        >
          {label}
        </div>
      )}
    </div>
  );
};

/**
 * 3) 转场二：蒙版转场（MaskWipeTransition）
 * Sweeping diagonal parchment-lacquer mask curtain with a glowing burnished-gold edge
 * and a deliberate mid-hold plateau (~0.9s) so the chapter title reads cleanly!
 */
export const MaskWipeTransition: React.FC<{
  t: number;
  centerSec: number;
  duration?: number;
  direction?: "ltr" | "rtl";
  label?: string;
}> = ({ t, centerSec, duration = 1.65, direction = "ltr", label }) => {
  const start = centerSec - duration * 0.5;
  const end = centerSec + duration * 0.5;
  if (t < start || t > end) return null;

  const u = clamp01((t - start) / duration);
  const inEnd = 0.24;
  const outStart = 0.76;
  const slant = 9;

  // Sweep full curtain in (0..0.24), hold full-screen centered plateau (0.24..0.76), sweep out (0.76..1.0)
  let x0 = 0;
  let x1 = 112;
  let seamX = 112;
  if (u < inEnd) {
    const p = easeInOutCubic(u / inEnd);
    if (direction === "ltr") {
      x0 = 0;
      x1 = p * 114;
      seamX = x1;
    } else {
      x0 = 100 - p * 114;
      x1 = 112;
      seamX = x0;
    }
  } else if (u > outStart) {
    const p = easeInOutCubic((u - outStart) / (1 - outStart));
    if (direction === "ltr") {
      x0 = p * 114;
      x1 = 114;
      seamX = x0;
    } else {
      x0 = -12;
      x1 = 100 - p * 114 + 12;
      seamX = x1;
    }
  } else {
    x0 = -12;
    x1 = 114;
    seamX = -999;
  }

  const labelAlpha =
    u < inEnd
      ? clamp01((u - 0.10) / 0.14)
      : u > outStart
        ? clamp01((1 - u - 0.08) / 0.16)
        : 1;

  return (
    <div style={{ position: "absolute", inset: 0, overflow: "hidden", pointerEvents: "none" }}>
      <div
        style={{
          position: "absolute",
          inset: 0,
          background: "linear-gradient(125deg, #0E1118 0%, #1B1610 52%, #0C0F15 100%)",
          clipPath: `polygon(${x0}% 0%, ${x1}% 0%, ${x1 - slant}% 100%, ${x0 - slant}% 100%)`,
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
        }}
      >
        {label && (
          <div
            style={{
              fontFamily: FONT_SERIF,
              fontSize: 66,
              fontWeight: 900,
              letterSpacing: "18px",
              paddingLeft: "18px",
              color: "#FFE59E",
              opacity: labelAlpha,
              transform: `scale(${0.96 + 0.05 * u})`,
              textShadow: "0 6px 24px rgba(0,0,0,0.88)",
            }}
          >
            {label}
          </div>
        )}
      </div>
      {/* Glowing golden mask seam along sweeping edge */}
      {seamX > -20 && seamX < 120 && (
        <svg width={SCREEN_W} height={SCREEN_H} style={{ position: "absolute", inset: 0 }}>
          <line
            x1={(seamX / 100) * SCREEN_W}
            y1={0}
            x2={((seamX - slant) / 100) * SCREEN_W}
            y2={SCREEN_H}
            stroke="#FFD66B"
            strokeWidth={5}
            opacity={0.94}
          />
        </svg>
      )}
    </div>
  );
};

/**
 * 4) 转场三：画中画遮挡物转场（ForegroundOccluderTransition）
 * A full-height golden-bordered real landmark documentary panel whips in, pauses smoothly
 * on center (~0.95s plateau with slow parallax drift so the title & photo read vividly!), then exits cleanly.
 */
export const ForegroundOccluderTransition: React.FC<{
  t: number;
  centerSec: number;
  duration?: number;
  imageSrc: string;
  tag: string;
  direction?: "rtl" | "ltr";
}> = ({ t, centerSec, duration = 1.75, imageSrc, tag, direction = "rtl" }) => {
  const start = centerSec - duration * 0.5;
  const end = centerSec + duration * 0.5;
  if (t < start || t > end) return null;

  const u = clamp01((t - start) / duration);
  const inEnd = 0.24;
  const outStart = 0.76;
  const panelW = 1280;
  const centerX = (SCREEN_W - panelW) * 0.5;
  const offRight = SCREEN_W + 160;
  const offLeft = -panelW - 160;
  const xEnter = direction === "rtl" ? offRight : offLeft;
  const xExit = direction === "rtl" ? offLeft : offRight;

  // Enter smoothly -> slow cinematic drift plateau across center -> whip out opposite side
  const driftPx = direction === "rtl" ? -42 : 42;
  let x = centerX;
  let dimAlpha = 0.68;
  if (u < inEnd) {
    const p = easeOutCubic(u / inEnd);
    x = xEnter + (centerX - driftPx * 0.5 - xEnter) * p;
    dimAlpha = p * 0.68;
  } else if (u > outStart) {
    const p = easeInOutCubic((u - outStart) / (1 - outStart));
    x = centerX + driftPx * 0.5 + (xExit - (centerX + driftPx * 0.5)) * p;
    dimAlpha = (1 - p) * 0.68;
  } else {
    const holdU = (u - inEnd) / (outStart - inEnd);
    x = centerX + (holdU - 0.5) * driftPx;
    dimAlpha = 0.68;
  }

  return (
    <div style={{ position: "absolute", inset: 0, overflow: "hidden", pointerEvents: "none" }}>
      <div
        style={{
          position: "absolute",
          inset: 0,
          backgroundColor: `rgba(8, 10, 14, ${dimAlpha})`,
        }}
      />
      <div
        style={{
          position: "absolute",
          top: -20,
          bottom: -20,
          left: 0,
          width: panelW,
          transform: `translate3d(${x.toFixed(1)}px, 0, 0) skewX(-5deg)`,
          background: "#0F1218",
          borderLeft: "5px solid #F6CA62",
          borderRight: "5px solid #F6CA62",
          boxShadow: "0 0 90px rgba(0,0,0,0.92)",
          overflow: "hidden",
        }}
      >
        <Img
          src={staticFile(imageSrc)}
          style={{
            width: "114%",
            height: "100%",
            objectFit: "cover",
            transform: `translateX(${((0.5 - u) * 70).toFixed(1)}px) skewX(5deg) scale(1.06)`,
            filter: "brightness(0.76) contrast(1.08)",
          }}
        />
        <div
          style={{
            position: "absolute",
            inset: 0,
            background: "linear-gradient(180deg, rgba(10,12,16,0.32) 0%, rgba(10,12,16,0.72) 100%)",
          }}
        />
        <div
          style={{
            position: "absolute",
            inset: 0,
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            transform: "skewX(5deg)",
          }}
        >
          <div
            style={{
              background: "rgba(162, 34, 26, 0.94)",
              border: "1.5px solid rgba(255,222,160,0.78)",
              borderRadius: 10,
              padding: "18px 48px",
              fontFamily: FONT_SERIF,
              fontSize: 52,
              fontWeight: 900,
              color: "#FFF6DE",
              letterSpacing: "12px",
              paddingLeft: "60px",
              boxShadow: "0 18px 46px rgba(0,0,0,0.78)",
            }}
          >
            {tag}
          </div>
        </div>
      </div>
    </div>
  );
};

/**
 * 5) 中间高能勾子悬浮提示条（短平快短视频留存利器，位于顶部居中下方安全区，绝不遮挡四角卡片与底部字幕）
 */
export const HookRibbonPill: React.FC<{
  text: string;
  opacity: number;
}> = ({ text, opacity }) => {
  if (opacity <= 0.01) return null;
  return (
    <div
      style={{
        position: "absolute",
        left: 0,
        right: 0,
        top: 52,
        display: "flex",
        justifyContent: "center",
        pointerEvents: "none",
        opacity,
        transform: `translateY(${(1 - opacity) * -14}px)`,
      }}
    >
      <div
        style={{
          background: "linear-gradient(90deg, rgba(168,36,28,0.92) 0%, rgba(132,24,18,0.94) 100%)",
          border: "1.2px solid rgba(255,216,136,0.68)",
          borderRadius: 999,
          padding: "8px 28px",
          fontFamily: FONT_SANS,
          fontSize: 21,
          fontWeight: 700,
          color: "#FFF6E0",
          letterSpacing: "2px",
          boxShadow: "0 10px 30px rgba(0,0,0,0.58)",
          whiteSpace: "nowrap",
        }}
      >
        {text}
      </div>
    </div>
  );
};

/**
 * 6) 末尾：真实 SVG <mask> 文字镂空结尾（KnockoutTextEnding）
 * Giant bold Noto Serif SC typography punched out as a transparent window through an obsidian matte,
 * revealing the glowing golden Kaifeng Drum Tower / Flood footage flowing inside the hollowed letterforms!
 */
export const KnockoutTextEnding: React.FC<{
  t: number;
  startSec: number;
  durationSec: number;
  imageSrc: string;
  bigText: string;
  topTag: string;
  bottomLine: string;
  maskId: string;
  imageOffsetX?: number;
}> = ({ t, startSec, durationSec, imageSrc, bigText, topTag, bottomLine, maskId, imageOffsetX = 0 }) => {
  if (t < startSec) return null;
  const elapsed = t - startSec;
  const p = clamp01(elapsed / Math.max(0.5, durationSec));
  const fadeIn = easeOutCubic(clamp01(elapsed / 0.85));
  // Subtle dramatic camera push inside the hollowed letters!
  const textScale = 0.94 + 0.08 * easeOutCubic(p);
  const imgScale = 1.24 + 0.12 * p;
  const imgTx = -((imgScale - 1) * SCREEN_W * 0.5) + imageOffsetX;
  const imgTy = -((imgScale - 1) * SCREEN_H * 0.5) - 35;

  const fontSize = bigText.length <= 2 ? 360 : bigText.length <= 4 ? 250 : 200;
  const letterSpacing = bigText.length <= 2 ? "68px" : "24px";

  return (
    <div style={{ position: "absolute", inset: 0, opacity: fadeIn, overflow: "hidden", pointerEvents: "none" }}>
      {/* Deep obsidian matte background */}
      <div style={{ position: "absolute", inset: 0, backgroundColor: "#090B0F" }} />

      {/* True SVG <mask> Knockout: glowing photography shines ONLY through the hollowed-out calligraphy strokes! */}
      <svg width={SCREEN_W} height={SCREEN_H} viewBox={`0 0 ${SCREEN_W} ${SCREEN_H}`} style={{ position: "absolute", inset: 0 }}>
        <defs>
          <mask id={maskId}>
            <rect x={0} y={0} width={SCREEN_W} height={SCREEN_H} fill="black" />
            <g transform={`translate(${SCREEN_W * 0.5}, ${SCREEN_H * 0.46}) scale(${textScale})`}>
              <text
                x={0}
                y={0}
                textAnchor="middle"
                dominantBaseline="central"
                fontFamily={FONT_SERIF}
                fontSize={fontSize}
                fontWeight={900}
                letterSpacing={letterSpacing}
                fill="white"
              >
                {bigText}
              </text>
            </g>
          </mask>
        </defs>

        {/* Faint ambient texture behind matte for depth (6% opacity) */}
        <image
          href={staticFile(imageSrc)}
          x={imgTx}
          y={imgTy}
          width={SCREEN_W * imgScale}
          height={SCREEN_H * imgScale}
          preserveAspectRatio="xMidYMid slice"
          opacity={0.07}
        />

        {/* BRIGHT GLOWING FOOTAGE REVEALED THROUGH THE KNOCKOUT LETTERFORMS! */}
        <g mask={`url(#${maskId})`} style={{ filter: "brightness(1.22) contrast(1.08) saturate(1.15)" }}>
          <image
            href={staticFile(imageSrc)}
            x={imgTx}
            y={imgTy}
            width={SCREEN_W * imgScale}
            height={SCREEN_H * imgScale}
            preserveAspectRatio="xMidYMid slice"
          />
          {/* Warm golden highlight grade inside the letters so every stroke glows vividly */}
          <rect x={0} y={0} width={SCREEN_W} height={SCREEN_H} fill="rgba(255, 204, 96, 0.14)" />
        </g>

        {/* Hairline burnished-gold outline tracing the hollowed letterforms */}
        <g transform={`translate(${SCREEN_W * 0.5}, ${SCREEN_H * 0.46}) scale(${textScale})`}>
          <text
            x={0}
            y={0}
            textAnchor="middle"
            dominantBaseline="central"
            fontFamily={FONT_SERIF}
            fontSize={fontSize}
            fontWeight={900}
            letterSpacing={letterSpacing}
            fill="none"
            stroke="rgba(248, 206, 112, 0.52)"
            strokeWidth={2.2}
          >
            {bigText}
          </text>
        </g>
      </svg>

      {/* Top crimson seal tag */}
      <div
        style={{
          position: "absolute",
          top: 138,
          left: 0,
          right: 0,
          display: "flex",
          justifyContent: "center",
          opacity: clamp01((elapsed - 0.35) / 0.55),
        }}
      >
        <div
          style={{
            background: "linear-gradient(135deg, #B52E24 0%, #8C1D16 100%)",
            border: "1px solid rgba(255,222,165,0.5)",
            borderRadius: 8,
            padding: "8px 28px",
            fontFamily: FONT_SERIF,
            fontSize: 24,
            fontWeight: 700,
            color: "#FFF5DF",
            letterSpacing: "5px",
          }}
        >
          {topTag}
        </div>
      </div>

      {/* Bottom sleek hook / CTA line positioned cleanly above SubtitleBar */}
      <div
        style={{
          position: "absolute",
          bottom: 148,
          left: 0,
          right: 0,
          textAlign: "center",
          opacity: clamp01((elapsed - 0.55) / 0.6),
        }}
      >
        <span
          style={{
            fontFamily: FONT_SANS,
            fontSize: 27,
            fontWeight: 600,
            color: "#F3E2BA",
            letterSpacing: "3px",
            borderBottom: "1.5px solid rgba(245, 202, 102, 0.48)",
            paddingBottom: 8,
          }}
        >
          {bottomLine}
        </span>
      </div>
    </div>
  );
};
