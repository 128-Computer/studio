# 128.computer · Start here

Open [the guide](https://128.computer/guide#agent) and copy a setup prompt for your AI. A chat can use [the instructions](../SKILL.md) directly. If it cannot open links, attach the relevant Markdown files or paste their contents. Keep private material local.

For file agents, unzip into a dedicated folder and point the agent to SKILL.md. For optional Codex discovery, inspect the files, then copy the seven adjacent strudel-* folders from skills/ into your Codex skills directory (normally `~/.codex/skills/`). Preserve any existing customizations. Start a fresh session and ask for `$strudel-producer`. Other agents can read the files directly. The website never installs skills on your computer.

Tools are optional. Listening clips use Python 3, ffmpeg and ffprobe. Phrase analysis adds NumPy and SciPy. The score checker uses Node and executes the song. Only run it on trusted local code. Review scripts before use. A model needs audio input to hear any of these files.

For an eight-bar test, open **New song → Choose file…** and select [First light](first-light.js). Check that the kick drops out for bar 4 and returns with the hat on bar 5. The studio loads the Room Takes pack for this example.

With access to the tab, run `await studio.ready()` once. Check `studio.capabilities()`, find calls with `studio.methods("filter")`, read `studio.describe("lpf")` and search `studio.instruments("electric guitar")`. Use the returned call and any `uses` header. `await studio.preview(key)` returns a WAV without playing aloud or changing the song. With folder access, check `capabilities.strudel` in `.128/studio.json`, append `capabilities`, `describe lpf`, `instruments electric guitar` or `listen` as individual lines to `.128/commands.jsonl`, and read the matching new `commands.recent` results. Without a connection, consult the [Strudel reference](https://128.computer/strudel-reference.json) and [sound calls](https://128.computer/sounds.txt).

## One edit in [Iron Bend](https://128.computer/s/iron-bend)

The screenshots show an earlier project, Vesper. Use the same controls in Iron Bend.

1. In Visual jump to bar 7, Underneath. Loop the section with L.
![Vesper at bar 33](../guide/visual.png)

2. Open Double skin. Try .9 in place of 1.103 and listen to the kick with the bass. Restore the old value to compare.
![Expanded kick code](../guide/code.png)

3. In Mix use S to solo and release it to hear the whole song.
![Solo on the blue kick channel](../guide/mix.png)

4. In Sounds search for kick. Preview step from Room Takes before replacing anything.
![Kick search](../guide/sounds.png)

5. In Plugins check the target track before adding Big Room. Compare the decay with the effect bypassed.
![Big Room targeted at Foot of the stairs](../guide/plugins.png)

6. In Connect your agent choose how to work and describe a change you can hear. Try “Keep the kick. Let the hi-hats arrive eight bars later.”
![A brief ready to copy into chat](../guide/agent.png)
