---
name: aerial-world-video
description: >-
  End-to-end pipeline for producing documentary-grade aerial region videos (country,
  continent, island, province, or natural landform) from real Esri satellite imagery and Mapzen DEM:
  3D satellite map, flight route, licensed real-world video/photo cutaways tailored to each region's
  true character (landforms, cities, geology, culture, or wildlife only when defining), sentence-level
  documentary narration with real pauses, subtitles, horizontal and vertical covers, and social copy.
  Adapts duration (1–6 min) and chapter design to each place rather than copying a single country's
  template, and enforces strict geopolitical boundary safety. Supports a 16:9 documentary workflow with
  horizontal and vertical covers (a 9:16 video variant is documented), narration-only delivery (user
  adds BGM), strict CC0 / CC BY / Mixkit licensing, and a working Remotion 4 + React Three Fiber
  reference project. Use when the user asks to create a new aerial documentary for any region, adapt
  the Australia aerial documentary, or build a reusable aerial-video production pipeline.
---

# Aerial World Video — 航拍世界纪录片生产 Skill

Produce an **adaptive-length (`1–6 min`) aerial documentary** of any region: satellite map → flight route → region-authentic licensed video/photo cutaways → documentary narration with pauses → subtitles → covers → social copy. The visual language is "fly over a real place", not "slice a map". It is derived from `geo-slice-video` and reuses its data/render engineering patterns, while letting every country tell **its own** story.

> **Two Core Design Principles**:
> 1. **一国一魂，时长与内容因地制宜（宁短勿水）**：不要把澳大利亚的“辽阔疆域 + 7 种奇特动物 + 3–6 分钟”模板生搬硬套到新西兰、冰岛、日本或新加坡！每个国家先提炼 **1–3 个最不可替代的特征支柱**（火山/峡湾、岛弧城市、季风地貌、历史人文、或仅在生态极具代表性时才做野生动物），再按内容密度定 **1–2 分钟 / 2–3.5 分钟 / 3.5–6 分钟**时长。
> 2. **地缘政治红线预检，绝不试探边界**：面对存在领土/边界争议的国家（如印度麦克马洪线与克什米尔、无官方 GS 底图的中国、俄乌、巴以等），先做风险预检，**默认切向无国界自然地理单元**（`mask.mode = "all-land"` + `softGeoClipPx` 柔边），绝不拿 Natural Earth 政区国界踩雷。

**Default output**: `1280×720` / 30fps / H.264, narration-only audio (no BGM), horizontal `1920×1080` cover + vertical `1080×1920` cover, `CREDITS.md`, `README`, and platform copy. The reference composition is 16:9; a 9:16 video variant is documented in `references/remotion_pipeline.md` (it needs composition/HUD re-layout, not just a width change).

---

## When to use / not use

**Use for**

- "做一条航拍新西兰/冰岛/日本/瑞士/加拿大/印度半岛的纪录片"
- "把澳大利亚那条航拍视频的引擎复用到另一个地区（按新地区特点重新设计节奏和内容）"
- "做一个可复用的航拍地域视频流水线"
- "要无 BGM 的旁白版，我自己加音乐"

**Do not use for**

- Map-slice / terrain cross-section videos → use `geo-slice-video`.
- Pure photo slideshows or stock-footage montages with no map.
- Videos that require copyrighted film/TV/YouTube footage.
- High-dispute full political maps using raw Natural Earth borders (see `references/geopolitical_safety.md`).

---

## Included assets

| Resource | Purpose |
| --- | --- |
| [scripts/build_region_data.py](./scripts/build_region_data.py) | Esri satellite + Mapzen DEM → LAEA texture, 16-bit DEM, land mask (`countries` or borderless `all-land` + `softGeoClipPx`), places/route vectors, QA preview, **built-in geopolitical guardrail** |
| [scripts/build_documentary_audio.py](./scripts/build_documentary_audio.py) | `script.json` → sentence-level edge-tts, pauses, warm documentary voice chain, `doc_script_data.json`, narration WAV/MP3 |
| [scripts/fetch_licensed_media.py](./scripts/fetch_licensed_media.py) | Wikimedia Commons + Mixkit search, license filtering, download, 720p normalisation, `CREDITS.md` |
| [references/geopolitical_safety.md](./references/geopolitical_safety.md) | **Mandatory Pre-Check!** 3-tier border risk grading, India McMahon Line/Kashmir & China GS rules, borderless reframing |
| [references/region_recipes.md](./references/region_recipes.md) | Region blueprints by signature pillars & adaptive duration: New Zealand, Iceland, Peninsular India (safe borderless), Japan, Switzerland/Singapore, Canada, China (GS), USA, Europe, Australia |
| [references/data_and_map.md](./references/data_and_map.md) | LAEA/bounds/zoom/mask/`softGeoClipPx`/DEM contracts, camera coordinates, common data bugs |
| [references/script_and_voice.md](./references/script_and_voice.md) | Adaptive duration tiers (1–6 min), country-first act structures, documentary copy rules, pauses, voice profiles, subtitles |
| [references/media_licensing.md](./references/media_licensing.md) | Allowed sources, license matrix, search/download, review, attribution, banned sources |
| [references/remotion_pipeline.md](./references/remotion_pipeline.md) | Engine architecture, data contracts, camera keyframes, video-layer pitfall, render/mux |
| [references/visual_qa.md](./references/visual_qa.md) | Five mandatory gates with checklists (duration tier & geopolitical checks included) |
| [references/social_pack.md](./references/social_pack.md) | Titles, descriptions, hashtags, cover copy, A/B |
| [templates/region_config.example.json](./templates/region_config.example.json) | Working New Zealand data config |
| [templates/script.example.json](./templates/script.example.json) | Working 10-beat New Zealand documentary script |
| [templates/reference-australia/](./templates/reference-australia/) | **Runnable** reference project (source only): 3D map, video cutaways, HUD, covers, audio scripts |
| [templates/reference-australia/MIGRATION.md](./templates/reference-australia/MIGRATION.md) | 12-step checklist to adapt the reference project to a new region |

---

## Prerequisites

```bash
node -v && npm -v && python3 -V && ffmpeg -version | head -n 1
python3 -c "import numpy, cv2, scipy, PIL; print('Python stack OK')"
python3 -c "import edge_tts; print('edge-tts OK')"
```

Required: Node ≥ 18, Python 3 with `numpy`, `opencv-python` (`cv2`), `scipy`, `Pillow`, `edge-tts`; `ffmpeg`/`ffprobe`; network access to Esri/Mapzen/Wikimedia/Mixkit; **free commercial Simplified Chinese fonts** (`Noto Sans CJK SC` / `Source Han Sans SC`, SIL OFL 1.1 — e.g. `fonts-noto-cjk` on Linux or Source Han Sans SC on macOS).

If `cv2` or `edge-tts` is missing:

```bash
python3 -m pip install --user opencv-python-headless edge-tts
```

---

## Output contract

```
<WORKSPACE>/<region>-aerial/
  region_config.json
  script.json
  media_manifest.json
  CREDITS.md
  README.md
  public/
    data/region_satellite.jpg
    data/region_dem_16bit.png
    data/region_dem_float.bin
    data/region_vectors.json
    videos/*.mp4
    photos/*.jpg
    audio/master_audio.mp3
    audio/narration.wav
  src/
    doc_script_data.json
    timeline.ts
    ... (reference engine)
  out/
    raw_video.mp4
    cover.jpg
    cover_vertical.jpg
  ../航拍<地区>_纪录片.mp4
```

The **single source of truth for time** is `src/doc_script_data.json`: acts, beats, subtitles, media events, end credit. Never hard-code subtitle times in components.

---

## Phase 0 — Geopolitical Pre-Check & Region-First Brief (Mandatory!)

Before writing any config or script, settle **6 decisions**:

1. **Geopolitical Boundary Pre-Check** — Read `references/geopolitical_safety.md` FIRST:
   - **Tier 0 (Low risk)**: Proceed cleanly.
   - **Tier 1 (Local edge dispute, e.g. Japan Northern Territories / Dokdo)**: Exclude disputed islands from `bboxLonLat`, route, pins, and copy.
   - **Tier 2 (High sensitivity — e.g. India [McMahon Line / 藏南 & Kashmir], China without official GS GeoJSON, Pakistan, Russia/Ukraine, Israel/Palestine)**: **STOP and alert the user!** Default to a **borderless natural-geography pivot** (`mask.mode = "all-land"` + `geoClipPolygonLonLat` + `softGeoClipPx`, e.g. **「印度半岛 · 西高止山与季风」** south of 22°N) or ask whether to switch to an undisputed region.
2. **Region Character Pillars (1–3 Signature Traits)**: What makes THIS place unmistakably itself?
   - Geology/Volcanoes/Rifts? Glaciers/Fjords? Coastline/Islands? Monsoon/Climate? Mountain-compressed Cities/Culture? Endemic Wildlife (**ONLY** if wildlife truly defines this region like Australia or East Africa — **never** force a wildlife quota on New Zealand, Iceland, Japan, or Singapore!).
3. **Adaptive Duration Tier (宁短勿水)**: Match runtime to real content density, not a rigid quota:
   - **精炼短片 (`1–2 min` / `60–120s`)**: Compact islands, city-states, focused natural wonders (e.g. Singapore, Iceland highlight, tight New Zealand, Swiss Alps). `2–3` chapters, `6–10` beats.
   - **标准纪录片 (`2–3.5 min` / `120–210s`)**: Distinctive mid-size nations/peninsulas (e.g. New Zealand, Japan, Italy, Norway, Peninsular India). `3–4` chapters, `8–14` beats.
   - **宏大长片 (`3.5–6 min` / `210–360s`)**: Vast continents / huge countries with rich multi-biome spans (e.g. Australia, USA, Canada, Europe, Africa). `4–5` chapters, `14–22` beats.
4. **Aspect**: 16:9 landscape (default) or 9:16 vertical (requires HUD/camera re-layout; see `references/remotion_pipeline.md`).
5. **Language & voice**: Chinese (default `zh-CN-YunjianNeural`), English, bilingual subtitles?
6. **BGM policy**: narration-only (default) or user-supplied BGM. **Never** bake a BGM into the narration stem unless asked.

Record all decisions (including risk tier, duration tier, and signature pillars) in `README.md` and `script.json`.

---

## Phase 1 — Region research & configs

1. Consult `references/region_recipes.md` as a flexible starting point (customize freely!) and lock:
   - one-sentence thesis (`4–10` chars) capturing THIS region's soul,
   - `2–5` chapters, `2–4` beats each, sized to your Phase 0 duration tier,
   - `3–10` region-authentic visual cutaways (landforms, architecture, geology, culture — wildlife **optional**, zero forced quota!),
   - a smooth flight route (`8–20` points, closed or clean traverse) staying completely clear of disputed borders.
2. Write `region_config.json` from `templates/region_config.example.json`:
   - LAEA center, bounds, texture width/zoom, download bbox,
   - elevation min/max/refPeak,
   - mask: `countries` for Tier-0 nations, OR `all-land` (+ optional `geoClipPolygonLonLat` + `softGeoClipPx: 100–140`) for continents, subregions, and border-sensitive natural units,
   - `6–16` places matching actual stops, `8–20` route points.
3. Write `script.json` from `templates/script.example.json`:
   - `config` (voice/pauses/profile),
   - `beats` with `lines` (sentences) and optional `media`.

**Do not** start rendering before the data and script JSON exist.

---

## Phase 2 — Build real data + Gate 1

```bash
cd "<WORKSPACE>/<region>-aerial"
python3 ~/.agents/skills/aerial-world-video/scripts/build_region_data.py \
  --config region_config.json --project-dir .
```

*(Note: If `mask.mode = "countries"` targets a Tier-2 disputed country using raw Natural Earth, the script automatically stops and explains how to switch to borderless `"all-land"` mode or supply `customCountriesGeojson`.)*

Outputs `public/data/region_*` and `raw_data/preview_region_qa.jpg`.

**MANDATORY GATE 1**: open the preview and check:

- target land complete, ocean margin or smooth soft fade on all four sides,
- **Geopolitical check**: zero controversial political borders, route/pins stay completely clear of disputed areas,
- no wrong neighbouring country / stray island,
- smooth route not cutting awkwardly through main peaks,
- landmark dots in the right places,
- `DEM max` near the region's highest peak.

If it fails, change `bounds` / `download` / `mask` / `zoom` and rerun. See `references/data_and_map.md`.

---

## Phase 3 — Script, voice, pauses + Gate 2

```bash
python3 ~/.agents/skills/aerial-world-video/scripts/build_documentary_audio.py \
  --script script.json --project-dir .
```

Outputs:

- `public/audio/narration.wav` (lossless stem for the user's BGM),
- `public/audio/master_audio.mp3` (narration only),
- `src/doc_script_data.json` (acts/beats/subtitles/media/end credit),
- `raw_data/narration_manifest.json` (sentence timings).

**MANDATORY GATE 2**: check duration matches your **Phase 0 target tier** (anywhere from `60s` compact to `360s` continental — do NOT pad a tight 2-min film!), zero filler beats, geopolitical neutrality verified, no orphan subtitles ("米"/"市"), sentence pauses `0.4–0.7 s`, chapter gaps `1.2–1.8 s`, no BGM, end credit after `2–3 s` hold.

Voice profiles: `warm` (default, reference Australia v1), `bright` (more presence, less sibilance), `neutral`. Details in `references/script_and_voice.md`.

---

## Phase 4 — Licensed media + Gate 3

Search:

```bash
python3 ~/.agents/skills/aerial-world-video/scripts/fetch_licensed_media.py \
  search-wikimedia --query "Milford Sound" --kind video --intitle --limit 20

python3 ~/.agents/skills/aerial-world-video/scripts/fetch_licensed_media.py \
  search-mixkit --category glacier --limit 30
```

Review thumbnails/first frames, then write `media_manifest.json` (see `references/media_licensing.md`) and download:

```bash
python3 ~/.agents/skills/aerial-world-video/scripts/fetch_licensed_media.py \
  download --manifest media_manifest.json --project-dir . --duration 12
```

Rules:

- Only CC0 / Public domain / CC BY 1.0–4.0 / Mixkit Free License.
- **Never** CC BY-SA, NC, ND, unknown, watermarked, film/TV/YouTube rips.
- **Video-first, photo-fallback**: Always search for real licensed **videos** first (`search-wikimedia --kind video` and `search-mixkit`); only fall back to `--kind photo` when no accurate licensed video exists.
- **Never** use a wrong landmark or irrelevant animal clip to fill a gap. If no accurate licensed video exists, fall back to a verified CC0/CC BY photo or let the 3D satellite map carry the beat.
- CC BY requires on-screen end-card attribution and `CREDITS.md`. Do not remove.

**GATE 3**: every clip's location is correct and authentic to this region's pillars, no watermark, 1280×720/30fps/no audio, photos 1600×900, credits complete.

---

## Phase 5 — Set up the Remotion project

Copy the reference project:

```bash
cp -R ~/.agents/skills/aerial-world-video/templates/reference-australia \
  "<WORKSPACE>/<region>-aerial"
cd "<WORKSPACE>/<region>-aerial"
npm install
```

Then follow `templates/reference-australia/MIGRATION.md` exactly:

1. `src/dataLoader.ts` → `data/region_*`.
2. `src/geo.ts` → `WORLD_W = WORLD_H * meta.aspect`, `REF_PEAK = meta.refPeak`, `BASE_ELEV_HEIGHT` tuned.
3. `src/types.ts` names (optional).
4. **Rewrite `src/timeline.ts`**: camera keyframes, acts, `addPlace` calls, chapter titles from `DOC_DATA.acts`.
5. `src/components/CinemaHud.tsx`: new region title, subtitle, end-credit credits (add `仅作自然地貌示意 · 不涉及行政边界` when using borderless mode); keep the video branch exactly as is.
6. `src/AerialRegionComposition.tsx` + `src/Root.tsx` composition/still IDs.
7. Covers: `RegionCoverStill` (1920×1080) + `RegionVerticalCover` (1080×1920) — adapt card count (`2–4`) and card topics to THIS region's pillars (not copied Australia animal cards!).
8. `package.json` scripts use `AerialRegion` / `RegionCover` / `RegionVerticalCover`.

Reference project data contracts and the video-layer pitfall are in `references/remotion_pipeline.md`.

---

## Phase 6 — Covers + social copy

- Horizontal cover: 1920×1080, title left, map right, `3–4` region-authentic content cards.
- Vertical cover: 1080×1920, title top, map middle, `2–3` region-authentic content cards.
- Use `npx remotion still out/bundle RegionCover out/cover.jpg ...` and `RegionVerticalCover`.
- Title/description/hashtags: use `references/social_pack.md`; write them into `README.md` and `SOCIAL_COPY.md`.

Cover rules:

- safe top/bottom; text not clipped;
- no "4K" unless the output is 4K;
- thesis + region name + one concrete promise (geopolitically neutral; add `自然地貌示意` when borderless).

---

## Phase 7 — Still audit + Gate 4

```bash
npx tsc --noEmit
npx remotion bundle src/index.ts --out-dir=out/bundle
# render 8-12 stills covering intro, every chapter, 2+ video cutaways, cover, end credit
```

**MANDATORY GATE 4**: open every still and check title/subtitle collisions, black video frames, pin overflow, photo crop, geopolitical boundary safety, end-credit legibility, cover overflow. See `references/visual_qa.md`.

---

## Phase 8 — Render, mux, Gate 5

```bash
npx remotion render out/bundle AerialRegion out/raw_video.mp4 \
  --codec=h264 --crf=18 --pixel-format=yuv420p --gl=angle --concurrency=4

ffmpeg -y -i out/raw_video.mp4 -i out/cover_vertical.jpg \
  -map 0:v:0 -map 0:a:0 -map 1:v:0 \
  -c:v:0 copy -c:a copy -c:v:1 copy \
  -disposition:v:1 attached_pic -movflags +faststart \
  "../航拍<地区>_纪录片.mp4"
```

**Do not add `-shortest`** (it truncates with `attached_pic`).

**MANDATORY GATE 5**: `ffprobe` streams/duration, play end-to-end, no black frames, audio narration-only, end credit intact, loudness ≈ `-19 LUFS / -2.9 dBTP` for narration-only.

---

## Phase 9 — Delivery

Deliver:

- final MP4 with attached vertical cover,
- horizontal cover JPG,
- vertical cover JPG,
- `narration.wav` for the user's BGM mix,
- `CREDITS.md`,
- `README.md` with rebuild commands, BGM advice, known trade-offs,
- title/description/hashtags (`SOCIAL_COPY.md`).

---

## Non-negotiable guardrails

1. **Never probe geopolitical boundaries.** Run Phase 0 pre-check (`references/geopolitical_safety.md`). Never use raw Natural Earth political cutouts for Tier-2 border-sensitive nations (India McMahon Line/Kashmir, China, etc.) — switch to borderless natural geography (`all-land` + `softGeoClipPx`) or official compliant data.
2. **Region-first duration & pillars (no padding, no forced wildlife quota).** Size runtime (`1–6 min`) and chapters to what genuinely defines that country.
3. **Video-first, no unlicensed media.** Always search licensed **videos** first (`--kind video` / Mixkit) before falling back to photos. CC0 / PD / CC BY / Mixkit only. No CC BY-SA/NC/ND, no unknown, no film/TV/YouTube rips.
4. **No wrong landmark.** A missing shot is better than a fake location.
5. **No `useFrame()` in React Three Fiber.** All animation from `useCurrentFrame()`.
6. **`WORLD_W = WORLD_H * meta.aspect`.** Never hard-code the Australia 13.333 width.
7. **Video layer must use `<Sequence>` + `<Video>` + `trimBefore` in frames.** Otherwise black/frozen video.
8. **Free commercial Simplified Chinese fonts only (zero font copyright risk).** Use SIL OFL 1.1 fonts (`Noto Sans CJK SC` / `Source Han Sans SC` / `Noto Sans SC`). Never use copyrighted proprietary fonts (`PingFang SC`, `Microsoft YaHei`, `Hiragino Sans GB`, `STSong`, etc.).
8. **No `-shortest` when muxing the cover.** It truncates the film.
9. **Audio is narration-only by default.** No BGM baked in; the user adds their own.
10. **Always pass Gates 1–5.** Visual bugs are seconds to fix as stills, minutes as full renders.
11. **Keep CC BY credits** in the end card and `CREDITS.md`.
12. **Don't claim 4K/8K** unless the delivered file really is that resolution.
