#!/usr/bin/env node
/**
 * Universal 1920x1080 @ 30fps H.264 renderer + clean cover poster + lossless +faststart remux.
 *
 * Usage:
 *   node render_full_video.cjs \
 *     --project-dir /path/to/city-video \
 *     --out /path/to/一张地图看懂西安.mp4 \
 *     --cover /path/to/一张地图看懂西安_封面.jpg \
 *     [--composition CityHistoryMap] [--concurrency 8] [--cover-frame 25]
 */

const path = require("path");
const fs = require("fs");
const { execFileSync } = require("child_process");

function parseArgs() {
  const args = process.argv.slice(2);
  const out = {
    projectDir: process.cwd(),
    out: null,
    cover: null,
    composition: "CityHistoryMap",
    concurrency: 8,
    coverFrame: 25,
    crf: 19,
  };
  for (let i = 0; i < args.length; i++) {
    if (args[i] === "--project-dir") out.projectDir = path.resolve(args[++i]);
    else if (args[i] === "--out") out.out = path.resolve(args[++i]);
    else if (args[i] === "--cover") out.cover = path.resolve(args[++i]);
    else if (args[i] === "--composition") out.composition = args[++i];
    else if (args[i] === "--concurrency") out.concurrency = Number(args[++i]);
    else if (args[i] === "--cover-frame") out.coverFrame = Number(args[++i]);
    else if (args[i] === "--crf") out.crf = Number(args[++i]);
  }
  if (!out.out) out.out = path.join(out.projectDir, "out/final_video.mp4");
  if (!out.cover) out.cover = path.join(out.projectDir, "out/cover.jpg");
  return out;
}

function detectChrome() {
  const candidates = [
    process.env.REMOTION_BROWSER_EXECUTABLE,
    "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
    "/Applications/Chromium.app/Contents/MacOS/Chromium",
    "/usr/bin/google-chrome",
    "/usr/bin/chromium-browser",
  ].filter(Boolean);
  return candidates.find((p) => fs.existsSync(p));
}

async function main() {
  const opts = parseArgs();
  const root = opts.projectDir;
  fs.mkdirSync(path.dirname(opts.out), { recursive: true });
  fs.mkdirSync(path.dirname(opts.cover), { recursive: true });

  const { bundle } = require(require.resolve("@remotion/bundler", { paths: [root] }));
  const { renderMedia, renderStill, selectComposition } = require(require.resolve("@remotion/renderer", { paths: [root] }));

  const browserExecutable = detectChrome();
  console.log(`Bundling ${root} (browser=${browserExecutable || "default"})...`);

  const serveUrl = await bundle({
    entryPoint: path.join(root, "src/index.ts"),
    publicDir: path.join(root, "public"),
  });

  const composition = await selectComposition({
    serveUrl,
    id: opts.composition,
    ...(browserExecutable ? { browserExecutable } : {}),
  });

  console.log(
    `Composition: ${composition.width}x${composition.height} @ ${composition.fps}fps, ${composition.durationInFrames} frames (${(
      composition.durationInFrames / composition.fps
    ).toFixed(1)}s)`
  );

  // 1. Clean 1080p cover poster
  await renderStill({
    composition,
    serveUrl,
    output: opts.cover,
    frame: opts.coverFrame,
    imageFormat: "jpeg",
    jpegQuality: 95,
    ...(browserExecutable ? { browserExecutable } : {}),
  });
  console.log("Saved cover poster:", opts.cover);

  // 2. Full 1080p H.264 render with stereo AAC audio
  let lastPct = -1;
  const t0 = Date.now();
  await renderMedia({
    composition,
    serveUrl,
    codec: "h264",
    crf: opts.crf,
    pixelFormat: "yuv420p",
    audioCodec: "aac",
    audioBitrate: "192k",
    imageFormat: "jpeg",
    jpegQuality: 90,
    concurrency: opts.concurrency,
    ...(browserExecutable ? { browserExecutable } : {}),
    outputLocation: opts.out,
    onProgress: ({ progress, renderedFrames, encodedFrames }) => {
      const pct = Math.floor(progress * 100);
      if (pct >= lastPct + 5 || pct === 100) {
        lastPct = pct;
        const elapsed = ((Date.now() - t0) / 1000).toFixed(1);
        console.log(
          `[${elapsed}s] ${pct}% | rendered=${renderedFrames}/${composition.durationInFrames} encoded=${encodedFrames}`
        );
      }
    },
  });

  // 3. Fast lossless remux with +faststart for instant web/QuickTime playback
  const tmpOut = `${opts.out}.faststart.mp4`;
  execFileSync("ffmpeg", ["-y", "-v", "error", "-i", opts.out, "-c", "copy", "-movflags", "+faststart", tmpOut]);
  fs.renameSync(tmpOut, opts.out);

  const mb = (fs.statSync(opts.out).size / 1024 / 1024).toFixed(1);
  console.log(`RENDER COMPLETE! ${opts.out} (${mb} MB) in ${((Date.now() - t0) / 1000).toFixed(1)}s`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
