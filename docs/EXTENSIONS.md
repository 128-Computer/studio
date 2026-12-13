# Add a plugin or a sound pack

Use a plugin to change a pattern or synthesize sound. Use a pack to group recorded audio. Browse the public directories at [Sounds](https://128.computer/sounds) and [Plugins](https://128.computer/plugins). Share a pack at `/sounds/<id>` or a plugin at `/plugins/<id>`. For machine-readable entries, start with `/sounds.json` and `/plugins.json` to see what already exists. A browser agent can call `oneTwentyEight.sounds('kick')` and `oneTwentyEight.plugins()`.

Both directories use the published IDs in `catalog.json`. The plugin page gets controls and examples from its manifest. To include a static preview, save a WebP screenshot of the rack face at `public/plugin-faces/<id>.webp`, then run `pnpm images` to write its right-sized copies. Update both when the face changes. Sound previews use the pack’s own sample map and load only when played.

## Strudel instruments, devices and visuals

For an agent, start with `await oneTwentyEight.ready()`. Use `oneTwentyEight.methods("filter")`, `oneTwentyEight.describe("lpf")` and `oneTwentyEight.instruments("electric guitar")` for available calls. `await oneTwentyEight.preview(key)` renders a WAV without changing the draft. Check `oneTwentyEight.capabilities()` for loaded banks, approved folder plugins and live device status. The static reference at `/strudel-reference.json` comes from installed package docs. Folder agents can append `capabilities` to `.128/commands.jsonl` and read `commands.recent` in `.128/studio.json`.

In Sounds, choose General MIDI or VCSL and select an instrument for credits, its exact call and a preview. Choose a General MIDI preset before using Add track or copying the code. The selected preset travels with the call. Samples need a network connection on first use. The same player handles preview, playback and audio in WAV, MP3 and video exports.

```javascript
guitar: note("d2 f2 [a2 c3] d3").s("gm_electric_guitar_clean").n(0).pianoroll()
harp: note("d4 a4").s("harp").bank("vcsl")._spiral()
```

Use Code for the main drawing. Authored inline widgets appear by default unless previously hidden. Press W to toggle them. Place the caret inside a call to see a hint and press F1 or select the hint for examples and parameters. Open Visuals with V and select Strudel to project the drawing. For Hydra, put `await initHydra()` followed by `osc(10, .2, .5).rotate(.5).out()` in the song header. This loads the local WebGL synth on demand. Use `H(sine)` for pattern modulation. 128 Computer controls the canvas and clock. Pass `detectAudio:true` to read the master spectrum as `a.fft` without microphone access. With `feedStrudel:1`, `src(s0)` reads the native drawings. Video exports use the visual selected in the export sheet.

In 128 Computer, open Settings → Devices. Click Enable MIDI and choose input and output ports. These routes last for this tab. Only select devices you want the running song to access. Input and external routes are live only. Rendered audio uses zero for incoming CC and skips MIDI and OSC output tracks.

```javascript
const cc = await midin()
const keys = await midikeys()
lead: keys(.125).s('sawtooth').lpf(cc(1).range(300, 4000))
hardware: note("a3 c4").midichan(2).ccn(74).ccv(.5).midi()
```

The keyboard duration is in cycles. CC values run from 0 to 1. Output supports notes, channel, program change, CC, pitch bend, channel pressure, NRPN, clock and transport commands. Use `midimaps` to map controls. SysEx requires separate permission and port reselection. Use All notes off to clear queued events. For OSC, run a trusted [Strudel bridge](https://strudel.cc/learn/input-output/) on localhost port 8080, then click Connect OSC. Append `.osc()` to a pattern to send timestamped `/dirt/play` events. The static site runs no UDP service.

Gamepads and motion are opt-in. Use `gamepad(0).x1` for a centered 0–1 control, `tglA` for a toggle, or `gravityY` for device tilt. `enableMotion()` reports the current setting. MQTT uses one WebSocket broker and publish topic selected in Settings. Use `.mqtt()` for that route. The broker URL, credentials and client ID belong in Settings. Only secure WebSockets or loopback sockets are accepted. Pause or stop clears scheduled messages.

Uzu, mridangam and wavetable samples are fetched on demand. Select Uzu explicitly with `s("bd rim oh").bank("uzu")`. Existing bare sample names retain their original registrations. Drum aliases include `TR909` and `TR707`. Use `oneTwentyEight.instruments("wavetable")` for the active tables.

## Optional Strudel languages

Use a Mondo template in a labelled track, or wrap a full Mondo score in a `mondolang` template. Nonstandard scales use the upstream xen package. Both load on demand.

```javascript
hats: mondo`s hh*8`
bell: i("0 2 4").xen("19edo").s("sine")
```

For Csound, read `oneTwentyEight.describe("csound").example` or run `describe csound` in the command panel. Load an inline orchestra with the `loadCsound` template or call `await loadOrc(url)` with a trusted orchestra. Csound 7 runs in a worker fetched from jsDelivr with a pinned SHA-384 digest. Each note is rendered to stereo PCM before entering the mixer, including in offline renders. There is no direct route to speakers. Use self-contained notes up to 60 seconds. Csound instruments that require continuous global state, persistent buses, real-time inputs or external files are outside this integration. Cache misses can introduce latency on first playback.

## A gain control in two files

Create `plugins/quiet/plugin.json` in a connected folder or in a trusted checkout. The directory and id must agree. The parameter names also appear in the editor.

```json
{
  "id": "quiet",
  "name": "Quiet",
  "version": "1.0.0",
  "license": "GPL-3.0-or-later",
  "description": "Set the gain of each note.",
  "tags": ["volume", "gain"],
  "provides": {"functions": ["quiet"]},
  "params": {
    "quiet": [{"name": "gain", "label": "Gain", "description": "Set the level of each note.", "min": 0, "max": 1, "step": 0.01, "default": 0.12}]
  },
  "examples": [
    {"title": "Soft bass", "description": "Leave space for the melody.", "code": "// @uses quiet\nbass: note(\"a2 e2\").s(\"triangle\").quiet(.08)"}
  ],
  "example": "// @uses quiet\nlead: note(\"a3\").s(\"sine\").quiet(.1)"
}
```

Put the implementation in `plugins/quiet/index.js`. Folder plugins run from a single module. Keep it self-contained.

```js
export default function setup({chain}) {
  chain('quiet', (voice, {gain}) => ({...voice, gain}))
}
```

Use it in a song. The @uses line belongs above the first statement. `@1` selects a compatible major version. 128 Computer reports a mismatch before running setup.

```js
// @title Quiet test
// @bpm 120
// @bars 2
// @uses quiet@1

setcpm(120/4)

lead: note("a3 c4").s("sine").quiet(.1)
```

The Plugins sidebar lists folder plugins under the connected folder’s name. Review the code and enable the plugin when prompted. Use **Review** to reopen the prompt. Once enabled, drag an effect onto a track or add it to the selected track. A bundled plugin takes precedence over a folder copy with the same ID. Changing either file requires approval again. In the 128 Computer tab, call `await oneTwentyEight.listen()` and check both bars for audio. In a checkout, add a reviewed plugin to `catalog.json` before building. Run `pnpm check:catalog` to diagnose invalid ids, missing files and parameter bounds.

The setup API also exposes `sound` for instruments, `worklet` for DSP, `effect` for per-voice processing and `register` for Pattern functions. See [LoFi](../plugins/lofi/index.js) for a chain and [Fold Synth](../plugins/fold-synth/index.js) for an instrument. A bundled plugin can supply `face.jsx` and `art/`. The typed manifest lives in `lib/contracts.ts` and the loader in `lib/extensions/plugins.ts`.

### Build a scene

In a bundled plugin, set `"ui": "face.js"` in `plugin.json` and export one [scene](../lib/scene.ts). For example, a plugin with a `drive` parameter and a 640 × 200 faceplate at `art/skin.webp` can use this entire file.

```js
import {scene} from '../../lib/scene'

export default scene({
  panel: true,
  assets: {panel: 'skin.webp'},
  draw(g) {
    g.dial('drive', 72, 100, 56)
    g.screen([190, 38, 250, 118], (g, {audio}) => {
      g.needle(125, 110, 92, -48 + 96 * audio.peak, '#ed4824', 2)
    })
  }
})
```

`draw(g, face)` lays out native controls. Use `g.dial` for a pointer on a printed dial and `g.knob(name, cx, cy, size, imageKey?)` for a whole knob. Add `g.image(key, x, y, w, h)`, `g.fader(name, x, y, length, vertical?)`, `g.button(name, x, y, label)` or `g.xy([xName, yName], [x, y, w, h])` for normalized parameters. Each name must match the manifest. The host handles scaling, keyboard input, edit history and windows. See [Anima](../plugins/anima/face.js) for a printed panel and its slider.

For a custom size, replace `panel: true` with `width` and `height`. Use `face.jsx` to return JSX from `draw` when you need it, as [Fretboard](../plugins/fretboard/face.jsx) does. Every custom face exports a scene as its default. Put image filenames in `assets` and layout coordinates in `draw`. For an animated display, pass `paint` to `g.screen` or `<Screen>`.

Only the screen repaints each frame. Its local drawing tools are `g.line`, `g.needle`, `g.glow`, `g.waveform`, `g.text` and the raw `g.ctx`. The second argument supplies seconds (`time`), fractional `bar` and `beat` from zero, track `audio` and the plugin `meter`. Use bar position for music sync. For a track display, use `audio.attack` for a short response to a rise in level, `audio.peak` for instantaneous amplitude, and `audio.bass`, `audio.mid` or `audio.treble` for frequency bands. The same values are available as `meter.audio` outside a screen. `meter.stereo()` returns the two channel peaks. Reuse a typed array for `meter.scope(samples)` or `meter.spectrum(bins)`. All faces on a track share the same analyser snapshot.

### Preview, render and check

Run `pnpm dev` in the checkout and open [/scene](http://localhost:3128/scene) to see the actual controls and artwork. The bench edits its own example code. Cover frames use a fixed test spectrum. Check sound and live reactions in Studio.

```sh
pnpm scene preview anima
pnpm scene render demo --bar 4.25 --scale 2
pnpm scene test
```

Preview prints the URL. Render writes PNGs to `renders/scenes`. Test checks loading, dimensions and keyboard edits in Chrome. Omit the ID to check everything. Set the same `PORT` on both commands when using a different dev port.

### Plugin windows

In the rack, the diagonal arrow opens a resizable browser window. The overlapping rectangles float the panel inside 128 Computer. You can also detach a floating panel from its title bar. **Dock** brings it back. Allow pop-ups for this site if the browser blocks them. Keep 128 Computer open to run the audio engine. Switching songs closes its plugin windows.

Use the face's `frame` subscription for animation. It follows the window that displays the face. Ordinary faces run at up to about 30 fps while visible, slow down for reduced motion and sleep after the transport stops. A callback can return true while a background operation is pending. Use `frame(callback, {audition:true})` for live input that can arrive while stopped. For custom DOM work, use the element's `ownerDocument` and its `defaultView`.

### Instruments, track inserts and sidechains

List source methods under `"instruments": ["fretboard"]` in plugin.json. Each name must also appear in `provides.functions` and have a parameter list. Other methods remain effects. Fold Synth supplies both roles. The instrument selector replaces one source and keeps the notes and downstream effects. For a stack, select the individual layer. Use **New track** in the plugin browser to start a note pattern.

Fretboard uses a third argument to `chain(name, build, voiceChords)`. This optional function receives the queried haps after parameter evaluation and returns a new array with string assignments. Group by onset and keep the original timing and context. Use `meter.onNote((value, duration) => …)` for each note of a chord. Duration is in seconds. A face for an instrument call receives its own layer. Return the unsubscribe function from a React effect.

On a user gesture, `meter.audition(value)` plays a dry note. For a playable face, `meter.play(value, onVoice)` takes the first matching event in the current bar and reuses its track inserts. A rest without a matching event gives a dry preview. The optional callback gets the sound factory result for that note. Fretboard exposes `bend(semitones)` there so dragging one held string changes only its own worklet.

`kit.Surface` accepts `relative` for two normalized controls. It starts from their current values and adds horizontal and upward travel. Backline uses this to drag the microphone without jumping on pointer down. The optional `toggleBypass` callback on a face operates the same bypass switch as the rack.

A chain can return `instrument(value, soundName, params)` to keep a sample available as `value.pluginSource` while a registered sound plays instead. A sound factory can be asynchronous. Check `isSample(source)` before using `await buffer(source)`. See Anima for a sample-driven resonator and Rupture for slice playback.

Return `insert(value, processorName, params, receive)` from a chain to process a stereo track across notes. Register the processor with `worklet` first. The optional numbered bus supplies a second input. A separate pattern can return `send(value, bus, thru)` to feed that bus with its post-insert audio. Set `thru` to zero for a silent carrier. A receiving route cannot send. Use distinct track labels and fixed bus numbers for each pair.

The first event supplies `processorOptions` with `params`, the absolute start frame `at`, cycles per second `cps` and a `live` flag. Queue subsequent `{at, cps, params}` messages by sample frame. A face can send `{edit: params}` between notes and the host sends `{stop: true}` on teardown. Only send display data during live playback. The face reads the most recent message with `meter.insert(processorName)`. Offline renders start with empty memory at the first requested bar. Include the lead-in when a section needs earlier audio.

## Help and examples

All documentation fields are optional. Add them to `plugin.json` so the same text reaches 128 Computer, the plugin page and agents.

- `description` tells a musician what the plugin does. Add a short `description` to each parameter for the control tooltip and reference table.
- `tags` is a list of search terms, such as `["chorus", "stereo"]`.
- `docs` accepts an HTTPS URL or a site path such as `/guide#effects`. A published plugin can also use `"docs": "./README.md"` to include a Markdown manual on its page. Keep the file beside `plugin.json`. Use a regular, nonempty file with a simple name ending in `.md`. See [Sixty](../plugins/sixty/README.md). The build includes the manual in the public source archive. Use a web link for a connected folder.
- `homepage` links to the project from its page. It accepts an HTTPS URL or a site path.
- `examples` is a list of objects with a `title`, runnable `code` and an optional `description`. Include the `@uses` line. Each example gets its own **Try in 128 Computer** and **Copy** actions. The original `example` string still works. It appears first as **Quick start** unless the same code already has a title.

The **?** link in the plugin browser, rack and floating window opens the manual. For published plugins without `docs`, it opens `/plugins/<id>`. Both `oneTwentyEight.plugins()` and `/plugins.json` provide the resolved `docsUrl` and the combined list of examples. Read one entry with `JSON.parse(await oneTwentyEight.docs('plugin:sixty'))`. A bundled manual appears in `manual` as Markdown. External manuals stay links.

## Draw and animate a cover

The still cover stays in `covers/<style>/cover.jsx`. A trusted checkout can add a playback overlay in `covers/<style>/motion/<art>.jsx`. The `art` parameter of `@cover` selects the file, defaulting to the song slug. For example, `// @cover artwork paper {art: 'iron-bend'}` uses [Iron Bend's scene](../covers/artwork/motion/iron-bend.jsx).

In `cover.jsx`, export `scene({draw(g, {song, ink}) { g.text(song.title, 24, 70, ink) }})` from the same API. Static helpers draw SVG in 400 × 500 coordinates. Use `g.image(url)`, `g.rect(x,y,w,h,fill)`, `g.circle(cx,cy,r,fill)` or return SVG JSX. The still is also the social preview and reduced-motion fallback.

For motion, export a single transparent layer in the selected motion file. This is a complete audio-reactive overlay.

```js
import {scene} from '../../../lib/scene'

export default scene({
  fps: 12,
  cues: ['bass'],
  paint(g, {audio, cue}) {
    g.glow(172, 226, 42, '#ffd490', .24 * audio.bass + .12 * cue)
  }
})
```

`paint` gets the same local canvas tools as a plugin screen. The cover clock follows the song through seeks and video clips. Use `audio.bass`, `audio.mid` and `audio.treble` for mix energy, `cue` for the envelope from named tracks, and `strength` for a bar curve. Cover + vinyl exports read energy from the rendered audio. An imported mix has no track cues. Keep the still underneath the animation and leave scheduling and cleanup to Studio.

For fast hits, set `decay: .15` to snap to full intensity and fade exponentially with a 150 ms time constant. The default envelope rises gradually. Use exact track labels from the song, including after any track rename. [Birdstrike](../covers/artwork/motion/birdstrike.jsx) follows the roll, reinforced kick and crash.

Live motion stops on pause and respects reduced motion. Sticker reactions use the same audio bus. See the [drum cue guide](../songs/README.md#give-the-drummer-the-right-hits) for sliced hits.

For artwork covers, the release archive includes the matching public song's JPEG print, optional scene and same-name JPEG background. Check the archive list in `scripts/catalog.ts` before using other assets.

### Photographic covers

[Iron Bend](../covers/artwork/motion/iron-bend.jsx) lays a second photograph of the elevated track over its print, and exports a single `scene({print, plate, fragment, ...})`.

- Import the matching JPEG as `print`. An optional `plate` adds a second exposure from the motion directory.
- Set `fps` for the stepped cadence, `cues` for the track labels and `curve` for the intensity at each one-based bar number. The shared playback clock interpolates between those points.
- Set `band` to `'bass'`, `'mid'` or `'treble'` to send that level to the shader as `audio`. It defaults to zero. The `vec3 bands` uniform also supplies bass, mid and treble in `x`, `y` and `z` for independent details. Preserve the scene at zero.
- Use an optional `prepare(gl)` to upload procedural textures once after the program is linked. Units 0 and 1 belong to the print and plate. [Silver Halide](../covers/artwork/motion/silver-halide.jsx) grows its frost on unit 2. Use a repeatable seed so a clip matches playback. Try `/scene?id=silver-halide&live=1` in development to adjust its layers.
- Supply a WebGL 2 fragment with `vec3 expose(vec2 p, vec3 c)`. The top-left corner is (0, 0) in a 640 × 800 print. Return the original color `c` wherever nothing moves. Sample the print with `photo(p)` and the optional plate with `texture(layer, p/size).rgb`.
- `t` is stepped song time in seconds, `bar` is the zero-based fractional position, `strength` follows the curve and `cue` rises and fades on matching notes. The original SVG stays visible if WebGL 2 or a texture is unavailable.

## A sound pack

For a connected folder, put a recording in `samples/rim.wav` and its metadata in `samples/rim.json`. For your own recording use `{"license":"own work","credit":"Your name","role":"perc"}`. Play it with `rim: s("rim*4")`. A built-in may already own the name. Use the banked call from the Sounds panel in that case.

For a repository pack, place `01.flac` and `02.flac` in `packs/pocket-kit/tap/`. Add `packs/pocket-kit/pack.json`.

```json
{
  "name": "Pocket Kit",
  "private": true,
  "description": "Two taps recorded on a desk.",
  "credit": "Your name",
  "license": "Own recording, local use"
}
```

The scanner makes a sound per directory and sorts the variants by filename. Loose audio files become individual sounds. A custom `strudel.json` can name the variants or map pitches to files. Paths are relative to the pack and must point to actual audio.

```json
{"_base":"/packs/pocket-kit/","tap":["tap/01.flac","tap/02.flac"]}
```

Add `// @uses pocket-kit` above the first statement, then write `beat: s("tap:0 tap:1").bank("pocket_kit")`. For explicit loading, use `await pack('pocket-kit')`. An optional `local` pack id selects an alternate session on the development server when available, for example `await pack('birdstrike-196', {local: 'birdstrike-local'})`. Static builds use only the first id. The bank converts dashes to underscores. The index shortens a shared two-letter prefix such as `rt` in `rtStep`. Copy the exact call from `/sounds.txt` when in doubt.

For distribution, check recording rights, specify the licence and credit, update `SOURCES.md`, set `private` to `false` and add the pack id to `catalog.json`. Confirm all intended audio is tracked. Run `pnpm run ci` and verify the source archive includes the files. New songs need their own catalog entry.
