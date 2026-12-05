#!/usr/bin/env python3
"""
Procedural Cinematic Geographic Documentary BGM Synthesizer (Part of geo-slice-video skill).

Zero-copyright stereo electronic documentary beat synced to any video duration & transition accents.

Usage:
  python3 synthesize_doc_bgm.py \
    --duration 76 \
    --bpm 108 \
    --impacts "3.5,14.5,26.8,41.6,58.5,71.4" \
    --swell-start 42 \
    --swell-end 70 \
    --out /path/to/project/public/audio/bgm.mp3
"""

import argparse
import math
import os
import subprocess
import wave

import numpy as np
from scipy.signal import butter, filtfilt

SR = 44100


def lowpass(sig, cutoff, order=3):
    b, a = butter(order, min(cutoff / (SR * 0.5), 0.99), btype="low")
    return filtfilt(b, a, sig)


def highpass(sig, cutoff, order=2):
    b, a = butter(order, max(cutoff / (SR * 0.5), 0.001), btype="high")
    return filtfilt(b, a, sig)


def midi_to_hz(m):
    return 440.0 * (2.0 ** ((m - 69.0) / 12.0))


def synthesize(duration, bpm, impact_times, swell_start, swell_end, out_mp3, seed=42):
    os.makedirs(os.path.dirname(os.path.abspath(out_mp3)), exist_ok=True)
    if swell_start is None:
        swell_start = round(duration * 0.55, 2)
    if swell_end is None:
        swell_end = round(max(swell_start + 4.0, duration * 0.90), 2)
    n = int(SR * duration)
    beat = 60.0 / bpm
    t = np.arange(n, dtype=np.float64) / SR
    left = np.zeros(n, dtype=np.float64)
    right = np.zeros(n, dtype=np.float64)

    chords = [
        [45, 57, 60, 64, 67, 71],  # Am9
        [41, 53, 57, 60, 64, 69],  # Fmaj7
        [48, 55, 60, 64, 67, 74],  # Cmaj9
        [43, 55, 59, 62, 67, 71],  # G6/Em7
    ]
    bar_len = beat * 4.0
    num_bars = int(math.ceil(duration / bar_len))

    # Adaptive phrase markers so short (35-55s) and long (80-120s) cuts both breathe musically
    pad_lift_t = min(11.0, duration * 0.16)
    arp_start_t = min(4.5, duration * 0.08)
    beat_start_t = min(5.5, duration * 0.10)
    mid_lift_start = min(14.0, duration * 0.22)
    mid_lift_end = min(26.0, max(mid_lift_start + 4.0, swell_start * 0.68))

    # 1. Atmospheric stereo pad
    pad_l = np.zeros(n, dtype=np.float64)
    pad_r = np.zeros(n, dtype=np.float64)
    for b_idx in range(num_bars):
        t0 = b_idx * bar_len
        t1 = min((b_idx + 1) * bar_len, duration)
        i0, i1 = int(t0 * SR), int(t1 * SR)
        if i1 <= i0:
            continue
        seg_t = np.arange(i1 - i0, dtype=np.float64) / SR
        env = np.minimum(seg_t / 0.35, 1.0) * np.minimum((seg_t[-1] - seg_t) / 0.35, 1.0)
        chord = chords[b_idx % len(chords)]

        gain = 0.55
        if swell_start <= t0 < swell_end:
            gain = 0.85
        elif pad_lift_t <= t0 < swell_start:
            gain = 0.72

        bar_l = np.zeros(i1 - i0, dtype=np.float64)
        bar_r = np.zeros(i1 - i0, dtype=np.float64)
        for idx, note in enumerate(chord):
            hz = midi_to_hz(note)
            ph_l = 2.0 * np.pi * hz * 0.9985 * seg_t
            ph_r = 2.0 * np.pi * hz * 1.0015 * seg_t
            w = 0.14 if idx == 0 else 0.08
            bar_l += w * (np.sin(ph_l) + 0.25 * np.sin(2.0 * ph_l) + 0.08 * np.sin(3.0 * ph_l))
            bar_r += w * (np.sin(ph_r) + 0.25 * np.sin(2.0 * ph_r) + 0.08 * np.sin(3.0 * ph_r))
        pad_l[i0:i1] += bar_l * env * gain
        pad_r[i0:i1] += bar_r * env * gain

    left += lowpass(pad_l, 1600) * 0.42
    right += lowpass(pad_r, 1600) * 0.42

    # 2. Documentary pluck arpeggio with stereo ping-pong delay
    arp_l = np.zeros(n, dtype=np.float64)
    arp_r = np.zeros(n, dtype=np.float64)
    step = beat * 0.5
    arp_pattern = [1, 2, 3, 5, 4, 3, 2, 4]
    arp_stop = max(arp_start_t + 2.0, duration - min(2.5, duration * 0.06))
    swell_peak_end = max(swell_start + 2.0, swell_end - min(8.0, (swell_end - swell_start) * 0.28))
    for s in range(int(duration / step)):
        ts = s * step
        if ts < arp_start_t or ts > arp_stop:
            continue
        b_idx = int(ts // bar_len)
        chord = chords[b_idx % len(chords)]
        note = chord[arp_pattern[s % len(arp_pattern)]]
        if (mid_lift_start <= ts < mid_lift_end or swell_start <= ts < swell_peak_end) and s % 4 == 3:
            note += 12
        hz = midi_to_hz(note)
        i0 = int(ts * SR)
        i1 = min(n, int((ts + 0.32) * SR))
        st = np.arange(i1 - i0, dtype=np.float64) / SR
        env = np.exp(-st * 11.5) * np.minimum(st / 0.005, 1.0)
        tone = (np.sin(2 * np.pi * hz * st) + 0.35 * np.sin(4 * np.pi * hz * st) * np.exp(-st * 18.0)) * env
        pan = 0.35 + 0.3 * ((s % 2) * 2 - 1)
        vel = 0.22 if (s % 2 == 0) else 0.14
        if ts > arp_stop - 4.0:
            vel *= max(0.0, (arp_stop - ts) / 4.0)
        arp_l[i0:i1] += tone * vel * (1.0 - pan * 0.5)
        arp_r[i0:i1] += tone * vel * (0.5 + pan * 0.5)

    d_samp = int(beat * 0.75 * SR)
    arp_l_d, arp_r_d = arp_l.copy(), arp_r.copy()
    if d_samp < n:
        arp_l_d[d_samp:] += 0.32 * arp_r[:-d_samp]
        arp_r_d[d_samp:] += 0.32 * arp_l[:-d_samp]
    left += arp_l_d * 0.65
    right += arp_r_d * 0.65

    # 3. Clean electronic kick, rim snap, hi-hat & sidechained sub-bass
    rng = np.random.default_rng(seed)
    beat_stop = max(beat_start_t + 2.0, duration - min(4.8, duration * 0.09))
    bass = np.zeros(n, dtype=np.float64)
    for b in range(int(duration / beat)):
        tb = b * beat
        if tb < beat_start_t or tb > beat_stop + 0.8:
            continue
        fade = 1.0
        if tb < beat_start_t + 1.5:
            fade = (tb - beat_start_t) / 1.5
        elif tb > beat_stop - 2.4:
            fade = max(0.0, (beat_stop - tb) / 2.4)

        i0 = int(tb * SR)
        if tb <= beat_stop:
            klen = min(n - i0, int(0.28 * SR))
            kt = np.arange(klen, dtype=np.float64) / SR
            phase = 2.0 * np.pi * np.cumsum(46.0 + 110.0 * np.exp(-kt * 32.0)) / SR
            kick = np.sin(phase) * np.exp(-kt * 11.0) * 0.42 * fade
            left[i0:i0 + klen] += kick
            right[i0:i0 + klen] += kick

            if b % 2 == 1:
                clen = min(n - i0, int(0.12 * SR))
                ct = np.arange(clen, dtype=np.float64) / SR
                clap = highpass(rng.standard_normal(clen) * np.exp(-ct * 35.0), 1400) * 0.14 * fade
                left[i0:i0 + clen] += clap * 0.9
                right[i0:i0 + clen] += clap * 1.05

            hi0 = int((tb + beat * 0.5) * SR)
            if hi0 < n:
                hlen = min(n - hi0, int(0.055 * SR))
                ht = np.arange(hlen, dtype=np.float64) / SR
                hat = highpass(rng.standard_normal(hlen) * np.exp(-ht * 65.0), 6500) * 0.08 * fade
                left[hi0:hi0 + hlen] += hat * 1.1
                right[hi0:hi0 + hlen] += hat * 0.85

        b_idx = int(tb // bar_len)
        root_hz = midi_to_hz(chords[b_idx % len(chords)][0] - 12)
        blen = min(n - i0, int(beat * 0.92 * SR))
        bt = np.arange(blen, dtype=np.float64) / SR
        b_env = np.minimum(bt / 0.09, 1.0) * np.exp(-bt * 1.8)
        b_wave = (np.sin(2 * np.pi * root_hz * bt) + 0.25 * np.sin(4 * np.pi * root_hz * bt)) * b_env * 0.28
        if tb > beat_stop - 2.0:
            b_wave *= max(0.0, (beat_stop + 0.8 - tb) / 2.8)
        bass[i0:i0 + blen] += b_wave

    left += bass
    right += bass

    # 4. Cinematic Sub-Impact / Whoosh transition accents
    for ti in impact_times:
        if ti <= 0 or ti >= duration - 0.5:
            continue
        i0 = int(ti * SR)
        ilen = min(n - i0, int(0.9 * SR))
        it = np.arange(ilen, dtype=np.float64) / SR
        sub_ph = 2.0 * np.pi * np.cumsum(38.0 + 45.0 * np.exp(-it * 6.0)) / SR
        boom = np.sin(sub_ph) * np.exp(-it * 3.8) * 0.34
        whoosh = lowpass(rng.standard_normal(ilen), 1100) * np.sin(np.pi * np.clip(it / 0.55, 0, 1)) * np.exp(-it * 3.0) * 0.12
        left[i0:i0 + ilen] += boom + whoosh
        right[i0:i0 + ilen] += boom + whoosh

    master_env = np.clip(np.minimum(t / 1.2, 1.0) * np.minimum((duration - t) / 2.5, 1.0), 0.0, 1.0)
    stereo = np.stack([left * master_env, right * master_env], axis=1)
    stereo = np.tanh(stereo / (np.max(np.abs(stereo)) + 1e-9) * 1.15) * 0.88

    wav_path = out_mp3 + ".tmp.wav"
    pcm = np.clip(stereo * 32767.0, -32768, 32767).astype(np.int16)
    with wave.open(wav_path, "wb") as wf:
        wf.setnchannels(2)
        wf.setsampwidth(2)
        wf.setframerate(SR)
        wf.writeframes(pcm.tobytes())

    subprocess.run(["ffmpeg", "-y", "-v", "error", "-i", wav_path, "-b:a", "192k", out_mp3], check=True)
    os.remove(wav_path)
    print(f"Generated {duration}s BGM: {out_mp3} ({os.path.getsize(out_mp3)//1024} KB)")


def main():
    p = argparse.ArgumentParser(description="Synthesize cinematic geographic documentary BGM")
    p.add_argument("--duration", type=float, default=65.0)
    p.add_argument("--bpm", type=float, default=108.0)
    p.add_argument(
        "--impacts",
        default="auto",
        help="Comma-separated transition timestamps in seconds, or 'auto' to scale with duration",
    )
    p.add_argument("--swell-start", type=float, default=None, help="Defaults to 0.55 * duration")
    p.add_argument("--swell-end", type=float, default=None, help="Defaults to 0.90 * duration")
    p.add_argument("--seed", type=int, default=42)
    p.add_argument("--out", required=True)
    args = p.parse_args()

    if args.impacts.strip().lower() == "auto":
        impacts = [round(args.duration * f, 2) for f in (0.06, 0.22, 0.44, 0.66, 0.92)]
    else:
        impacts = [float(x.strip()) for x in args.impacts.split(",") if x.strip()]
    synthesize(args.duration, args.bpm, impacts, args.swell_start, args.swell_end, args.out, args.seed)


if __name__ == "__main__":
    main()
