# 视觉设计系统与代码驱动地图规范

所有城市系列共享同一套高辨识度的纪录片视觉基因，确保整个系列在 B 站 / 抖音 / 视频号形成强品牌统一感，同时**最大限度用代码动态绘制地图内容**。

---

## 1. 色彩与排版令牌（Design Tokens）

| 元素 | 规范值 | 说明 |
| --- | --- | --- |
| 分辨率 / 帧率 | `1920 × 1080` @ `30 fps` | H.264 `crf=19`、`yuv420p`、`+faststart` |
| 主标题 / 章节 / 典籍字体 | `"Noto Serif CJK SC", "Source Han Serif SC", "Source Han Serif CN", "Noto Serif SC", "LXGW WenKai", serif` | SIL OFL 1.1 免费可商用简体中文字体（端庄历史金石质感；禁用 `Songti SC`/`STSong` 等商用版权字体） |
| 字幕 / 数据 / 遥测字体 | `"Noto Sans CJK SC", "Source Han Sans SC", "Source Han Sans CN", "Noto Sans SC", "WenQuanYi Micro Hei", sans-serif` | SIL OFL 1.1 免费可商用简体中文字体（极致易读性；禁用 `PingFang SC`/`Microsoft YaHei`/`Hiragino Sans GB` 等商用版权字体） |
| 金属古金渐变（主标题/大字） | `#FFF3B8 → #F5C85E → #C98A28` | 配合 `drop-shadow(0 8px 22px rgba(0,0,0,0.9))` |
| 朱红章印（章节方块/朝代胶囊） | `#B52E24 → #8F1E18`（纯色 `#A82820`） | 细微暖金内描边 `rgba(255,220,170,0.28)` |
| 卡片底色与金边 | `rgba(15, 18, 24, 0.88)` + `1.3px solid rgba(220, 180, 102, 0.6)` | 悬浮于地图之上不闷不糊 |
| 地形浮雕底图色盘 | 暖羊皮纸沙黄 `#B0A67F` → 橄榄丘陵 `#908C64` → 古铜山脉 `#AC956A` + 湖海青蓝 `#2E6C9C` | 与卫星底图反差清晰，文字一眼可读 |
| 发光水系（河流/运河） | 外晕 `rgba(56,188,255,0.48)` + 主线 `#5BD6FF` + 内核 `#D8F8FF` + 顺流白色动态虚线 | 用 `strokeDashoffset={-t * 48}` 让江河真正“流动” |
| 城墙轮廓语义色 | **红色** `#FF5240`（已毁/古遗址/战火城址）；**暖橙** `#FF9F45`（早期前身/过渡城址）；**帝王金** `#FFD262`（鼎盛/现存核心城墙） | 同一城市最多同时叠放 2 层城墙以保持画面清爽 |
| 军事与迁徙箭头 | **金色** `#FFD36E`（建国北伐/文明迁徙/迁都）；**绯红** `#FF5242`（外敌攻势/破城渡江）；**青蓝** `#6BE6FF`（防守反击/水利分流） | 二次贝塞尔弧线 + 切线自动旋转箭头 |

---

## 2. 「多用代码实现地图」的 8 大核心模块

在每个城市项目中，优先通过 `MapPrimitives.tsx` 与 `HudPrimitives.tsx` 用代码渲染以下地图语言（而非贴静态截图）：

1. **连续 Web Mercator 镜头系统 (`projection.ts`)**：
   - `evaluateCamera(t, keyframes)` 使用 `smootherstep` 插值 `(lon, lat, zoom, terrainOpacity, satOpacity, dim, desaturate)`。
   - 所有矢量图形（河流、城墙、关隘、行军线、标尺）统一调用 `projectPoint(lon, lat, cam)`，与三层栅格底图 **0.00 px 严格对齐**。
2. **动态经纬网 + 右上角实时经纬度与动态公里比例尺 (`GraticuleLayer` + `TelemetryScaleBar`)**：
   - 随 `cam.zoom` 自动切换 `2° / 0.5° / 0.1°` 经纬格与 `5 / 10 / 20 / 50 / 200 km` 比例尺。
   - 当右上角出现朝代仪表盘、数据对比卡或实景图卡时自动隐藏遥测栏，防止遮挡。
3. **三层发光流动水系 (`FlowingRiver`)**：
   - 河流/运河使用 Catmull-Rom 平滑曲线 + `strokeDashoffset` 逐步绘入 + 顺流动态水波光带。
4. **多朝代古城轮廓演进 (`AnimatedWall`)**：
   - 按真实 WGS84 坐标依次描边展现城市“移位、扩张、嵌套或重建”（例如南京 5 代城墙、西安汉/唐/明嵌套、洛阳五都荟洛、北京金/元/明清漂移）。
5. **真实 DEM 高程剖面联动 (`ElevationProfileCard` + 地图同步剖面线)**：
   - 直接读取 `sample_dem_transect.py` 采样的真实海拔曲线，左下角实时绘制地形断面，同时地图上同步滑行金色探测点。
6. **战略纵深斜纹区与距离标尺 (`HatchedZone` + `DistanceCaliper`)**：
   - 用斜纹填充 + 虚线标尺直观讲透“地理死穴”（如南京江淮 200km 纵深、西安三门峡漕运咽喉、北京辽西走廊、开封地上悬河）。
7. **军事/迁徙/铁路脉冲动画 (`CampaignArrow` + `FactionNode` + `RailPulseLine`)**：
   - 脉冲势力圆环 + 弯曲弧线箭头 + 尾声现代铁路/高铁/运河流动光带。
8. **古籍竹简与历史数据看板 (`BambooQuoteCard` + `DynastyDashboard` + `ComparisonTableCard`)**：
   - 竖排自右向左竹简卡片（每城 2–3 张核心古籍引文）；右上角动态递增的政权计数器或国祚对比柱状图；城市形制对比 SVG。

---

## 3. 音频与节奏规范

- **时长定位**：`5.5 – 8.0 分钟`（约 60–85 句精炼口播，1,500–2,000 字），**宁紧勿水**。
- **旁白语音**：`edge-tts` `zh-CN-YunjianNeural`（`rate="+2%"`, `pitch="-3Hz"`），经过高通 72Hz + 165Hz 暖胸腔提升 + 360Hz 去闷 + 2.9kHz 清晰度 + 轻压缩/限幅，呈现纪录片厚重讲述感。
- **情绪乐章（`mood` 字段自动驱动）**：
  - `epic`：开篇钩子、大一统北伐（深沉战鼓 + 低音弦乐 + 稀疏低音古筝）
  - `geo`：地理山形水势、城址演进（物理建模五声音阶古筝韵律 + 轻鼓点）
  - `tension`：战略死穴、破城决战（紧凑低音战鼓 + 紧绷古筝）
  - `somber`：历史苦难、哀思凭吊（极简低音弦乐 + 稀疏柔和钢琴，画面同步降饱和度 `desaturate: 0.85`）
  - `hope`：尾声破局、现代重生（温暖毡槌钢琴琶音 + 明亮和弦 + 轻盈古筝泛音）
- **侧链闪避**：人声发声时配乐自动压低 `-5.7 dB`，句间/章节空隙柔和回升。
