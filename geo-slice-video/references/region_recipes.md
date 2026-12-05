# Global Region Recipes (Flexible Country-First Blueprints)

> **使用说明**：这些配方是**起点参考，不是死板配额**。时长、幕数、是否包含大河幕、剖面条数与实景照片数，都应根据该地区的**真实地理体量与最独特卖点**动态裁剪。所有地区制作前必须先对照 [geopolitical_safety.md](./geopolitical_safety.md) 完成地缘政治风险预检。

---

## 1. 新西兰 · New Zealand（Tier S 紧凑奇观范例 · 45–60s）
- **核心特征**：没有澳大利亚那样广袤的荒漠大陆或大陆级巨河，真正令人震撼的是**南北双岛把火山、冰川、峡湾与极端的“西湿东干雨影效应”压缩在不到 200 公里宽的岛链里**。
- **建议时长与结构**：**45 – 60s**（`mapCoreEndSec ≈ 36–44s`）· **2 幕核心模块 + 板块收束终章** · **不强凑大河幕** · **3–4 张实景图**。
- **Hook & Core Thesis**: **`把新西兰切开` → `西壁冰川 · 东岸平原`（南阿尔卑斯一刀切出干湿两个世界）**
- **Slice Line**: **`南纬 43.5°`**（`lon0 = 171.0, lat0 = -43.5, sliceAxis = "parallel"`）横穿塔斯曼海 → 弗朗茨·约瑟夫冰川西坡 → 库克山/南阿尔卑斯主脊 (3724m) → 坎特伯雷平原 → 太平洋！
- **Projection & Tile Settings**:
  - `xMin: -0.11, xMax: 0.14, yMin: -0.16, yMax: 0.16`, `zoom: 7`, `refPeakMeters: 3724`, `mask.mode: "countries"` (`New Zealand`, Tier 0 无边界争议)。
- **2 Acts (Top 2-Pill Nav)**: `[ 南阿尔卑斯与峡湾 ]` · `[ 北岛火山与地热 ]`
- **1–2 Signature Elevation Transects**:
  1. **塔斯曼海西岸 (0m) → 库克山 (3724m) → 坎特伯雷东岸平原 (20m)**：西侧距海仅 ~35 公里直冲 3700m，西风带迎风坡年降水超 6000mm，翻过山脊瞬间变干燥牧场！
- **Finale Module**: **板块碰撞收束**（全景回望南北岛沿阿尔卑斯断层与陶波火山带排列，不强拉大河）。
- **3–4 Wikimedia Real Photos**: 库克山与冰川湖、米尔福德峡湾、罗托鲁瓦/汤加里罗火山地热、坎特伯雷草原远眺雪山。

---

## 2. 冰岛 · Iceland（Tier S 紧凑地质范例 · 40–55s）
- **核心特征**：不是大陆地形，而是**大西洋中脊直接浮出海面把一座火山岛撕成两半**。
- **建议时长与结构**：**40 – 55s** · **2 幕核心模块（冰盖火山 + 裂谷地热）** · **无大河幕** · **3 张实景图**。
- **Hook & Core Thesis**: **`把冰岛从中间切开` → `火在冰下 · 板块裂缝`**
- **Slice Line**: **`北纬 64.5°`**（`lon0 = -19.0, lat0 = 64.5, sliceAxis = "parallel"`）横穿雷克雅内斯/裂谷带 → 瓦特纳冰原与中央高地 → 东部峡湾。
- **Projection & Tile Settings**:
  - `xMin: -0.09, xMax: 0.09, yMin: -0.06, yMax: 0.06`, `zoom: 8`, `refPeakMeters: 2110`, Tier 0。
- **2 Acts**: `[ 中央裂谷与火山 ]` · `[ 冰盖与黑沙海岸 ]`
- **1 Transect**: 瓦特纳冰原最高峰华纳达尔斯赫努克 (2110m) → 南部黑沙滩与北大西洋 (0m)。

---

## 3. 印度半岛 · 西高止山与德干高原（⚠️ Tier 2 地缘安全示范 · 55–70s）
- **⚠️ 为什么不直接做“把印度全图切开”**：Natural Earth 原始印度政区边界包含**麦克马洪线（藏南）与克什米尔实控线**，会同时引发中国网友与印度网友的激烈争议。详见 [geopolitical_safety.md](./geopolitical_safety.md)。
- **安全改写思路（纯自然地理单元 + 零国界线）**：
  - 主题聚焦北纬 23° 以南、零任何领土争议的**印度半岛自然主体**：**西高止山季风巨墙 + 德干熔岩台地 + 东高止山**！
  - **强制配置**：`mask.mode: "all-land"`、`mask.drawPoliticalBorders: false`，用 `geoClipPolygonLonLat`（北界停在 22.5°N–23.5°N 附近的半岛颈部）+ `softGeoClipPx: 110` + `edgeFadeFrac: 0.10`，让北部陆地柔和淡入深海夜色背景——**画面、切线、标注全程不出现任何国界线或北部争议区**！
  - **强制角标**：封面、HUD 页脚与片尾均注明 `仅作自然地貌示意 · 不涉及行政边界`。
- **Hook & Core Thesis**: **`把印度半岛切开` → `西陡东缓 · 季风巨墙`（西高止山如何截住印度洋暴雨）**
- **Slice Line**: **`北纬 17.5°`**（`lon0 = 78.0, lat0 = 17.5, sliceAxis = "parallel"`）横穿阿拉伯海 → 康坎窄海滩 → 西高止山悬崖 (1400–2600m) → 德干玄武岩高原缓斜向东 → 东高止山 → 孟加拉湾。
- **Projection & Tile Settings**:
  - `xMin: -0.17, xMax: 0.17, yMin: -0.17, yMax: 0.15`, `zoom: 6` or `7`, `refPeakMeters: 2695`（阿奈穆迪峰）。
- **建议时长与结构**：**55 – 70s** · **2–3 幕**（`[ 西高止山雨墙 ]` · `[ 德干玄武岩高原 ]` · `[ 东流大河入孟加拉湾 ]`）· **1–2 条剖面** · **3–4 张实景图**（西高止山季风雨林瀑布、德干玄武岩台地/梯田、哥达瓦里/克里希纳河谷、马拉巴尔海岸）。
- **Main Rivers（可选，全部位于无争议半岛内部）**：哥达瓦里河（Godavari）、克里希纳河（Krishna）、高韦里河（Kaveri）——全部自西高止山发源、顺德干高原地势一路东流注入孟加拉湾，完美印证“西高东低”！

---

## 4. 日本 · Japan（Tier 1 边缘避让 · 55–75s）
- **⚠️ Tier 1 避让规则**：`bboxLonLat` 与镜头仅覆盖北海道—本州—四国—九州主岛弧（及琉球按需），**严禁把北方四岛/竹岛纳入特写、标注或边界争论**。
- **核心特征**：狭长火山岛弧中央剧烈隆起，河流极短促急流，人类城市被挤压在山海之间。
- **建议时长与结构**：**55 – 75s** · **2–3 幕** · **无需大陆级大河终章**（改为**山海城市共生收束**）· **3–4 张实景图**。
- **Hook & Core Thesis**: **`把日本从中间切开` → `屋脊岛弧 · 极速入海`**
- **Slice Line**: **`北纬 36°`**（`lon0 = 138.0, lat0 = 36.0, sliceAxis = "parallel"`）日本海 → 飞驒/赤石山脉（日本阿尔卑斯 3000m+）→ 关东平原（东京）→ 太平洋。
- **Projection & Tile Settings**:
  - `xMin: -0.16, xMax: 0.16, yMin: -0.16, yMax: 0.18`, `zoom: 8`, `refPeakMeters: 3776`。
- **2–3 Acts**: `[ 日本阿尔卑斯脊梁 ]` · `[ 关东平原与富士山 ]` · `[ 岛弧山海聚落 ]`
- **2 Transects**: 富士山 (3776m) → 骏河湾 (0m，仅 25 公里极限落差！)；富山湾 (0m) → 立山连峰 (3015m) → 东京湾 (0m)。

---

## 5. 澳大利亚 · Australia（Tier M · 60–75s）
- **核心特征**：地球最平坦古老的孤立大陆——西高原、中内陆低盆、东大分水岭把湿气全留在东海岸。
- **建议时长与结构**：**60 – 75s** · **3 幕** · **可选干湿对比终章（墨累-达令河仅作局部点缀，不必硬撑完整大陆水系幕）** · **4 张实景图**。
- **Hook & Core Thesis**: **`把澳大利亚切开` → `西高原 · 中盆地 · 东大分水岭`**
- **Slice Line**: **`南纬 26°`**（`lon0 = 134.0, lat0 = -26.0, sliceAxis = "parallel"`）
- **Projection & Tile Settings**:
  - `xMin: -0.38, xMax: 0.38, yMin: -0.34, yMax: 0.30`, `zoom: 6`, `refPeakMeters: 2228`, Tier 0。
- **3 Acts**: `[ 西部古老高原 ]` · `[ 中部红土与大自流盆地 ]` · `[ 东部大分水岭 ]`
- **1–2 Transects**: 乌鲁鲁/中澳盆地 → 艾尔湖 (-15m) → 科修斯科山 (2228m) → 悉尼太平洋海岸。

---

## 6. 美国 · United States（Tier L 洲际史诗 · 75–95s）
- **Hook & Core Thesis**: **`把美国从中间切开` → `东西高，中间低`（大槽/哑铃形骨架）**
- **Slice Line**: **`北纬 38.5°`**（`lon0 = -98.0, lat0 = 38.5, sliceAxis = "parallel"`）
  - 西侧：内华达山脉（惠特尼峰 4421m）→ 科罗拉多高原 → 落基山脉（3500–4300m）
  - 中部：北美大平原 & 密西西比河冲积平原（100–500m）
  - 东侧：阿巴拉契亚山脉（1000–1800m）→ 大西洋沿岸平原
- **Projection & Tile Settings**:
  - `xMin: -0.42, xMax: 0.42, yMin: -0.26, yMax: 0.26`, `zoom: 6`（本土 48 州，`bboxLonLat: [-126, -66, 24, 50]`）, `refPeakMeters: 4400`, Tier 0。
- **3 Acts + Rivers Finale**: `[ 西部高山 ]` · `[ 中部大平原 ]` · `[ 东部山地 ]` + 密西西比/科罗拉多水系终章。
- **2 Signature Transects**: 惠特尼峰 (4421m) → 死谷恶水盆地 (-86m，仅 135 公里！)；落基山脉 (4300m) → 堪萨斯大平原 (300m)。
- **4–5 Wikimedia Real Photos**: 优胜美地/内华达雪山、大峡谷、落基山脉、密西西比河大平原、阿巴拉契亚蓝岭山脉。

---

## 7. 欧洲 · Europe（Tier L 洲际史诗 · 75–95s · 推荐 `all-land` 无国界）
- **Hook & Core Thesis**: **`把欧洲从中间切开` → `南北高，中间低`（马鞍形骨架）**
- **Slice Line**: **`东经 10°`**（`lon0 = 10.0, lat0 = 52.0, sliceAxis = "meridian"`）
- **Projection & Tile Settings**:
  - `xMin: -0.37, xMax: 0.51, yMin: -0.33, yMax: 0.37`, `zoom: 7`, `refPeakMeters: 4200`。
  - **推荐设置**：`mask.mode: "all-land"`, `drawPoliticalBorders: false`，并用 `geoClipPolygonLonLat` 沿乌拉尔山—高加索—黑海自然界限柔和裁切（彻底规避东欧边界争议）。
- **3 Acts + Rivers Finale**: `[ 北部山地 ]` · `[ 中部平原 ]` · `[ 南部高山 ]` + 莱茵河/多瑙河/伏尔加河。
- **2 Transects**: 松恩峡湾→加尔赫峰(2469m)→瑞典低地；勃朗峰(4808.7m)→米兰波河平原(125m)。

---

## 8. 南美洲 · South America（Tier L 洲际史诗 · 75–95s）
- **Hook & Core Thesis**: **`把南美洲从中间切开` → `西陡东缓，巨墙挡海`（极不对称单斜墙）**
- **Slice Line**: **`南纬 18°`**（`lon0 = -60.0, lat0 = -18.0, sliceAxis = "parallel"`）
- **Projection & Tile Settings**:
  - `xMin: -0.38, xMax: 0.42, yMin: -0.66, yMax: 0.56`, `zoom: 5` or `6`, `refPeakMeters: 6200`, `mask.mode: "all-land"`, `drawPoliticalBorders: false`（自然大洲轮廓，且镜头不聚焦马岛）。
- **3 Acts + Rivers Finale**: `[ 安第斯巨墙 ]` · `[ 亚马孙平原 ]` · `[ 巴西高原 ]` + 亚马孙河/巴拉那河/奥里诺科河。
- **2 Transects**: 太平洋智利海岸 (0m) → 阿空加瓜山 (6961m) → 阿根廷潘帕斯平原 (100m)；秘鲁太平洋岸 → 的的喀喀湖高原 (3812m) → 亚马孙低地。

---

## 9. 非洲 · Africa（Tier L 洲际史诗 · 75–100s）
- **Hook & Core Thesis**: **`把非洲切开` → `高原大陆` + `地球伤疤东非大裂谷`**
- **Recommended Slice**: **`南纬 3°`**（`lon0 = 24.0, lat0 = -3.0, sliceAxis = "parallel"`）横切刚果盆地 + 东非高原 + 东非大裂谷 + 乞力马扎罗山 (5895m)。
- **Projection & Tile Settings**:
  - `xMin: -0.68, xMax: 0.56, yMin: -0.62, yMax: 0.72`, `zoom: 5`, `refPeakMeters: 5200`, `mask.mode: "all-land"`, `drawPoliticalBorders: false`（避免西撒哈拉/东北非政区边界线争议）。
- **3 Acts**: `[ 刚果盆地与撒哈拉 ]` · `[ 东非高原 ]` · `[ 地球伤疤大裂谷 ]` + 尼罗河/刚果河/赞比西河。

---

## 10. 中国 · China（⚠️ Tier 2 合规红线必读）
- **Hook & Core Thesis**: **`把中国从中间切开` → `西高东低，三级阶梯`**
- **Slice Line**: **`北纬 35°`**（`lon0 = 104.0, lat0 = 35.0, sliceAxis = "parallel"`）
- **⚠️ MANDATORY COMPLIANCE WARNING**:
  - 详见 [geopolitical_safety.md](./geopolitical_safety.md)。**NEVER** 使用 Natural Earth 原始边界制作中国全图！
  - 若做中国全图，必须传入官方 **自然资源部标准地图（GS 审图号合规 GeoJSON）**（`customCountriesGeojson`），包含台湾岛与海南岛，并在全图画面右下角增加合规 **南海诸岛附图框**。
  - 若无官方 GS 底图，可转为**无国界局部纯自然地貌示意**（如川西高原—成都平原，使用 `mask.mode: "all-land"` + `drawPoliticalBorders: false` + `softGeoClipPx` 柔化边缘，不触碰国家边界线并标注 `仅作自然地貌示意`），或更换其他无争议地理题材。

---

## 11. 局部明星地理单元（Tier S · 35–55s 爆款短切）
- **四川（无争议内部自然单元，35–50s）**：`parallel` 沿 **北纬 30.5°** 切开 → **`一步跨越 7000 米`**（川西高原/贡嘎山 7556m — 成都平原 500m），使用 `all-land` + `drawPoliticalBorders: false` + 柔和边缘淡出，`zoom: 8`，2 幕 + 1 条杀手级剖面即可出片！
- **阿尔卑斯山脉（40–55s）**：`meridian` 沿 **东经 8°** 横切瑞士—意北 → 勃朗峰/马特洪峰直坠波河平原，`all-land` 无国界，`zoom: 8`。
