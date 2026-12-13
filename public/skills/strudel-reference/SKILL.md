---
name: strudel-reference
description: Study a specific recording, mix, artist reference or DJ transition by ear and math before composing in 128.computer. Use when the user names a reference or asks why a song works.
---

# Turn listening into composition

Use this to study an existing recording. For finding material to play in the new song, use [Samples](../strudel-samples/SKILL.md). For a full song, start with [Producer](../strudel-producer/SKILL.md). For connection help, see [setup](https://128.computer/SKILL.md).

When translating a timbre into an original part, run `await oneTwentyEight.ready()`, search `oneTwentyEight.instruments("guitar")` and compare `await oneTwentyEight.preview(key)` WAVs at a common pitch. Check the chosen preset’s terms and credit.

Use [native audio](../strudel-listen/SKILL.md) first. Locate the named recording, check edit, duration, mix credit and position in a continuous set. Identify substitutions and missing passages. Listen to adjacent references to separate this record’s character from genre habits.

## Make a prediction

Read the [worked study](references/studies.md). Before arranging, predict what the listener should notice when the part returns. Test the prediction with a short render that includes the preceding phrase. In chat without analysis tools, count along with available audio and mark timing estimates as approximate. If only a title is available, distinguish the user's description from your own observations.

1. Mark first audible pulse, first complete hook, each withdrawal, biggest change, last return and exit. For each, note what continues, what steps forward, and what was delayed. Follow a DJ overlap through both bass handoffs. Write down what surprised you before inspecting the waveform.
2. Mark two clear downbeats B bars apart. In 4/4 estimate BPM = 240B / elapsed seconds. Verify half/double time and revisit later downbeats for drift. Bars between events = Δseconds × BPM / 240. Record uncertainty if the entrance is smeared.
3. From [mix tools](../strudel-mix/SKILL.md) run `python3 scripts/study.py audio.wav --start 12.4 --bpm 128 --bars 4 --count 8` using the actual downbeat and tempo. Compare adjacent windows of bass, brightness, crest, stereo spread and attack density. Test a listening claim with two numbers from like windows. For a swung part check isolated attacks against the intended subdivision. Full-mix flux cannot identify an instrument.
4. Trace a motif by attack spacing in beats and successive pitch intervals. Check the answer after transposing or doubling time. Record how long the recording waits before completing it. Design fresh notes, rhythm and source material around the discovered relationship.
5. Save a short card in work for each recording. Include source/version, coverage, time anchors, heard behavior, measured evidence with units, one decision, and what would make you abandon it. Revisit the same sections beside the render at matched playback level. Use [study examples](references/studies.md) as leads. Never attribute your own mix measurements to an artist.
