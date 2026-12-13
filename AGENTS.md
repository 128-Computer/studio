# Working in 128.computer

For music tasks, start with [SKILL.md](public/SKILL.md). For implementation details, read [the agent contract](lib/agent-guide.md) and [song format](songs/README.md). Preserve existing drafts, track labels and credits. Use `pnpm render <slug> --from 1 --to 2` or `await oneTwentyEight.listen()` for a silent check. Only play through speakers on request. Call `window.oneTwentyEight.help()` in a studio tab for browser tools.

For runtime discovery, start with `await oneTwentyEight.ready()`, `oneTwentyEight.capabilities()`, `oneTwentyEight.describe('lpf')` and `oneTwentyEight.instruments('electric guitar')`. Keep the browser and connected folder examples in `lib/agent-guide.md` aligned. After editing the public skills, run `python3 scripts/package-skills.py`. Run `pnpm gate` and `pnpm smoke:discovery` to verify the exported guides and agent workflow. Run `pnpm smoke:devices` for simulated routing and `pnpm smoke:upstream` for the online compatibility suite. Review changed upstream examples before updating their fingerprints.

For sampled drums and rolls, follow [the drum cue guide](songs/README.md#give-the-drummer-the-right-hits). Run `pnpm render <slug> --drums` or check `(await oneTwentyEight.listen()).drums`. Compare the busiest fill with the scheduled cues before handing it off.

For application work, read [architecture](docs/ARCHITECTURE.md) and [extensions](docs/EXTENSIONS.md). Use the pinned pnpm version and frozen lockfile. Run `pnpm check` for types and tests and `pnpm gate` before a release: it also builds and inspects the export. `pnpm smoke` clicks through the studio in Chrome; it is advisory and does not block a release. Treat songs and plugins as executable code. Keep personal recordings and local drafts out of distribution.

<!-- BEGIN:nextjs-agent-rules -->

# This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->
