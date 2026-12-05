#!/usr/bin/env python3
"""
Documentary v2: rewrite the narration to a calmer, fact-led documentary
script, add sentence-level pauses, restore the v1 warm Yunjian timbre,
and output a NARRATION-ONLY track (no BGM) plus a new locked timeline.

The visual edit is re-timed from this script and rendered again; photos
are replaced by licensed video clips where available.

Outputs
  public/audio/master_audio.mp3   narration only, no music
  public/audio/narration_v2.wav   lossless stem for the user's own BGM mix
  src/doc_script_data.json        new beat / subtitle / media timings
"""

import asyncio
import hashlib
import importlib.util
import json
import math
import os
import subprocess
import wave

import numpy as np
from scipy.ndimage import maximum_filter1d
from scipy.signal import butter, lfilter, sosfilt

BASE_DIR = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SR = 44100
VOICE = "zh-CN-YunjianNeural"
RATE = "+5%"
PITCH = "-4Hz"  # v1 warm timbre

TTS_DIR = os.path.join(BASE_DIR, "raw_data", "tts_lines_doc_v2")
OUT_AUDIO = os.path.join(BASE_DIR, "public", "audio")
DOC_JSON = os.path.join(BASE_DIR, "src", "doc_script_data.json")
os.makedirs(TTS_DIR, exist_ok=True)
os.makedirs(OUT_AUDIO, exist_ok=True)

SENTENCE_GAP = 0.55      # pause between two sentences in one beat
BEAT_GAP = 0.50          # pause between beats in the same chapter
CHAPTER_GAP = 1.45       # pause at a chapter change
FIRST_GAP = 2.40         # cold open
LAST_HOLD = 2.60         # hold after the final line
END_CREDIT = 8.0

# ---------------------------------------------------------------------------
# New documentary script: facts, restrained tone, sentence-level pauses
# ---------------------------------------------------------------------------
BEATS = [
    # Prologue
    {
        "id": "s01", "act": "intro", "title": "序章 · 孤立的大陆", "en": "PROLOGUE",
        "lines": ["澳大利亚，一片被海洋隔离了数千万年的大陆。",
                  "独特的演化路径，塑造出地球上罕见的生命图景。"],
        "media": None,
    },
    {
        "id": "s02", "act": "intro", "title": "序章 · 孤立的大陆", "en": "PROLOGUE",
        "lines": ["从印度洋到太平洋，从红色内陆到珊瑚海。",
                  "这段空中旅程，将从卫星视角重新认识这片大陆。"],
        "media": None,
    },
    # Sydney
    {
        "id": "s03", "act": "sydney", "title": "第一站 · 杰克逊港", "en": "SYDNEY HARBOUR",
        "lines": ["航线从东海岸开始。",
                  "悉尼，澳大利亚最早的欧洲定居点，坐落在杰克逊港两岸。"],
        "media": None,
    },
    {
        "id": "s04", "act": "sydney", "title": "第一站 · 杰克逊港", "en": "SYDNEY HARBOUR",
        "lines": ["1973年落成的悉尼歌剧院，以壳片屋顶成为南半球最具辨识度的建筑之一。"],
        "media": {
            "type": "video", "file": "videos/opera.mp4", "videoStart": 1.6,
            "tag": "世界文化遗产", "title": "悉尼歌剧院",
            "sub": "Sydney Opera House · 1973年落成的壳片屋顶",
            "zoomFrom": 1.00, "zoomTo": 1.06, "panX": -0.8,
            "credit": "Sydney Opera House drone — Tim Astor, CC BY 3.0",
        },
    },
    {
        "id": "s05", "act": "sydney", "title": "第一站 · 杰克逊港", "en": "SYDNEY HARBOUR",
        "lines": ["海港大桥横跨杰克逊港，1932年通车。",
                  "直到今天，它仍是城市天际线的一部分。"],
        "media": {
            "type": "video", "file": "videos/bridge.mp4", "videoStart": 4.0,
            "tag": "城市地标", "title": "悉尼海港大桥",
            "sub": "Sydney Harbour Bridge · 1932年通车的钢铁拱桥",
            "zoomFrom": 1.01, "zoomTo": 1.07, "panX": 0.9,
            "credit": "Sydney Harbour Bridge time-lapse — SIB technology, CC BY 3.0",
        },
    },
    {
        "id": "s06", "act": "sydney", "title": "第一站 · 杰克逊港", "en": "SYDNEY HARBOUR",
        "lines": ["向西进入桉树林。",
                  "考拉每天睡眠十八到二十小时，以桉树叶为食。"],
        "media": {
            "type": "video", "file": "videos/koala.mp4", "videoStart": 2.0,
            "tag": "澳洲特有物种", "title": "考拉 · 树袋熊",
            "sub": "Koala · 以桉树叶为食的有袋类动物",
            "zoomFrom": 1.02, "zoomTo": 1.09, "panX": 0.5,
            "credit": "Koala footage — Mixkit Free License",
        },
    },
    # Great Barrier Reef
    {
        "id": "s07", "act": "reef", "title": "第二站 · 珊瑚海", "en": "GREAT BARRIER REEF",
        "lines": ["沿东海岸向北，海水逐渐变浅。",
                  "大堡礁沿着昆士兰海岸延伸约两千三百公里。"],
        "media": None,
    },
    {
        "id": "s08", "act": "reef", "title": "第二站 · 珊瑚海", "en": "GREAT BARRIER REEF",
        "lines": ["它由近三千座独立珊瑚礁组成，是地球上规模最大的珊瑚礁系统。"],
        "media": {
            "type": "video", "file": "videos/reef.mp4", "videoStart": 3.0,
            "tag": "世界自然遗产", "title": "大堡礁",
            "sub": "Great Barrier Reef · 延伸约2300公里的珊瑚礁系统",
            "zoomFrom": 1.01, "zoomTo": 1.08, "panX": -1.0,
            "credit": "Coral reef footage — Mixkit Free License",
        },
    },
    {
        "id": "s09", "act": "reef", "title": "第二站 · 珊瑚海", "en": "GREAT BARRIER REEF",
        "lines": ["绿海龟在珊瑚礁间觅食。",
                  "它们可以跨越数千公里，回到出生的海滩产卵。"],
        "media": {
            "type": "video", "file": "videos/turtle.mp4", "videoStart": 3.0,
            "tag": "珊瑚海洄游者", "title": "绿海龟",
            "sub": "Green Sea Turtle · 跨越数千公里回到出生地",
            "zoomFrom": 1.02, "zoomTo": 1.09, "panX": 0.8,
            "credit": "Sea turtle footage — Mixkit Free License",
        },
    },
    # Uluru
    {
        "id": "s10", "act": "uluru", "title": "第三站 · 红色中心", "en": "THE RED CENTRE",
        "lines": ["航线转向内陆。",
                  "植被退去，地表露出铁锈般的红色。这里是澳大利亚的红色中心。"],
        "media": None,
    },
    {
        "id": "s11", "act": "uluru", "title": "第三站 · 红色中心", "en": "THE RED CENTRE",
        "lines": ["乌鲁鲁是一块砂岩巨岩，高出周围平原三百四十八米。",
                  "对阿南古族而言，这里是祖先故事发生的地方。"],
        "media": {
            "type": "video", "file": "videos/uluru.mp4", "videoStart": 0.8,
            "tag": "世界文化与自然双遗产", "title": "乌鲁鲁",
            "sub": "Uluru · 高出平原348米的砂岩巨岩",
            "zoomFrom": 1.01, "zoomTo": 1.08, "panX": -0.6,
            "credit": "Uluru in heavy downpour — HypoMix, CC BY 3.0",
        },
    },
    {
        "id": "s12", "act": "uluru", "title": "第三站 · 红色中心", "en": "THE RED CENTRE",
        "lines": ["袋鼠用强壮的后肢跳跃前进。",
                  "红大袋鼠是现存最大的有袋类动物。"],
        "media": {
            "type": "video", "file": "videos/kangaroo.mp4", "videoStart": 1.0,
            "tag": "澳洲特有物种", "title": "红大袋鼠",
            "sub": "Red Kangaroo · 现存最大的有袋类动物",
            "zoomFrom": 1.02, "zoomTo": 1.08, "panX": 0.7,
            "credit": "Kangaroo footage — Mixkit Free License",
        },
    },
    # Perth
    {
        "id": "s13", "act": "perth", "title": "第四站 · 西海岸", "en": "WESTERN COAST",
        "lines": ["向西飞越古老的高原，印度洋的海风带来另一座城市。",
                  "珀斯，澳大利亚西海岸的门户。"],
        "media": None,
    },
    {
        "id": "s14", "act": "perth", "title": "第四站 · 西海岸", "en": "WESTERN COAST",
        "lines": ["天鹅河穿城而过。",
                  "伊丽莎白码头与城市天际线倒映在水面上。"],
        "media": {
            "type": "photo", "file": "photos/08_perth_skyline.jpg",
            "tag": "西澳门户", "title": "珀斯 · 伊丽莎白码头",
            "sub": "Perth Elizabeth Quay · 天鹅河畔的城市天际线",
            "zoomFrom": 1.01, "zoomTo": 1.08, "panX": -1.0,
            "credit": "Perth skyline — Steelkamp, CC0 (Wikimedia Commons)",
        },
    },
    {
        "id": "s15", "act": "perth", "title": "第四站 · 西海岸", "en": "WESTERN COAST",
        "lines": ["外海的罗特尼斯岛上，生活着短尾矮袋鼠。",
                  "它们只在少数岛屿上自然分布。"],
        "media": {
            "type": "video", "file": "videos/quokka.mp4", "videoStart": 2.0,
            "tag": "罗特尼斯岛特有", "title": "短尾矮袋鼠",
            "sub": "Quokka · 仅分布于少数岛屿",
            "zoomFrom": 1.02, "zoomTo": 1.08, "panX": 0.6,
            "credit": "Quokka — Gnangarra, CC BY 2.5 AU",
        },
    },
    # South
    {
        "id": "s16", "act": "south", "title": "第五站 · 南岸与岛屿", "en": "SOUTHERN COAST",
        "lines": ["沿大澳大利亚湾向东南，海岸线变得陡峭。",
                  "南大洋的浪，塑造着维多利亚州南岸。"],
        "media": None,
    },
    {
        "id": "s17", "act": "south", "title": "第五站 · 南岸与岛屿", "en": "SOUTHERN COAST",
        "lines": ["十二门徒岩是石灰岩海岸被海浪侵蚀后留下的岩柱。",
                  "海水仍在改变它们的轮廓。"],
        "media": {
            "type": "video", "file": "videos/apostles.mp4", "videoStart": 0.5,
            "tag": "海岸地貌", "title": "十二门徒岩",
            "sub": "Twelve Apostles · 海浪侵蚀留下的石灰岩柱",
            "zoomFrom": 1.01, "zoomTo": 1.07, "panX": -0.9,
            "credit": "Twelve Apostles footage — Mixkit Free License",
        },
    },
    {
        "id": "s18", "act": "south", "title": "第五站 · 南岸与岛屿", "en": "SOUTHERN COAST",
        "lines": ["墨尔本的弗林德斯街车站在1910年落成。",
                  "金色穹顶和钟楼，见证了这座城市的铁路时代。"],
        "media": {
            "type": "photo", "file": "photos/11_flinders_station.jpg",
            "tag": "历史建筑", "title": "弗林德斯街车站",
            "sub": "Flinders Street Station · 1909年启用的铁路枢纽",
            "zoomFrom": 1.01, "zoomTo": 1.08, "panX": 0.8,
            "credit": "Flinders Street Station — Fabian Mardi, CC0 (Unsplash via Wikimedia Commons)",
        },
    },
    {
        "id": "s19", "act": "south", "title": "第五站 · 南岸与岛屿", "en": "SOUTHERN COAST",
        "lines": ["越过巴斯海峡，塔斯马尼亚的森林与湿地保存着更原始的生态。",
                  "袋熊在夜间挖掘洞穴，白天在洞口附近活动。"],
        "media": {
            "type": "video", "file": "videos/wombat.mp4", "videoStart": 1.0,
            "tag": "澳洲特有物种", "title": "澳洲袋熊",
            "sub": "Common Wombat · 夜间挖掘洞穴的有袋类动物",
            "zoomFrom": 1.02, "zoomTo": 1.08, "panX": -0.6,
            "credit": "Wombat eating in the snow — Debra McDougall, CC BY 3.0",
        },
    },
    {
        "id": "s20", "act": "south", "title": "第五站 · 南岸与岛屿", "en": "SOUTHERN COAST",
        "lines": ["海岸边，小蓝企鹅在日落时归巢。",
                  "在内陆的溪流里，鸭嘴兽用喙寻找水生昆虫。"],
        "media": [
            {
                "type": "video", "file": "videos/penguin.mp4", "videoStart": 2.0,
                "tag": "世界最小企鹅", "title": "小蓝企鹅",
                "sub": "Little Penguin · 日落时归巢的海岸精灵",
                "zoomFrom": 1.02, "zoomTo": 1.08, "panX": 0.6,
                "credit": "Little penguin footage — Mixkit Free License",
            },
            {
                "type": "photo", "file": "photos/14_platypus.jpg",
                "tag": "卵生哺乳动物", "title": "鸭嘴兽",
                "sub": "Platypus · 用喙寻找水生昆虫的古老物种",
                "zoomFrom": 1.01, "zoomTo": 1.07, "panX": -0.6,
                "credit": "Platypus, Broken River — Steven Penton, CC BY 2.0",
            },
        ],
    },
    # Finale
    {
        "id": "s21", "act": "finale", "title": "终章 · 孤立与时间", "en": "FINALE",
        "lines": ["从海港到珊瑚海，从红色内陆到温带岛屿。",
                  "澳大利亚的景观，由孤立与时间共同塑造。"],
        "media": None,
    },
    {
        "id": "s22", "act": "finale", "title": "终章 · 孤立与时间", "en": "FINALE",
        "lines": ["穿过云层，回望这片大陆。",
                  "它的故事，仍在继续。"],
        "media": None,
    },
]


# ---------------------------------------------------------------------------
# DSP helpers (v1 warm voice chain)
# ---------------------------------------------------------------------------
def run(cmd):
    subprocess.run(cmd, check=True, capture_output=True)


def read_audio_mono(path, sr=SR):
    proc = subprocess.run(
        ["ffmpeg", "-v", "error", "-i", path, "-f", "s16le", "-ac", "1", "-ar", str(sr), "-"],
        check=True, capture_output=True,
    )
    return np.frombuffer(proc.stdout, dtype=np.int16).astype(np.float64) / 32768.0


def write_wav(path, x, sr=SR):
    pcm = np.clip(np.asarray(x) * 32767.0, -32768, 32767).astype(np.int16)
    with wave.open(path, "wb") as wf:
        wf.setnchannels(1)
        wf.setsampwidth(2)
        wf.setframerate(sr)
        wf.writeframes(pcm.tobytes())


def trim_silence(x, thresh=0.006, pre=0.03, post=0.07):
    nz = np.where(np.abs(x) > thresh)[0]
    if len(nz) == 0:
        return x
    i0 = max(0, nz[0] - int(pre * SR))
    i1 = min(len(x), nz[-1] + int(post * SR))
    return x[i0:i1]


def lowpass(x, fc, order=2):
    sos = butter(order, min(fc / (SR * 0.5), 0.99), btype="low", output="sos")
    return sosfilt(sos, x)


def highpass(x, fc, order=2):
    sos = butter(order, max(fc / (SR * 0.5), 0.0005), btype="high", output="sos")
    return sosfilt(sos, x)


def one_pole(x, tau_ms):
    a = math.exp(-1.0 / max(1e-4, (tau_ms / 1000.0) * SR))
    return lfilter([1 - a], [1, -a], x)


def biquad_low_shelf(x, f0, gain_db, s=0.9):
    A = 10.0 ** (gain_db / 40.0)
    w0 = 2 * math.pi * min(f0, SR * 0.45) / SR
    alpha = math.sin(w0) / 2 * math.sqrt((A + 1 / A) * (1 / s - 1) + 2)
    cw = math.cos(w0)
    b0 = A * ((A + 1) - (A - 1) * cw + 2 * math.sqrt(A) * alpha)
    b1 = 2 * A * ((A - 1) - (A + 1) * cw)
    b2 = A * ((A + 1) - (A - 1) * cw - 2 * math.sqrt(A) * alpha)
    a0 = (A + 1) + (A - 1) * cw + 2 * math.sqrt(A) * alpha
    a1 = -2 * ((A - 1) + (A + 1) * cw)
    a2 = (A + 1) + (A - 1) * cw - 2 * math.sqrt(A) * alpha
    return lfilter([b0 / a0, b1 / a0, b2 / a0], [1, a1 / a0, a2 / a0], x)


def biquad_high_shelf(x, f0, gain_db, s=0.9):
    A = 10.0 ** (gain_db / 40.0)
    w0 = 2 * math.pi * min(f0, SR * 0.45) / SR
    alpha = math.sin(w0) / 2 * math.sqrt((A + 1 / A) * (1 / s - 1) + 2)
    cw = math.cos(w0)
    b0 = A * ((A + 1) + (A - 1) * cw + 2 * math.sqrt(A) * alpha)
    b1 = -2 * A * ((A - 1) + (A + 1) * cw)
    b2 = A * ((A + 1) + (A - 1) * cw - 2 * math.sqrt(A) * alpha)
    a0 = (A + 1) - (A - 1) * cw + 2 * math.sqrt(A) * alpha
    a1 = 2 * ((A - 1) - (A + 1) * cw)
    a2 = (A + 1) - (A - 1) * cw - 2 * math.sqrt(A) * alpha
    return lfilter([b0 / a0, b1 / a0, b2 / a0], [1, a1 / a0, a2 / a0], x)


def biquad_peak(x, f0, gain_db, q=1.0):
    A = 10.0 ** (gain_db / 40.0)
    w0 = 2 * math.pi * min(f0, SR * 0.45) / SR
    alpha = math.sin(w0) / (2 * q)
    cw = math.cos(w0)
    b0 = 1 + alpha * A
    b1 = -2 * cw
    b2 = 1 - alpha * A
    a0 = 1 + alpha / A
    a1 = -2 * cw
    a2 = 1 - alpha / A
    return lfilter([b0 / a0, b1 / a0, b2 / a0], [1, a1 / a0, a2 / a0], x)


def deess_v1(x, threshold_db=-32.0, ratio=2.5, max_reduction_db=6.0):
    low = lowpass(x, 5200, order=2)
    high = x - low
    env = one_pole(np.abs(high), 1.5)
    level_db = 20 * np.log10(env + 1e-9)
    over = np.maximum(0.0, level_db - threshold_db)
    reduction = np.minimum(max_reduction_db, over * (1 - 1 / ratio))
    gain = 10 ** (-reduction / 20.0)
    gain = one_pole(gain, 12.0)
    return low + high * gain


def compress(x, threshold_db=-20.0, ratio=2.2, knee_db=6.0, makeup_db=2.5):
    env = one_pole(np.abs(x), 22.0)
    level_db = 20 * np.log10(env + 1e-9)
    over = level_db - threshold_db
    knee = knee_db / 2.0
    gr = np.zeros_like(over)
    lo = over <= -knee
    hi = over >= knee
    mid = ~(lo | hi)
    gr[mid] = (1 - 1 / ratio) * (over[mid] + knee) ** 2 / (2 * knee_db)
    gr[hi] = (1 - 1 / ratio) * over[hi]
    gain = 10 ** (-gr / 20.0)
    gain = one_pole(gain, 12.0)
    return x * gain * (10 ** (makeup_db / 20.0))


def saturation(x, drive=1.35, blend=0.20):
    y = np.tanh(drive * x) / math.tanh(drive)
    return (1 - blend) * x + blend * y


def soft_clip(x, knee=0.88, ceiling=0.985):
    a = np.abs(x)
    out = x.copy()
    m = a > knee
    out[m] = np.sign(x[m]) * (knee + (ceiling - knee) * np.tanh((a[m] - knee) / (ceiling - knee)))
    return out


def limit_voice(x, makeup_db=1.5, ceiling=0.98):
    x = x * (10 ** (makeup_db / 20.0))
    look = max(1, int(0.005 * SR))
    env = maximum_filter1d(np.abs(x), size=2 * look + 1, mode="nearest")
    gain = np.minimum(1.0, ceiling / (env + 1e-9))
    gain = one_pole(gain, 5.0)
    return soft_clip(x * gain, 0.86, ceiling)


def voice_master_v1(x):
    y = x - np.mean(x)
    y = highpass(y, 55, 2)
    y = biquad_low_shelf(y, 150, 0.8, 0.9)
    y = biquad_peak(y, 380, -2.6, 1.0)
    y = biquad_peak(y, 900, 1.0, 1.0)
    y = biquad_peak(y, 2000, 2.0, 0.75)
    y = biquad_peak(y, 2850, 1.6, 0.8)
    y = biquad_peak(y, 4400, 1.0, 1.0)
    y = biquad_high_shelf(y, 8200, -0.6, 0.7)
    y = deess_v1(y)
    y = compress(y)
    y = saturation(y, 1.35, 0.20)
    return y


# ---------------------------------------------------------------------------
# TTS + timeline
# ---------------------------------------------------------------------------
async def generate_tts():
    import edge_tts

    print("[1/3] Generating sentence-level TTS...")
    for b in BEATS:
        for i, line in enumerate(b["lines"]):
            h = hashlib.sha1(line.encode("utf-8")).hexdigest()[:10]
            out_p = os.path.join(TTS_DIR, f"{b['id']}_{i}_{h}.mp3")
            if os.path.exists(out_p) and os.path.getsize(out_p) > 2000:
                continue
            await edge_tts.Communicate(line, voice=VOICE, rate=RATE, pitch=PITCH).save(out_p)
            print(f"  TTS OK: {b['id']}_{i}")


def measure_clip(b, i):
    h = hashlib.sha1(b["lines"][i].encode("utf-8")).hexdigest()[:10]
    p = os.path.join(TTS_DIR, f"{b['id']}_{i}_{h}.mp3")
    return trim_silence(read_audio_mono(p))


def split_subtitles(text, start, end):
    """Split at punctuation first, then only split long clauses cleanly.

    Avoids orphan one-character lines such as a trailing "米" or "市".
    """
    raw = []
    buf = ""
    for ch in text:
        buf += ch
        if ch in "。！？；，":
            body = buf.rstrip("。！？；，")
            if len(body) >= 6:
                raw.append(buf)
                buf = ""
    if buf.strip():
        raw.append(buf)

    segs = []
    for part in raw:
        body = part.rstrip("。！？；，")
        if not body:
            continue
        while len(body) > 22:
            cut = 22
            if len(body) - cut < 5:
                cut = len(body) - 5
            segs.append(body[:cut])
            body = body[cut:]
        if body:
            segs.append(body)

    total = sum(len(s) for s in segs) or 1
    out = []
    cur = start
    for s in segs:
        d = (end - start) * len(s) / total
        out.append({"text": s, "start": round(cur, 3), "end": round(cur + d, 3)})
        cur += d
    return out


def build_timeline(clips):
    cursor = 0.0
    prev_act = None
    beats_out, media_out, acts_out = [], [], {}
    sentence_times = []

    for bi, b in enumerate(BEATS):
        if bi == 0:
            gap_before = FIRST_GAP
        elif b["act"] != prev_act:
            gap_before = CHAPTER_GAP
        else:
            gap_before = BEAT_GAP
        cursor += gap_before

        beat_start = cursor
        sent_times = []
        for i, _ in enumerate(b["lines"]):
            if i > 0:
                cursor += SENTENCE_GAP
            wave_x = clips[(b["id"], i)]
            start = cursor
            cursor += len(wave_x) / SR
            sent_times.append((start, cursor, b["lines"][i]))
            sentence_times.append((start, cursor, b["id"], i))
        beat_end = cursor
        if bi == len(BEATS) - 1:
            cursor += LAST_HOLD
        cursor += 0.0  # post gap handled by the next pre-gap
        slot_start = beat_start - gap_before
        slot_end = cursor

        subtitles = []
        for start, end, text in sent_times:
            subtitles.extend(split_subtitles(text, start, end))

        if b["act"] not in acts_out:
            acts_out[b["act"]] = {
                "start": slot_start, "end": slot_end,
                "title": b["title"], "en": b["en"],
            }
        else:
            acts_out[b["act"]]["end"] = slot_end

        beats_out.append({
            "id": b["id"], "act": b["act"],
            "start": round(beat_start, 3), "end": round(beat_end, 3),
            "slotStart": round(slot_start, 3), "slotEnd": round(slot_end, 3),
            "subtitles": subtitles,
        })

        media = b.get("media")
        if media:
            if isinstance(media, list):
                mid = beat_start + (beat_end - beat_start) * 0.52
                for mi, m in enumerate(media):
                    if mi == 0:
                        ms, me = beat_start - 0.30, mid + 0.25
                    else:
                        ms, me = mid - 0.20, beat_end + 0.40
                    ms = max(0.0, ms)
                    me = min(me, ms + 8.0)
                    media_out.append({
                        "beatId": b["id"] + ("_a" if mi == 0 else "_b"),
                        "act": b["act"], "start": round(ms, 3), "end": round(me, 3),
                        **m,
                    })
            else:
                ms = max(0.0, beat_start - 0.30)
                me = min(beat_end + 0.40, ms + 8.0)
                media_out.append({
                    "beatId": b["id"], "act": b["act"],
                    "start": round(ms, 3), "end": round(me, 3),
                    **media,
                })

        prev_act = b["act"]

    end_credit = round(cursor + 1.0, 2)
    duration = round(end_credit + END_CREDIT, 2)

    # Make each beat's slot run to the next beat (including chapter pauses).
    for i, bb in enumerate(beats_out):
        if i + 1 < len(beats_out):
            bb["slotEnd"] = beats_out[i + 1]["slotStart"]
        else:
            bb["slotEnd"] = round(end_credit, 3)

    # Recompute act ends from the patched beat slots.
    for k in acts_out:
        ends = [bb["slotEnd"] for bb in beats_out if bb["act"] == k]
        acts_out[k]["end"] = max(ends) if ends else acts_out[k]["end"]

    return beats_out, media_out, acts_out, end_credit, duration, sentence_times


def build_audio(sentence_times, duration):
    print("[2/3] Mastering narration-only track...")
    n = int(round(duration * SR))
    track = np.zeros(n, dtype=np.float64)
    for start, end, bid, i in sentence_times:
        b = next(x for x in BEATS if x["id"] == bid)
        wav = measure_clip(b, i)
        wav = voice_master_v1(wav)
        active = np.abs(wav) > 0.01
        rms = np.sqrt(np.mean(wav[active] ** 2)) if active.any() else 1e-9
        wav = wav * (10 ** (-19.0 / 20.0) / (rms + 1e-9))
        i0 = int(round(start * SR))
        i1 = min(n, i0 + len(wav))
        track[i0:i1] += wav[: i1 - i0]

    track = limit_voice(track, makeup_db=1.0)
    active = np.abs(track) > 0.01
    rms = np.sqrt(np.mean(track[active] ** 2)) if active.any() else 1e-9
    track *= 10 ** (-20.0 / 20.0) / (rms + 1e-9)
    peak = np.abs(track).max()
    if peak > 0.89:
        track *= 0.89 / peak
    return track


def main():
    asyncio.run(generate_tts())
    clips = {}
    for b in BEATS:
        for i, _ in enumerate(b["lines"]):
            clips[(b["id"], i)] = measure_clip(b, i)
    beats, media, acts, end_credit, duration, sentence_times = build_timeline(clips)
    track = build_audio(sentence_times, duration)

    wav_out = os.path.join(OUT_AUDIO, "narration_v2.wav")
    write_wav(wav_out, track)
    run(["ffmpeg", "-y", "-v", "error", "-i", wav_out, "-b:a", "192k",
         os.path.join(OUT_AUDIO, "master_audio.mp3")])

    doc = {
        "durationSec": duration,
        "endCreditStartSec": end_credit,
        "acts": {k: {**v, "start": round(v["start"], 3), "end": round(v["end"], 3)}
                 for k, v in acts.items()},
        "beats": beats,
        "photos": media,
    }
    with open(DOC_JSON, "w", encoding="utf-8") as f:
        json.dump(doc, f, ensure_ascii=False, indent=2)

    print(f"[3/3] {duration:.2f}s | end credit {end_credit:.2f}s | media {len(media)}")
    for k, v in acts.items():
        print(f"  {k:8s} {v['start']:7.2f} -> {v['end']:7.2f}  {v['title']}")


if __name__ == "__main__":
    main()
