# 128.computer

A free studio for electronic music written as [Strudel](https://strudel.cc) code, by you and your agents. Every song is one JavaScript file. Open it in the browser to play it, mix it, solo tracks, drag numbers and notes in the code, and watch an agent edit it live.

## Quick start

You need Node.js 22.18 or newer and pnpm 10.33.4. Install Chrome for rendering and browser tests.

```sh
pnpm install --frozen-lockfile --prefer-offline
pnpm dev
```

Open <http://127.0.0.1:3128>. Pick a song in the library and press Space.

## Working with an agent

Start with [the agent guide](lib/agent-guide.md). In a checkout, edit `songs/<slug>.js`. In a connected folder, put `<slug>.js` at the root alongside `samples/`, `plugins/` and `.128/`. Select **Create AGENTS.md** when connecting a folder to add [instructions for coding agents](public/AGENTS.md). Existing files are preserved. The guide links to [optional production skills](https://github.com/128-Computer/skills#install).

In a studio tab call `window.studio.help()`, `studio.song()` and `await studio.listen()` to inspect a draft and check its levels in silence. `/llms.txt` indexes the library. `/s/<slug>/llms.txt` explains a song and includes its source. `/covers.json` lists cover styles and colours. From the browser use `await studio.docs('song')` and `await studio.docs('covers')`. `/sounds.json` and `/plugins.json` provide exact calls and examples.

Songs and plugins execute JavaScript with access to the page. Review code before running it and connect only a dedicated music folder. Share links carry song text and omit local samples and plugins.

## Writing a song

A song is `songs/<slug>.js`: comment metadata (`// @title`, `// @bpm`, `// @section 17 Drop`…) followed by labelled Strudel patterns, one per track.

```js
// @title First light
// @bpm 128

setcpm(128/4)

// Kick
kick: s("bd*4").gain(.9)

// Bass
bass: note("<c2 c2 eb2 g1>").s("sawtooth").lpf(400)
```

While `pnpm dev` runs, the studio picks up new and changed files within a second. Files whose names start with `_` stay out of the library. [songs/README.md](songs/README.md) is the full guide: format, sounds, packs, mixing, raw Web Audio and working live with an agent. Agents can start at `/llms.txt`.

## Sharing music

Use Share to copy a link, download WAV or MP3 audio, or copy an iframe for a library song. Browser agents can request an audio Blob with `await studio.audio('mp3')` or `await studio.audio('wav')`. The static site includes `/embed/<slug>` and `/oembed/<slug>.json` for each public song.

## Rendering

```sh
pnpm render <slug>                 # renders/<slug>.wav and a loudness report
pnpm render <slug> --from 17 --to 32 --stems --balance
```

The render runs the song through the same engine and master stage as the browser, in headless Chrome. It uses the dev server if one is running, or starts its own.

## Testing

Run `pnpm check` for TypeScript, Node tests and catalog validation. Run `pnpm gate` to also build and inspect the static export; releases depend on it. `pnpm smoke` runs the advisory muted Chrome suite, and `pnpm run ci` runs both. Use `PORT=3198 pnpm dev` when another checkout is running. Pass `--url http://127.0.0.1:3198` to the renderer in that case.

See [architecture and release checks](docs/ARCHITECTURE.md) and [making plugins and sound packs](docs/EXTENSIONS.md).

## Building

```sh
pnpm build    # static export to out/
pnpm start    # serves out/ on port 3128
```

The live site at 128.computer is built from this code and published as a static site.

Production is a plain static site. Files ending in `.dev.ts` are routes only in development. They save songs to disk, report presence between you and an agent, and serve local sound packs.

For a local worktree, optionally set `STUDIO_PACKS_DIR` in `.env.development.local` to the absolute path of your original checkout’s `packs` directory. Development can read missing private audio declared by the local sample maps there. Public builds use only the catalog.

| Variable | Purpose |
|---|---|
| `NEXT_PUBLIC_SITE_URL` | Canonical URL for metadata, the sitemap and llms.txt. Defaults to `https://128.computer`. |
| `NEXT_PUBLIC_SOURCE_URL` | Link to this repository, shown on the About page. |
| `NEXT_PUBLIC_DONATE_URL` | Public Stripe Payment Link for one-time tips on the welcome screen, in the sidebar and on About. Leave it unset to hide tips. |

## Project layout

```
app/          routes: the studio (/, /s/<slug>), /guide, /about, /stickers, /poster/<slug>,
              /stage (the visuals window), /render (headless render target), llms.txt and friends
components/   React + TypeScript views and shared React Aria primitives in ui/
lib/          engine (Strudel and superdough), master stage, offline render, song parsing,
              browser storage, the visuals engine (lib/stage) and site metadata
songs/        the library, one file per song
packs/        sound packs; each has a pack.json with its licence
plugins/      trusted extensions with manifests and optional faces
scripts/      rendering, catalog validation, packaging and browser tests
docs/         architecture and extension authoring
```

## Visuals

Press V in the studio to open the visuals window. Move it to another display and press F for full screen. Pick one of 12 previews with 1–9, 0, - or =. A toggles automatic scene changes. M opens the visual mix for colour, motion and audio response. Automatic flashes and strobe bursts are opt-in. H hides the controls and ? lists the shortcuts. The window follows the studio over a BroadcastChannel, so it needs the same browser profile.

## Licence

The app's own code is licensed under GPL-3.0-or-later. Strudel and superdough are AGPL-3.0-or-later. They are used unmodified from npm, and a hosted copy of the combined app must offer its source. Each sound pack lists its licence in `packs/<id>/pack.json`, and [SOURCES.md](SOURCES.md) credits every recording.

See [Strudel source](https://codeberg.org/uzu/strudel) and the [AGPL text](LICENSES/AGPL-3.0.txt). Next.js, React and Sonner use the MIT licence. React Aria uses Apache-2.0. Solar icons are by 480 Design under CC BY 4.0. MP3 export uses [lamejs](https://www.npmjs.com/package/@breezystack/lamejs) under LGPL-3.0. The Tidal drum machines, Dirt and Salamander indexes load at runtime. See `lib/extensions/packs.ts` for their sources. Review individual music and sample rights separately from the app licence.

## Contributing

See [CONTRIBUTING.md](CONTRIBUTING.md).
