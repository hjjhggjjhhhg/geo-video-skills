---
name: city-history-map-video
description: >-
  End-to-end, code-driven production pipeline for viral "一张地图看懂某城" Chinese historical
  city map documentary videos (e.g., 西安、洛阳、北京、开封、成都、南京、杭州、太原等城市系列).
  Builds 3-tier Web Mercator real AWS Mapzen Terrarium DEM parchment relief + EOX Sentinel-2
  and Esri World Imagery satellite basemaps, samples real DEM elevation transects, renders
  programmatic React/SVG cartography in Remotion 4 (flowing glowing rivers, multi-era city wall
  polygons, military/migration Bezier arrows, strategic depth calipers, bamboo-slip classical
  quotes, dynasty counters/lifespan charts, live coordinates & scale bar), synthesizes warm
  documentary edge-tts narration with truncated-clip self-audit + multi-movement Chinese
  pentatonic BGM, enforces 5 mandatory visual/audio QA gates, and exports 1080p MP4 + cover.
  Use whenever the user asks to replicate or batch-produce a viral historical map explainer video
  for any Chinese city (Xi'an, Luoyang, Beijing, Kaifeng, Chengdu, Hangzhou, etc.).
---

# City History Map Video ——「一张地图看懂一座城」代码驱动历史地图科普流水线

复刻并批量生产爆款横版（`1920×1080` @ `30fps`）中国名城历史地理纪录片，支持 **长片合集版（`5.5–8 分钟`）** 与 **短视频上下篇拆分版（每篇 `3–4 分钟`，短平快多勾子结构 + 从容纪录片语速）**。核心特色：**高比例代码实现地图可视化**（真实 DEM 地形浮雕 + 卫星底图无缝切换、WGS84 亚像素投影对齐、顺流动态水系、历代古城轮廓演变、军事与漕运贝塞尔箭头、真实海拔剖面图联动、古籍竹简与政权数据看板），辅以城市文字左右滚动开场、三类带中段驻留平台的电影级转场、SVG 文字镂空结尾、逐句纪录片旁白（`edge-tts` / `Gemini 3.8 Flash TTS`）、原创五声音阶多乐章配乐、高勾子 1080p 封面与 5 道强制 QA 门禁。

> **两条铁律**：
> 1. **一城一魂，拒绝干巴巴编年史**：每座城先提炼一个“强反差历史开场事件 + 藏在地图里的地理宿命（核心母题）”，再选最能震撼观众的 2–3 个专属代码地图组件（如开封地上悬河与地下六层城摞城、西安汉/唐/明嵌套与三门峡卡脖子、成都都江堰鱼嘴分水与三千年城址不移）。
> 2. **严格过五道 QA 门禁**：底图满屏无黑边校验 → 矢量叠图对齐校验 → 实拍视频/照片（先视频后图片，实在没有才 AI 兜底）筛查 → TTS 截断自检与试听 → 16 帧全片关键帧抽检，全部过关才跑全片 1080p 渲染。
> 3. **免费可商用简体中文字体红线**：全片标题、字幕、地图标注与数据卡片仅允许使用 SIL OFL 1.1 免费可商用简体中文字体（思源宋体 `Noto Serif CJK SC` / `Source Han Serif SC`、思源黑体 `Noto Sans CJK SC` / `Source Han Sans SC`、霞鹜文楷 `LXGW WenKai`），**严禁使用**苹方（`PingFang SC`）、微软雅黑（`Microsoft YaHei`）、冬青黑体（`Hiragino Sans GB`）、华文宋体（`Songti SC` / `STSong`）等带商用版权风险的字体。

---

## 内置资源清单

- **可执行流水线脚本 (`scripts/`)**：
  - [scripts/build_city_maps.py](./scripts/build_city_maps.py) — 读取 `city_config.json`，并发抓取 AWS Mapzen Terrarium DEM + EOX Sentinel-2 + Esri World Imagery + Natural Earth 10m 湖海，生成三层满屏 Web Mercator 底图、`public/maps/map_bounds.json`、`raw_data/maps_qa_preview.jpg` 及安全满屏缩放阈值 `minSafeFullBleedZoom`。
  - [scripts/sample_dem_transect.py](./scripts/sample_dem_transect.py) — 从已缓存的 Terrarium DEM 瓦片沿城市定制路径采样真实海拔断面，输出 `public/maps/dem_transect.json`。
  - [scripts/build_city_audio.py](./scripts/build_city_audio.py) — 逐句 `edge-tts`（含并发限流 + 截断自检自动重跑）+ 纪录片暖声 EQ/压缩 + 按 `mood` 自动编曲的五声音阶古风配乐（战鼓/弦乐/物理建模古筝/毡槌钢琴）+ 人声侧链闪避，输出 `src/timeline_data.json` 与 `public/audio/master_audio.mp3`。
  - [scripts/build_gemini_audio.py](./scripts/build_gemini_audio.py) — Google **Gemini 3.8 Flash TTS**（通过 `gemini-api tts`）多 Key 轮询并发合成引擎，内置男女声专属纪录片 EQ、自适应无损 `atempo` 语速校准（锁定 `3.5–4.1 字/秒` 从容纪录片节奏）与五声音阶配乐混音；支持上下篇独立输出 `--out-timeline` / `--out-audio`。
  - [scripts/fetch_city_photos.py](./scripts/fetch_city_photos.py) — **默认先搜视频、再回退图片**的 Wikimedia Commons / Mixkit 横版 CC0/CC BY/Mixkit 实景地标素材检索、转码/下载与 `raw_data/wiki_photos_review.jpg` 拼图审查。
  - [scripts/render_qa_stills.cjs](./scripts/render_qa_stills.cjs) — 单次打包 + 系统 Chrome 批量渲染 16 张全片关键帧并生成 `raw_data/qa_sheet_1.jpg` / `qa_sheet_2.jpg`（规避中文路径 `icudtl.dat` 崩溃）。
  - [scripts/render_full_video.cjs](./scripts/render_full_video.cjs) — 输出 1080p 干净封面 + 完整 1080p H.264 成片，自动执行无损 `+faststart` 封装。
- **技术与创作手册 (`references/`)**：
  - [references/city_blueprints.md](./references/city_blueprints.md) — **西安、洛阳、北京、开封、成都、杭州** 六大名城现成爆款母题、WGS84 坐标锚点、专属代码地图创意与竹简典籍库。
  - [references/visual_system_and_code_map.md](./references/visual_system_and_code_map.md) — 完整色盘、排版令牌、8 大代码地图模块与音频情绪配乐规范。
  - [references/pitfalls_and_qa_gates.md](./references/pitfalls_and_qa_gates.md) — 强制 5 道 QA 门禁清单与全部已固化避坑方案。
- **可复用工程模板 (`templates/`)**：
  - [templates/city_config.example.json](./templates/city_config.example.json) — 城市三层底图与真实高程剖面配置示例（西安）。
  - [templates/script.example.json](./templates/script.example.json) — 逐句分镜脚本与配乐情绪 `mood` 示例。
  - [templates/remotion-starter/](./templates/remotion-starter/) — 城市无关的 Remotion 4 地图引擎模板，内置 `projection.ts`、`helpers.ts`、`loadFonts.ts`（`FontFace + staticFile + delayRender` 免费商用字体强加载）、`MapPrimitives.tsx`、`HudPrimitives.tsx` 与 `Transitions.tsx`（城市文字左右滚动开场、三类带中段驻留平台的转场、中段勾子弹条与 SVG `<mask>` 文字镂空结尾）。

---

## 环境前置检查

```bash
node -v && npm -v && python3 -V && ffmpeg -version | head -n 1
python3 -c "import PIL, numpy, scipy, edge_tts; print('Python stack OK')"
ls "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome"
```

---

## 端到端批量复刻流程（Phase 0 → Phase 7）

### Phase 0：选题破题与地理边界预检
1. 查阅 [references/city_blueprints.md](./references/city_blueprints.md)（若为蓝图外城市，按同等结构自主设计），锁定：
   - **开篇强钩子**（具体年份 + 戏剧性历史场景）与 **核心地理母题**（如“四塞之固 vs 三门峡漕运”、“城摞城与地上悬河”）；
   - **制式与结构选择**：
     - **长片合集版（5.5–8 分钟）**：7–8 个章节 + 尾声，共 60–80 句口播；
     - **短视频上下篇版（推荐，每篇 3–4 分钟）**：拆分为上/下两篇（每篇 25–30 句），内容短平快且中段高频埋勾子（每篇 2–3 处悬念过渡，上篇以克制的「未完待续」留白引流），**绝不靠盲目加速语速硬压时长**；
     - 单句字数严格控制在 `14–38 字`，确保 1080p 单行字幕清爽不换行，并提前规避多音字（如古代粮食单位「石 `dàn`」改写为「担」）。
   - **专属代码地图高光**（2–3 个该城独有的矢量图层/剖面/形制对比 SVG）；
   - **地缘安全检查**：纯自然地形/水系底图，不画国界线，远离争议边界。
2. 在工作区初始化项目并复制 Remotion 模板：
   ```bash
   SKILL_DIR="$HOME/.agents/skills/city-history-map-video"
   PROJECT_DIR="<WORKSPACE>/<city_id>-history-video"
   cp -R "$SKILL_DIR/templates/remotion-starter" "$PROJECT_DIR"
   ```

### Phase 1：生成三层满屏底图与真实高程剖面（Visual Gate 1）
1. 编写 `<PROJECT_DIR>/city_config.json`（参考 [templates/city_config.example.json](./templates/city_config.example.json)），确保 `macro` 经度跨度够宽（通常 ≥26°–30°），避免最广角镜头出现左右黑边。
2. 执行底图与高程剖面脚本：
   ```bash
   python3 "$SKILL_DIR/scripts/build_city_maps.py" --config "$PROJECT_DIR/city_config.json" --project-dir "$PROJECT_DIR"
   python3 "$SKILL_DIR/scripts/sample_dem_transect.py" --config "$PROJECT_DIR/city_config.json" --project-dir "$PROJECT_DIR"
   ```
3. **强制 Gate 1**：用 `read_file` 检查 `<PROJECT_DIR>/raw_data/maps_qa_preview.jpg`，确认城市中心红圈精准、地形图洁净无噪点，并记下各层 `minSafeFullBleedZoom`。

### Phase 2：构建并校验城市 WGS84 矢量数据（Visual Gate 2）
1. 编写城市矢量生成脚本，将以下精确 WGS84 数据写入 `<PROJECT_DIR>/src/city_vectors.json`（合并 `public/maps/map_bounds.json` 与 `public/maps/dem_transect.json`）：
   - 主水系与运河折线（精确沿真实主航道）；
   - 历代古城墙多边形（如汉/唐/明城墙）与核心城门/关隘坐标；
   - 战略缓冲区、现代跨河桥梁或高铁/铁路走廊；
   - 核心城市与山川地标坐标字典 `places`。
2. **强制 Gate 2**：用 Python PIL 将所有河流与城墙多边形叠画到 `city_satellite.jpg` 和 `regional_terrain.jpg` 生成 `raw_data/vectors_qa_overlay.jpg`，用 `read_file` 确认无偏移、无穿岛。

### Phase 3：先搜实拍视频 → 再搜实景照片 → 实在没有才生图（Visual Gate 3）
> **素材优先级铁律**：实测表明观众更信任真实地标航拍与历史实景，不喜欢过度使用 AI 生图。所有开场背景、章节过场与实景画中画必须严格遵守 **「1. 真实视频优先 → 2. 真实高清照片次之 → 3. 实在搜不到才 AI 生图兜底」** 的三级顺序。

1. **第一顺位：检索可商用真实地标视频（默认 `--kind video`，CC0 / Public domain / CC BY / Mixkit）**：
   ```bash
   python3 "$SKILL_DIR/scripts/fetch_city_photos.py" search --query "<City Landmark>" --kind video --limit 10
   python3 "$SKILL_DIR/scripts/fetch_city_photos.py" search-mixkit --category china --limit 20
   ```
   优先为开场背景（`HeroTitleOverlay`）、高潮全屏切镜（`FullscreenCutaway`）和画中画（`PhotoCard`）匹配真实航拍/地标视频（`public/videos/wiki_<id>.mp4`）。
2. **第二顺位：检索真实地标高清横版照片（仅在搜不到合适视频时回退 `--kind photo`）**：
   ```bash
   python3 "$SKILL_DIR/scripts/fetch_city_photos.py" search --query "<City Landmark>" --kind photo --limit 8
   python3 "$SKILL_DIR/scripts/fetch_city_photos.py" download --manifest "$PROJECT_DIR/photos_manifest.json" --project-dir "$PROJECT_DIR"
   ```
3. **最后兜底（仅当真实视频与照片均缺失时）：AI 意象画面**：
   - 只有在目标历史场景已完全不存于世、且 Wikimedia/Mixkit 确实检索不到任何可用的真实视频或实景照片时，才允许使用 `image-generator` 补充（16:9，无文字无水印，若用作开场则左侧三分之一偏暗留白，并在片中右下角清晰标注 `AI生成画面 · XXX意象（示意）`）。能用真实视频或照片的镜头绝不生图。
4. **强制 Gate 3**：用 `read_file` 审阅 `raw_data/wiki_photos_review.jpg`（含视频抽帧缩略图与照片）及任何兜底 AI 图，剔除游客杂乱、阴天发灰、纯石头铭牌、带水印或授权不合规的素材。

### Phase 4：合成旁白、时间轴与五声音阶配乐（Audio Gate 4）
1. 编写 `<PROJECT_DIR>/script.json`（或上下篇 `script_part1.json` / `script_part2.json`，参考 [templates/script.example.json](./templates/script.example.json)），为每个 `beat` 标注 `yearBadge`、`timelinePos` 与配乐情绪 `mood`（`epic | geo | tension | somber | hope`）。推荐从容纪录片停顿参数：`sentenceGap: 0.42–0.44`、`beatGap: 0.62–0.65`、`chapterGap: 1.45–1.48`（为转场中段驻留留足呼吸感）。
2. 运行音频流水线（二选一）：
   - **默认免费 `edge-tts` 男声**：
     ```bash
     python3 "$SKILL_DIR/scripts/build_city_audio.py" --script "$PROJECT_DIR/script.json" --project-dir "$PROJECT_DIR"
     ```
   - **高质感 Google Gemini 3.8 Flash TTS（推荐纪录片女声 `Vindemiatrix` / `Kore`，男声 `Orus`）**：
     ```bash
     python3 "$SKILL_DIR/scripts/build_gemini_audio.py" \
       --script "$PROJECT_DIR/script_part1.json" \
       --project-dir "$PROJECT_DIR" \
       --keys-file "<SCRATCH>/gemini_keys.txt" \
       --voice Vindemiatrix \
       --out-timeline src/timeline_part1.json \
       --out-audio public/audio/master_part1.mp3
     ```
     *(密钥只放在临时 `scratch/` 或 `GEMINI_API_KEY` 环境变量中，合成后立即清理，严禁写入工程源码；若只需纯旁白版，加 `--narration-only`。)*
3. **强制 Gate 4**：用 `ffmpeg` 截取 `master_audio.mp3` 的开头、中段、结尾各 20 秒，用 `read_file` 试听确认人声饱满清晰、无截断漏字、配乐情绪转场自然。

### Phase 5：编写城市代码地图编排 (`src/CityDocumentary.tsx`)
1. 安装前端依赖：`cd "$PROJECT_DIR" && npm install`
2. 参阅 [references/visual_system_and_code_map.md](./references/visual_system_and_code_map.md)，直接组合模板里的地图原语、HUD 原语与转场组件（`Transitions.tsx`）编写编排与独立封面（`<Still>`）：
   - **短视频开场与结尾**：开场用 `CityMarqueeIntro`（多排关联古都/历史名城文字左右滚动 → 定格目标城 → 对开金边蒙版秒入真实地图）；中段关键悬念配合 `HookRibbonPill` 顶部居中提示条；结尾用真 SVG `<mask>` 的 `KnockoutTextEnding`（上篇「未完待续」、下篇「城市名」透出实景光影）；
   - **三类转场与驻留规范**：在章节硬切处合理搭配 `MaskWipeTransition`（蒙版转场）、`ForegroundOccluderTransition`（实景画中画遮挡物转场）与 `CrossDissolveTransition`（不透明叠化转场），**总时长 `1.45–1.85s` 且中段清晰驻留 `0.8–1.1s`**，地图镜头硬切隐藏在驻留中心（`nextBeat.startSec - 0.80` → `-0.50`），左上角 `ChapterSealHeader` 延后至 `+0.15s` 滑入；
   - **独立爆款封面**：用 Remotion `<Still>` 单独排高点击封面（视觉大片 + 地图坐标准星 + 红金数字勾子 + 内嵌代码迷你数据卡）；
   - **全部动效必须动态锚定到 `beat(id)` 与 `sent(beatId, idx)`**，严禁硬编码秒数；**所有镜头 `zoom >= minSafeFullBleedZoom`**；
   - 将 SIL OFL 1.1 免费中文字体（`NotoSerifSC` / `NotoSansSC`）放入 `public/fonts/`，由模板内置的 `loadFonts.ts`（`FontFace + staticFile + delayRender`）强制加载，防止静默回退到受版权限制的系统字体。
3. 类型检查：`cd "$PROJECT_DIR" && npx tsc --noEmit`

### Phase 6：16 帧全片视觉 QA（Visual Gate 5）
```bash
node "$SKILL_DIR/scripts/render_qa_stills.cjs" --project-dir "$PROJECT_DIR" --composition CityHistoryMap --count 16
```
**强制 Gate 5**：用 `read_file` 检查 `raw_data/qa_sheet_1.jpg`、`raw_data/qa_sheet_2.jpg` 及关键高清单帧，对照 [references/pitfalls_and_qa_gates.md](./references/pitfalls_and_qa_gates.md) 逐项排查黑边、文字碰撞、卡片换行与 HUD 重叠，修复后重出单帧确认。

### Phase 7：1080p 成品渲染与交付校验
```bash
node "$SKILL_DIR/scripts/render_full_video.cjs" \
  --project-dir "$PROJECT_DIR" \
  --out "<WORKSPACE>/一张地图看懂<城市名>_<副标题>.mp4" \
  --cover "<WORKSPACE>/一张地图看懂<城市名>_封面.jpg" \
  --composition CityHistoryMap \
  --concurrency 8
```
渲染完成后执行 `ffprobe` 校验音画时长一致，并从成片抽 9 帧拼 3×3 验证图用 `read_file` 终检，交付成片、1080p 封面及可复用源码链接。
