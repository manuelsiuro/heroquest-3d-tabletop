#!/usr/bin/env python3
"""Speak the game's lines with Qwen3-TTS (Apache-2.0, code and weights), on this machine.

    npx tsx voice/lines.ts > voice/takes/lines.json          # what there is to say
    <venv>/bin/python voice/generate.py <models> audition    # samples of every voice (dev/voices.html)
    <venv>/bin/python voice/generate.py <models> lines       # every line of the game, by the `cast` of voices.json
    <venv>/bin/python voice/generate.py <models> lines '^foe' 'talk\\.pell'   # only the keys that match, in this order
    <venv>/bin/python voice/generate.py <models> check       # all of them together: voices, names, pace
    <venv>/bin/python voice/generate.py <models> retake en/daily.won   # made again by the next `lines`
    npx tsx voice/pack.ts                                     # the good ones into public/voice

Voices are invented: the VoiceDesign model speaks a reference clip from a written description, and
the Base model then speaks the role's lines with that clip. No recording of anyone is used.
<models> holds the makers' own files: VoiceDesign/ and Base/ (huggingface.co/Qwen, Qwen3-TTS 12Hz 1.7B,
Apache-2.0) and whisper/ (openai/whisper-large-v3-turbo, MIT), which writes down what it hears in
each clip. A clip that does not come back as written, or is badly paced or pitched, is made again
with another seed (TRIES times), and the best is kept; what still fails is listed at the end.

A run can be stopped and started again: voice/takes/book.json notes each line with the hash of its
text and its voice, and a line that is good and unchanged is left alone.
Needs mlx-audio, soundfile, numpy and ffmpeg (with rubberband).
"""
import difflib, json, re, sys, time
from pathlib import Path

import mlx.core as mx
import numpy as np
import soundfile as sf

from speech import HERE, LANG, PAUSE, RATE, TAKES, audio, breathe, encode, listen, long, measure, misheard, model, named, pcm, pitch, plain, slow, spoken, trim, words

MODELS = Path(sys.argv[1])
TRIES = 4
# words a minute; « l’auteur » counts for two, so French seems faster than it is
FASTEST = {'en': 230, 'fr': 260}
BATCH = 24  # clips made before they are listened to: a stopped run loses no more than these
cfg = json.loads((HERE / 'voices.json').read_text())


def read(path):
    return json.loads(path.read_text()) if path.exists() else {}


def write(path, data):
    tmp = path.with_suffix('.tmp')
    tmp.write_text(json.dumps(data, ensure_ascii=False, indent=1))
    tmp.replace(path)


def ref_path(voice, lang):
    return TAKES / 'refs' / f'{voice}.{lang}.wav'


def ref_key(voice, lang):
    """What a reference clip was made from: it is made again when any of it changes."""
    d = cfg['voices'][voice]
    return [d['instruct'], cfg['refs'][d['role']][lang], d['seed'], d.get('retune', 0)]


def references(wanted):
    """The voices' reference clips; a seed whose pitch is not the character's is given up for the next."""
    known = read(TAKES / 'refs.json')
    todo = sorted((v, l) for v, l in wanted if known.get(f'{v}.{l}', {}).get('from') != ref_key(v, l) or not ref_path(v, l).exists())
    if not todo:
        return
    with model(MODELS / 'VoiceDesign') as m:
        for v, lang in todo:
            d = cfg['voices'][v]
            lo, hi = d.get('pitch', [0, 1000])
            tries = []
            for k in range(TRIES):
                mx.random.seed(d['seed'] + 1000 * (d.get('retune', 0) * TRIES + k))
                a = trim(audio(m.generate(text=spoken(cfg['refs'][d['role']][lang]), instruct=d['instruct'], lang_code=LANG[lang], max_tokens=400)))
                hz = pitch(a)
                tries.append((max(lo - hz, hz - hi, 0), k, hz, a))
                if tries[-1][0] == 0 and 5 < len(a) / RATE < 25:
                    break
            off, k, hz, a = min(tries, key=lambda t: t[:2])
            ref_path(v, lang).parent.mkdir(parents=True, exist_ok=True)
            sf.write(ref_path(v, lang), a, RATE)
            known[f'{v}.{lang}'] = {'from': ref_key(v, lang), 'pitch': hz, 'try': k, 'offPitch': off}
            write(TAKES / 'refs.json', known)
            print(f'ref {v}.{lang}: {len(a) / RATE:.1f} s, {hz} Hz (try {k + 1})' + (f', {off} Hz outside its range' if off else ''), flush=True)


def speak(m, job, k):
    d = cfg['voices'][job['voice']]
    said = spoken(cfg['refs'][d['role']][job['lang']])
    parts = []
    for i, p in enumerate(job['text'].split('\n')):
        mx.random.seed(d['seed'] + 7919 * k + i)
        # about 12 characters a second at the slowest, 12.5 tokens each: a clip that runs on is cut there
        a = trim(audio(m.generate(text=spoken(p), ref_audio=str(ref_path(job['voice'], job['lang'])), ref_text=said, lang_code=LANG[job['lang']], max_tokens=int(len(p) / 7 * 12.5) + 40)))
        a = breathe(slow(a, len(words(p)), cfg['pace'].get(job['role'], FASTEST[job['lang']])))
        parts += [np.zeros(int(PAUSE * RATE), np.float32), a] if parts else [a]
    return np.concatenate(parts)


def faults(job, m, wrong, ref_hz):
    out = [f'heard "{b}" for "{a}"' for a, b in wrong]
    n = len(words(job['text']))
    # (« Do you want me to say it? » is many words and few letters: fast only when both are)
    if n > 6 and (m['wpm'] < 95 or m['wpm'] > FASTEST[job['lang']] + 5 and len(job['text']) / m['seconds'] > 22):
        out.append(f"{m['wpm']} words a minute")
    if m['longest'] > 1.3:
        out.append(f"a gap of {m['longest']} s")
    # (a handful of samples is Opus passing the limiter, not a sound anyone hears)
    if m['clipped'] > 20:
        out.append('clipped')
    if m['tail'] > 0.02:
        out.append('cut short')
    if m['seconds'] > 1 and abs(m['lufs'] + 18) > 2:
        out.append(f"{m['lufs']} LUFS")
    if ref_hz and m['pitch'] and not 0.68 <= m['pitch'] / ref_hz <= 1.35:
        out.append(f"pitch {m['pitch']} Hz, its voice has {ref_hz}")
    return out


def passes(job, bad):
    """Clean, or one word in 25 misheard after every try: names and rare words are not always known to the listener."""
    slips = [re.fullmatch('heard "(.*)" for "(.*)"', f) for f in bad]
    # (a sentence left out is one difference too, but no slip)
    if not all(slips) or any(long(m.groups()) for m in slips):
        return False
    return len(slips) <= len(words(job['text'])) // 25


def make(jobs, book, path):
    """Makes each job's clip, listens to it, and tries again those that failed. `book` keeps the best of each."""
    references({(j['voice'], j['lang']) for j in jobs})
    refs = read(TAKES / 'refs.json')
    hz = lambda j: refs[f"{j['voice']}.{j['lang']}"]['pitch']
    for start in range(0, len(jobs), BATCH):
        batch = jobs[start:start + BATCH]
        best = {}
        for k in range(TRIES):
            left = [j for j in batch if j['id'] not in best or best[j['id']]['faults']]
            if not left:
                break
            spent = {}
            with model(MODELS / 'Base') as m:
                for j in left:
                    t0 = time.time()
                    encode(speak(m, j, j['first'] + k), TAKES / 'try' / f"{j['id']}.ogg")
                    spent[j['id']] = round(time.time() - t0, 1)
            with model(MODELS / 'whisper', 'stt') as ear:
                for j in left:
                    clip = TAKES / 'try' / f"{j['id']}.ogg"
                    heard = listen(ear, clip, j['lang'], named(j['text']), j['text'])
                    facts = measure(clip, j['text'])
                    bad = faults(j, facts, misheard(j['text'], heard, j['lang']), hz(j))
                    old = best.get(j['id'])
                    if old and len(old['faults']) <= len(bad):
                        old['tries'] = k + 1
                        continue
                    j['file'].parent.mkdir(parents=True, exist_ok=True)
                    clip.replace(j['file'])
                    best[j['id']] = {**j['note'], **facts, 'heard': heard, 'faults': bad, 'made': spent[j['id']], 'seed': j['first'] + k, 'tries': k + 1}
        for j in batch:
            b = best[j['id']]
            book[j['id']] = {**b, 'ok': passes(j, b['faults'])}
            print(('ok   ' if book[j['id']]['ok'] else 'FAIL ') + f"{j['id']}: {b['seconds']} s, {b['wpm']} wpm, {b['pitch']} Hz, try {b['seed'] - j['first'] + 1} of {b['tries']}" + (f" ({'; '.join(b['faults'])})" if b['faults'] else ''), flush=True)
        write(path, book)


def audition():
    """Every voice of voices.json on its role's samples, for dev/voices.html, with how near each is to the others."""
    path = TAKES / 'samples.json'
    text = {(l['key'], l['lang']): l['text'] for l in read(TAKES / 'lines.json')}
    book = read(path)
    jobs = []
    for v, d in cfg['voices'].items():
        for key in cfg['samples'][d['role']]:
            for lang in LANG:
                words_ = text[key, lang]
                note = {'voice': v, 'role': d['role'], 'name': d['name'], 'instruct': d['instruct'], 'lang': lang, 'key': key, 'text': words_, 'from': ref_key(v, lang) + [cfg['pace'].get(d['role'])]}
                name = f'{v}.{lang}.{key}'
                if book.get(name, {}).get('from') == note['from'] and book[name]['text'] == words_ and book[name]['ok']:
                    continue
                jobs.append({'id': name, 'file': TAKES / f'{name}.ogg', 'voice': v, 'role': d['role'], 'lang': lang, 'text': words_, 'first': 0, 'note': note})
    keep = {f'{v}.{lang}.{key}' for v, d in cfg['voices'].items() for key in cfg['samples'][d['role']] for lang in LANG}
    for name in [n for n in book if n not in keep]:
        del book[name]
        (TAKES / f'{name}.ogg').unlink(missing_ok=True)
    make(jobs, book, path)
    # speaker prints, less what all the samples of a language share: 1 is the same voice, about 0 an unrelated one
    with model(MODELS / 'Base') as m:
        print_ = lambda f: np.asarray(m.extract_speaker_embedding(mx.array(pcm(f, RATE))[None]).astype(mx.float32)).reshape(-1)
        who = {n: print_(TAKES / f'{n}.ogg') for n in book}
        refs = {(s['voice'], s['lang']): print_(ref_path(s['voice'], s['lang'])) for s in book.values()}
    for lang in LANG:
        mean = np.mean([who[n] for n, s in book.items() if s['lang'] == lang], axis=0)
        unit = lambda x: (x - mean) / np.linalg.norm(x - mean)
        for n, s in book.items():
            if s['lang'] != lang:
                continue
            near = {o['voice']: float(unit(who[n]) @ unit(who[p])) for p, o in book.items() if o['lang'] == lang and o['role'] != s['role']}
            s['near'] = max(near, key=near.get)
            s['alike'] = round(near[s['near']], 2)
            s['self'] = round(float(unit(who[n]) @ unit(refs[(s['voice'], lang)])), 2)
    write(path, book)
    for n, s in book.items():
        print(f"{n:46} {s['seconds']:5.1f} s {s['wpm']:4} wpm {s['pitch']:4} Hz {s['lufs']:6.1f} LUFS  itself {s['self']:5.2f}  nearest other role {s['near']} {s['alike']:.2f}")


def lines(order):
    place = lambda key: next((i for i, o in enumerate(order) if re.search(o, key)), None)
    path = TAKES / 'book.json'
    book = read(path)
    jobs = []
    for l in sorted((l for l in read(TAKES / 'lines.json') if place(l['key']) is not None), key=lambda l: place(l['key'])):
        cast = cfg['cast'].get(l['role']) or (cfg['cast']['villain'] if l['role'].startswith('foe.') else None)
        voice = cast and cast[l['lang']]
        if not voice:
            continue
        # (the pace belongs to the voice: a master's line has a role of its own)
        role = cfg['voices'][voice]['role']
        name = f"{l['lang']}/{l['key']}"
        note = {'hash': l['hash'], 'voice': voice, 'from': ref_key(voice, l['lang']) + [cfg['pace'].get(role)]}
        old = book.get(name, {})
        same = all(old.get(k) == v for k, v in note.items()) and (TAKES / 'lines' / f'{name}.ogg').exists()
        # a take turned down before is judged again: the listener may have learnt a name or a homophone since
        if same and not old['ok'] and not old.get('again'):
            old['faults'] = faults(l, old, misheard(l['text'], old['heard'], l['lang']), read(TAKES / 'refs.json')[f"{voice}.{l['lang']}"]['pitch'])
            old['ok'] = passes(l, old['faults'])
        if same and old['ok']:
            continue
        # a line that failed goes on with seeds it has not had
        jobs.append({'id': name, 'file': TAKES / 'lines' / f'{name}.ogg', 'voice': voice, 'role': role, 'lang': l['lang'], 'text': l['text'], 'first': old['seed'] - old['seed'] % TRIES + TRIES if same else 0, 'note': note})
    write(path, book)
    print(len(jobs), 'lines to make')
    make(jobs, book, path)
    failed = [n for n, b in book.items() if not b['ok']]
    print(f'{len(book) - len(failed)} good, {len(failed)} failed' + ''.join(f"\n  {n}: {'; '.join(book[n]['faults'])}" for n in failed))


def retake(names):
    """Good enough for the check, not for whoever listened: made again with other seeds by the next `lines`."""
    book = read(TAKES / 'book.json')
    for n in names:
        book[n].update(ok=False, again=True)
    write(TAKES / 'book.json', book)


def check():
    """All the lines together, as they are on disk: what one clip alone does not show."""
    book = read(TAKES / 'book.json')
    now = {f"{l['lang']}/{l['key']}": l for l in read(TAKES / 'lines.json')}
    refs = read(TAKES / 'refs.json')
    file = lambda n: TAKES / 'lines' / f'{n}.ogg'
    odd = {n: ['not made'] for n in now if n not in book or book[n]['hash'] != now[n]['hash'] or not file(n).exists()}
    have = [n for n in now if n not in odd]
    say = lambda n, what: odd.setdefault(n, []).append(what)
    for n in have:
        b, m = book[n], measure(file(n), now[n]['text'])
        role = cfg['voices'][b['voice']]['role']
        for f in faults({'text': now[n]['text'], 'lang': now[n]['lang']}, m, misheard(now[n]['text'], b['heard'], now[n]['lang']), refs[f"{b['voice']}.{now[n]['lang']}"]['pitch']):
            say(n, f)
        if role in cfg['pace'] and m['wpm'] > cfg['pace'][role] * 1.25:
            say(n, f"{m['wpm']} words a minute, {role} speaks at {cfg['pace'][role]}")
    # each clip against the middle of every voice, less what the voices of a language share
    with model(MODELS / 'Base') as m:
        who = {n: np.asarray(m.extract_speaker_embedding(mx.array(pcm(file(n), RATE))[None]).astype(mx.float32)).reshape(-1) for n in have}
    for lang in LANG:
        mine = [n for n in have if now[n]['lang'] == lang]
        voices = sorted({book[n]['voice'] for n in mine})
        total = {v: np.sum([who[n] for n in mine if book[n]['voice'] == v], axis=0) for v in voices}
        count = {v: sum(book[n]['voice'] == v for n in mine) for v in voices}
        shared = np.mean([total[v] / count[v] for v in voices], axis=0)
        cos = lambda a, b: float((a - shared) @ (b - shared) / np.linalg.norm(a - shared) / np.linalg.norm(b - shared))
        for n in mine:
            v = book[n]['voice']
            # (its own voice without it: a voice of one line has only its reference, heard at the audition)
            if count[v] < 3:
                continue
            own = cos(who[n], (total[v] - who[n]) / (count[v] - 1))
            other, near = max((cos(who[n], total[o] / count[o]), o) for o in voices if o != v)
            if near and other > own:
                say(n, f'sounds more like {near} ({other:.2f}) than {v} ({own:.2f})')
    # the names again, by a listener who has not been told them
    names = {}
    with model(MODELS / 'whisper', 'stt') as ear:
        for n in have:
            inside = named(now[n]['text'])
            if not inside:
                continue
            heard = listen(ear, file(n), now[n]['lang']).split()
            for x in inside:
                got = max((w.strip('.,;:!?«»“”"…').removesuffix("'s").removesuffix('’s') for w in heard), key=lambda w: difflib.SequenceMatcher(None, plain(w.lower()), plain(x.lower())).ratio(), default='')
                names.setdefault(f"{now[n]['lang']} {x}", {}).setdefault(got, []).append(n)
    write(TAKES / 'check.json', {'odd': odd, 'names': names})
    print(f'{len(have)} of {len(now)} lines made, {len(odd)} to look at')
    for n, why in odd.items():
        print(f'  {n}: ' + '; '.join(why))
    for x, forms in sorted(names.items()):
        print(f'{x}: ' + ', '.join(f'{w} {len(l)}' for w, l in sorted(forms.items(), key=lambda f: -len(f[1]))))


TAKES.mkdir(exist_ok=True)
if sys.argv[2:3] == ['check']:
    check()
elif sys.argv[2:3] == ['retake']:
    retake(sys.argv[3:])
elif sys.argv[2:3] == ['lines']:
    lines(sys.argv[3:] or [''])
else:
    audition()
