// Sound packs available to every song. A pack is either a sample map (loaded
// with Strudel's `samples()`) or a set of synths registered in code. Songs
// only reference sound names, so packs can be added or swapped without
// editing songs. Bundled open sample packs and machine emulations (909, 303,
// JP-8000 supersaw...) belong here as they arrive.
//
// Every pack lists its license so the library page can credit it.

const DOUGH = 'https://raw.githubusercontent.com/felixroos/dough-samples/main'

export const VCSL_INDEX = DOUGH + '/vcsl.json'
export const GM = {
  id: 'gm', name: 'General MIDI', kind: 'soundfont',
  credit: 'WebAudioFont via Strudel', license: 'Terms vary by preset. Check the source before publishing.',
  sounds: 'gm_piano, gm_electric_guitar_clean and 123 more. Use .n() to select a preset.',
  url: 'https://github.com/felixroos/webaudiofontdata',
}
export const VCSL = {
  id: 'vcsl', name: 'VCSL', kind: 'samples',
  credit: 'Versilian Community Sample Library', license: 'CC0 · Versilian Community Sample Library',
  sounds: 'Harp, sax, percussion and more. Use .bank("vcsl") to select this library explicitly.',
  url: 'https://github.com/sgossner/VCSL',
}

export async function loadVCSL(wa: {
  soundMap: {get(): Record<string, unknown>}
  samples(map: Record<string, unknown>, base: string, options: {tag: string}): Promise<unknown>
}) {
  const response = await fetch(VCSL_INDEX, {signal: AbortSignal.timeout(10000)})
  if (!response.ok) throw Error('VCSL index unavailable')
  const {_base, ...names} = await response.json()
  const available = Object.entries(names).filter(([k]) => !wa.soundMap.get()[k.toLowerCase()])
  const bank = Object.entries(names).map(([k, v]) => ['vcsl_' + k, v])
  await wa.samples(Object.fromEntries([...available, ...bank]), _base, {tag: 'vcsl'})
}

// Match the upstream REPL preload without displacing existing Dirt drum hits.
// Every Uzu drum is also available explicitly through .bank('uzu').
const CDN = 'https://strudel.b-cdn.net'
export const REPL_BANKS = [
  {id: 'uzu', name: 'Uzu drums', indexUrl: CDN + '/uzu-drumkit.json', base: CDN + '/uzu-drumkit/',
    url: 'https://github.com/tidalcycles/uzu-drumkit', credit: 'Uzu contributors including Mot4i, Switch Angel and Ludens',
    license: 'Check upstream terms for each sample.', sounds: 's("bd oh rim misc").bank("uzu"). Missing bare drum names use this kit.'},
  {id: 'wavetable', name: 'Uzu wavetables', indexUrl: CDN + '/uzu-wavetables.json', base: CDN + '/uzu-wavetables/',
    url: 'https://github.com/tidalcycles/uzu-wavetables', credit: 'Uzu contributors',
    license: 'Check upstream terms before publishing.', sounds: 'note("c3").s("wt_digital"), wt_vgame and individual tables'},
  {id: 'mridangam', name: 'Mridangam', indexUrl: CDN + '/mridangam.json', base: CDN + '/mrid/',
    url: 'https://github.com/yaxu/mrid', credit: 'Harishankar V Menon, recorded by Arthur Carabott, 2022',
    license: 'CC BY-SA', sounds: 's("ka dhin nam").bank("mridangam")'},
]
async function index(url: string) {
  const response = await fetch(url, {signal: AbortSignal.timeout(9000)})
  if (!response.ok) throw Error('Cannot load ' + url)
  return response.json()
}
export async function loadReplBanks(wa: Parameters<typeof loadVCSL>[0] & {aliasBank(map: Record<string, string | string[]>): Promise<void>}) {
  const jobs = REPL_BANKS.map(async pack => {
    const {_base, ...names} = await index(pack.indexUrl)
    if (pack.id === 'uzu') {
      for (const [name, samples] of Object.entries(names)) {
        names['uzu_' + name] = samples
        if (wa.soundMap.get()[name]) delete names[name]
      }
    }
    await wa.samples(names, pack.base, {tag: pack.id})
  })
  jobs.push(index(CDN + '/tidal-drum-machines-alias.json').then(map => wa.aliasBank(map)))
  for (const r of await Promise.allSettled(jobs)) if (r.status === 'rejected') console.warn(r.reason)
}

export const PACKS = [
  ...REPL_BANKS.map(b => ({...b, kind: 'samples', default: false, load: async () => {}})),
  {...GM, default: false, load: async () => {}},
  {...VCSL, default: false, load: loadVCSL},
  {
    id: 'synths',
    name: 'Built-in synths',
    kind: 'synth',
    license: 'AGPL-3.0 (Strudel)',
    sounds: 'sine, triangle, square, sawtooth, supersaw, white, pink, brown, z_* (ZzFX)',
    default: true,
    load: async () => {}, // registered by the engine with registerSynthSounds()
  },
  {
    id: 'drum-machines',
    name: 'Tidal drum machines',
    kind: 'samples',
    license: 'Collected by the TidalCycles community. Check upstream before redistributing.',
    sounds: 'Use .bank("RolandTR909"), "RolandTR808", "RolandTR707", "LinnDrum" and 70+ more',
    url: 'https://github.com/ritchse/tidal-drum-machines',
    default: true,
    load: ({samples}: {samples(url: string): Promise<unknown>}) => samples(`${DOUGH}/tidal-drum-machines.json`),
  },
  {
    id: 'dirt',
    name: 'Dirt samples',
    kind: 'samples',
    license: 'Collected by the TidalCycles community. Check upstream before redistributing.',
    sounds: 'bd, sd, hh, cp, arpy, bass, casio, jvbass, pluck, superpiano and 200+ folders',
    url: 'https://github.com/tidalcycles/Dirt-Samples',
    default: true,
    load: ({samples}: {samples(url: string): Promise<unknown>}) => samples("https://raw.githubusercontent.com/tidalcycles/dirt-samples/main/strudel.json"),
  },
  {
    id: 'piano',
    name: 'Salamander piano',
    kind: 'samples',
    license: 'CC BY 3.0, Alexander Holm',
    sounds: 'piano',
    default: true,
    load: ({samples}: {samples(url: string): Promise<unknown>}) => samples(`${DOUGH}/piano.json`),
  },
]

// A pack's namespace for .bank(): "room-takes" -> "room_takes".
export const bankFor = (id: string) => id.toLowerCase().replace(/[^a-z0-9]+/g, '_')

// Sound names inside a bank: a shared two-letter prefix (rtStep, rtHarp) is
// dropped, so s("step").bank("room_takes") plays rtStep.
export function shortNames(names: string[]) {
  const pre = names[0]?.match(/^([a-z]{2})(?=[A-Z0-9])/)?.[1]
  const strip = pre && names.length > 1 && names.every(n => n.startsWith(pre) && /[A-Z0-9]/.test(n[2] ?? ''))
  return Object.fromEntries(names.map(n => [n, (strip ? n.slice(2) : n).toLowerCase().replace(/[^a-z0-9]+/g, '_')]))
}

export function bankKeys(id: string, map: Record<string, unknown>) {
  const names = Object.keys(map).filter(k => k !== '_base')
  const short = shortNames(names), bank = bankFor(id)
  return Object.fromEntries(names.map(n => [`${bank}_${short[n]}`, map[n]]))
}
