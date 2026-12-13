# Contributing

Thanks for helping. Songs, sounds, fixes and features are all welcome.

## Setup

Use Node.js 22.18 or newer and the pnpm version in `package.json`.

```sh
pnpm install --frozen-lockfile --prefer-offline
pnpm dev        # http://localhost:3128
pnpm check      # types, unit tests, agent protocol and catalog
pnpm gate           # also builds and verifies the export (required)
pnpm smoke          # clicks through the studio in Chrome (advisory)
```

## Where things go

- `app/` holds routes and little else. Development-only routes end in `.dev.ts` and are left out of the static export.
- `components/ui/` holds the shared React Aria primitives. Build buttons, menus, sheets and tooltips from these rather than plain elements.
- `lib/audio/engine.ts` owns playback, scheduling and the live audio context. Components ask it for state and analysers.
- `lib/song/parse.ts` and other parsing code stay pure (no DOM), so they run on the server and in the browser alike.

Read [architecture and checks](docs/ARCHITECTURE.md) for module boundaries. [Extension authoring](docs/EXTENSIONS.md) walks through a complete plugin, sample map and song. Include a regression test with a bug fix where possible. Keep tests runnable without speakers, accounts or secrets.

## Code style

- Match the code around you: two-space indent, no semicolons, single quotes, compact functions.
- Keep comments rare. Write a short header for a file or function only when the reason for the code isn't obvious from reading it. Don't narrate what the code does.
- Name things so they don't need a comment.

## Songs and sounds

- Songs are plain Strudel files in `songs/`. [songs/README.md](songs/README.md) describes the format.
- Only add audio you have the right to redistribute. Put its licence and source in the pack's `pack.json` and credit it in `SOURCES.md`.
- Never commit private packs (`"private": true` in `pack.json`).

## Pull requests

Keep each pull request to one change. Say what you tested: which songs you played, which views you used and what you clicked.

This repository is published from a private monorepo. A bot imports your pull request there for review, keeping you as the author. When it's merged, the next release brings the change here and the bot closes your pull request with a note. Changes to `.github/` and binary files are handled by hand.
