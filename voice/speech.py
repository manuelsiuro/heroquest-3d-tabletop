"""What voice/generate.py is made of: the models (one in memory at a time), the sound, the check by ear."""
import difflib, gc, re, subprocess, unicodedata
from contextlib import contextmanager
from pathlib import Path

import mlx.core as mx
import numpy as np

HERE = Path(__file__).resolve().parent
TAKES = HERE / 'takes'
LANG = {'en': 'english', 'fr': 'french'}
RATE = 24000
PAUSE = 0.45  # between two paragraphs
# the models are large and the machine is shared: freed memory goes back at once
mx.set_cache_limit(256 * 1024 * 1024)

NAMES = ('Varnhold Alderwick Ashgate Lastlight Harrow Thornwood Bellfield Aldith Ralf Crane Hanne Stave Cobb Wat Ashdown Perrin Sorley Tam Oakes '
         'Pell Oversleeve Wendle Odo Wren Quill Ashby Greymuzzle Dorgan Hidewhip Isolde Scorchsilk Aldous Greatcoat Balgrun Runeshoulder Gulliver Croak '
         'Gorgath Nib Dolorath Harl Joss Dunstan Pip Farrow Corwen Corbin Hale Cendre Dernière-Lueur Museau-Gris Longues-manches '
         'Kaela Brannoc Sylwen Maelis Merrow Linnet Berin Marn Dray Corrie '
         'Abel Thole Juniper Wick Dorcas Reel Barnaby Knell Silas Punt Nan Strake Osbert Ballast Minnow Neve Plumb Jory Cullet Amity Dram Bram '
         'Yoke Caspar Longrein Aubrey Noke Ottoline Facet Anselm Stile Marta Hobb Jos Snell Hask Nibley Ivo Marl Tibb Runnel Nat Ottersby Elsbet '
         'Wray Maud Brack Fairlead Pim Garrow Kerf Nettie Sallow Tully Wilmet Combe Isaude Dabb Quince Medlar Liss Underbough Sousbranche '
         'Saltmere Lampfall Gullrest Sunfold Lanternhalt Hearthhold Farcamp Rootfast Highbough Greendeep Ysolt Osmerelda Vesper Tine Tolley Halfpenny Furrow Reddy '
         'Tib Tallow Quarrel Lintel Gristle Dolliver Tilda Sal Ephraim Crimp Ione Una Wil Odger Clos-Soleil Halte-Lanterne Grand-Âtre Loin-du-Feu '
         'Tiensracine Haute-Branche Vertprofond Cadran Liard Sillon Couenne Linteau').split()


@contextmanager
def model(path, kind='tts'):
    from mlx_audio.stt.utils import load as stt
    from mlx_audio.tts.utils import load as tts
    m = (stt if kind == 'stt' else tts)(path)
    try:
        yield m
    finally:
        del m
        gc.collect()
        mx.clear_cache()


# ---------------------------------------------------------------- sound

# words the model reads wrongly whatever the seed, spelt for it as they are said
SPELT = {'gît': 'gi', 'battant': 'battante', 'les m': 'les M', 'harengs': 'harans', 'bouts': 'bous', 'reliure': 'relyure'}


def spoken(text):
    """What is read aloud: typographic marks the model may trip on, made plain."""
    text = re.sub('[“”«»]', '', text.replace('’', "'"))
    for word, as_said in SPELT.items():
        text = re.sub(rf'\b{word}\b', as_said, text)
    return re.sub(r'\s+', ' ', text).strip()


def audio(gen):
    """What was said (a short silence when the model says nothing: the check then finds the words missing)."""
    parts = [np.asarray(r.audio, np.float32).reshape(-1) for r in gen]
    return np.concatenate(parts) if parts else np.zeros(RATE // 2, np.float32)


def quiet_runs(a, least, floor=0.008):
    """The silences of at least `least` seconds: (start, end) in samples."""
    n = RATE // 100
    level = np.sqrt(np.mean(a[:len(a) // n * n].reshape(-1, n) ** 2, axis=1))
    runs, start = [], None
    for i, q in enumerate([*(level < floor), False]):
        if q and start is None:
            start = i
        elif not q and start is not None:
            if (i - start) * n / RATE >= least:
                runs.append((start * n, i * n))
            start = None
    return runs


def trim(a, pad=0.06, floor=0.01):
    loud = np.flatnonzero(np.abs(a) > floor)
    p = int(pad * RATE)
    return a[max(0, loud[0] - p):loud[-1] + 2 * p] if len(loud) else a


def slow(a, count, most):
    """At most `most` words a minute: longer breaths first (0.35 s more each), then a slightly slower tempo."""
    want = count / most * 60 * RATE
    if len(a) >= want:
        return a
    inner = [r for r in quiet_runs(a, 0.12) if r[0] > RATE // 4 and r[1] < len(a) - RATE // 4]
    if inner:
        each = min(0.35 * RATE, (want - len(a)) / len(inner))
        for s, e in reversed(inner):
            mid = (s + e) // 2
            a = np.concatenate([a[:mid], np.zeros(int(each), np.float32), a[mid:]])
    tempo = max(0.86, len(a) / want)
    if tempo > 0.99:
        return a
    raw = subprocess.run(['ffmpeg', '-v', 'error', '-f', 'f32le', '-ar', str(RATE), '-ac', '1', '-i', '-', '-af', f'rubberband=tempo={tempo:.3f}:formant=preserved', '-f', 'f32le', '-'], input=a.astype(np.float32).tobytes(), capture_output=True, check=True).stdout
    return np.frombuffer(raw, np.float32)


def breathe(a, most=1.2):
    """No silence longer than `most` seconds: a line does not stop halfway."""
    for s, e in reversed(quiet_runs(a, most)):
        cut, mid = (e - s) - int(most * RATE), (s + e) // 2
        a = np.concatenate([a[:mid - cut // 2], a[mid + cut - cut // 2:]])
    return a


def encode(a, dst):
    """Level to -18 LUFS (a limiter holds the odd peak at -2 dB), then Opus 32 kbps mono."""
    src = ['-f', 'f32le', '-ar', str(RATE), '-ac', '1', '-i', '-']
    raw = a.astype(np.float32).tobytes()
    log = subprocess.run(['ffmpeg', '-hide_banner', '-nostats', *src, '-af', 'ebur128', '-f', 'null', '-'], input=raw, capture_output=True, check=True).stderr.decode()
    loud = float(re.search(r'I:\s+(-?[\d.]+) LUFS', log[log.rindex('Summary:'):])[1])
    gain = -18 - loud if loud > -60 else 0
    dst.parent.mkdir(parents=True, exist_ok=True)
    subprocess.run(['ffmpeg', '-v', 'error', '-y', *src, '-af', f'volume={gain:.2f}dB,aresample=96000,alimiter=limit=-2dB:level=false:attack=2:release=60', '-ac', '1', '-ar', '48000', '-c:a', 'libopus', '-b:a', '32k', '-application', 'voip', '-map_metadata', '-1', dst], input=raw, check=True)


def pcm(path, rate):
    raw = subprocess.run(['ffmpeg', '-v', 'error', '-i', path, '-f', 'f32le', '-ac', '1', '-ar', str(rate), '-'], capture_output=True, check=True).stdout
    return np.frombuffer(raw, np.float32)


def pitch(a, rate=RATE):
    """Median pitch in Hz over the voiced frames (autocorrelation)."""
    out, n = [], int(rate * 0.128)
    for i in range(0, len(a) - n, rate // 50):
        f = a[i:i + n] - a[i:i + n].mean()
        if np.sqrt((f ** 2).mean()) < 0.02:
            continue
        ac = np.fft.irfft(np.abs(np.fft.rfft(f * np.hanning(n), 2 * n)) ** 2)
        lo, hi = rate // 400, rate // 55
        k = lo + int(ac[lo:hi].argmax())
        if ac[k] > 0.45 * ac[0]:
            out.append(rate / k)
    return round(float(np.median(out))) if out else 0


def measure(path, text):
    a = pcm(path, 48000)
    log = subprocess.run(['ffmpeg', '-hide_banner', '-nostats', '-i', path, '-af', 'ebur128=peak=true', '-f', 'null', '-'], capture_output=True, text=True).stderr
    tail = log[log.rindex('Summary:'):]
    b = pcm(path, RATE)
    gaps = [(e - s) / RATE for s, e in quiet_runs(b, 0.2)]
    secs = len(a) / 48000
    return {
        'seconds': round(secs, 2),
        'lufs': float(re.search(r'I:\s+(-?[\d.]+) LUFS', tail)[1]),
        'peak': float(re.search(r'Peak:\s+(-?(?:[\d.]+|inf)) dBFS', tail)[1]),
        'clipped': int((np.abs(a) >= 0.999).sum()),
        'longest': round(max(gaps, default=0), 2),
        # trim() leaves a little quiet after the last sound: a voice still loud here was cut short
        'tail': round(float(np.sqrt(np.mean(b[-RATE // 25:] ** 2))), 3),
        'pitch': pitch(b),
        'wpm': round(len(words(text)) / secs * 60),
    }


# ---------------------------------------------------------------- the check by ear

def words(s):
    s = unicodedata.normalize('NFKC', s.lower()).replace('’', "'").replace('œ', 'oe')
    return re.sub(r'[^\w]+', ' ', s).split()


def plain(s):
    return ''.join(c for c in unicodedata.normalize('NFD', s) if not unicodedata.combining(c))


def sounds(ws, lang):
    """A rough key for how words sound, to forgive a homophone (ces / ses, prends / prend, kneel / Neil)."""
    out = []
    for w in ws:
        w = unicodedata.normalize('NFC', w)
        if lang == 'fr':
            for a, b in (('ç', 's'), ('ph', 'f'), ('qu', 'k'), ('eau', 'o'), ('au', 'o')):
                w = w.replace(a, b)
            w = {'est': 'è', 'et': 'è', 'ait': 'è', 'haie': 'è'}.get(w, re.sub('(er|ez|ées?|és)$', 'é', w))
            w = re.sub('c(?=[eiyéè])', 's', w)
            w = re.sub('(ent|es|e|s|t|d|x|z|p)+$', '', w) or w.rstrip('s')
            w = re.sub('(?<=[rt])e(?=[rt])', '', w)  # charretier, monterai: that e is not said
            w = re.sub('(ai|ei|é|è|ê)', 'e', w)
            w = plain(re.sub('e[nm](?=[^aeiouyn]|$)', 'an', w)).replace('h', '')
        else:
            w = {'veil': 'vale', 'ore': 'or', 'steal': 'steel', 'knew': 'new', 'torque': 'torc', 'smolder': 'smoulder', 'draft': 'draught', 'weighed': 'wade', 'to': 'two', 'too': 'two', 'suns': 'sons', 'scool': 'school'}.get(w, re.sub('ou(?=r(s|ed)?$)', 'o', re.sub('^kn', 'n', w)))
            w = re.sub('(ei|ee|ea|ie)', 'i', plain(w))
            w = re.sub('e$', '', w)
        out.append(re.sub(r'(.)\1', r'\1', w))
    return ''.join(out)


NUMBERS = {'en': {'11': 'eleven', '9': 'nine', '8': 'eight', '3': 'three', '4': 'four', '2': 'two', '31': 'thirtyone', '412': 'fourhundredandtwelve', '40': 'forty',
                  '14': 'fourteen', '23': 'twentythree', '30': 'thirty', '45': 'fortyfive', '50': 'fifty', '70': 'seventy',
                  '19': 'nineteen', '20': 'twenty', '22': 'twentytwo', '39': 'thirtynine', '60': 'sixty', '312': 'threehundredandtwelve', '400': 'fourhundred', 'mr': 'mister'},
           'fr': {'11': 'onze', '9': 'neuf', '8': 'huit', '3': 'trois', '4': 'quatre', '2': 'deux', '31': 'trenteetun', '412': 'quatrecentdouze',
                  '14': 'quatorze', '40': 'quarante', '23': 'vingttrois', '30': 'trente', '45': 'quarantecinq', '50': 'cinquante', '70': 'soixantedix',
                  '10': 'dix', '19': 'dixneuf', '20': 'vingt', '22': 'vingtdeux', '39': 'trenteneuf', '76': 'soixanteseize', '90': 'quatrevingtdix', '312': 'troiscentdouze', '400': 'quatrecents'}}


# pairs that sound alike, or so nearly that the listener cannot tell (« c’est en supplément »)
SAME = {('papiers', 'papier'), ('en', 'un'), ('l essieu', 'les cieux'), ('l essieu grince', 'les cieux grincent'),
        ('ns', 'ends'), ('am', 'm'), ('are', 're'), ('', 's'), ('practise', 'practice'), ('practising', 'practicing'), ('favourite', 'favorite'), ('flour', 'flower'),
        ('aunt', 'ant'), ('mam', 'ma am'), ('boughs', 'bows'),
        ('leurs papiers', 'leur papier'), ('cent', 'sans'), ('comptes', 'contes'), ('trois cent douze cols', 'troiscentdouze colle'), ('cuiller', 'cuillère'),
        ('pin', 'pain'), ('pins', 'pains'), ('harengs', 'harans'), ('assoira', 'asseiera'),
        # (a hum is not a word: the listener leaves it out)
        ('hm hm hm', ''), ('mmm', ''), ('mmm', 'hum'), ('faim', 'fin'), ('dix par an dix', 'dix parents dix'), ('aux fers', 'au fer'), ('paraît', 'parait'), ('chant', 'champ'), ('poêles', 'poils')}


def misheard(text, heard, lang):
    """The words that came back different, as [said, heard], less what only spelling or an invented name explains."""
    a, b = words(text), [NUMBERS[lang].get(w, w) for w in words(heard)]
    names = [plain(n.lower()) for n in NAMES]
    out = []
    for op, i, j, k, l in difflib.SequenceMatcher(None, a, b, autojunk=False).get_opcodes():
        if op == 'equal':
            continue
        said, got = a[i:j], b[k:l]
        # « son ombre » is said as « son nombre »
        if lang == 'fr' and len(said) == len(got) and all(g == w or (g[0] in 'nzt' and g[1:] == w) for w, g in zip(said, got)):
            continue
        if (' '.join(said), ' '.join(got)) in SAME or ''.join(said) == ''.join(got) or sounds(said, lang) == sounds(got, lang):
            continue
        named = any(p in n for w in said for p in [plain(w)] for n in names if len(p) > 2)
        if named and difflib.SequenceMatcher(None, plain(''.join(said)), plain(''.join(got))).ratio() >= 0.5:
            continue
        out.append([' '.join(said), ' '.join(got)])
    return out


def long(slip):
    """More than a word or two: a part of the line is missing, or something else was said."""
    return max(len(words(s)) for s in slip) > 5


def named(text):
    """The invented names in a line: the listener is told only these, for its hint has room for few."""
    return [n for n in NAMES if re.search(rf'\b{n}\b', text)]


def listen(ear, path, lang, told=(), text=''):
    """What is heard. Told the names, the listener may leave out a whole sentence of `text`: it then listens again without them."""
    heard = ear.generate(str(path), language=lang, temperature=0.0, initial_prompt=', '.join(told) or None).text.strip()
    if told and any(long(slip) for slip in misheard(text, heard, lang)):
        return listen(ear, path, lang)
    return heard
