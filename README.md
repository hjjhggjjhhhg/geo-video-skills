# Geo Video Skills

Three end-to-end procedural geography & historical map documentary video production skills for Remotion 4 + React Three Fiber + Three.js:

- **`geo-slice-video/`** — Procedural 3D satellite relief *"slice open a map"* documentary pipeline using Esri World Imagery, AWS Mapzen Terrarium DEM, optional exaggerated hypsometric elevation relief shaders, 3D miniature moving vehicles (`PlaneModel`, `CarModel`, `TrainModel`, `BoatModel`, `IcebreakerModel`), video-first licensed landmark cutaways (Wikimedia Commons / Mixkit video first, photo fallback), synthesized BGM, and `1080×1620` viral covers.
- **`aerial-world-video/`** — Documentary-grade aerial region flight video pipeline from real Esri satellite imagery and Mapzen DEM, flight routes, licensed real-world cutaways, sentence-level narration, subtitles, and covers.
- **`city-history-map-video/`** — End-to-end pipeline for "一张地图看懂某城" Chinese historical city map documentary videos using Mapzen Terrarium DEM parchment relief, Sentinel-2/Esri basemaps, programmatic React/SVG cartography in Remotion 4, narration, and pentatonic BGM.

## Installation

## Shared Compliance Defaults

- **Video-first media sourcing**: All three skills search for licensed real-world **videos** first (Wikimedia Commons CC0/PD/CC BY & Mixkit Free License), and only fall back to real photos when no accurate video exists (in `city-history-map-video`, AI image generation is strictly a last-resort fallback).
- **Free commercial Simplified Chinese fonts only**: All templates and guidelines enforce SIL OFL 1.1 open-source Simplified Chinese fonts (`Noto Sans CJK SC` / `Source Han Sans SC`, `Noto Serif CJK SC` / `Source Han Serif SC`, `LXGW WenKai`) and forbid proprietary system fonts (`PingFang SC`, `Microsoft YaHei`, `Hiragino Sans GB`, `Songti SC`, `STSong`) to avoid commercial font copyright risks.

## Installation

Copy any skill directory into your local agent skills folder (e.g. `~/.agents/skills/`):

```bash
cp -R geo-slice-video ~/.agents/skills/
cp -R aerial-world-video ~/.agents/skills/
cp -R city-history-map-video ~/.agents/skills/
```
