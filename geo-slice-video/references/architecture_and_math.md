# 3D Architecture, Coordinate Systems, and Math Reference

This document locks down the exact geometric and shader math required so that 3D terrain, slice curtains, rivers, transect lines, and 2D screen-projected labels align with **sub-pixel accuracy** for any region on Earth.

---

## 1. Unified LAEA Projection & World Coordinates

Never feed raw Web Mercator directly into a 3D continental model — Mercator inflates high latitudes (`cos(36°)/cos(70°) ≈ 2.36×`), distorting continents.

Instead, `scripts/build_region_data.py` reprojects Esri World Imagery + Mapzen Terrarium DEM + GeoJSON vectors into a **Lambert Azimuthal Equal-Area (LAEA)** plane centered at `(lon0, lat0)`:

- **Forward** `(\lambda, \varphi) -> (x, y)` (unit sphere radians, 1 rad ≈ 6371 km):
  - `k' = sqrt(2 / (1 + sin(lat0)*sin(lat) + cos(lat0)*cos(lat)*cos(lon - lon0)))`
  - `x = k' * cos(lat) * sin(lon - lon0)`
  - `y = k' * (cos(lat0)*sin(lat) - sin(lat0)*cos(lat)*cos(lon - lon0))`
- **Key Property**:
  - Along `lon = lon0`, `x === 0` (perfectly straight North–South line).
  - Along `y = 0`, the horizontal cut passes cleanly through `(lon0, lat0)` East–West.

### Mapping UV -> Three.js Right-Handed World Space
Given texture aspect `aspect = texW / texH = (xMax - xMin) / (yMax - yMin)`:
- Fix `WORLD_H = 10.0`, `WORLD_W = 10.0 * aspect`.
- Build `PlaneGeometry(WORLD_W, WORLD_H, 540, 430)` and immediately bake `geom.rotateX(-Math.PI / 2)` so vertex positions are directly in world coordinates:
  - `+X` = East, `-X` = West
  - `+Y` = Up (Elevation)
  - `-Z` = North (`v_img = 0`, WebGL `uv.y = 1.0`)
  - `+Z` = South (`v_img = 1`, WebGL `uv.y = 0.0`)
- Unique conversion from normalized image UV `(u, v)` (`u ∈ [0,1]` West→East, `v ∈ [0,1]` North→South):
  ```ts
  x = (u - 0.5) * WORLD_W
  z = (v - 0.5) * WORLD_H
  ```

---

## 2. Dual-Axis Slicing Camera & Clipping Rules

Choose `slice.axis` based on the region's dominant topographic gradient:

### Mode A: `meridian` (North–South Cut, e.g. Europe 10°E, Africa 25°E)
- **Cut plane**: `X = sliceWorldX = (uSlice - 0.5) * WORLD_W`
- **Hidden side**: West half (`vWorldPos.x < sliceWorldX`) smoothly fades out when `sliceProgress: 0 -> 1`.
- **Curtain normal**: Faces West (`-X`).
- **Hero slice camera**: Placed to the **West** looking East (`pos = [sliceWorldX - dist, 3.2..3.8, centerZ]`, `target = [sliceWorldX, 0.15, centerZ]`).
- **Right-hand screen verification**: `forward = (+1, 0, 0)`, `up = (0, 1, 0)` ⇒ `right = forward × up = (0, 0, +1)` (**South is on the right, North is on the left!**).

### Mode B: `parallel` (West–East Cut, e.g. China 35°N, USA 38°N, South America 20°S, Australia 26°S)
- **Cut plane**: `Z = sliceWorldZ = (vSlice - 0.5) * WORLD_H`
- **Hidden side**: South half (`vWorldPos.z > sliceWorldZ`) smoothly fades out when `sliceProgress: 0 -> 1`.
- **Curtain normal**: Faces South (`+Z`).
- **Hero slice camera**: Placed to the **South** looking North (`pos = [centerX, 3.2..3.8, sliceWorldZ + dist]`, `target = [centerX, 0.15, sliceWorldZ]`).
- **Right-hand screen verification**: `forward = (0, 0, -1)`, `up = (0, 1, 0)` ⇒ `right = forward × up = (+1, 0, 0)` (**East is on the right, West is on the left!**).

---

## 3. Exact Camera Framing Distance Formula (2:3 Vertical Video)

For `720×1080` (`aspect = 0.6667`) and `fov = 36°–38°`:
- Half horizontal FOV tangent: `tanHalfW = tan(fov / 2) * (width / height)`
  - At `fov = 38°`: `tanHalfW = 0.3443 * 0.6667 = 0.2295`
  - At `fov = 36°`: `tanHalfW = 0.3249 * 0.6667 = 0.2166`
- To frame a continent or slice of world span `S` across `85%` of screen width:
  ```
  distance ≈ (S / 2) / (0.85 * tanHalfW) ≈ S * 2.55
  ```
- **Quick sanity numbers**:
  - Full continent overview (`S ≈ 8.0–9.0` world units): `dist ≈ 19–22` (e.g. `y = 17.5, z = 9.5`).
  - Slice cross-section (`S ≈ 5.8–6.8` world units): `dist ≈ 14.5–16.5`, height `y ≈ 3.1–3.8` (`~12°` oblique pitch so the back half of the continent recedes dramatically behind the geological curtain!).
  - Close-up mountain/basin tour (`S ≈ 2.6–3.4` world units): `dist ≈ 6.5–8.5`, height `y ≈ 5.2–7.5` (`~45°` majestic aerial angle — **never dive below `y = 4.2` near tall peaks!**).

---

## 4. Exact 16-Bit RG DEM Decoding (Zero Carry Artifacts)

`region_dem_16bit.png` stores:
- `R` = high byte of `uint16` elevation
- `G` = low byte of `uint16` elevation
- `B` = anti-aliased land mask (`0..255`)

**CRITICAL**: Never rely on hardware bilinear filtering across `R` and `G` directly — where `R` carries from `k` to `k+1` (`G: 255 -> 0`), GPU linear interpolation creates huge vertical spike seams!
Instead:
1. Load `demTexture` with `colorSpace = THREE.NoColorSpace` and `generateMipmaps = false`.
2. In GLSL, decode 4 integer texel centers individually and manually bilinear-mix the decoded floats:
   ```glsl
   vec2 f = uv * uTexSize - 0.5;
   vec2 i0 = floor(f);
   vec2 frac = fract(f);
   // fetch (i0 + 0.5), (i0 + vec2(1.5,0.5)), (i0 + vec2(0.5,1.5)), (i0 + 1.5)
   // decode h = (c.r * 255.0 * 256.0 + c.g * 255.0) / 65535.0 per corner
   // return mix(mix(h00, h10, frac.x), mix(h01, h11, frac.x), frac.y)
   ```

---

## 5. Identical Elevation Shaping Curve (GLSL + TypeScript)

Pure linear elevation makes 500–1200m plateaus invisible when paired with 4500–6500m peaks. Use this exact shared curve in **both** `geo.ts` and `RegionTerrainMesh.tsx`:

```ts
export const BASE_ELEV_HEIGHT = 0.72; // Safe max sculptural height (prevents needle spikes)

export function shapeElevation(elevMeters: number, refPeakMeters: number): number {
  if (elevMeters <= 0) return 0;
  const norm = Math.max(0, elevMeters / refPeakMeters);
  const shaped = 0.72 * norm + 0.28 * Math.pow(norm, 0.65);
  return shaped * BASE_ELEV_HEIGHT;
}
```
Set `refPeakMeters` per region (`4200` Europe, `4400` USA, `6200` South America / Himalayas / China, `3500` Japan, `2200` Australia) so every continent exhibits rich mid-elevation nuance without spiky distortion.

---

## 6. Deterministic Remotion 3D Rules

1. **FORBIDDEN**: `@react-three/fiber`'s `useFrame()`, `requestAnimationFrame`, `Date.now()`, CSS transitions/animations.
2. **REQUIRED**: Every camera vector, shader uniform, geometry progress, river particle position, and HUD label must be a pure function of `useCurrentFrame()`.
3. **Asset guard**: Wrap asset loading in `delayRender()` / `continueRender()` so frame 0 never renders blank textures.
4. **3D→2D Projection**: Instantiate a lightweight `THREE.PerspectiveCamera` with the exact same `pos`, `target`, `fov`, and `aspect` inside `HudOverlay`, call `updateMatrixWorld(true)` and `updateProjectionMatrix()`, and project 3D anchors via `vec3.project(cam)`. Zero lag, 100% locked to terrain peaks.

---

## 7. Exaggerated Hypsometric Satellite Relief Shader (`hypsoStrength`)

For vast continents or plains-vs-plateau/mountain contrasts where natural forest/tundra satellite imagery looks uniformly dark green-brown, enable **`hypsoStrength` (`0.65–0.80`)** in `RegionTerrainMesh.tsx` (ramping smoothly from `0` after the 2D→3D wipe):

1. **Luminance-Preserving Elevation Color Ramp** (scaled relative to `uRefPeak`):
   - `< 140m`: Deep teal-emerald (`#175c5c`) → lush jade lowland (`#2e8f59`) — plains and river basins pop immediately.
   - `170–420m`: Chartreuse-gold foothills (`#a3b847`).
   - `420–820m`: Rich sunlit golden-ochre plateaus (`#e0a63d`) — makes plateau steps (e.g., Central Siberian Plateau, Deccan) unmistakable.
   - `820–1550m`: Vivid terracotta-copper ranges (`#d66133`).
   - `1600–2350m`: Alpine crimson-rust (`#ad3842`).
   - `> 2400–3200m`: Gleaming glacial snow-white (`#f2faff`) with specular NW-key highlight.
   - Modulate the hypsometric palette by real Esri satellite luminance (`hypso * mix(0.62, 1.32, lum)`) so real satellite surface textures, river valleys, and snowfields stay razor sharp!
2. **Inland Water Preservation (`isWaterTex`)**: Detect dark-blue inland lakes (e.g., Lake Baikal, Great Lakes) via `smoothstep(0.22, 0.08, lum) * smoothstep(0.0, 0.06, satCol.b - satCol.r + 0.02)` so lakes stay vivid deep sapphire instead of turning lowland emerald.
3. **Subtle Topographic Contour Glints**: Add delicate warm gold isolines (`contourStep ≈ max(250m, refPeak * 0.105)`) weighted by terrain slope (`1.0 - normal.y`) so elevation tiers read like a luxury sculpted relief globe.
4. **Sculptural DEM Smoothing**: For rugged high-relief regions or tiny Arctic/coastal islands, applying a light `cv2.GaussianBlur(dem_clean, (5, 5), 1.1)` before 16-bit PNG quantization eliminates single-pixel cliff spikes while preserving peak majesty.
5. **Multi-Cut Albers Conic Option**: When a territory spans huge high-latitude longitudes (e.g., Russia across 11 time zones), reproject into **Albers Equal-Area Conic** (standard parallels e.g. `50°N / 70°N`, cone apex `(apexX, apexZ)`). Any parallel cut clips analytically via radial distance `cutWorldRho - length(xz - apexXZ)` and any meridian cut clips cleanly via exact Euclidean signed distance `dot(xz - apexXZ, vec2(cos(theta), -sin(theta)))`, allowing 2–4 real 3D physical slices in one unified shader.

---

## 8. Procedural 3D Miniature Vehicles Replacing Vector Arrows (`Vehicles3D.tsx`)

Replace generic glowing dots or 2D vector arrows with bespoke procedural Three.js miniature vehicles oriented dynamically along every 3D curve (`templates/remotion-starter/src/components/Vehicles3D.tsx`):

1. **Five Built-in Deterministic Models** (zero `useFrame()`, pure props):
   - **`PlaneModel`** (`livery: "survey" | "airliner"`): Swept-back main wings with **nested fused winglets**, twin under-wing jet engines, vertical tail fin, glowing engine contrails, plus optional vertical altitude tether & ground shadow ring (`groundY`). Great for sweeping golden cut lines (`cutLineSurveyPlane: true`) and high-altitude arched great-circle flight routes (`arcMaxHeight ≈ 1.8–2.2`, `sin(t * PI) * arcMaxHeight`).
   - **`CarModel`**: Expedition SUV chassis, tinted cabin, gold roof rack, 4 wheels, glowing headlights + forward beam cone. Ideal for mountain passes, highways, and tracing mountain ridge dividers (`divider.showCar: true`).
   - **`TrainModel`**: Articulated multi-car train (locomotive with warm headlight beam + 3–4 passenger carriages). **Sample every car independently** at `t - i * spacingT` (`spacingT ≈ 0.0155 * (vScale / 0.56)`) along the railway polyline so the train bends organically around lakes and mountain curves!
   - **`BoatModel`**: Crisp white hull, gold deck trim, cyan wheelhouse cabin, and glowing cyan V-wake behind the stern. Use `useRiverBoats: true` on `TerrainOverlays3D` (3 spaced boats per main river sailing strictly source → mouth) so river flow direction reads instantly without arrows!
   - **`IcebreakerModel`**: Iconic vermilion-red & black reinforced ice-breaking hull, terraced white bridge, radar mast, yellow stern helipad, and luminous cyan-white broken-ice channel wake. Ideal for Arctic/polar sea lanes (or adapt colors for coastal freighters/ferries).
2. **Tangent-Aligned Orientation (`orientationFromTangent`)**:
   - Sample central-difference tangent `normalize(pos(t + dt) - pos(t - dt))` (aligning local `+Z` forward, `+Y` upright, optional bank roll `bankRad` for airliners).
3. **Camera-Distance Responsive Scaling**:
   - Pass `cameraDist = length(camPos - camTarget)` into `TerrainOverlays3D`. Scale vehicles by `vScale = clamp(cameraDist * 0.026, 0.36, 0.84)` so they stay jewel-box crisp in both wide continental panoramas and regional close-ups without dwarfing landmarks.
4. **Mandatory Scene Lighting**:
   - Because `Vehicles3D` uses `meshStandardMaterial` with gentle `emissive` lift for crisp sculptural shading, always place `<ambientLight intensity={0.85} />` and a NW `<directionalLight position={[-12, 22, -8]} intensity={1.35} />` inside `<ThreeCanvas>`.

