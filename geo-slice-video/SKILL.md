---
name: geo-slice-video
description: >-
  End-to-end procedural pipeline for producing viral 3D satellite relief "slice open a map"
  geography documentary videos (e.g., slicing Europe along 10°E, USA along 38°N, South America
  along 18°S, Russia multi-cut, New Zealand, Iceland, Japan, Africa, Australia, Peninsular India
  borderless terrain, or provinces) using real Esri satellite imagery, optional exaggerated
  hypsometric elevation relief shaders, AWS Mapzen Terrarium DEM elevation, Three.js procedural
  3D moving vehicles (planes, cars, articulated trains, river boats, icebreakers) replacing
  vector arrows, Remotion, Wikimedia real landmark photography cutaways, synthesized documentary
  BGM, a dedicated 1080x1620 viral cover, and co-production end credits. Adapts runtime and story
  modules to each region's real character and enforces strict geopolitical boundary safety.
  Use when the user asks to create, batch-produce, or replicate a 3D satellite terrain
  slice/topography explainer video for any continent, country, island, or natural landform.
---

# Geo-Slice 3D Documentary Video Production Skill

Produce broadcast-grade vertical (`2:3`, `720×1080` @ 30fps) 3D satellite terrain slice explainer videos — complete with real elevation cross-sections, synchronized 2D elevation profile cards, optional animated rivers or signature geological highlights, real landmark photo cutaways, procedural stereo BGM, a dedicated `1080×1620` cover poster (also embedded into the MP4), and a cinematic co-production end credit card.

> **Two Core Design Principles**:
> 1. **一地一策，拒绝死板套模板**：时长、幕数、河流、剖面与实景图数量全部由该地区的**真实地理体量与核心卖点**决定（例如新西兰或冰岛做 45–60s 紧扣火山/冰川/峡湾，不硬凑大陆级 3 带 4 河；美国/南美/欧洲才展开到 75–105s）。**宁短勿水，突出每个国家/地区最不可替代的特点。**
> 2. **地缘政治红线预检，绝不试探边界**：面对存在活跃领土或边界争议的国家（如印度麦克马洪线与克什米尔、无官方 GS 底图的中国、俄乌、巴以等），先做风险预检，**默认切向无国界自然地理单元**（`mask.mode = "all-land"` + `drawPoliticalBorders = false`），绝不拿 Natural Earth 政区国界踩雷。

---

## Included Assets & References

Always consult the reference files before writing region configs or camera timelines:

- **Executable Pipeline Scripts**:
  - [scripts/build_region_data.py](./scripts/build_region_data.py) — Universal LAEA reprojection, tile fetcher (Esri Imagery + Mapzen Terrarium DEM), land-clipped zone texture builder, continuous river exporter, 4-panel QA generator, **`all-land` borderless mode + soft edge fading**, and **built-in geopolitical guardrail**. Supports both `meridian` (N–S) and `parallel` (W–E) slicing.
  - [scripts/fetch_landmark_photos.py](./scripts/fetch_landmark_photos.py) — **Video-first** Wikimedia Commons & Mixkit landmark media searcher (defaults to `--kind video`, falls back to `--kind photo` with valid `1280px`/`1920px` widths, enforces CC0/PD/CC BY/Mixkit licenses) + 2:3 vertical focal cropper (`900×1350` for both MP4 videos & JPEG photos) + review strip builder.
  - [scripts/synthesize_doc_bgm.py](./scripts/synthesize_doc_bgm.py) — Zero-copyright procedural stereo electronic documentary BGM synthesizer synced to **any duration** (auto-scaling musical arc or explicit custom transition timestamps).
- **Technical & Creative Manuals**:
  - [references/geopolitical_safety.md](./references/geopolitical_safety.md) — **Mandatory Pre-Check!** 3-tier border risk grading, McMahon Line / Kashmir / China GS / global dispute rules, borderless natural-geography reframing, and script guardrail behavior.
  - [references/region_recipes.md](./references/region_recipes.md) — Flexible geographic blueprints for New Zealand, Iceland, Peninsular India (safe borderless example), USA, Europe, South America, Africa, Japan, Australia, China (GS compliance), and provinces.
  - [references/architecture_and_math.md](./references/architecture_and_math.md) — LAEA projection math, dual-axis (`meridian` vs `parallel`) camera right-hand checks, 2:3 camera framing distance formula, 16-bit RG DEM carry-free GLSL decoding, and shared elevation curves.
  - [references/storyboard_and_hud_spec.md](./references/storyboard_and_hud_spec.md) — Adaptive duration tiers (35–105s), modular country-first narrative builder, non-destructive photo cutaway time mapper, visual design tokens, flexible cover layout spec, and end credit spec.
  - [references/visual_audit_and_pitfalls.md](./references/visual_audit_and_pitfalls.md) — Mandatory two-gate visual QA checklist + every hard-won production bugfix (including geopolitical & template-padding pitfalls).
- **Reusable Project Starter**:
  - [templates/region_config.example.json](./templates/region_config.example.json) — Complete working USA (`parallel` 38.5°N) config example.
  - [templates/remotion-starter/](./templates/remotion-starter/) — Ready-to-copy Remotion 4 + React Three Fiber + Three.js engine with dual-axis `RegionTerrainMesh.tsx` (with built-in optional exaggerated hypsometric elevation relief shading `hypsoStrength`), `SliceCurtain.tsx`, `Vehicles3D.tsx` (5 procedural 3D miniature models: `PlaneModel`, `CarModel`, `TrainModel`, `BoatModel`, `IcebreakerModel`), `TerrainOverlays3D.tsx` (supports `cutLineSurveyPlane`, `useRiverBoats`, `divider.showCar`, and custom `vehicleTracks`), `ElevationProfileCard.tsx`, `PhotoCutaway.tsx`, `EndCreditCard.tsx`, and `playback.ts`.

---

## Prerequisites Check

Before starting a new region, verify local tooling:
```bash
node -v && npm -v && python3 -V && ffmpeg -version | head -n 1
python3 -c "import numpy, cv2, scipy; print('Python stack OK')"
```
Required: Node ≥ 18, Python 3 with `numpy`, `opencv-python` (`cv2`), `scipy`, `ffmpeg` / `ffprobe`, and **free commercial Simplified Chinese fonts** (`Noto Sans CJK SC` / `Source Han Sans SC`, SIL OFL 1.1).

---

## End-to-End Production Procedure (Phase 0 + 8 Phases)

### Phase 0: Geopolitical Pre-Check & Country-First Design Brief (Mandatory Before Touching Data!)
1. **Geopolitical Boundary Pre-Check** — Read [references/geopolitical_safety.md](./references/geopolitical_safety.md) and classify the requested region:
   - **Tier 0 (Low Risk)**: Proceed normally (island nations, stable borders, continental `all-land`).
   - **Tier 1 (Local Edge Dispute, e.g., Japan Northern Territories / Dokdo)**: Exclude disputed edge islands from mask, camera, and copy.
   - **Tier 2 (High Geopolitical Sensitivity — e.g., India [McMahon Line / 藏南 & Kashmir], China without official GS GeoJSON, Pakistan, Russia/Ukraine, Israel/Palestine)**: **STOP and alert the user before building data!** Propose either:
     - **Borderless Natural Geography Pivot (Default Recommended)**: Reframe to an undisputed natural landform (`mask.mode = "all-land"`, `mask.drawPoliticalBorders = false`, soft edge fading, zero political borders/pins/slice lines near disputed areas — e.g., **「印度半岛 · 西高止山与德干高原」** south of 23°N instead of a full India political cutout); OR
     - **Official Compliant GeoJSON** (China GS standard map + 南海诸岛 inset); OR
     - **Switch to an undisputed, visually dramatic geography topic**.
2. **Choose Adaptive Duration & Country-First Modules** — Read [references/storyboard_and_hud_spec.md](./references/storyboard_and_hud_spec.md) and match runtime to the region's actual geographic complexity (do NOT force every country into 75s / 3 belts / 4 rivers / 5 photos!):
   - **Compact / Island / Single-Wonder (`35–60s`)**: e.g., New Zealand, Iceland, Switzerland, single province/peak-to-sea drop → `2–3` feature acts, `1–2` transects, `0–2` rivers (skip rivers finale if not defining!), `2–4` landmark photos.
   - **Mid-Size Nation / Classic Contrast (`55–80s`)**: e.g., Japan, Australia, Chile, Peninsular India (Western Ghats–Deccan) → `2–4` feature acts, `1–2` transects, optional rivers or monsoon/volcanic finale, `3–5` landmark photos.
   - **Continental / Multi-System Epic (`75–105s`)**: e.g., USA, Europe, South America, Africa, compliant China → `3–4` feature acts, `2–3` transects, continental rivers finale, `4–6` landmark photos.
3. **Define THIS Region's Unique Identity**: Pick the 1–3 geographic traits that make this place unmistakably itself (e.g., *Volcanoes & Glacial Fjords* for New Zealand, *Mid-Atlantic Rift* for Iceland, *Monsoon Wall & Basalt Plateau* for Peninsular India, *Ancient Isolated Shield* for Australia, *Three Terraces* for China) rather than copy-pasting another country's checklist.

---

### Phase 1: Region Design & `region_config.json`
1. Consult [references/region_recipes.md](./references/region_recipes.md) as a starting reference (customize freely!) to set:
   - **Slice axis & line**: `meridian` (North–South cut) or `parallel` (West–East cut) along the region's most dramatic topographic contrast. For continental/ultra-wide regions (e.g., Russia spanning 11 time zones), consider **multi-cut choreography (2–4 physical cuts)** and **Albers Equal-Area Conic projection** so high-latitude east–west extents stay undistorted.
   - **Visual Relief Style**: Choose either natural color-graded satellite (`hypsoStrength = 0`) or **Exaggerated Hypsometric Satellite Relief (`hypsoStrength = 0.68–0.80`)** when dramatic elevation tier separation (emerald plains → golden-ochre plateaus → terracotta mountains → glacial snowcaps + subtle contour isolines + bottom HUD elevation color-scale bar) makes the topography read instantaneously.
   - **3D Miniature Vehicles Replacing Vector Arrows**: Use `Vehicles3D.tsx` (`PlaneModel`, `CarModel`, `TrainModel`, `BoatModel`, `IcebreakerModel`) to replace generic arrows/dots whenever tracing cut lines, rivers, mountain dividers, highways, iconic railways, flight corridors, or sea routes (see [architecture_and_math.md](./references/architecture_and_math.md) §8 & [storyboard_and_hud_spec.md](./references/storyboard_and_hud_spec.md) §4).
   - **Core thesis slogan** (4–8 characters): e.g., `火山北岛 · 冰川南岛`, `大西洋中脊 · 火与冰`, `西墙挡季风 · 德干阶梯`, `东西高 · 中间低`, `南北高 · 中间低`.
   - **Flexible content elements**: `2–4` feature acts (top nav pills match actual acts), `0–3` `highlightZones`, `0–N` `dividers`, `1–3` `transects`, `0–N` `mainRivers` (omit completely for non-river islands/rifts!), and `2–6` iconic real-world photos.
2. Create the workspace project folder (e.g. `<workspace>/<region>-slice-video/`) and copy the starter template:
   ```bash
   cp -R ~/.agents/skills/geo-slice-video/templates/remotion-starter "<PROJECT_DIR>"
   ```
3. Author `<PROJECT_DIR>/region_config.json` modeled on [templates/region_config.example.json](./templates/region_config.example.json).
   - Choose `tiles.zoom`: `5` for huge continents, `6` for USA/Australia/China/South Asia, `7` for Europe/New Zealand/UK, `8` for Japan/Iceland/single provinces.
   - Leave generous padding on all 4 LAEA bounds (`xMin, xMax, yMin, yMax`) so the landmass floats cleanly in space.
   - For **borderless natural-geography mode** (continents, subregions, or any border-sensitive area): set `"mode": "all-land"`, `"drawPoliticalBorders": false`, and optionally `"geoClipPolygonLonLat"` + `"softGeoClipPx": 90` / `"edgeFadeFrac": 0.10` so inland margins fade gently into deep navy with zero political borders.
   - Define `highlightZones` (up to 3 optional polygons) so `build_region_data.py` bakes coastline-clipped `region_zones.png` (never render floating 3D polygon meshes that bleed over oceans!).
   - Define `mainRivers` (only if rivers belong to the story!) as continuous source-to-mouth `lonLat` arrays (12–30 points each).

---

### Phase 2: Build Real Geographic Data & Pass Visual Gate 1A
Run the universal data builder:
```bash
python3 ~/.agents/skills/geo-slice-video/scripts/build_region_data.py \
  --config "<PROJECT_DIR>/region_config.json" \
  --project-dir "<PROJECT_DIR>"
```
*(Note: If `mask.mode = "countries"` targets a Tier-2 disputed country with raw Natural Earth, the script stops automatically and explains how to switch to borderless `"all-land"` mode or pass an official `customCountriesGeojson`.)*

**MANDATORY VISUAL GATE 1A**: Open `<PROJECT_DIR>/raw_data/preview_debug.jpg` with `read_file` and verify:
- All 4 sides of the landmass have clean dark margin or soft natural fade (no unintended flat clipping).
- **Geopolitical check**: Zero controversial/disputed political border lines, zero stray disputed territories or pins in frame.
- No stray distant island dots in the ocean corners (tune `minIslandAreaPx` or `bboxLonLat` if needed).
- The 4th panel slice elevation curve unmistakably reveals the intended thesis profile.
- Rivers (if included) and red city/landmark dots sit in exact geographic positions.

Then print exact 3D world `(x, z)` coordinates of every landmark so camera keyframes hit targets with mathematical precision:
```bash
python3 -c "
import json
d = json.load(open('<PROJECT_DIR>/public/data/region_vectors.json'))
H = 10.0; W = H * d['meta']['aspect']
print('axis:', d['meta']['sliceAxis'], 'maskMode:', d['meta'].get('maskMode'), 'sliceX:', round((d['meta']['uSlice']-0.5)*W,3), 'sliceZ:', round((d['meta']['vSlice']-0.5)*H,3))
for k, p in d['places'].items():
    print(f'{k:8s} | x={(p[\"u\"]-0.5)*W:6.2f}, z={(p[\"v\"]-0.5)*H:6.2f} | elev={p[\"elev\"]:6.1f}m | {p[\"region\"]}')
"
```

---

### Phase 3: Search, Visually Verify & Crop Real Landmark Media — Video First, Photo Fallback (Visual Gate 1B)
Select **2–6 real-world cutaways** matching your region's actual act count and signature traits (do NOT pad with weak or generic shots just to reach 5!).
1. **Search real licensed VIDEOS first** (default `--kind video` on Wikimedia Commons CC0/PD/CC BY, plus Mixkit Free License):
   ```bash
   python3 ~/.agents/skills/geo-slice-video/scripts/fetch_landmark_photos.py search --query "Milford Sound New Zealand" --kind video --limit 10
   python3 ~/.agents/skills/geo-slice-video/scripts/fetch_landmark_photos.py search-mixkit --category mountains --limit 20
   ```
   **Fallback to photos only when no accurate licensed video exists**:
   ```bash
   python3 ~/.agents/skills/geo-slice-video/scripts/fetch_landmark_photos.py search --query "Milford Sound New Zealand" --kind photo --limit 10
   ```
2. Save your selected URLs (`kind: "video"` or `"photo"`) + focal centers (`cx`, `cy` in `[0..1]`) + license metadata to `<PROJECT_DIR>/photos_manifest.json` and run:
   ```bash
   python3 ~/.agents/skills/geo-slice-video/scripts/fetch_landmark_photos.py prepare \
     --manifest "<PROJECT_DIR>/photos_manifest.json" \
     --project-dir "<PROJECT_DIR>"
   ```
   Videos are transcoded and 2:3 focal-cropped to `public/videos/<id>.mp4` (`900×1350`, 30fps, H.264, muted); fallback photos are saved to `public/photos/<id>.jpg` (`900×1350`).
3. **MANDATORY VISUAL GATE 1B**: Inspect `<PROJECT_DIR>/raw_data/photos_review_strip.jpg` (includes video preview frames and photos) with `read_file`. Replace any clip/image that is overcast, blurry, cluttered with tourists, watermarked, geographically wrong, unlicensed, or awkwardly cropped before proceeding.

---

### Phase 4: Install Dependencies & Author Region Timeline / HUD / Cover
1. Install npm packages inside `<PROJECT_DIR>`:
   ```bash
   cd "<PROJECT_DIR>" && npm install
   ```
2. Read [references/architecture_and_math.md](./references/architecture_and_math.md) and [references/storyboard_and_hud_spec.md](./references/storyboard_and_hud_spec.md), then create the 4 region-specific files inside `<PROJECT_DIR>/src/`:
   - `src/timeline.ts`: Camera keyframes (`CAMERA_KEYFRAMES`) using `smootherstep`, elevation scale curve, zone shader glows, optional divider/transect/river triggers, titles, city/landmark tags, and `PLAYBACK_CONFIG` (with your region's exact `mapCoreEndSec` and `2–6` photo cutaway timestamps).
     - **Camera Safety Rules**:
       - Hero slice camera: for `meridian`, stand West (`pos = [sliceX - 15.2, 3.3, midZ]`); for `parallel`, stand South (`pos = [midX, 3.3, sliceZ + 15.2]`). Use `elevationScale ≈ 2.0–2.2` ONLY here.
       - Close-up mountain scenes: cap `elevationScale` to `1.20–1.35`, `focusBoost` to `0.15–0.20`, and camera `y >= 5.0` (40°–50° aerial angle) to prevent jagged needle spikes!
       - Always include an intermediate arc keyframe when orbiting 90° into and out of the slice view so the camera glides around the landmass rather than cutting through it.
   - `src/components/HudOverlay.tsx`: Top **2–4 pill** nav (matching your actual modules!), main/sub titles, 3D-projected slice callout leader lines + drawn silhouette bracket, optional divider legend, 3D-projected city/peak tags (with **mandatory viewport & HUD safe-zone margin fading**), optional river tags, `ElevationProfileCard`, and neutral footer disclaimer (`仅作自然地貌示意 · 不涉及行政边界` when in borderless mode).
   - `src/RegionSliceComposition.tsx`: Composes `<ThreeCanvas>` (include `<ambientLight intensity={0.85} />` + NW `<directionalLight />` whenever rendering `Vehicles3D`!) + synchronous `<CameraRig>` (NO `useFrame()`!) + `<RegionTerrainMesh>` (pass `hypsoStrength` when using exaggerated elevation coloring) + `<SliceCurtain>` + `<TerrainOverlays3D>` (pass `cameraDist`, `cutLineSurveyPlane`, `useRiverBoats`, and optional `vehicleTracks`) + `<HudOverlay>` + `<PhotoCutaway>` + `<EndCreditCard>` (pass `disclaimer="仅作自然地貌示意 · 不涉及行政边界"` for borderless/subregion videos!) + `<Audio src={staticFile("audio/bgm.mp3")} />`.
   - `src/RegionCoverStill.tsx` & `src/Root.tsx`: Registers `<Composition id="RegionSlice" width={720} height={1080} fps={30} durationInFrames={...} />` and `<Still id="RegionCover" width={1080} height={1620} />` (cover uses `2–3` callout pillars matching the actual cross-section!).

---

### Phase 5: Synthesize Synced Documentary BGM
Compute `TOTAL_DURATION_SEC` from `PLAYBACK_CONFIG` (typically `35–105s` depending on region scale) and run:
```bash
python3 ~/.agents/skills/geo-slice-video/scripts/synthesize_doc_bgm.py \
  --duration <TOTAL_DURATION_SEC> \
  --bpm 108 \
  --impacts "<t1,t2,t3,...>" \
  --out "<PROJECT_DIR>/public/audio/bgm.mp3"
```
Align `--impacts` to the exact `videoSec` timestamps of major beat transitions (slice open, each Act entry, climax reveal, end credit reveal) — or pass `--impacts auto`. `--swell-start` and `--swell-end` auto-scale cleanly to any duration unless you override them.

---

### Phase 6: Type-Check, Bundle & Pass Visual Gate 2 (Mandatory!)
Never render the full MP4 before auditing key stills!
```bash
cd "<PROJECT_DIR>" && \
npx tsc --noEmit && \
npx remotion bundle src/index.ts --out-dir=out/bundle && \
npx remotion still out/bundle RegionCover "out/cover.jpg" --image-format=jpeg --jpeg-quality=95 --gl=angle
```
Then render 8–10 stills sampling across your actual `TOTAL_DURATION_SEC` (wipe, cut line, hero slice cross-section, each Act + elevation card, at least 2 photo cutaways, finale, end credit).

**MANDATORY VISUAL GATE 2**: Open every audit still and `out/cover.jpg` via `read_file` and check every box in [references/visual_audit_and_pitfalls.md](./references/visual_audit_and_pitfalls.md). Fix any camera framing, spike exaggeration, label overlap, geopolitical boundary leak, or cover edge-clipping now.

---

### Phase 7: Full Render & FFmpeg Finalize with Embedded Cover Art
1. Render full H.264 master via Remotion (4x concurrency with hardware ANGLE):
   ```bash
   cd "<PROJECT_DIR>" && \
   npx remotion render out/bundle RegionSlice out/raw_video.mp4 \
     --codec=h264 --crf=18 --pixel-format=yuv420p --gl=angle --concurrency=4
   ```
2. Finalize for universal platform compatibility (Douyin / Bilibili / Xiaohongshu / WeChat / iOS / QuickTime) AND embed the `1080×1620` cover poster as the MP4's built-in thumbnail (`attached_pic`):
   ```bash
   ffmpeg -y -v error \
     -i "<PROJECT_DIR>/out/raw_video.mp4" \
     -i "<PROJECT_DIR>/out/cover.jpg" \
     -map 0:v -map 0:a -map 1:v \
     -c:v:0 libx264 -preset medium -crf 20 -pix_fmt yuv420p -colorspace bt709 -color_primaries bt709 -color_trc bt709 \
     -c:a aac -b:a 192k \
     -c:v:1 mjpeg -disposition:v:1 attached_pic \
     -movflags +faststart \
     "<DELIVERY_DIR>/如果把<地区名>地图切开.mp4"
   cp "<PROJECT_DIR>/out/cover.jpg" "<DELIVERY_DIR>/如果把<地区名>地图切开_封面.jpg"
   ```

---

### Phase 8: Final Deliverable Verification
1. Verify streams via `ffprobe` (confirm `h264` 720×1080 30fps, `aac` stereo audio matching exact duration, and `mjpeg` 1080×1620 with `DISPOSITION:attached_pic=1`).
2. Inspect the final MP4 via `read_file` (or extracted check frames) to confirm smooth end-to-end playback, clean photo transitions, and intact end credit screen.
3. Deliver clickable links to both `<地区名>地图切开.mp4` and `<地区名>地图切开_封面.jpg`.

---

## Non-Negotiable Guardrails Summary
- **Never probe geopolitical boundaries**: Run Phase 0 pre-check (`references/geopolitical_safety.md`). Never use raw Natural Earth political cutouts for disputed-border nations (India McMahon Line/Kashmir, China, etc.) — pivot to borderless natural geography (`all-land` + `drawPoliticalBorders: false`) or official compliant data.
- **Region-first pacing (no template padding)**: Match duration (`35–105s`), act count (`2–4`), rivers (`0–N`), transects (`1–3`), and photos (`2–6`) to each region's real character.
- **Zero `useFrame()`** in React Three Fiber; every animation must derive purely from `useCurrentFrame()`.
- **System Chrome on macOS** (`remotion.config.ts`) to prevent `icudtl.dat` GPU crashes in Unicode paths.
- **Exact GLSL/TS parity** on `shapeElevation()` and 16-bit integer-texel DEM decoding.
- **Coastline-locked zone masks** (`region_zones.png`), never raw floating polygons over water.
- **Video-first licensed media**: Always search licensed **videos** first (`--kind video` / `search-mixkit`) and fall back to `--kind photo` only when no accurate video exists. Only CC0 / Public domain / CC BY / Mixkit Free License.
- **Free commercial Simplified Chinese fonts only**: Use SIL OFL 1.1 fonts (`Noto Sans CJK SC` / `Source Han Sans SC` / `Noto Sans SC`). Never use copyrighted system fonts (`PingFang SC`, `Microsoft YaHei`, `Hiragino Sans GB`, etc.).
- **Always pass Visual Gates 1A, 1B, and 2** via `read_file` before running full MP4 rendering.
