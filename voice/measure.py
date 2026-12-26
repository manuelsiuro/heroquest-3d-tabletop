#!/usr/bin/env python3
"""Check the samples without ears: transcribe each back and compare, and measure the sound.

    <venv>/bin/python voice/measure.py <models>     (whisper/ in <models>: openai/whisper-large-v3-turbo)

Writes voice/takes/measures.json, read by dev/voices.html. `alike` is the cosine between the
speaker prints of two samples (the Base model's own speaker encoder, less what all samples share):
1 is the same voice, about 0 an unrelated one. `self`: the same, against the voice's own other samples
and its reference clip.
"""
import json, re, subprocess, sys, unicodedata
from pathlib import Path

import jiwer
import numpy as np

HERE = Path(__file__).resolve().parent
TAKES = HERE / 'takes'
MODELS = Path(sys.argv[1])
samples = json.loads((TAKES / 'samples.json').read_text())


def pcm(path, rate):
    raw = subprocess.run(['ffmpeg', '-v', 'error', '-i', path, '-f', 'f32le', '-ac', '1', '-ar', str(rate), '-'], capture_output=True, check=True).stdout
    return np.frombuffer(raw, np.float32)


def words(s):
    s = unicodedata.normalize('NFKC', s.lower()).replace('’', "'").replace('œ', 'oe')
    return ' '.join(re.sub(r"[^\w]+", ' ', s).split())


def pitch(a, rate=16000):
    """Median pitch in Hz over the voiced frames (autocorrelation)."""
    out = []
    n = 1024
    for i in range(0, len(a) - 2 * n, 320):
        f = a[i:i + 2 * n] - a[i:i + 2 * n].mean()
        if np.sqrt((f ** 2).mean()) < 0.02:
            continue
        ac = np.fft.irfft(np.abs(np.fft.rfft(f * np.hanning(len(f)), 4 * n)) ** 2)
        lo, hi = rate // 400, rate // 55
        k = lo + int(ac[lo:hi].argmax())
        if ac[k] > 0.45 * ac[0]:
            out.append(rate / k)
    return float(np.median(out)) if out else 0.0


def sound(path):
    a = pcm(path, 16000)
    s = subprocess.run(['ffmpeg', '-hide_banner', '-nostats', '-i', path, '-af', 'ebur128=peak=true,silencedetect=n=-42dB:d=0.25', '-f', 'null', '-'], capture_output=True, text=True).stderr
    tail = s[s.rindex('Summary:'):]
    gaps = [float(x) for x in re.findall(r'silence_duration: ([\d.]+)', s)]
    full = pcm(path, 48000)
    return {
        'lufs': float(re.search(r'I:\s+(-?[\d.]+) LUFS', tail)[1]),
        'peak': float(re.search(r'Peak:\s+(-?[\d.]+) dBFS', tail)[1]),
        'clipped': int((np.abs(full) >= 0.999).sum()),
        'silence': round(sum(gaps), 2),
        'longest': max(gaps, default=0),
        'pitch': round(pitch(a)),
        'kb': round(Path(path).stat().st_size / 1024, 1),
    }


def listen():
    import mlx.core as mx
    from mlx_audio.stt.utils import load
    m = load(MODELS / 'whisper')
    heard = {n: m.generate(str(TAKES / f'{n}.ogg'), language=s['lang'], temperature=0.0).text.strip() for n, s in samples.items()}
    del m
    mx.clear_cache()
    return heard


def prints():
    import mlx.core as mx
    from mlx_audio.tts.utils import load
    m = load(MODELS / 'Base')
    out = {n: np.asarray(m.extract_speaker_embedding(mx.array(pcm(TAKES / f'{n}.ogg', 24000))[None]).astype(mx.float32)).reshape(-1) for n in samples}
    for n, s in samples.items():
        out['ref:' + n] = np.asarray(m.extract_speaker_embedding(mx.array(pcm(TAKES / 'refs' / f"{s['voice']}.{s['lang']}.wav", 24000))[None]).astype(mx.float32)).reshape(-1)
    mean = np.mean([out[n] for n in samples], axis=0)
    return {n: (v - mean) / np.linalg.norm(v - mean) for n, v in out.items()}


heard = listen()
who = prints()
res = {}
for n, s in samples.items():
    ref, hyp = words(s['text']), words(heard[n])
    m = sound(TAKES / f'{n}.ogg')
    talk = max(0.1, s['seconds'] - m['silence'])
    others = {o['voice']: round(float(who[n] @ who[p]), 2) for p, o in samples.items() if o['lang'] == s['lang'] and o['voice'] != s['voice']}
    own = round(float(who[n] @ who['ref:' + n]), 2)
    near = max(others, key=others.get)
    res[n] = {**m, 'heard': heard[n], 'wer': round(jiwer.wer(ref, hyp), 3), 'wpm': round(len(ref.split()) / s['seconds'] * 60), 'wpmTalking': round(len(ref.split()) / talk * 60), 'perMinute': round(s['made'] / s['seconds'] * 60, 1), 'self': own, 'near': near, 'alike': others[near]}
    print(f"{n:52} {s['seconds']:5.1f}s wer {res[n]['wer']:.2f} {m['lufs']:6.1f} LUFS peak {m['peak']:5.1f} clip {m['clipped']} sil {m['silence']:.1f}/{m['longest']:.1f} {res[n]['wpm']}wpm {m['pitch']}Hz {res[n]['perMinute']}s/min {m['kb']}kB own ref {own} near {near} {others[near]}")
    if ref != hyp:
        print('    heard:', heard[n])
(TAKES / 'measures.json').write_text(json.dumps(res, ensure_ascii=False, indent=1))
