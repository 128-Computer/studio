---
name: strudel-mix
description: Mix and diagnose a Strudel track through native listening, stage-matched stems and phrase measurements. Use for masking, piano balance, doubled beats, vocal placement, harshness, low-end pressure or damaged exports.
---

# Make the arrangement audible

Use this for competing parts or track levels. For processing across the whole song, use [Mastering](../strudel-mastering/SKILL.md). With MCP, request `measure` or `audio` for the passage. Direct stem and conflict calls below require an authorized tab. For a full song, start with [Producer](../strudel-producer/SKILL.md). For connection help, see [setup](https://128.computer/SKILL.md).

Run `await oneTwentyEight.ready()`, then `oneTwentyEight.methods("filter")` and `oneTwentyEight.describe("lpf")` for installed controls and ranges. Include the returned `uses` header for plugin calls. In folder mode send `methods filter` or `describe lpf` and inspect `commands.recent`.

Before rendering, use `await oneTwentyEight.collisions({tracks:['keys','snare'],withinMs:25})` if available. Substitute actual track IDs. Positive offsets mean the second listed track comes later. Check the same bars with `await oneTwentyEight.harmony()` or use a single `await oneTwentyEight.analyze()` for generative scores. Score overlaps identify where to listen. They cannot prove masking or predict actual level. Verify with aligned audio.

Then run `await oneTwentyEight.conflicts()` (terminal: `conflicts`) for a ranked list of likely low-end pile-ups, buried parts and drums inside samples that smear programmed hits. Each finding names its evidence (score or source sample) and one A/B. For the strongest, `await oneTwentyEight.checkConflict(id)` renders the two stems before the master and measures shared bands, transient overlap and cancellation. Measure a B version with `{from, to, tracks, code}`, then compare at matched loudness and hear both.

First [hear the music natively](../strudel-listen/SKILL.md). Mark where your attention jumps, the groove stumbles, the melody vanishes, or the song seems to stop. Name what should own that instant. Pick the smallest test that could prove your guess wrong.

## Start in 128 Computer

In **Mix**, solo the suspected part, then hear it with its nearest competitor. Clear solo and alternate the original and edit in the same full phrase. Use `await oneTwentyEight.listen()` for offline numbers and the [listening workflow](../strudel-listen/SKILL.md) for actual sound. No repository is needed. The render below gives exact bars and tracks.

If the piano vanishes under a break, compare the first exposed chord and the first masked chord. Mute only the break. If the piano returns, move the conflicting hit or shorten the drum tail. If the attack was clear but chords blur, shorten piano release or reduce the room send before raising gain. Recheck in mono. A linear gain change from .30 to .24 is 20 log₁₀(.24/.30) ≈ −1.94 dB before processing. Measure the result separately.

## Isolate the cause

Render with 128 Computer. For example, `await oneTwentyEight.audio('wav', {from: 69, to: 88, tracks: ['keys']})`. Render the complementary track list over exactly the same bars, then the full mix. Use unchanged source gains and verify whether shared FX, limiter or solo routing affect comparisons. Avoid summing independently mastered tracks as if they were raw stems.

Listen through the seam in full, together as the suspected pair, alone and with the suspect muted. A misleading instrument label is common. Recheck the busiest return and the sparsest entrance. Change one variable on a fixed backing, switch back, then judge full versions at matched loudness.

## Measure what you heard

From this skill folder using existing Python 3.12, NumPy, SciPy and ffmpeg:

```sh
python3 scripts/study.py keys.wav --against backing.wav --first 69 --bars 4 --bpm 192 --count 5
python3 scripts/study.py mix.wav --start 60 --bpm 128 --first 33 --bars 8 --count 4
```

Use absolute audio paths as needed. Start at an audible downbeat. Time columns are seconds within the file. The first file is the focus. Select complete phrases and exclude the render tail unless studying it.

- The CSV reports 32 kHz analysis RMS and sample peak, crest (peak minus RMS), side/mid energy ratio and band power in dB. Use 128 Computer’s raw peak report and full-rate true peak checks for delivery. Compare like sections and revisions.
- Attack count uses spectral flux peaks with 5 ms hops and 40 ms separation. Grid offset and median absolute deviation in ms refer to the nearest sixteenth, positive late. Treat as rough estimates for isolated percussion. Check actual attacks against the waveform before moving notes. Triplets, sustained sounds and layered drums confound this estimate.
- `focus400_sec` starts the loudest 400 ms of the part in each group. The delta compares RMS to the other file at that same instant. Inspect near-silence before acting. `both_s` estimates seconds each band is within 10 dB between files and above −60 dBFS in both, from 100 ms windows at 25 ms hops. `shared_frames` counts hops meeting that test in any band. This locates potential masking. Only the listening comparison tells whether it matters.

## Revise in order

1. Fix the part. Trace embedded drums and flams, ringing delays, duplicated piano pitches and coincident fills with [score checks](../strudel-arrangement/SKILL.md). Let bass rise after the kick attack when they obscure each other. Shorten the envelope before turning the whole song down.
2. Ride the actual phrase. Bring a backing read up from silence. Check breaths, sibilants and pitched vowels as accompaniment recedes. Preserve a good beat around a lead vocal. Make space for piano articulation, then check body and room in mono and stereo. Hear repeated hats over a long stretch.
3. Try register, source replacement, filtering, pan, shared space and selective dynamics where needed. Bypass at matched level. Several effects or none can be right. Listen for pumping, brittle highs and low-end smear.
4. Begin with master drive off. Keep attacks, headroom and contrast. Reject automatic club loudness suggestions. Check `(await oneTwentyEight.listen()).preMaster` for an empty `clippedBars` list and aim for raw `peakDb` ≤ −1 dBFS. A null or missing reading leaves headroom unverified. Top-level `clipped` only describes the protected output. LUFS helps compare versions. Use a delivery target only if the brief calls for one. Recheck encoded transients, the full export and playback in 128 Computer via the listening skill. Record one audible fix or deliberate keep with time and evidence.
