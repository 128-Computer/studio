---
name: strudel-mastering
description: Finish a 128.computer song using master bus EQ, compression, saturation, stereo width or limiting. Use for whole-song effects, loudness, punch, mono compatibility and matched A/B checks before export.
---

# Master a song in 128.computer

Use this for the whole mix once individual parts balance. With MCP, compare the same bar using `audio` and `measure` before and after a reviewed edit. Use a full export for final checks. For a full song, start with [Producer](../strudel-producer/SKILL.md). For connection help, see [setup](https://128.computer/SKILL.md).

Check `(await oneTwentyEight.ready()).audio` before comparing renders. External MIDI and OSC devices are live only. Confirm the source is present in the exported audio. In folder mode the `listen` command reports preMaster and output levels for the active saved song.

Ask what should survive the pass. If the brief is “make it better”, pick one audible test such as keeping the snare attack when the bass hits. Keep the original code and render.

## Find the problem

1. Use [Listen](../strudel-listen/SKILL.md) to hear the actual audio. Give your model native audio of the exposed part, the busiest return and the transition between them. Write down the bars and what you hear. If audio is unavailable, report measurements only and leave the listening verdict open.
2. If the piano disappears only under a vocal, or two breaks double the kick, use [Mix](../strudel-mix/SKILL.md) on those parts first. Check pre-limit peaks. Leave headroom before the master.
3. Read the current `master()` call, including any computed values. Keep existing intent. Choose **Mix → Master → FX** for live editing or change one standalone call in the song setup. Never stack calls.

## Try one change

```js
master({
  gain: 1, drive: 0, ceiling: -1, release: .1,
  fx: [
    {type: 'glue', threshold: -16, ratio: 1.5, attack: 30, release: 150},
    {type: 'stereo', width: 1, monoBelow: 90, bypass: true}
  ]
})
```

The array runs in order. Use each type once. Set `bypass: true` to keep a setting for later.

- **eq** adjusts `low`, `mid`, `high` in dB at 90 Hz, 350 Hz and 9 kHz. Try half a dB and listen for what else moves.
- **glue** links the stereo channels. Start with 1–2 dB of gain reduction on the loudest hits. Lower the threshold until it engages. Slow the attack if the break goes blunt. Set release by listening to the groove. A sixteenth lasts 15000 / BPM milliseconds. Check that the next kick still lands.
- **tape** uses `drive` and `mix` from 0 to 1. Check cymbal fizz and bass definition. Bypass it if the only improvement is level.
- **stereo** uses `width` from 0 (mono) through 1 (unchanged) to 2. `monoBelow` rolls off the sides in Hz. Set it to 0 for no rolloff. Check the hook at width 0, then restore the intended width.
- The output stage follows the rack. `gain` is linear, `drive` controls soft clipping, `ceiling` is in dBTP and output `release` is in seconds. Glue times are in milliseconds. `limiter: false` keeps gain and the rack. `master(false)` removes the song chain. 128 Computer's output safety stays active.

## Decide at equal loudness

Choose the first bar, **Measure A/B**, then **Play matched**. Switch A (current song) and B (draft) on the same hits. Up to four bars share one performance. Repeat on the quiet section. Presets replace the effects list, so save the original settings before experimenting.

For external renders use the same source take and range. Attenuate the louder copy by the LUFS-I difference for monitoring. A at −16 and B at −13 means B plays 3 dB quieter for comparison. Never bake the comparison trim into the song.

Check estimated true peak, crest (peak above RMS) and gain reduction alongside what you hear. Listen for bass pumping, stereo drift, brittle tails and a flattened return. Keep A if B has no audible advantage. Avoid a universal loudness target.

**Apply to song** saves B, even if A is selected. Reset or cancel to discard it. Hear the full saved render, including the ending, and check the requested delivery format. Report the bars heard, settings kept, measured tradeoffs and remaining doubts. Keep drafts local unless sharing was requested.
