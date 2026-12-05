# Visual Quality Gates & Production Pitfalls (Hard-Won Fixes)

Every issue listed below was encountered and solved in real production. Follow these rules strictly so every batch-produced video hits broadcast quality on the first or second pass.

---

## 1. Fatal Technical Pitfalls & Immediate Fixes

### Pitfall A: Remotion Headless Shell Crashes on macOS Non-ASCII Paths (`icudtl.dat not found`)
- **Symptom**: `remotion still` or `remotion render` crashes with `Error: Navigation failed because browser has disconnected!` and verbose log shows `icu_util.cc:188: icudtl.dat not found in bundle`.
- **Root Cause**: When the project directory contains Chinese/Unicode characters (e.g. `/Desktop/视频1/...`), Chromium Headless Shell's GPU subprocess fails to locate `icudtl.dat`.
- **Fix (Mandatory)**: Point Remotion to system Chrome (pure ASCII path) in both `remotion.config.ts` and CLI:
  ```ts
  Config.setChromiumOpenGlRenderer("angle");
  Config.setBrowserExecutable("/Applications/Google Chrome.app/Contents/MacOS/Google Chrome");
  ```
  *(On Linux servers, use `/usr/bin/google-chrome` or `--gl=swangle` if headless without GPU.)*

### Pitfall B: Mountain "Needle Spikes" in Close-Up Shots
- **Symptom**: High ranges (Alps, Andes, Rockies, Himalayas) turn into ugly jagged vertical green/white needles when zooming in, and 3D transect lines turn into thick zigzag blocks.
- **Root Cause**: Combining large `BASE_ELEV_HEIGHT` (>1.0) + high close-up `elevationScale` (>1.6) + strong `focusBoost` (>0.35) + very low camera (`y < 3.5`).
- **Fix**:
  - Keep `BASE_ELEV_HEIGHT = 0.72`.
  - Use **high `elevationScale` (`1.9–2.2`) ONLY during the distant side-view slice shot** (`dist ≈ 15`), where vertical exaggeration makes the cross-section dramatic.
  - During mountain close-up tours, cap `elevationScale` to **`1.20–1.35`**, `focusBoost` to **`0.15–0.20`**, and keep camera altitude **`y >= 5.0`** (40°–50° majestic aerial angle).
  - Smooth intermediate elevation samples on 3D transect ribbons (`windowHalf = 3`) while **preserving exact start/end heights** so peak labels lock onto the line endpoints.

### Pitfall C: Zone Highlight Polygons Bleeding Over Oceans
- **Symptom**: Semi-transparent 3D polygon meshes for plains/plateaus have straight chords sticking out across bays and coastlines (e.g. Baltic Sea, Gulf of Mexico).
- **Root Cause**: Coarse vector polygons rendered as standalone Three.js `ShapeGeometry`.
- **Fix**: Never render floating polygon meshes for region highlights! Instead, `build_region_data.py` rasterizes each highlight polygon with Gaussian blur and multiplies by `mask_smooth`, packing up to 3 zones into `region_zones.png` (R/G/B). Blend them inside `RegionTerrainMesh` fragment shader — **zero ocean spillover, razor-sharp coastline clipping**.

### Pitfall D: 16-Bit RG DEM Texture Carry Seams
- **Symptom**: Contour-line stair-stepping or razor ridges across flat plains in WebGL.
- **Fix**: Always set `demTexture.colorSpace = THREE.NoColorSpace`, `demTexture.generateMipmaps = false`, and decode the 4 integer texels individually in GLSL before manual bilinear interpolation.

### Pitfall E: Wikimedia Commons HTTP 400 (`Use thumbnail sizes listed on ...`)
- **Symptom**: Downloading a Wikimedia thumbnail URL like `/1200px-...jpg` fails with HTTP 400.
- **Fix**: Wikimedia enforces standard thumbnail widths. Always use **`1280px`** or **`1920px`** (already enforced by `scripts/fetch_landmark_photos.py`).

### Pitfall F: Fragmented River Animation from Raw Natural Earth
- **Symptom**: Iconic rivers (Rhine, Danube, Mississippi) are split into 4–8 short disjoint segments in Natural Earth, causing disjoint growth animations and broken particle loops.
- **Fix**: Supply continuous source-to-mouth `lonLat` arrays (18–30 waypoints) for the 2–4 headline `mainRivers` in `region_config.json`. Keep Natural Earth `secondaryRiversNaturalEarth` for thin background tributaries.

### Pitfall G: Dark / Muddy Satellite Relief
- **Symptom**: Forests and lowlands look nearly black under 3D hillshade lighting.
- **Fix**: Apply a gentle lift in fragment shader (`pow(satCol, vec3(0.80)) * 1.18`, saturation `1.12`) plus a generous ambient baseline (`vec3(0.62, 0.65, 0.70)`) before adding NW directional key light (`0.64`) and high-elevation snow rim boost.

### Pitfall H: Micro-Island Specks in Empty Ocean
- **Symptom**: Stray 2-pixel white dots floating in the corner of the frame (e.g. Faroe Is., distant atolls).
- **Fix**: Use `minIslandAreaPx: 160` in `region_config.json` (connected component filtering in `build_region_data.py`) to keep major islands while removing tiny speckles.

### Pitfall I: Geopolitical Border Traps from Raw Natural Earth Cutouts
- **Symptom**: Using `mask.mode = "countries"` with raw Natural Earth for countries like **India** (embeds McMahon Line / 藏南 and Kashmir LoC) or **China** triggers massive cross-platform backlash from viewers on multiple sides.
- **Root Cause**: Natural Earth admin-0 polygons draw contested political borders directly onto the land mask and `region_political.png`.
- **Fix (Mandatory)**: Follow [geopolitical_safety.md](./geopolitical_safety.md)! Never cut out Tier-2 border-sensitive countries with raw Natural Earth. Switch to **borderless natural geography** (`mask.mode = "all-land"`, `mask.drawPoliticalBorders = false`, `geoClipPolygonLonLat` + `softGeoClipPx` / `edgeFadeFrac`), keep slice lines, transects, pins, and framing completely outside disputed zones, and display `仅作自然地貌示意 · 不涉及行政边界`.

### Pitfall J: Padding Compact / Distinctive Countries Into Continental Templates
- **Symptom**: A video about New Zealand or Iceland drags to 80 seconds with forced "giant river" shots or thin filler acts just to mimic the USA/Europe 5-act template.
- **Root Cause**: Treating the 75s / 3-belts / 4-rivers / 5-photos continental blueprint as a fixed quota instead of tailoring to the region's real character.
- **Fix**: Pick the scale tier in [storyboard_and_hud_spec.md](./storyboard_and_hud_spec.md) (`35–60s` compact, `55–80s` mid-size, `75–105s` continental). Omit rivers/dividers/3rd acts when they don't define the region, and lead with what makes that country unmistakably unique.

### Pitfall K: Aircraft Forward-Swept Wings & Detached Floating Winglets
- **Symptom**: Procedural airplane wings sweep *forward* instead of backward, or colored winglet tips float detached in midair next to the wing.
- **Root Cause**: Incorrect Y-rotation sign for left/right wings (local `+Z` is nose forward; left wing at `-X` needs negative Y rotation `-0.36`, right wing at `+X` needs positive `+0.36` to sweep backward toward `-Z`), or placing winglets in fuselage space instead of inside the rotated wing group.
- **Fix**: Always use `templates/remotion-starter/src/components/Vehicles3D.tsx`, where each wing and its winglet are nested inside a shared rotated `<group>` so winglets remain 100% fused at any scale.

### Pitfall L: Oversized Vehicles, Finale Overlap & Dissolved-Side Floating on Sliced Covers
- **Symptom**: Vehicles look like giant toys in wide overview, collide visually (e.g., plane passing directly over an icebreaker), or river boats float over empty black space on the dissolved foreground side of a sliced cover/shot.
- **Root Cause**: Hardcoded vehicle scale, un-staggered `vehicleT` phases, or leaving southern/western river overlays enabled on a sliced still.
- **Fix**:
  - Always drive scale via `vScale = clamp(cameraDist * 0.026, 0.36, 0.84)`.
  - Phase-offset vehicles during multi-vehicle panoramas so plane, train, boats, and icebreaker occupy distinct visual quadrants.
  - On sliced covers (`RegionCoverStill.tsx`), ONLY show vehicles located on the **kept** half of the landmass (or soaring overhead in the sky) — disable rivers/routes on the dissolved foreground half!
  - Verify offshore sea routes (`icebreaker` / ships) against `region_mask.png` so they never clip through peninsulas or coastal islands.

### Pitfall M: Duplicate Peak Pins Colliding With Slice Callouts & Long-Name Edge Clipping
- **Symptom**: During a slice cross-section, a hero peak appears twice (once as a Slice Callout card and once as a Place Pin), or an 8-character city name clips off the right screen edge.
- **Fix**:
  - Multiply overlapping peak pin opacities by `(1 - sliceCalloutsOpacity)` so the clean dotted-stem Slice Callout is the sole label during a slice view.
  - Scale horizontal safe-margin fade dynamically by label text length (`padX = 44 + pl.zh.length * 8`) instead of a fixed `42px` margin.

---

## 2. Mandatory Two-Gate Visual Audit Workflow

Never render 1,000+ frames blind! Always run two fast visual gates using `read_file` on rendered JPGs:

### Gate 1: Data QA (`raw_data/preview_debug.jpg` + `raw_data/photos_review_strip.jpg`)
Inspect before writing timeline keyframes:
- [ ] Landmass floats cleanly with dark margin or smooth soft fade on all 4 sides (zero unintended razor clipping).
- [ ] **Geopolitical safety check**: Zero controversial/disputed political borders drawn; zero slice lines, transects, or pins touching disputed areas (e.g., McMahon Line / Kashmir / Aksai Chin / Crimea).
- [ ] Slice line cuts cleanly through the intended topographic contrast; 4th panel elevation graph clearly shows the thesis shape.
- [ ] All selected landscape photos (`2–6` matching actual Acts) are crisp, watermark-free, geographically accurate, zero intrusive crowds, and well-framed in 2:3 vertical ratio.

### Gate 2: Keyframe Stills QA (`remotion still` on 8–10 key frames + Cover Still)
Before launching full MP4 render, render stills covering your actual runtime:
1. Intro wipe (`~1.0s`) — verify clean borderless silhouette if `drawPoliticalBorders: false`
2. Cut line drawn (`~3.0s`)
3. **Hero slice cross-section + callout leaders + silhouette bracket (`~9.0s`)**
4. Optional overview dividers + legend (if used)
5. Each Act close-up + synchronized elevation profile card
6. Highlighted zone shot (confirm zero ocean bleed & zero overlapping labels)
7. Finale panorama (rivers OR tectonic/volcanic/monsoon finale matching the region!)
8. **At least 2 photo cutaways & End credit card**
9. **Dedicated 1080×1620 Cover Still**

Check every single frame against this checklist:
- [ ] No city/landmark label collides with top titles (`y < 248px`), bottom profile card / elevation legend (`y > 780px` or `915px`), slice callout cards (zero duplicate peak pins!), or left/right edges (`padX = 44 + label.length * 8`).
- [ ] Mountains look sculptural and realistic (zero stretched needle spikes; light DEM smoothing applied if needed; hypsometric palette preserves deep blue inland lakes).
- [ ] Moving 3D vehicles (`Vehicles3D.tsx`) are cleanly proportioned (`vScale ≈ camDist * 0.026`), properly oriented along path tangents (wings swept backward with fused winglets), non-overlapping in finale shots, and never floating over dissolved foreground halves.
- [ ] Divider lines and 3D transect lines are continuous and never clipped into terrain (`renderOrder >= 10`, `depthTest={false}`).
- [ ] Cover title, slice profile, and `2–3` callout pillars sit balanced inside margins without touching edges.
- [ ] If using borderless natural-geography mode, neutral disclaimer (`仅作自然地貌示意 · 不涉及行政边界`) is clean and legible without colliding with other HUD elements.
- [ ] Pacing feels tight and region-authentic (no padded/filler shots).

---

## 3. Final Encoding & Embedded Cover Art Standard

After Remotion finishes rendering `out/raw_video.mp4` (`--crf=18`), always run one fast FFmpeg finalizer pass to guarantee universal playback (Finder, iOS, WeChat, Douyin, Bilibili, Xiaohongshu) AND embed the 1080×1620 poster as the MP4's built-in thumbnail (`attached_pic`):

```bash
ffmpeg -y -v error \
  -i out/raw_video.mp4 \
  -i "<output_cover>.jpg" \
  -map 0:v -map 0:a -map 1:v \
  -c:v:0 libx264 -preset medium -crf 20 -pix_fmt yuv420p \
  -colorspace bt709 -color_primaries bt709 -color_trc bt709 \
  -c:a aac -b:a 192k \
  -c:v:1 mjpeg -disposition:v:1 attached_pic \
  -movflags +faststart \
  "<final_output>.mp4"
```
