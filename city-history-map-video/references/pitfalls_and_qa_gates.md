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
- 将城市的核心河流（如渭河/长江/黄河/岷江）、历代城墙多边形、桥梁/运河直接叠加绘制到 `city_satellite.jpg` 与 `regional_terrain.jpg` 输出 `raw_data/vectors_qa_overlay.jpg` 并用 `read_file` 检查：
  - 河流发光中线必须贴合真实主航道，不得切穿江心洲或偏离河谷；
  - 城墙拐点必须紧贴真实卫星图上的古城墙/护城河轮廓。

### Gate 3：实拍视频/照片优先与兜底 AI 画面审查（下完素材后）
- 确认已严格遵循 **先搜实拍视频（`--kind video` / `search-mixkit`）→ 再搜实景照片（`--kind photo`）→ 实在搜不到才 AI 生图兜底** 的顺序；
- 用 `read_file` 检查 `raw_data/wiki_photos_review.jpg`（含视频抽帧与照片）及任何兜底 AI 画面：
  - 淘汰游客乱入、阴天发灰、纯石头铭牌、现代商业招牌抢镜、带水印或非 CC0/PD/CC BY/Mixkit 授权的素材；
  - 仅在实在无实拍素材时才允许 AI 生图，且必须 16:9、零文字/零水印，并在片中右下角清晰标注 `AI生成画面 · XXX意象（示意）`。

### Gate 4：旁白截断自检与音画试听（执行完 `build_city_audio.py` 后）
- `build_city_audio.py` 已内置 **TTS 截断自检**（自动删除并重试 `语速 > 6.2字/秒` 或 `< 0.95秒` 的异常片段）；仍需抽检前/中/尾各 20 秒 `master_audio.mp3`，用 `read_file` 亲耳确认吐字完整、无错读多音字、人声清晰高于配乐且无削波爆音。

### Gate 5：全片 16 帧视觉抽检（正式渲染 1080p 之前！）
- 运行 `render_qa_stills.cjs` 渲染覆盖开场、所有章节、数据卡、竹简、AI 转场、片尾 CTA 的 16 张关键帧与 2 张拼图 `raw_data/qa_sheet_1.jpg` / `qa_sheet_2.jpg`，用 `read_file` 逐张验收：
  - **四边满屏零黑边**（尤其检查最广角宏观镜头左右边缘！）；
  - **零文字碰撞**（特别检查河流标签 vs 城市名、城门名 vs 城墙内文字、卡片标题是否异常换行）；
  - **HUD 避让**（右上角同时只允许出现一个组件：遥测栏 / 朝代仪表盘 / 对比卡 / 实景图卡）；
- **免费商用字体校验**（确认全部文字均由 SIL OFL 免费可商用简体中文字体如思源宋体/思源黑体/Noto CJK SC 渲染，未回退到苹方、微软雅黑、华文宋体等受版权限制的系统字体）。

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
