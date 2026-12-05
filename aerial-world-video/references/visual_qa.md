# 视觉与交付 QA（Visual QA）

每次出片必须过 5 个 Gate。任何 Gate 不通过，不要跑全量渲染；改一帧/一条 JSON 只要几秒，重渲染要十几分钟。

---

## Gate 1 · 数据预览

```bash
python3 ~/.agents/skills/aerial-world-video/scripts/build_region_data.py \
  --config region_config.json --project-dir .
```

打开 `raw_data/preview_region_qa.jpg`：

- [ ] 主体完整，四边有深海/云层留白或自然柔边渐隐，没有被切平。
- [ ] **地缘政治安全**：没有争议国界轮廓线（如印度麦克马洪线/克什米尔等）；航线、地标点完全避开争议领土。
- [ ] 没有错误邻国/孤立小岛抢镜。
- [ ] 航线顺畅，不穿主峰。
- [ ] 主要地标点位置正确（至少核对 3 个）。
- [ ] DEM 最高值与区域最高峰接近（控制台 `DEM max`）。
- [ ] 纹理宽高比与 `bounds` 一致。

不通过：调 `bounds`/`download`/`mask`/`zoom` 重跑。

---

## Gate 2 · 文案与时间轴

```bash
python3 ~/.agents/skills/aerial-world-video/scripts/build_documentary_audio.py \
  --script script.json --project-dir .
```

检查：

- [ ] 打印的 `duration` 符合 Phase 0 选定的时长档位（精炼 `1–2 min` / 标准 `2–3.5 min` / 宏大 `3.5–6 min`，**不强凑 3 分钟，不注水**）。
- [ ] 章节与内容围绕该国独特特征展开（没有生硬套用动物配额）。
- [ ] 文案地缘中立，无争议领土/边界表态。
- [ ] `acts` 起止连续，没有负时长/重叠。
- [ ] `subtitles` 没有单字/孤儿字（“米”“市”单独一条）。
- [ ] 每条字幕 3–22 字，语义完整。
- [ ] 句间有 0.4–0.7 s 静音，换章有 1.1–1.8 s。
- [ ] 口腔音/呼吸声没有明显 TTS 故障。
- [ ] 片尾 `endCreditStartSec` 前有 2–3 s 余韵。
- [ ] 音频只有旁白，没有 BGM。

快速抽查：

```bash
python3 - <<'EOF'
import json
d=json.load(open("src/doc_script_data.json"))
for b in d["beats"]:
    print(b["id"], " | ".join(s["text"] for s in b["subtitles"]))
EOF
```

---

## Gate 3 · 素材审核

```bash
python3 ~/.agents/skills/aerial-world-video/scripts/fetch_licensed_media.py \
  download --manifest media_manifest.json --project-dir .
```

打开 `CREDITS.md` 和素材缩略图/首帧：

- [ ] 每个镜头地点正确（不是“看起来像”）。
- [ ] 没有水印/台标/影视片段/游客抢镜。
- [ ] 授权全部为 CC0/PD/CC BY/Mixkit；没有 SA/NC/ND。
- [ ] 视频 1280×720 / 30fps / 无音频。
- [ ] 照片 1600×900 / 16:9。
- [ ] `script.json` 的 `file` 和实际文件名一致。
- [ ] 片尾鸣谢作者名和 `CREDITS.md` 一致。

---

## Gate 4 · 关键帧审计

先 bundle，再渲染 still：

```bash
npx tsc --noEmit
npx remotion bundle src/index.ts --out-dir=out/bundle

# 片头/章节/视频/照片/片尾
for f in 150 660 1050 1500 2100 2700 3300 3900 4800 5400; do
  npx remotion still out/bundle AerialRegion "out/stills/audit_${f}.jpg" \
    --frame=$f --image-format=jpeg --gl=angle || exit 1
done
npx remotion still out/bundle RegionCover out/stills/audit_cover.jpg \
  --image-format=jpeg --jpeg-quality=95 --gl=angle
npx remotion still out/bundle RegionVerticalCover out/stills/audit_cover_v.jpg \
  --image-format=jpeg --jpeg-quality=95 --gl=angle
```

逐张打开，检查：

- [ ] 片头大标题没有和副标题/字幕打架。
- [ ] 每个章节标题在该章节起点出现。
- [ ] 每个视频切镜的首帧是可用画面（不是黑帧/转场）。
- [ ] 字幕在底部安全区，没有被 pin/卡片挡住。
- [ ] 地点 pin 没有飞出画面/压住标题。
- [ ] 照片没有拉伸/裁掉主体。
- [ ] 片尾鸣谢可读，没有被黑场提前盖掉（若采用无国界自然地貌模式，确认包含 `仅作自然地貌示意 · 不涉及行政边界` 说明）。
- [ ] 横/竖封面文字不溢出，主体完整，卡片内容与该国核心特色一致且无争议边界风险。

不通过：改 `timeline.ts` 相机/`CinemaHud` 文案/媒体事件时间，重渲染对应 still。

---

## Gate 5 · 成片与封装

```bash
npx remotion render out/bundle AerialRegion out/raw_video.mp4 \
  --codec=h264 --crf=18 --pixel-format=yuv420p --gl=angle --concurrency=4

ffmpeg -y -i out/raw_video.mp4 -i out/cover_vertical.jpg \
  -map 0:v:0 -map 0:a:0 -map 1:v:0 \
  -c:v:0 copy -c:a copy -c:v:1 copy \
  -disposition:v:1 attached_pic -movflags +faststart \
  "../航拍<地区>_纪录片.mp4"
```

`ffprobe` 检查：

```bash
ffprobe -v error -show_entries format=duration,size:stream=index,codec_type,codec_name,duration \
  -of default=nw=1 "../航拍<地区>_纪录片.mp4"
```

- [ ] 视频 1280×720 / 30fps / h264。
- [ ] 音频 aac，时长与视频一致。
- [ ] 封面 mjpeg，`attached_pic=1`。
- [ ] 没有 `-shortest` 导致的截短。
- [ ] 从头到尾播放一遍：没有黑帧、卡顿、字幕错位。
- [ ] 音频只有旁白；段落间是静音。
- [ ] 片尾鸣谢完整。

响度：

```bash
ffmpeg -hide_banner -i "../航拍<地区>_纪录片.mp4" -map 0:a:0 \
  -af loudnorm=print_format=json -f null - 2>&1 | grep -E 'input_i|input_tp'
```

- 目标：约 **-19 LUFS / -2.9 dBTP**（narration-only）。
- 如果用户要加 BGM，保留这个电平；如果直接发布，提高 4–5 dB。

---

## 交付清单

- [ ] 成片 MP4（含 attached cover）
- [ ] 横版封面（1920×1080）
- [ ] 竖版封面（1080×1920）
- [ ] `narration.wav`（给用户自己混 BGM）
- [ ] `CREDITS.md`
- [ ] `README`：重建命令、BGM 建议、已知取舍
- [ ] 标题/描述/话题（`social_pack.md`）
