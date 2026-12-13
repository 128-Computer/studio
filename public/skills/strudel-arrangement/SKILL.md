---
name: strudel-arrangement
description: Compose and restructure Strudel songs with momentum, evolving layers, human timing, recurring motifs and clear musical roles. Use for repetitive loops, busy openings, tripping beats or competing notes.
---

# Write the path to the return

Use this to change which parts play and when. With MCP, request `analyze` for the score and `audio` for a passage around the transition. For a full song, start with [Producer](../strudel-producer/SKILL.md). For connection help, see [setup](https://128.computer/SKILL.md).

Run `await oneTwentyEight.ready()` and inspect `oneTwentyEight.describe("arrange")` or `oneTwentyEight.methods("sequence")` for the installed syntax. Check entrances with `oneTwentyEight.analyze()` and use `.pianoroll()` for live feedback. Folder agents can append `describe arrange` and `analyze 1 8` on separate lines.

Hear the current passage with [native audio](../strudel-listen/SKILL.md). In work, map **bars | pulse | low end | foreground | answer | held back | carry into next phrase**. Several layers can play one idea. If two independent hooks demand attention, let one answer in the gap or give it a different section.

- Establish something memorable with room around it. Let the listener learn a fragment, hear it elsewhere and eventually hear it completed. Reuse the spacing or contour with changed instrumentation. Write a distinct second return by changing the harmony under the hook, revealing the full take or exchanging lead and answer. Save a real musical event for late.
- Keep BPM stable. In 128 Computer a bar per cycle in 4/4 means `setcpm(BPM/4)`. A sixteenth takes 15000/BPM ms. A measured offset m ms becomes m × BPM / 240000 cycles. Preserve one reliable pulse. Use the source’s consistent offsets, accents, breath lengths and pickups. Avoid global jitter and a stock fill every eight bars.
- Stagger changes of register, harmony, rhythmic density, width and brightness. For subtle internal movement try a five-cycle filter phrase against an eight-cycle accent. The pair realigns after 40 cycles. Reset at a deliberate boundary when the hook needs to land. Draw audible phrase automation and preserve named parts at column zero.
- Build several connected rises and retreats. Withhold one dimension at a return. Let a tail, pickup or moving line cross the boundary. Count through the break with the drums muted. In a DJ overlap, hear the outgoing and incoming passages together and choose when to pass the bass.
- For dense breaks mark embedded kicks, snares and ghost hits inside slices, including notes after the slice start. Let a roll replace the underlying phrase when needed. Assign one main downbeat. For piano and strings try holding the chord in one part and letting the other phrase around it. Clear releases over changes. Recheck the full mix after every subtraction.

## Repair a crowded return

Loop two bars before and two after the seam. Try three passes over the same clock. First hear the full phrase, then mute only the extra drum, then restore it with the conflicting hit removed. If the groove still buckles, inspect the slice itself, tails and pitch changes. Keep the version whose first downbeat you can predict. In a browser, `oneTwentyEight.seek(32)` locates displayed bar 33. Allow a lead-in to test the actual transition.

Example plan for a 16-bar draft: bars 1–4 give the piano the pickup. In 5–8 let the break answer between piano notes. In 9–12 keep the pickup and drop the low drum. In 13–16 return the bass under a longer piano answer. Render across 12→13 and ask whether the change is clear with the volume held steady.

## Check the score before rendering

In a 128.computer browser session, run `await oneTwentyEight.analyze({from:1,to:8,phraseBars:4})` on an evaluated draft. Adjust to the song. Bars start at one and include both endpoints. Use the actual IDs in `tracks` to isolate a pair. In a connected folder, append `analyze 1 8` plus a newline to `.128/commands.jsonl` for the open folder song. Read the matching `commands.recent` result in `.128/studio.json`. The Code terminal also accepts `analyze`.

Compare `momentum.phrases` and `transitions` around a return. Similarity measures shared track/grid positions. Look for several layers entering together or identical rhythm through a supposed lift. Check `groove.tracks` for median offsets and timing spread. Check `harmony.available` and `harmony.coverage` first. A custom instrument can expose `scoreMidi` and `scoreSeconds` in its event value for pitch and duration analysis. Missing pitch data leaves harmony unverified. Inspect `harmony.changes` for notes held across chord changes. One attack can contain a whole chord. Use `drums.flags` to check tags before rendering. Preserve intentional doubles, swing and tension. Hear the disputed passage before deciding.

For a sixteenth use `oneTwentyEight.math.stepMs(120,16)`. Convert a 20 ms delay to cycles with `oneTwentyEight.math.cycles(20,120)`. Supply the song's BPM.

## Optional score inspection

For **trusted local** JS using 128 Computer’s indexed `score(write)` or `part(write)` with TimeSpan, Pattern and Hap, run from this skill directory:

```sh
node scripts/score.cjs "/absolute/path/to/song.js" kick:bass:25 hats:glass:15
```

Use the song’s actual layer names and choose time tolerances in ms for the hypothesis. Omit pairs for harmony only. The script executes local JS. Never run it on downloaded or untrusted code. It queries nominal events before chained effects and ignores playback transformations. Verify track counts. For unsupported patterns use [rendered stems](../strudel-mix/SKILL.md).

Results show 1-based bars and 0-based sixteenth positions. Onset ms = second minus first. Missing groups have no matching pairs. For numeric MIDI notes it flags overlapping 1 or 13 semitones, 11 with lower note below 60, and cross-part unisons over 50 ms. Duration is overlap in ms. Distinguish same-part voicing from cross-part conflicts. A syncopation, unison or dissonance can be intentional. The tool misses sample internals, delays, tails and actual pitch shifts. Hear the longest flags with and without the suspected voice. Keep tension that resolves. Never optimize for a count.
