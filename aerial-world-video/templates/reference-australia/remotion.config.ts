import { Config } from "@remotion/cli/config";
import fs from "fs";

Config.setVideoImageFormat("jpeg");
Config.setOverwriteOutput(true);
Config.setChromiumOpenGlRenderer("angle");

// Avoid Chromium Headless Shell icudtl.dat crash on macOS non-ASCII paths by using system Chrome when present
const macChrome = "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome";
if (fs.existsSync(macChrome)) {
  Config.setBrowserExecutable(macChrome);
}
