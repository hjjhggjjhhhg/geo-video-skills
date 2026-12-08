# 强制 5 道质量门禁与高频踩坑清单

本清单浓缩自南京实战验证中的所有关键踩坑与修复，每做一座新城市**必须逐条过关**。

---

## 五道强制 QA 门禁

### Gate 1：底图与地理投影对齐校验（执行完 `build_city_maps.py` 后）
- 用 `read_file` 打开 `raw_data/maps_qa_preview.jpg`，检查 5 张底图：
  1. 红圈是否精准落在目标城市中心？
  2. `regional_terrain` 与 `city_terrain` 表面是否干净无稻田/鱼塘蓝色噪点？（切记：`build_city_maps.py` 已禁用卫星色水体启发式，仅用 Natural Earth 10m 矢量湖海 + 海岸 DEM，严禁随意改回！）
  3. 记录控制台打印的 `minSafeFullBleedZoom`（例如 `macro minZ=6.60`），确保 `choreography` 里所有镜头的 `zoom` **严格大于等于**对应底图的 `minSafeFullBleedZoom`！
  4. **地缘政治安全预检**：不画国界线、不触碰争议边境区域；宏观图以自然地形和历史水系为主，聚焦中国腹地/流域自然地理单元。

### Gate 2：矢量坐标实景叠图校验（写完 `city_vectors.json` 后）
- 描绘高精城墙与城区河道前，先在 `city_satellite.jpg` 上绘制临时 `0.02°` 经纬网格标定图（`raw_data/city_calib_grid.jpg`），直接读取真实城墙拐点与河道中心坐标，可一步实现像素级贴合；
- 将城市的核心河流（如渭河/长江/黄河/岷江）、历代城墙多边形、桥梁/运河直接叠加绘制到 `city_satellite.jpg` 与 `regional_terrain.jpg` 输出 `raw_data/vectors_qa_overlay.jpg` 并用 `read_file` 检查：
  - 河流发光中线必须贴合真实主航道，不得切穿江心洲、偏离河谷或出现跨省直线飞线；
  - 城墙拐点必须紧贴真实卫星图上的古城墙/护城河轮廓。

### Gate 3：实拍视频/照片优先与兜底 AI 画面审查（下完素材后）
- 确认已严格遵循 **先搜实拍视频（`--kind video` / `search-mixkit`）→ 再搜实景照片（`--kind photo`）→ 实在搜不到才 AI 生图兜底** 的顺序；
- 用 `read_file` 检查 `raw_data/wiki_photos_review.jpg`（含视频抽帧与照片）及任何兜底 AI 画面：
  - 淘汰游客乱入、阴天发灰、纯石头铭牌、现代商业招牌抢镜、带水印或非 CC0/PD/CC BY/Mixkit 授权的素材；
  - 仅在实在无实拍素材时才允许 AI 生图，且必须 16:9、零文字/零水印，并在片中右下角清晰标注 `AI生成画面 · XXX意象（示意）`。

### Gate 4：旁白截断、多音字与音色语速试听（执行完音频脚本后）
- 写稿时单句控制在 `≤38 字`（杜绝 1080p 单行字幕溢出换行），提前替换高危古汉语多音字（如粮食单位「石 `dàn`」在 TTS 中极易误读为 `shí`，改写为「担」即可彻底消除误读）；
- `build_city_audio.py` 与 `build_gemini_audio.py` 均已内置截断自检；使用 Gemini TTS 时需先用单句试听确认音色性别（**`Orus` 为男声，`Vindemiatrix` / `Kore` 为女声**）与语速（目标 `3.5–4.1 字/秒`）；
- 仍需抽检前/中/尾各 20 秒 `master_audio.mp3`，用 `read_file` 亲耳确认吐字完整、无错读多音字、人声清晰高于配乐且无削波爆音。

### Gate 5：全片关键帧与转场驻留视觉抽检（正式渲染 1080p 之前！）
- 运行 `render_qa_stills.cjs`（或上下篇抽检脚本）渲染覆盖开场滚动/定格、所有章节、三类转场驻留中段、数据卡、竹简、实景图卡与文字镂空结尾的关键帧与拼图，用 `read_file` 逐张验收：
  - **四边满屏零黑边**（尤其检查最广角宏观镜头左右边缘！）；
  - **转场驻留清晰不闪切**（抽检转场早/中/晚三帧，确认标题完整驻留 `0.8–1.1s` 且不与 `ChapterSealHeader` 或字幕撞车）；
  - **零文字碰撞与零孤字换行**（特别检查河流标签 vs 城市名、城门名 vs 城墙内文字、数据卡标题加 `whiteSpace: "nowrap"`、高程剖面高亮标注置于参考水位线上方留白区）；
  - **HUD 避让**（右上角同时只允许出现一个组件：遥测栏 / 朝代仪表盘 / 对比卡 / 实景图卡 / 地层图）；
  - **免费商用字体校验**（确认全部文字均由 `loadFonts.ts` 加载的 SIL OFL 1.1 免费可商用简体中文字体渲染，未静默回退到苹方、微软雅黑、华文宋体等受版权限制的系统字体）。

---

## 高频技术踩坑与已固化修复

| 踩坑现象 | 根因 | 已固化解决方案 |
| --- | --- | --- |
| Remotion 报 `icudtl.dat not found in bundle` / `Target closed` | macOS 工作区路径含中文字符，导致 Remotion 内置 `chrome-headless-shell` 找不到 ICU 数据 | 在 `remotion.config.ts` 与渲染脚本中显式指定系统 Chrome：`/Applications/Google Chrome.app/Contents/MacOS/Google Chrome` |
| 镜头拉远时地图边缘露出深黑矩形底色 | 切换缩放层时把底层的 `macro`/`regional` 透明度降到了 0，而上层 `city` 覆盖经纬度比视口窄 | `MultiLayerBasemap` **永不关闭父级更广底图**，只将子图层叠在上方并用四边 CSS `mask-composite: intersect` 柔和羽化；同时保证 `macro` 经度跨度足够覆盖 `zoom >= 6.6` 的 16:9 视口 |
| `ValueError: math domain error` on `ne_10m_land.geojson` | Natural Earth 全球陆地含南极点 `lat=-90°`，Web Mercator `tan(rad)` 溢出 | `lat_to_norm_y` 与 `lat_to_tile_y` 统一 `clamp(-85.0511, 85.0511)` |
| `edge-tts` 并发报 `ConnectionResetError` 或偷偷产出 0.3 秒截断音频 | 微软 Bing 语音接口对高并发连接断流且偶发写入半截 MP3 | 并发锁 `Semaphore(2)` + 5 次指数退避重试 + 按字符数强制校验最小时长，短于阈值自动删缓存重跑 |
| TypeScript 报 JSON 坐标类型 `number[][]` 无法直接转 `[number, number][]` | TS 对静态 JSON import 推导为不定长 `number[]` | 统一使用 `rawJson as unknown as CityGeoData` |
| 成品 MP4 在网页/微信/QuickTime 拖动卡顿 | Remotion 默认把 `moov` 原子写在文件尾部 | `render_full_video.cjs` 渲染完成后自动执行无损 `ffmpeg -c copy -movflags +faststart` |
| 单张 `npx remotion still` 循环跑 16 次极慢 | 每次 CLI 调用都重新 webpack 打包并冷启动浏览器 | 使用 `render_qa_stills.cjs` 调用 `@remotion/bundler` **单次打包 + 单浏览器会话**批量渲染 16 帧（约 15 秒完成） |
| 转场标题（如「1128 · 黄河南迁」）一闪而过看不清 | 转场总长仅 `0.85–1.05s` 且呈三角波无停留 | `Transitions.tsx` 全部三类转场已固化**中段驻留平台**（总长 `1.45–1.85s`，驻留 `0.8–1.1s`），搭配 `chapterGap: 1.45s`，地图硬切藏在驻留中心，章节章印延后 `+0.15s` 滑入 |
| macOS 缺失系统思源字体导致静默回退苹方/华文宋体，或 CSS `url("/fonts/...")` 报 webpack 模块找不到 | macOS 不自带 `Noto Serif/Sans SC`；CSS 根路径会被 webpack 当模块解析 | 将本地 SIL OFL `.otf/.ttf` 放入 `public/fonts/`，使用模板内置的 `src/loadFonts.ts`（`new FontFace` + `staticFile` + `delayRender`）强制加载 |
| Natural Earth 10m 河流裁剪后出现跨省直线飞线 | `MultiLineString` 分段顺序乱序或跨框截断后被直接 `extend` 拼接 | 裁剪连续在框子段后，仅对**端点距离 `<0.25°`** 的段落做贪心最近邻首尾拼接，并取最长主干且按西→东排序 |
| 选错 Gemini TTS 音色性别或原生语速偏慢（`~2.8–3.1 字/秒`） | `Orus` 实为男声；Gemini TTS 纪录片提示词易放慢停顿 | 先单句试听确认音色（女声选 `Vindemiatrix` / `Kore`，男声选 `Orus`）；使用 `build_gemini_audio.py` 内置自适应 `ffmpeg atempo` 校准至 `3.5–4.1 字/秒` |
| 短视频用 `+9%` 加速导致听感急促像营销号 | 把“内容短平快”误做成了“语速硬加速” | 保持第一版从容语速与自然停顿，靠**拆上下篇 + 砍废话 + 埋悬念勾子**实现短平快节奏 |
| 镂空文字结尾左侧笔画发暗看不清 | 底图左侧原本为封面留黑，直接做 `<mask>` 导致左边字变黑 | `KnockoutTextEnding` 内置亮度增强与 `imageOffsetX` 横移参数，把画面最亮光影移到文字正中 |
| 新建城市项目反复拉 GitHub GeoJSON 卡顿或 `npm install` 耗时久 | `raw.githubusercontent.com` 偶发限速且 `node_modules` 体积大 | 同工作区存在兄弟城市工程时，直接复用已缓存的 `ne_10m_lakes/land/rivers.geojson`，并在 macOS APFS 下用 `cp -cR` 零空间秒克隆 `node_modules` |
