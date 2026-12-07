# Geo Video Skills

Two end-to-end procedural geography documentary video production skills for Remotion 4 + React Three Fiber + Three.js:

- **`geo-slice-video/`** — Procedural 3D satellite relief *"slice open a map"* documentary pipeline using Esri World Imagery, AWS Mapzen Terrarium DEM, optional exaggerated hypsometric elevation relief shaders, 3D miniature moving vehicles (`PlaneModel`, `CarModel`, `TrainModel`, `BoatModel`, `IcebreakerModel`), Wikimedia Commons landmark cutaways, synthesized BGM, and `1080×1620` viral covers.
- **`aerial-world-video/`** — Documentary-grade aerial region flight video pipeline from real Esri satellite imagery and Mapzen DEM, flight routes, licensed real-world cutaways, sentence-level narration, subtitles, and covers.
- **`city-history-map-video/`** — End-to-end pipeline for "一张地图看懂某城" Chinese historical city map documentary videos using Mapzen Terrarium DEM parchment relief, Sentinel-2/Esri basemaps, programmatic React/SVG cartography in Remotion 4, narration, and pentatonic BGM.

## Installation

Copy either skill directory into your local agent skills folder (e.g. `~/.agents/skills/`):

```bash
cp -R geo-slice-video ~/.agents/skills/
cp -R aerial-world-video ~/.agents/skills/
cp -R city-history-map-video ~/.agents/skills/
```
