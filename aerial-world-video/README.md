# Aerial World Video（航拍世界）

在 `geo-slice-video` 的工程基础上扩展出来的**航拍地域纪录片** skill：3D 卫星地图 + 航线 + 实拍视频/照片切镜 + 纪录片文案 + 逐句停顿旁白 + 字幕 + 横/竖封面 + 发布文案，默认**无 BGM**，方便用户自己配乐。

- Skill 入口：[SKILL.md](SKILL.md)
- 参考实现（可运行）：[templates/reference-australia](templates/reference-australia)
- 新地区迁移清单：[MIGRATION.md](templates/reference-australia/MIGRATION.md)

## 适合什么

- 做一条 **1–6 分钟因地制宜** 的国家/大陆/岛屿/自然地理单元航拍纪录片（紧凑岛国 1.5–3 分钟，辽阔大陆 3.5–6 分钟，宁短勿水）；
- 复用《航拍澳大利亚》的 3D 卫星引擎，但按每个国家最独特的特点设计章节与镜头（例如新西兰聚焦火山/冰川/峡湾，不生搬硬套澳大利亚的动物配额）；
- 需要“卫星地图 + 实拍 + 旁白 + 字幕 + 封面 + 话题”的完整交付；
- 需要严格可商用素材（CC0 / CC BY / Mixkit）与地缘政治边界安全防护。

## 快速开始

```bash
cp -R ~/.agents/skills/aerial-world-video/templates/reference-australia ~/Movies/nz-aerial
cd ~/Movies/nz-aerial && npm install
cp ~/.agents/skills/aerial-world-video/templates/region_config.example.json region_config.json
cp ~/.agents/skills/aerial-world-video/templates/script.example.json script.json

python3 ~/.agents/skills/aerial-world-video/scripts/build_region_data.py \
  --config region_config.json --project-dir .
python3 ~/.agents/skills/aerial-world-video/scripts/build_documentary_audio.py \
  --script script.json --project-dir .
```

然后按 [MIGRATION.md](templates/reference-australia/MIGRATION.md) 改 `timeline.ts`、HUD、封面，按 [visual_qa.md](references/visual_qa.md) 过 5 个 Gate，再渲染。

## 目录

```
aerial-world-video/
  SKILL.md                  # 入口：9 个阶段 + 硬性 guardrails
  README.md                 # 本文件
  references/
    geopolitical_safety.md  # 地缘政治风险分级、无国界自然地貌改写、边界避让
    region_recipes.md       # 新西兰/冰岛/印度半岛(安全示范)/日本/瑞士/新加坡/加拿大/中国/美国/欧洲/澳大利亚
    data_and_map.md         # LAEA、bounds、zoom、mask、DEM、相机坐标
    script_and_voice.md     # 纪录片文案、停顿、声音、电平、字幕
    media_licensing.md      # 允许来源、授权矩阵、搜索/下载、署名
    remotion_pipeline.md    # 引擎架构、视频层坑、9:16 变体、渲染
    visual_qa.md            # 5 个 Gate
    social_pack.md          # 标题/描述/话题/封面文案
  scripts/
    build_region_data.py    # 卫星 + DEM + mask + vectors
    build_documentary_audio.py  # 逐句 TTS + 停顿 + 母带 + 时间轴
    fetch_licensed_media.py # Wikimedia/Mixkit 搜索 + 授权过滤 + 下载 + CREDITS
  templates/
    region_config.example.json
    script.example.json
    reference-australia/    # 可运行的澳大利亚参考工程（源码）
```

## 验证记录

在交付前做了三项实跑：

1. **数据构建**：用 `region_config.example.json`（新西兰，z7）跑 `build_region_data.py`，126 张瓦片 0 失败，输出 `region_satellite.jpg` / `region_dem_16bit.png` / `region_vectors.json`，`DEM max=3431.6m`，QA 预览中新西兰南北岛完整。
2. **配音/时间轴**：用 3 拍测试脚本跑 `build_documentary_audio.py`，输出 34.26s，字幕无孤儿字（“米”“市”），旁白-only，MP3 约 -21.8 LUFS（单声道测量）。
3. **素材下载**：用 Mixkit koala 测试 `fetch_licensed_media.py download`，输出 1280×720 / 30fps / 6s / 无音频；CC BY-SA 条目被正确拒绝；`CREDITS.md` 自动生成。

## 已知边界

- 参考工程正片是 **16:9 1280×720**；竖屏封面是 1080×1920。**9:16 正片**需要改 Composition/HUD/相机，见 `references/remotion_pipeline.md` 的 5.5 节，不是改一个宽度就行。
- 涉及活跃边界争议的国家（如印度麦克马洪线与克什米尔、无官方 GS 底图的中国、俄乌、巴以等）严禁直接用 Natural Earth 单国政区抠图，默认改为无国界自然地理单元（`all-land` + `softGeoClipPx`）或跳过，见 `references/geopolitical_safety.md`。
- 不抓 Pexels/Pixabay 页面（403/ToS），不碰 CC BY-SA/NC/ND/来源不明素材。
- 找不到准确视频时，用已验证授权的照片或地图承载，**不要用错误地标或无关动物硬凑时长**。
