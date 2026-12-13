# Add a plugin or a sound pack

Use a plugin to change a pattern or synthesize sound. Use a pack to group recorded audio. Browse the public directories at [Sounds](https://128.computer/sounds) and [Plugins](https://128.computer/plugins). Share a pack at `/sounds/<id>` or a plugin at `/plugins/<id>`. For machine-readable entries, start with `/sounds.json` and `/plugins.json` to see what already exists. A browser agent can call `studio.sounds('kick')` and `studio.plugins()`.

Both directories use the published IDs in `catalog.json`. The plugin page gets controls and examples from its manifest. To include a static preview, save a WebP screenshot of the rack face at `public/plugin-faces/<id>.webp`, then run `pnpm images` to write its right-sized copies. Update both when the face changes. Sound previews use the pack’s own sample map and load only when played.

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

Use it in a song. The @uses line belongs above the first statement. `@1` selects a compatible major version. The studio reports a mismatch before running setup.

```js
// @title Quiet test
// @bpm 120
// @bars 2
// @uses quiet@1

setcpm(120/4)

lead: note("a3 c4").s("sine").quiet(.1)
```

The Studio Plugins sidebar lists folder plugins under the connected folder’s name. Review the code and enable the plugin when prompted. Use **Review** to reopen the prompt. Once enabled, drag an effect onto a track or add it to the selected track. A bundled plugin takes precedence over a folder copy with the same ID. Changing either file requires approval again. In the studio tab, call `await studio.listen()` and check both bars for audio. In a checkout, add a reviewed plugin to `catalog.json` before building. Run `pnpm check:catalog` to diagnose invalid ids, missing files and parameter bounds.

The setup API also exposes `sound` for instruments, `worklet` for DSP, `effect` for per-voice processing and `register` for Pattern functions. See [LoFi](../plugins/lofi/index.js) for a chain and [Fold Synth](../plugins/fold-synth/index.js) for an instrument. A bundled plugin can supply `face.jsx` and `art/`. The typed manifest lives in `lib/contracts.ts` and the loader in `lib/extensions/plugins.ts`.

### Plugin windows

In the rack, the diagonal arrow opens a resizable browser window. The overlapping rectangles float the panel inside Studio. You can also detach a floating panel from its title bar. **Dock** brings it back. Allow pop-ups for this site if the browser blocks them. Keep the studio open to run the audio engine. Switching songs closes its plugin windows.

Use the face's `frame` subscription for animation. It follows the window that displays the face. For custom DOM work, use the element's `ownerDocument` and its `defaultView`.

### Instruments, track inserts and sidechains

List source methods under `"instruments": ["fretboard"]` in plugin.json. Each name must also appear in `provides.functions` and have a parameter list. Other methods remain effects. Fold Synth supplies both roles. The instrument selector replaces one source and keeps the notes and downstream effects. For a stack, select the individual layer. Use **New track** in the plugin browser to start a note pattern.

Fretboard uses a third argument to `chain(name, build, voiceChords)`. This optional function receives the queried haps after parameter evaluation and returns a new array with string assignments. Group by onset and keep the original timing and context. Use `meter.onNote((value, duration) => …)` for each note of a chord. Duration is in seconds. A face for an instrument call receives its own layer. Return the unsubscribe function from a React effect.

On a user gesture, `meter.audition(value)` plays a dry note. For a playable face, `meter.play(value, onVoice)` takes the first matching event in the current bar and reuses its track inserts. A rest without a matching event gives a dry preview. The optional callback gets the sound factory result for that note. Fretboard exposes `bend(semitones)` there so dragging one held string changes only its own worklet.

`kit.Surface` accepts `relative` for two normalized controls. It starts from their current values and adds horizontal and upward travel. Backline uses this to drag the microphone without jumping on pointer down. The optional `toggleBypass` callback on a face operates the same bypass switch as the rack.

A chain can return `instrument(value, soundName, params)` to keep a sample available as `value.pluginSource` while a registered sound plays instead. A sound factory can be asynchronous. Check `isSample(source)` before using `await buffer(source)`. See Anima for a sample-driven resonator and Rupture for slice playback.

Return `insert(value, processorName, params, receive)` from a chain to process a stereo track across notes. Register the processor with `worklet` first. The optional numbered bus supplies a second input. A separate pattern can return `send(value, bus, thru)` to feed that bus with its post-insert audio. Set `thru` to zero for a silent carrier. A receiving route cannot send. Use distinct track labels and fixed bus numbers for each pair.

The first event supplies `processorOptions` with `params`, the absolute start frame `at`, cycles per second `cps` and a `live` flag. Queue subsequent `{at, cps, params}` messages by sample frame. A face can send `{edit: params}` between notes and the host sends `{stop: true}` on teardown. Only send display data during live playback. The face reads the most recent message with `meter.insert(processorName)`. Offline renders start with empty memory at the first requested bar. Include the lead-in when a section needs earlier audio.

## Help and examples

All documentation fields are optional. Add them to `plugin.json` so the same text reaches the studio, the plugin page and agents.

- `description` tells a musician what the plugin does. Add a short `description` to each parameter for the control tooltip and reference table.
- `tags` is a list of search terms, such as `["chorus", "stereo"]`.
- `docs` accepts an HTTPS URL or a site path such as `/guide#effects`. A published plugin can also use `"docs": "./README.md"` to include a Markdown manual on its page. Keep the file beside `plugin.json`. Use a regular, nonempty file with a simple name ending in `.md`. See [Sixty](../plugins/sixty/README.md). The build includes the manual in the public source archive. Use a web link for a connected folder.
- `homepage` links to the project from its page. It accepts an HTTPS URL or a site path.
- `examples` is a list of objects with a `title`, runnable `code` and an optional `description`. Include the `@uses` line. Each example gets its own **Try in studio** and **Copy** actions. The original `example` string still works. It appears first as **Quick start** unless the same code already has a title.

The **?** link in the plugin browser, rack and floating window opens the manual. For published plugins without `docs`, it opens `/plugins/<id>`. Both `studio.plugins()` and `/plugins.json` provide the resolved `docsUrl` and the combined list of examples. Read one entry with `JSON.parse(await studio.docs('plugin:sixty'))`. A bundled manual appears in `manual` as Markdown. External manuals stay links.

## Animate a cover with the sticker engine

The still cover stays in `covers/<style>/cover.jsx`. A trusted checkout can add a playback overlay in `covers/<style>/motion/<art>.jsx`. The `art` parameter of `@cover` selects the file, defaulting to the song slug. For example, `// @cover artwork paper {art: 'iron-bend'}` uses [Iron Bend's scene](../covers/artwork/motion/iron-bend.jsx).

Return SVG in the 400 × 500 cover coordinates. Register each moving part with `reg`. The same name can control multiple elements, like the ink and outline of a sticker. This example lights a star just above the saxophone on a horn attack.

```jsx
import {play} from '../../../components/motion/animate'

export default function Scene({reg}) {
  return <path ref={reg('star')} fill="#fff4ae" opacity="0"
    d="M349 207l4 13 13 4-13 4-4 13-4-13-13-4 13-4Z"/>
}

export function react(parts, kind, count, detail, hit) {
  if (hit?.track === 'horn') {
    play(parts.star, [{opacity: 1, offset: .08}, {opacity: 0}], 350)
  }
}
```

- On a scheduled note, `kind` is the instrument family, `detail` identifies the drum when known, and `hit` carries the track label, value and duration in seconds. Use the track label for exact choreography. Inferred drum hits and sticker previews have no scheduled note.
- For sliced drums, set `drum` on the note value, for example `{drum: 'snare'}`. Give successive hits of a rapid fill a zero-based `drumRoll` index to alternate hands. For a recording with several strokes in one note, `{drum: 'kick', drumSteps: ['kick', 'hat', 'snare', null]}` places the strokes at equal subdivisions of the note. The first step is already played by the note. Use up to 32 steps and leave rests as `null`.
- On `beat`, the count is the zero-based quarter note. On `frame`, it is the fractional bar position and `detail` indicates playback. Derive long movements from that position to follow seeks and tempo changes. Update the registered elements directly instead of re-rendering React every frame.
- On a frame, the sixth argument to `react` is a shared, read-only snapshot of the master mix. Use `spectrum.bass`, `spectrum.mid` or `spectrum.treble` for a smoothed value from 0 to 1. Read it immediately. The next frame reuses the same object.
- The shared clock and hit queue live in `components/motion/bus.ts`. The `useMotion` hook subscribes and cleans up. Live covers unmount the overlay on pause or reduced motion. Social images use only the still renderer.
- For artwork covers, the release archive includes the matching public song's JPEG print, optional scene and same-name JPEG background. Check the archive list in `scripts/catalog.ts` before using other assets.

### Photographic covers

[Iron Bend](../covers/artwork/motion/iron-bend.jsx) lays a second photograph of the elevated track over its print, and exports a scene and a reaction from [film](../components/motion/film.tsx).

- Import the matching JPEG as `print`. An optional `plate` adds a second exposure from the motion directory.
- Set `fps` for the stepped cadence, `cues` for the track labels and `curve` for the intensity at each one-based bar number. The shared playback clock interpolates between those points.
- Set `band` to `'bass'`, `'mid'` or `'treble'` to send that level to the shader as `audio`. It defaults to zero. Keep its effect local to one detail and preserve the scene at zero.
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

Add `// @uses pocket-kit` above the first statement, then write `beat: s("tap:0 tap:1").bank("pocket_kit")`. For explicit loading, use `await pack('pocket-kit')`. The bank converts dashes to underscores. The index shortens a shared two-letter prefix such as `rt` in `rtStep`. Copy the exact call from `/sounds.txt` when in doubt.

For distribution, check recording rights, specify the licence and credit, update `SOURCES.md`, set `private` to `false` and add the pack id to `catalog.json`. Confirm all intended audio is tracked. Run `pnpm run ci` and verify the source archive includes the files. New songs need their own catalog entry.
