import { clamp01, smoothstep } from "./geo";
import { PhotoCutawayState } from "./components/PhotoCutaway";

export interface PhotoCutawaySpec {
  id: string;
  file: string;
  type?: "video" | "photo";
  videoStart?: number;
  title: string;
  subtitle: string;
  footerText?: string;
  insertAtMapSec: number;
  holdSec: number;
  zoomFrom?: number;
  zoomTo?: number;
  panXFrom?: number;
  panXTo?: number;
}

export interface PlaybackConfig {
  fps: number;
  mapCoreEndSec: number;
  endCreditSec: number;
  fadeSec?: number;
  photos: PhotoCutawaySpec[];
}

export function computeTotalDurationSec(cfg: PlaybackConfig): number {
  const fade = cfg.fadeSec ?? 0.42;
  const netPhotos = cfg.photos.reduce((acc, p) => acc + (p.holdSec - fade), 0);
  return Math.ceil(cfg.mapCoreEndSec + netPhotos + cfg.endCreditSec);
}

/**
 * Non-destructive playback clock mapper:
 * Interleaves real landscape video/photo cutaways into a continuous 3D map timeline without shifting keyframes.
 */
export function resolvePlayback(frame: number, cfg: PlaybackConfig) {
  const videoSec = frame / cfg.fps;
  const fade = cfg.fadeSec ?? 0.42;
  const totalSec = computeTotalDurationSec(cfg);

  let cursorVideo = 0;
  let cursorMap = 0;
  let activePhoto: PhotoCutawayState | null = null;
  let mapSec = 0;
  let resolved = false;

  for (const spec of cfg.photos) {
    const segMapDur = spec.insertAtMapSec - cursorMap;
    const cutawayStartFrame = Math.max(0, Math.round((cursorVideo + segMapDur - fade * 0.5) * cfg.fps));
    const cutawayDurationFrames = Math.max(1, Math.round(spec.holdSec * cfg.fps));

    if (videoSec < cursorVideo + segMapDur) {
      mapSec = cursorMap + (videoSec - cursorVideo);
      const distToEnd = cursorVideo + segMapDur - videoSec;
      if (distToEnd < fade * 0.5) {
        const localT = fade * 0.5 - distToEnd;
        activePhoto = {
          ...spec,
          startFrame: cutawayStartFrame,
          durationInFrames: cutawayDurationFrames,
          opacity: smoothstep(0, fade, localT),
          progress: clamp01(localT / spec.holdSec),
        };
      }
      resolved = true;
      break;
    }

    cursorVideo += segMapDur;
    cursorMap = spec.insertAtMapSec;

    const netHold = spec.holdSec - fade;
    if (videoSec < cursorVideo + netHold) {
      const elapsed = videoSec - cursorVideo;
      const localT = elapsed + fade * 0.5;
      mapSec = cursorMap + elapsed * 0.04;
      const fadeIn = smoothstep(0, fade, localT);
      const fadeOut = 1 - smoothstep(spec.holdSec - fade, spec.holdSec, localT);
      activePhoto = {
        ...spec,
        startFrame: cutawayStartFrame,
        durationInFrames: cutawayDurationFrames,
        opacity: clamp01(fadeIn * fadeOut),
        progress: clamp01(localT / spec.holdSec),
      };
      resolved = true;
      break;
    }

    const afterEnd = videoSec - (cursorVideo + netHold);
    if (afterEnd >= 0 && afterEnd < fade * 0.5) {
      const localT = spec.holdSec - fade * 0.5 + afterEnd;
      activePhoto = {
        ...spec,
        startFrame: cutawayStartFrame,
        durationInFrames: cutawayDurationFrames,
        opacity: 1 - smoothstep(spec.holdSec - fade, spec.holdSec, localT),
        progress: clamp01(localT / spec.holdSec),
      };
    }

    cursorVideo += netHold;
    cursorMap = spec.insertAtMapSec;
  }

  if (!resolved) {
    mapSec = Math.min(cfg.mapCoreEndSec, cursorMap + (videoSec - cursorVideo));
  }

  const netPhotos = cfg.photos.reduce((acc, p) => acc + (p.holdSec - fade), 0);
  const endCreditStart = cfg.mapCoreEndSec + netPhotos - 0.8;
  const endCreditDur = totalSec - endCreditStart;

  return {
    videoSec,
    mapSec,
    activePhoto,
    endCredit: {
      opacity: smoothstep(endCreditStart, endCreditStart + 0.9, videoSec),
      progress: clamp01((videoSec - endCreditStart) / Math.max(0.1, endCreditDur - 0.8)),
      outroBlackOpacity: smoothstep(totalSec - 0.95, totalSec, videoSec),
    },
  };
}
