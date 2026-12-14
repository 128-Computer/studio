# 128.computer · Start here

For people, open [Set up your agent](https://128.computer/guide/agent). Send your AI https://128.computer and a musical idea. Offline, give it [SKILL.md](../SKILL.md). Use Producer for a full song or choose a specialist from that file for a single task. There are three simple ways to connect: (1) **best experience** — open a local music folder in a desktop app or terminal (Claude Code, Codex, Cursor) and connect that same folder in 128 Computer so every save reloads live; (2) **web chat, zero setup** — ask Claude or ChatGPT on the web for a `.js` song file and drag it straight onto https://128.computer; or (3) **web chat, live MCP** — [add the 128 connector](#connect-a-web-chat) at `https://128.computer/mcp`. If your chat cannot open links, attach the relevant Markdown files or paste their contents. Keep private material local.

For file agents, unzip into a dedicated folder and point the agent to SKILL.md. For optional Codex discovery, inspect the files, then copy the seven adjacent strudel-* folders from skills/ into your Codex skills directory (normally `~/.codex/skills/`). Preserve any existing customizations. Start a fresh session and ask for `$strudel-producer`. Other agents can read the files directly. The website never installs skills on your computer.

Tools are optional. Listening clips use Python 3, ffmpeg and ffprobe. Phrase analysis adds NumPy and SciPy. The score checker uses Node and executes the song. Only run it on trusted local code. Review scripts before use. A model needs audio input to hear any of these files.

For an eight-bar test, open **New song → Choose file…** and select [First light](first-light.js). Check that the kick drops out for bar 4 and returns with the hat on bar 5. 128 Computer loads the Room Takes pack for this example.

With access to the tab, run `await oneTwentyEight.ready()` once. Check `oneTwentyEight.capabilities()`, find calls with `oneTwentyEight.methods("filter")`, read `oneTwentyEight.describe("lpf")` and search `oneTwentyEight.instruments("electric guitar")`. Use the returned call and any `uses` header. `await oneTwentyEight.preview(key)` returns a WAV without playing aloud or changing the song. With folder access, check `capabilities.strudel` in `.128/studio.json`, append `capabilities`, `describe lpf`, `instruments electric guitar` or `listen` as individual lines to `.128/commands.jsonl`, and read the matching new `commands.recent` results. Without a connection, consult the [Strudel reference](https://128.computer/strudel-reference.json) and [sound calls](https://128.computer/sounds.txt).

## One edit in [Iron Bend](https://128.computer/s/iron-bend)

In **Visual**, click **Underneath** at bar 7 and press **L**. The yellow band shows the part that will repeat.

![Iron Bend in Visual with the playhead at bar 7 and a yellow loop over Underneath](../guide/visual.png)

Open the arrow beside **Double skin**. Drag the kick level from 1.103 to .9 and listen with the bass playing. Restore 1.103 to compare.

![Double skin expanded to show the kick level of 1.103 and high-pass filter at 26](../guide/code.png)

In **Mix**, click **S** on Double skin. Yellow means you’re hearing the kick alone. Click it again to hear the whole song.

![The yellow S button and active green meter on the Double skin channel in Mix](../guide/mix.png)

To compare the whole mix, open **Master → FX**, try **Gentle glue** and choose **Measure A/B** at bar 7. Here the draft is 0.4 dB louder. **Play matched** turns it down for the comparison. Listen for a change in the punch of the kick.

![Master FX measuring bars 7–10 with the draft trimmed by 0.4 dB for playback](../guide/mastering.png)

## Try another sound or effect

In **Sounds**, search for **kick room**. Select **step** from Room Takes and click **Preview**. Choose **Add track** to try it alongside the original kick.

![The step sample from Room Takes selected in Sounds with Preview and Add track controls](../guide/sounds.png)

Select **Double skin** and search **Plugins** for **Big Room**. Check the track name on the Add button. Add the effect, then bypass it in the rack to compare the space between hits.

![Big Room in Plugins with the Add to Double skin button](../guide/plugins.png)

## Work with an agent

If your agent wrote a song and opened the setup link, select **Choose the folder…** and connect that exact folder. Press Play when the song appears. The optional [AGENTS.md](../AGENTS.md) explains how to edit in the folder.

To create the file yourself, choose **New song → Open a folder…** in desktop Chrome or Edge.

![New song with a beat, empty file and folder options](../guide/setup.png)

Select a dedicated music folder. **Create AGENTS.md** is optional. Preview the instructions before you connect. 128 Computer keeps any existing file.

![Connect Music Projects dialog with Create AGENTS.md unchecked](../guide/folder.png)

Name your song and choose **Start with a beat** or **Write code**. Open the same folder in Codex, Claude Code or Cursor. Ask it to edit the new file by name. 128 Computer reloads the song on save.

For any web chat without MCP, open **Agent** beside Share and choose **Copy & paste**. Ask for one change, such as “Drop the kick for bars 7 and 8. Bring it back on bar 9.” **Copy with song** includes the current song. Review it before sharing, then paste what your AI writes right back onto 128 Computer (`⌘V` / `Ctrl+V`, or **New song → Paste AI reply → Open song**).

![Ask your AI in Chat app mode with a request to drop the kick for two bars](../guide/agent.png)

To try the reply, press **`⌘V` (`Ctrl+V`)** on 128 Computer or choose **New song → Paste AI reply**, paste the AI’s reply and choose **Open song**. Here’s how that looks with [First light](first-light.js).

![New song with the First light code pasted above Bring it in](../guide/bring.png)

## Check GitHub without publishing

In the 128 Computer tab, call `oneTwentyEight.githubStatus()`. A connected account can save a commit with permission. A remembered login may need to reconnect. The file agent equivalent is `capabilities.github` in the connected folder’s `.128/studio.json`. Check the snapshot time. Neither check proves write access.

## Connect a web chat
Open **Agent → Live chat**. Add `https://128.computer/mcp` to Claude or ChatGPT as a remote MCP connector without sign-in. See the [setup guide](https://128.computer/guide/agent#remote-mcp). If `create_song` is missing, refresh the connector tools or ask a workspace admin to enable it. For a new song, ask your agent to start with `get_started`, write the song and call `create_song`. Open its one-time link, review the code and choose **Create and connect**. Keep the tab open and tell your agent to check `studio_status` for the opening clip. Ask for `studio_request` action `audio` at a specific bar to compare edits. If the chat cannot receive audio, retry status with `format` set to `summary` for levels. Use `preview_song` for a shareable guest preview. Anyone with a preview link can read the code.

![Agent with Connect ChatGPT or Claude expanded](../guide/connector.png)

![Review a new song and choose whether to share audio](../guide/create.png)

For a live check, open Iron Bend. Ask the agent to run `connect_studio` with `initial` set to `measure`. Open its link within five minutes, review permissions and approve one song. Return to chat and ask for `studio_status`. Keep the session key private.

![Approve access for one song](../guide/approval.png)

Disconnect from the computer icon beside Share. Access lasts up to one hour.

![Find the remote agent and Disconnect](../guide/paired.png)

With a separate [GitHub connector](https://128.computer/guide/github#github-mcp), ask for `github_status` through `studio_request` to review a linked file. Confirm destination, visibility and changes before allowing a write. Stop on conflicts. Use `github_song_links` only for confirmed public songs.

## Optional GitHub indicator


- **Chrome** — in Manage Extensions, turn on Developer mode and choose Load unpacked. Select the extracted `skills/github-extension` folder. Open the extension on a 128.computer song tab for a read-only connection summary.

The extension reads connection status in the active tab. Only publish when the person asks you to.

## Export, watch and listen

Open **Share**. Download the song as JavaScript for editing or WAV for listening. To move private recordings with the code, export a project ZIP and check which sounds you include.

![Share menu with link, song, project, video and audio export options](../guide/share.png)

Press **V** to open **Visuals**. Pick **Dunes** and turn on **Code** to see the playing part on the ridge.

![Iron Bend playing in Visuals with Dunes selected and Code enabled](../guide/stage.png)

On your phone, tap **Mix** at the bottom. The blue **M** means Double skin is muted. Tap it again to bring the kick back.

![Mix on a phone with the blue M button active on Double skin](../guide/phone.png)
