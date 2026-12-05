export type SliceAxis = "meridian" | "parallel";

export interface RegionMeta {
  regionName: string;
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
  refPeakMeters: number;
  sliceAxis: SliceAxis;
  sliceLabel: string;
  uSlice: number;
  vSlice: number;
  maskMode?: "countries" | "all-land";
  borderless?: boolean;
}

export interface PlacePoint {
  zh: string;
  lon: number;
  lat: number;
  u: number;
  v: number;
  elev: number;
  type: "city" | "peak";
  region: string;
}

export interface RiverSegment {
  name: string;
  zh: string;
  group: "main" | "secondary";
  points: [number, number, number][]; // [u, v, elevMeters]
}

export interface ProfilePoint {
  u: number;
  v: number;
  elev: number;
  land: boolean;
}

export interface ProfileData {
  points: ProfilePoint[];
  distanceKm: number;
}

export interface RegionVectors {
  meta: RegionMeta;
  places: Record<string, PlacePoint>;
  rivers: RiverSegment[];
  dividers: Record<string, [number, number, number][]>;
  profiles: {
    mainSlice: ProfileData;
    [transectKey: string]: ProfileData;
  };
}
