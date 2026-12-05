export interface AusMeta {
  lon0: number;
  lat0: number;
  xMin: number;
  xMax: number;
  yMin: number;
  yMax: number;
  texW: number;
  texH: number;
  aspect: number;
  demGridW: number;
  demGridH: number;
  elevMin: number;
  elevMax: number;
  refPeak: number;
}

export interface AusPlace {
  zh: string;
  en: string;
  lon: number;
  lat: number;
  u: number;
  v: number;
  elev: number;
  kind: "stop" | "city" | "landmark";
  coordStr: string;
}

export interface AusVectors {
  meta: AusMeta;
  places: Record<string, AusPlace>;
  route: [number, number, number][]; // [u, v, elev]
}

export interface SubtitleItem {
  text: string;
  start: number;
  end: number;
}

export interface DocBeat {
  id: string;
  act: string;
  start: number;
  end: number;
  slotStart: number;
  slotEnd: number;
  subtitles: SubtitleItem[];
}

export interface PhotoEvent {
  beatId: string;
  act: string;
  start: number;
  end: number;
  type?: "photo" | "video";
  file: string;
  videoStart?: number;
  credit?: string;
  tag: string;
  title: string;
  sub: string;
  zoomFrom: number;
  zoomTo: number;
  panX: number;
}

export interface DocScriptData {
  durationSec: number;
  endCreditStartSec: number;
  acts: Record<string, { start: number; end: number; title: string; en: string }>;
  beats: DocBeat[];
  photos: PhotoEvent[];
}
