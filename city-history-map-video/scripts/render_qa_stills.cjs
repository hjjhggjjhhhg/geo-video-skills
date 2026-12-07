#!/usr/bin/env node
/**
 * Universal single-bundle Chrome visual QA still renderer for historical city map documentaries.
 * Renders up to 16 key frames across the entire timeline in one browser session (avoids icudtl.dat
 * crash on non-ASCII macOS paths by using system Google Chrome), then stitches 4x2 contact sheets!
 *
 * Usage:
 *   node render_qa_stills.cjs --project-dir /path/to/city-video [--composition CityHistoryMap] [--count 16]
 */

const path = require("path");
const fs = require("fs");
const { execFileSync } = require("child_process");

function parseArgs() {
  const args = process.argv.slice(2);
  const out = { projectDir: process.cwd(), composition: "CityHistoryMap", count: 16, frames: null };
  for (let i = 0; i < args.length; i++) {
    if (args[i] === "--project-dir") out.projectDir = path.resolve(args[++i]);
    else if (args[i] === "--composition") out.composition = args[++i];
    else if (args[i] === "--count") out.count = Number(args[++i]);
    else if (args[i] === "--frames") out.frames = args[++i].split(",").map(Number);
  }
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
  const { bundle } = require(require.resolve("@remotion/bundler", { paths: [root] }));
  const { renderStill, selectComposition } = require(require.resolve("@remotion/renderer", { paths: [root] }));

  const browserExecutable = detectChrome();
  if (!browserExecutable) {
    console.warn("[WARN] System Chrome not found; falling back to Remotion default browser.");
  }

  const tl = JSON.parse(fs.readFileSync(path.join(root, "src/timeline_data.json"), "utf8"));
  const fps = tl.fps || 30;
  const clampFrame = (sec) => Math.max(0, Math.min(tl.totalFrames - 1, Math.round(sec * fps)));

  let picks = [];
  if (opts.frames && opts.frames.length > 0) {
    picks = opts.frames.map((fr, idx) => [`${String(idx + 1).padStart(2, "0")}_f${fr}`, fr]);
  } else {
    // Auto-select evenly distributed checkpoints across hero + every beat + ending CTA!
    picks.push(["01_hero", clampFrame(4.0)]);
    const beats = tl.beats || [];
    const targetMid = Math.max(1, opts.count - 2);
    for (let i = 0; i < targetMid; i++) {
      const b = beats[Math.min(beats.length - 1, Math.floor(((i + 0.5) / targetMid) * beats.length))];
      const midSec = b.startSec + (b.endSec - b.startSec) * 0.55;
      picks.push([`${String(i + 2).padStart(2, "0")}_${b.id}`, clampFrame(midSec)]);
    }
    picks.push([`${String(picks.length + 1).padStart(2, "0")}_ending_cta`, clampFrame(tl.totalDurationSec - 3.0)]);
  }

  console.log(`Bundling ${root} once...`);
  const serveUrl = await bundle({
    entryPoint: path.join(root, "src/index.ts"),
    publicDir: path.join(root, "public"),
  });

  const composition = await selectComposition({
    serveUrl,
    id: opts.composition,
    ...(browserExecutable ? { browserExecutable } : {}),
  });

  const outDir = path.join(root, "raw_data/qa_stills");
  fs.rmSync(outDir, { recursive: true, force: true });
  fs.mkdirSync(outDir, { recursive: true });

  for (const [name, frame] of picks) {
    const outPath = path.join(outDir, `${name}.jpg`);
    await renderStill({
      composition,
      serveUrl,
      output: outPath,
      frame,
      imageFormat: "jpeg",
      jpegQuality: 88,
      ...(browserExecutable ? { browserExecutable } : {}),
    });
    console.log(`Rendered ${name} (frame ${frame}, t=${(frame / fps).toFixed(1)}s)`);
  }

  // Stitch into 4x2 contact sheets via Python PIL
  execFileSync("python3", [
    "-c",
    `
from pathlib import Path
from PIL import Image
stills = sorted(Path(${JSON.stringify(outDir)}).glob("*.jpg"))
chunks = [stills[i:i+8] for i in range(0, len(stills), 8)]
for idx, chunk in enumerate(chunks, 1):
    pw, ph = 640, 360
    sheet = Image.new("RGB", (pw * 4, ph * 2), (12, 14, 18))
    for i, p in enumerate(chunk):
        sheet.paste(Image.open(p).resize((pw, ph), Image.LANCZOS), ((i % 4) * pw, (i // 4) * ph))
    out = Path(${JSON.stringify(root)}) / f"raw_data/qa_sheet_{idx}.jpg"
    sheet.save(out, quality=90)
    print("Saved", out)
`,
  ], { stdio: "inherit" });
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
