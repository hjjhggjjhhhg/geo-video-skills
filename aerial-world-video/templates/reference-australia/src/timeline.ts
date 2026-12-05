import docDataRaw from "./doc_script_data.json";
import { DocScriptData, PhotoEvent } from "./types";
import { clamp01, lerp, lerpVec3, smootherstep, smoothstep, windowFade } from "./geo";

export const DOC_DATA = docDataRaw as DocScriptData;
export const FPS = 30;
export const VIDEO_WIDTH = 1280;
export const VIDEO_HEIGHT = 720;
export const DURATION_SEC = DOC_DATA.durationSec; // 180s
export const DURATION_FRAMES = Math.round(DURATION_SEC * FPS); // 5400 frames

export interface CameraKeyframe {
  t: number;
  pos: [number, number, number];
  target: [number, number, number];
  fov: number;
  clearXZ: [number, number];
  clearRadius: number;
  flightProgress: number;
}

export interface ActivePhotoLayer {
  event: PhotoEvent;
  opacity: number;
  progress: number;
}

export interface PlaceVisibility {
  id: string;
  opacity: number;
  highlight?: boolean;
  sublabel?: string;
}

export interface DocFrameState {
  t: number;
  actKey: string;
  chapterTitle: string;
  chapterEn: string;
  chapterBadgeOpacity: number;
  introTitleOpacity: number;
  camera: {
    pos: [number, number, number];
    target: [number, number, number];
    fov: number;
  };
  elevationScale: number;
  cloudCoverage: number;
  cloudOpacity: number;
  clearXZ: [number, number];
  clearRadius: number;
  flightProgress: number;
  flightOpacity: number;
  places: PlaceVisibility[];
  activePhotos: ActivePhotoLayer[];
  maxPhotoOpacity: number;
  subtitleText: string | null;
  telemetry: {
    latText: string;
    lonText: string;
    altKm: number;
    opacity: number;
  };
  endCredit: {
    opacity: number;
    progress: number;
    blackout: number;
  };
  introFadeBlack: number;
}

const A = DOC_DATA.acts;

// Exact world coordinates from build_australia_data.py:
// Sydney (3.49, 2.03), Reef (3.17, -2.00), Uluru (-0.79, -0.35),
// Perth (-3.97, 1.61), Twelve Apostles (1.71, 3.06), Melbourne (2.10, 2.88), Tasmania (2.32, 3.97)
const KEYFRAMES: CameraKeyframe[] = [
  // Prologue: High orbital satellite view parting thick cloud sea over Australia
  {
    t: 0.0,
    pos: [0.0, 14.5, 5.2],
    target: [0.1, 0.0, 0.35],
    fov: 38,
    clearXZ: [0.0, 0.2],
    clearRadius: 0.5,
    flightProgress: 0.0,
  },
  {
    t: 8.0,
    pos: [-0.6, 12.2, 6.2],
    target: [0.1, 0.0, 0.4],
    fov: 38,
    clearXZ: [0.2, 0.3],
    clearRadius: 3.6,
    flightProgress: 0.0,
  },
  {
    t: A.sydney.start - 0.5,
    pos: [1.4, 10.6, 6.6],
    target: [1.6, 0.0, 1.0],
    fov: 37,
    clearXZ: [3.49, 2.03],
    clearRadius: 3.2,
    flightProgress: 0.0,
  },
  // Act 1: Dive smoothly into Sydney Harbour & Blue Mountains
  {
    t: A.sydney.start + 5.8,
    pos: [4.6, 4.4, 5.1],
    target: [3.45, 0.12, 2.0],
    fov: 35,
    clearXZ: [3.49, 2.03],
    clearRadius: 2.8,
    flightProgress: 0.015,
  },
  {
    t: A.reef.start - 1.2,
    pos: [4.9, 5.2, 4.8],
    target: [3.55, 0.1, 1.8],
    fov: 36,
    clearXZ: [3.49, 2.03],
    clearRadius: 2.8,
    flightProgress: 0.03,
  },
  // Act 2: Sweep north along Gold Coast & Queensland to Great Barrier Reef!
  {
    t: A.reef.start + 6.4,
    pos: [4.3, 4.7, 0.9],
    target: [3.15, 0.02, -1.95],
    fov: 35,
    clearXZ: [3.17, -2.0],
    clearRadius: 3.0,
    flightProgress: 0.235,
  },
  {
    t: A.uluru.start - 1.0,
    pos: [3.8, 5.6, 0.6],
    target: [2.8, 0.02, -1.8],
    fov: 36,
    clearXZ: [3.17, -2.0],
    clearRadius: 2.8,
    flightProgress: 0.245,
  },
  // Act 3: Cut inland across Queensland into the crimson heart of Uluru
  {
    t: A.uluru.start + 6.6,
    pos: [-0.9, 4.6, 2.6],
    target: [-0.79, 0.15, -0.35],
    fov: 35,
    clearXZ: [-0.79, -0.35],
    clearRadius: 3.0,
    flightProgress: 0.412,
  },
  {
    t: A.perth.start - 1.0,
    pos: [-1.4, 5.6, 2.8],
    target: [-1.2, 0.12, -0.1],
    fov: 36,
    clearXZ: [-0.79, -0.35],
    clearRadius: 2.8,
    flightProgress: 0.425,
  },
  // Act 4: Glide west across the ancient plateau to sunny Perth & Rottnest Island
  {
    t: A.perth.start + 6.0,
    pos: [-5.1, 4.5, 4.4],
    target: [-3.97, 0.05, 1.61],
    fov: 35,
    clearXZ: [-3.97, 1.61],
    clearRadius: 2.9,
    flightProgress: 0.529,
  },
  {
    t: A.south.start - 1.0,
    pos: [-4.5, 5.6, 4.8],
    target: [-3.2, 0.05, 1.9],
    fov: 36,
    clearXZ: [-3.97, 1.61],
    clearRadius: 2.8,
    flightProgress: 0.555,
  },
  // Act 5: Sweep along Great Australian Bight -> Twelve Apostles -> Melbourne -> Tasmania
  {
    t: A.south.start + 6.5,
    pos: [1.5, 4.7, 6.2],
    target: [1.95, 0.1, 3.05],
    fov: 35,
    clearXZ: [2.0, 3.1],
    clearRadius: 3.0,
    flightProgress: 0.824,
  },
  {
    t: A.south.end - 11.0,
    pos: [2.2, 4.8, 7.1],
    target: [2.32, 0.16, 3.92],
    fov: 35,
    clearXZ: [2.32, 3.97],
    clearRadius: 2.8,
    flightProgress: 0.882,
  },
  {
    t: A.finale.start - 0.6,
    pos: [2.4, 5.6, 7.2],
    target: [2.2, 0.12, 3.6],
    fov: 36,
    clearXZ: [2.32, 3.97],
    clearRadius: 2.8,
    flightProgress: 0.90,
  },
  // Finale: Soar back up to orbital panoramic view closing the golden loop around Australia!
  {
    t: A.finale.start + 6.5,
    pos: [0.3, 12.2, 6.4],
    target: [0.1, 0.0, 0.45],
    fov: 38,
    clearXZ: [0.0, 0.5],
    clearRadius: 3.4,
    flightProgress: 1.0,
  },
  {
    t: DURATION_SEC,
    pos: [-0.6, 13.0, 6.0],
    target: [0.0, 0.0, 0.4],
    fov: 38,
    clearXZ: [0.0, 0.4],
    clearRadius: 2.2,
    flightProgress: 1.0,
  },
];

function sampleKeyframe(t: number): CameraKeyframe {
  if (t <= KEYFRAMES[0].t) return KEYFRAMES[0];
  const last = KEYFRAMES[KEYFRAMES.length - 1];
  if (t >= last.t) return last;
  for (let i = 0; i < KEYFRAMES.length - 1; i++) {
    const a = KEYFRAMES[i];
    const b = KEYFRAMES[i + 1];
    if (t >= a.t && t <= b.t) {
      const u = smootherstep(a.t, b.t, t);
      return {
        t,
        pos: lerpVec3(a.pos, b.pos, u),
        target: lerpVec3(a.target, b.target, u),
        fov: lerp(a.fov, b.fov, u),
        clearXZ: [lerp(a.clearXZ[0], b.clearXZ[0], u), lerp(a.clearXZ[1], b.clearXZ[1], u)],
        clearRadius: lerp(a.clearRadius, b.clearRadius, u),
        flightProgress: lerp(a.flightProgress, b.flightProgress, u),
      };
    }
  }
  return last;
}

export function getDocFrameState(frame: number): DocFrameState {
  const t = frame / FPS;
  const kf = sampleKeyframe(t);

  // Determine current act
  let actKey = "intro";
  let chapterTitle = A.intro.title;
  let chapterEn = A.intro.en;
  for (const [k, info] of Object.entries(A)) {
    if (t >= info.start && t <= info.end + 0.5) {
      actKey = k;
      chapterTitle = info.title;
      chapterEn = info.en;
      break;
    }
  }
  if (t > A.finale.end) {
    actKey = "finale";
    chapterTitle = A.finale.title;
    chapterEn = A.finale.en;
  }

  // Opening title ("航拍澳大利亚") appears as clouds part during prologue
  const introTitleOpacity = windowFade(t, 1.5, 3.0, 10.5, 12.2);

  // Chapter badge visible cleanly on top-left during chapters 1-5
  const chapterBadgeOpacity = windowFade(t, A.sydney.start, A.sydney.start + 0.8, A.finale.start - 0.6, A.finale.start + 0.2);

  // Cloud sea density: dramatic thick clouds at 0..4.5s parting into scenic live satellite wisps!
  let cloudCoverage = 0.42;
  if (t < 6.0) {
    cloudCoverage = lerp(0.95, 0.44, smootherstep(0.4, 5.6, t));
  } else if (t > A.finale.start + 3.0) {
    cloudCoverage = lerp(0.42, 0.56, smoothstep(A.finale.start + 3.0, DURATION_SEC - 4.0, t));
  }
  const cloudOpacity = 0.94;

  // Elevation relief scale (gently pronounced for Australia's Great Dividing Range & Tasmania)
  const elevationScale = 1.25;

  // Flight path enters right as Sydney chapter starts
  const flightOpacity = smoothstep(A.sydney.start - 1.5, A.sydney.start + 0.5, t);

  // Active real-world photo cutaways with smooth 0.65s cinematic cross-dissolves
  const FADE = 0.65;
  const activePhotos: ActivePhotoLayer[] = [];
  let maxPhotoOpacity = 0;
  for (const ev of DOC_DATA.photos) {
    if (t >= ev.start && t <= ev.end) {
      const fIn = smoothstep(ev.start, ev.start + FADE, t);
      const fOut = 1 - smoothstep(ev.end - FADE, ev.end, t);
      const op = clamp01(fIn * fOut);
      if (op > 0.005) {
        activePhotos.push({
          event: ev,
          opacity: op,
          progress: clamp01((t - ev.start) / Math.max(0.1, ev.end - ev.start)),
        });
        maxPhotoOpacity = Math.max(maxPhotoOpacity, op);
      }
    }
  }

  // Active subtitle synchronized to exact millisecond voice timestamps
  let subtitleText: string | null = null;
  for (const beat of DOC_DATA.beats) {
    for (const sub of beat.subtitles) {
      if (t >= sub.start - 0.08 && t <= sub.end + 0.14) {
        subtitleText = sub.text;
        break;
      }
    }
    if (subtitleText) break;
  }

  // Context-aware 3D projected city & landmark markers on satellite map
  const places: PlaceVisibility[] = [];
  const addPlace = (id: string, op: number, highlight = false, sublabel?: string) => {
    if (op > 0.02) places.push({ id, opacity: op, highlight, sublabel });
  };

  // Prologue & Finale macro stops
  const macroOp = Math.max(
    windowFade(t, 6.5, 8.0, A.sydney.start - 1.0, A.sydney.start + 0.4),
    windowFade(t, A.finale.start + 2.0, A.finale.start + 3.5, DOC_DATA.endCreditStartSec - 0.5, DOC_DATA.endCreditStartSec + 0.5)
  );
  addPlace("悉尼", Math.max(macroOp, windowFade(t, A.sydney.start, A.sydney.start + 1.0, A.reef.start - 0.5, A.reef.start + 0.5)), actKey === "sydney", actKey === "sydney" ? "海港歌剧院 · 蓝山" : undefined);
  addPlace("大堡礁", Math.max(macroOp, windowFade(t, A.reef.start, A.reef.start + 1.0, A.uluru.start - 0.5, A.uluru.start + 0.5)), actKey === "reef", actKey === "reef" ? "2300公里珊瑚奇观" : undefined);
  addPlace("乌鲁鲁", Math.max(macroOp, windowFade(t, A.uluru.start, A.uluru.start + 1.0, A.perth.start - 0.5, A.perth.start + 0.5)), actKey === "uluru", actKey === "uluru" ? "地球红心 · 348米巨岩" : undefined);
  addPlace("珀斯", Math.max(macroOp, windowFade(t, A.perth.start, A.perth.start + 1.0, A.south.start - 0.5, A.south.start + 0.5)), actKey === "perth", actKey === "perth" ? "印度洋畔 · 罗特尼斯岛" : undefined);
  addPlace("墨尔本", Math.max(macroOp, windowFade(t, A.south.start, A.south.start + 1.0, A.finale.start - 0.5, A.finale.start + 0.5)), actKey === "south");
  addPlace("塔斯马尼亚", Math.max(macroOp, windowFade(t, A.south.start + 1.0, A.south.start + 2.0, A.finale.start - 0.5, A.finale.start + 0.5)), actKey === "south", actKey === "south" ? "袋熊与鸭嘴兽秘境" : undefined);

  // Supporting regional landmarks during close-ups
  addPlace("布里斯班", windowFade(t, A.sydney.start + 1.0, A.sydney.start + 2.0, A.reef.start + 5.5, A.reef.start + 6.5));
  addPlace("凯恩斯", windowFade(t, A.reef.start + 0.5, A.reef.start + 1.5, A.uluru.start - 0.5, A.uluru.start + 0.5));
  addPlace("爱丽丝泉", windowFade(t, A.uluru.start + 0.5, A.uluru.start + 1.5, A.perth.start - 0.5, A.perth.start + 0.5));
  addPlace("阿德莱德", windowFade(t, A.south.start - 0.5, A.south.start + 0.8, A.south.start + 6.5, A.south.start + 7.5));
  addPlace("十二门徒岩", windowFade(t, A.south.start + 0.5, A.south.start + 1.5, A.finale.start - 1.0, A.finale.start), true);
  addPlace("达尔文", macroOp * 0.85);

  // Realistic simulated satellite telemetry readout derived from live camera target & altitude
  const approxLon = 134.5 + kf.target[0] * 4.4;
  const approxLat = -26.5 - kf.target[2] * 3.85;
  const altKm = Math.round(kf.pos[1] * 115);
  const telemetry = {
    latText: `${Math.abs(approxLat).toFixed(2)}°S`,
    lonText: `${approxLon.toFixed(2)}°E`,
    altKm,
    opacity: clamp01((1 - maxPhotoOpacity * 1.4) * smoothstep(2.0, 4.0, t) * (1 - smoothstep(DOC_DATA.endCreditStartSec - 0.8, DOC_DATA.endCreditStartSec, t))),
  };

  // End Credit state (172.6s -> 180.0s)
  const ecStart = DOC_DATA.endCreditStartSec;
  const endCredit = {
    opacity: smoothstep(ecStart, ecStart + 1.0, t),
    progress: clamp01((t - ecStart) / (DURATION_SEC - ecStart - 1.0)),
    blackout: smoothstep(DURATION_SEC - 1.2, DURATION_SEC, t),
  };

  const introFadeBlack = 1 - smoothstep(0.0, 0.7, t);

  return {
    t,
    actKey,
    chapterTitle,
    chapterEn,
    chapterBadgeOpacity: chapterBadgeOpacity * (1 - maxPhotoOpacity * 0.35),
    introTitleOpacity,
    camera: { pos: kf.pos, target: kf.target, fov: kf.fov },
    elevationScale,
    cloudCoverage,
    cloudOpacity,
    clearXZ: kf.clearXZ,
    clearRadius: kf.clearRadius,
    flightProgress: kf.flightProgress,
    flightOpacity,
    places,
    activePhotos,
    maxPhotoOpacity,
    subtitleText,
    telemetry,
    endCredit,
    introFadeBlack,
  };
}
