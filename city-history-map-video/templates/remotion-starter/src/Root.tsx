import React from "react";
import { Composition } from "remotion";
import timelineRaw from "./timeline_data.json";
import type { TimelineData } from "./geo/helpers";
import { CityDocumentary } from "./CityDocumentary";
import { ensureOpenSourceFontsLoaded } from "./loadFonts";

ensureOpenSourceFontsLoaded();

const TIMELINE = timelineRaw as TimelineData;

export const RemotionRoot: React.FC = () => {
  return (
    <Composition
      id="CityHistoryMap"
      component={CityDocumentary}
      durationInFrames={TIMELINE.totalFrames}
      fps={TIMELINE.fps}
      width={1920}
      height={1080}
    />
  );
};
