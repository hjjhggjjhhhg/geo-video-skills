# Storyboard Rhythm, Modular Narrative, Visual Design System, Cover & End Credit Spec

## 1. Adaptive Duration Tiers & Modular Structure（因地制宜，拒绝套公式）

**Do NOT force every country into ~75s, 3 terrain belts, 4 giant rivers, and 5 photos!**
A compact island nation like New Zealand or Iceland has completely different storytelling rhythm from a vast continent like the United States or South America. Choose the tier that fits the region's **real geographic density**:

| Scale Tier | Typical Regions | Target Total Duration | Map Core (`mapSec`) | Feature Acts | Transects | Rivers | Photo Cutaways |
|---|---|---|---|---|---|---|---|
| **Tier S · 紧凑奇观 / 岛国 / 单地貌** | 新西兰、冰岛、瑞士、单省/单山脉（如四川、阿尔卑斯） | **35 – 60s** | `26 – 44s` | **2 – 3 幕** | `1 – 2` | `0 – 1`（可省） | **2 – 4 张** |
| **Tier M · 中型国家 / 经典反差** | 日本、澳大利亚、智利、意大利、英国、印度半岛（西高止山-德干） | **55 – 80s** | `42 – 60s` | **2 – 4 幕** | `1 – 2` | `0 – 3`（按需） | **3 – 5 张** |
| **Tier L · 洲际 / 超大国史诗** | 美国、欧洲、南美洲、非洲、合规中国 | **75 – 105s** | `58 – 78s` | **3 – 4 幕** | `2 – 3` | `2 – 4` | **4 – 6 张** |

> **核心纪律：宁短勿水。** 如果一个国家最炸裂的是“2 个极致对比”（比如新西兰北岛火山 vs 南岛冰川峡湾，或印度半岛西岸季风暴雨墙 vs 东侧德干旱坡），就痛快用 45–55s 讲透，绝不为了凑 75 秒硬编第三幕和凑数大河！

---

## 2. Country-First Modular Storyboard Builder（核心骨架 + 可选特征模块）

Every slice video shares only **3 invariant narrative anchors**; everything in the middle and finale is assembled from the region's real geographic character:

### Anchor 1: Hook & 3D Slice Reveal (`mapSec 0.0 – ~10s`)
- **Act 0A: Hook & Wipe (`0.0 – 2.0s`)**: Top-down oblique landmass in muted 2D ivory basemap (**borderless coastline silhouette** when `drawPoliticalBorders: false`, or clean political basemap for Tier-0 countries) → golden light wipe into real cloudless satellite imagery → smooth 3D elevation rise. Title: `把XX切开 / 侧面会是什么形状？`
- **Act 0B: Draw Cut Line (`2.0 – 3.5s`)**: Glowing golden cut line traces across the region (`北纬38°` / `东经10°` / `南纬43.5°`) with floating pill tag.
- **Act 0C: Orbit & Slice Reveal (`3.5 – 10.0s`)**: Crane arc orbit to side view (`dist ≈ 15, y ≈ 3.3`). Foreground half dissolves to expose the vertical geological cross-section curtain (`elevationScale ≈ 2.0–2.2`). `2–3` vertical golden leader lines reveal the core landform contrast + drawn golden silhouette bracket & thesis slogan.
- **Act 0D (Optional, `2.5 – 4.0s`)**: Re-merge to overview + topographic dividers ONLY if the region has clear natural divider lines (e.g., Rockies/Appalachians, Alps/Ural, Southern Alps ridge). Skip cleanly for compact islands where dividers add clutter!

### Anchor 2: Region-Specific Feature Modules (`2 – 4` Flexible Acts)
Pick **only** the modules that authentically define THIS country/region (map each module to a top nav pill):

| Module Archetype | Best For | Signature Visual Choreography |
|---|---|---|
| **高峰—低地/深海极限落差** (`Extreme Relief Transect`) | 新西兰南岛、智利安第斯、日本富士山、四川贡嘎、美国死谷 | 45° 航拍切入 + 3D 金色剖面丝带 + 底部 `ElevationProfileCard` + 1 张地标实景 |
| **火山 / 裂谷 / 板块构造带** (`Tectonic & Volcanic Belt`) | 新西兰北岛、冰岛大西洋中脊、东非大裂谷、日本岛弧 | 沿板块/火山带低空推进 + 海岸锁定金色区域辉光 (`region_zones.png`) + 火山/地热实景 |
| **冰川与峡湾切割** (`Glacial Fjords`) | 新西兰米尔福德、挪威峡湾、巴塔哥尼亚 | 高陡地形侧视角滑过深邃峡湾海岸 + 冰川/峡湾实景 |
| **季风 / 雨影气候屏障** (`Monsoon & Rain-Shadow Wall`) | 印度半岛西高止山-德干、新西兰南阿尔卑斯西湿东干、安第斯 | 对比山脉迎风面翠绿卫星图与背风面旱地色差 + 剖面揭示阻挡机制 |
| **古老高原 / 辽阔盆地与平原** (`Basin, Plateau & Shield`) | 澳大利亚内陆、北美大平原、亚马孙、东非高原 | 广角大巡航 + 柔和金色分区高亮 + 标志性地貌实景 |
| **山海挤压与人类聚落** (`Human-Terrain Symbiosis`) | 日本关东/濑户内海、阿尔卑斯山谷、尼罗河谷 | 标注核心城市与港口如何沿着极窄平地/海湾分布 |

### Anchor 3: Signature Finale & End Credit (`8 – 14s` + `4 – 5s` Credit)
**Do NOT force "水往低处流" rivers onto regions without continental mega-rivers!** Choose the finale that genuinely summarizes the region:
- **大河水系终章**（美国、欧洲、南美、合规中国、非洲）：拉回全景，所有主河与支流从高地流向海洋 + 流动光点。
- **双岛/板块收束终章**（新西兰、冰岛、日本）：拉回完整岛链/板块全景，高亮主山脊或裂谷带，回扣核心地质论点（如 `太平洋与印澳板块，在这里撞出冰与火`）。
- **季风与地形收束终章**（印度半岛、澳大利亚）：全景展示山脊如何把一片大陆分成截然不同的干湿世界。
- **End Credit Card (`4.5 – 5.5s`)**: Frosted deep-navy backdrop gently blurs the live 3D terrain behind the expanding golden hairline, co-production lockup, open data credits, and optional neutral geographic disclaimer (`仅作自然地貌示意 · 不涉及行政边界`).

---

## 3. Non-Destructive Photo Cutaway Time Mapping (`resolvePlayback`)

Never shift all camera keyframes every time you add, remove, or retime a landscape photo!
Use the deterministic piecewise clock mapper in `src/playback.ts`:
- Author the entire 3D map choreography cleanly on `mapSec ∈ [0, MAP_CORE_END]` (e.g., `32s` for a tight 45s New Zealand cut, `61.6s` for a full 76s continental cut, `78s` for a 98s epic cut).
- Declare `2–6` video/photo cutaways (**prefer `type: "video"` from `videos/<id>.mp4` first**, falling back to `type: "photo"` from `photos/<id>.jpg`) as `{ id, file, type, videoStart, title, subtitle, insertAtMapSec, holdSec, zoomFrom, zoomTo, panXFrom, panXTo }` (`holdSec` typically `2.4–3.5s` for video clips, `2.2–2.8s` for photos).
- During each cutaway, `resolvePlayback(frame)` smoothly cross-fades (`0.42s`) the photo in over the 3D canvas, lets `mapSec` drift gently (`0.04×` speed) while the photo fills the screen with a `1.00 -> 1.08` Ken Burns push, then cross-fades back into the exact next camera motion.
- Total duration automatically computes as:
  `TOTAL_DURATION_SEC = ceil(MAP_CORE_END + sum(holdSec - fadeSec) + END_CREDIT_SEC)`.

---

## 4. Visual Design System Tokens

Keep a cohesive, high-trust "National Geographic meets sleek sci-fi cartography" visual language across all regions:

- **Canvas Background**: Radial deep midnight blue `#101c2e` → `#070c14` → `#04070d` (never flat `#000000`).
- **Primary Gold Accent**: `#f4c961` / metallic gradient `#fff6d6 → #f7cc63 → #de9f35` (titles, active nav pill, cut line, elevation curve, leader stems).
- **2D Intro Basemap Fill**: Warm ivory `#e8dfc8` with subtle muted slate coastline `#b2a894` (**zero political border lines** when `drawPoliticalBorders: false`).
- **Geological Cross-Section Curtain Palette**: Lowland muted olive `#737d5c` → midland warm ochre `#c2966b` → alpine terracotta `#d68f66` → peak sunlit ivory `#f2dec2` + crisp golden top rim.
- **Rivers (when used)**: Main stems glowing sky-cyan `#4dc8ff`, secondary tributaries `#3a9ad9`; prefer downstream-oriented 3D **`BoatModel`** vessels (`useRiverBoats: true`) over generic flow spheres so water direction reads at a glance.
- **Exaggerated Hypsometric Relief & Elevation Legend Bar (optional, recommended for vast multi-elevation regions)**:
  - Pair `hypsoStrength: 0.68–0.80` with a sleek frosted **Elevation Color-Scale Bar** (`bottom: 54px`, auto-hidden whenever `ElevationProfileCard` is active!) using the exact shader gradient (`#175c5c → #2e8f59 → #a3b847 → #e0a63d → #d66133 → #ad3842 → #f2faff`) and 5 concise elevation stops (`平原 <200m · 丘陵 · 高原 · 高山 · 雪峰`).
- **Moving 3D Vehicles Storytelling Matrix (`Vehicles3D.tsx`)**:
  - Instead of static vector arrows, match each geographic corridor to a moving miniature 3D vehicle (plus compact **Vehicle Legend Chips** at `bottom: 116px` above the elevation color-scale bar):
    - **Slice / Cut Line Draw** → `PlaneModel` (`livery="survey"`) sweeping the golden laser cut line across the landmass.
    - **Major Rivers** → `BoatModel` (`useRiverBoats: true`) sailing strictly downstream with cyan V-wakes.
    - **Mountain Dividers & Scenic Highways** → `CarModel` driving along ridges/passes (`divider.showCar: true` or `vehicleTracks`).
    - **Iconic Transcontinental Railways** → Articulated 5-car `TrainModel` snaking along curves.
    - **Long-Haul Air Corridors** → `PlaneModel` (`livery="airliner"`) flying high along a glowing great-circle sky arc with ground tether.
    - **Polar / Arctic / Ocean Lanes** → `IcebreakerModel` (or ship) carving a glowing cyan wake along offshore water.
- **Typography (Free Commercial Simplified Chinese Fonts ONLY)**: `"Noto Sans CJK SC", "Source Han Sans SC", "Source Han Sans CN", "Noto Sans SC", "WenQuanYi Micro Hei", sans-serif` (SIL OFL 1.1 open-source free commercial fonts; **strictly forbid** proprietary copyrighted fonts like `PingFang SC`, `Microsoft YaHei`, `Hiragino Sans GB`, `STSong` to prevent commercial copyright disputes).
  - Main video title: `40px` Bold (`700`), tracking `0.08em`, crisp dark drop shadow.
  - Subtitle: `19px` Regular, `rgba(240,243,248,0.90)`.
  - City labels: `16px` SemiBold white + `7px` white dot with gold ring; Hero peaks/landmarks: `20px` Bold `#ffe38e` + `10px` glowing gold dot + elevation sublabel.
- **Safe HUD Margins (720×1080)**:
  - Top Nav Pill (**2–4 pills matching actual Acts**): `top: 52px`
  - Main Title Block: `top: 118–126px`
  - Safe 3D Label Zone: `y ∈ [248px, 780px]` (when elevation profile card active) or `[248px, 915px]` (when elevation legend / vehicle chips active); dynamic horizontal padding `padX = 44 + label.length * 8` so long place names never clip left/right edges!
  - Bottom Elevation Profile Card: `width: 632px`, `bottom: 64px`
  - Footer watermarks / neutral disclaimer: `bottom: 22px`, `12–13px`, `rgba(215,224,238,0.45)`

---

## 5. Dedicated Viral Cover Design (`1080×1620`, 2:3)

Always register a dedicated `<Still id="RegionCover" width={1080} height={1620} />`:
1. **Top 35%**: Eyebrow badge (`卫星地图看地球 | <切线名> 实测剖面`), huge metallic-gold headline (`84–88px`, `900` weight, `把XX切开`), crisp white curiosity question (`44px`, `侧面会是什么形状？`), bold gold pill badge with the region's punchy thesis (`火山北岛 · 冰川南岛` / `西墙挡季风 · 德干阶梯` / `东西高 · 中间低`).
2. **Middle 35%**: Live Three.js 3D sliced terrain from the heroic slightly-oblique side camera showing the glowing geological curtain + golden silhouette bracket + full 3D relief receding behind it, framed with balanced left/right breathing margins.
3. **Lower 20%**: **`2–3` staggered vertical golden leader lines** (matching the actual contrast in the cross-section — do NOT force 3 if 2 is cleaner!) + large legible callouts (`38px` gold heading + `21px` concise subtitle).
4. **Bottom Footer**: Subtle gold hairline + co-production signature (`<CreditA> × <CreditB> 联合制作`) on the left + `3D 真实高程 · 自然地貌示意` (or `仅作自然地貌示意，不涉及行政边界` for borderless/subregion videos) on the right.

---

## 6. End Credit Screen (`EndCreditCard`)

Always make the co-production credit and optional disclaimer configurable via props:
- Subtle blurred translucent overlay (`rgba(6,10,18,0.94)`, `backdropFilter: blur(6px)`) so the 3D terrain glows softly behind;
- Animated expanding golden hairline divider;
- Transparent attribution of open data sources (`Esri World Imagery · Mapzen Terrarium DEM · Natural Earth · Wikimedia Commons · Mixkit Free License`);
- Optional `disclaimer` line (e.g. `仅作自然地貌示意 · 不涉及行政边界`) whenever using borderless natural-geography mode.
