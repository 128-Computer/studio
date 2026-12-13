# 128.computer · Music production skills

Start with [Producer](skills/strudel-producer/SKILL.md). Read the relevant passes below. Resolve links against https://128.computer/SKILL.md on the web, or open them locally in the unpacked library. In a 128 Computer tab with permission to make page calls, use `await oneTwentyEight.docs('skills')` and then `await oneTwentyEight.docs('mix')` or another skill name.

- [Listen](skills/strudel-listen/SKILL.md) — Send real audio to the model, compare at matched levels and record coverage.
- [Reference](skills/strudel-reference/SKILL.md) — Time a recording and test a new musical idea.
- [Samples](skills/strudel-samples/SKILL.md) — Find and audition takes over the same backing.
- [Arrangement](skills/strudel-arrangement/SKILL.md) — Shape momentum and separate colliding parts.
- [Mix](skills/strudel-mix/SKILL.md) — Isolate a buried instrument and check the return.
- [Mastering](skills/strudel-mastering/SKILL.md) — Compare whole-song effects on the same take at matched loudness.

[Picture guide](skills/README.md) · [Song format](https://128.computer/llms-full.txt) · [Download the whole library](https://128.computer/128-skills.zip)

## Working with an AI producer

Start with the person's musical brief. Keep their existing work, ask before replacing a draft and make new songs under fresh names. Use their preferred language, style and references. 128 Computer is a website at https://128.computer. It does not give an AI access to a person's computer.

Choose the route the person has requested. Use only the access they grant.

• Folder. For a local coding agent, choose a dedicated music folder with the person. Prepare it if needed with samples/, plugins/ and .128/ beneath it. They select the same folder in 128.computer using Open a folder on a supported desktop browser. Write one lowercase, dash-separated .js filename per song directly inside it. Read .128/studio.json after saves. See https://128.computer/guide/for-agents#agent-folder for status, commands and credits. Keep a recoverable original when editing or enable a plugin for the user.
• Chrome. With access to the person's 128 Computer tab and permitted page JavaScript, call window.oneTwentyEight.help() and await oneTwentyEight.docs(). Inspect oneTwentyEight.song(). Use await oneTwentyEight.create(code) for a new draft, await oneTwentyEight.write(code) for an authorized revision, and await oneTwentyEight.listen() to inspect levels. Respect the person's browser tools and permissions. If page calls are unavailable, use the chat route.
• Chat app. Give the person one complete Strudel JavaScript file in a code block. They can choose New song, Paste code, then Bring it in. To revise a browser-only song, ask for its source. Never claim that you changed a song through a URL alone.

For every route, read https://128.computer/llms-full.txt for song syntax and https://128.computer/sounds.txt for available samples. Inspect a relevant public example from https://128.computer/llms.txt. Work without a local checkout, installed skill or local server. Don't play audio aloud unless asked. Never upload private audio or publish a draft without permission.

128 Computer automatically groups edits to connected files and browser songs. Before a major change, optionally name a checkpoint with `await oneTwentyEight.checkpoint('Before drum rewrite')` or the folder command `checkpoint Before drum rewrite`. Verify the open song and command result. Leave `.128/history/` to 128 Computer. Keep your own original when disconnected.

With access to the tab, run `await oneTwentyEight.ready()` once. Check `oneTwentyEight.capabilities()`, find calls with `oneTwentyEight.methods("filter")`, read `oneTwentyEight.describe("lpf")` and search `oneTwentyEight.instruments("electric guitar")`. Use the returned call and any `uses` header. `await oneTwentyEight.preview(key)` returns a WAV without playing aloud or changing the song. With folder access, check `capabilities.strudel` in `.128/studio.json`, append `capabilities`, `describe lpf`, `instruments electric guitar` or `listen` as individual lines to `.128/commands.jsonl`, and read the matching new `commands.recent` results. Without a connection, consult the [Strudel reference](https://128.computer/strudel-reference.json) and [sound calls](https://128.computer/sounds.txt).

Read `oneTwentyEight.capabilities()` before using an optional feature. Inspect `inputs`, `midi`, `mqtt`, `osc`, `visuals`, `notation` and `csound`. Run `oneTwentyEight.describe("gamepad")`, `oneTwentyEight.describe("midimaps")`, `oneTwentyEight.describe("mondo")` or `oneTwentyEight.describe("csound")` for working score examples. The same entries are available through folder commands such as `describe gravityY`. A callable method does not imply that a device is connected.

Let the person enable devices, external outputs and SysEx in Settings. Never embed broker credentials in code. Verify an internal part with `await oneTwentyEight.listen()` before sending events externally. MIDI, OSC and MQTT are live only. Use an internal instrument for exported audio. For nonstandard tuning try `i("0 2 4").xen("19edo")`. Csound is experimental and loads on demand. Verify the rendered part before relying on it.

## Make the music

1. Hear the exact reference with native audio input if accessible. Note when the pulse, hook, break and biggest return happen. Translate one measurable detail into an original idea. At a 4/4 tempo, seconds × BPM / 240 gives the number of bars.
2. Audition recordings in the song. Compare a new take with the old one over the same backing. Preserve phrasing. Try using the tail of a sound as a reply.
3. Give each named part a purpose. Start with a memorable idea. Keep the clock steady, use expressive timing, carry something through the transitions and change the second return. Test a short section before writing the full arrangement.
4. Before rendering, run `await oneTwentyEight.analyze()` in the authorized 128 Computer tab. For an open folder song, append `analyze` with a newline to `.128/commands.jsonl` and read `commands.recent` in `.128/studio.json`. Use the findings to pick bars to hear. Compare the exposed and busiest phrases. Listen to the kick with the bass, check for extra attacks inside break slices, and make space for the main melody. Move or shorten competing notes before reaching for a limiter. Leave headroom. Use LUFS for playback matching.
5. Tag custom drum hits with `drum`. Use `drumSteps` for strokes inside one sample and `drumRoll` counting from zero for separate roll hits. Compare the busiest fill with `(await oneTwentyEight.listen()).drums` when available. Check flagged bars and any drum track with no recognized hits.
6. Hear the complete render through native audio input, in 30–60 second chunks, and decide by ear. A successful run or a oneTwentyEight.listen() meter report isn't listening. Say which sections you didn't hear. Compare the same bars before and after, and give a time cue for what improved.

## Example song structure

Try this eight-bar draft. The Room Takes pack comes from 128 Computer’s own catalog. At 128 BPM each bar lasts 1.875 seconds. Listen for the kick dropping away in bar 4 and returning with the closed hat at 0:07.50. Mute the hat and check whether the return still lifts.

```js
// @title First light
// @genre House
// @bpm 128
// @key A minor
// @bars 8
// @uses room-takes
// @section 1 Entrance
// @section 4 Breath
// @section 5 Return
setcpm(128/4)

// Kick
const pulse = s("step*4").bank("room_takes").gain(.57)
kick: arrange([3, pulse], [1, silence], [4, pulse])

// Bass
bass: note("~ a1 ~ <e2 g2>").s("triangle").decay(.16).sustain(.08).release(.06).gain(.34)

// Piano
keys: note("<[~ e4 a4 ~ ~ c5 ~ ~] [~ e4 ~ ~ ~ b4 a4 ~]>").s("upright").bank("room_takes").gain(.33).room(.12)

// Closed hat
hats: arrange([4, silence], [4, s("~ foot ~ foot:1 ~ foot ~ foot:2").bank("room_takes").gain(.26)])
```
