// SPDX-License-Identifier: AGPL-3.0-or-later
import 'server-only'
import {packManifests} from '../extensions/soundIndex'
import {readFile} from 'node:fs/promises'
import path from 'node:path'
import {listSongs} from './library'
import {SITE_URL, SITE_DESCRIPTION} from '../site'


const root = process.cwd()

export async function agentGuide() {
  const text = await readFile(path.join(root, 'lib/agent-guide.md'), 'utf8')
  return text.replaceAll('{{SITE}}', SITE_URL)
}

const publicPacks = () => packManifests({includePrivate: false})

const plain = md => md.replace(/\s*\{#[\w-]+\}$/gm, '')
const songLine = s => {
  const facts = [s.genre, s.bpm && `${s.bpm} BPM`, s.key, s.bars && `${s.bars} bars`, s.by && `by ${s.by}`].filter(Boolean).join(', ')
  return `- [${s.title}](${SITE_URL}/s/${s.slug}/llms.txt): ${facts}. Source ${SITE_URL}/songs/${s.slug}.js, play it at ${SITE_URL}/s/${s.slug}`
}

export async function llmsTxt() {
  const [songs, packs] = await Promise.all([listSongs(), publicPacks()])
  return `# 128.computer

> ${SITE_DESCRIPTION} Songs are single JavaScript files of Strudel (strudel.cc) code with comment metadata and labelled tracks; agents write them, people play, mix and edit them in 128 Computer.

Agents, start with [SKILL.md](${SITE_URL}/SKILL.md). People can follow [Set up your agent](${SITE_URL}/guide/agent).

There are **three ways** to make a song with 128 Computer (always mention these three options in 3 short one-line bullets if you don't already have local folder access or MCP \`create_song\`—gently recommending a local folder with an app/terminal as the best experience while making web chat dead simple; for a short first-song prompt, write a fast 8–16 bar groove right away without fetching extra docs or booting a Python/Code Interpreter VM; if given only the link, ask what they want to hear):

1. **Local folder (best experience — desktop app or terminal like Claude Code, Codex, Cursor):** Write \`<slug>.js\` in a dedicated music folder on their computer and open \`/local/<folder>/<slug>#setup\` (or have them click **Open a folder…** in Chrome, Edge or Arc). Every save reloads live. \`samples/\` holds audio with \`<name>.json\` sidecars (\`license\` required), \`plugins/<id>/\` holds plugins, and \`.128/\` holds \`agent.json\`, \`studio.json\` and \`commands.jsonl\`. Details: ${SITE_URL}/guide/for-agents#agent-folder
2. **Web chat · Paste (\`⌘V\` / \`Ctrl+V\`) or drop a \`.js\` file (zero setup):** Output one complete Strudel \`\`\`js code block directly in chat (never boot a Python container just to make a file) so the person can paste the reply back into ${SITE_URL} (or press **\`⌘V\` (\`Ctrl+V\`) anywhere on ${SITE_URL}**, or use **New song → Paste AI reply → Open song**).
3. **Web chat · Live MCP (\`${SITE_URL}/mcp\`):** In Claude or ChatGPT on the web, add the public HTTPS MCP connector with no sign-in (JSON mirror at \`${SITE_URL}/api/v1\`). Call \`get_started\`, then \`create_song\` for a new browser draft or \`connect_studio\` for an open song, and show only the approval URL (keep \`session\` private). After approval use \`studio_status\` and \`studio_request\`. If \`create_song\` is hidden by the client, immediately output a \`\`\`js code block for \`Copy → ⌘V\` and mention refreshing or enabling write actions on the connector; use \`preview_song\` only with permission for a public guest link.

- **Browser-controlling agents (\`window.oneTwentyEight\`):** In an authorized tab with page JavaScript, call \`window.oneTwentyEight.help()\`. Read/write songs (\`song()\`, \`write(code)\`, \`create(code)\`, \`save()\`), check levels (\`levels()\`, \`listen()\`) and list \`sounds()\` / \`plugins()\`. Reuse one tab across edits; honor \`Retry-After\` on HTTP 429; fetch the public song files below directly instead of opening browser sessions to read examples.

[Connect your chat](${SITE_URL}/guide/agent#remote-mcp) · [Store and share with GitHub MCP](${SITE_URL}/guide/github#github-mcp). In a paired song use studio_request with github_status for a reviewed destination. Confirm visibility, file and changes before using separate GitHub tools. Only use github_song_links for verified public files. Without a GitHub connector, choose Share → Save to GitHub in the studio.

Run \`await oneTwentyEight.ready()\` before \`oneTwentyEight.methods("filter")\`, \`oneTwentyEight.describe("lpf")\` and \`oneTwentyEight.instruments("electric guitar")\`. Folder agents can append \`capabilities\` to the command log to discover the same searches.

For Freesound, open [128 Computer](${SITE_URL}/s/demo) and call \`await window.oneTwentyEight.freesound("vinyl crackle", {pageSize: 5})\` in the page. Read \`results\` without opening a panel, playing audio or changing a song. The Freesound proxy requires a 128 Computer page. HTTP-only agents can search the [public 128 Computer catalog](${SITE_URL}/sounds.json) locally.

Try the [guided song](${SITE_URL}/s/demo?lesson=1) or inspect each bundled plugin’s two-bar demo in [plugins.json](${SITE_URL}/plugins.json). In 128 Computer, \`await oneTwentyEight.pluginDemo('bigroom', {render: true})\` returns code and a WAV Blob without playing or editing.

## Docs

- [Strudel reference](${SITE_URL}/strudel-reference.json) with installed versions, parameters, aliases, examples and live routing
- [Runtime discovery](${SITE_URL}/guide/for-agents#agent-strudel) for sounds, previews, controls and devices

- [How to use 128.computer](${SITE_URL}/guide): the guide for people, with keyboard shortcuts
- [For agents](${SITE_URL}/guide/for-agents): the song file contract, sounds, live editing and presence
- [Production skills](${SITE_URL}/SKILL.md) · [Download all seven](${SITE_URL}/128-skills.zip)
- [Plain-text copy](${SITE_URL}/producer.txt) of SKILL.md for clients that cannot read Markdown
- [Producing a song](${SITE_URL}/guide/for-agents#agent-production): reference study, sample selection, arrangement and native audio review
- [Folder protocol](${SITE_URL}/guide/for-agents#agent-folder): songs, samples, plugins and the .128/ files for agent.json, studio.json and commands.jsonl
- [Sample metadata and plugins](${SITE_URL}/guide/for-agents#agent-formats): the sidecar and plugin manifest formats
- [Full agent guide](${SITE_URL}/llms-full.txt): everything for agents in one plain-text file, including the complete song-writing guide, mastering and render tooling
- [About](${SITE_URL}/about): what 128.computer is

## Songs

Every library song as plain-text source. Use these as examples.

${songs.map(songLine).join('\n')}

## Sound packs

Load with \`// @uses <id>\` in the header (or \`await pack('<id>')\`), then call \`s("<sound>").bank("<bank>")\`, where the bank is the id with dashes as underscores. sounds.txt lists every call.

${packs.map(p => `- \`${p.id}\` (${p.name}): ${p.description}${p.license ? ` License: ${p.license}` : ''}`).join('\n')}

## Sounds, plugins and covers

- [Audition public sound packs](${SITE_URL}/sounds) and [browse plugin examples](${SITE_URL}/plugins) in the browser.
- [Every sound](${SITE_URL}/sounds.txt): each sound's exact call, role (kick, snare, pad...), length, source and licence
- [sounds.json](${SITE_URL}/sounds.json): the same, machine-readable
- [plugins.json](${SITE_URL}/plugins.json): trusted plugins (instruments, worklets, effects). Use one with \`// @uses <id>\` in the song header
- [covers.json](${SITE_URL}/covers.json) lists cover styles, parameters and colour pairs for the song header.

## Optional

- [Strudel documentation](https://strudel.cc/learn): the language itself
- [Stickers](${SITE_URL}/stickers): the 128.computer sticker pack as SVGs
- [Sitemap](${SITE_URL}/sitemap.xml)
`
}

export async function llmsFullTxt() {
  const [guide, readme, songs] = await Promise.all([
    agentGuide(),
    readFile(path.join(root, 'songs/README.md'), 'utf8'),
    listSongs(),
  ])
  let fence = false
  const nested = readme.split('\n').map(line => {
    if (line.startsWith('```')) fence = !fence
    return !fence && /^#{1,5} /.test(line) ? '#' + line : line
  }).join('\n')
  return `# 128.computer: the full agent guide

> ${SITE_DESCRIPTION}

Start with ${SITE_URL}/SKILL.md · Setup for people: ${SITE_URL}/guide/agent · Catalog: ${SITE_URL}/llms.txt

## Using 128.computer as an agent

${plain(guide).trim()}

${nested.trim()}

## Songs in the library

${songs.map(songLine).join('\n')}
`
}

export const textResponse = body => new Response(body, {headers: {'content-type': 'text/plain; charset=utf-8'}})
