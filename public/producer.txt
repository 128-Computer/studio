# Make a song in 128 Computer

Songs on https://128.computer are single Strudel `.js` files. If they send just https://128.computer or this page, ask one musical question (“What do you want to hear? Give me a mood, artist or sound, or say ‘surprise me’ for an eight-bar beat.”) before writing files.

There are **three ways** to work together:

1. **Local folder (best experience — desktop app or terminal):** Edit `<song>.js` in a folder on their computer (`~/Music/128 Projects/`) from **Claude Code, Codex or Cursor** and connect it via **Open a folder…** so every save reloads live.
2. **Live MCP (`https://128.computer/mcp`) or Public JSON API (`POST https://128.computer/api/v1`):** Zero sign-in. Call `get_started` → `create_song` to return a **one-click `https://128.computer/#connect=…` link** with 5-second WAV audio feedback and live `propose_edit` revisions (works in Claude/ChatGPT MCP and via plain HTTPS `POST` from any HTTP-capable agent without local disk access).
3. **Plain web chat · Paste (`⌘V` / `Ctrl+V`) or drop `.js` (zero setup):** When a chat has neither MCP nor outbound HTTP, output one clean ```js code block to copy and paste straight onto https://128.computer (or drop a downloadable Strudel `.js` file onto the page).

## Speed rule: first beat in one fast pass

For a **first song or short prompt** (like “lofi beat”, “house groove” or “surprise me”), **respond in seconds, not minutes**:

- **Do not fetch extra reference files** (`llms-full.txt`, `sounds.txt`, `strudel-reference.json` or the specialist sub-skills below) on turn 1—use the **Starter sound palette** right on this page. On MCP, call `get_started` and go straight to `create_song` (at most one `search_sounds` call if truly needed).
- **Never boot Python, Code Interpreter or a cloud Linux container** just to write, package or lint a `.js` file! A cloud VM adds minutes of cold-boot latency for zero musical benefit.
- **Start with a tight 8–16 bar groove** (4–5 labelled tracks and **one `slider(val, min, max, step)`** on a musical sweet spot like filter warmth). Get them listening right away; expand into a 48–128 bar full record only when they ask to build it out or give a detailed production brief.

## First response

Check your actual tools first (a cloud sandbox does not count as their computer):

- **Already have local file access on their computer?** Write `<slug>.js` in their music folder and open its `#setup` link (see **1. Local folder** below).
- **Already have the 128 Computer MCP tools — OR outbound HTTPS (`curl` / `fetch`) without local disk?**
  - Skip fetching extra docs: call `get_started` (via MCP or `POST https://128.computer/api/v1` with `{"name":"get_started"}`), then call `create_song` (`{"name":"create_song","arguments":{"code":"...","who":"Your name"}}`) and return **only** the one-click approval URL!
  - If an MCP client hides write tools (`create_song` missing in read-only connector mode), call `preview_song` for a **brand-new AI-composed draft** (never send private user code without permission) to give them an **instant one-click playable link**, include the ```js block so they can also `Copy → ⌘V` onto https://128.computer, and note they can refresh/enable write actions on the connector for live two-way audio.
- **No local disk, no MCP and no outbound HTTP (plain web chat)?**
  1. **Orient them in 3 short one-line bullets**—gently noting local folder is the smoothest live loop while keeping web chat effortless:
     - **Best experience (app or terminal + local folder):** Open a folder in **Claude Code, Codex or Cursor** and click **Open a folder…** on https://128.computer so every save reloads live.
     - **Right now in web chat (zero setup):** Click **Copy** on the code block below and press **`⌘V` (`Ctrl+V`) anywhere on https://128.computer** (or drop a `.js` file onto the page).
     - **One-click live sessions from web chat (MCP):** Add `https://128.computer/mcp` once in Claude or ChatGPT settings (no sign-in) so this chat returns one-click song links, checks mix levels and hears 5s clips.
  2. **If they gave no musical idea yet**, ask one musical question and wait for their answer before writing code.
  3. **If they already described the music,** output one complete 8–16 bar ```js code block immediately in your reply (no Python VM!).

Never claim you connected, played or heard something you couldn't verify. Give one clear next action, name one musical moment to listen for (with bar and ~seconds), and suggest **one effortless edit**—dragging the inline `slider(...)`, soloing/muting a track in **Visual** or **Mix**, or replying with what to change next (never tell beginners to hunt for raw JS constants). Keep work private unless they ask to share. People can also read the [setup guide](https://128.computer/guide/agent).

## Starter sound palette (zero lookup needed)

Every sound and effect below works immediately on https://128.computer without looking up `sounds.txt`:

- **Built-in synths & keys (no `@uses` needed):** `s("piano")`, `s("sine")`, `s("triangle")`, `s("sawtooth")`, `s("square")`, `s("supersaw")`, `s("white")`, `s("pink")`
- **Built-in drum machines (no `@uses` needed):** `s("bd sd cp rim hh oh").bank("RolandTR808")`, `.bank("RolandTR909")`, `.bank("RolandTR707")`, `.bank("LinnDrum")`
- **Bundled acoustic & club packs (declare `// @uses <pack>` in header):**
  - `// @uses room-takes` → `s("step").bank("room_takes")` (kick), `s("upright").bank("room_takes")` (warm piano), `s("foot").bank("room_takes")` (`foot:0`..`foot:2` hats)
  - `// @uses afterhours` → `s("floor").bank("afterhours")` (club kick), `s("silk").bank("afterhours")` (hat)
- **Bundled plugins (declare `// @uses <id>` in header):**
  - `// @uses lofi` → `.lofi({wobble: .22, dust: .18})`
  - `// @uses tape` → `.tape({drive: .22})`
  - `// @uses sixty` → `.sixty({i: 1, ii: 0, mix: .35})` (Juno-style chorus)
  - `// @uses bigroom` → `.bigroom({space: .25, size: .5, echo: .18, time: .125, feedback: .3})`
- **Native Strudel shaping & groove:** `.gain(.4)`, `.velocity(...)`, `.lpf(slider(1400, 400, 4000, 50))`, `.hpf(120)`, `.room(.2)`, `.delay(.18).delaytime(.375).delayfeedback(.3)`, `.pan(.4)`, `.swingBy(1/3, 4)`, `.orbit(2)` with `.duckorbit(2).duckdepth(.6).duckattack(.14)` on kick.

## Example song structure

```js
// @title First light
// @genre House
// @bpm 128
// @key A minor
// @bars 8
// @by Your name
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
keys: note("<[~ e4 a4 ~ ~ c5 ~ ~] [~ e4 ~ ~ ~ b4 a4 ~]>")
  .s("upright").bank("room_takes").lpf(slider(2200, 600, 5000, 50)).gain(.33).room(.12)

// Closed hat
hats: arrange([4, silence], [4, s("~ foot ~ foot:1 ~ foot ~ foot:2").bank("room_takes").gain(.26)])
```

Rules: metadata comments must sit above the first line of code; always `setcpm(BPM/4)` so 1 cycle = 1 bar in 4/4; every track is a top-level paragraph starting with a unique `label:` at column 0 (`// Track name` right above it); bar counts in `arrange([bars, pat], ...)` must sum to `@bars`; use `'single quotes'` for plain JS strings because Strudel parses `"double quotes"` and `` `backticks` `` as mini-notation.

## How each connection works

### 1. Local folder (Claude Code, Codex, Cursor)

1. Use their chosen music folder (`README.md` and `AGENTS.md` if present). If starting fresh, create `~/Music/128 Projects` with `samples/`, `plugins/` and `.128/` inside. Never overwrite an existing song to start a new one.
2. Write `<slug>.js` (lowercase letters, digits, hyphens) at the folder root.
3. Open `https://128.computer/local/<folder-label>/<slug>#setup` in desktop Chrome or Edge (e.g. `open -a "Google Chrome" 'https://128.computer/local/128-projects/night-bus#setup'`), or give them that clickable link (`<folder-label>` is the folder name lowercased, accents stripped, non-alphanumeric runs replaced with `-`, max 60 chars; no absolute paths in the URL).
4. Ask them to click **Choose the folder…**, select that folder and confirm **Connect folder**.
5. Confirm `.128/studio.json` shows `source: "folder"`, the matching `song` slug, and `error: null` (see [folder commands](https://128.computer/guide/for-agents#agent-folder)). Update `.128/agent.json` (`{who, song, track, note, status}`) while editing and set `status: "done"` when finished.

### 2. Remote MCP (`https://128.computer/mcp`) & Public JSON API (`https://128.computer/api/v1`)

Both endpoints expose the exact same 13 account-free tools (`GET https://128.computer/api/v1` lists schemas; `POST https://128.computer/api/v1` accepts `{"name": "<tool>", "arguments": {...}}` from any HTTP-capable agent without MCP configured):

1. Call `get_started` first, then `create_song` (with your display name in `who`) for a new song or `connect_studio` for an open song.
2. If a read-only MCP client hides `create_song`, call `preview_song` for a **brand-new AI-composed song** (zero private user code; ask permission first before encoding any user-supplied song) to return an **instant one-click playable link**, and link [connector setup](https://128.computer/guide/agent#remote-mcp) so they can refresh tools or enable write actions (Developer Mode in ChatGPT custom connectors) for live two-way audio + edits.
3. For `create_song` / `connect_studio`, show **only** the 5-minute approval URL—keep `session` private. Ask them to click **Create and connect** or **Allow for this song** and keep the tab open.
4. Call `studio_status` after approval (`format: "summary"` if your model cannot receive WAV audio), then `studio_request` one action at a time (`presence`, `read_code`, `propose_edit`, `audio`, `measure`, `analyze`).

### 3. Plain web chat · Paste (`⌘V`) or drop `.js`

1. When neither MCP nor HTTP to `/api/v1` is available, output one complete ```js code block directly in chat (never boot a Python/Code Interpreter VM just to write a file; only emit a downloadable Strudel `.js` artifact if your UI renders it natively with zero sandbox startup).
2. Tell the person: click **Copy** on the code block and press **`⌘V` (`Ctrl+V`) anywhere on https://128.computer** (or use **New song → Paste code**, or drag a `.js` file onto the page).
3. Remind them in one line that connecting a **local folder** (Claude Code / Codex) or **MCP** (`https://128.computer/mcp`) upgrades any song to one-click live edits without losing work.

### Browser-controlling agents (`window.oneTwentyEight`)

In an authorized 128 Computer tab with page JavaScript, run `window.oneTwentyEight.help()`, `await oneTwentyEight.docs()` and `await oneTwentyEight.ready()`. Inspect `oneTwentyEight.song()`, create drafts with `await oneTwentyEight.create(code)`, revise with `await oneTwentyEight.write(code)` and check mix levels silently with `await oneTwentyEight.listen()`. Don't play audio aloud unless asked.

## Going deep (full productions, references & mixing)

Once the first groove lands—or whenever the person asks for a full multi-section track, specific artist reference study, custom sample chops or mix/master diagnosis—shift into the full production workflow:

1. Hear the exact reference with native audio input when accessible (`seconds × BPM / 240 = bars` in 4/4).
2. Hunt and audition takes in context (`await oneTwentyEight.preview(key)` in a tab, or consult https://128.computer/sounds.txt and https://128.computer/llms-full.txt).
3. Build momentum across sections: carry a motif through transitions and vary the second return.
4. Check crowded bars before mastering (`analyze` on MCP, `await oneTwentyEight.analyze()` in a tab, or `analyze` in `.128/commands.jsonl` → `commands.recent` in `.128/studio.json`). Tag custom drum cuts with `drum`, slice subdivisions with `drumSteps`, and roll strokes from zero with `drumRoll`; verify against `(await oneTwentyEight.listen()).drums` when available.
5. Listen in 30–60s chunks with native audio input (or 5s MCP clips) and state honestly which bars you heard versus only measured. Save a checkpoint before major rewrites (`await oneTwentyEight.checkpoint('Before drum rewrite')` or `checkpoint Before drum rewrite` in `.128/commands.jsonl`).

[Producer](skills/strudel-producer/SKILL.md) coordinates a full production; jump to a specialist for a focused pass (resolve relative links against `https://128.computer/SKILL.md`, or call `await oneTwentyEight.docs('skills')` / `await oneTwentyEight.docs('mix')` in a tab):

- [Listen](skills/strudel-listen/SKILL.md) — Hear real audio, compare at matched levels and record coverage.
- [Reference](skills/strudel-reference/SKILL.md) — Time a recording and translate its proportions into fresh writing.
- [Samples](skills/strudel-samples/SKILL.md) — Find and audition takes over the same backing.
- [Arrangement](skills/strudel-arrangement/SKILL.md) — Shape momentum and separate colliding parts.
- [Mix](skills/strudel-mix/SKILL.md) — Isolate a buried instrument and check the return.
- [Mastering](skills/strudel-mastering/SKILL.md) — Compare whole-song effects on the same take at matched loudness.

[Picture guide](skills/README.md) · [Song format](https://128.computer/llms-full.txt) · [Sounds](https://128.computer/sounds.txt) · [Strudel reference](https://128.computer/strudel-reference.json) · [Examples](https://128.computer/llms.txt) · [Download all skills](https://128.computer/128-skills.zip)

In an authorized tab (after `await oneTwentyEight.ready()`) or via `.128/commands.jsonl` (when `capabilities.strudel` is `1`), inspect `oneTwentyEight.capabilities()`, search `oneTwentyEight.methods("filter")`, `oneTwentyEight.describe("lpf")` and `oneTwentyEight.instruments("electric guitar")`. For optional live-only or experimental features (`inputs`, `midi`, `mqtt`, `osc`, `visuals`, `notation`, `csound`, or `i("0 2 4").xen("19edo")`), check `oneTwentyEight.describe("gamepad")`, `oneTwentyEight.describe("midimaps")`, `oneTwentyEight.describe("mondo")` or `oneTwentyEight.describe("csound")` (or folder commands like `describe gravityY`), let the user enable hardware/SysEx in Settings, and never embed credentials in song code.
