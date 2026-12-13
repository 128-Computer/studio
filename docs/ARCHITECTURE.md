# How 128 Computer works

A song is a text file. The editor, mixer and arrangement read the same source. UI edits rewrite the relevant part of the file. The engine evaluates a complete revision and reports its tracks. The current draft stays available after a syntax error.

| Responsibility | Start here |
| --- | --- |
| Routes and production selection | `app/`, `lib/server/library.ts` and `catalog.json` |
| Audio and offline rendering | `lib/audio/engine.ts`, `master.ts` and `render.ts` |
| Pure song parsing and edits | `lib/song/` |
| Browser agents and files | `lib/studioApi.ts`, `lib/storage/folder.ts` and `lib/agent-guide.md` |
| Plugins and packs | `lib/extensions/` and `lib/server/packFiles.ts` |
| UI and styling | `components/studio/`, feature folders, `components/ui/` and `app/styles/` |

## Boundaries

Use TypeScript for app modules and TSX for React. Keep songs, plugin entry points and cover files compatible with the JavaScript authoring format. Node and the browser share the song parser. Imports used directly by Node include the file extension. The app checks all TS and TSX. `tsconfig.core.json` enforces full strict checks on the editing, parsing, validation, file and timing modules it lists. The broader app still allows implicit `any` and relaxed null checks. Expand the strict list as those types stabilize.

`.dev.ts` routes are available only on the development server. `.prod.ts` routes generate static files. The catalog controls public songs and packs. A new bundled plugin needs review because webpack discovers modules under `plugins/`. Never place untrusted code there.

The scheduler and decoded audio survive development reloads. Visual meters share the clock in `lib/audio/frame.ts`. Unsubscribe on unmount. Use the shared hit feed for note events. `useDiskWatch` gates polling on development or an open folder. 128 Computer and renderer keep independent audio contexts and Strudel state. The renderer receives approved plugin URLs and local sample mappings for each export. A CLI render has no access to a connected browser folder.

During playback the engine scans eight bars for sample URLs, updates the window every four bars and runs up to four preload requests. Timeline analysis works in four-bar slices and yields after five milliseconds between queries. Clip drawings subscribe to their own waveform revisions. Two workers fill sample envelopes. Long scores use fewer visual samples per bar without changing the audio sample rate. One song remains in the arrangement cache in memory. Completed plugin buffers have a 64 MiB reuse budget. Active voices and third-party decoded sample caches have separate lifetimes.

The arrangement and mixer share one analysis of the last evaluated song. `components/arrange/volume.ts` reads the one-based bar and linear gain pairs in `.gain(sweep(...))` and `.gain(rideFader(...))`. Both helpers in the existing scores use cosine interpolation. Other varying gains use peak values from the same note queries, capped at 1,024 samples per track. The graph shows programmed gain in dB, before manual trim and effects. It never runs song code or writes to the mixer. Bump the analysis cache key when the stored representation changes.

The live context limits generated room impulses to 2.5 seconds or 120,000 frames, whichever is shorter. It keeps the stereo impulse and original decay curve up to the last 80 ms, fades the end and adjusts the send for RMS normalization. Long generated reverbs can sound shorter during playback. Custom impulse responses and offline mixdowns keep the full effect. The adapter depends on Superdough 1.4 assigning generated impulses asynchronously. Recheck the browser test when upgrading it.

For playback regression testing, the Chrome smoke test plays a 24-track, 128-bar arrangement with audio muted. It checks that the transport advances and logs browser underruns where supported. Compare the same sections and viewport when profiling. Browser heap measurements exclude some native audio allocations.

Use the existing React Aria controls and tokens. `app/globals.css` orders feature styles and responsive overrides. Check both light and dark views at desktop and phone widths after a style change.

## Song previews

The library and social images share the SVG renderer in `components/brand/Cover.tsx`. Open `/og/iron-bend.png` during development to inspect the 1200 × 630 result. The static build renders one PNG per catalog entry from its cover style, palette, seed, track data and credits. The image route uses Sharp on the build host. Playback and browsing require no image generation.

The Share menu uses one song key for four views. `/p/` plays the song, `/r/` opens the studio, `/embed/` shows the stem player and `/poster/` shows the printable poster. `lib/songLinks.ts` builds and reads those paths. A key is a published slug, a Gist ID, `gist/<id>/<filename>`, `gh/<owner>/<repo>/<ref>/<path>`, or `snapshot` with code in the URL fragment. Snapshots contain no private recordings. GitHub and snapshot songs run only in the guest frame. Existing studio paths and hash links remain valid.

## Security model

Songs and approved plugins execute with the page’s authority. Parsing, suspicious-code warnings and hash-based approval help a person review code. They provide no sandbox. A connected folder can be changed by local programs. Keep unrelated documents and credentials elsewhere. A changed plugin requires fresh approval. A share link carries source code in its fragment.

Songs from other people never run on the main origin. Shared links, `/gh/` and `/gist/` links and community picks stay at their address on 128.computer, which shows the sidebar and a Sandbox notice and puts the guest page (`play.128.computer`, or `127.0.0.1` when the main site is on `localhost`) in a frame where the editor would be. The guest page is the same app on a separate origin, so it can't read the GitHub sign-in, accounts, browser songs or a connected folder; GitHub and folders are switched off there, and the GitHub functions refuse its origin. It only runs inside that frame (a direct visit goes back to the main site), keeps no songs, and talks to the page around it only by `postMessage` to the main origin: the song it holds, and the library button. **Trust and keep** brings that code into your own songs through the usual check. `lib/guest.ts` decides where a song opens; `components/studio/SandboxFrame.tsx` is the frame. `_headers` lets only 128.computer frame the site, except `/embed/`. Link previews for `/gist/` and `/gh/` links come from server functions (`scripts/share-cards.ts`, `lib/shareCard.ts`): they read the song's header comments from GitHub without running it, put its title in the page's preview tags, and draw its card in plain JavaScript from letter masks made at release time.

## Remote music tools

The anonymous MCP endpoint at `/mcp` and the JSON API at `/api/v1` share `functions/_music.ts`. Catalog and guest-preview calls are stateless. `create_song` stages encrypted source for five minutes. Only a creation-specific approval may claim it. The tab validates the draft, requires explicit trust and opens a new browser project via `oneTwentyEight.create`. It renders a bounded opening excerpt locally. The first result includes levels, revision and an optional WAV. `studio_status` with `format` set to `summary` omits the WAV without consuming the result. `scripts/mcp.ts` packages the verified public catalog into the release, with no user files or per-call network lookups. See `/guide/agent#remote-mcp` for setup. The `github_status` studio action requires a separate review every time. It can return sign-in state, the linked file identifiers and saved revision, with a local comparison against that revision. A chat must use separately authorized GitHub tools for repository operations. The stateless `github_song_links` tool builds URLs from caller-confirmed public file details without looking up the repository.

`connect_studio` issues a five-minute approval link and an independent agent credential. Show only the link to the listener. The main site strips the fragment, locates eligible song tabs in the same browser profile using BroadcastChannel and asks for consent. The conditional database update in `functions/_studio.ts` grants a third, memory-only credential to the selected tab. No OAuth or GitHub identity is inferred. The receipt is a bearer credential visible to the chat client. Do not use this in a shared chat.

`studio_request` queues one operation. `studio_status` returns pending, idle, queued, ready, declined, expired or closed. The browser polls only while paired. `lib/agentSession.ts` dispatches allowlisted operations against the existing engine. Measurement and numeric analysis are included. Source, audio, gain and transport are preselected and can each be unchecked before approval. Every code proposal requires a matching revision, validation and manual trust before running. No remote file picker, repository or arbitrary method access. Execution ends on song change, page hide, disconnect or the one-hour limit. If a tab is killed without a pagehide event, the last encrypted result can remain readable to the agent until expiry.

The browser API, paired agents, folder watcher and checkout feed the same activity and edit UI. A paired presence request uses source permission or one-time review to read selection. Self-reported names carry no authority. The project activity channel carries display metadata only. Views follow saved projects and evaluated drafts through same-origin storage. Only the paired tab executes requests.

Spacefast Functions require the existing DB binding. No new secret or background process is needed. Only credential hashes and AES-GCM ciphertext for the latest job are stored alongside transient state. The relay itself sees plaintext while processing calls. New connections sweep expired rows. Run `pnpm build && pnpm smoke:studio` to exercise production browser code and the in-memory handlers without a local MCP server.

## Checks and releases

1. `pnpm check` runs both TypeScript configurations, Node tests for editing and agent contracts, and catalog checks. The test suite uses an isolated temporary folder.
2. `pnpm build` produces `out/`. `pnpm verify:export` compares routes and media with the catalog. Keep private files outside Git even when the export omits them.
3. `pnpm smoke` uses installed Chrome, a temporary profile and a loopback port. It mutes speakers, substitutes empty responses for remote sample indexes and checks real local audio, folder edits, plugin consent and WAV and MP3 downloads. The test uses a browser-owned directory in place of the native picker. `pnpm run ci` runs all three steps.
4. From a clean commit run `pnpm source:archive ../128-computer-source.tar.gz`. The command refuses to replace an existing file. It selects tracked files without Git history. With no destination it checks the selection only. Review contents, credits and redistribution rights before publishing. Start a public repository from the reviewed source tree with fresh history.
5. GitHub Actions tests Node 22.18, 24 and 26 on pull requests and main. A second job installs, builds and tests the extracted archive. Main pushes retain a verified source artifact for seven days. The jobs have read-only repository permissions and require no deployment credentials. Require both jobs in branch protection after the first hosted run.
6. A release bundles the matching source. Set `NEXT_PUBLIC_SITE_URL` when the production origin differs from https://128.computer. Serve extensionless paths such as `/s/iron-bend` from their exported HTML files. Verify the source link, attribution and native folder permissions on the target host.
