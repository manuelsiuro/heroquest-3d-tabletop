#!/usr/bin/env python3
"""Speak the game's lines with Qwen3-TTS (Apache-2.0, code and weights), on this machine.

    npx tsx voice/lines.ts > voice/takes/lines.json   # what there is to say
    <venv>/bin/python voice/generate.py <models>      # the audition samples of voices.json

Voices are invented: the VoiceDesign model speaks a reference clip from a written description, and
the Base model then speaks the role's lines with that clip. No recording of anyone is used.
<models> holds Qwen's own files: VoiceDesign/ and Base/ (huggingface.co/Qwen, 12Hz 1.7B).
Needs mlx-audio, soundfile and ffmpeg. Clips already made are kept; delete one to make it again.
"""
import json, re, subprocess, sys, time
from pathlib import Path

import mlx.core as mx
import numpy as np
import soundfile as sf
from mlx_audio.tts.utils import load

HERE = Path(__file__).resolve().parent
TAKES = HERE / 'takes'
MODELS = Path(sys.argv[1])
LANG = {'en': 'english', 'fr': 'french'}
RATE = 24000
PAUSE = 0.45  # between two paragraphs
cfg = json.loads((HERE / 'voices.json').read_text())
lines = {(l['key'], l['lang']): l['text'] for l in json.loads((TAKES / 'lines.json').read_text())}


def spoken(text):
    """What is read aloud: typographic marks the model may trip on, made plain."""
    return re.sub(r'\s+', ' ', text.replace('’', "'").replace('\u00a0', ' ').replace('\u202f', ' ').replace('“', '').replace('”', '').replace('«', '').replace('»', '')).strip()


def trim(a, pad=0.06, floor=0.01):
    loud = np.flatnonzero(np.abs(a) > floor)
    if not len(loud):
        return a
    p = int(pad * RATE)
    return a[max(0, loud[0] - p):loud[-1] + 2 * p]


def join(parts):
    gap = np.zeros(int(PAUSE * RATE), np.float32)
    out = []
    for p in parts:
        out += [gap, p] if out else [p]
    return np.concatenate(out)


def run(gen):
    return np.concatenate([np.asarray(r.audio, np.float32).reshape(-1) for r in gen])


def references():
    todo = [(v, lang) for v in cfg['voices'] for lang in LANG if not (TAKES / 'refs' / f'{v}.{lang}.wav').exists()]
    if not todo:
        return
    model = load(MODELS / 'VoiceDesign')
    for v, lang in todo:
        d = cfg['voices'][v]
        mx.random.seed(d['seed'])
        a = run(model.generate(text=spoken(cfg['refs'][d['role']][lang]), instruct=d['instruct'], lang_code=LANG[lang]))
        sf.write(TAKES / 'refs' / f'{v}.{lang}.wav', trim(a), RATE)
        print('ref', v, lang, round(len(a) / RATE, 1), flush=True)
    del model
    mx.clear_cache()


def samples():
    done = json.loads((TAKES / 'samples.json').read_text()) if (TAKES / 'samples.json').exists() else {}
    model = load(MODELS / 'Base')
    for v, d in cfg['voices'].items():
        for key in cfg['samples'][d['role']]:
            for lang in LANG:
                name = f'{v}.{lang}.{key}'
                if name in done and (TAKES / 'wav' / f'{name}.wav').exists():
                    continue
                text = lines.get((key, lang)) or cfg['audition'][key][lang]
                ref = TAKES / 'refs' / f'{v}.{lang}.wav'
                mx.random.seed(d['seed'])
                t0 = time.time()
                parts = [trim(run(model.generate(text=spoken(p), ref_audio=str(ref), ref_text=spoken(cfg['refs'][d['role']][lang]), lang_code=LANG[lang]))) for p in text.split('\n')]
                a = join(parts)
                spent = time.time() - t0
                sf.write(TAKES / 'wav' / f'{name}.wav', a, RATE)
                done[name] = {'voice': v, 'role': d['role'], 'name': d['name'], 'instruct': d['instruct'], 'lang': lang, 'key': key, 'text': text, 'seconds': round(len(a) / RATE, 2), 'made': round(spent, 1)}
                (TAKES / 'samples.json').write_text(json.dumps(done, ensure_ascii=False, indent=1))
                print(name, done[name]['seconds'], 's of speech in', done[name]['made'], flush=True)
    for name in done:
        encode(TAKES / 'wav' / f'{name}.wav', TAKES / f'{name}.ogg')


def encode(src, dst):
    """Level to -18 LUFS (a limiter holds the odd peak at -2 dB), then Opus 32 kbps mono."""
    m = subprocess.run(['ffmpeg', '-hide_banner', '-nostats', '-i', src, '-af', 'ebur128=peak=true', '-f', 'null', '-'], capture_output=True, text=True).stderr
    tail = m[m.rindex('Summary:'):]
    loud = float(re.search(r'I:\s+(-?[\d.]+) LUFS', tail)[1])
    gain = -18 - loud if loud > -60 else 0
    subprocess.run(['ffmpeg', '-v', 'error', '-y', '-i', src, '-af', f'volume={gain:.2f}dB,aresample=96000,alimiter=limit=-2dB:level=false:attack=2:release=60', '-ac', '1', '-ar', '48000', '-c:a', 'libopus', '-b:a', '32k', '-application', 'voip', '-map_metadata', '-1', dst], check=True)


for d in ('refs', 'wav'):
    (TAKES / d).mkdir(parents=True, exist_ok=True)
references()
samples()
