# 128.computer

**A free music studio where every song is code, and you bring your own AI.**

[**Open 128 Computer →**](https://128.computer) · [Guide](https://128.computer/guide) · [Community](https://128.computer/community) · [Skills for agents](https://github.com/128-Computer/skills)

![Tension Wire open in 128 Computer: 23 tracks laid out by section, with the library in the sidebar](docs/screenshot.jpg)

Songs on 128.computer are [Strudel](https://strudel.cc) programs: one JavaScript file per song, with a labelled pattern for each track. 128 Computer plays that file and shows it as an arrangement, a mixer and an editor. Change the code, by hand or with your agent, and the song updates while you listen.

## Always free

128.computer is free and will stay free. There are no ads, no paid tier and no accounts to buy. It runs in your browser, and your songs stay in your browser, in a folder on your computer or in your own GitHub repository. If you enjoy it, there's a tip jar in 128 Computer.

## What you can do

- **Write music with your agent.** Connect a folder and your coding agent (Claude Code, Codex, Cursor or another) edits the song files while 128 Computer reloads them live. Agents with browser access can drive 128 Computer directly through `window.oneTwentyEight`: render bars in silence, measure levels, find sounds, export audio.
- **See and shape the song.** Arrange by section, solo and mute tracks, drag numbers and notes in the code, add plugins with real faces, and hear the master stage the way it will export.
- **Use real sounds.** Sound packs, Freesound search and your own samples, all called from code with `s("name")`.
- **Share safely.** Share a song as a link, an embed or a WAV or MP3. Songs from other people open in a separate guest window at play.128.computer, away from your songs, folders and GitHub.
- **Save to GitHub.** Sign in with GitHub to keep songs in your own repository, which stays yours.

## A song

```js
// @title First light
// @bpm 128

setcpm(128/4)

// Kick
kick: s("bd*4").gain(.9)

// Bass
bass: note("<c2 c2 eb2 g1>").s("sawtooth").lpf(400)
```

[songs/README.md](songs/README.md) covers the full format: metadata, sections, sounds, packs, mixing and raw Web Audio.

## For agents

For people, start with [Set up your agent](https://128.computer/guide/agent). Give your agent [SKILL.md](https://128.computer/SKILL.md) and a musical idea. There are three ways to work together: (1) **best experience** — connect a local music folder and edit `<song>.js` from a desktop app or terminal (Claude Code, Codex, Cursor) for live reloads on every save; (2) **web chat, zero setup** — ask Claude or ChatGPT on the web for a `.js` file and drag it straight onto [128.computer](https://128.computer); or (3) **web chat, live MCP** — connect [remote MCP](https://128.computer/guide/agent#remote-mcp) (`https://128.computer/mcp`), call `get_started`, then `create_song` for a new song or `connect_studio` for an open one.

Use [the technical reference](https://128.computer/guide/for-agents) for folder commands and `window.oneTwentyEight.help()` for an authorized browser tab. [llms.txt](https://128.computer/llms.txt) indexes songs and sounds. Installation is optional. For the [seven skills](https://github.com/128-Computer/skills), start with `strudel-producer` for a full song or choose a specialist for a specific edit.

```sh
npx skills add 128-Computer/skills
```

Songs and plugins run JavaScript in the page. Read code before you run it, and connect a folder that holds only music.

## The repositories

| Repository | What's in it |
|---|---|
| [studio](https://github.com/128-Computer/studio) | This app |
| [library](https://github.com/128-Computer/library) | 128 Computer’s own songs, sound packs and plugins. Pack audio is served from it. |
| [skills](https://github.com/128-Computer/skills) | Agent skills for making music here |
| [community](https://github.com/128-Computer/community) | Songs picked for the community page, and how to suggest one |

## Contributing

Bug fixes, features, plugins, sound packs and songs are all welcome. Read [CONTRIBUTING.md](CONTRIBUTING.md), then open a pull request here. A maintainer reviews it, and once merged it ships to 128.computer with you as the author. [Making plugins and sound packs](docs/EXTENSIONS.md) and [architecture](docs/ARCHITECTURE.md) explain how the pieces fit.

## Running it locally

You only need this to work on the app itself. Use Node.js 22.18 or newer and pnpm 10.33.4, plus Chrome for rendering and browser tests.

```sh
pnpm install --frozen-lockfile --prefer-offline
pnpm dev      # http://localhost:3128
pnpm check    # types, tests and catalog
pnpm gate     # also builds and verifies the static export
pnpm smoke    # clicks through 128 Computer in muted Chrome (advisory)
```

While `pnpm dev` runs, 128 Computer picks up new and changed files in `songs/` within a second. `pnpm render <slug>` renders a song to WAV with a loudness report, through the same engine and master stage as the browser.

The live site is a static export (`pnpm build` writes `out/`). Files ending in `.dev.ts` are routes only in development: they save songs to disk and serve local sound packs.

| Variable | Purpose |
|---|---|
| `NEXT_PUBLIC_SITE_URL` | Canonical URL for metadata, the sitemap and llms.txt. Defaults to `https://128.computer`. |
| `NEXT_PUBLIC_SOURCE_URL` | Link to this repository, shown on the About page. |
| `NEXT_PUBLIC_DONATE_URL` | Tip link shown in 128 Computer and on About. Unset hides it. |
| `NEXT_PUBLIC_PACK_CDN` | Where pack audio is served from. Releases use the library's GitHub Pages; unset serves `/packs/`. |

```
app/          routes: 128 Computer (/, /s/<slug>), guide, about, embeds, llms.txt
components/   React views and shared React Aria primitives in ui/
lib/          engine (Strudel and superdough), master stage, render, song parsing, storage
songs/        128 Computer’s own songs
packs/        sound packs
plugins/      plugins with manifests and faces
scripts/      rendering, catalog checks, packaging and browser tests
docs/         architecture and extension authoring
```

## Licence

The studio and server functions are [AGPL-3.0-or-later](LICENSE), matching [Strudel](https://codeberg.org/uzu/strudel) and superdough (`AGPL-3.0-or-later`) and [Hydra](https://github.com/ojack/hydra-synth) (`AGPL-3.0`). Songs you make belong to you. Songs in the library are CC BY-SA 4.0, library plugins are GPL-3.0-or-later, and each sound pack's `pack.json` gives its licence; [SOURCES.md](SOURCES.md) credits every recording.

Also used: Next.js, React, Sonner and json5 (MIT), React Aria (Apache-2.0), Mediabunny (MPL-2.0), Paho MQTT (EPL-1.0), Solar icons by 480 Design (CC BY 4.0), and [lamejs](https://www.npmjs.com/package/@breezystack/lamejs) for MP3 export (LGPL-3.0).
