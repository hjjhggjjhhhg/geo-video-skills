# Remotion 引擎（Remotion Pipeline）

参考实现：`templates/reference-australia/`。它是**可运行**的 3D 卫星地图 + 航线 + 实拍视频 + HUD + 封面工程；新地区按 `MIGRATION.md` 改。

---

## 1. 架构

```
src/
  index.ts                     registerRoot
  Root.tsx                     Composition + 2 Still (横/竖封面)
  AerialRegionComposition.tsx  ThreeCanvas + 3D layers + CinemaHud + Audio
  dataLoader.ts                satellite/DEM/vectors 加载
  geo.ts                       WORLD_W/H, shapeElevation, projectToScreen
  timeline.ts                  相机关键帧 + 每帧状态（地区专属）
  components/
    RegionSatelliteMesh.tsx    卫星纹理 + DEM 顶点位移 + 云影
    SatelliteCloudLayer.tsx    云层
    AerialFlightPath.tsx       金色航线 + 飞行头
    CinemaHud.tsx              标题/章节/地点 pin/字幕/视频切镜/片尾
  doc_script_data.json         音频脚本生成的时间轴
public/
  data/region_satellite.jpg
  data/region_dem_16bit.png
  data/region_vectors.json
  videos/*.mp4
  photos/*.jpg
  audio/master_audio.mp3       narration only
```

数据流：

```
region_config.json ──build_region_data.py──> public/data/region_* + vectors
script.json ──build_documentary_audio.py──> src/doc_script_data.json + audio
media_manifest.json ──fetch_licensed_media.py──> public/videos|photos + CREDITS
```

---

## 2. 数据契约

`region_vectors.json`：

```json
{
  "meta": {
    "regionName": "", "regionNameEn": "",
    "lon0": 0, "lat0": 0,
    "xMin": -0.4, "xMax": 0.4, "yMin": -0.3, "yMax": 0.3,
    "texW": 2560, "texH": 1920, "aspect": 1.333,
    "demGridW": 512, "demGridH": 384,
    "elevMin": -200, "elevMax": 3724, "refPeak": 3724
  },
  "places": {
    "奥克兰": { "zh": "奥克兰", "en": "Auckland", "lon": 174.7, "lat": -36.8,
               "u": 0.62, "v": 0.27, "elev": 20, "kind": "city", "coordStr": "36.85°S · 174.76°E" }
  },
  "route": [[0.6, 0.25, 20], [0.55, 0.35, 80]]
}
```

`doc_script_data.json`：

```json
{
  "durationSec": 186.16,
  "endCreditStartSec": 178.16,
  "acts": { "intro": { "start": 0, "end": 20.1, "title": "序章", "en": "PROLOGUE" } },
  "beats": [{ "id": "s01", "act": "intro", "start": 2.4, "end": 10.6,
              "slotStart": 0, "slotEnd": 10.6,
              "subtitles": [{ "text": "...", "start": 2.4, "end": 6.0 }] }],
  "photos": [{ "beatId": "s03", "act": "north", "start": 24.0, "end": 31.0,
               "type": "video", "file": "videos/auckland.mp4", "videoStart": 1.0,
               "tag": "...", "title": "...", "sub": "...",
               "zoomFrom": 1.01, "zoomTo": 1.07, "panX": -0.8, "credit": "..." }]
}
```

`timeline.ts` 只读这两个 JSON，不读别的地方。

---

## 3. 相机关键帧

`KEYFRAMES` 是时间 → 相机：

```ts
{
  t: 0,
  pos: [0, 14.5, 5.2],
  target: [0, 0, 0.35],
  fov: 38,
  clearXZ: [0, 0.2],     // 云层清除中心（世界 x,z）
  clearRadius: 0.5,
  flightProgress: 0.0
}
```

规则：

- 用 `smootherstep` 插值，不要线性。
- 每个章节至少 2 个关键帧：进入 + 停靠。
- 环绕 90° 时加一个中间弧线关键帧，避免穿模。
- `fov` 35–38；近景 `elevationScale ≤1.35`，远景 1.2–1.5。
- `target` 用 `u,v` 反算：`x=(u-0.5)*WORLD_W, z=(v-0.5)*WORLD_H, y≈0.1`。
- `flightProgress` 是闭环 0..1，和 `route` 点数无关。

相机距离估算：

```
distance ≈ (regionWidth / 2) / tan(fov/2) * 1.2
```

不要凭感觉写 `pos`，先渲染 still 看构图。

---

## 4. 视频层（必须这样写）

`CinemaHud.tsx` 的 video 分支：

```tsx
<Sequence
  from={Math.round(event.start * fps)}
  durationInFrames={Math.max(1, Math.round((event.end - event.start) * fps))}
  layout="none"
>
  <Video
    src={staticFile(event.file)}
    muted
    trimBefore={Math.round((event.videoStart ?? 0) * fps)}
    style={{
      position: "absolute", inset: 0, width: "100%", height: "100%",
      objectFit: "cover",
      transform: `scale(${scale}) translateX(${panX}%)`,
      transformOrigin: "center center",
    }}
  />
</Sequence>
```

为什么：

- `@remotion/media` 的 `<Video>` 时间轴是**相对 `<Sequence>`** 的；直接放在层里会按整个 composition 时间播放，画面会黑/冻结。
- `trimBefore` 单位是**帧**，不是秒。`videoStart` 是秒，需要 `* fps`。
- `durationInFrames` 控制片段在画面里播放多久；不要超过源片段长度。
- `muted` 必须加；素材原声会污染旁白。

照片分支保持 `<Img>` + `objectFit: cover`。

---

## 5. HUD

`CinemaHud` 的层级：

1. 3D 投影地点 pin（`projectToScreen` + 安全区边距）。
2. 全屏视频/照片切镜 + 底部 scrim + 左下角（tag/title/sub）。
3. 顶部章节标题（中/英）。
4. 字幕（底部安全区）。
5. 片头大标题。
6. 片尾 co-production + 素材鸣谢。

**不要**把字幕放在画面最底部 100px 内；抖音/视频号 UI 会盖住。

---

## 5.5 9:16 竖屏视频变体

参考工程是 **16:9 1280×720**；竖屏封面是 1080×1920。若要把**正片**也做成 9:16，不是改一个宽度就行，需要同步改四处：

1. **Composition**：`Root.tsx` 的 `width=1080 height=1920`，`timeline.ts` 的 `VIDEO_WIDTH/VIDEO_HEIGHT` 同步改。
2. **相机**：竖屏水平 FOV 变窄，`fov` 35–38 时主体会被裁。把相机后移约 1.3–1.5 倍，或 `fov` 提到 48–55；先渲染 still 确认主体完整。
3. **HUD**：`CinemaHud.tsx` 的坐标/字号是按 1280×720 写的。竖屏要单独做一套：
   - 标题在顶部 120–420px；
   - 地点 pin 的安全区左右各 80px；
   - 字幕在底部 180px 以上（避开抖音 UI）；
   - 视频卡片/角标改成上下堆叠。
   建议复制 `CinemaHud.tsx` 为 `CinemaHudVertical.tsx`，不要在一个文件里堆两套坐标。
4. **封面**：竖屏封面已经是 1080×1920；横屏封面可以不出。

成本：约 1–2 小时布局 + 1 次全量渲染；不要承诺“改个宽高就行”。如果不确定平台，优先 16:9 正片 + 1080×1920 竖屏封面（本 skill 默认）。

## 6. 封面

- 横版：`1920×1080`，标题在左，地图在右，底部 4 张卡。
- 竖版：`1080×1920`，标题在上，地图居中，底部 3 张卡。
- 竖版顶部留 76–100px 安全区；底部卡片在 214px 以上；底部信息在 118px。
- 封面用 `ThreeCanvas` 渲染，不要截图拼贴；地图和视频里的视觉一致。
- 竖版相机：`position [0, 15.2, 9.4]`、`fov 46` 是新西兰/澳大利亚这种纵向大陆的起点；小岛要拉近。

---

## 7. 渲染

```bash
npx tsc --noEmit
npx remotion bundle src/index.ts --out-dir=out/bundle
npx remotion still out/bundle RegionCover out/cover.jpg --image-format=jpeg --jpeg-quality=95 --gl=angle
npx remotion still out/bundle RegionVerticalCover out/cover_vertical.jpg --image-format=jpeg --jpeg-quality=95 --gl=angle
# 关键帧审计（见 visual_qa.md）
npx remotion render out/bundle AerialRegion out/raw_video.mp4 \
  --codec=h264 --crf=18 --pixel-format=yuv420p --gl=angle --concurrency=4
```

- macOS 用 `--gl=angle`（Metal）；Linux 可试 `swangle`。
- 720p / 30fps / 186s 约 12 分钟（4 并发，含 11 段视频）。
- 渲染前先 bundle，否则改的 `doc_script_data.json` 不会进 bundle。

封装封面：

```bash
ffmpeg -y -i out/raw_video.mp4 -i out/cover_vertical.jpg \
  -map 0:v:0 -map 0:a:0 -map 1:v:0 \
  -c:v:0 copy -c:a copy -c:v:1 copy \
  -disposition:v:1 attached_pic -movflags +faststart \
  "../航拍<地区>_纪录片.mp4"
```

**不要加 `-shortest`**：它和 `attached_pic` 一起会把成片截短（实测 180s 变 170s）。

---

## 8. 常见错误

| 错误 | 原因 | 修复 |
| --- | --- | --- |
| 视频黑屏 | `<Video>` 没包 `<Sequence>` | 按第 4 节写 |
| 视频从 0 秒开始 | `trimBefore` 用了秒 | `* fps` |
| 成片变短 | 封装加了 `-shortest` | 去掉 |
| 地图拉伸 | `WORLD_W` 写死 | `WORLD_H * meta.aspect` |
| 山峰像针 | `elevationScale` 过大 | 近景 ≤1.35 |
| 字幕被 UI 挡 | 字幕太靠底 | 底部安全区 ≥100px |
| 地点 pin 飞出去 | `projectToScreen` 没裁 | 安全区边距 + `visible` |
| 渲染很慢 | 4K 视频/照片 | 素材统一 720p/1600×900 |
| 改 JSON 不生效 | 没重新 bundle | `npm run bundle` |
