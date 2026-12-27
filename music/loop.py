#!/usr/bin/env python3
"""Turn a raw take into a seamless loop for the game.

    python3 music/loop.py gate music/takes/gate-303.flac        # -> public/music/gate.ogg
    python3 music/loop.py --check gate                          # measure the seam of the result

1. Find where the music really ends (Stable Audio leaves silence at the tail).
2. Pick a loop start a (half a second after the music reaches its usual level, at least 1 s in) and look for an end b whose next few
   seconds sound most like the few seconds after a (log band energies, cosine similarity),
   preferring long loops; generated pieces repeat their phrases, so a phrase start is found.
3. Slide b a few milliseconds to line the waveforms up, then crossfade: the first L seconds of
   the loop are the take after a, faded in, over the take after b, faded out. Played on repeat,
   the sample after the loop's last one is then exactly what followed it in the take.
4. Normalise to the target loudness (peaks limited under -1 dBFS) and encode Ogg Opus with a
   wrap-around pad: the loop's last PAD seconds go in front of it and its first PAD seconds
   after it. Opus smears the first and last frames of a file (it starts from silence), so the
   game loops only the inner part (AudioBufferSourceNode loopStart/loopEnd), whose edges were
   coded with their real neighbours.

public/music/loops.json holds, per track, where the loop starts in the file (`lead`) and its
exact length (`samples`), both at 48 kHz.
"""
import json, os, re, subprocess, sys
import numpy as np

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(HERE)
OUT = os.path.join(ROOT, 'public', 'music')
SR = 48000            # Opus works at 48 kHz: resample once here so the loop length is exact
TARGET_LUFS = -18.0
BITRATE = '96k'
XFADE = 2.0           # seconds of crossfade at the seam
PAD = 0.25            # seconds of wrap-around pad on each side (see 4.)
MIN_LOOP = 45.0       # seconds


def decode(path):
    raw = subprocess.run(['ffmpeg', '-v', 'error', '-i', path, '-ac', '2', '-ar', str(SR), '-f', 'f32le', '-'], capture_output=True, check=True).stdout
    return np.frombuffer(raw, dtype=np.float32).reshape(-1, 2).copy()


def features(mono, hop):
    """log energy in 24 log-spaced bands, one row per hop."""
    n = 4096
    frames = np.lib.stride_tricks.sliding_window_view(mono, n)[::hop] * np.hanning(n)
    mag = np.abs(np.fft.rfft(frames, axis=1)) ** 2
    f = np.fft.rfftfreq(n, 1 / SR)
    edges = np.geomspace(30, 8000, 25)
    bands = np.stack([mag[:, (f >= lo) & (f < hi)].sum(axis=1) for lo, hi in zip(edges[:-1], edges[1:])], axis=1)
    return np.log10(bands + 1e-10)


def limited(x, ceiling=10 ** (-1.5 / 20)):
    """Peaks brought under the ceiling, the rest left alone: a few drum strokes must not keep a whole track
    quiet. The loop is treated as the circle it is, so its seam stays as it was."""
    top = np.abs(x).max(axis=1)
    if top.max() <= ceiling:
        return x
    hop, reach = SR // 1000, 40  # ms
    n = -(-len(x) // hop)
    need = np.minimum(1, ceiling / np.maximum(np.pad(top, (0, n * hop - len(x))).reshape(n, hop).max(axis=1), 1e-9))
    ring = np.concatenate([need[-2 * reach:], need, need[:2 * reach]])
    held = np.lib.stride_tricks.sliding_window_view(ring, 2 * reach + 1).min(axis=1)
    win = np.hanning(2 * reach + 1)
    soft = np.convolve(held, win / win.sum(), 'valid')
    at = np.arange(len(x)) / hop - 0.5
    return x * np.interp(at, np.arange(-1, n + 1), np.concatenate([soft[-1:], soft, soft[:1]]))[:, None]


def level_db(mono):
    win = SR // 10
    rms = np.sqrt(np.convolve(mono ** 2, np.ones(win) / win, 'valid'))
    return 20 * np.log10(rms + 1e-9)


def content_end(mono):
    db = level_db(mono)
    loud = np.nonzero(db > np.median(db) - 30)[0]
    return int(loud[-1]) if len(loud) else len(mono)


def content_start(mono):
    """where the music is in full swing: some takes open with seconds of near silence, which
    would otherwise come back on every pass of the loop."""
    db = level_db(mono)
    full = np.nonzero(db > np.median(db) - 12)[0]
    return int(full[0]) if len(full) else 0


def lufs(path):
    err = subprocess.run(['ffmpeg', '-hide_banner', '-nostats', '-i', path, '-af', 'ebur128=peak=true', '-f', 'null', '-'], capture_output=True, text=True).stderr
    tail = err[err.rfind('Summary'):]
    return float(re.search(r'I:\s+(-?[\d.]+) LUFS', tail).group(1)), float(re.search(r'Peak:\s+(-?[\d.]+) dBFS', tail).group(1))


def make(track, src):
    x = decode(src)
    mono = x.mean(axis=1)
    end = content_end(mono)
    L = int(XFADE * SR)
    hop = SR // 20                       # 50 ms frames
    F = features(mono, hop)
    F = F - F.mean(axis=1, keepdims=True)  # shape of the spectrum, not its level...
    lvl = features(mono, hop).mean(axis=1)  # ...with the level compared separately
    a = max(SR, content_start(mono) + SR // 2)  # past the opening: no attack transient at the seam
    look = int(4.0 * SR / hop)            # compare the 4 s that follow each candidate
    fa, la = a // hop, lvl[a // hop:a // hop + look]
    best, best_b = -1e9, None
    lo, hi = a + int(MIN_LOOP * SR), end - L - SR // 2
    for fb in range(lo // hop, min(hi // hop, len(F) - look)):
        A, B = F[fa:fa + look], F[fb:fb + look]
        cos = (A * B).sum() / (np.linalg.norm(A) * np.linalg.norm(B) + 1e-9)
        dlev = np.abs(la - lvl[fb:fb + look]).mean()            # log10 units: 0.1 = 1 dB
        score = cos - 0.5 * dlev + 0.02 * (fb * hop - lo) / SR / 30  # a little reward for length
        if score > best:
            best, best_b = score, fb * hop
    if best_b is None:
        sys.exit(f'{track}: take too short for a {MIN_LOOP:.0f} s loop')
    # line the waveforms up: search +-15 ms around b for the best match with the start (low-passed)
    w, r = SR // 10, int(0.015 * SR)
    ref = np.convolve(mono[a:a + w], np.ones(24) / 24, 'same')
    cands = range(best_b - r, best_b + r)
    corr = [np.dot(ref, np.convolve(mono[b:b + w], np.ones(24) / 24, 'same')) for b in cands]
    b = list(cands)[int(np.argmax(corr))]
    loop = x[a:b].copy()
    t = np.linspace(0, np.pi / 2, L)[:, None]
    loop[:L] = x[a:a + L] * np.sin(t) + x[b:b + L] * np.cos(t)  # equal power
    os.makedirs(OUT, exist_ok=True)
    tmp = os.path.join(OUT, f'.{track}.wav')
    write_wav(tmp, loop)
    measured, _ = lufs(tmp)
    gain = 10 ** ((TARGET_LUFS - measured) / 20)
    loop = limited(loop * gain)
    P = int(PAD * SR)
    write_wav(tmp, np.concatenate([loop[-P:], loop, loop[:P]]))
    dst = os.path.join(OUT, f'{track}.ogg')
    subprocess.run(['ffmpeg', '-v', 'error', '-y', '-i', tmp, '-c:a', 'libopus', '-b:a', BITRATE, '-vbr', 'on', '-application', 'audio', dst], check=True)
    os.remove(tmp)
    meta_path = os.path.join(OUT, 'loops.json')
    meta = json.load(open(meta_path)) if os.path.exists(meta_path) else {}
    # the prompt that made the take (takes are named <track id>-<seed>.flac)
    take_id, seed = os.path.basename(src).rsplit('.', 1)[0].rsplit('-', 1)
    spec = next((t for t in json.load(open(os.path.join(HERE, 'prompts.json')))['tracks'] if t['id'] == take_id), {})
    meta[track] = {'take': os.path.basename(src), 'seed': int(seed), 'setting': spec.get('setting', ''), 'prompt': spec.get('prompt', ''),
                   'lead': P, 'samples': len(loop), 'rate': SR, 'seconds': round(len(loop) / SR, 3), 'gainDb': round(float(20 * np.log10(gain)), 1)}
    with open(meta_path + '.part', 'w') as fh:  # written whole, then swapped in
        fh.write(json.dumps(dict(sorted(meta.items())), indent=2) + '\n')
    os.replace(meta_path + '.part', meta_path)
    print(f'{track}: {os.path.basename(src)} loop {a / SR:.2f}-{b / SR:.2f} s ({len(loop) / SR:.2f} s, take ends {end / SR:.1f} s), '
          f'match {best:.3f}, gain {20 * np.log10(gain):+.1f} dB -> {os.path.relpath(dst, ROOT)} {os.path.getsize(dst) // 1024} KB')


def check(track):
    """Play the loop twice in a row and look at the seam: a click or a level jump shows here."""
    x = decode(os.path.join(OUT, f'{track}.ogg'))
    meta = json.load(open(os.path.join(OUT, 'loops.json')))[track]
    n = meta['samples']
    P = meta['lead']
    print(f'{track}: decoded {len(x)} samples, expected {n + 2 * P} ({len(x) - n - 2 * P:+d})')
    x = x[P:P + n]
    two = np.concatenate([x, x]).mean(axis=1)
    d = np.abs(np.diff(two))
    seam = d[n - 32:n + 32].max()
    typical = np.percentile(d, 99.9)
    win = SR // 20
    rms = lambda s: 20 * np.log10(np.sqrt(np.mean(s ** 2)) + 1e-9)
    print(f'  sample step at the seam {seam:.4f} vs 99.9th percentile elsewhere {typical:.4f} ({"ok" if seam <= typical else "CLICK?"})')
    print(f'  level 50 ms before / after the seam: {rms(two[n - win:n]):.1f} / {rms(two[n:n + win]):.1f} dB; '
          f'1 s before / after: {rms(two[n - SR:n]):.1f} / {rms(two[n:n + SR]):.1f} dB')
    l, p = lufs(os.path.join(OUT, f'{track}.ogg'))
    print(f'  {l:.1f} LUFS, true peak {p:.1f} dBFS')


def write_wav(path, data):
    import wave
    pcm = (np.clip(data, -1, 1) * 32767).astype('<i2')
    with wave.open(path, 'wb') as w:
        w.setnchannels(2), w.setsampwidth(2), w.setframerate(SR), w.writeframes(pcm.tobytes())


if __name__ == '__main__':
    if sys.argv[1] == '--check':
        check(sys.argv[2])
    else:
        make(sys.argv[1], sys.argv[2])
