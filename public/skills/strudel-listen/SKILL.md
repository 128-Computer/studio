---
name: strudel-listen
description: Hear Strudel songs, references and samples through the model's native audio input and make production decisions by ear. Use for reviewing a draft, auditioning samples, comparing revisions and checking an export.
---

# Listen by ear

Use this skill to hear an actual recording or compare takes. For a specific balance problem, continue with [Mix](../strudel-mix/SKILL.md). For a full song, start with [Producer](../strudel-producer/SKILL.md). For connection help, see [setup](https://128.computer/SKILL.md).

For a silent audition, `await oneTwentyEight.ready()` then pass an exact `oneTwentyEight.instruments()` key to `await oneTwentyEight.preview(key)`. Send the returned WAV to audio input. The folder command `listen` gives measurements for the open saved song. MIDI and OSC output require a separate recording to hear.

Produce by ear. Send real audio into your model's native audio input and react to what you hear: the groove, the hook, what carries each section, what feels wrong. Meters and score checks support specific decisions. They don't replace listening. Never play through speakers unless asked, and never claim to have heard audio that didn't reach you.

## Get the audio

- **Remote MCP** — After approval, check `studio_status` for the opening of a new song. For another passage, use `studio_request` with action `audio` and a one-based bar, then `studio_status`. A WAV covers up to five seconds. If your client cannot receive it, use `format: "summary"` for measurements and ask for an attached WAV if listening matters. Respect a declined audio request.
- **Browser:** `await oneTwentyEight.audio('wav')` renders the open song offline; `await oneTwentyEight.audio('wav', {from: 9, to: 24})` renders just those bars. Pass the Blob to your host's audio input. If the tab can't hand over audio, use a WAV from the song's download menu.
- **Any file or connected folder:** `python3 scripts/hear.py FILE --start 30 --seconds 45` prints a base64 WAV (24 kHz mono by default) for hosts that take audio as data. Use `--channel stereo` when width or phase matters. In a connected music folder (`Open a folder…`), append `listen` to `.128/commands.jsonl` for level measurements of the open saved song, or hear a WAV exported from the folder/Share menu. In a Codex host, see [the helper](#codex-helper).
- **Chat:** review attached recordings directly.

Never send a private file to a third-party service without consent.

## How to listen

- **For a full recording, use 30–60 second chunks.** That's long enough to feel a section and its transition. Walk a whole song in consecutive chunks with a little overlap.
- **Go short for detail.** Use 5–15 seconds with a bar of lead-in to judge a fill, a seam, a release or a revision you just made.
- **Batch sample auditions into one clip.** Don't send each candidate separately. Write a short audition pattern that plays the candidates one after another, ideally over the same backing, and render it once:

  ```js
  setcpm(120/4)
  $: s("<kick_a kick_b kick_c kick_d>").gain(.9)          // one candidate per bar
  $: s("hh*8").gain(.3)                                    // fixed backing for context
  ```

  Then say which bar won and why.
- **React first, then fix.** Write what you heard with timestamps before you change anything, for example "0:31: the rim turns into a second snare and crowds the vocal chop." After an edit, re-hear just that passage, then the transition around it.
- **Compare revisions at matched loudness** in back-to-back clips, so louder doesn't win by default.
- **Hear the final export end to end** before you hand it off, including the tail.

## When to measure

Use numbers for a specific production or mixing question, not as a routine:

- clipping or headroom: `await oneTwentyEight.listen()` (peak, RMS per bar, silent bars, `preMaster`)
- two parts fighting: `await oneTwentyEight.conflicts()`
- drum hits and rolls: `await oneTwentyEight.drums()`
- matching loudness for an A/B: `ffmpeg -hide_banner -i FILE -af ebur128=peak=true -f null -`, then trim the louder clip with `hear.py --db`
- content above 12 kHz: inspect a full-rate render

A measurement tells you where to listen. The decision is made by ear.

## Report

Say what you heard, at which timestamps, and what changed. Name anything you didn't hear, such as "outro unheard", rather than implying full coverage. If native audio isn't available, say so, keep making useful edits, and mark the work unheard.

## Codex helper {#codex-helper}

In a Codex host with `functions.exec`, `store`, `load` and `audio`, set `dir` to the absolute folder holding this file, store the helper once, then call `await eval(load("hear128"))("/absolute/file.wav", 30, 45)`.

```js
const dir = "/absolute/path/to/strudel-listen"
store("hearDir128",dir)
store("hear128",String(async (file,start=0,seconds=45,db=0,channel="mono")=>{
  const q = s => "'"+String(s).replaceAll("'","'\\''")+"'"
  const args = ["python3",load("hearDir128")+"/scripts/hear.py",file,"--start",start,"--seconds",seconds,"--db",db,"--channel",channel]
  const r = await tools.exec_command({cmd:args.map(q).join(" "),max_output_tokens:2300000})
  if(r.exit_code!==0 || !r.output.startsWith("UklG")) throw Error("Decode failed. Check path, duration and tool output.")
  audio("data:audio/wav;base64,"+r.output.trim())
}))
```

If a clip doesn't arrive, halve its length and retry.
