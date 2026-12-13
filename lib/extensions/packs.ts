// Sound packs available to every song. A pack is either a sample map (loaded
// with Strudel's `samples()`) or a set of synths registered in code. Songs
// only reference sound names, so packs can be added or swapped without
// editing songs. Bundled open sample packs and machine emulations (909, 303,
// JP-8000 supersaw...) belong here as they arrive.
//
// Every pack lists its license so the library page can credit it.

const DOUGH = 'https://raw.githubusercontent.com/felixroos/dough-samples/main'

export const PACKS = [
  {
    id: 'synths',
    name: 'Strudel synths',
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
