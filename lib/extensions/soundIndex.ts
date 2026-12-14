// SPDX-License-Identifier: AGPL-3.0-or-later
import 'server-only'
import {sampleMap, publicSamples} from '../server/packFiles'
import {pluginDemo} from './pluginDemo'
import {pluginDocumentation, validatePlugin} from './manifest'
import {readPluginManual} from '../server/pluginManual'
import catalog from '../../catalog.json'
import {readFile, readdir, stat} from 'node:fs/promises'
import path from 'node:path'
import gm from '@strudel/soundfonts/gm.mjs'
import {PACKS, REPL_BANKS, VCSL_INDEX, bankFor, shortNames} from './packs'
import {SITE_URL} from '../site'

// One index of every sound a song can call, built from packs/ at build time
// (and per request in development). Pack manifests are generated from each
// pack's own pack.json, sounds.json and strudel.json; nothing is written back.

const root = process.cwd()
const PACK_DIR = path.join(root, 'packs')
const PLUGIN_DIR = path.join(root, 'plugins')
const dev = process.env.NODE_ENV !== 'production'

const SPDX: [RegExp, string][] = [
  [/\bCC0\b/i, 'CC0-1.0'],
  [/CC BY-SA 4\.0/i, 'CC-BY-SA-4.0'],
  [/CC BY 4\.0/i, 'CC-BY-4.0'],
  [/CC BY 3\.0/i, 'CC-BY-3.0'],
  [/public domain/i, 'LicenseRef-PublicDomain'],
  [/original (synthesis|percussion|sound design)/i, 'LicenseRef-128-Original'],
]
export function spdxOf(text = '') {
  if (/^private|do not redistribute|must not be redistributed/i.test(text)) return 'LicenseRef-Private'
  const ids = [...new Set(SPDX.filter(([re]) => re.test(text)).map(([, id]) => id))]
  return ids.length ? ids.join(' AND ') : 'LicenseRef-Unknown'
}

const ROLES: [string, RegExp][] = [
  ['kick', /kick|^bd|floor|felt|step|thud|^k\d/i],
  ['snare', /snare|^sd|snap|back|wire|smack/i],
  ['clap', /clap|^cp|slap|hand/i],
  ['hat', /hat|^hh|^oh|silk|sand|brush|shake|tamb|tin|foot|air/i],
  ['cymbal', /ride|crash|cymbal/i],
  ['perc', /perc|conga|bongo|tom|rim|stick|palm|skin|clave|wood|guiro|quinto|beads|tap/i],
  ['vox', /voice|vocal|vox|choir|word|speak|breath|call|reply|night|dreams|tonight|free|let.?go/i],
  ['bass', /bass|sub|low|nova|res\b|acid|root/i],
  ['keys', /piano|upright|chord|stab|harp|vibes|marimba|zither|key/i],
  ['pad', /pad|swell|tide|cloud|bow|cello|flute|glass|drone/i],
  ['fx', /fx|riser|lift|rush|brake|tape|reverse|throw|wind|metro|post/i],
  ['ir', /^(hall|plate|room)$/i],
]
const roleOf = (...names) => {
  for (const n of names) for (const [role, re] of ROLES) if (n && re.test(n)) return role
  return 'other'
}

const readJson = async file => JSON.parse(await readFile(file, 'utf8'))
const dirs = async dir => (await readdir(dir, {withFileTypes: true}).catch(() => [])).filter(e => e.isDirectory() && !e.name.startsWith('.')).map(e => e.name).sort()

const variants = v => Array.isArray(v) ? v.length : typeof v === 'object' && v ? Object.keys(v).length : 1
const notesOf = v => v && typeof v === 'object' && !Array.isArray(v) ? Object.keys(v) : null

// A pack manifest: pack.json's fields, an SPDX licence id, and every sound
// with its call, role, tags, length and per-sound source where known.
export async function packManifest(id) {
  const dir = path.join(PACK_DIR, id)
  const meta = await readJson(path.join(dir, 'pack.json')).catch(() => ({}))
  const map = await sampleMap(id)
  const info = await readJson(path.join(dir, 'sounds.json')).catch(() => [])
  const bySound = new Map((Array.isArray(info) ? info : []).map(s => [s.sound ?? s.name, s]))
  const names = Object.keys(map).filter(k => k !== '_base')
  const short = shortNames(names)
  const bank = bankFor(id)
  const sounds = names.map(name => {
    const s = bySound.get(name) ?? {}
    const role = roleOf(s.group, short[name], name)
    return {
      name, bank, short: short[name], call: `s("${short[name]}").bank("${bank}")`, legacy: `s("${name}")`,
      role, tags: [...new Set([role, s.group?.toLowerCase()].filter(Boolean))],
      variants: variants(map[name]), notes: notesOf(map[name]),
      seconds: s.seconds ?? null, source: s.source ?? null,
      credit: typeof s.credit === 'string' ? s.credit : undefined,
      license: typeof s.license === 'string' ? s.license : undefined,
    }
  })
  const license = meta.license ?? ''
  return {
    schema: 1, id, bank, name: meta.name ?? id, description: meta.description ?? '',
    private: meta.private !== false, license, spdx: spdxOf(license), credit: meta.credit ?? '',
    sources: meta.sources ?? (meta.source ? [meta.source] : []),
    load: `await pack('${id}')`, uses: `// @uses ${id}`,
    tags: [...new Set(sounds.map(s => s.role))].filter(r => r !== 'other'),
    sounds,
  }
}

export async function packManifests({includePrivate = dev} = {}) {
  const all = await Promise.all((includePrivate ? await dirs(PACK_DIR) : catalog.packs).map(packManifest))
  return all.filter(p => includePrivate || !p.private)
}

// Public packs' files, for the static export.
export async function publicPackFiles() {
  const out = []
  for (const id of catalog.packs) {
    out.push([id, 'strudel.json'], [id, 'manifest.json'])
    for (const file of await publicSamples(id)) if (!process.env.NEXT_PUBLIC_PACK_CDN) out.push([id, ...file.split('/')])
  }
  return out
}

export {sampleMap}

export async function pluginManifests() {
  const out = []
  for (const id of (await dirs(PLUGIN_DIR)).filter(d => !d.startsWith('_'))) {
    try {
      const m = await readJson(path.join(PLUGIN_DIR, id, 'plugin.json'))
      validatePlugin(id, m, true)
      await stat(path.join(PLUGIN_DIR, id, 'index.js'))
      const published = catalog.plugins.includes(id)
      const manual = published ? (await readPluginManual(m))?.manual : undefined
      out.push({...m, id, manual, demo: published ? pluginDemo(m) : undefined, ...pluginDocumentation(m, published),
        uses: `// @uses ${id}@${m.version ?? '1'}`})
    } catch (error) { if (!dev) throw error; console.warn(error) }
  }
  return out
}

const SYNTHS = {
  name: 'Built-in synths', license: 'AGPL-3.0-or-later (Strudel)',
  sounds: [
    ['sine', 'pitched'], ['triangle', 'pitched'], ['square', 'pitched'], ['sawtooth', 'pitched'], ['supersaw', 'pitched'],
    ['pulse', 'pitched'], ['white', 'noise'], ['pink', 'noise'], ['brown', 'noise'], ['crackle', 'noise'],
    ['sbd', 'kick'], ['goabd', 'kick'], ['bytebeat', 'fx'],
    ['zzfx', 'fx'], ['z_sine', 'pitched'], ['z_sawtooth', 'pitched'], ['z_triangle', 'pitched'], ['z_square', 'pitched'], ['z_tan', 'pitched'], ['z_noise', 'noise'],
  ].map(([name, role]) => ({name, role, call: role === 'pitched' ? `note("c3 e3 g3").s("${name}")` : `s("${name}")`})),
}

// Sample sidecar: `<file>.json` beside an audio file. Fields: name, source
// (URL it came from), license (SPDX id), credit, tags, role, notes. Returns
// the normalised entry; `unlicensed` is true when no usable licence is given.
export function sampleMeta(json: Record<string, unknown> = {}, file = '') {
  const name = String(json.name ?? file.replace(/\.[^.]+$/, '')).toLowerCase().replace(/[^a-z0-9_]+/g, '_').replace(/^_+|_+$/g, '') || 'sound'
  const license = typeof json.license === 'string' ? json.license.trim() : ''
  return {
    name, file, source: typeof json.source === 'string' ? json.source : '', license, spdx: license ? spdxOf(license) : 'LicenseRef-Unknown',
    credit: typeof json.credit === 'string' ? json.credit : '', tags: Array.isArray(json.tags) ? json.tags.map(String) : [],
    role: typeof json.role === 'string' ? json.role : roleOf(name), notes: typeof json.notes === 'string' ? json.notes : '',
    unlicensed: !license || /unknown|^none$|noassertion/i.test(license),
  }
}

export async function soundIndex({sources = []} = {}) {
  const [packs, plugins] = await Promise.all([packManifests(), pluginManifests()])
  return {
    schema: 1,
    site: SITE_URL,
    howTo: 'Call a sound with s("name"). Pack sounds: add `// @uses <pack>` (or `await pack(\'<pack>\')`) and call s("<short>").bank("<bank>"). Variants: s("name:2"). Pitched maps: note("c4").s("name").',
    synths: SYNTHS,
    builtins: PACKS.filter(p => p.kind !== 'synth').map(({id, name, license, sounds, url}) => ({
      id, name, license, sounds, url, loaded: 'always',
      indexUrl: id === 'vcsl' ? VCSL_INDEX : REPL_BANKS.find(pack => pack.id === id)?.indexUrl,
      instruments: id === 'gm' ? Object.entries<string[]>(gm).map(([key, presets]) =>
        ({key, call: `note("c4").s("${key}")`, presets})) : undefined,
    })),
    packs,
    plugins,
    ...(sources.length ? {sources} : {}),
    yours: 'Sounds people drop into 128 Computer stay in their browser: s("<pack>_<sound>") or s("<sound>").bank("<pack>"). In a local checkout, GET /api/sounds lists them while 128 Computer is open.',
  }
}

export async function soundsTxt() {
  const idx = await soundIndex()
  const lines = [`# 128.computer sounds`, '', `> ${idx.howTo}`, '', `Machine-readable: ${SITE_URL}/sounds.json`, '', '## Always loaded', '']
  lines.push(`- Synths (${idx.synths.license}): ${idx.synths.sounds.map(s => s.name).join(', ')}`)
  for (const b of idx.builtins) lines.push(`- ${b.name} (${b.license}): ${b.sounds}`)
  lines.push('', '## Remote instruments', '',
    'Run `await oneTwentyEight.ready()` and search `oneTwentyEight.instruments("vcsl")` for registered VCSL calls. Index ' + VCSL_INDEX,
    '', 'General MIDI downloads a preset on first use. Select a zero-based preset with `.n(0)`. Check its terms before publishing.', '')
  for (const row of idx.builtins.find(b => b.id === 'gm').instruments)
    lines.push(`- \`${row.call}\` (${row.presets.length} presets)`)
  lines.push('', '## Packs', '')
  for (const p of idx.packs) {
    lines.push(`### ${p.name} (\`${p.id}\`)`, '', `${p.description} Licence: ${p.spdx}. ${p.credit}`.trim(), '', `Load with \`${p.uses}\`. Bank: \`${p.bank}\`.`, '')
    for (const s of p.sounds) lines.push(`- \`${s.call}\` ${s.role}${s.variants > 1 ? `, ${s.variants} ${s.notes ? 'notes' : 'variants'}` : ''}${s.seconds ? `, ${s.seconds}s` : ''}${s.source ? `. ${s.source}` : ''}`)
    lines.push('')
  }
  if (idx.plugins.length) {
    lines.push('## Plugins', '')
    for (const p of idx.plugins) lines.push(`- \`${p.uses}\`: ${p.description} Adds ${Object.entries<string[]>(p.provides ?? {}).filter(([, v]) => v.length).map(([k, v]) => `${k} ${v.join(', ')}`).join('; ')}.`)
  }
  return lines.join('\n') + '\n'
}
