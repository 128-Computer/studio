---
name: strudel-producer
description: Write, revise or finish original music in Strudel and 128.computer. Use for song briefs, agent setup, turning references into a track, revising a draft, or coordinating sample, arrangement, mix and listening work. Produce by ear.
---

# Produce a song in 128.computer

With access to the tab, run `await oneTwentyEight.ready()` once. Check `oneTwentyEight.capabilities()`, find calls with `oneTwentyEight.methods("filter")`, read `oneTwentyEight.describe("lpf")` and search `oneTwentyEight.instruments("electric guitar")`. Use the returned call and any `uses` header. `await oneTwentyEight.preview(key)` returns a WAV without playing aloud or changing the song. With folder access, check `capabilities.strudel` in `.128/studio.json`, append `capabilities`, `describe lpf`, `instruments electric guitar` or `listen` as individual lines to `.128/commands.jsonl`, and read the matching new `commands.recent` results. Without a connection, consult the [Strudel reference](https://128.computer/strudel-reference.json) and [sound calls](https://128.computer/sounds.txt).

Follow the user's brief. For a narrow edit preserve the rest of the arrangement. Start from their actual file and identify one thing that must survive. For an open brief ask for the reference and what they like about it if needed. Keep the original recoverable. Work privately. Play aloud, install software or publish only with permission.

Read `oneTwentyEight.capabilities()` before using an optional feature. Inspect `inputs`, `midi`, `mqtt`, `osc`, `visuals`, `notation` and `csound`. Run `oneTwentyEight.describe("gamepad")`, `oneTwentyEight.describe("midimaps")`, `oneTwentyEight.describe("mondo")` or `oneTwentyEight.describe("csound")` for working score examples. The same entries are available through folder commands such as `describe gravityY`. A callable method does not imply that a device is connected.

Let the person enable devices, external outputs and SysEx in Settings. Never embed broker credentials in code. Verify an internal part with `await oneTwentyEight.listen()` before sending events externally. MIDI, OSC and MQTT are live only. Use an internal instrument for exported audio. For nonstandard tuning try `i("0 2 4").xen("19edo")`. Csound is experimental and loads on demand. Verify the rendered part before relying on it.

## Choose the available route

- **First visit** — Follow the [local and remote setup steps](https://128.computer/SKILL.md). With local access, open the song’s `/local/<folder>/<song>#setup` link and check the studio snapshot after the user connects. With the remote 128 Computer connector, use `get_started` and `create_song`. Keep the session key private. After approval, ask for `studio_status` and listen if audio is available.
- **Folder agent** — Use a dedicated music folder with `samples/`, `plugins/` and `.128/`. The user connects it with **Open a folder** in desktop Chrome or Edge. Write a new lower-case `song-name.js` at its root, or revise the requested file. Check `.128/studio.json` after 128 Computer sees the save. Leave existing files and plugin permissions intact. For recurring preferences use [optional project memory](references/memory.md) with consent.
- **Browser agent** — With an authorized tab and permitted page calls, inspect `window.oneTwentyEight.help()`, `await oneTwentyEight.docs()` and `oneTwentyEight.song()`. Await `oneTwentyEight.create(code)` for a separate draft or `oneTwentyEight.write(code)` for an authorized change. Check for errors, inspect track names and save the intended draft. Transport bars count from zero, section labels from one.
- **Chat without a connector or file access** — If access is limited, work from pasted source and attached audio. Return one complete JavaScript code block for **New song → Paste code → Bring it in**. Mark untested or unheard work. Never claim a tab or file changed from a chat response.

Read the [song contract](https://128.computer/llms-full.txt), [sound list](https://128.computer/sounds.txt) and a relevant [example](https://128.computer/llms.txt) when accessible. Give each track its own label. At one cycle per 4/4 bar use `setcpm(BPM/4)` with the numeric BPM. The website works without a repository.

Before a major revision, optionally name the current take. For the open folder song, check `capabilities.history` in `.128/studio.json`, append `checkpoint Before drum rewrite` and a newline to `.128/commands.jsonl`, then verify the matching result and song in `commands.recent` before editing. Browser agents can use `await oneTwentyEight.checkpoint('Before drum rewrite')`. Use `history` or `await oneTwentyEight.history()` to list versions. Only restore when requested. 128 Computer groups quick edits and keeps code only. Edit the song normally and leave `.128/history/` to 128 Computer. When disconnected, preserve the original yourself and follow any existing Git workflow.

## Run the relevant passes

Work by ear. Render, listen in 30–60 second chunks, and fix what you hear. Reach for `await oneTwentyEight.analyze()`, `await oneTwentyEight.conflicts()` or `await oneTwentyEight.drums()` when a specific question needs numbers, such as which parts are smearing or whether a fill matches its cues. The [score checks](../strudel-arrangement/SKILL.md) can also point you to bars worth hearing.

1. [Listen](../strudel-listen/SKILL.md) to the current song and the exact [reference](../strudel-reference/SKILL.md) through native audio. Write what you hear, with timestamps, before measuring anything. Turn one thing you love about the reference into a fresh idea.
2. [Hunt samples](../strudel-samples/SKILL.md) by musical role. Hear the incumbent and alternatives against the same backing.
3. [Arrange](../strudel-arrangement/SKILL.md) a short passage across a transition. Map pulse, bass, foreground, answer and what you hold back. Preserve a thread through the seam. Make the second return reveal something new.
4. [Mix](../strudel-mix/SKILL.md) the exposed and busiest phrases. Test one change on a fixed backing. Check transients inside breaks, note releases, headroom and mono. Compare complete versions at matched levels. For a whole-song change, use [Mastering](../strudel-mastering/SKILL.md) and check the same passage at equal loudness.
5. Check the drummer on the fastest fill. Tag each custom cut with `drum`. For several strokes in one sample use `{drum: 'kick', drumSteps: ['kick', 'hat', 'snare', null]}` with up to 32 equal subdivisions. For a roll of separate notes tag each hit with `drumRoll: i` starting at zero per fill. Review `await oneTwentyEight.drums()` without rendering or inspect `(await oneTwentyEight.listen()).drums` when available. Check flagged bars, known drum tracks with no recognized hits and the longest roll against the actual performance.
6. Verify a clean load and an export, then hear the final version end to end, including the tail. If audio isn't available, say so and keep working. Never invent a listening pass.

To share when asked, push the song to a public GitHub repository or gist and give the person its GitHub address with `128.computer/` in front, such as `https://128.computer/github.com/<owner>/<repo>/blob/<branch>/<path>.js` or `https://128.computer/gist.github.com/<user>/<id>`; put its audio beside it and load it from `raw.githubusercontent.com`. For the community page, open a pull request to `128-Computer/community` with `songs/<slug>/song.js` and follow its CONTRIBUTING.md. To bring in a song from strudel.cc, put `128.computer/` in front of its address. See [sharing](https://128.computer/guide/for-agents#agent-share).

If 128 Computer itself has a bug, a wrong guide or a missing feature, tell the person. With their okay, [open an issue](https://github.com/128-Computer/studio/issues/new) or a pull request on GitHub, without private songs or personal details.

Deliver the playable draft or file, a bar or timestamp where the change matters, what was heard and what remains unchecked. For the next revision preserve feedback in the user's own words.
