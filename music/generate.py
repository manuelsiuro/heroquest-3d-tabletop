#!/usr/bin/env python3
"""Generate the music takes with a local ComfyUI running Stable Audio 3 Medium Base.

    python3 music/generate.py                 # every track, every take that is missing
    python3 music/generate.py gate forge      # only these tracks
    COMFY=http://127.0.0.1:8000 python3 music/generate.py   # another port

Prompts, seeds and sampler settings come from music/prompts.json. Takes are written
to music/takes/<id>-<seed>.flac (not committed) and skipped when already there, so
an interrupted run picks up where it stopped. The graph is the one of ComfyUI's
"Stable Audio 3.0 Medium Base" template, without the Qwen prompt rewrite: our
prompts are already written out in full.
"""
import json, os, sys, time, urllib.error, urllib.parse, urllib.request, uuid

HERE = os.path.dirname(os.path.abspath(__file__))
HOST = os.environ.get('COMFY', 'http://127.0.0.1:8188').rstrip('/')
TAKES = os.path.join(HERE, 'takes')


def graph(cfg, prompt, seed, name):
    s = cfg['sampler']
    return {
        'ckpt': {'class_type': 'CheckpointLoaderSimple', 'inputs': {'ckpt_name': cfg['model']}},
        'enc': {'class_type': 'CLIPLoader', 'inputs': {'clip_name': cfg['encoder'], 'type': 'stable_audio', 'device': 'default'}},
        'pos': {'class_type': 'CLIPTextEncode', 'inputs': {'text': prompt, 'clip': ['enc', 0]}},
        'neg': {'class_type': 'CLIPTextEncode', 'inputs': {'text': '', 'clip': ['enc', 0]}},
        'lat': {'class_type': 'EmptyLatentAudio', 'inputs': {'seconds': float(cfg['seconds']), 'batch_size': 1}},
        'ks': {'class_type': 'KSampler', 'inputs': {
            'model': ['ckpt', 0], 'positive': ['pos', 0], 'negative': ['neg', 0], 'latent_image': ['lat', 0],
            'seed': seed, 'steps': s['steps'], 'cfg': float(s['cfg']), 'sampler_name': s['sampler'], 'scheduler': s['scheduler'], 'denoise': 1.0}},
        'dec': {'class_type': 'VAEDecodeAudio', 'inputs': {'samples': ['ks', 0], 'vae': ['ckpt', 2]}},
        'save': {'class_type': 'SaveAudio', 'inputs': {'audio': ['dec', 0], 'filename_prefix': 'ashen-vaults/' + name}},
    }


def call(path, body=None):
    req = urllib.request.Request(HOST + path, data=None if body is None else json.dumps(body).encode(), headers={'Content-Type': 'application/json'})
    return json.load(urllib.request.urlopen(req, timeout=30))


def run(cfg, prompt, seed, name, dst):
    try:
        pid = call('/prompt', {'prompt': graph(cfg, prompt, seed, name), 'client_id': str(uuid.uuid4())})['prompt_id']
    except urllib.error.HTTPError as e:
        sys.exit(f'ComfyUI refused the graph: {e.read().decode()[:2000]}')
    t0 = time.time()
    while True:
        time.sleep(3)
        h = call(f'/history/{pid}')
        if pid not in h:
            continue
        st = h[pid].get('status', {})
        if st.get('status_str') == 'error':
            sys.exit(f'{name}: ComfyUI error {json.dumps(st)[:2000]}')
        if st.get('completed'):
            break
    for node in h[pid]['outputs'].values():
        for a in node.get('audio', []):
            q = urllib.parse.urlencode({'filename': a['filename'], 'subfolder': a['subfolder'], 'type': a['type']})
            urllib.request.urlretrieve(f'{HOST}/view?{q}', dst + '.part')
            os.replace(dst + '.part', dst)
            return time.time() - t0
    sys.exit(f'{name}: no audio in the output')


def main():
    cfg = json.load(open(os.path.join(HERE, 'prompts.json')))
    only = set(sys.argv[1:])
    os.makedirs(TAKES, exist_ok=True)
    try:
        call('/system_stats')
    except Exception as e:
        sys.exit(f'No ComfyUI at {HOST} ({e}). Start ComfyUI Desktop, or set COMFY=http://host:port.')
    for t in cfg['tracks']:
        if only and t['id'] not in only:
            continue
        for seed in t.get('takes', cfg['takes']):  # a track can pin its chosen take
            name = f"{t['id']}-{seed}"
            dst = os.path.join(TAKES, name + '.flac')
            if os.path.exists(dst):
                print(f'{name}: already there')
                continue
            secs = run(cfg, t['prompt'], seed, name, dst)
            print(f'{name}: {secs:.0f}s', flush=True)


if __name__ == '__main__':
    main()
