import React from "react";
import { Composition, Still } from "remotion";
import { AerialAustraliaComposition } from "./AerialAustraliaComposition";
import { AustraliaCoverStill } from "./AustraliaCoverStill";
import { AustraliaVerticalCover } from "./AustraliaVerticalCover";
import {
  DURATION_FRAMES,
  FPS,
  VIDEO_HEIGHT,
  VIDEO_WIDTH,
} from "./timeline";

export const RemotionRoot: React.FC = () => {
  return (
    <>
      <Composition
        id="AerialAustralia"
        component={AerialAustraliaComposition}
        durationInFrames={DURATION_FRAMES}
        fps={FPS}
        width={VIDEO_WIDTH}
        height={VIDEO_HEIGHT}
      />
      <Still
        id="AustraliaCover"
        component={AustraliaCoverStill}
        width={1920}
        height={1080}
      />
      <Still
        id="AustraliaVerticalCover"
        component={AustraliaVerticalCover}
        width={1080}
        height={1920}
      />
    </>
  );
};
