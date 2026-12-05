#!/usr/bin/env python3
"""
Build a documentary narration track + locked timeline for an aerial region video.

Input : script.json (see templates/script.example.json)
Output: <project>/public/audio/narration.wav
        <project>/public/audio/master_audio.mp3   (narration only, no BGM)
        <project>/src/doc_script_data.json
        <project>/raw_data/narration_manifest.json

Why sentence-level TTS: it gives real pauses between sentences (0.4-0.7 s),
instead of relying on commas. The output timeline is the single source of
truth for subtitles, media cutaways, chapters and the end credit.

Voice: edge-tts (default zh-CN-YunjianNeural, +5%, -4Hz) + a warm documentary
chain (HPF, chest EQ, de-ess, compression, light saturation, look-ahead limiter).
No music is mixed here. The user can add their own BGM to narration.wav.

Requires: python3, numpy, scipy, ffmpeg, edge-tts (`pip install edge-tts`).
"""

import argparse
import asyncio
import hashlib
import json
import math
import os
import subprocess
import wave

import numpy as np
from scipy.ndimage import maximum_filter1d
from scipy.signal import butter, lfilter, sosfilt

SR = 44100
DEFAULT_CFG = {
    "voice": "zh-CN-YunjianNeural",
    "rate": "+5%",
    "pitch": "-4Hz",
    "sentenceGap": 0.55,
    "beatGap": 0.50,
    "chapterGap": 1.45,
    "firstGap": 2.40,
    "lastHold": 2.60,
    "endCredit": 8.0,
    "targetActiveRmsDb": -20.0,
    "profile": "warm",
}


def parse_args():
    ap = argparse.ArgumentParser()
    ap.add_argument("--script", required=True, help="script.json")
    ap.add_argument("--project-dir", default=".", help="Remotion project root")
    return ap.parse_args()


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


# ---------------------------------------------------------------------------
# DSP: warm documentary voice (same character as the reference Australia cut)
# ---------------------------------------------------------------------------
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


def deess_warm(x, threshold_db=-32.0, ratio=2.5, max_reduction_db=6.0):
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


def soft_clip(x, knee=0.86, ceiling=0.985):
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


def master_voice(x, profile="warm"):
    y = x - np.mean(x)
    y = highpass(y, 55, 2)
    if profile == "neutral":
        y = biquad_peak(y, 350, -1.5, 1.0)
        y = biquad_peak(y, 3000, 1.2, 0.9)
        y = compress(y, makeup_db=1.5)
        return saturation(y, 1.2, 0.12)
    if profile == "bright":
        y = biquad_peak(y, 300, -4.0, 0.8)
        y = biquad_peak(y, 1200, 1.2, 0.7)
        y = biquad_peak(y, 2400, 3.0, 0.6)
        y = biquad_peak(y, 3800, 3.0, 0.9)
        y = biquad_peak(y, 6800, -3.2, 1.1)
        y = biquad_high_shelf(y, 10500, 2.2, 0.7)
        y = deess_warm(y, -40.0, 4.0, 12.0)
        y = compress(y, makeup_db=2.0)
        return saturation(y, 1.25, 0.15)
    # warm: reference "Aerial Australia v1" character
    y = biquad_low_shelf(y, 150, 0.8, 0.9)
    y = biquad_peak(y, 380, -2.6, 1.0)
    y = biquad_peak(y, 900, 1.0, 1.0)
    y = biquad_peak(y, 2000, 2.0, 0.75)
    y = biquad_peak(y, 2850, 1.6, 0.8)
    y = biquad_peak(y, 4400, 1.0, 1.0)
    y = biquad_high_shelf(y, 8200, -0.6, 0.7)
    y = deess_warm(y)
    y = compress(y)
    return saturation(y, 1.35, 0.20)


# ---------------------------------------------------------------------------
# TTS + timeline
# ---------------------------------------------------------------------------
def voice_slug(cfg):
    raw = f"{cfg['voice']}_{cfg['rate']}_{cfg['pitch']}"
    return "".join(c if c.isalnum() else "_" for c in raw)


async def generate_tts(script, cfg, tts_dir):
    import edge_tts

    print(f"[1/3] TTS {cfg['voice']} {cfg['rate']} {cfg['pitch']} ...")
    for b in script["beats"]:
        for i, line in enumerate(b["lines"]):
            h = hashlib.sha1(line.encode("utf-8")).hexdigest()[:10]
            out_p = os.path.join(tts_dir, f"{b['id']}_{i}_{h}.mp3")
            if os.path.exists(out_p) and os.path.getsize(out_p) > 2000:
                continue
            await edge_tts.Communicate(line, voice=cfg["voice"], rate=cfg["rate"], pitch=cfg["pitch"]).save(out_p)
            print(f"  TTS OK: {b['id']}_{i}")


def measure_clip(script, cfg, tts_dir, b, i):
    h = hashlib.sha1(b["lines"][i].encode("utf-8")).hexdigest()[:10]
    p = os.path.join(tts_dir, f"{b['id']}_{i}_{h}.mp3")
    return trim_silence(read_audio_mono(p))


def split_subtitles(text, start, end):
    """Split at punctuation first, then only split long clauses cleanly."""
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


def build_timeline(script, cfg, clips):
    cursor = 0.0
    prev_act = None
    beats_out, media_out, acts_out = [], [], {}
    sentence_times = []

    for bi, b in enumerate(script["beats"]):
        if bi == 0:
            gap_before = float(cfg["firstGap"])
        elif b["act"] != prev_act:
            gap_before = float(cfg["chapterGap"])
        else:
            gap_before = float(cfg["beatGap"])
        cursor += gap_before

        beat_start = cursor
        sent_times = []
        for i, _ in enumerate(b["lines"]):
            if i > 0:
                cursor += float(cfg["sentenceGap"])
            wav = clips[(b["id"], i)]
            start = cursor
            cursor += len(wav) / SR
            sent_times.append((start, cursor, b["lines"][i]))
            sentence_times.append((start, cursor, b["id"], i))
        beat_end = cursor
        if bi == len(script["beats"]) - 1:
            cursor += float(cfg["lastHold"])

        subtitles = []
        for start, end, text in sent_times:
            subtitles.extend(split_subtitles(text, start, end))

        if b["act"] not in acts_out:
            acts_out[b["act"]] = {
                "start": beat_start - gap_before, "end": cursor,
                "title": b.get("title", b["act"]), "en": b.get("en", ""),
            }
        else:
            acts_out[b["act"]]["end"] = cursor

        beats_out.append({
            "id": b["id"], "act": b["act"],
            "start": round(beat_start, 3), "end": round(beat_end, 3),
            "slotStart": round(beat_start - gap_before, 3), "slotEnd": round(cursor, 3),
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
                        "act": b["act"], "start": round(ms, 3), "end": round(me, 3), **m,
                    })
            else:
                ms = max(0.0, beat_start - 0.30)
                me = min(beat_end + 0.40, ms + 8.0)
                media_out.append({
                    "beatId": b["id"], "act": b["act"],
                    "start": round(ms, 3), "end": round(me, 3), **media,
                })
        prev_act = b["act"]

    end_credit = round(cursor + 1.0, 2)
    duration = round(end_credit + float(cfg["endCredit"]), 2)

    for i, bb in enumerate(beats_out):
        if i + 1 < len(beats_out):
            bb["slotEnd"] = beats_out[i + 1]["slotStart"]
        else:
            bb["slotEnd"] = round(end_credit, 3)
    for k in acts_out:
        ends = [bb["slotEnd"] for bb in beats_out if bb["act"] == k]
        acts_out[k]["end"] = max(ends) if ends else acts_out[k]["end"]

    return beats_out, media_out, acts_out, end_credit, duration, sentence_times


def build_audio(script, cfg, tts_dir, sentence_times, duration):
    print("[2/3] mastering narration ...")
    n = int(round(duration * SR))
    track = np.zeros(n, dtype=np.float64)
    for start, end, bid, i in sentence_times:
        b = next(x for x in script["beats"] if x["id"] == bid)
        wav = measure_clip(script, cfg, tts_dir, b, i)
        wav = master_voice(wav, cfg.get("profile", "warm"))
        active = np.abs(wav) > 0.01
        rms = np.sqrt(np.mean(wav[active] ** 2)) if active.any() else 1e-9
        wav = wav * (10 ** (-19.0 / 20.0) / (rms + 1e-9))
        i0 = int(round(start * SR))
        i1 = min(n, i0 + len(wav))
        track[i0:i1] += wav[: i1 - i0]

    track = limit_voice(track, makeup_db=1.0)
    active = np.abs(track) > 0.01
    rms = np.sqrt(np.mean(track[active] ** 2)) if active.any() else 1e-9
    target = float(cfg.get("targetActiveRmsDb", -20.0))
    track *= 10 ** (target / 20.0) / (rms + 1e-9)
    peak = np.abs(track).max()
    if peak > 0.89:
        track *= 0.89 / peak
    return track


def main():
    args = parse_args()
    project = os.path.abspath(args.project_dir)
    script = json.load(open(args.script, encoding="utf-8"))
    cfg = {**DEFAULT_CFG, **script.get("config", {})}

    out_audio = os.path.join(project, "public", "audio")
    tts_dir = os.path.join(project, "raw_data", f"tts_lines_{voice_slug(cfg)}")
    os.makedirs(out_audio, exist_ok=True)
    os.makedirs(tts_dir, exist_ok=True)

    asyncio.run(generate_tts(script, cfg, tts_dir))
    clips = {}
    for b in script["beats"]:
        for i, _ in enumerate(b["lines"]):
            clips[(b["id"], i)] = measure_clip(script, cfg, tts_dir, b, i)
    beats, media, acts, end_credit, duration, sentence_times = build_timeline(script, cfg, clips)
    track = build_audio(script, cfg, tts_dir, sentence_times, duration)

    wav_out = os.path.join(out_audio, "narration.wav")
    write_wav(wav_out, track)
    run(["ffmpeg", "-y", "-v", "error", "-i", wav_out, "-b:a", "192k",
         os.path.join(out_audio, "master_audio.mp3")])

    doc = {
        "regionName": script.get("regionName", ""),
        "regionNameEn": script.get("regionNameEn", ""),
        "durationSec": duration,
        "endCreditStartSec": end_credit,
        "acts": {k: {**v, "start": round(v["start"], 3), "end": round(v["end"], 3)}
                 for k, v in acts.items()},
        "beats": beats,
        "photos": media,
    }
    with open(os.path.join(project, "src", "doc_script_data.json"), "w", encoding="utf-8") as f:
        json.dump(doc, f, ensure_ascii=False, indent=2)

    manifest = {
        "voice": cfg["voice"], "rate": cfg["rate"], "pitch": cfg["pitch"],
        "profile": cfg.get("profile", "warm"),
        "durationSec": duration, "endCreditStartSec": end_credit,
        "sentences": [
            {"beatId": b, "sentenceIndex": i, "start": round(s, 3), "end": round(e, 3)}
            for s, e, b, i in sentence_times
        ],
    }
    with open(os.path.join(project, "raw_data", "narration_manifest.json"), "w", encoding="utf-8") as f:
        json.dump(manifest, f, ensure_ascii=False, indent=2)

    print(f"[3/3] {duration:.2f}s | end credit {end_credit:.2f}s | {len(media)} media events")
    for k, v in acts.items():
        print(f"  {k:8s} {v['start']:7.2f} -> {v['end']:7.2f}  {v['title']}")
    print(f"  {wav_out}")


if __name__ == "__main__":
    main()
