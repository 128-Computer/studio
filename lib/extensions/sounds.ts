// SPDX-License-Identifier: AGPL-3.0-or-later
'use client'
// The sound index for the browser: every callable sound as a flat row, built
// from the registered sound map (instant) and the prebuilt /sounds.json
// manifests (pack names, roles, lengths). Nothing is decoded until someone
// auditions a sound.
//
// Drag payload: MIME `text/x-128-sound` holds JSON {name, bank, call, kind,
// pack}; `text/plain` holds the call, e.g. s("step").bank("room_takes").

export const SOUND_MIME = 'text/x-128-sound'

import {presetCall} from '../song/soundEdits'
import {GM, VCSL, REPL_BANKS} from './packs'
import {runtime as G} from '../audio/hot'
const listeners = new Set<() => void>()
let cachedMap: object | undefined
let manifest = null, manifestPromise = null, cache = null, cacheKey = ''

export function loadManifest() {
  return manifestPromise ??= fetch('/sounds.json').then(r => r.ok ? r.json() : null).catch(() => null)
    .then(m => { manifest = m; cache = null; for (const fn of listeners) fn(); return m })
}
export function onSoundIndex(fn) { listeners.add(fn); return () => { listeners.delete(fn) } }

// Sounds from another source (an agent's sample folder, say). Each sound:
// {name, bank?, key?, call?, license?, credit?, source?, tags?, role?,
// seconds?, pitched?}. A missing licence is shown as a flag, not hidden.
const sources = new Map()
export function registerSoundSource(id, {name = id, sounds = []} = {}) {
  sources.set(id, {name, sounds})
  cache = null
  for (const fn of listeners) fn()
  return () => { sources.delete(id); cache = null; for (const fn of listeners) fn() }
}
if (typeof window !== 'undefined') (window.requestIdleCallback ?? setTimeout)(() => loadManifest())

const unlicensed = l => !l || /unknown|^none$|noassertion/i.test(l)
const licence = id => id && id.replace(/LicenseRef-128-Original/g, 'original').replace(/LicenseRef-PublicDomain/g, 'public domain').replace(/LicenseRef-Private/g, 'private').replace(/LicenseRef-Unknown/g, 'licence unknown').replace(/ AND /g, ' + ')
const KIND = {kick: 'drums', snare: 'drums', clap: 'drums', hat: 'drums', cymbal: 'drums', perc: 'drums', bass: 'melodic', keys: 'melodic', pad: 'melodic', pitched: 'melodic', vox: 'fx', fx: 'fx', noise: 'fx', ir: 'fx'}
const DRUM = /^(bd|sd|hh|oh|ch|cp|rim|rs|lt|mt|ht|cr|rd|cb|perc|tom|sh|tb|misc|fx)\d*$/
const guessRole = name => /bd|kick/.test(name) ? 'kick' : /sd|snare/.test(name) ? 'snare' : /cp|clap/.test(name) ? 'clap' : /hh|oh|ch|hat/.test(name) ? 'hat' : /cr|rd|ride|crash/.test(name) ? 'cymbal' : DRUM.test(name) ? 'perc' : 'other'

// Every sound as {id, name, bank, call, kind, group, source, role, seconds,
// variants, pitched, pack, license, key}. `key` is what superdough plays.
export function getSoundIndex() {
  const map: Record<string, {data?: {samples?: object, tables?: string[], fonts?: string[], tag?: string, type?: string}}> = G.webaudio?.soundMap?.get() ?? {}
  const key = Object.keys(map).length + ':' + (manifest ? 'm' : '') + ':' + (G.userSounds?.version ?? 0)
  if (cache && map === cachedMap && key === cacheKey) return cache
  const rows = [], taken = new Set()
  for (const p of manifest?.packs ?? []) for (const s of p.sounds) {
    const k = `${p.bank}_${s.short}`.toLowerCase()
    taken.add(k)
    // Only hide a legacy pack alias while it replaces the original sound.
    // For example studio_bank_pulse is a vocal, while pulse is a synth.
    const alias = s.name.toLowerCase()
    if (map[k] && map[alias] !== G.baseSounds?.[alias]) taken.add(alias)
    rows.push({id: 'p/' + k, name: s.short, bank: p.bank, call: s.call, group: 'pack', source: p.name, pack: p.id, role: s.role, kind: KIND[s.role] ?? 'fx', seconds: s.seconds, variants: s.variants, pitched: !!s.notes, license: s.license || p.license || licence(p.spdx), credit: s.credit || p.credit, url: s.source, unlicensed: unlicensed(s.license || p.spdx), tags: s.tags, key: k})
  }
  for (const [sid, src] of sources) for (const s of src.sounds) {
    const k = (s.key ?? (s.bank ? `${s.bank}_${s.name}` : s.name)).toLowerCase()
    if (taken.has(k)) continue
    taken.add(k)
    const role = s.role ?? guessRole(s.name)
    rows.push({id: 'x/' + sid + '/' + k, name: s.name, bank: s.bank, call: s.call ?? (s.bank ? `s("${s.name}").bank("${s.bank}")` : `s("${s.name}")`), group: 'folder', source: src.name, role, kind: KIND[role] ?? (s.pitched ? 'melodic' : 'fx'), seconds: s.seconds, pitched: !!s.pitched, license: licence(s.license) || 'no licence', credit: s.credit, url: s.source, tags: s.tags, unlicensed: unlicensed(s.license), key: k})
  }
  for (const [k, v] of Object.entries(map)) {
    if (taken.has(k) || k === '_base') continue
    const d = v?.data ?? {}
    const variants = Array.isArray(d.samples) ? d.samples.length : d.samples ? Object.keys(d.samples).length : 1
    const pitched = !!d.samples && !Array.isArray(d.samples)
    if (d.type === 'soundfont' && d.fonts) {
      rows.push({id: 'gm/' + k, name: k, key: k, call: `note("c4").s("${k}")`, group: GM.id, source: GM.name,
        credit: GM.credit + ' · ' + d.fonts.join(', '), license: GM.license, url: GM.url,
        role: 'pitched', kind: 'melodic', pitched: true, variants: d.fonts.length, presets: d.fonts})
    } else if (d.tag === 'vcsl') {
      if (!k.startsWith('vcsl_')) continue
      const name = k.slice(5)
      const role = pitched ? 'pitched' : guessRole(name)
      rows.push({id: 'v/' + k, name, bank: 'vcsl', key: k, call: (pitched ? 'note("c4").' : '') + `s("${name}").bank("vcsl")`,
        group: VCSL.id, source: VCSL.name, credit: VCSL.credit, license: VCSL.license, url: VCSL.url,
        kind: KIND[role] ?? 'drums', role, pitched, variants})
    } else if (d.tag === 'uzu' || d.tag === 'mridangam' || d.type === 'wavetable') {
      const wave = d.type === 'wavetable'
      const pack = REPL_BANKS.find(p => p.id === (wave ? 'wavetable' : d.tag))
      const bank = !wave && k.startsWith(pack.id + '_') ? pack.id : undefined
      const name = bank ? k.slice(bank.length + 1) : k
      const role = wave ? 'pitched' : guessRole(name)
      const stock = !wave || G.baseSounds?.[k] === v || d.tag === 'wavetable'
      rows.push({id: 'r/' + k, key: k, name, bank, role, pitched: wave, variants: d.tables?.length ?? variants,
        group: pack.id, source: stock ? pack.name : 'Song wavetable', kind: wave ? 'melodic' : 'drums',
        ...(stock ? {credit: pack.credit, license: pack.license, url: pack.url} : {}),
        call: (wave ? 'note("c3").' : '') + 's("' + name + '")' + (bank ? '.bank("' + bank + '")' : '')})
    } else if (d.tag === 'user') {
      const info = G.userSounds?.meta?.[k]
      if (info?.alias) continue
      if (!info && !k.includes('_')) continue
      const i = k.indexOf('_')
      const bank = info?.bank ?? k.slice(0, i)
      const name = info?.name ?? k.slice(i + 1)
      rows.push({id: 'u/' + k, name, bank, call: `s("${name}").bank("${bank}")`, group: 'yours', source: 'Yours · ' + bank, role: guessRole(name), kind: 'yours', variants, key: k})
    } else if (d.type === 'synth' || d.type === 'soundfont') {
      if (['user', 'one', 'bus', 'tri', 'sqr', 'saw', 'sin'].includes(k)) continue
      rows.push({id: 's/' + k, name: k, call: `note("c3").s("${k}")`, group: 'synth', source: 'Synth', role: /noise|white|pink|brown|crackle/.test(k) ? 'noise' : /bd$/.test(k) ? 'kick' : 'pitched', kind: /noise|white|pink|brown|crackle|bytebeat/.test(k) ? 'fx' : /bd$/.test(k) ? 'drums' : 'melodic', pitched: !/bd$|noise|white|pink|brown|crackle/.test(k), key: k})
    } else if (d.type === 'sample' && k.includes('_')) {
      const i = k.indexOf('_'), bank = k.slice(0, i), name = k.slice(i + 1), role = guessRole(name)
      rows.push({id: 'm/' + k, name, bank, call: `s("${name}").bank("${bank}")`, group: 'machine', source: bank, role, kind: role === 'other' ? 'fx' : 'drums', variants, pitched, key: k})
    } else if (d.type === 'sample') {
      const role = k === 'piano' ? 'keys' : guessRole(k)
      rows.push({id: 'd/' + k, name: k, call: `s("${k}")`, group: 'dirt', source: k === 'piano' ? 'Salamander piano' : 'Dirt samples', role, kind: KIND[role] ?? (pitched ? 'melodic' : 'fx'), variants, pitched, key: k})
    }
  }
  cachedMap = map; cache = rows; cacheKey = key
  return rows
}

export function soundPayload(row, variant = 0) {
  const preset = row.group === 'gm' && Number.isInteger(variant) && variant >= 0 && variant < row.variants ? variant : undefined
  return {name: row.name, bank: row.bank ?? null, preset, call: row.call + presetCall({name: row.name, group: row.group, preset}), kind: row.kind, pack: row.pack ?? null, key: row.key, role: row.role, group: row.group}
}

export function readSoundDrag(dt) {
  try {
    const data = JSON.parse(dt.getData(SOUND_MIME))
    const valid = (v: unknown) => typeof v === 'string' && /^[a-z0-9_.-]+$/i.test(v)
    if (!valid(data.name) || (data.bank != null && !valid(data.bank)) || (data.pack != null && !valid(data.pack))) return null
    const row = getSoundIndex().find(r => r.name === data.name && (r.bank ?? null) === data.bank && (r.pack ?? null) === data.pack)
    return row ? soundPayload(row, data.preset) : null
  } catch { return null }
}
export const isSoundDrag = dt => !!dt && [...(dt.types ?? [])].includes(SOUND_MIME)
