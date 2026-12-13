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

### Start from a link

If the person gave you this page and a musical idea, take them through the first listen and one edit. If they only sent the link, ask what they want to hear and offer an eight-bar example. Check what tools you actually have. Both desktop and web chats can use remote tools.

**Local agent with file access**

1. Use their chosen music folder. Read its README and AGENTS.md if present. When starting fresh, create a dedicated folder such as `128 Projects` in their Music directory, with `samples/`, `plugins/` and `.128/` inside. Preserve existing files. Leave AGENTS.md to the optional checkbox in the connection dialog.
2. Write a playable first draft at the folder root under a fresh name like `night-bus.js`. Use lowercase letters, numbers and hyphens for the filename. Use the song format below. Never overwrite an existing song to start a project.
3. Open the song in desktop Chrome or Edge if you can launch a browser. Otherwise give the person the clickable URL. For `128 Projects/night-bus.js`, use https://128.computer/local/128-projects/night-bus#setup . On Mac, for example, run `open -a "Google Chrome" 'https://128.computer/local/128-projects/night-bus#setup'`. Substitute the actual folder and song. For the folder label, remove accents, lowercase, replace runs outside a–z and 0–9 with one hyphen, trim hyphens and take the first 60 characters. Omit the .js extension. Keep absolute paths and song code out of the URL.
4. Tell the person exactly which folder to select. Ask them to click **Choose the folder…**, select that folder and confirm **Connect folder**. If it is already connected, the song can open directly. Only the person can grant access.
5. Verify a fresh `.128/studio.json` with the correct folder name, source `folder`, song slug and no error. If an old snapshot is unchanged, check for a fresh response to an appended `analyze` command before claiming success. See the [folder commands](https://128.computer/guide/for-agents#agent-folder). While editing, use `.128/agent.json` for your name, track and activity. Clear it when finished.

**Remote chat with 128 Computer**

Use the [remote connector](https://128.computer/guide/agent#remote-mcp) at https://128.computer/mcp. Call `get_started`, compose the complete draft and call `create_song` with your name in `who`. Show only the approval URL. Keep the session key private. Ask the person to review, choose **Create and connect**, keep the tab open and return to chat. Use `studio_status` for the opening WAV and levels. Use `studio_request` with action `presence` for selection and cursor, `audio` for specific bars and `propose_edit` for reviewed revisions. Respect opt-outs. If the chat cannot hear audio, request status with format `summary` and describe only what you measured. For an existing song, use `connect_studio`.

**First listen** — Tell the person to press Play, name a moment to listen for and suggest one concrete change they can request. For example, “At bar three the piano answers the bass. Select the piano and ask me to make its second phrase quieter.” Verify changes before reporting them.

• Chrome. With access to the person's 128 Computer tab and permitted page JavaScript, call window.oneTwentyEight.help() and await oneTwentyEight.docs(). Inspect oneTwentyEight.song(). Use await oneTwentyEight.create(code) for a new draft, await oneTwentyEight.write(code) for an authorized revision, and await oneTwentyEight.listen() to inspect levels. Respect the person's browser tools and permissions. If page calls are unavailable, use the chat route.
• Chat without other tools. Offer the connector setup first. If the person prefers manual transfer, give them one complete Strudel JavaScript file in a code block. They can choose New song, Paste code, then Bring it in. To revise a browser-only song, ask for its source. Never claim that you changed a song through a URL alone.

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
