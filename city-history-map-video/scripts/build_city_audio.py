#!/usr/bin/env python3
"""
Universal documentary audio & frame-locked timeline synthesizer for historical city map videos.

Features:
  - Sentence-level edge-tts (default zh-CN-YunjianNeural, +2%, -3Hz) with concurrency=2 & retries
  - AUTOMATIC TRUNCATED-CLIP SELF-AUDIT (purges & re-synthesizes any clip with >5.8 chars/s or <1.2s!)
  - Broadcast warm documentary vocal EQ + soft compression + lookahead limiter
  - Multi-movement Chinese pentatonic BGM (taiko + warm strings + Karplus-Strong guzheng + felted piano)
    driven automatically by per-beat 'mood' tags (epic | geo | tension | somber | hope)
  - Sidechain speech ducking (-5.7 dB under narration) + subtle chapter transition drum/whoosh SFX
  - Writes single-source-of-truth src/timeline_data.json + public/audio/master_audio.mp3

Usage:
  python3 build_city_audio.py --script script.json --project-dir .
"""

import argparse
import asyncio
import hashlib
import json
import math
import subprocess
import wave
from pathlib import Path

import edge_tts
import numpy as np
from scipy.ndimage import maximum_filter1d
from scipy.signal import butter, lfilter, sosfilt

SR = 44100
FPS = 30

DEFAULT_VOICE = {
    "name": "zh-CN-YunjianNeural",
    "rate": "+2%",
    "pitch": "-3Hz",
    "sentenceGap": 0.46,
    "beatGap": 0.65,
    "chapterGap": 1.35,
    "firstGap": 1.40,
    "lastHold": 4.20,
}


def read_audio_mono(path: Path, sr: int = SR) -> np.ndarray:
    proc = subprocess.run(
        ["ffmpeg", "-v", "error", "-i", str(path), "-f", "s16le", "-ac", "1", "-ar", str(sr), "-"],
        check=True,
        capture_output=True,
    )
    return np.frombuffer(proc.stdout, dtype=np.int16).astype(np.float64) / 32768.0


def write_wav_stereo(path: Path, stereo: np.ndarray, sr: int = SR):
    pcm = np.clip(stereo * 32767.0, -32768, 32767).astype(np.int16)
    with wave.open(str(path), "wb") as wf:
        wf.setnchannels(2)
        wf.setsampwidth(2)
        wf.setframerate(sr)
        wf.writeframes(pcm.tobytes())


def write_wav_mono(path: Path, mono: np.ndarray, sr: int = SR):
    pcm = np.clip(mono * 32767.0, -32768, 32767).astype(np.int16)
    with wave.open(str(path), "wb") as wf:
        wf.setnchannels(1)
        wf.setsampwidth(2)
        wf.setframerate(sr)
        wf.writeframes(pcm.tobytes())


def trim_silence(x: np.ndarray, thresh: float = 0.006, pre: float = 0.025, post: float = 0.065) -> np.ndarray:
    nz = np.where(np.abs(x) > thresh)[0]
    if len(nz) == 0:
        return x
    i0 = max(0, nz[0] - int(pre * SR))
    i1 = min(len(x), nz[-1] + int(post * SR))
    y = x[i0:i1].copy()
    f = min(int(0.012 * SR), len(y) // 4)
    if f > 1:
        y[:f] *= np.linspace(0.0, 1.0, f)
        y[-f:] *= np.linspace(1.0, 0.0, f)
    return y


def highpass(x, fc, order=2):
    sos = butter(order, max(fc / (SR * 0.5), 0.0005), btype="high", output="sos")
    return sosfilt(sos, x)


def lowpass(x, fc, order=2):
    sos = butter(order, min(fc / (SR * 0.5), 0.99), btype="low", output="sos")
    return sosfilt(sos, x)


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


def biquad_peak(x, f0, gain_db, q=1.2):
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


def one_pole(x, tau_ms):
    a = math.exp(-1.0 / max(1e-4, (tau_ms / 1000.0) * SR))
    return lfilter([1 - a], [1, -a], x)


def warm_documentary_voice(x: np.ndarray) -> np.ndarray:
    y = highpass(x, 72.0, order=2)
    y = biquad_low_shelf(y, 165.0, +2.4)
    y = biquad_peak(y, 360.0, -1.6, q=1.1)
    y = biquad_peak(y, 2900.0, +1.8, q=1.0)
    y = biquad_peak(y, 7200.0, -1.8, q=2.0)

    env = np.sqrt(one_pole(y * y, 35.0) + 1e-12)
    db = 20.0 * np.log10(env + 1e-9)
    over = np.maximum(0.0, db - (-22.0))
    gain = 10.0 ** (one_pole(-over * (1.0 - 1.0 / 2.6), 45.0) / 20.0)
    y = y * gain

    active = np.abs(y) > 0.015
    if active.any():
        rms = float(np.sqrt(np.mean(y[active] ** 2)))
        y = y * ((10.0 ** (-17.5 / 20.0)) / max(rms, 1e-6))

    y = np.tanh(y * 1.08) / 1.08
    peak_env = one_pole(maximum_filter1d(np.abs(y), size=int(0.012 * SR)), 18.0)
    return y * np.minimum(1.0, 0.89 / np.maximum(peak_env, 1e-6))


def count_spoken_chars(text: str) -> int:
    return sum(1 for c in text if ("\u4e00" <= c <= "\u9fff") or c.isalnum())


async def synth_sentence_verified(cache_dir: Path, text: str, voice: str, rate: str, pitch: str) -> np.ndarray:
    """Synthesize sentence and self-audit duration vs char count to prevent Bing truncated-stream bugs!"""
    key = hashlib.sha256(f"{voice}|{rate}|{pitch}|{text}".encode("utf-8")).hexdigest()[:16]
    mp3_path = cache_dir / f"{key}.mp3"
    nchars = max(1, count_spoken_chars(text))
    min_expected_dur = max(0.95, nchars / 6.2)

    for attempt in range(5):
        if not mp3_path.exists() or mp3_path.stat().st_size < 400:
            try:
                comm = edge_tts.Communicate(text=text, voice=voice, rate=rate, pitch=pitch)
                await comm.save(str(mp3_path))
            except Exception:
                if attempt == 4:
                    raise
                await asyncio.sleep(1.4 * (attempt + 1))
                continue

        raw = trim_silence(read_audio_mono(mp3_path, SR))
        dur = len(raw) / SR
        if dur >= min_expected_dur or attempt == 4:
            if dur < min_expected_dur:
                print(f"[WARN] Short TTS clip after retries ({dur:.2f}s for {nchars} chars): {text}")
            return raw

        print(f"[AUTO-RETRY] Truncated TTS clip ({dur:.2f}s < {min_expected_dur:.2f}s): {text}")
        mp3_path.unlink(missing_ok=True)
        await asyncio.sleep(1.2 * (attempt + 1))

    raise RuntimeError(f"Failed to synthesize: {text}")


async def build_narration(cfg: dict, cache_dir: Path):
    v = {**DEFAULT_VOICE, **cfg.get("voice", {})}
    all_texts = [s for beat in cfg["beats"] for s in beat["sentences"]]
    print(f"Synthesizing {len(all_texts)} sentences with {v['name']} (concurrency=2 + duration self-audit)...")

    sem = asyncio.Semaphore(2)

    async def _task(txt):
        async with sem:
            return await synth_sentence_verified(cache_dir, txt, v["name"], v["rate"], v["pitch"])

    clips = await asyncio.gather(*[_task(t) for t in all_texts])
    clip_map = dict(zip(all_texts, clips))

    t = float(v["firstGap"])
    segments = []
    subtitle_events = []
    beat_events = []
    chapter_starts = {}
    chapter_ends = {}

    prev_ch = None
    for beat in cfg["beats"]:
        ch = beat["chapter"]
        if prev_ch is not None:
            t += float(v["chapterGap"]) if ch != prev_ch else float(v["beatGap"])
        prev_ch = ch

        beat_start = t
        chapter_starts.setdefault(ch, beat_start)

        for idx, s in enumerate(beat["sentences"]):
            if idx > 0:
                t += float(v["sentenceGap"])
            arr = clip_map[s]
            dur = len(arr) / SR
            segments.append((t, arr))
            subtitle_events.append({
                "text": s,
                "startSec": round(t, 3),
                "endSec": round(t + dur, 3),
                "beatId": beat["id"],
                "chapter": ch,
            })
            t += dur

        chapter_ends[ch] = t
        beat_events.append({
            "id": beat["id"],
            "chapter": ch,
            "chapterNum": beat.get("chapterNum", ""),
            "chapterTitle": beat.get("chapterTitle", ""),
            "chapterSubtitle": beat.get("chapterSubtitle", ""),
            "yearBadge": beat.get("yearBadge", ""),
            "timelinePos": beat.get("timelinePos"),
            "mood": beat.get("mood", "geo"),
            "startSec": round(beat_start, 3),
            "endSec": round(t, 3),
        })

    total_sec = t + float(v["lastHold"])
    total_samples = int(math.ceil(total_sec * SR))
    narration = np.zeros(total_samples, dtype=np.float64)
    for s_start, arr in segments:
        i0 = int(round(s_start * SR))
        i1 = min(total_samples, i0 + len(arr))
        narration[i0:i1] += arr[: i1 - i0]

    narration = warm_documentary_voice(narration)

    chapters = []
    seen = set()
    for b in cfg["beats"]:
        ch = b["chapter"]
        if ch in seen:
            continue
        seen.add(ch)
        chapters.append({
            "chapter": ch,
            "chapterNum": b.get("chapterNum", ""),
            "chapterTitle": b.get("chapterTitle", ""),
            "chapterSubtitle": b.get("chapterSubtitle", ""),
            "startSec": round(chapter_starts[ch], 3),
            "endSec": round(chapter_ends[ch], 3),
        })

    timeline = {
        "fps": FPS,
        "totalDurationSec": round(total_sec, 3),
        "totalFrames": int(math.ceil(total_sec * FPS)),
        "title": cfg["title"],
        "subtitle": cfg.get("subtitle", ""),
        "tagline": cfg.get("tagline", ""),
        "chapters": chapters,
        "beats": beat_events,
        "subtitles": subtitle_events,
    }
    return narration, timeline


# ---------------------------------------------------------------------------
# Multi-movement Chinese Pentatonic Documentary BGM + Transition SFX
# ---------------------------------------------------------------------------
def midi_to_hz(m: float) -> float:
    return 440.0 * (2.0 ** ((m - 69.0) / 12.0))


def synth_taiko(dur_s: float = 1.6, base_hz: float = 48.0, strength: float = 1.0) -> np.ndarray:
    n = int(dur_s * SR)
    t = np.arange(n) / SR
    freq = base_hz + 75.0 * np.exp(-t * 28.0)
    phase = 2.0 * math.pi * np.cumsum(freq) / SR
    body = np.sin(phase) * np.exp(-t * 2.8) + 0.35 * np.sin(2.0 * phase) * np.exp(-t * 6.5)
    rng = np.random.default_rng(int(base_hz * 100 + strength * 50))
    noise = lowpass(rng.standard_normal(n), 420.0, order=2) * np.exp(-t * 45.0) * 0.45
    return (body + noise) * strength


def synth_guzheng_pluck(freq: float, dur_s: float = 2.4, brightness: float = 0.55, seed: int = 1) -> np.ndarray:
    n = int(dur_s * SR)
    period = max(8, int(round(SR / freq)))
    rng = np.random.default_rng(seed)
    buf = lowpass(rng.standard_normal(period), min(freq * (3.2 + 3.0 * brightness), 6500.0), order=2)
    buf -= np.mean(buf)
    buf /= max(np.max(np.abs(buf)), 1e-6)
    out = np.zeros(n, dtype=np.float64)
    out[:period] = buf
    decay = 0.9965 if freq < 400 else 0.9945
    a = 0.52 + 0.20 * brightness
    b = 1.0 - a
    for i in range(period, n):
        out[i] = decay * (a * out[i - period] + b * out[i - period - 1])
    att = min(int(0.005 * SR), n)
    out[:att] *= np.linspace(0.0, 1.0, att)
    out *= np.exp(-np.arange(n) / (SR * dur_s * 0.72))
    return lowpass(out, 4200.0, order=2)


def synth_felted_piano(freq: float, dur_s: float = 3.2) -> np.ndarray:
    n = int(dur_s * SR)
    t = np.arange(n) / SR
    sig = (
        1.00 * np.sin(2 * math.pi * freq * t) * np.exp(-t * 0.95)
        + 0.42 * np.sin(2 * math.pi * 2 * freq * t) * np.exp(-t * 1.9)
        + 0.16 * np.sin(2 * math.pi * 3 * freq * t) * np.exp(-t * 3.1)
        + 0.06 * np.sin(2 * math.pi * 4 * freq * t) * np.exp(-t * 4.5)
    )
    att = min(int(0.012 * SR), n)
    sig[:att] *= np.linspace(0.0, 1.0, att)
    return sig * 0.55


def synth_warm_pad(freq: float, dur_s: float, attack_s: float = 1.2, release_s: float = 1.4) -> np.ndarray:
    n = int(dur_s * SR)
    t = np.arange(n) / SR
    vib = 0.003 * np.sin(2 * math.pi * 4.6 * t)
    sig = np.zeros(n, dtype=np.float64)
    for det, w in [(-0.0022, 0.35), (0.0, 0.50), (+0.0024, 0.35)]:
        ph = 2 * math.pi * np.cumsum(freq * (1.0 + det + vib)) / SR
        sig += w * (
            1.00 * np.sin(ph)
            + 0.52 * np.sin(2 * ph)
            + 0.24 * np.sin(3 * ph)
            + 0.10 * np.sin(4 * ph)
            + 0.04 * np.sin(5 * ph)
        )
    sig = lowpass(sig, min(freq * 4.5, 1350.0), order=2)
    env = np.ones(n, dtype=np.float64)
    a_n = min(int(attack_s * SR), n // 2)
    r_n = min(int(release_s * SR), n // 2)
    if a_n > 1:
        env[:a_n] = np.sin(np.linspace(0, math.pi / 2, a_n)) ** 2
    if r_n > 1:
        env[-r_n:] = np.cos(np.linspace(0, math.pi / 2, r_n)) ** 2
    return sig * env * 0.32


def synth_whoosh(dur_s: float = 0.85) -> np.ndarray:
    n = int(dur_s * SR)
    t = np.arange(n) / SR
    rng = np.random.default_rng(77)
    w = lowpass(highpass(rng.standard_normal(n), 140.0, 2), 950.0, 2)
    return w * (np.sin(math.pi * t / dur_s) ** 2.2) * 0.22


def add_stereo(buf: np.ndarray, sig: np.ndarray, start_s: float, gain: float = 1.0, pan: float = 0.0):
    i0 = int(round(start_s * SR))
    if i0 < 0 or i0 >= len(buf):
        return
    i1 = min(len(buf), i0 + len(sig))
    chunk = sig[: i1 - i0] * gain
    buf[i0:i1, 0] += chunk * math.cos((pan + 1.0) * math.pi / 4.0)
    buf[i0:i1, 1] += chunk * math.sin((pan + 1.0) * math.pi / 4.0)


def simple_stereo_reverb(stereo: np.ndarray, wet: float = 0.30) -> np.ndarray:
    taps_l = [(0.031, 0.24), (0.067, 0.19), (0.119, 0.14), (0.193, 0.10), (0.287, 0.07)]
    taps_r = [(0.037, 0.24), (0.073, 0.19), (0.131, 0.14), (0.211, 0.10), (0.313, 0.07)]
    wet_sig = np.zeros_like(stereo)
    for d_s, amp in taps_l:
        d = int(d_s * SR)
        if d < len(stereo):
            wet_sig[d:, 0] += stereo[:-d, 0] * amp + stereo[:-d, 1] * (amp * 0.35)
    for d_s, amp in taps_r:
        d = int(d_s * SR)
        if d < len(stereo):
            wet_sig[d:, 1] += stereo[:-d, 1] * amp + stereo[:-d, 0] * (amp * 0.35)
    wet_sig[:, 0] = lowpass(wet_sig[:, 0], 2600.0, order=2)
    wet_sig[:, 1] = lowpass(wet_sig[:, 1], 2600.0, order=2)
    return stereo * (1.0 - wet * 0.35) + wet_sig * wet


def build_bgm_and_sfx(total_samples: int, timeline: dict) -> np.ndarray:
    total_sec = total_samples / SR
    bgm = np.zeros((total_samples, 2), dtype=np.float64)

    def mood_at(ts: float) -> str:
        chosen = "epic"
        for b in timeline["beats"]:
            if ts >= b["startSec"] - 0.35:
                chosen = b.get("mood", "geo")
        return chosen

    progs = {
        "epic": [(38, 50, 57, 62), (34, 46, 53, 58), (36, 48, 55, 60), (33, 45, 52, 57)],
        "tension": [(38, 50, 57, 62), (34, 46, 53, 58), (36, 48, 55, 60), (33, 45, 52, 57)],
        "geo": [(38, 50, 57, 62), (41, 53, 57, 65), (36, 48, 55, 64), (43, 50, 58, 62)],
        "somber": [(33, 45, 52, 60), (41, 48, 53, 57), (38, 45, 50, 57), (40, 47, 52, 59)],
        "hope": [(41, 53, 60, 65), (36, 48, 55, 64), (43, 55, 62, 67), (38, 50, 57, 64)],
    }

    bar_sec = 7.2
    idx = 0
    t = 0.0
    while t < total_sec - 1.0:
        m = mood_at(t)
        prog = progs.get(m, progs["geo"])
        chord = prog[idx % len(prog)]
        vol = 0.24 if m in ("epic", "tension", "hope") else 0.20
        dur = min(bar_sec + 1.6, total_sec - t)
        if dur > 1.8:
            add_stereo(bgm, synth_warm_pad(midi_to_hz(chord[0]), dur, 1.4, 1.6), t, vol * 0.90, pan=-0.12)
            add_stereo(bgm, synth_warm_pad(midi_to_hz(chord[1]), dur, 1.5, 1.7), t, vol * 0.68, pan=+0.15)
            add_stereo(bgm, synth_warm_pad(midi_to_hz(chord[2]), dur, 1.7, 1.8), t, vol * 0.45, pan=-0.28)
        t += bar_sec
        idx += 1

    pent_a = [62, 69, 74, 72, 69, 64, 67, 69]
    pent_b = [65, 69, 72, 74, 72, 69, 67, 62]
    step_s = 0.60
    step = 0
    t = 1.6
    while t < total_sec - 2.0:
        m = mood_at(t)
        if m == "epic":
            if step % 4 == 0:
                add_stereo(bgm, synth_taiko(1.5, 46.0, 0.40), t, 1.0, pan=0.0)
            elif step % 4 == 2:
                add_stereo(bgm, synth_taiko(1.1, 56.0, 0.22), t, 1.0, pan=0.08)
            if step % 6 == 0:
                note = [50, 57, 62, 60][(step // 6) % 4]
                add_stereo(bgm, synth_guzheng_pluck(midi_to_hz(note), 2.5, 0.42, step), t, 0.16, pan=-0.25)
        elif m == "geo":
            motif = pent_a if (step // 8) % 2 == 0 else pent_b
            if step % 2 == 0 or (step % 8 in (3, 7)):
                note = motif[step % len(motif)]
                vel = 0.16 if step % 4 == 0 else 0.105
                add_stereo(bgm, synth_guzheng_pluck(midi_to_hz(note), 2.0, 0.48, step + 100), t, vel, pan=-0.30 if step % 2 == 0 else +0.30)
            if step % 4 == 0:
                add_stereo(bgm, synth_taiko(0.95, 52.0, 0.19), t, 1.0, pan=0.0)
        elif m == "tension":
            if step % 4 == 0:
                add_stereo(bgm, synth_taiko(1.4, 45.0, 0.34), t, 1.0, pan=0.0)
            if step % 4 == 3:
                add_stereo(bgm, synth_taiko(0.9, 54.0, 0.18), t, 1.0, pan=0.12)
            if step % 4 == 0:
                note = [62, 65, 69, 64][(step // 4) % 4]
                add_stereo(bgm, synth_guzheng_pluck(midi_to_hz(note), 2.2, 0.55, step + 500), t, 0.13, pan=0.22)
        elif m == "somber":
            if step % 6 == 0:
                note = [57, 60, 62, 64][(step // 6) % 4]
                add_stereo(bgm, synth_felted_piano(midi_to_hz(note), 3.0), t, 0.12, pan=-0.18)
        elif m == "hope":
            hope_notes = [65, 69, 72, 76, 74, 72, 69, 67]
            if step % 2 == 0:
                note = hope_notes[(step // 2) % len(hope_notes)]
                add_stereo(bgm, synth_felted_piano(midi_to_hz(note), 3.2), t, 0.18, pan=-0.22 if step % 4 == 0 else +0.22)
            if step % 4 == 0:
                note = hope_notes[(step // 4) % len(hope_notes)] + 12
                add_stereo(bgm, synth_guzheng_pluck(midi_to_hz(note), 2.2, 0.45, step + 900), t, 0.08, pan=0.35)
        t += step_s
        step += 1

    for c in timeline["chapters"]:
        if c["chapter"] >= 1:
            ts = max(0.0, c["startSec"] - 0.55)
            add_stereo(bgm, synth_taiko(1.5, 44.0, 0.30), ts, 1.0, pan=0.0)
            add_stereo(bgm, synth_whoosh(0.85), max(0.0, ts - 0.15), 0.70, pan=0.0)

    bgm = simple_stereo_reverb(bgm, wet=0.30)
    fi = min(int(1.0 * SR), total_samples)
    fo = min(int(3.2 * SR), total_samples)
    bgm[:fi] *= np.linspace(0.0, 1.0, fi)[:, None]
    bgm[-fo:] *= np.linspace(1.0, 0.0, fo)[:, None]
    rms = float(np.sqrt(np.mean(bgm ** 2)))
    bgm *= (10.0 ** (-23.0 / 20.0)) / max(rms, 1e-6)
    return bgm


def mix_master(narration: np.ndarray, bgm: np.ndarray) -> np.ndarray:
    speech_env = np.sqrt(one_pole(narration * narration, 160.0) + 1e-12)
    speech_active = one_pole(np.clip((speech_env - 0.008) / 0.045, 0.0, 1.0), 260.0)
    bgm_ducked = bgm * (1.0 - speech_active * 0.48)[:, None]
    mix = np.zeros_like(bgm)
    mix[:, 0] = narration * 0.96 + bgm_ducked[:, 0]
    mix[:, 1] = narration * 0.96 + bgm_ducked[:, 1]
    peak_env = one_pole(maximum_filter1d(np.maximum(np.abs(mix[:, 0]), np.abs(mix[:, 1])), size=int(0.01 * SR)), 15.0)
    return mix * np.minimum(1.0, 0.89 / np.maximum(peak_env, 1e-6))[:, None]


async def run_pipeline(script_path: Path, project_dir: Path, narration_only: bool):
    cache_dir = project_dir / "raw_data" / "tts_cache"
    audio_out = project_dir / "public" / "audio"
    src_dir = project_dir / "src"
    cache_dir.mkdir(parents=True, exist_ok=True)
    audio_out.mkdir(parents=True, exist_ok=True)
    src_dir.mkdir(parents=True, exist_ok=True)

    cfg = json.loads(script_path.read_text(encoding="utf-8"))
    narration, timeline = await build_narration(cfg, cache_dir)
    print(f"Narration ready: {timeline['totalDurationSec']}s ({timeline['totalFrames']} frames @ {FPS}fps)")

    (src_dir / "timeline_data.json").write_text(
        json.dumps(timeline, indent=2, ensure_ascii=False), encoding="utf-8"
    )
    write_wav_mono(audio_out / "narration_only.wav", narration, SR)

    if narration_only:
        master = np.stack([narration, narration], axis=1)
    else:
        print("Synthesizing multi-movement Chinese pentatonic documentary BGM + SFX...")
        bgm = build_bgm_and_sfx(len(narration), timeline)
        write_wav_stereo(audio_out / "bgm_only.wav", bgm, SR)
        master = mix_master(narration, bgm)

    master_wav = audio_out / "master_audio.wav"
    master_mp3 = audio_out / "master_audio.mp3"
    write_wav_stereo(master_wav, master, SR)
    subprocess.run(
        ["ffmpeg", "-y", "-v", "error", "-i", str(master_wav), "-b:a", "192k", str(master_mp3)],
        check=True,
    )
    print(f"Saved master audio: {master_mp3}")


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--script", required=True, help="Path to script.json")
    ap.add_argument("--project-dir", default=".", help="Remotion project directory")
    ap.add_argument("--narration-only", action="store_true", help="Skip synthesized BGM")
    args = ap.parse_args()
    asyncio.run(run_pipeline(Path(args.script).resolve(), Path(args.project_dir).resolve(), args.narration_only))


if __name__ == "__main__":
    main()
