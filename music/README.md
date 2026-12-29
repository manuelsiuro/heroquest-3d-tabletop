# Music, made with Stable Audio 3 in ComfyUI

The background music is generated on your own machine by **Stable Audio 3 Medium** running in
**ComfyUI Desktop**, then cut into seamless loops. The style is dark medieval folk: flutes, lutes,
hurdy-gurdy, vielle, harp and frame drums. It was picked by ear from three samples of the gatehouse
theme (dark orchestral, medieval folk, piano and cello). In a quest the music plays over the game's
own synth background, kept very low, and the tide, collapse and combat layers still follow the game.

| File | What it is |
|---|---|
| `prompts.json` | the source of truth: model, sampler settings, seeds, and one prompt per track |
| `generate.py` | sends each prompt to ComfyUI and saves the takes to `takes/<id>-<seed>.flac` (not in git) |
| `loop.py` | turns a take into a seamless loop: `../public/music/<name>.ogg` and `loops.json` |
| `analyze.py` | measures takes: length, loudness, darkness, key, tempo, dropouts |
| `../dev/music.html` | the listening page (Music loops in the dev dashboard, `/dev/` on `npm run dev`): every loop with its prompt, a seam check, and "Use this one" to choose a take per setting |

## Making the music

1. Start ComfyUI Desktop with the **Stable Audio 3.0 Medium Base** models installed (Template
   Library → "Stable Audio 3.0 Medium Base" downloads them):
   `checkpoints/stable_audio_3_medium_base.safetensors` and `text_encoders/t5gemma_b_b_ul2.safetensors`.
2. `python3 music/generate.py` makes every missing take: the seed pinned in a track's `takes`, or
   the three default seeds for a track with none (about two minutes per 95-second take on an
   Apple-silicon Mac). `python3 music/generate.py forge throne` makes only
   those. It talks to `http://127.0.0.1:8188`; set `COMFY=http://host:port` for another address.
3. `python3 music/loop.py forge-202 music/takes/forge-202.flac` makes a loop to audition;
   `python3 music/loop.py --check forge-202` measures its seam.
4. Listen on `/dev/music.html` (or Music loops in the dev dashboard), pick a take per track, then make the shipped loop under the track's
   own name: `python3 music/loop.py forge music/takes/forge-202.flac`, and pin the take in
   `prompts.json` (`"takes": [202]`) so it is clear which seed is in the game. "Use this one" on the
   page collects the choices into one line to copy. To try a track again, change its prompt or remove
   its `takes` pin (or list new seeds there) and run step 2 for that track.
   Takes kept for later listening can wait in `music/takes/loops/` with a `loops.json` of their own (not in git,
   never shipped): the page shows them beside the shipped ones.
5. Before a release, delete the audition loops (`public/music/<id>-<seed>.ogg`) and their entries in
   `public/music/loops.json`: everything in `public/music` ships and is saved for offline play. A
   test (`tests/music.test.ts`) fails while any are left, or while a setting has no loop.

Needs `ffmpeg` (with libopus) and Python 3 with numpy.

The model is released under the Stability AI Community License; read its terms before any
commercial use of the game.

## How a loop is made (`loop.py`)

- **Trim.** Stable Audio leaves a few seconds of silence at the end of a take; the loop ends before it.
- **Find the loop point.** The loop starts half a second after the music reaches its usual level
  (at least one second in), so a take that opens quietly does not bring that silence back on every
  pass. Its end is the moment whose next four
  seconds sound most like the four seconds after the start (spectral shape and level), preferring
  long loops: generated music repeats its phrases, so this usually lands on a phrase start.
- **Line up and crossfade.** The end slides a few milliseconds to line the waveforms up, then the
  first two seconds of the loop are crossfaded with what followed the end in the take. On repeat,
  the sample after the loop's last one is exactly what came next in the take: no click.
- **Loudness.** Every loop is normalised to -18 LUFS. Peaks are limited to stay under -1 dBFS (`limited`), so that
  a few drum strokes do not keep a whole track quiet.
- **Encode.** Ogg Opus at 96 kbps, with a quarter-second wrap-around pad on each side: Opus smears
  the first and last frames of a file, so the game loops only the inner part (`loopStart` and
  `loopEnd` of a Web Audio buffer source), whose edges were coded with their real neighbours.
  `public/music/loops.json` gives, per loop, where it starts in the file (`lead`) and its exact
  length (`samples`, at 48 kHz), with the take, seed and prompt it came from.

## Making a track by hand in ComfyUI Desktop

Open the template **Stable Audio 3.0 Medium Base**, paste a prompt below into `user_input`, set
`duration` to 95, **turn `use_reprompt` off** (the prompts are already written out in full; the Qwen
rewrite would change them), set the seed, and run. The file lands in ComfyUI's `output/audio` folder;
copy it to `music/takes/<id>-<seed>.flac` (or `.mp3`) and make the loop as above.
Sampler settings used by `generate.py` (the template's own): 50 steps, CFG 7, sampler `lcm`, scheduler `simple`.

Writing a prompt: name the style first, then the lead instrument and what its melody does, the
supporting instruments, the key, the tempo, the mood and the place. End with
`instrumental, no vocals, steady throughout, no intro, no ending, no fade`: without it, takes tend to
fade in and out, which makes poor loops.

## Prompts

These are copied from `prompts.json` (the file `generate.py` reads); if they differ, `prompts.json` wins.
Those marked *provisional* (the four newer lands' maps and grounds) have a take pinned that nobody has chosen by ear yet: listen on
`/dev/music.html`, choose, and take the word away.

### Title screen and campaign map (`title`)

In the game: seed 101, looping every 58 s (`public/music/title.ogg`)

```text
Dark medieval folk ambient, the main theme of a dark fantasy adventure, a noble sorrowful melody on a wooden flute and a bowed vielle, a gently plucked lute, a droning hurdy-gurdy, a soft frame drum like a slow heartbeat, D dorian, 70 BPM, an old heroic ballad, brave and haunting, torchlight before a long journey, instrumental, no vocals, steady throughout, no intro, no ending, no fade.
```

### Ruined gatehouse (The Ashgate) (`gate`)

In the game: seed 202, looping every 88 s (`public/music/gate.ogg`)

```text
Dark medieval folk ambient, a sorrowful melody on a wooden flute over a gently plucked lute, a droning hurdy-gurdy, a soft frame drum like a slow heartbeat, D dorian, 72 BPM, an old ballad, lonely and haunting, a ruined castle at night, instrumental, no vocals, steady throughout, no intro, no ending, no fade.
```

### Candle-lit catacombs (`catacomb`)

In the game: seed 303, looping every 68 s (`public/music/catacomb.ogg`)

```text
Dark medieval folk ambient, a hushed lament on a soft recorder over a slowly plucked lute, a low bowed vielle drone, small bells ringing far away, C minor, 60 BPM, a song for the dead, eerie and quiet, candle-lit catacombs, instrumental, no drums, no vocals, steady throughout, no intro, no ending, no fade.
```

### Prison mine (`mine`)

In the game: seed 303, looping every 73 s (`public/music/mine.ogg`)

```text
Dark medieval folk ambient, a weary work-song melody on a low wooden flute, a strummed cittern, a heavy droning hurdy-gurdy, a slow hand drum and the clink of iron on rock on the beat, E flat minor, 66 BPM, tired and grim, an old prison mine deep underground, instrumental, no vocals, steady throughout, no intro, no ending, no fade.
```

### Ember forge (`forge`)

In the game: seed 101, looping every 82 s (`public/music/forge.ogg`)

```text
Dark medieval folk ambient, a fierce slow melody on a shawm, a pounding frame drum with a ringing anvil strike on the beat, a growling hurdy-gurdy drone, a plucked lute, C sharp minor, 76 BPM, hot, proud and menacing, a great ember forge under the mountain, instrumental, no vocals, steady throughout, no intro, no ending, no fade.
```

### Flooded archive (`flooded`)

In the game: seed 101, looping every 64 s (`public/music/flooded.ogg`)

```text
Dark medieval folk ambient, a gentle melancholy melody on a harp and a bowed psaltery, a soft tin whistle answering, a low drone, E dorian, 62 BPM, damp, sad and dreamy, a flooded archive of old books, instrumental, no drums, no vocals, steady throughout, no intro, no ending, no fade.
```

### Black-marble throne room (final quest) (`throne`)

In the game: seed 101, looping every 81 s (`public/music/throne.ogg`)

```text
Dark medieval folk ambient, a solemn regal melody on a nyckelharpa and a low recorder, a slow processional frame drum, a deep bagpipe drone, B minor, 56 BPM, the court of a dead king, menacing and grand, the final hall, instrumental, no vocals, steady throughout, no intro, no ending, no fade.
```

### Open churchyard at night (`graveyard`)

In the game: seed 101, looping every 45 s (`public/music/graveyard.ogg`)

```text
Dark medieval folk ambient, a lonely melody on a wooden flute, a slowly plucked lute, a single church bell tolling far away, a thin vielle drone, C sharp minor, 58 BPM, a churchyard at night, mournful and uneasy, instrumental, no drums, no vocals, steady throughout, no intro, no ending, no fade.
```

### Vast natural caves (`cavern`)

In the game: seed 202, looping every 80 s (`public/music/cavern.ogg`)

```text
Dark medieval folk ambient, a wandering melody on a low wooden flute with a long echo, a slowly plucked harp, a deep hurdy-gurdy drone, a soft hand drum, B flat minor, 60 BPM, a vast cave, mysterious and wide, instrumental, no vocals, steady throughout, no intro, no ending, no fade.
```

### Drowned quarter (`sunken`)

In the game: seed 101, looping every 61 s (`public/music/sunken.ogg`)

```text
Dark medieval folk ambient, a swaying sad melody on a rebec and a recorder, a plucked cittern rocking like slow waves, a soft drone, muffled bells far away, E flat minor, 64 BPM, a slow sea song for a drowned town, cold and sorrowful, instrumental, no vocals, steady throughout, no intro, no ending, no fade.
```

### Vast ruined hall (`ruin`)

In the game: seed 303, looping every 53 s (`public/music/ruin.ogg`)

```text
Dark medieval folk ambient, a wide slow melody on a distant bagpipe chanter and a low flute, a plucked lute, a deep drone, a sparse frame drum, B flat dorian, 58 BPM, a vast fallen hall, desolate and epic, instrumental, no vocals, steady throughout, no intro, no ending, no fade.
```

### The map of Harrow Vale and Varnhold (`vale`)

In the game: seed 202, looping every 80 s (`public/music/vale.ogg`)

```text
Dark medieval folk ambient, a hopeful wandering travel melody on a wooden flute and a bowed vielle, a strummed cittern keeping a walking pace, a soft frame drum, a light hurdy-gurdy drone, G dorian, 84 BPM, an old road song, wide open hills under a big sky, brave and a little sad, instrumental, no vocals, steady throughout, no intro, no ending, no fade.
```

### Alderwick and Lastlight (`village`)

In the game: seed 303, looping every 45 s (`public/music/village.ogg`)

```text
Medieval folk ambient, a warm gentle melody on a recorder over a plucked lute, a soft fiddle answering, a quiet hand drum, G mixolydian, 80 BPM, evening in a small thatched village, hearth smoke and lantern light, homely with a shadow of worry, instrumental, no vocals, steady throughout, no intro, no ending, no fade.
```

### Woods and forest roads (`forest`)

In the game: seed 101, looping every 61 s (`public/music/forest.ogg`)

```text
Dark medieval folk ambient, a watchful winding melody on a low wooden flute, a plucked harp, a bowed psaltery shimmering behind, a soft hand drum, F dorian, 68 BPM, an old spruce wood at dusk, mysterious and uneasy, something follows between the trees, instrumental, no vocals, steady throughout, no intro, no ending, no fade.
```

### The Harrow Pass and the Crown (`peaks`)

In the game: seed 303, looping every 60 s (`public/music/peaks.ogg`)

```text
Dark medieval folk ambient, a high lonely melody on a tin whistle over a deep bagpipe drone, a slow bowed vielle, a heavy frame drum far away, D dorian, 60 BPM, a snowy mountain pass, cold wind, vast and proud, instrumental, no vocals, steady throughout, no intro, no ending, no fade.
```

### The dead streets of Varnhold (`streets`)

In the game: seed 303, looping every 64 s (`public/music/streets.ogg`)

```text
Dark medieval folk ambient, a broken mournful melody on a nyckelharpa, a sparsely plucked lute, a muffled bell far away, a low hurdy-gurdy drone, a slow frame drum like footsteps, C minor, 62 BPM, empty streets of a ruined city, haunted and tense, instrumental, no vocals, steady throughout, no intro, no ending, no fade.
```

### The map of the Wrack Coast (`coastmap`)

In the game: seed 101, looping every 88 s (`public/music/coastmap.ogg`), provisional

```text
Dark medieval folk ambient, a brave rolling sea ballad melody on a wooden concertina and a bowed fiddle, a strummed cittern rocking like a boat, a soft frame drum, a low drone, D dorian, 78 BPM, an old harbour song about ships that never came home, wind and wide grey water, instrumental, no vocals, steady throughout, no intro, no ending, no fade.
```

### The map of the Amber Waste (`dunesmap`)

In the game: seed 202, looping every 70 s (`public/music/dunesmap.ogg`), provisional

```text
Dark folk ambient, a long winding travel melody on a breathy reed pipe and a bowed vielle, a plucked long-necked lute in a steady walking pattern, soft hand drums and small finger bells, a warm drone, E phrygian, 80 BPM, a caravan under a sun that does not set, golden, wide and thirsty, instrumental, no vocals, steady throughout, no intro, no ending, no fade.
```

### The map of the White Marches (`rimemap`)

In the game: seed 303, looping every 82 s (`public/music/rimemap.ogg`), provisional

```text
Dark medieval folk ambient, a noble cold melody on a bowed lyre and a low wooden flute, a plucked harp like falling snow, a deep slow frame drum, a horn drone far away, A minor, 66 BPM, a long winter road between dying hearths, vast, white and stubborn, instrumental, no vocals, steady throughout, no intro, no ending, no fade.
```

### The map of the Greendeep (`deepmap`)

In the game: seed 101, looping every 71 s (`public/music/deepmap.ogg`), provisional

```text
Dark folk ambient, a dreamy circling melody on a wooden ocarina and a plucked harp, a kalimba like dripping water, a bowed psaltery shimmering behind, soft hand drums on hollow wood, F lydian, 74 BPM, a forest of giant trees that remembers, green, old and full of wonder, instrumental, no vocals, steady throughout, no intro, no ending, no fade.
```

### Beaches and tide pools of the Wrack Coast (`shore`)

In the game: seed 202, looping every 70 s (`public/music/shore.ogg`), provisional

```text
Dark medieval folk ambient, a lonely swaying melody on a tin whistle, a concertina breathing slowly behind it, a sparsely plucked cittern, a soft drone, G dorian, 64 BPM, a beach at ebb with the ribs of a wreck, salt wind, uneasy and sad, instrumental, no vocals, steady throughout, no intro, no ending, no fade.
```

### Black rocks and surf (`skerries`)

In the game: seed 303, looping every 66 s (`public/music/skerries.ogg`), provisional

```text
Dark medieval folk ambient, a tense low melody on a bowed rebec, a deep frame drum like waves striking rock, a muffled bell under water, a growling hurdy-gurdy drone, C minor, 70 BPM, black rocks in the surf at night, dangerous and cold, instrumental, no vocals, steady throughout, no intro, no ending, no fade.
```

### Open sand of the Amber Waste (`dunes`)

In the game: seed 202, looping every 87 s (`public/music/dunes.ogg`), provisional

```text
Dark folk ambient, a slow sinuous melody on a low reed pipe, a plucked long-necked lute, a dry frame drum, a shimmering high drone like heat, D phrygian, 66 BPM, endless dunes at noon, bright, empty and dangerous, instrumental, no vocals, steady throughout, no intro, no ending, no fade.
```

### Red canyons (`canyon`)

In the game: seed 202, looping every 82 s (`public/music/canyon.ogg`), provisional

```text
Dark folk ambient, an echoing melody on a wooden flute between rock walls, a deep plucked lute, slow hand drums, a low bowed drone, G minor, 62 BPM, a narrow red canyon, watched from above, tense and ancient, instrumental, no vocals, steady throughout, no intro, no ending, no fade.
```

### Snowfields and bent pines (`tundra`)

In the game: seed 303, looping every 85 s (`public/music/tundra.ogg`), provisional

```text
Dark medieval folk ambient, a thin sorrowful melody on a bone whistle, a slowly plucked harp, a bowed lyre drone, a sparse frame drum like footsteps in snow, E minor, 58 BPM, a snowfield under a low sun, lonely and hard, instrumental, no vocals, steady throughout, no intro, no ending, no fade.
```

### Blue ice (`glacier`)

In the game: seed 404, looping every 80 s (`public/music/glacier.ogg`), provisional

```text
Dark medieval folk ambient, a slow clear melody on a tin whistle over a plucked harp that repeats a simple pattern, small glass bells, a high bowed psaltery shimmering, no drums, B minor, 60 BPM, inside blue ice where people lie asleep, beautiful, still and sad, instrumental, no vocals, steady throughout, no intro, no ending, no fade.
```

### Roots and giant trees (`greendeep`)

In the game: seed 101, looping every 72 s (`public/music/greendeep.ogg`), provisional

```text
Dark medieval folk ambient, a curious winding melody on a wooden recorder over a plucked lute, a harp answering, a light wooden hand drum, a soft vielle drone, G dorian, 72 BPM, between the roots of giant trees, green light, mysterious and alive, instrumental, no vocals, steady throughout, no intro, no ending, no fade.
```

### Black water and glowing fungi (`mire`)

In the game: seed 404, looping every 80 s (`public/music/mire.ogg`), provisional

```text
Dark medieval folk ambient, an eerie slow melody on a wooden recorder, a plucked psaltery like drops falling in still water, a bowed vielle shimmering behind, a sparse hand drum, F minor, 62 BPM, black water and glowing mushrooms at night, dreamlike and uneasy, instrumental, no vocals, steady throughout, no intro, no ending, no fade.
```

### Combat layer (plays over any setting) (`combat`)

In the game: seed 101, looping every 80 s (`public/music/combat.ogg`)

```text
Medieval battle percussion, deep war frame drums and a large davul, a tambourine, wooden sticks, a driving steady rhythm, 96 BPM, urgent and fierce, percussion only, no melody, no drone, no vocals, steady throughout, no intro, no ending, no fade.
```
