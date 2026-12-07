import { Config } from "@remotion/cli/config";

// Avoid chrome-headless-shell icudtl.dat crash inside non-ASCII (Chinese) macOS paths
Config.setBrowserExecutable("/Applications/Google Chrome.app/Contents/MacOS/Google Chrome");
Config.setVideoImageFormat("jpeg");
Config.setOverwriteOutput(true);
Config.setConcurrency(6);
