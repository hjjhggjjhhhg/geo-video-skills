export interface SubtitleItem {
  text: string;
  startSec: number;
  endSec: number;
  beatId: string;
  chapter: number;
}

export interface BeatItem {
  id: string;
  chapter: number;
  chapterNum: string;
  chapterTitle: string;
  chapterSubtitle: string;
  yearBadge: string;
  timelinePos: number | null;
  mood?: string;
  startSec: number;
  endSec: number;
}

export interface ChapterItem {
  chapter: number;
  chapterNum: string;
  chapterTitle: string;
  chapterSubtitle: string;
  startSec: number;
  endSec: number;
}

export interface TimelineData {
  fps: number;
  totalDurationSec: number;
  totalFrames: number;
  title: string;
  subtitle: string;
  tagline: string;
  chapters: ChapterItem[];
  beats: BeatItem[];
  subtitles: SubtitleItem[];
}

export function timeEnvelope(
  t: number,
  start: number,
  end: number,
  fadeIn = 0.6,
  fadeOut = 0.6
): number {
  if (t < start || t > end) return 0;
  const a = fadeIn > 0 ? Math.min(1, (t - start) / fadeIn) : 1;
  const b = fadeOut > 0 ? Math.min(1, (end - t) / fadeOut) : 1;
  return Math.max(0, Math.min(a, b));
}

export function drawProgress(t: number, start: number, dur: number): number {
  if (t <= start) return 0;
  if (t >= start + dur) return 1;
  const u = (t - start) / Math.max(0.01, dur);
  return 1 - Math.pow(1 - u, 2.4);
}

export function createTimelineHelpers(timeline: TimelineData) {
  const beatMap = new Map<string, BeatItem>();
  for (const b of timeline.beats) beatMap.set(b.id, b);

  const beatSubs = new Map<string, SubtitleItem[]>();
  for (const s of timeline.subtitles) {
    const arr = beatSubs.get(s.beatId) || [];
    arr.push(s);
    beatSubs.set(s.beatId, arr);
  }

  const beat = (id: string): BeatItem => {
    const b = beatMap.get(id);
    if (!b) throw new Error(`Missing beat id: ${id}`);
    return b;
  };

  const sent = (beatId: string, idx: number): SubtitleItem => {
    const arr = beatSubs.get(beatId) || [];
    return arr[Math.min(idx, Math.max(0, arr.length - 1))];
  };

  const getActiveBeat = (t: number): BeatItem => {
    let active = timeline.beats[0];
    for (const b of timeline.beats) {
      if (t >= b.startSec - 0.45) active = b;
    }
    return active;
  };

  const getActiveChapter = (t: number): ChapterItem | null => {
    let active: ChapterItem | null = null;
    for (const c of timeline.chapters) {
      if (t >= c.startSec - 0.45) active = c;
    }
    return active;
  };

  const getActiveSubtitle = (t: number): SubtitleItem | null => {
    for (const s of timeline.subtitles) {
      if (t >= s.startSec - 0.08 && t <= s.endSec + 0.22) return s;
    }
    return null;
  };

  const getSmoothTimelinePos = (t: number) => {
    const dots: number[] = [];
    const anchors: { t: number; pos: number; label: string }[] = [];
    for (const b of timeline.beats) {
      if (b.timelinePos !== null && b.timelinePos !== undefined) {
        anchors.push({ t: b.startSec, pos: b.timelinePos, label: b.yearBadge });
        if (t >= b.startSec) dots.push(b.timelinePos);
      }
    }
    if (anchors.length === 0 || t < anchors[0].t - 0.5 || t > timeline.totalDurationSec - 7.5) {
      return { visible: false, pos: 0, label: "", dots };
    }
    let pos = anchors[0].pos;
    let label = anchors[0].label;
    for (let i = 0; i < anchors.length; i++) {
      if (t >= anchors[i].t) {
        label = anchors[i].label;
        if (i + 1 < anchors.length) {
          const span = Math.max(0.1, anchors[i + 1].t - anchors[i].t);
          const u = Math.min(1, Math.max(0, (t - anchors[i].t) / span));
          pos = anchors[i].pos + (anchors[i + 1].pos - anchors[i].pos) * Math.min(1, u * 1.6);
        } else {
          pos = anchors[i].pos;
        }
      }
    }
    return { visible: true, pos, label, dots };
  };

  return { beat, sent, getActiveBeat, getActiveChapter, getActiveSubtitle, getSmoothTimelinePos };
}
