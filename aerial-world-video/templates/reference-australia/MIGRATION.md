# 把「澳大利亚」参考项目迁移到新地区

这个目录是**可运行的参考实现**（不含 `public/data`、`public/audio`、`public/videos`、`node_modules`、`out`）。它已经验证过：3D 卫星地图 + 航线 + 11 段实拍视频 + 逐句停顿解说 + 横/竖封面 + 无 BGM 输出。

复制到工作区：

```bash
cp -R ~/.agents/skills/aerial-world-video/templates/reference-australia "<WORKSPACE>/<region>-aerial"
cd "<WORKSPACE>/<region>-aerial"
npm install
```

然后按下面 12 步改。**不要改组件内部逻辑**，除非你确定要改视觉风格。

---

## 1. 数据路径（必须改）

`src/dataLoader.ts` 现在读：

```ts
staticFile("data/australia_satellite.jpg")
staticFile("data/australia_dem_16bit.png")
staticFile("data/australia_vectors.json")
```

改成：

```ts
staticFile("data/region_satellite.jpg")
staticFile("data/region_dem_16bit.png")
staticFile("data/region_vectors.json")
```

接口名 `LoadedAusAssets` / `loadAusAssets` 可以保留（只是名字），也可以全局重命名为 `LoadedRegionAssets` / `loadRegionAssets`。

## 2. `src/geo.ts` 的世界尺寸（必须改）

参考项目硬编码：

```ts
export const WORLD_H = 10.0;
export const WORLD_W = 13.333333; // 2816 / 2112 = 4:3
export const REF_PEAK = 2228.0;   // Mount Kosciuszko
```

新地区要按 `region_vectors.json` 的 `meta` 改：

```ts
export const WORLD_H = 10.0;
export const WORLD_W = WORLD_H * META.aspect; // 例如新西兰是竖长，aspect < 1
export const REF_PEAK = META.refPeak;
```

`BASE_ELEV_HEIGHT` 控制夸张程度：山脉多的地区保持 `0.56`，平坦地区可以 `0.4–0.5`。`shapeElevation()` 不用改。

## 3. `src/types.ts`

把 `AusMeta` / `AusPlace` / `AusVectors` 改名为 `RegionMeta` / `RegionPlace` / `RegionVectors` 即可；字段不用变。`PhotoEvent` 已经有 `type: "photo" | "video"`、`videoStart`、`credit`。

## 4. 时间轴（核心工作）

`src/timeline.ts` 是**地区专属文件**，必须按新地区重写：

- `KEYFRAMES`：按 `doc_script_data.json` 的 `acts` 起止时间，写 8–14 个相机关键帧。参考项目里的 `t.sydney.start + 5.8` 这种写法可以保留。
- `addPlace(...)`：把澳大利亚的 6 个主地点 + 6 个辅助地点，换成新地区的 `region_vectors.json` 里的 `places`。每个 `addPlace` 的窗口用 `windowFade(t, act.start, act.start+1.0, nextAct.start-0.5, nextAct.start+0.5)`。
- 章节标题/英文名从 `DOC_DATA.acts` 读，不要在 `timeline.ts` 里硬编码中文。
- `introTitleOpacity`、`chapterBadgeOpacity`、`cloudCoverage`、`endCredit` 可以原样保留。
- `flightProgress` 对应 `AerialFlightPath` 的 0..1 闭环进度；参考项目的 0.0→1.0 分段可复用。

> 相机安全：`elevationScale` 在近景不要超过 1.35；远看/俯冲可以用 1.4–1.6。参考项目是 1.25，比较稳。

## 5. HUD 文案（必须改）

`src/components/CinemaHud.tsx` 里：

- 顶部章节副标题 `SATELLITE CLOUD DOCUMENTARY · ...` 可以保留。
- 片头大标题 `航拍澳大利亚`、`AERIAL AUSTRALIA`、`地标建筑与自然生灵` 改成新地区。
- 片尾 CO-PRODUCTION 的 `《航拍澳大利亚 · AERIAL AUSTRALIA》` 改成新地区。
- 片尾素材鸣谢行保留 `Wikimedia Commons (CC BY) / Mixkit`，把作者名换成新素材的作者。
- 字幕、光晕、地图 pin、end credit 逻辑**不要动**。

## 6. 组合与 Root

- `src/AerialAustraliaComposition.tsx` → `src/AerialRegionComposition.tsx`，组件名同步改。
- `src/Root.tsx` 的 `Composition id="AerialAustralia"` → `AerialRegion`，`Still id="AustraliaCover"` → `RegionCover`，`Still id="AustraliaVerticalCover"` → `RegionVerticalCover`。
- `package.json` 的 `bundle` / `render` / `cover` 脚本里的 composition 名同步改。

## 7. 封面

- `src/AustraliaCoverStill.tsx` → `RegionCoverStill.tsx`：改标题、英文名、封面四张卡（换成新地区的地标/动物）。
- `src/AustraliaVerticalCover.tsx` → `RegionVerticalCover.tsx`：改顶部标签、主标题、副标题、三张卡、底部统计。
- 竖屏封面的 `ThreeCanvas` 相机在文件顶部 `VerticalCamera`；换地区后先渲染一张 still，确认大陆/岛屿完整，不被裁掉。

## 8. 音频

参考项目自带 `scripts/build_documentary_v2.py` 是**澳大利亚硬编码版**。新地区请用 skill 的通用脚本：

```bash
python3 ~/.agents/skills/aerial-world-video/scripts/build_documentary_audio.py \
  --script script.json --project-dir .
```

它会生成 `public/audio/narration.wav`、`master_audio.mp3`、`src/doc_script_data.json`。参考项目的 `master_audio.mp3` 是 narration-only，不要加 BGM。

## 9. 数据

新地区请用 skill 的通用脚本：

```bash
python3 ~/.agents/skills/aerial-world-video/scripts/build_region_data.py \
  --config region_config.json --project-dir .
```

生成 `public/data/region_*`，并打开 `raw_data/preview_region_qa.jpg` 做 Gate 1。

## 10. 素材

用 skill 的 `fetch_licensed_media.py` 搜索/下载，生成 `media_manifest.json` 和 `CREDITS.md`：

```bash
python3 ~/.agents/skills/aerial-world-video/scripts/fetch_licensed_media.py \
  search-wikimedia --query "Milford Sound" --kind video --limit 20
python3 ~/.agents/skills/aerial-world-video/scripts/fetch_licensed_media.py \
  search-mixkit --category kangaroo
python3 ~/.agents/skills/aerial-world-video/scripts/fetch_licensed_media.py \
  download --manifest media_manifest.json --project-dir .
```

视频放 `public/videos/`，照片放 `public/photos/`。`script.json` 里的 `file` 必须和下载后的文件名一致。

## 11. 视频层（已经修好的坑，不要改回去）

`CinemaHud.tsx` 的 video 分支必须保持：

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
  />
</Sequence>
```

原因：`@remotion/media` 的 `<Video>` 时间轴是相对 `<Sequence>` 的；如果直接放在 `absolute` 层里，它会按整个 composition 的时间播放，出现黑屏/冻结。`trimBefore` 单位是 **帧**，不是秒。

## 12. 出片

```bash
npx tsc --noEmit
npx remotion bundle src/index.ts --out-dir=out/bundle
# 先渲染关键 still 审计（见 `~/.agents/skills/aerial-world-video/references/visual_qa.md`）
npx remotion render out/bundle AerialRegion out/raw_video.mp4 \
  --codec=h264 --crf=18 --pixel-format=yuv420p --gl=angle --concurrency=4
ffmpeg -y -i out/raw_video.mp4 -i out/cover_vertical.jpg \
  -map 0:v:0 -map 0:a:0 -map 1:v:0 \
  -c:v:0 copy -c:a copy -c:v:1 copy \
  -disposition:v:1 attached_pic -movflags +faststart \
  "../航拍<地区>_纪录片.mp4"
```

---

## 不要做的事

- 不要把 `useFrame()` 加进 React Three Fiber；所有动画必须由 `useCurrentFrame()` 驱动。
- 不要把 `WORLD_W` 写死成 13.333；新地区必须按 `meta.aspect` 计算。
- 不要用 CC BY-SA / NC / ND 或来源不明的素材。
- 不要把 `video` 事件直接放在没有 `<Sequence>` 的层里。
- 不要在 `timeline.ts` 里硬编码新地区的中文标题；从 `DOC_DATA.acts` 读。
