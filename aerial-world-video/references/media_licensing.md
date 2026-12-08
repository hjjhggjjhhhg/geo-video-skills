# 素材与授权（Media & Licensing）

原则：**宁可少一个镜头，也不要用来路不明的素材。** 纪录片可以少一个地标，但不能侵权或用错地标。

---

## 1. 允许的来源

| 来源 | 类型 | 授权 | 署名 | 备注 |
| --- | --- | --- | --- | --- |
| **Mixkit** | 视频 | Mixkit Free License | 不强制 | 可商用、可修改；不要转售原始素材 |
| **Wikimedia Commons** | 视频/照片 | CC0 / Public domain / CC BY 1.0–4.0 | CC BY 需署名 | 用 API 查 `LicenseShortName` |
| **Coverr** | 视频 | Coverr License | 不强制 | 通用空镜，地标少 |
| 用户自有 | 视频/照片 | 用户负责 | 按用户要求 | 需用户书面确认 |

**不允许**：

- CC BY-SA（ShareAlike，会要求整片同协议）。
- CC BY-NC / ND（禁商用/禁改编）。
- 来源不明、带水印、录屏、影视片段、YouTube/B站搬运。
- 用“错误地标”的视频冒充（例如用悉尼天际线冒充珀斯）。
- 直接抓 Pexels/Pixabay 页面（常见 403/ToS 风险）；没有授权 API key 就不要用。

---

## 2. 授权判定

`fetch_licensed_media.py` 只放行：

```
CC0
Public domain
CC BY 1.0 / 2.0 / 2.5 / 3.0 / 4.0（含 AU 变体）
Mixkit Free License
```

拒绝任何含 `SA`、`NC`、`ND`、`NonCommercial`、`NoDerivatives`、`ShareAlike` 的许可证。

CC BY 的要求：

- 署名作者；
- 标注许可证；
- 注明是否修改（剪辑/缩放/转码）。
- 片尾鸣谢 + `CREDITS.md` 同时满足；**不要删片尾**。

CC0 / Public domain / Mixkit 不强制署名，但建议保留鸣谢，显得专业。

---

## 3. 搜索（强制默认先搜视频，再搜图片）

**检索顺序铁律**：所有切镜素材**默认优先检索实拍视频**（`search-wikimedia --kind video` 与 `search-mixkit`）；只有在确认搜不到准确、高质量、授权合规的视频时，才降级调用 `--kind photo` 检索实景照片。

### Wikimedia Commons

```bash
python3 ~/.agents/skills/aerial-world-video/scripts/fetch_licensed_media.py \
  search-wikimedia --query "Milford Sound" --kind video --intitle --limit 20
```

输出 JSON：标题、作者、许可证、时长、分辨率、原文件 URL、缩略图、页面 URL。只保留授权合格的条目。

照片：

```bash
python3 ~/.agents/skills/aerial-world-video/scripts/fetch_licensed_media.py \
  search-wikimedia --query "Aoraki Mount Cook" --kind photo --intitle --limit 20
```

### Mixkit

```bash
python3 ~/.agents/skills/aerial-world-video/scripts/fetch_licensed_media.py \
  search-mixkit --category kangaroo --limit 30
```

Mixkit 的分类页只给 ID/缩略图/720p 直链；**必须看缩略图**确认内容，再放进 manifest。

常用分类：`koala` `kangaroo` `coral-reef` `turtle` `penguin` `australia` `desert` `city` `aerial-view` `forest` `ocean`。

---

## 4. Manifest 与下载

`media_manifest.json`：

```json
{
  "items": [
    {
      "id": "milford",
      "kind": "video",
      "source": "wikimedia",
      "title": "File:Milford Sound...",
      "url": "https://upload.wikimedia.org/...webm",
      "page": "https://commons.wikimedia.org/wiki/File:...",
      "author": "Author Name",
      "license": "CC BY 3.0",
      "start": 1.0
    },
    {
      "id": "koala",
      "kind": "video",
      "source": "mixkit",
      "url": "https://assets.mixkit.co/videos/11066/11066-720.mp4",
      "page": "https://mixkit.co/free-stock-video/koala/",
      "author": "Mixkit contributor",
      "license": "Mixkit Free License",
      "start": 2.0
    }
  ]
}
```

下载 + 规范化 + 生成 CREDITS：

```bash
python3 ~/.agents/skills/aerial-world-video/scripts/fetch_licensed_media.py \
  download --manifest media_manifest.json --project-dir . --duration 12
```

- 视频：`1280×720 / 30fps / 12s / H.264 / 无音频`，输出 `public/videos/<id>.mp4`。
- 照片：中心裁 16:9，`1600×900`，输出 `public/photos/<id>.jpg`。
- 生成 `raw_data/media_manifest.json` 和 `CREDITS.md`。

`script.json` 的 `file` 必须和 `<id>` 一致（`videos/milford.mp4`、`photos/perth.jpg`）。

---

## 5. 选片标准

每个候选下载前看缩略图/首帧：

- [ ] 地点正确（不是“看起来像”）。
- [ ] 没有水印/台标/字幕。
- [ ] 没有大量游客/车辆抢镜。
- [ ] 不是阴天/雾霾到看不清（除非叙事需要）。
- [ ] 分辨率 ≥1280×720，横屏优先。
- [ ] 时长 ≥8s，首帧就是可用画面。
- [ ] 授权合格。

**用错地标比没有镜头更糟。** 找不到准确视频时：

1. 用已验证授权的照片（CC0/CC BY）；
2. 用卫星地图承载；
3. 改文案，不强行说“这是 X”。

---

## 6. 署名

片尾建议：

```
实景影像：Wikimedia Commons（CC0 / CC BY 2.0 / 2.5 / 3.0）· Mixkit Free License
鸣谢：Author A · Author B · Author C
```

`CREDITS.md` 要包含：

- 文件名 / 用途
- 来源页面 URL
- 作者
- 许可证 + 许可证 URL
- 修改说明（剪辑、缩放、转码、去声）

发布时把 `CREDITS.md` 或片尾署名放进简介。**CC BY 素材不能删署名。**

---

## 7. 常见坑

| 现象 | 原因 | 修复 |
| --- | --- | --- |
| Wikimedia 返回空 | 查询太窄 | 换短关键词/英文名/`intitle:` |
| 搜索结果有 SA | 未过滤 | 脚本已过滤；不要手动加 |
| 视频 720p 403 | Mixkit 某些 ID 无 720p | 换 ID 或用 360p（不推荐） |
| 下载的 webm 无法渲染 | 编码不支持 | 脚本统一转 H.264 |
| 视频黑屏/冻结 | `<Video>` 没包 `<Sequence>` | 见 `remotion_pipeline.md` |
| 照片比例不对 | 用了原图 | 中心裁 16:9 / 1600×900 |
| 地标对不上 | 只看了标题 | 必须看首帧/缩略图 |

---

## 8. 素材 Gate

- [ ] 每个镜头地点正确。
- [ ] 每个镜头授权合格（脚本已过滤，人工再确认 CC BY 作者）。
- [ ] 没有水印/台标/影视片段。
- [ ] `CREDITS.md` 完整，片尾鸣谢已加。
- [ ] 所有视频 1280×720 / 30fps / 无音频。
- [ ] 所有照片 1600×900 / 16:9。
