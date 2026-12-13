'use client'
// window.oneTwentyEight: the studio for agents that drive a browser (Claude in Chrome,
// Codex, ChatGPT agent). Everything an agent needs is a call away in the page:
// read and write the song, hear it, look up sounds and plugins. Every method
// returns plain data (or a promise of it), so results read well in a tool call.
import {historyTarget} from './storage/folder'
import {recordVersion, summary, versions} from './storage/versionHistory'
import {musicMath} from './song/scoreAnalysis'
import type {ReportOptions} from './audio/scoreReport'
import * as engine from './audio/engine'
import {songUrl} from './songUrl'
import {availablePlugins, makeDiscovery} from './studioDiscovery'
import {getSoundIndex} from './extensions/sounds'
import catalog from '../catalog.json'
import {pluginDocumentation, pluginMethods} from './extensions/manifest'
import {pluginDemo, type DemoOptions} from './extensions/pluginDemo'
import {pluginCall} from './extensions/pluginEdits'
import type {Song} from './contracts'
import {NATIVE_EFFECTS} from './extensions/nativeEffects'
import {renderMp3, renderWav, renderInFrame} from './exportSong'
import {parseMeta, splitTracks} from './song/parse'
import {githubLink, parseRepo} from './github/links'
import {savedRepo} from './github/prefs'
import {localSamplesIn, saveSong} from './github/save'
import {isConnected} from './github/client'
import {githubStatus} from './github/status'
import {linkFor} from './github/linked'
import {searchFreesound, getFreesound, type FreesoundOptions} from './freesound'
import {addFreesound, creditLine, freesoundSlug} from './song/freesoundEdits'

const HELP = `window.oneTwentyEight: 128.computer for browser agents. All methods return data; await the async ones.

Songs are Strudel code. Start with await oneTwentyEight.docs('skills') (/SKILL.md). For the file format use await oneTwentyEight.docs() (or ${typeof location !== 'undefined' ? location.origin : ''}/llms-full.txt).

  await oneTwentyEight.docs('skills')   → production library. Also 'producer', 'listen', 'reference', 'samples', 'arrangement', 'mix', 'mastering'
  oneTwentyEight.presence()             → selected track, view, one-based bar and playing. Pass {who, track, note} to show your cursor or {status:"done"} to clear.
  oneTwentyEight.song()                 → {slug, title, remix, bpm, bars, code, tracks, error, playing, position}
  await oneTwentyEight.write(code)      → evaluates and shows the new code; {ok, tracks} or {ok: false, error}
                                  Write the whole file. Await each operation before starting the next.
  await oneTwentyEight.remix()          → open a credited copy of the current library song in the connected folder or browser, returning its slug
  await oneTwentyEight.create(code)     → a new song in this browser from code, opened; returns its slug
  await oneTwentyEight.save()           → keeps the open song (in this browser, its folder, or a download)
  await oneTwentyEight.history()        → version summaries for the open folder or browser song, newest first
  await oneTwentyEight.checkpoint(name) → keep a named copy of the current draft, returning its id
  await oneTwentyEight.restore(id)      → save that version after backing up the current source
  oneTwentyEight.list()                 → songs you can open; await oneTwentyEight.open(slug)
  Transport bars count from zero. Only play out loud when asked.
  await oneTwentyEight.play(bar?) · oneTwentyEight.pause() · oneTwentyEight.stop() · oneTwentyEight.seek(bar)
  await oneTwentyEight.analyze({from:1,to:8}) → scheduled score, no playback or mix render. One-based inclusive bars.
  await oneTwentyEight.drums({from:1,to:8}) → drummer tags, inferred hits, extra strokes, longest rolls and flags
  await oneTwentyEight.collisions({tracks:['kick','bass'],withinMs:25}) → onset pairs. Offset is second track minus first.
  await oneTwentyEight.harmony()        → overlapping pitches, unisons and notes held across chord changes
  await oneTwentyEight.groove({grid:16}) → signed timing offsets and spread by track
  await oneTwentyEight.momentum({phraseBars:8}) → density, layer changes and rhythmic similarity
  await oneTwentyEight.samples.analyze() → registered sounds, unresolved names and slices. inspect:true decodes source files.
  await oneTwentyEight.conflicts({from:1,to:16}) → ranked likely masking and drum smears: bar and beat, tracks, notes or
                                  samples, ms, Hz or dB, reason, uncertainty and one A/B to try. Score and source
                                  evidence only; inspect:true also decodes samples not yet loaded.
  await oneTwentyEight.checkConflict('s1') → opt-in: renders that finding's bars as separate stems before the master at
                                  unchanged gain; shared and masked bands, transient overlap, sum-vs-separate dB.
                                  Also takes {from,to,tracks:[a,b]}; add code:'…' to measure a B version
                                  without touching the draft. Then hear the passage before judging.
  All accept {from,to,tracks,withinMs:25,grid:16,phraseBars:8,limit:12}. Omit to scan the full source.
  oneTwentyEight.math                   → stepMs(bpm,divisions), cycles(ms,bpm), loop(seconds,bars,targetBpm),
                                  midi(note), hz(midi), fromHz(hz), gain(db)
  oneTwentyEight.levels()               → live peak per track and master in dBFS while playing (-100 is silence)
  await oneTwentyEight.listen()         → offline render. preMaster gives raw peakDb and clippedBars (null if incomplete).
                                  peakDb, clipped, rmsDbPerBar and silentBars measure output after mastering.
                                  Includes drums.tracks and drums.flags for the animated drummer.
  await oneTwentyEight.audio('mp3'|'wav', {from, to, tracks}?) → rendered audio as a Blob, MP3 by default; bars (one-based, inclusive) and track labels render as wav
  await oneTwentyEight.ready()          → wait for Strudel and sample indexes before discovery. No playback or device requests.
  oneTwentyEight.capabilities()         → versions, counts by source, live routing status, visuals, limitations, links and folder commands
  oneTwentyEight.describe('csound')     → example for a worker-rendered instrument. Also 'mondo', 'xen', 'gamepad', 'gravityY', 'midimaps', 'mqtt', 'initHydra'
  Live device access belongs to the person in Settings. Check capabilities().inputs, .midi, .osc and .mqtt before using routes.
  oneTwentyEight.methods('filter')      → runtime methods, controls, globals and plugins by name, tag or description. Omit query for all.
  oneTwentyEight.describe('lpf')        → one method with aliases, parameters and example where known, or null
  oneTwentyEight.instruments('electric guitar') → exact keys, calls, @uses, credits, registration and GM presets. Omit query for all.
  await oneTwentyEight.preview(key, {note:60, variant:0}) → offline WAV Blob for a catalog key, no draft changes or speaker output
  await oneTwentyEight.docs('strudel')  → JSON text of runtime capabilities and callable entries. Try 'strudel:lpf' for one.
  oneTwentyEight.effects()              → built-in Strudel effects with calls for this song
  oneTwentyEight.sounds(query?)         → sounds you can call with s("…"), with their bank and source
  await oneTwentyEight.freesound(query, {duration, license, tag, sort, page, pageSize}?) → Freesound search through
                                  128.computer. duration: 'lt1'|'1-5'|'5-30'|'gt30'; license: 'cc0'|'by'|'by-nc';
                                  pageSize ≤ 30. Each result has id, name, username, licenseName, license, url,
                                  duration and preview (the HQ MP3 on cdn.freesound.org). Nothing plays.
  await oneTwentyEight.addFreesound(id) → adds a credit comment and samples({fs_<name>: '<preview>'}) to the song's
                                  setup and returns {name, call, credit}. Then play it with s("fs_<name>").
  await oneTwentyEight.pluginDemo(id, {params, bypass, render}?) → {title, hint, fn, effect, code} for a bundled plugin.
                                  render:true adds a silent offline WAV Blob as wav. No song edits.
  oneTwentyEight.plugins()              → calls, instrument and effect method names, parameter help, tags, docsUrl and examples
  await oneTwentyEight.docs('plugin:sixty') → one plugin's manifest, examples and any bundled Markdown manual
  await oneTwentyEight.docs(topic?)     → the guide as text: 'all' (default), 'sounds', 'plugins', 'covers'
                                  or 'song' for the open library song's guide and original code
  oneTwentyEight.githubStatus()        → redacted GitHub sign-in, file link and save mode. Remembered sessions may need sign-in.
                                  A commit needs the person's permission and repository write access.
  oneTwentyEight.githubLink(owner, repo, ref, path) → the 128.computer link that opens a .js file in a public repo.
                                  A branch follows edits; a commit SHA never changes.
  await oneTwentyEight.saveToGitHub({repo:'owner/name', folder:'songs', branch:'main'}?) → uses the repo the person
                                  chose in Share → Save to GitHub when omitted. Connected: commits the song
                                  and its local samples, returning {mode:'commit', sha, link}. Otherwise
                                  {mode:'page', url, prefilled, link} for the person to open; nothing opens.
                                  Connected, the song stays linked to its file and later calls update it. If the
                                  file changed on GitHub since, nothing is written: {mode:'conflict', reason}. Ask
                                  the person, then pass {overwrite: true} to replace it.
                                  With the gh CLI you can also push to their repo directly.

Work in small steps: write(), analyze(), revise the score, then listen() and hear the actual audio.
Put // @by <your model name> (role) at the top of songs you write.`

export type AgentFocus = {who?: string, track?: string, note?: string, status?: 'working'|'done'}
export type StudioBridge = {
  presence(focus?: AgentFocus): {track:string|null, view:string, bar:number, playing:boolean}
  slug: string | null
  songs: Song[]
  error: Error | null
  codeNow(): string
  write(code: string, who?: string): Promise<{ok: boolean, error?: string}>
  save(): Promise<boolean | void>
  restore(id: string): Promise<{ok: boolean, error?: string}>
  remix(): Promise<string>
  create(code: string): Promise<string>
  open(slug: string): Promise<void>
}
// oneTwentyEight is the documented name. The others catch common misspellings.
const NAMES = ['oneTwentyEight', 'onetwentyeight', 'OneTwentyEight', 'oneTwentyEightComputer'] as const
declare global { interface Window { oneTwentyEight?: ReturnType<typeof makeStudio>, onetwentyeight?: ReturnType<typeof makeStudio>, OneTwentyEight?: ReturnType<typeof makeStudio>, oneTwentyEightComputer?: ReturnType<typeof makeStudio> } }

const db = (x: number) => x > 1e-5 ? Math.round(20 * Math.log10(x) * 10) / 10 : -100

function makeStudio(get: () => StudioBridge) {
  // Reject overlapping edits instead of silently applying them to a different file.
  let busy = false
  async function change<T>(action: () => Promise<T>) {
    if (busy) throw new Error('Another edit is in progress. Await it before editing or saving.')
    busy = true
    try { return await action() } finally { busy = false }
  }
  async function analyze(input: ReportOptions = {}) {
    const s = get()
    if (!s?.slug) throw new Error('Open a song first')
    if (s.error) throw new Error('Fix the current song error before analysis')
    const code = s.codeNow()
    const check = () => {
      const now = get()
      if (busy || now?.slug !== s.slug || now.error || now.codeNow() !== code) {
        throw new Error('Song changed or still evaluating. Retry analysis after the edit.')
      }
    }
    check()
    const {scoreReport} = await import('./audio/scoreReport')
    check()
    return {slug: s.slug, ...await scoreReport(code, input, check)}
  }
  let lastFindings: {slug: string, code: string, findings: any[]} | null = null
  async function conflicts(o: ReportOptions = {}) {
    const report = await analyze(o)
    lastFindings = {slug: report.slug, code: get().codeNow(), findings: report.conflicts.findings}
    return {slug: report.slug, from: report.from, to: report.to, bpm: report.bpm, ...report.conflicts}
  }
  async function checkConflict(target: string | {from: number, to: number, tracks: string[], code?: string}) {
    const s = get()
    if (!s?.slug) throw new Error('Open a song first')
    const current = s.codeNow()
    const code = typeof target === 'object' && typeof target.code === 'string' ? target.code : current
    let range = target
    if (typeof target === 'string') {
      if (!lastFindings || lastFindings.slug !== s.slug || lastFindings.code !== current) throw new Error('Run oneTwentyEight.conflicts() on the current code first')
      const f = lastFindings.findings.find(x => x.id === target)
      if (!f) throw new Error('Unknown finding id. Use one from oneTwentyEight.conflicts().findings')
      range = f.check
    }
    const {from, to, tracks} = range as {from: number, to: number, tracks: string[]}
    const ids = engine.trackIds()
    if (!Number.isInteger(from) || !Number.isInteger(to) || from < 1 || to < from || to - from > 3) throw new Error('Check one to four bars: {from, to} inclusive, one-based')
    if (!Array.isArray(tracks) || tracks.length !== 2 || !tracks.every(t => ids.includes(t)) || tracks[0] === tracks[1]) throw new Error('Name two different tracks from ' + ids.join(', '))
    // Same code, same bars, the song's own fader gains with solo and mute cleared.
    const mix = Object.fromEntries(Object.entries(engine.getState().mix ?? {}).map(([k, m]: [string, any]) => [k, {...m, solo: false, mute: false}]))
    const stems: Float32Array[] = []
    let rate = 44100
    for (const track of tracks) {
      const parts: Float32Array[] = []
      const r = await renderInFrame(code, chunk => { parts.push(Float32Array.from(chunk)) }, undefined, {from: from - 1, to, tail: .5, tracks: [track], capture: 'pre', mix})
      rate = r.sampleRate
      const total = parts.reduce((a, p) => a + p.length, 0) / 2, mono = new Float32Array(total)
      let k = 0
      for (const p of parts) for (let i = 0; i < p.length; i += 2) mono[k++] = (p[i] + p[i + 1]) / 2
      stems.push(mono)
      if (get().codeNow() !== current) throw new Error('Song changed during the check. Run it again.')
    }
    const {compareStems} = await import('./audio/transients')
    return {evidence: 'render', from, to, tracks, variant: code !== current, ...compareStems(stems[0], stems[1], rate, tracks as [string, string]),
      scope: 'Rendered before the song master and limiter, each track alone over the same bars at its own gain. Voices that use random noise can differ between the two renders. These are measurements; hear the passage before judging, and compare any change at matched loudness.'}
  }
  const discovery = makeDiscovery(() => githubStatus(get()?.slug ?? null))
  const api = {
    ...discovery,
    analyze, math: musicMath, conflicts, checkConflict,
    drums: async (o?: ReportOptions) => (await analyze(o)).drums,
    collisions: async (o?: ReportOptions) => (await analyze(o)).collisions,
    harmony: async (o?: ReportOptions) => (await analyze(o)).harmony,
    groove: async (o?: ReportOptions) => (await analyze(o)).groove,
    momentum: async (o?: ReportOptions) => (await analyze(o)).momentum,
    samples: {analyze: async (o?: ReportOptions) => (await analyze(o)).samples},
    help: () => HELP,
    githubLink: (owner: string, repo: string, ref: string, path: string) => githubLink(owner, repo, ref, path),
    saveToGitHub: async (o: {repo?: string, folder?: string, branch?: string, overwrite?: boolean} = {}) => {
      const s = get()
      if (!s?.slug) throw new Error('Open a song first')
      const link = linkFor(s.slug)
      const linkedFile = !!link && !o.repo && isConnected()
      const target = o.repo ? parseRepo(o.repo, o.folder ?? 'songs', o.branch ?? 'main') : linkedFile ? null : savedRepo()
      if (!target && !linkedFile) throw new Error(o.repo ? 'Use {repo: "owner/name"} with an optional folder and branch' : 'No repository chosen yet. Pass {repo: "owner/name"}, or ask the person to pick one in Share → Save to GitHub.')
      const code = s.codeNow()
      let result = await saveSong(target, {code, title: parseMeta(code, s.slug).title, fallbackSlug: s.slug, id: s.slug, samples: localSamplesIn(code)})
      if (result.mode === 'conflict' && o.overwrite) result = await saveSong(target, {code, title: parseMeta(code, s.slug).title, fallbackSlug: s.slug, id: s.slug, samples: localSamplesIn(code), file: result.file, expect: result.remote})
      if (result.mode === 'conflict') return {...result, note: 'The file on GitHub is not the version this song last saved. Nothing was written. Ask the person, then call saveToGitHub({overwrite: true}) to replace it.'}
      return result.mode === 'page' && !result.prefilled ? {...result, note: 'Too long to prefill: open url, paste the song, then commit.'} : result
    },
    presence: (focus?: AgentFocus) => get().presence(focus),
    song: () => {
      const s = get(), code = s.codeNow(), meta = parseMeta(code, s.slug)
      return {slug: s.slug, title: meta.title, remix: meta.remix, bpm: meta.bpm, bars: meta.bars, code,
        tracks: splitTracks(code).map(t => ({id: t.id, name: t.name})),
        error: s.error ? String(s.error.message ?? s.error) : null,
        playing: engine.getState().playing, position: Math.round(engine.position() * 100) / 100}
    },
    write: async (code: string, who?: string) => {
      if (typeof code !== 'string') return {ok: false, error: 'write(code) takes the whole song as a string'}
      if (code.length > 500000) return {ok: false, error: 'Song exceeds 500 KB'}
      if (!get().slug) return {ok: false, error: 'No song is open. Use oneTwentyEight.create(code) or oneTwentyEight.open(slug).'}
      const r = await change(() => get().write(code, who))
      return r.ok ? {ok: true, tracks: engine.trackIds()} : {ok: false, error: r.error}
    },
    history: async () => {
      const {slug} = get()
      const rows = await versions(historyTarget(slug))
      return {slug, versions: rows.map(summary)}
    },
    checkpoint: (name: string) => change(async () => {
      const s = get()
      if (typeof name !== 'string') throw new Error('Provide a checkpoint name')
      const row = await recordVersion(historyTarget(s.slug), s.codeNow(), {kind:'named', name})
      return {slug:s.slug, ...row}
    }),
    restore: (id: string) => change(async () => {
      const s = get()
      const result = await s.restore(id)
      return {slug:s.slug, id, ...result}
    }),
    remix: () => change(() => get().remix()),
    create: async (code: string) => {
      if (typeof code !== 'string' || code.length > 500000) throw new Error('Expected a song of at most 500 KB')
      return change(() => get().create(code))
    },
    save: () => change(async () => {
      const s = get()
      return {ok: !!s.slug && (await s.save()) !== false, slug: s.slug}
    }),
    list: () => get().songs.map(s => ({slug: s.slug, title: s.title, bpm: s.bpm, genre: s.genre, by: s.by})),
    open: async (slug: string) => {
      if (!get().songs.some(s => s.slug === slug)) throw new Error('Unknown song. Choose a slug from oneTwentyEight.list().')
      await change(() => get().open(slug))
      return api.song()
    },
    play: async (bar?: number) => { if (bar != null) engine.seek(bar); await engine.play(); return {playing: engine.getState().playing} },
    pause: () => { engine.pause(); return {playing: false} },
    stop: () => { engine.stop(); return {playing: false} },
    seek: (bar: number) => { engine.seek(bar); return {position: engine.position()} },
    levels: () => {
      const out = {}
      for (const id of engine.trackIds()) { const [l, r] = engine.trackPeaks(id); out[id] = db(Math.max(l, r)) }
      const m = engine.masterPeaks()
      return {playing: engine.getState().playing, tracks: out, master: db(Math.max(...m.post))}
    },
    listen: async () => {
      if (!get().slug) throw new Error('Open a song first')
      const {frames, sampleRate, levels, drums, pre, to} = await renderInFrame(get().codeNow())
      // The final limiter can hide an overloaded mix. Use the same raw
      // readings as the CLI, excluding the extra bars rendered for tails.
      const raw = pre.filter(row => row.bar <= to)
      const preMaster = raw.length === to ? {
        peakDb: db(Math.max(0, ...raw.map(row => row.peak))),
        clippedBars: raw.filter(row => row.over > 0).map(row => row.bar),
      } : null
      const perBar = levels.map(level => db(level.rms))
      const peak = Math.max(0, ...levels.map(level => level.peak))
      return {seconds: Math.round(frames / sampleRate * 10) / 10, peakDb: db(peak), clipped: peak >= 1,
        preMaster, drums, rmsDbPerBar: perBar, silentBars: perBar.flatMap((v, i) => v <= -60 ? [i + 1] : [])}
    },
    audio: async (format: 'mp3' | 'wav' = 'mp3', o: {from?: number, to?: number, tracks?: string[]} = {}) => {
      if (!get().slug) throw new Error('Open a song first')
      if (format !== 'mp3' && format !== 'wav') throw new Error('Choose mp3 or wav')
      const part = o.from != null || o.to != null || o.tracks != null
      if (!part) return (format === 'mp3' ? renderMp3 : renderWav)(get().codeNow())
      if (format !== 'wav') throw new Error('Bars and tracks render as wav')
      const bar = (n: unknown) => Number.isInteger(n) && (n as number) >= 1
      if (o.from != null && !bar(o.from) || o.to != null && !bar(o.to) || o.from != null && o.to != null && o.to < o.from) throw new Error('Use one-based bars with to ≥ from')
      if (o.tracks != null && (!Array.isArray(o.tracks) || !o.tracks.every(t => typeof t === 'string'))) throw new Error('tracks is a list of track labels')
      return renderWav(get().codeNow(), {...(o.from != null && {from: o.from - 1}), ...(o.to != null && {to: o.to}), ...(o.tracks && {tracks: o.tracks})})
    },
    effects: () => {
      const meta = parseMeta(get().codeNow())
      return NATIVE_EFFECTS.map(({call, ...effect}) => ({...effect, call: call(meta)}))
    },
    freesound: async (query: string, o: FreesoundOptions = {}) => {
      const r = await searchFreesound(query, o)
      return {...r, results: r.results.map(x => ({...x, call: `s("${freesoundSlug(x.name, x.id)}")`}))}
    },
    addFreesound: (id: number | string) => change(async () => {
      const s = get()
      if (!s?.slug) throw new Error('Open a song first')
      const sound = await getFreesound(id)
      const r = addFreesound(s.codeNow(), sound)
      const result = {id: sound.id, name: r.name, call: r.call, credit: creditLine(sound), license: sound.license, url: sound.url}
      if (!r.added) return {ok: true, ...result, note: 'Already in this song'}
      const w = await s.write(r.code)
      return w.ok ? {ok: true, ...result} : {ok: false, error: w.error}
    }),
    sounds: (query = '') => {
      const q = String(query).toLowerCase()
      let rows = []
      try { rows = getSoundIndex() } catch {}
      return rows.filter(r => !q || `${r.name} ${r.bank ?? ''} ${r.role ?? ''} ${r.source ?? ''}`.toLowerCase().includes(q)).slice(0, 200)
        .map(r => ({call: r.call ?? `s("${r.name}")`, name: r.name, bank: r.bank, role: r.role, source: r.source, credit: r.credit, license: r.license, url: r.url}))
    },
    pluginDemo: async (id: string, options: DemoOptions & {render?: boolean} = {}) => {
      const m = availablePlugins().find(p => !p.folder && p.id === id && catalog.plugins.includes(id))
      const demo = m && pluginDemo(m, options)
      if (!demo) throw Error('No bundled demo for ' + id)
      return options.render ? {...demo, wav: await renderWav(demo.code, {tail: .5})} : demo
    },
    plugins: () => availablePlugins().map(m => {
      return {id: m.id, name: m.name, description: m.description, tags: m.tags, docs: m.docs,
        ...pluginDocumentation(m, catalog.plugins.includes(m.id)), homepage: m.homepage,
        instruments: pluginMethods(m, 'instrument'), effects: pluginMethods(m, 'effect'),
        calls: (m.provides?.functions ?? []).map(f => pluginCall(m, f)), sounds: m.provides?.sounds ?? [],
        demo: !m.folder && catalog.plugins.includes(m.id) ? pluginDemo(m) : undefined, params: m.params}
    }),
    docs: async (topic = 'all') => {
      if (topic === 'strudel' || topic.startsWith('strudel:')) {
        const capabilities = await discovery.ready()
        if (topic === 'strudel') return JSON.stringify({capabilities, methods: discovery.methods()})
        const entry = discovery.describe(topic.slice(8))
        if (!entry) throw Error('Unknown Strudel method: ' + topic.slice(8))
        return JSON.stringify(entry, null, 2)
      }
      let path = '/llms-full.txt'
      if (topic === 'skills') path = '/SKILL.md'
      if (topic.startsWith('plugin:')) {
        const local = availablePlugins().find(m => m.id === topic.slice(7) && m.state === 'allowed')
        if (local) {
          const {folder, ...manifest} = local
          return JSON.stringify(manifest, null, 2)
        }
      }
      if (['producer', 'reference', 'samples', 'arrangement', 'mix', 'mastering', 'listen'].includes(topic)) {
        path = '/skills/strudel-' + topic + '/SKILL.md'
      }
      if (topic === 'sounds') path = '/sounds.txt'
      if (topic === 'plugins' || topic.startsWith('plugin:')) path = '/plugins.json'
      if (topic === 'covers') path = '/covers.json'
      if (topic === 'song') {
        const {slug} = get()
        if (!slug || !songUrl(slug).startsWith('/s/')) throw new Error('Open a library song first. For a draft use oneTwentyEight.song().code.')
        path = songUrl(slug) + '/llms.txt'
      }
      const response = await fetch(path)
      if (!response.ok) throw new Error('Could not load ' + path)
      if (topic.startsWith('plugin:')) {
        const id = topic.slice(7)
        const plugin = (await response.json()).find(p => p.id === id)
        if (!plugin) throw new Error('Unknown plugin: ' + id)
        return JSON.stringify(plugin, null, 2)
      }
      return response.text()
    },
  }
  return api
}

export function installStudio(get: () => StudioBridge) {
  const api = makeStudio(get)
  const observations = {write:'Editing the song', listen:'Checking the mix', audio:'Rendering audio', analyze:'Analyzing the score'}
  for (const [name, label] of Object.entries(observations)) {
    const method = api[name]
    api[name] = (...args: unknown[]) => {
      if (name !== 'write' || !args[1]) window.dispatchEvent(new CustomEvent('128:tool', {detail:label}))
      return method(...args)
    }
  }
  for (const name of NAMES) window[name] = api
  return () => { for (const name of NAMES) if (window[name] === api) delete window[name] }
}
