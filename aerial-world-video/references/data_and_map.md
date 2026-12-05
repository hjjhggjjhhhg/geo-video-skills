# 数据与地图（Data & Map）

目标：把真实卫星影像 + 真实高程 + 真实边界，压成一张能在 Remotion/Three.js 里高效渲染的 LAEA 纹理，并输出地标/航线的 `u,v` 坐标。

---

## 1. 配置契约

`region_config.json` 的完整字段见 `templates/region_config.example.json`。关键项：

| 字段 | 作用 | 经验值 |
| --- | --- | --- |
| `projection.lon0/lat0` | LAEA 中心 | 取区域几何中心；不要取首都 |
| `bounds.xMin..yMax` | 纹理的世界坐标范围（弧度） | 大陆 ±0.45，国家 ±0.2，小岛 ±0.1 |
| `texture.width` | 纹理宽度 | 2560（720p 输出够用）；4K 输出用 4096 |
| `texture.zoom` | 卫星/高程瓦片级别 | 大陆 5，国家 6–7，小岛/城市 8 |
| `download.*` | 瓦片下载经纬度范围 | 比 `bounds` 大 2–4°，保证边缘有海 |
| `elevation.maxMeters` | DEM 上限 | 区域最高峰 + 10% |
| `elevation.refPeakMeters` | 3D 夸张的参考峰 | 用最高峰，避免所有山都顶到天花板 |
| `mask.mode` | `countries` 或 `all-land` | Tier-0 无争议岛国/国家用 `countries`；大洲、自然区域或**存在边界争议的国家（如印度半岛）必须用 `all-land`** |
| `mask.countryNames/isoA3` | 目标国家 | 仅 `countries` 模式使用；命中 Tier-2 争议国家时脚本会自动拦截提示（见 `geopolitical_safety.md`） |
| `mask.bboxLonLat` | `[lonMin, lonMax, latMin, latMax]` | 可选；过滤远方离岛或争议边角（如日本排除北方四岛/竹岛） |
| `mask.geoClipPolygonLonLat` | 多边形经纬度顶点 | 可选；在 `all-land` 模式下框定纯自然地理单元（如印度半岛北纬 22° 以南、欧洲不含北非） |
| `mask.softGeoClipPx` | 柔化模糊半径（像素，如 `100–140`） | 可选；配合 `geoClipPolygonLonLat` 让内陆裁切边缘平滑渐隐入深海，**零国界线、零生硬直边** |
| `places[]` | 地名 + 经纬度 | 6–16 个，含 2–6 个主 stop，避开一切争议区域 |
| `route[]` | 航线经纬度 | 8–20 个点（闭环或顺畅穿越均可），严禁飞越争议边界 |

`bounds` 的宽高比就是纹理宽高比，也是 Three.js 世界宽高比：

```ts
WORLD_H = 10.0;
WORLD_W = WORLD_H * meta.aspect;
```

**不要把 `WORLD_W` 写死。** 新西兰/日本是竖长，欧洲是横宽；写死会导致地图形变。

---

## 2. 下载与重投影

脚本：

```bash
python3 ~/.agents/skills/aerial-world-video/scripts/build_region_data.py \
  --config region_config.json --project-dir .
```

流程：

1. Esri World Imagery 瓦片（256px JPG）+ Mapzen Terrarium DEM（256px PNG）。
2. 拼接成 Web Mercator 马赛克。
3. 对每个 LAEA 纹理像素反算经纬度，再算瓦片坐标，`cv2.remap` 重投影。
4. 用 Natural Earth（或官方 GeoJSON）把目标国家/陆地填成 mask。
5. 非目标陆地压暗成深海色，边缘 14% 做 smoothstep 淡出。
6. DEM 只保留目标陆地，编码成 16-bit：`R=高8位, G=低8位, B=land mask`。
7. 输出 `region_vectors.json`（places/route 的 `u,v,elev`）。

纹理/高程/DEM 的文件名固定为：

```
public/data/region_satellite.jpg
public/data/region_dem_16bit.png
public/data/region_dem_float.bin
public/data/region_vectors.json
```

---

## 3. 瓦片级别怎么选

| 区域 | zoom | 理由 |
| --- | --- | --- |
| 大陆（欧洲/非洲/南美/加拿大） | 5 | 瓦片数量可控，纹理 2560 够 |
| 国家（美国/中国/澳大利亚/日本） | 6–7 | 海岸线/山脉细节 |
| 小岛/城市（冰岛/新加坡/夏威夷） | 7–8 | 否则海岸线糊 |

瓦片数量大约 `(lonSpan/360*2^z) * (latSpan/360*2^z)`；z7 的 20°×20° 约 100–150 张，2 分钟能下完。z8 会翻 4 倍，注意时间。

---

## 4. 边界与留白

**最常见的失败**：地图四边被切平，看起来像一张被裁掉的照片。

检查 `raw_data/preview_region_qa.jpg`：

- 目标陆地的四边都有深海/云层留白。
- 没有孤立的邻国岛屿角标（如果有，调 `mask.countryNames` 或 `download` 范围）。
- 航线闭环没有跑出画面。
- 地标点落在正确位置（用已知城市核对）。

留白原则：主体占画面 60–75%，剩下给海洋/云层/标题。

---

## 5. DEM 与 3D 夸张

`shapeElevation()` 在 TS 和 GLSL 里必须一致：

```ts
n = max(0, elev / REF_PEAK);
y = (0.68 * n + 0.32 * pow(n, 0.65)) * BASE_ELEV_HEIGHT * elevationScale;
```

- `BASE_ELEV_HEIGHT`：0.4（平原）–0.6（山地）。
- `elevationScale`：远景 1.2–1.5；近景 ≤1.35，否则山峰像针。
- 海洋高程强制 0，否则海面会出现“水下地形”穿透。

---

## 6. 地标与航线

`places` 的 `kind` 建议：

- `stop`：章节主停靠点（大 pin + 高亮）。
- `city`：辅助城市（小 pin）。
- `landmark`：自然/人文地标（小 pin）。

`route` 是**闭环**：起点和终点尽量相同；相机 `flightProgress` 0→1 对应整条曲线。航线不要穿过主峰，绕山谷/海岸走。

地标坐标拿到后，先跑一次数据脚本，打印 `u,v`：

```bash
python3 - <<'EOF'
import json
d=json.load(open("public/data/region_vectors.json"))
for k,p in d["places"].items():
    print(k, round(p["u"],4), round(p["v"],4), p["elev"])
EOF
```

相机关键帧用 `u,v → x,z`：

```ts
x = (u - 0.5) * WORLD_W;
z = (v - 0.5) * WORLD_H;
```

---

## 7. 常见坑

| 现象 | 原因 | 修复 |
| --- | --- | --- |
| 地图被切平 | `bounds` 太紧 | 四边各加 0.02–0.05 |
| 纹理拉伸 | `texH` 与 bounds 比例不一致 | 让 `texH = texW / aspect` |
| 海岸线糊 | zoom 太低 | +1 级 |
| 邻国抢镜 | mask 没排除 | `mask.countryNames` 只留目标 |
| 海面有山 | DEM 没按 mask 归零 | `dem_clean = where(mask, dem, 0)` |
| 地标点偏移 | `u,v` 公式 y 轴反了 | `v = (yMax - y)/(yMax-yMin)` |
| 3D 山峰像针 | `elevationScale` 太大 | 近景 ≤1.35 |
| 瓦片有黑块 | 下载失败 | 删掉 `raw_data/tiles_*` 重跑 |

---

## 8. 数据 Gate

跑完脚本必须打开 `raw_data/preview_region_qa.jpg`，确认：

- [ ] 主体完整，四边有深海/云层留白或自然柔边渐隐。
- [ ] **地缘政治核查**：无争议政区国界轮廓（如麦克马洪线/克什米尔等），航线与地标点完全避开争议区。
- [ ] 没有错误邻国/孤立小岛。
- [ ] 航线顺畅、不穿主峰。
- [ ] 地标点位置正确（至少核对 3 个）。
- [ ] DEM 最高值与区域最高峰接近（控制台输出）。
- [ ] 纹理宽高比与 `bounds` 一致。

不通过不要进入文案/渲染。
