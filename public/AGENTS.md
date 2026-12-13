# Making music in 128.computer

This folder holds local Strudel projects. Read README.md if present, then read the song you are changing. Keep other projects, credits, track labels and concurrent edits intact. Keep private recordings and drafts local unless the user asks to share them.

## Song files

- Edit the requested .js file directly in this folder. For a new song, use a fresh lowercase filename like night-bus.js. Studio watches the folder and reloads the open song on save.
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

## Working with the live studio

- Check .128/studio.json for the active song and track. Confirm that source is "folder" and song matches the filename without .js. A saved report can be stale when the studio is closed or another folder is active.
- Save complete revisions in small steps. After each save, check for errors in the studio. Leave .128/studio.json and .128/history/ to the studio.
- To show progress, write .128/agent.json with your actual name, song and track. For example, {"who":"Your name","song":"night-bus","track":"pulse","note":"Adjusting timing","status":"working"}. Set status to "done" when finished.
- For the open folder song, append a command such as `analyze 1 8` followed by a newline to .128/commands.jsonl. Never replace the log. Check the matching new entry in commands.recent in .128/studio.json for success and the correct song. Before a major edit, use `checkpoint Before changes` if capabilities.history is 1.
- If you have access to the studio tab, use `await studio.listen()` to measure the render silently. Report what you actually heard and what you only measured. Only start audible playback on request.

## Optional production skills

Seven [128.computer skills](https://github.com/128-Computer/skills#install) are available for songwriting, arrangement, samples, mixing, mastering, listening and reference analysis. Start with `$strudel-producer` if installed. Otherwise read the [production guide](https://128.computer/SKILL.md) directly.

To install with the user's permission, [download the skills](https://128.computer/128-skills.zip) and unzip them. Review the scripts, then copy the seven `skills/strudel-*` folders into `~/.codex/skills/` for Codex or `~/.claude/skills/` for Claude Code. Preserve existing customizations. Start a new session and ask for `strudel-producer`. Only run the score checker on trusted song code.

[Song format and folder commands](https://128.computer/llms-full.txt) · [Sounds](https://128.computer/sounds.txt) · [Plugins](https://128.computer/plugins.json)
