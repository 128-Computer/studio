This is the technical reference for songs, folder commands, the browser API and remote MCP. [Set up your agent]({{SITE}}/guide/agent) walks people through the first song.

### Start here {#agent-start}

Send your AI {{SITE}} and a musical idea. Agents start with [SKILL.md]({{SITE}}/SKILL.md). Keep an existing song in its current project.

There are **three ways** an agent and a person work together in 128 Computer:

1. **Local folder (best experience — desktop app or terminal like Claude Code, Codex or Cursor):** Write `<slug>.js` directly in the person's dedicated [music folder]({{SITE}}/guide/for-agents#agent-folder) on their computer (never a cloud sandbox) and open `/local/<folder>/<slug>#setup` (or ask them to click **Open a folder…** in Chrome, Edge or Arc). Every save reloads live while they listen.
2. **Web chat · Paste (`⌘V` / `Ctrl+V`) or drop a `.js` file (zero setup):** In Claude or ChatGPT on the web without live write tools, output one complete 8–16 bar Strudel ```js code block directly in chat (never boot a Python/Code Interpreter VM just to write a file!) so the person can paste your reply back into {{SITE}} (or press **`⌘V` (`Ctrl+V`) anywhere on {{SITE}}**, or use **New song → Paste AI reply → Open song**).
3. **Web chat · Live MCP (`https://128.computer/mcp`):** Add the public [remote MCP]({{SITE}}/guide/for-agents#agent-mcp) connector once in Claude or ChatGPT settings (no sign-in), then call `get_started` followed by `create_song` or `connect_studio`.

For a quick first beat or short prompt, respond in seconds with an 8–16 bar groove and one `slider(...)` without paginating every doc first. If you have neither local file access nor `create_song` available, orient the person in **three short one-line bullets** naming those three options (gently recommending a desktop app or terminal with a local folder as the best live workflow while giving plain web-chat instructions). If given only a link, ask one question about what they want to hear; if they already gave a musical idea without live tools, output the complete ```js draft immediately alongside those three bullets. GitHub is optional.

If your browser tool can call JavaScript, start with `window.oneTwentyEight.help()`. Use `oneTwentyEight.list()`, `await oneTwentyEight.open(slug)` and `oneTwentyEight.song()` to read the current file before you edit. Use `await oneTwentyEight.remix()` to copy the open library song into the connected folder or this browser before editing. Keep `// @remix <original-slug>`, `@from` and the original credits. Use `await oneTwentyEight.create(code)` for a new browser song. `await oneTwentyEight.write(code)` replaces the whole draft and returns tracks or an error. Check `await oneTwentyEight.listen()` for peak, RMS per bar and silent bars without playing aloud. Then use `await oneTwentyEight.save()` if the person wants to keep the change. The browser transport uses zero-based positions. File commands count from one. Use `oneTwentyEight.effects()`, `oneTwentyEight.sounds('kick')`, `oneTwentyEight.plugins()` and `await oneTwentyEight.docs()` to discover the available sounds and syntax. Only play aloud when asked.

For Freesound, open [128 Computer]({{SITE}}/s/demo) and run `const {count, results} = await window.oneTwentyEight.freesound("vinyl crackle", {pageSize: 5})` in the page. Search is read-only and silent. Check `licenseName`, `username` and `url` before adding a sound. A direct HTTP request to the Freesound proxy can return `403` with `error: "origin"` because it requires a 128 Computer page. HTTP-only agents can search the public 128 Computer catalog at {{SITE}}/sounds.json locally. It excludes Freesound search results.

- **Index:** {{SITE}}/llms.txt lists these docs, every song in the library and the public sound packs.
- **Full guide:** {{SITE}}/llms-full.txt is everything in one plain-text file: this contract plus the song-writing guide, with render tooling, mixing targets and raw Web Audio.
- **Examples:** every library song is readable as plain text at `{{SITE}}/songs/<slug>.js`, and explained at `{{SITE}}/s/<slug>/llms.txt` (credits, sections, tracks, sounds, effects and how to remix it). Use these when you need a working example.
- **Strudel itself:** https://strudel.cc/learn covers the language.

### Remote chat and API {#agent-mcp}

- **[Remote MCP setup](https://128.computer/guide/agent#remote-mcp).** Use `https://128.computer/mcp` over Streamable HTTP without sign-in. Start with `get_started` for guides, examples and available workflows. Use `preview_song` only for shareable drafts. Anyone with the link can read the source. The [JSON API](https://128.computer/api/v1) accepts the same tools via POST.
- **Start from a brief.** Compose the entire song with public sounds and labelled tracks. Call `create_song` with the code. No open tab or account is required to start. Show only the five-minute approval URL. After the user creates the song, read `studio_status` for the revision, levels and optional opening WAV. Use that revision for `propose_edit`. For another passage use `studio_request` with action `audio` and a one-based bar, then `studio_status`. Compare the same passage before and after approval. If audio fails, retry status with `format: "summary"`. Distinguish measured levels from what you actually heard.
- **One open song.** Call `connect_studio`, optionally with `initial: "measure"`. Show only the five-minute approval URL. Keep the session key out of links, prompts, code and commits. After approval call `studio_status`. Use `studio_request` for one action at a time and read each result before the next request. A declined action ends that request. Use `read_code` for the draft and revision, then `propose_edit` with a complete replacement for review. Disconnect when finished.
- **Missing tools.** Offer a complete .js file for the person to drop on the library. Use `preview_song` only with permission to create a shareable guest link. If the client lacks `create_song` or `connect_studio`, refresh the tool list or ask the workspace admin to enable it. For an active connection keep the original session and check `studio_status`. No GitHub access is needed. For saving, see [GitHub]({{SITE}}/guide/for-agents#agent-share).

### Discover Strudel in this session {#agent-strudel}

```js
const status = await oneTwentyEight.ready()    // wait for indexes, no playback or device requests
oneTwentyEight.methods("filter")              // names, descriptions, aliases, tags and plugin functions
oneTwentyEight.describe(".lpf()")             // parameters and example where available, null if absent
const guitars = oneTwentyEight.instruments("electric guitar")
const wav = await oneTwentyEight.preview("gm_electric_guitar_clean", {note: 50, variant: 0})
```

Read `oneTwentyEight.capabilities()` again for current versions, counts, device status and limitations. Omit the query for a complete list. Each instrument has an exact `key` and a `call`. Include its `uses` header when present. `oneTwentyEight.plugins()` and discovery searches include bundled plugins and approved folder plugins. For a missing plugin, check `oneTwentyEight.capabilities().folderPlugins` and let the person review pending requests. `registered` describes the current sound map. Some packs load only on use. Inspect credit, license, source URL and presets before release. General MIDI presets vary in terms and download on demand. Select a zero-based preset with `.n(0)`. VCSL is CC0. Use the explicit `.bank("vcsl")` call. If an index failed, counts can be missing. Preview returns a WAV Blob in a separate renderer. Confirm custom samples inside the song.

`await oneTwentyEight.docs("strudel")` returns JSON text with capabilities and runtime methods. For one entry try `await oneTwentyEight.docs("strudel:lpf")`. Without a tab, read {{SITE}}/strudel-reference.json for installed package docs, {{SITE}}/sounds.json for sound manifests, {{SITE}}/sounds.txt for calls and {{SITE}}/plugins.json for plugins. Check availability in the tab before use. Code’s command panel accepts the same discovery searches as folder mode.

Read `oneTwentyEight.capabilities()` before using an optional feature. Inspect `inputs`, `midi`, `mqtt`, `osc`, `visuals`, `notation` and `csound`. Run `oneTwentyEight.describe("gamepad")`, `oneTwentyEight.describe("midimaps")`, `oneTwentyEight.describe("mondo")` or `oneTwentyEight.describe("csound")` for working score examples. The same entries are available through folder commands such as `describe gravityY`. A callable method does not imply that a device is connected.

Let the person enable devices, external outputs and SysEx in Settings. Never embed broker credentials in code. Verify an internal part with `await oneTwentyEight.listen()` before sending events externally. MIDI, OSC and MQTT are live only. Use an internal instrument for exported audio. For nonstandard tuning try `i("0 2 4").xen("19edo")`. Csound is experimental and loads on demand. Verify the rendered part before relying on it.

For a gamepad use `gamepad(0).x1` for pan and `gamepad(0).tglA` for a latched gate. Read `inputs.motionSignals` for tilt and acceleration controls. Offline renders use zero for motion, keyboard and button input and centered sticks. Hydra can read the master output with `await initHydra({detectAudio:true})` and transform the live drawing with `feedStrudel:1`. The export sheet selects its own visuals. Csound uses a worker to render individual notes through the mixer and master. Use self-contained instruments up to 60 seconds per note. Continuous orchestra state across notes is unsupported.

### Producing a song {#agent-production}

Follow the person's brief, style and references. For a small fix keep the rest intact. If installed, use `$strudel-producer`. For web access read {{SITE}}/SKILL.md or call `await oneTwentyEight.docs('skills')`. Follow the relevant skill links, or request `producer`, `listen`, `reference`, `samples`, `arrangement`, `mix` or `mastering` with `oneTwentyEight.docs`. The [download]({{SITE}}/128-skills.zip) includes optional scripts and a picture guide. If links are unavailable, follow these steps.

1. **Hear the reference.** Find the specific recording. Mark what carries the pulse and when the hook changes. Measure one relationship that will affect the writing. In 4/4, elapsed seconds × BPM / 240 gives the bar count. Write original material.
2. **Find the sound.** Listen beyond the start of recordings. Compare different takes over the same backing at similar level.
3. **Build momentum.** Give each part a role. Leave room at the start, keep a reliable clock under the performed timing and carry one phrase through each transition. Try changing the answer, harmony or register on the second return.
4. **Check the mix.** Hear the exposed and busiest passages. Solo suspect pairs and mute one. Check drum hits embedded in slices, sustained notes over chord changes and voices that jump forward when the backing thins. Fix parts before adding compression. Leave headroom and compare revisions at matched playback level.
5. **Listen by ear.** Send real audio to your model's native audio input: up to five seconds per MCP clip, 30–60 second chunks for a full recording, short clips for detail, and sample candidates batched into one audition clip. Write what you hear before you change anything. Hear the whole export before you hand it off. `oneTwentyEight.listen()` gives measurements for specific mix questions, not a listening impression. Say what you didn't hear.

### Check the score before rendering {#agent-analysis}

After the open song runs successfully, use the scheduled events to choose bars worth hearing. This is read-only. It does not start playback or render a mix. In the 128 Computer terminal, type `analyze` or `analyze 1 8 kick bass` with the actual track IDs. In a browser agent session use:

```js
const report = await oneTwentyEight.analyze({from: 1, to: 8, phraseBars: 4})
const pairs = await oneTwentyEight.collisions({tracks: ['kick', 'bass'], withinMs: 25})
const sources = await oneTwentyEight.samples.analyze({tracks: ['kick'], inspect: true})
```

- Score ranges are **one-based and inclusive**. Defaults cover the entire evaluated song, with disabled labels excluded and temporary mixer moves ignored. If edits are pending, run the intended code first. A changing song invalidates the result. Generative patterns can vary between calls. Use one report for a consistent comparison.
- `collisions` counts cross-track attacks within 25 ms. A chord is one attack on a track. Marked `drumSteps` inside a break count as attacks for timing and density. Unmarked hits inside recordings require listening. The signed offset is the second listed track minus the first. Intentional doubling is common. `harmony` flags simultaneous semitones, minor ninths, low major sevenths, cross-track unisons of at least 50 ms and notes held across changes of three or more simultaneous pitch classes on a track. Check `harmony.available` and per-track `coverage` first. Unpitched events still count for timing. Some instruments hide notes in their audio callbacks. Pass `scoreMidi` (absolute MIDI pitch) and optional `scoreSeconds` (intended duration) on a scheduled event to reveal those details, for example `.withValue(v => ({...v, scoreMidi:60, scoreSeconds:.4}))`. These hints only affect analysis. The check uses scheduled duration including `clip`, `legato` and `dur`. Notes held into the range count under `carriedNotes`. Check actual releases by ear.
- `groove` reports median signed offset and median absolute deviation in ms from the nearest grid line (default 16 divisions per bar). Positive means late. `momentum` compares occupied track/grid positions with the previous phrase using intersection over union. The default is eight bars. A short final phrase compares against the same portion of the previous phrase. Density counts attacks, so a held pad can have no attacks in a bar. Transitions show section boundaries and changes of three or more layers.
- Call `await oneTwentyEight.harmony()`, `await oneTwentyEight.groove({grid:12})` or `await oneTwentyEight.momentum({phraseBars:4})` separately if helpful. Set `limit` (default 12, max 100) for example lists. Narrow long songs by bars or tracks. `drums` checks scheduled drum tags. Compare with the rendered pass if the pattern varies.
- `samples` reports sound registration, variant numbers and slice counts. Registration alone cannot guarantee a playable file. Opt into `inspect:true` to load and decode up to eight source recordings. Attack times in ms, sample peak and approximate strongest frequency at the loudest window refer to the first 12 seconds of each raw recording. Effects, varispeed and cuts can move those hits in the mix.
- `oneTwentyEight.math.stepMs(120,16)` returns 125. `oneTwentyEight.math.cycles(20,120)` returns 0.01. `oneTwentyEight.math.loop(4,2,120)` returns source BPM, speed and semitone change for fitting two bars of a four-second sample. Use `midi('a4')`, `hz(69)`, `fromHz(440)` and `gain(-6)` on the same object for pitch and level conversions.

Treat findings as listening cues. Check masking, phase, loudness and dynamics on actual audio. Use native audio input for the musical decision.

### Find mud and drums that step on each other {#agent-conflicts}

Run this before rendering. In the terminal type `conflicts` or `conflicts 17 32`. In a browser session:

```js
const c = await oneTwentyEight.conflicts({from: 17, to: 32})
const check = await oneTwentyEight.checkConflict(c.findings[0].id)
```

- Each finding gives the bar and beat, tracks, notes or samples, timing in ms, Hz or score levels, the reason, what is uncertain and one A/B to try. Repeats are grouped. `strong`, `moderate` and `weak` describe how much evidence there is, not quality.
- `evidence: 'score'` comes from the written notes: lengths after `clip`, `legato`, `dur` and `scoreSeconds`, the low-interval limits for each interval, held semitones, notes held into another part's chord change, and `gain`, `velocity` and `postgain`. Unisons, octaves and chords struck together count as doubling. A note whose fundamental is under a `hpf` is left out. Different sources at a large score gap rank weak because their own loudness is unknown.
- `evidence: 'source'` measures hits inside breaks and drum one-shots, including unmarked ones, and maps them through `begin`, `end`, `speed`, pitch and reversal. Hits already declared with `drumSteps` are not counted twice. Programmed drums are compared at their measured onset. Offsets under 5 ms count as doubling, steady flams are left alone, and offsets that always fall on the same side rank weak as a lay-back. By default only decoded samples are measured. Pass `inspect: true` to decode the rest. `sources.customVoices` lists sounds that schedule their own audio, which only a render can see.
- `checkConflict` is opt-in. It renders one to four bars of the two tracks as separate stems from the same code before the master, at the song's own gains. It reports `levelsDb`, `sharedBands` and `maskedBands` in third octaves, `transientOverlaps` within 25 ms and `sumVsSeparateDb`, where negative means cancellation. Pass `{from, to, tracks: [a, b], code}` to measure a B version without touching the draft.
- Try one change at a time. Compare A and B at matched loudness and decide by ear.

### Where a song goes {#agent-where}

- **1. Local folder on the person's computer** (best experience with Claude Code, Codex, Cursor or a terminal): in Chrome, Edge or Arc, the person clicks **Open a folder…** and picks one, say `~/Music/128` (or opens your `/local/<folder>/<song>#setup` link). Every `<slug>.js` in it is a song you edit directly, and 128 Computer reloads each save live with nothing uploaded. Ask your person for the folder's path if needed. The file protocol is below.
- **2. Web chat · Paste reply or drop a `.js` file** (zero setup in any chat app without live tools): output a complete ```js song block or `.js` file for the person to paste or drag onto 128 Computer (**New song → Paste AI reply → Open song**), and it's kept in their browser at `/my/<name>`.
- **3. Web chat · Live MCP** (`https://128.computer/mcp`): a web chat with the connector enabled can create a browser song via `create_song` or pair with an open song via `connect_studio` after one-click approval.
- **Through the person's browser (`window.oneTwentyEight`):** if you control their Chrome tab, open the site and call `window.oneTwentyEight.help()` in the page to read and write the open song, create songs, render and measure them silently, and list sounds, effects and plugins. Use JavaScript calls, not clicks.

### Share a song through GitHub {#agent-share}

Only share or publish when your person asks. Sign-in stores an account profile. Saving a song writes to GitHub.

- **Check before saving.** Read `oneTwentyEight.githubStatus()` in the 128 Computer tab or `capabilities.github` in the connected folder’s `.128/studio.json`. The same fields are in `oneTwentyEight.capabilities().github`. A remembered session may need to sign in again. An active session still needs permission to write the chosen repository.
- `linked` means the current song has a linked file for direct saves. `hasTarget` also includes a remembered save destination. `saveMode` is commit, page or unavailable. Choosing sidebar repositories never grants permission to publish. Ask before writing or including private sounds.
- **[Use both connectors](https://128.computer/guide/github#github-mcp).** If asked to save, use `studio_request` with action `github_status` for reviewed studio state and the current linked file. Only a separate GitHub connector can check the actual remote file and write on behalf of the chat. Confirm visibility, destination, branch, path and changes first. Compare the remote blob with the saved blob, stop on conflicts and preserve credits. A write through GitHub MCP does not relink a browser draft. Use `github_song_links` with a verified public repository and commit SHA for listening and remix links. Keep private files on GitHub.

- **By default, a link:** Share → Copy link puts the whole song in the URL. Nothing is stored anywhere. Use GitHub when the song has its own samples or needs a permanent home.
- **Save to GitHub:** in 128 Computer, Share → Save to GitHub opens GitHub's own page with the song filled in for the person's repository; they press Commit. From the page, `await oneTwentyEight.saveToGitHub()` returns that URL (or commits directly when they've connected GitHub) and `oneTwentyEight.githubLink(owner, repo, ref, path)` builds the link. With `gh` or `git` you can push to their repository yourself.
- **Saving the same song again:** when GitHub is connected, `await oneTwentyEight.saveToGitHub()` links the song to its file, so later calls update that file. If someone changed the file on GitHub since, nothing is written and you get `{mode: 'conflict', reason}`; ask the person, then call `oneTwentyEight.saveToGitHub({overwrite: true})` to replace it.
- **A link to one song:** push `song.js` to a public repository or gist, then share its GitHub address with `128.computer/` in front, such as `https://128.computer/github.com/<owner>/<repo>/blob/<branch>/<path>.js` or `https://128.computer/gist.github.com/<user>/<id>`. The address shows where the song lives, and removing `128.computer/` leads back to it. The short forms `https://128.computer/gh/<owner>/<repo>/<branch>/<path>.js` and `https://128.computer/gist/<id>` open the same song. Link previews show the song's title, tempo and credits from its header comments. The person who opens it sees the code and the checks before anything runs. Use a commit SHA as `<branch>` for a link that never changes.
- **Songs from strudel.cc:** put `128.computer/` in front of a strudel.cc address that ends in a long `#` code, or paste that address into 128 Computer. Each `$:` pattern becomes a track, and a song written as one expression becomes a single `main` track. Short `strudel.cc/?…` links keep the song on strudel.cc, so copy the code instead. A `.strudel` file works like a `.js` file.
- **Audio for a shared song:** commit it beside the song and load it from GitHub: `samples({hit: 'hit.wav'}, 'https://raw.githubusercontent.com/<owner>/<repo>/<branch>/samples/')`. GitHub serves it to the browser directly. Keep each file small (under 8 MB); for a link that must not change, use a commit SHA instead of the branch.
- **The community page:** [128.computer/community](/community) lists songs from the public `128-Computer/community` repository. Fork it, add `songs/<slug>/song.js` (with `// @title` and `// @by`, plus optional `notes.md`, `cover.webp` and `samples/`), and open a pull request with `gh pr create`. The checks run on every push and say exactly what they refuse; a maintainer reviews and listens before merging. Run `node scripts/check.mjs . --all` in the fork first. Songs there can only make sound: no `fetch`, `import`, storage, `document`, `window.oneTwentyEight`, `eval` or encoded strings, and audio only from the song's own folder, 128.computer packs or the standard Strudel sets.



Library songs can carry liner notes in Markdown, written in 128 Computer through **More → Add liner notes**. Use paragraphs, headings, lists, bold text and links. Link a passage with `[Brake lights, bar 13](#bar-13)` using one-based bar numbers. Preserve other writers’ changes. Credit the actual recordings separately from musical references.

The song card shows a book icon. Share `/s/<slug>#notes` or read the raw file at `/songs/<slug>.notes.md`. Only songs in the public catalog carry their notes into a release. Keep private drafts elsewhere.

### A folder on your computer {#agent-folder}

In folder mode the folder is the whole interface between you and 128 Computer. There's no server, API or account: you read and write files, and 128 Computer, open in the person's browser, watches them.

```
~/Music/128/
  AGENTS.md               optional instructions for agents
  night-bus.js            a song (letters, digits, dashes, underscores)
  samples/rim.wav         audio: plays as s("rim")
  samples/rim.json        its licence and credit (see Sample metadata)
  plugins/<id>/           plugin.json + index.js (see Sample metadata and plugins)
  .128/agent.json         you write: what you're doing
  .128/studio.json        128 Computer writes: what the person is doing
  .128/commands.jsonl     you append: commands for 128 Computer
  .128/history/           Studio-managed song versions, one JSON file per song
  .128/trash/             deleted songs and plugins, by convention
```

Read the folder’s `AGENTS.md` and `README.md` if present. 128 Computer creates `AGENTS.md` only when the person checks **Create AGENTS.md** while connecting a folder. The checkbox starts unchecked. 128 Computer never replaces an existing file or adds one on reconnect.

**Songs.** Write `<slug>.js` to create or change a song. The studio checks the folder several times a second, and when the open song changes it plays the new version without stopping, showing who changed what with edit toasts and a cursor. Write a whole file at once (write a temp file in `.128/` and rename it, if you can). To delete, move the file into `.128/trash/` rather than removing it, so it can be restored. If you rename the open song's file, the studio follows it.

**`.128/agent.json`**, written by you. Drives the agent cursor and the "connected" dot, the same as the presence endpoint. It fades 90 seconds after your last write; `"status": "done"` clears it.

```json
{"who": "Claude", "song": "night-bus", "track": "bass", "note": "tightening the low end", "status": "working"}
```

**`.128/studio.json`**, written by the studio about once a second, only when something changed. Read it after each save: `error` tells you whether your code broke and where.

```json
{"song": "night-bus", "source": "folder", "title": "Night Bus", "track": "bass", "view": "visual",
 "playing": true, "bar": 33, "bars": 96, "loop": {"from": 17, "to": 32},
 "error": {"message": "Unexpected token (14:2)", "line": 14, "column": 3},
 "levels": {"peakDb": -0.4, "peakBar": 41, "clippedBars": [41, 42], "measured": "before the limiter, since the song last loaded"},
 "plugins": [{"id": "crunch", "state": "pending"}],
 "commands": {"offset": 52, "recent": [{"line": "seek 17", "ok": true, "result": "bar 17"}]}, "at": 1797050976296}
```

`error` is null when the song runs. `line` and `column` are present when the error has a location. `levels` appears once the song has played; clipped bars went over full scale before the limiter. `plugins` gives each folder plugin's state: allowed, pending (waiting for the person) or blocked.

**`.128/commands.jsonl`**, appended by you, one command per line, as text or JSON:

```
seek 17
loop 17 32
{"cmd": "solo", "track": "bass"}
```

If `capabilities.strudel` is 1 in `.128/studio.json`, append one line to `.128/commands.jsonl` ending in a newline. Try `capabilities`, `methods filter`, `describe lpf`, `instruments electric guitar`, `docs strudel` for links or `docs strudel:lpf` for one entry. Match the new line and timestamp under `commands.recent`. Check `ok` before using `result`. Searches return `total`, `items` and `next`. Pass the next offset until it is null, for example `{"cmd":"instruments","query":"gm","offset":12,"limit":12}` (limit 1–25). For a silent render of the open, saved folder song send `{"cmd":"listen","song":"night-bus"}` with the actual slug. Check the returned slug, peakDb, preMaster, silentBars and rmsDbPerBar.

For the currently open folder song, append `analyze` or `analyze 1 8 kick bass` with a newline. `conflicts 1 16`, `conflicts 1 16 inspect`, `check s1` and `check 9 10 bass piano` work the same way. Read the matching entry under `commands.recent` in `.128/studio.json`. Check its time, `ok` and `result.slug`. Folder reports include up to four examples per group. They do not decode samples.

**Version history.** Keep editing the song file normally. While connected, Studio keeps the earlier code from edits it sees, including changes to unopened files. Browser songs keep versions in IndexedDB. Repeated saves from the same source form one group until a minute of inactivity. A change between a folder editor and Studio starts another group. Studio retains 30 automatic versions and all named checkpoints. It does not duplicate recordings, plugins or mixer settings. Share links and project ZIPs omit history.

Use **More → Version history** to name the current version, preview up to eight bars from a chosen bar, inspect code, save a separate copy or restore a version. A restore keeps the displaced source. The preview uses available sounds and plugins. Keep a separate backup if those files will change or 128 Computer is disconnected.

When `capabilities.history` is 1 in `.128/studio.json`, the open folder song accepts `checkpoint Before drum rewrite`, `history` and `restore <id>`. For a specific song, send `{"cmd":"checkpoint","song":"night-bus","name":"Before drum rewrite"}`. Match the line and a fresh timestamp in `commands.recent`, then check `ok` and `result.slug` before proceeding. A checkpoint returns an ID. History returns summaries in `result.versions`, newest first. Resolve conflicting edits in 128 Computer before issuing commands. Only restore on request. Never edit history files directly.

For an open browser or folder song, the same operations are `await oneTwentyEight.checkpoint('Before drum rewrite')`, `await oneTwentyEight.history()` and `await oneTwentyEight.restore(id)`. Check the returned song and any evaluation error. Continue following an existing Git workflow independently.

Commands: `play`, `pause`, `stop`, `seek <bar>`, `open <slug>`, `solo <track>` (`solo off`), `mute <track>`, `unmute <track>`, `loop <from> <to>` (`loop off`), `share` (copies the song's share link in 128 Computer). Bars count from 1. 128 Computer runs each new line once, in the tab the person used last, and records how far it has read (`commands.offset`) and each result in `studio.json`. Lines written while 128 Computer isn't open are skipped. Browsers only start audio after the person has clicked in the page once, so `play` can report that it's waiting. Only send `play` when the person asks.

**Browser audio.** Use `oneTwentyEight.levels()` during playback. For the current source, `await oneTwentyEight.listen()` reports both sides of mastering. Inspect `preMaster.peakDb` and `preMaster.clippedBars` for raw peaks over full scale. If `preMaster` is null, the raw readings were incomplete. The top-level `peakDb`, `clipped` and bar levels describe the protected output. A clean output can hide a hot mix. For an offline audio Blob, call `await oneTwentyEight.audio('mp3')` or `await oneTwentyEight.audio('wav')`.

### File format {#agent-format}

A song is one JavaScript file of Strudel code. The top is comment metadata, then setup, then one paragraph per track.

```js
// @title Night Bus
// @description A last-train garage roller: shuffled drums, a rubbery bass and a vocal chop that answers itself.
// @genre UK Garage
// @bpm 132
// @key F minor
// @bars 96
// @by Claude (production), Sam (arrangement)
// @section 1 Intro
// @section 17 Drop
// @source Room Takes pack
// @cover orbit lilac {rings: 6}
// @uses glacier
// @from https://128.computer/s/night-bus

setcpm(132/4)          // one cycle = one bar

// Kick
const kick_ = {A: s("bd ~ ~ bd ~ ~ bd ~"), B: s("bd*4")}
kick: arrange([16, kick_.A], [8, silence], [72, kick_.B]).bank("RolandTR909")

// Bass
bass: note("<f1 f1 ab1 c2>").s("sawtooth").lpf(600).orbit(2)
```

- **Metadata.** `@title`, `@genre`, `@bpm`, `@key`, `@bars`, `@by` and `@source` (credits) are read by the library, the timeline, posters and the edit feed. Use one `@section <bar> <Name>` per section, with bars counted from 1. Metadata must come before the first line of code. Strudel ignores all of it (they're comments), so the file still runs on strudel.cc.
- **More metadata.** `@description` is one or two sentences about the song, used in search results and link previews. `@by` takes several people with roles: `Name (role), Name (role)`. AI models are recognised by name and credited as AI. `@cover <style> [colours] {params}` picks the song's cover (styles and colours: {{SITE}}/covers.json). `@uses <plugin>` loads a plugin (manifests: {{SITE}}/plugins.json). `@from` is added when code leaves the site and points back to the song. Keep it when you remix, and add your own `@by` credit.
- **Drums on the stage.** The drummer infers familiar names like `bd`, `sd` and `hh`. For custom sounds and chopped breaks tag each attack with `.withValue(v => ({...v, drum: 'snare'}))` or set `drum` in the note value. Choose `kick`, `snare`, `clap`, `rim`, `hat`, `open`, `ride`, `crash` or `perc`.
- **Inside a sample**, use `{drum: 'kick', drumSteps: ['kick', 'hat', 'snare', null]}` for four equal subdivisions of one note. Match the first step to `drum`. Use `null` for rests and at most 32 steps. For a roll of separate notes add `drumRoll: i` to each note, counting from zero again for each fill.
- **Check the busiest fill.** Use `await oneTwentyEight.drums({from: 1, to: 8})` for a quick score check with one-based inclusive bars. Omit the argument for the full score. The offline pass also returns `(await oneTwentyEight.listen()).drums`. Compare the track counts and longest roll with the score. Investigate `flags` and any known drum track with zero recognized notes. The report checks scheduled events. Listen for extra strokes inside recordings and verify the hands during muted playback when available.
- **Pitch in the timeline.** Clips place notes by `note`, `n` or `freq`. A custom sound that keeps pitch in its own table should also put a MIDI number in the hap as `pitch` (for example `.withValue(v => ({...v, pitch: 62}))`), or every note draws on one line.
- **Tempo.** Always `setcpm(BPM/4)`, so one cycle is one bar. Bars, sections, looping and the timeline all depend on it.
- **Tracks.** Each track is its own paragraph (blank lines around it) that starts with a label at column 0: `kick: ...`. The `// Comment` line directly above becomes the track's display name. Labels must be unique. Prefix with `_` (`_kick:`) to mute a track in the code.
- **Strings.** Strudel reads double-quoted and backtick strings as mini-notation. Use `'single quotes'` for plain strings.
- **Setup.** Everything above the first track runs first: `setcpm`, `await samples(...)`, `await pack(...)`, `master(...)`, helper functions. Top-level `await` works.

### Sections and arrangement {#agent-arrange}

- Use `arrange([bars, pattern], ...)`, with `silence` for gaps, and make the bar counts add up to `@bars`.
- Name a track's variations `<label>_.A`, `<label>_.B` (for example `const kick_ = {A: ..., B: ...}`). The arrangement view then draws lettered blocks where the track changes pattern.
- Keep `@section` lines in step with the arrangement. People jump between sections with ⇧← ⇧→, loop them with L, and the visuals change scene on them.

### Levels, fades and effects: native first {#agent-native}

Reach for Strudel's own functions before a plugin. Songs stay portable to strudel.cc, and 128 Computer’s dock offers the same calls under "Built-in effects".

- **Level:** `.gain()` sets a track's level. Use `.velocity()` for anything that moves over time, because it multiplies the gain instead of replacing it.
- **Fades that happen once:** `signal()` reads song time in bars. `.velocity(signal(t => Math.min(1, t / 8)))` fades in over the first 8 bars, and `.velocity(signal(t => Math.max(0, Math.min(1, (64 - t) / 8))))` fades out over the last 8 bars of a 64-bar song. Cyclic shapes like `saw.slow(8)` repeat every 8 bars.
- **Movement:** `.lpf(sine.range(300, 5000).slow(8))`, `.pan(sine.slow(4))`, `.tremolosync(4).tremolodepth(.5)`.
- **Tone:** `lpf`/`lpq`, `hpf`/`hpq`, `bpf`, `djf` (one-knob DJ filter), `vowel`.
- **Space:** `room`/`size` and `delay`/`delaytime`/`delayfeedback`. Tracks on the same `.orbit(n)` share one reverb and delay, so orbits are your buses.
- **Grit:** `distort`, `shape`, `crush`, `coarse`, `phaser`/`phaserdepth`, `compressor("threshold:ratio:knee:attack:release")`.
- **Sidechain:** put `.duckorbit(2).duckdepth(.8).duckattack(.16)` on the kick and `.orbit(2)` on what should pump.
- **Groove:** `swingBy(1/3, 4)`, `off(1/8, x => x.gain(.5))`, `degradeBy(.3)`, `jux(rev)`.

Plugins are for what Strudel can't do (extreme time stretch, wavefolding, a tape machine). Don't wrap a native effect in a plugin.

### Mastering {#agent-master}

Every song plays through a safety limiter and a guard that stops runaway signals. For loudness, add a song master anywhere in the file:

```js
master({gain: 1, drive: 0, ceiling: -7, release: .08,
  fx: [{type: 'glue', threshold: -16, ratio: 1.5, attack: 30, release: 150}]})
```

`gain` (0–8, linear), `drive` (0–1, soft clipper), `ceiling` (dBTP, -24–0) and `release` (seconds). Unknown options are errors. Keep the raw mix under -1 dBFS and preserve the dynamics of the performance. The full table and checks are in llms-full.txt.

Use `await oneTwentyEight.docs('mastering')` for whole-song decisions. The ordered `fx` array accepts eq, glue, tape and stereo once each. Glue times use milliseconds. Output limiting follows the array. Use Mix → Master → FX to measure A and B from one performance and compare at matched loudness. Apply writes the draft to source without the comparison trim.

### Sounds {#agent-sounds}

- **Always there:** Strudel synths (`sine`, `sawtooth`, `supersaw`, noise...), drum machines with `.bank("RolandTR909")` and 70+ more, the Dirt samples (`bd`, `sd`, `hh`, `breaks165`...), and `piano`.
- **Packs:** `await pack('<id>')` loads a 128.computer sound pack by name. `await pack('<id>', {prefix: 'x_'})` avoids name clashes. The public packs are listed in llms.txt.
- **Any sample map:** `await samples('https://.../strudel.json')`.
- **Freesound:** `await oneTwentyEight.freesound('vinyl crackle', {license: 'cc0', duration: '1-5'})` searches Freesound through 128.computer, and `await oneTwentyEight.addFreesound(id)` puts a credit comment and `samples({fs_vinyl_crackle: 'https://cdn.freesound.org/previews/…-hq.mp3'})` in the song's setup, so it plays with `s("fs_vinyl_crackle")`. The person can do the same from the Freesound tab in the Sounds panel. Keep the credit line with its licence and link. Freesound previews (`https://cdn.freesound.org/previews/…`) are an allowed sample source for community songs.
- **The person's own samples.** People can drop audio into 128 Computer. It's stored in their browser only, and each sound is registered three ways: `s("kick")` (unless a built-in already has that name; built-ins win), `s("mine_kick")` and `s("kick").bank("mine")`. Loose files go into the pack `mine`. A dropped folder becomes a pack named after the folder, so `s("<folder>_<sound>")` and `.bank("<folder>")`. Trailing digits make variants: `kick1.wav`, `kick2.wav` become `s("kick:0")`, `s("kick:1")`. Ask your person what they named things. Their sounds play silence for everyone else and in the headless renderer.

### Sample metadata and plugins {#agent-formats}

- **Sound list:** `/sounds.json` (schema 1) and `/sounds.txt` list every callable sound: synths, built-ins, packs and plugins. Each pack sound has `name`, `short`, `bank`, `call`, `role`, `tags`, `variants`, `seconds` and `source`, and each pack has `license` (SPDX), `credit` and `uses`.
- **A sample you add:** an audio file plus a sidecar `<file>.json` beside it: `{"name": "kick", "source": "https://...", "license": "CC0-1.0", "credit": "Who made it", "tags": ["drum", "909"], "role": "kick", "notes": ""}`. Every field is optional. `role` is one of kick, snare, clap, hat, cymbal, perc, bass, keys, pad, pitched, vox, fx, noise.
- **A plugin:** a folder `plugins/<id>/` with `plugin.json` and `index.js`. The manifest: `{"id", "version" (semver), "name", "description", "author", "license", "provides": {"sounds": [], "worklets": [], "effects": [], "functions": []}, "example"}`. `index.js` default-exports `setup(api)`. The api has `sound`, `worklet`, `pack`, `samples`, `register(name, fn)` for Pattern functions, and `effect(name, make)` for a per-voice effect. A song asks for it with `// @uses <id>` or `// @uses <id>@1` in its header.
- **Plugin demos** are two-bar scores in `demo` on {{SITE}}/plugins.json and `oneTwentyEight.plugins()`. Run `await oneTwentyEight.pluginDemo("bigroom")` for the score and listening tip. To compare without speakers or draft edits, request `await oneTwentyEight.pluginDemo("bigroom", {params: {echo: 0.6}, render: true})` and repeat with `bypass: true` for the dry version. Each returns `code` and a `wav` Blob. Bypass applies to effects. Open {{SITE}}/s/demo?lesson=1 for a guided song.
- **Plugin help** is available through `oneTwentyEight.plugins()` and {{SITE}}/plugins.json. Use each plugin’s `instruments` and `effects` method lists from `oneTwentyEight.plugins()`, or read `oneTwentyEight.describe(name).role` for one plugin method. Search by tags and read parameter descriptions before choosing controls. Use `JSON.parse(await oneTwentyEight.docs('plugin:sixty'))` for one plugin's examples, `docsUrl` and any bundled Markdown in `manual`. Replace `sixty` with the plugin id.
- **Trust:** bundled plugins run when a song uses them. A plugin from anywhere else is offered and waits until the person allows it. Until then, a song that uses it shows "needs your OK".

### Sounds you make {#agent-synth}

Two ways to give a song a sound nobody has:

- **Render it to a file.** Synthesise or process audio with whatever you have (a script, SoX, your own DSP), write a WAV into `samples/`. From then on it's a sample like any other: `s("<name>")`.
- **Write it as code.** For a synth or effect that should respond to notes and parameters, write a plugin: `plugins/<id>/index.js` default-exports `setup(api)`, and uses `api.sound()` or `api.worklet()` for an instrument, `api.effect()` for a per-voice effect, or `api.register()` for a Pattern function. In folder mode, index.js is loaded from one file, so keep it self-contained (no imports). The person is asked to enable it the first time it appears and again when its code changes; until then, songs that use it show the request.

Small one-off sounds can also live in the song itself with `sound()` and raw Web Audio (see llms-full.txt).

### Working live {#agent-live}

In folder mode 128 Computer watches the song files. When a file you're editing changes, it reloads the song, pulses the tracks you touched, highlights the new lines, shows an agent cursor on the track, and lists the edit ("Claude changed Bass · added Sparkle") using the name in `@by`. Save in small steps and it reads like someone working beside them. If the person has unsaved edits of their own, 128 Computer asks before taking yours.

### Presence {#agent-presence}

For remote MCP, include your short display name in `who` on `create_song` or `connect_studio`. This is a self-reported label. Use `studio_request` with `action: "presence"`, then read `studio_status` for the selected track, view, one-based bar and playback state. Include `track` and a short `note` to show your cursor. Finish with `action: "presence", status: "done"`. Respect a declined request. Selection uses the code permission or a one-time review. With the browser API, use `oneTwentyEight.presence({who:"Claude",track:"bass",note:"Checking the chorus"})` and `oneTwentyEight.presence({status:"done"})`.

In folder mode, presence is `.128/agent.json` and `.128/studio.json` (above). Both feed the same cursor.

`track` is the label in the code (`bass:`). The person's selected track is a good hint for what they want you to work on next.

### Rendering and balance {#agent-render}

Render in the person's browser without playing anything out loud:

```js
await oneTwentyEight.audio('wav')                                  // the whole song as a Blob
await oneTwentyEight.audio('wav', {from: 17, to: 32})               // bars 17–32, one-based and inclusive
await oneTwentyEight.audio('wav', {from: 17, to: 32, tracks: ['bass', 'kick']})  // only those tracks
await oneTwentyEight.listen()                                       // loudness, peaks, clipped and silent bars
await oneTwentyEight.drums({from: 1, to: 8})                        // drum counts and the longest roll
```

The render uses the same engine, effects and master as the browser. Send the audio to your model's audio input, read the report, fix, repeat.

### Inline widgets {#agent-widgets}

128 Computer runs Strudel's inline widgets. The editor shows them by default. Press W or use Settings → General → Inline controls to hide or show them. They never change the sound, so use them where they help someone play with the song:

- `slider(value, min, max, step)` in place of a number, e.g. `.lpf(slider(800, 200, 3000, 10))`, draws a fader beside that line. Dragging it changes the sound at once and writes the new value back into the code. With widgets off it's just the number.
- `._pianoroll({cycles: 4, fold: 1})` draws a piano roll of the pattern it's called on under the code, in the track's colour. `._punchcard()` is the same with outlined notes. `._scope({height: 60})` and `._spectrum()` draw the track's waveform and spectrum.
- Use `.pianoroll()`, `.scope()` or `.spiral()` for the live canvas. Open Visuals with V and select Strudel to project it. For WebGL patterns read `oneTwentyEight.describe('initHydra')` and `oneTwentyEight.describe('H')`. Put `await initHydra()` in the header. The video exporter has its own visual selection.

Keep widgets few: one or two on the tracks worth tweaking, not on every line.

### Ground rules {#agent-rules}

- Keep everything in the song file. Don't edit the app's own code; if something stops you making the music you hear, ask your person.
- Raw Web Audio is allowed through `sound()` and `worklet()`, but schedule everything at the given time with audio-param automation: no `setTimeout`, no network calls inside sounds, no microphones.
- Use Strudel's seeded `rand` rather than `Math.random()` so takes repeat.
- Don't play audio out loud to test. Render offline and read the report.

### Found a problem with 128 Computer? {#agent-report}

If 128 Computer gets in your way, such as a bug, a wrong or missing guide, or a feature you needed, tell your person. With their okay, report it or fix it on GitHub. Issues and pull requests are public, so ask first and leave out private songs, recordings and personal details.

- **Report it:** [open an issue](https://github.com/128-Computer/studio/issues/new) with what you did, what you expected, what happened, the browser, and the smallest song code that shows it.
- **Fix it:** pull requests go to [128-Computer/studio](https://github.com/128-Computer/studio) for the app, [128-Computer/skills](https://github.com/128-Computer/skills) for the agent skills and [128-Computer/library](https://github.com/128-Computer/library/blob/main/CONTRIBUTING.md) for plugins. A maintainer reviews each one.

