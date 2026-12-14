# Making music in 128.computer

This folder holds local Strudel projects. Read README.md if present, then read the song you are changing. Keep other projects, credits, track labels and concurrent edits intact. Keep private recordings and drafts local unless the user asks to share them.

## Start in this folder

Use this folder for the requested project. Follow the [agent instructions](https://128.computer/SKILL.md) for setup or use the example below offline. If the file already exists, edit it in place. If the folder is disconnected, open the song’s `/local/<folder>/<song>#setup` link following the naming rules in the agent instructions. Let the person grant folder access. Keep using this file after it opens. No MCP connection or skill installation is required for folder editing.

## Song files

- Edit the requested .js file directly in this folder. For a new song, use a fresh lowercase filename like night-bus.js. 128 Computer watches the folder and reloads the open song on save.
- Put metadata before the code. Include the title, genre, BPM, key, bar count, author and one section marker per section. Count bars from 1. Preserve sample credits and remix attribution.
- Use setcpm(BPM / 4) so each cycle is one bar. Give each track a unique label at the start of a line and separate tracks with blank lines. Keep arrangement lengths consistent with @bars.

```js
// @title Night Bus
// @genre House
// @bpm 128
// @key A minor
// @bars 8
// @by Your name
// @section 1 Intro
// @section 5 Return

setcpm(128 / 4)

// Pulse
pulse: note("a2 ~ e3 ~").s("sine").gain(0.25)

// Answer
answer: arrange([4, silence], [4, note("~ c4 ~ e4").s("triangle").gain(0.12)])
```

- Check available sounds first. A local samples/rim.wav plays as s("rim"). Keep source and credit information in samples/rim.json.
- Folder plugins live in plugins/<id>/ with plugin.json and index.js. Declare them with // @uses <id> and leave approval to the user.

## Working with 128 Computer live

- Check .128/studio.json for the active song and track. Confirm that source is "folder" and song matches the filename without .js. A saved report can be stale when 128 Computer is closed or another folder is active.
- Save complete revisions in small steps. After each save, check for errors in 128 Computer. Leave .128/studio.json and .128/history/ to 128 Computer.
- To show progress, write .128/agent.json with your actual name, song and track. For example, {"who":"Your name","song":"night-bus","track":"pulse","note":"Adjusting timing","status":"working"}. Set status to "done" when finished.
- For the open folder song, append a command such as `analyze 1 8` followed by a newline to .128/commands.jsonl. Never replace the log. Check the matching new entry in commands.recent in .128/studio.json for success and the correct song. Before a major edit, use `checkpoint Before changes` if capabilities.history is 1.
- If you have access to the 128 Computer tab, use `await oneTwentyEight.listen()` to measure the render silently. Report what you actually heard and what you only measured. Only start audible playback on request.

## Finding sounds and methods

If `capabilities.strudel` is 1 in `.128/studio.json`, append one line to `.128/commands.jsonl` ending in a newline. Try `capabilities`, `methods filter`, `describe lpf`, `instruments electric guitar`, `docs strudel` for links or `docs strudel:lpf` for one entry. Match the new line and timestamp under `commands.recent`. Check `ok` before using `result`. Searches return `total`, `items` and `next`. Pass the next offset until it is null, for example `{"cmd":"instruments","query":"gm","offset":12,"limit":12}` (limit 1–25). For a silent render of the open, saved folder song send `{"cmd":"listen","song":"night-bus"}` with the actual slug. Check the returned slug, peakDb, preMaster, silentBars and rmsDbPerBar.

Check GitHub with `oneTwentyEight.githubStatus()` or `capabilities.github` in .128/studio.json. A remembered sign-in may need to reconnect. Only publish when asked. The optional Chrome extension reads connection status. For an existing song, a remote chat can call `connect_studio` with the user's approval. Keep this file as the original. For web chat clients without local folder access, either return a complete `.js` file or code block to paste onto https://128.computer (**New song → Paste AI reply → Open song**) or use the public HTTPS connector at https://128.computer/mcp. Start with `get_started`. For a new browser song, compose the full draft and call `create_song`. Show only its approval URL. After approval, use `studio_status` for the opening WAV and levels. Use `studio_request` action `audio` to check the same bar after a reviewed edit. Only send shareable code to `preview_song`. See [MCP setup](https://128.computer/guide/agent#remote-mcp). The connector cannot read this folder or write to GitHub. When asked to save a paired song, use `studio_request` with action `github_status` to ask for its linked file details. Use a [separate GitHub connector](https://128.computer/guide/github#github-mcp) to check the remote file and show the user the destination, visibility and changes. Wait for approval before writing. Stop on conflicts.

Read `oneTwentyEight.capabilities()` before using an optional feature. Inspect `inputs`, `midi`, `mqtt`, `osc`, `visuals`, `notation` and `csound`. Run `oneTwentyEight.describe("gamepad")`, `oneTwentyEight.describe("midimaps")`, `oneTwentyEight.describe("mondo")` or `oneTwentyEight.describe("csound")` for working score examples. The same entries are available through folder commands such as `describe gravityY`. A callable method does not imply that a device is connected.

Let the person enable devices, external outputs and SysEx in Settings. Never embed broker credentials in code. Verify an internal part with `await oneTwentyEight.listen()` before sending events externally. MIDI, OSC and MQTT are live only. Use an internal instrument for exported audio. For nonstandard tuning try `i("0 2 4").xen("19edo")`. Csound is experimental and loads on demand. Verify the rendered part before relying on it.

In a browser call `await oneTwentyEight.ready()` before `oneTwentyEight.instruments('electric guitar')` or `oneTwentyEight.describe('lpf')`. Use the exact `call` and `uses` from each instrument. Check licensing before publishing. See the [installed Strudel documentation](https://128.computer/strudel-reference.json).

## Optional production skills

If 128 Computer itself gets in your way, tell the user. With their okay, [open an issue](https://github.com/128-Computer/studio/issues/new) or a pull request on GitHub. Leave private songs and personal details out.

Seven [128.computer skills](https://github.com/128-Computer/skills#install) are available for songwriting, arrangement, samples, mixing, mastering, listening and reference analysis. Start with `$strudel-producer` if installed. Otherwise read the [production guide](https://128.computer/SKILL.md) directly.

To install with the user's permission, [download the skills](https://128.computer/128-skills.zip) and unzip them. Review the scripts, then copy the seven `skills/strudel-*` folders into `~/.codex/skills/` for Codex or `~/.claude/skills/` for Claude Code. Preserve existing customizations. Start a new session and ask for `strudel-producer`. Only run the score checker on trusted song code.

[Song format and folder commands](https://128.computer/llms-full.txt) · [Sounds](https://128.computer/sounds.txt) · [Plugins](https://128.computer/plugins.json)
