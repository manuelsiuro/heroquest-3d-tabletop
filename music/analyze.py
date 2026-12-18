#!/usr/bin/env python3
"""Measure music takes (I can't listen, so I look at numbers and pictures).

    python3 music/analyze.py music/takes/gate-*.flac
    python3 music/analyze.py --png out_dir music/takes/*.flac   # also a spectrogram each

For each file: length, integrated loudness and true peak (ffmpeg ebur128), the
loudness in 5-second windows (to spot fade-ins, fade-outs and dropouts), the
spectral centroid and the share of energy below 250 Hz (how dark it is), the
strongest pitch classes (does it sit in the asked key?), and a tempo estimate
from the onset envelope (for the percussion layer).
"""
import os, re, subprocess, sys
import numpy as np

SR = 22050
NOTES = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B']


def decode(path):
    raw = subprocess.run(['ffmpeg', '-v', 'error', '-i', path, '-ac', '1', '-ar', str(SR), '-f', 'f32le', '-'], capture_output=True, check=True).stdout
    return np.frombuffer(raw, dtype=np.float32)


def ebur(path):
    err = subprocess.run(['ffmpeg', '-hide_banner', '-nostats', '-i', path, '-af', 'ebur128=peak=true', '-f', 'null', '-'], capture_output=True, text=True).stderr
    tail = err[err.rfind('Summary'):]
    i = re.search(r'I:\s+(-?[\d.]+) LUFS', tail)
    p = re.search(r'Peak:\s+(-?[\d.]+) dBFS', tail)
    return float(i.group(1)) if i else float('nan'), float(p.group(1)) if p else float('nan')


def measure(path):
    x = decode(path)
    dur = len(x) / SR
    lufs, peak = ebur(path)
    win = 5 * SR
    env = [20 * np.log10(np.sqrt(np.mean(x[i:i + win] ** 2)) + 1e-9) for i in range(0, len(x) - win + 1, win)]
    # spectrum in 8192-sample frames
    n = 8192
    frames = np.lib.stride_tricks.sliding_window_view(x, n)[::n // 2] * np.hanning(n)
    mag = np.abs(np.fft.rfft(frames, axis=1)) ** 2
    f = np.fft.rfftfreq(n, 1 / SR)
    spec = mag.mean(axis=0)
    centroid = float((spec * f).sum() / spec.sum())
    low = float(spec[f < 250].sum() / spec.sum())
    # pitch classes from 55 Hz to 1 kHz
    band = (f > 55) & (f < 1000)
    midi = np.round(69 + 12 * np.log2(f[band] / 440)).astype(int)
    chroma = np.bincount(midi % 12, weights=spec[band], minlength=12)
    chroma /= chroma.max()
    top = [NOTES[i] for i in np.argsort(chroma)[::-1][:4]]
    # onset envelope -> tempo (60..180 BPM)
    hop = 512
    fr = np.lib.stride_tricks.sliding_window_view(x, 1024)[::hop]
    e = np.log1p(100 * np.sqrt((fr ** 2).mean(axis=1)))
    on = np.maximum(np.diff(e), 0)
    on -= on.mean()
    ac = np.correlate(on, on, 'full')[len(on) - 1:]
    fps = SR / hop
    lags = np.arange(len(ac))
    ok = (lags > fps * 60 / 180) & (lags < fps * 60 / 60)
    lag = lags[ok][np.argmax(ac[ok])]
    bpm = 60 * fps / lag
    strength = float(ac[lag] / ac[0])
    return dict(dur=dur, lufs=lufs, peak=peak, env=env, centroid=centroid, low=low, top=top, bpm=bpm, beat=strength)


def main():
    args = sys.argv[1:]
    png = None
    if args and args[0] == '--png':
        png, args = args[1], args[2:]
        os.makedirs(png, exist_ok=True)
    for p in args:
        m = measure(p)
        name = os.path.basename(p).rsplit('.', 1)[0]
        env = ' '.join(f'{v:.0f}' for v in m['env'])
        print(f"{name:16} {m['dur']:5.1f}s  {m['lufs']:6.1f} LUFS  peak {m['peak']:5.1f}  centroid {m['centroid']:5.0f} Hz  <250Hz {m['low']*100:3.0f}%  "
              f"pitch {'/'.join(m['top'])}  tempo {m['bpm']:.0f} ({m['beat']:.2f})\n{'':16} 5s RMS dB: {env}")
        if png:
            subprocess.run(['ffmpeg', '-v', 'error', '-y', '-i', p, '-lavfi', 'showspectrumpic=s=900x260:legend=1:scale=log:stop=8000', os.path.join(png, name + '.png')], check=True)


if __name__ == '__main__':
    main()
