// SPDX-License-Identifier: AGPL-3.0-or-later
// One song explained for agents, at /s/<slug>/llms.txt: what it is, how it's
// built, where to play and fetch it, and how to work on it.
import {parseMeta, splitTracks} from './parse.ts'
import {SITE_URL} from '../site.ts'

const EFFECTS = ['lpf', 'hpf', 'bpf', 'djf', 'vowel', 'room', 'delay', 'distort', 'shape', 'crush', 'coarse', 'phaser', 'compressor', 'duckorbit', 'tremolosync', 'pan', 'jux', 'swingBy', 'off', 'degradeBy', 'chop', 'striate', 'velocity']

export function songLlms(slug: string, code: string, hasLinerNotes = false) {
  const m = parseMeta(code, slug)
  const facts = [m.genre, `${m.bpm} BPM`, m.key, `${m.bars} bars`].filter(Boolean).join(', ')
  const credits = m.credits
  const tracks = m.facts.tracks
  const texts = Object.fromEntries(splitTracks(code).map(t => [t.id, code.slice(t.start, t.end)]))
  const fx = (id: string) => EFFECTS.filter(f => texts[id]?.includes(`.${f}(`))
  const lines = [
    `# ${m.title}`,
    '',
    `> ${m.description ? m.description + ' ' : ''}${facts}${m.by ? `, by ${m.by}` : ''}. A song on 128.computer, written in Strudel code.`,
    '',
    `- Play and edit: ${SITE_URL}/s/${slug}`,
    `- Source (plain text): ${SITE_URL}/songs/${slug}.js`,
    `- Embed: ${SITE_URL}/embed/${slug} (oEmbed: ${SITE_URL}/oembed/${slug}.json)`,
    `- Agent setup: ${SITE_URL}/SKILL.md · Catalog: ${SITE_URL}/llms.txt · File format: ${SITE_URL}/guide/for-agents`,
  ]
  if (hasLinerNotes) lines.push('- Liner notes (Markdown) ' + SITE_URL + '/songs/' + slug + '.notes.md')
  if (credits.length) lines.push('', '## Credits', '', ...credits.map(c => `- ${c.name}${c.note ? ` (${c.note})` : ''}${c.ai ? ' · AI' : ''}`))
  if (m.sections.length) lines.push('', '## Sections', '', ...m.sections.map((s, i) => {
    const end = m.sections[i + 1]?.bar ?? m.bars
    return `- Bars ${s.bar + 1}–${end}: ${s.name}`
  }))
  lines.push('', '## Tracks', '', ...tracks.map(t => {
    const effects = fx(t.id)
    const bits = [t.kind, t.sounds.length && `sounds ${t.sounds.join(', ')}`, effects.length && `effects ${effects.join(', ')}`, t.muted && 'muted'].filter(Boolean)
    return `- \`${t.id}\` ${t.name}: ${bits.join('; ')}`
  }))
  if (m.facts.uses.length) lines.push('', '## Plugins', '', `This song loads ${m.facts.uses.map(u => `\`${u}\``).join(', ')} (\`// @uses\`). Their manifests are at ${SITE_URL}/plugins.json.`)
  lines.push('', '## Working on this song', '',
    `- To remix it, fetch the source, keep the header format (\`// @from ${SITE_URL}/s/${slug}\`), change \`@title\`, and add yourself to \`@by\` (for example \`// @by ${m.by ? m.by + ', ' : ''}<your name> (remix)\`).`,
    `- **Local folder (best with Claude Code, Codex or Cursor):** save your version as \`<new-slug>.js\` in the connected music folder so every save reloads live.`,
    `- **Web chat:** return a complete \`\`\`js song block or \`.js\` file for the person to paste or drop onto ${SITE_URL} (**New song → Paste AI reply → Open song**), or use the live MCP connector at \`${SITE_URL}/mcp\` (\`get_started\`, then \`create_song\` or \`connect_studio\`). With a browser tool, open ${SITE_URL}/s/${slug}, call \`window.oneTwentyEight.help()\`, and use \`await oneTwentyEight.remix()\` or \`oneTwentyEight.create(code)\`.`,
    '- Change one track at a time and keep the bar count and sections in step with `@bars` and `@section`.',
    '', '## Code', '', '```js', code.trimEnd(), '```', '')
  return lines.join('\n')
}
