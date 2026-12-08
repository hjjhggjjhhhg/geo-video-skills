#!/usr/bin/env python3
"""
Universal Google Gemini 3.8 Flash TTS + Multi-Movement Chinese Pentatonic BGM builder
for city-history-map-video.

Verified Gemini TTS Documentary Voices (zh-CN):
  - Vindemiatrix : Warm, gentle, poised documentary female narrator (recommended female)
  - Kore         : Crisp, intellectual documentary female narrator
  - Orus         : Deep, resonant, authoritative documentary male narrator (NOTE: male, not female!)

Features:
  - Uses `gemini-api tts` CLI (`gemini-3.8-flash-tts`) with multi-key round-robin & retries
  - Adaptive pitch-preserving `ffmpeg atempo` pace calibration locking sentences into the
    calm documentary band (~3.5-4.1 chars/sec) so Gemini TTS never drags too slowly
  - Gender-aware broadcast vocal EQ + soft compression + lookahead limiter
  - Reuses build_city_audio.py's multi-movement Chinese pentatonic BGM + sidechain ducking
  - Supports both single-episode and Part 1 / Part 2 short-video splits (--out-timeline / --out-audio)
  - Security: reads API keys only from --keys-file (in scratch/) or GEMINI_API_KEY env var

Usage:
  python3 build_gemini_audio.py \
    --script script_part1.json \
    --project-dir /path/to/city-video \
    --keys-file /path/to/scratch/gemini_keys.txt \
    --voice Vindemiatrix \
    --out-timeline src/timeline_part1.json \
    --out-audio public/audio/master_part1.mp3
"""

import argparse
import concurrent.futures
import hashlib
import importlib.util
import json
import math
import os
import subprocess
import threading
import time
from pathlib import Path

import numpy as np

# Load shared DSP & BGM engine from sibling build_city_audio.py
SKILL_AUDIO = Path(__file__).resolve().parent / "build_city_audio.py"
spec = importlib.util.spec_from_file_location("city_audio", SKILL_AUDIO)
city_audio = importlib.util.module_from_spec(spec)
spec.loader.exec_module(city_audio)

SR = city_audio.SR
FPS = city_audio.FPS

FEMALE_VOICES = {
    "vindemiatrix", "kore", "aoede", "autonoe", "callirrhoe",
    "despina", "erinome", "gacrux", "laomedeia", "leda", "pulcherrima", "sulafat", "zephyr",
}

DEFAULT_FEMALE_STYLE = (
    "Warm, gentle, poised Chinese historical documentary female narrator. "
    "Fluent, natural Mandarin broadcast tempo (steady ~4 characters per second), "
    "clear enunciation, expressive storytelling without long artificial pauses."
)

DEFAULT_MALE_STYLE = (
    "Deep, calm, authoritative Chinese historical documentary male narrator. "
    "Fluent, natural Mandarin broadcast tempo (steady ~4 characters per second), "
    "clear enunciation, steady storytelling without excessive pauses."
)


def warm_female_documentary_voice(x: np.ndarray) -> np.ndarray:
    """Broadcast documentary mastering tailored for warm female narration."""
    y = city_audio.highpass(x, 92.0, order=2)
    y = city_audio.biquad_low_shelf(y, 220.0, +1.9)
    y = city_audio.biquad_peak(y, 420.0, -1.2, q=1.1)
    y = city_audio.biquad_peak(y, 3100.0, +1.7, q=1.0)
    y = city_audio.biquad_peak(y, 6800.0, -2.0, q=2.0)

    env = np.sqrt(city_audio.one_pole(y * y, 35.0) + 1e-12)
    db = 20.0 * np.log10(env + 1e-9)
    over = np.maximum(0.0, db - (-22.0))
    gain = 10.0 ** (city_audio.one_pole(-over * (1.0 - 1.0 / 2.5), 45.0) / 20.0)
    y = y * gain

    active = np.abs(y) > 0.015
    if active.any():
        rms = float(np.sqrt(np.mean(y[active] ** 2)))
        y = y * ((10.0 ** (-17.5 / 20.0)) / max(rms, 1e-6))

    y = np.tanh(y * 1.06) / 1.06
    peak_env = city_audio.one_pole(city_audio.maximum_filter1d(np.abs(y), size=int(0.012 * SR)), 18.0)
    return y * np.minimum(1.0, 0.89 / np.maximum(peak_env, 1e-6))


def read_audio_calibrated(wav_path: Path, nchars: int, min_cps: float = 3.65, target_cps: float = 3.95) -> np.ndarray:
    """
    Read WAV mono @ 44.1kHz, trim silence, and apply gentle pitch-preserving atempo
    ONLY if Gemini TTS drifted noticeably slower or faster than steady documentary cadence.
    """
    raw = city_audio.trim_silence(city_audio.read_audio_mono(wav_path, SR), thresh=0.008, pre=0.02, post=0.055)
    dur = len(raw) / SR
    cps = nchars / max(0.1, dur)

    tempo = 1.0
    if cps < min_cps and nchars >= 8:
        tempo = min(1.22, max(1.0, target_cps / max(cps, 1.5)))
    elif cps > 4.95 and nchars >= 10:
        tempo = max(0.88, 4.35 / cps)

    if abs(tempo - 1.0) >= 0.03:
        proc = subprocess.run(
            [
                "ffmpeg", "-v", "error", "-i", str(wav_path),
                "-filter:a", f"atempo={tempo:.3f}",
                "-f", "s16le", "-ac", "1", "-ar", str(SR), "-",
            ],
            check=True,
            capture_output=True,
        )
        raw = np.frombuffer(proc.stdout, dtype=np.int16).astype(np.float64) / 32768.0
        raw = city_audio.trim_silence(raw, thresh=0.008, pre=0.02, post=0.055)
    return raw


class KeyPool:
    def __init__(self, keys):
        self.keys = keys
        self.idx = 0
        self.lock = threading.Lock()

    def next_key(self) -> str:
        with self.lock:
            k = self.keys[self.idx % len(self.keys)]
            self.idx += 1
            return k


def synth_one(cache_dir: Path, pool: KeyPool, text: str, voice: str, model: str, style: str) -> tuple:
    key_hash = hashlib.sha256(f"{model}|{voice}|{style}|{text}".encode("utf-8")).hexdigest()[:16]
    wav_path = cache_dir / f"{key_hash}.wav"
    nchars = max(1, city_audio.count_spoken_chars(text))
    min_dur = max(0.95, nchars / 6.2)
    max_dur = max(6.5, nchars / 1.45)

    for attempt in range(6):
        if not wav_path.exists() or wav_path.stat().st_size < 4000:
            api_key = pool.next_key()
            try:
                subprocess.run(
                    [
                        "gemini-api", "tts", text,
                        "--api-key", api_key,
                        "--model", model,
                        "--voice", voice,
                        "--language", "zh-CN",
                        "--style", style,
                        "--out", str(wav_path),
                    ],
                    check=True,
                    stdout=subprocess.DEVNULL,
                    stderr=subprocess.PIPE,
                    timeout=55,
                )
            except Exception as e:
                err_msg = getattr(e, "stderr", b"")
                if isinstance(err_msg, bytes):
                    err_msg = err_msg.decode("utf-8", errors="ignore").strip()[:140]
                print(f"[RETRY {attempt+1}] {text[:16]}... -> {err_msg or e}", flush=True)
                wav_path.unlink(missing_ok=True)
                time.sleep(0.8 * (attempt + 1))
                continue

        arr = read_audio_calibrated(wav_path, nchars)
        dur = len(arr) / SR
        if min_dur <= dur <= max_dur or attempt == 5:
            cps = nchars / max(0.1, dur)
            print(f"  OK ({dur:.2f}s, {cps:.1f} c/s): {text[:24]}", flush=True)
            return text, arr

        print(f"[AUTO-RETRY] Abnormal dur {dur:.2f}s for {nchars} chars: {text[:20]}", flush=True)
        wav_path.unlink(missing_ok=True)
        time.sleep(0.8)

    raise RuntimeError(f"Failed to synthesize via Gemini TTS: {text}")


def main():
    ap = argparse.ArgumentParser(description="Synthesize documentary narration with Google Gemini TTS + Pentatonic BGM")
    ap.add_argument("--script", required=True, help="Path to script JSON")
    ap.add_argument("--project-dir", default=".", help="Remotion project directory")
    ap.add_argument("--keys-file", default=None, help="Optional newline-delimited Gemini API keys file (or set GEMINI_API_KEY)")
    ap.add_argument("--voice", default="Vindemiatrix", help="Gemini TTS voice (Vindemiatrix, Kore, Orus, ...)")
    ap.add_argument("--model", default="gemini-3.8-flash-tts", help="Gemini TTS model")
    ap.add_argument("--voice-gender", choices=["auto", "female", "male"], default="auto")
    ap.add_argument("--style", default=None, help="Optional custom delivery style prompt")
    ap.add_argument("--workers", type=int, default=None, help="Concurrent TTS workers (defaults to min(8, num_keys))")
    ap.add_argument("--out-timeline", default=None, help="Relative or absolute timeline JSON output path")
    ap.add_argument("--out-audio", default=None, help="Relative or absolute master MP3 output path")
    ap.add_argument("--narration-only", action="store_true", help="Skip synthesized pentatonic BGM")
    args = ap.parse_args()

    keys = []
    if args.keys_file:
        keys = [k.strip() for k in Path(args.keys_file).read_text(encoding="utf-8").splitlines() if k.strip()]
    elif os.environ.get("GEMINI_API_KEY"):
        keys = [k.strip() for k in os.environ["GEMINI_API_KEY"].split(",") if k.strip()]
    if not keys:
        raise SystemExit("Provide --keys-file or set GEMINI_API_KEY.")

    is_female = (args.voice.lower() in FEMALE_VOICES) if args.voice_gender == "auto" else (args.voice_gender == "female")
    style = args.style or (DEFAULT_FEMALE_STYLE if is_female else DEFAULT_MALE_STYLE)
    workers = args.workers or min(8, max(1, len(keys)))

    root = Path(args.project_dir).resolve()
    script_path = Path(args.script).resolve()
    cache_dir = root / "raw_data" / "gemini_tts_cache"
    cache_dir.mkdir(parents=True, exist_ok=True)

    out_timeline = Path(args.out_timeline) if args.out_timeline else root / "src" / "timeline_data.json"
    if not out_timeline.is_absolute():
        out_timeline = root / out_timeline
    out_audio = Path(args.out_audio) if args.out_audio else root / "public" / "audio" / "master_audio.mp3"
    if not out_audio.is_absolute():
        out_audio = root / out_audio
    out_timeline.parent.mkdir(parents=True, exist_ok=True)
    out_audio.parent.mkdir(parents=True, exist_ok=True)

    cfg = json.loads(script_path.read_text(encoding="utf-8"))
    v = {**city_audio.DEFAULT_VOICE, **cfg.get("voice", {})}
    all_texts = [s for beat in cfg["beats"] for s in beat["sentences"]]
    unique_texts = list(dict.fromkeys(all_texts))

    print(
        f"Synthesizing {len(unique_texts)} sentences with {args.model} / {args.voice} "
        f"({'female' if is_female else 'male'} EQ, keys={len(keys)}, workers={workers})...",
        flush=True,
    )
    pool = KeyPool(keys)
    clip_map = {}
    with concurrent.futures.ThreadPoolExecutor(max_workers=workers) as ex:
        futs = [ex.submit(synth_one, cache_dir, pool, txt, args.voice, args.model, style) for txt in unique_texts]
        for fut in concurrent.futures.as_completed(futs):
            txt, arr = fut.result()
            clip_map[txt] = arr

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

    narration = warm_female_documentary_voice(narration) if is_female else city_audio.warm_documentary_voice(narration)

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

    out_timeline.write_text(json.dumps(timeline, indent=2, ensure_ascii=False), encoding="utf-8")
    print(f"Narration ready: {timeline['totalDurationSec']}s ({timeline['totalFrames']} frames @ {FPS}fps)", flush=True)

    if args.narration_only:
        master = np.stack([narration, narration], axis=1)
    else:
        print("Synthesizing multi-movement Chinese pentatonic documentary BGM + SFX...", flush=True)
        bgm = city_audio.build_bgm_and_sfx(len(narration), timeline)
        master = city_audio.mix_master(narration, bgm)

    tmp_wav = out_audio.with_suffix(".wav")
    city_audio.write_wav_stereo(tmp_wav, master, SR)
    subprocess.run(
        ["ffmpeg", "-y", "-v", "error", "-i", str(tmp_wav), "-b:a", "192k", str(out_audio)],
        check=True,
    )
    tmp_wav.unlink(missing_ok=True)
    print(f"Saved master audio: {out_audio}", flush=True)


if __name__ == "__main__":
    main()
