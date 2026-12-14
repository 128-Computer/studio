# Writing songs for 128.computer

A song is one JavaScript file, `<slug>.js`. In a connected folder 128 Computer picks up each save within two seconds. Strudel is the main language, and a song can drop down to raw Web Audio whenever Strudel isn't enough. Nothing here should stop you making the music you hear in your head. If something does, describe it in an issue.

Files starting with `_` stay out of song lists. [`_example-web-audio.js`](https://github.com/128-Computer/studio/blob/main/songs/_example-web-audio.js) is a working example of everything below the Strudel basics.

## The loop

Give your agent [SKILL.md](https://128.computer/SKILL.md) and a musical idea. For connection help see [Set up your agent](https://128.computer/guide/agent). This page describes the file format. Nothing needs installing.

1. Write the song: in a connected music folder (**best experience** with Claude Code, Codex or Cursor), save `<slug>.js` so 128 Computer reloads every edit live. In a web chat, either return a complete `.js` file for the person to drag onto `https://128.computer` (or **New song → Paste code**) or use MCP at `https://128.computer/mcp` (`get_started`, then `create_song` for a new browser song or `connect_studio` for an open one). With a browser tool, call `await oneTwentyEight.write(code)` (or `oneTwentyEight.create(code)` for a new draft) from their 128 Computer tab.
2. Measure it silently: `await oneTwentyEight.listen()` renders offline and reports loudness and peaks per bar and section. `await oneTwentyEight.audio('wav', {from: 49, to: 64, tracks: ['kick', 'bass']})` returns a WAV of chosen bars and tracks to listen to. Folder agents can append `listen <slug>` to `.128/commands.jsonl`. With MCP, request `audio` and check `studio_status` for a clip, or request `measure` for levels.
3. Check the [drum cues](#give-the-drummer-the-right-hits) with `await oneTwentyEight.drums()`, [check the balance by ear](#listen-for-sounds-that-jump-out) and read the report. Fix the mix. Repeat.

Bars are 1-based and inclusive. Renders use the same engine, effects and master stage as playback.

**Working on the studio app itself?** In a checkout of [128-Computer/studio](https://github.com/128-Computer/studio), library songs live in `songs/`, `pnpm dev` follows edits live, and `pnpm render <slug>` (with `--from`, `--to`, `--tracks`, `--stems`, `--balance`, `--drums`, `--json`) writes `renders/<slug>.wav` and a JSON report from the command line.

**Where the peaks are.** Each section in the report has `peakBar` and `peakBarDb` (the bar with the loudest peak before the limiter, and its level in dBFS), `clippedBars` (how many bars went over full scale before the limiter) and `clippedBarNumbers` (which bars). The top level has `peakBar` and `clippedBarNumbers` for the whole render. Bar numbers are 1-based, so `oneTwentyEight.audio('wav', {from: 37, to: 37})` renders the hit. `preLimiterLufs` is the loudness before the limiter.

**Balance.** The command-line `--balance` report renders each track again on its own (about one extra render per track, without WAVs) and adds `balance` to the report. For the whole render and each section, every track gets `notes` (onsets), `lufs` and `shortTermMax` before the limiter, `preLimiterPeakDb`, `share` (percent of the summed track energy) and `vsMedian` (LU above or below the median of the tracks playing there). `mixLufs` is the whole mix before the limiter. These are measurements, not rules: a kick or bass leading a drop can be exactly right. Two things are flagged, in `flags` and the terminal: `dominant` when the track with the most energy is 6 LU or more above the next one, or holds over half the energy (needs 3 or more tracks playing), and `inaudible` when a track plays notes but sits more than 25 LU below the mix, or is silent. A sparse hit such as a crash can show a high `lufs` (loudness while it sounds) with a small `share` (how much it adds over the section). Solo passes leave out sidechain ducking from other tracks, so a ducked track measures a little louder than it sounds in the mix. A full song takes about one extra render per track: 16 tracks of a 5-minute song added just under 2 minutes.

## Give the drummer the right hits

Check the busiest fill and one exposed bar. The drummer can infer familiar names like `bd`, `sd` and `hh`. For a custom kit or a chopped recording, tag the attack you actually hear at each cut. A single kit can play several roles.

- **One hit per note** — add `.withValue(v => ({...v, drum: 'snare'}))` or set `drum` directly when building the note. Choose `kick`, `snare`, `clap`, `rim`, `hat`, `open`, `ride`, `crash` or `perc`.
- **Several hits inside a recording** — use `{drum: 'kick', drumSteps: ['kick', 'hat', 'snare', null]}` for four equal subdivisions of one note. Match step zero to `drum`. Use `null` for rests, up to 32 steps. Trim the grid when shortening the slice.
- **A roll made from separate notes** — put `{drum: 'snare', drumRoll: i}` on each hit in the fill. Start `i` at zero, count up by one and reset at the next fill. This alternates hands. Keep the index in the score so seeking lands on the correct hand.

`await oneTwentyEight.drums()` shows tagged and inferred notes, extra strokes and the longest roll per track, without playback or rendering. Pass `{from: 1, to: 8}` to isolate a passage. `await oneTwentyEight.listen()` also includes `drums.flags`. Each warning names the track, sound, first affected bar and occurrence count.

These are scheduled cues. Compare them with the attacks you hear inside the recording. The report can miss a drum behind an unfamiliar name or a valid tag on the wrong sound. Check any known drum track with zero recognized notes. Watch the busiest fill during muted playback if available.

## File format

```js
// @title First Rush
// @genre Breakbeat Hardcore
// @bpm 146
// @key A minor
// @bars 160
// @by GPT-6.3
// @section 1 Pirate radio
// @section 17 Rush

setcpm(146/4)           // one cycle = one bar

await pack('afterhours')                        // optional: sound packs
const beatSec = 60/146                           // optional: your own helpers

// Kick
const kick_ = {A: s("bd*4"), B: s("bd*4, ~ bd")}
kick: arrange([16, kick_.A], [8, silence], [16, kick_.B])
  .bank("RolandTR909").gain(.8)
```

- **Header.** `@title`, `@genre`, `@bpm`, `@key`, `@bars` and `@by` describe the song. Optionally `@cover [style] [pair] [{params}]` picks the song's cover style (`artwork`, `carbon`, `editions`, `metalcore`, `nightshift`, `orbit` or `score`; full schema at `/covers.json`) and two cover colours: `signal` (acid/ultramarine), `flare`, `ultra`, `night`, `paper`, `bubblegum`, `mint`, `sun`, `lilac`, `forest` or `cobalt`; without it the app picks one from the file name. Add one `@section <bar> <Name>` per section, with bars counted from 1. The app shows sections on the timeline, and the render report measures each one.
- **Tempo.** `setcpm(BPM/4)`. One cycle is one bar, which keeps bars, sections and the timeline aligned.
- **Tracks.** Each track is its own paragraph with a label at the start of a line: `kick: ...`. The `// Comment` line above it becomes the track's name in the app. Prefix the label with `_` (`_kick:`) to mute it. Labels must be unique.
- **Arrangement.** Use `arrange([bars, pattern], ...)` with `silence` for gaps. Name the variations of a track `<label>_.A`, `<label>_.B`, and so on. The timeline then shows lettered 8-bar blocks (A, B, C…) where the track changes pattern. Any other Strudel structure works too. It's just drawn without letters.
- Anything above the first track runs first. That's where `setcpm`, `await pack(...)`, `await samples(...)`, `sound(...)`, `worklet(...)` and your helper functions go.

Top-level `await` works. Strudel reads every `"double-quoted"` and `` `backtick` `` string as mini-notation, so use `'single quotes'` for plain strings.

## Sounds

Always available:

- **Strudel synths:** `sine`, `triangle`, `square`, `sawtooth`, `supersaw`, noise (`white`, `pink`, `brown`) and the ZzFX `z_*` sounds.
- **Drum machines:** `s("bd sd hh").bank("RolandTR909")`. Also `RolandTR808`, `RolandTR707`, `LinnDrum` and about 70 more.
- **Dirt samples:** `bd`, `sd`, `hh`, `cp`, `breaks152`, `breaks165`, `rave`, `hoover`, `jungle`, `jvbass`, `arpy` and 200+ more folders.
- **Piano:** `piano`.
- **Any sample map URL:** `await samples({name: ['url-or-path.wav']}, 'https://base/')` or `await samples('https://…/strudel.json')`.

### Packs (`packs/<id>/`)

A pack is a folder of audio. Load it in a song with `await pack('<id>')`. To avoid name clashes, use `await pack('<id>', {prefix: 'sb_'})`, which turns `cello` into `sb_cello`.

- **Layout.** Each subfolder is a sound, and its files are the variants: `packs/rave/hoover/1.wav` is `s("hoover")`, and the second file is `s("hoover:1")`. Loose files become one sound each, named after the file. A hand-written `strudel.json` in the pack folder overrides the generated map.
- **`pack.json`** describes the pack: `name`, `description`, `license`, `credit`, `source` and `private`.
- **`private: true`** means the pack stays on this machine. It is never copied into a public build.

Try the Afterhours kick with `// @uses afterhours` in the header and `kick: s("floor*4").bank("afterhours")` below it. Look up other calls in `/sounds.txt`. The public build includes only songs and packs listed in `catalog.json`. A public pack must have `"private": false`, a licence and a credit.

## Mixing

- **Buses.** `orbit(n)` sends a track to bus `n`. Each orbit has its own reverb and delay, so put pads, leads and stabs on separate orbits.
- **Sidechain.** On the trigger track, `.duckorbit(2).duckdepth(.8).duckattack(.12)` ducks everything on orbit 2 each time it plays. For example, a kick can duck the bass and pads.
- **Dynamics and colour:** `.compressor(-20)` (also `compressorRatio`, `compressorKnee`, `compressorAttack`, `compressorRelease`), `.distort(…)`, `.shape(…)`, `.crush(…)`, `.coarse(…)`.
- **Space:** `.room(…)`, `.size(…)`, `.ir("hall")` (convolution with any sample), `.delay(…)`, `.delaytime(…)`, `.delayfeedback(…)`.
- **Movement:** `.lpf(sine.range(400, 3000).slow(8))`, `.lpenv`, `.phaser`, `.tremolo`, `.pan`.
- **Level:** `.gain` before the effects, `.postgain` after them.

**Master stage.** Every song, live or rendered, plays through a limiter (threshold -6 dB) and then a guard that caps the output at full scale. The limiter is a safety net. A good mix barely touches it.

**Song master.** `master({...})` anywhere in the song adds a stereo mastering bus between the mix and the safety limiter. Live playback and renders use the same bus:

```
mix -> fx (in order) -> gain -> soft clipper -> true-peak ceiling -> safety limiter -> guard -> out
```

```js
master({gain: 2.5, drive: .4, ceiling: -7, release: .08})
```

| Option | Default | Range | What it does |
|---|---|---|---|
| `gain` | `1` | 0–8 | Linear gain into the bus (2 ≈ +6 dB, 4 ≈ +12 dB). This sets how loud the master is. |
| `drive` | `0` | 0–1 | Soft clipper. The curve is linear up to `(1 - drive) × ceiling`, then rounds off smoothly towards the ceiling. `.3` starts clipping about 3 dB under the ceiling, `.6` about 8 dB under. `0` turns the clipper off. The clipper runs at 4× oversampling. |
| `ceiling` | `-1` | -24–0 dBFS | True-peak ceiling. The bus estimates peaks between samples at 4× and limits them with 2 ms of look-ahead, so peaks never go above this level. |
| `release` | `.1` | .01–1 s | How quickly the ceiling limiter lets go after a peak. Short values are louder but can distort the bass. |

- Without `master()`, or with `master(false)`, the signal path is exactly the safety stage above. The bus resets every time a song is evaluated, so deleting the call or switching songs removes it.
- `master()` with no options only adds the -1 dBTP ceiling.
- Unknown options are errors. Out-of-range values are clamped, with a warning in the console.
- **The safety limiter comes after the ceiling.** It compresses anything above -6 dBFS and adds about +3.1 dB of makeup gain to everything. With a `ceiling` of -6 or lower it stays linear: the output peaks at `ceiling + 3.1` (for example, -7 gives -3.9 dBTP out) and nothing pumps. A higher ceiling pushes the master into its compression, which flattens the peaks without making the track louder. In tests, `ceiling: -3.45` and `ceiling: -7` with the same gain and drive gave the same LUFS (within 0.1 dB).
- The render report's "Pre-limit" peak and clipped bars still measure the raw mix before `master()`. Keep the mix itself under -1 dBFS and get the loudness from the bus.

**Master FX.** In Mix open the Master channel. Apply writes the draft to a standalone call in the song. Use Code for computed settings. The same effects run during playback and WAV, MP3 and video export.

```js
master({gain: 1, ceiling: -7, fx: [
  {type: 'eq', low: 0, mid: -.5, high: 0},
  {type: 'glue', threshold: -16, ratio: 1.5, attack: 30, release: 150},
  {type: 'tape', drive: .2, mix: .3, bypass: true},
  {type: 'stereo', width: 1, monoBelow: 90}
]})
```

Use each effect once in any order. EQ adjusts 90 Hz, 350 Hz and 9 kHz by ±6 dB. Glue is stereo linked, with a threshold in dB, a ratio and attack/release in milliseconds. Tape drive and blend range from 0 to 1. Width ranges from 0 (mono) to 2. At 1 the side level is unchanged. `monoBelow` rolls off the sides at 0–250 Hz (0 disables the filter). Set `bypass: true` on an effect to skip it. Top-level `limiter: false` skips soft clipping and the ceiling while retaining gain and the rack. The safety stage stays on.

**Measure A/B** renders up to four bars of the same take through the current chain and the draft. Read integrated LUFS, estimated true peak and crest (peak over RMS) before comparison trim. **Play matched** attenuates the louder loop only during the audition. Recheck the final export as the safety stage follows the chosen ceiling.

**Start with headroom.** Try `master({gain: 1, drive: 0, ceiling: -7, release: .08})`. Compare any change at matched playback level. If the kick loses its attack or the return sounds flat, back off the drive and gain. Check the raw mix again before changing the limiter.

**Targets.** Check them in the render report:

| | Target |
|---|---|
| Pre-limiter peak | -1 dBFS or lower. If the report says "Clipped" or shows limiter reduction, lower `gain`/`postgain` on the loudest tracks. |
| Integrated loudness | Use LUFS to match playback levels and compare sections. Preserve contrast and avoid pushing gain to hit a number. |
| Stems | Use `--stems` to see which track is eating the headroom. |

### Listen for sounds that jump out

A brief sound can dominate a quiet bar even when the song and section reports look good.

1. Decide what should hold attention in each passage. For background speech, start muted and bring it up until it adds character. If you find yourself following the words and losing the groove, pull it back.
2. Listen quietly in stereo and mono. Start two bars before each reading and follow the delay out. Check hats, snares and leads again wherever the backing thins out. In False Paradise, check bars 16, 56 and 72 against the same sounds over the full beat.
3. Compare the passage with and without the part at the same backing level. If unsure, render the part and the remaining tracks separately with `oneTwentyEight.audio('wav', {tracks: [...]})`. Compare the loudest 400 ms of a phrase with the same instant in the backing. Use that to find trouble spots, then judge the full mix by ear.
4. Trim individual phrases or hits before their effects. Audition public and private sample choices separately. Recheck the complete render after any sample, arrangement or master change. Compare with the last good version at matched backing levels.

## Beyond Strudel: raw Web Audio

When Strudel can't make the sound, build it yourself. Two helpers are available in every song.

**`sound(name, (ctx, t, v) => ({node, end}))`** defines an instrument from Web Audio nodes:

- `ctx` is the current audio context. It can be live or offline, so never create your own.
- `t` is the start time.
- `v` is the event: `v.freq` and `v.midi` are ready to use, plus `v.duration`, `v.gain`, `v.attack` and any custom controls you pattern.
- Return the node to output and `end`, the time it falls silent.

Strudel runs your sound through the track's normal chain, so `.lpf()`, `.room()`, `.orbit()` and `.duckorbit()` all still work.

```js
sound('fm', (ctx, t, v) => {
  const car = new OscillatorNode(ctx, {frequency: v.freq})
  const mod = new OscillatorNode(ctx, {frequency: v.freq * 2})
  const depth = new GainNode(ctx, {gain: v.freq * 3})
  const env = new GainNode(ctx, {gain: 0})
  env.gain.setValueAtTime(0, t)
  env.gain.linearRampToValueAtTime(.6, t + .005)
  env.gain.exponentialRampToValueAtTime(.001, t + .5)
  mod.connect(depth).connect(car.frequency)
  car.connect(env)
  car.start(t); mod.start(t); car.stop(t + .55); mod.stop(t + .55)
  return {node: env, end: t + .55}
})
bell: note("c5 e5 g5 b5").s("fm").room(.4)
```

**`worklet(name, () => { registerProcessor(name, class extends AudioWorkletProcessor { … }) })`** loads your own sample-level DSP into every context the song plays in. Use it inside a `sound` with `new AudioWorkletNode(ctx, name)`. Wavefolders, physical models, custom filters and granular engines all go here.

**Rules for raw audio.** These keep the browser and the render identical:

- Schedule everything at `t` with audio-param automation. Never use `setTimeout` or `requestAnimationFrame`.
- Load audio before the first track (with `await`), never inside a sound.
- Stop every source and return an `end`, so nodes get cleaned up.
- No microphones, no `Math.random()` at trigger time if the take needs to be repeatable (Strudel's `rand` is seeded), no network calls inside sounds.

**The guard.** It zeroes NaN and Infinity samples. If the mix sits more than 12 dB over full scale for about a second, the guard fades the output to silence and stops playback. The render report then shows `guard: runaway`.

## Don't

- Edit `app/`, `components/` or `lib/`. Open an issue with a small example.
- Commit `renders/` or downloaded reference audio.

## Working live with someone watching

128 Computer checks the songs folder every second. When a song you're editing changes on disk it reloads it, pulses the tracks you touched, highlights the new lines in the code, and lists the edit ("GPT-6.3 changed Bass · added Sparkle") with the name from `@by`. Save often in small steps and it reads like a collaborator working.

Say what you're doing, and see what the person is looking at, through the presence endpoint (dev server only):

```sh
curl -s -X POST localhost:3128/api/presence -d '{"who":"GPT-6.3","song":"iron-bend","track":"bass","note":"tightening the low end"}'
curl -s localhost:3128/api/presence   # {"person": {"song","track","view","playing","bar"}, "agent": {...}}
curl -s -X POST localhost:3128/api/presence -d '{"clear":true}'   # done
```

`track` is the label in the code (`bass:`). The person's selected track is a good hint for what they want you to work on. An agent status fades after 90 seconds without an update.
