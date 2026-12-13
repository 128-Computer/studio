import type {parseMeta, splitTracks} from './song/parse'

export type Song = ReturnType<typeof parseMeta>
export type LibrarySong = Song & {modified: number, mine?: boolean, hasLinerNotes?: boolean}
export type Track = ReturnType<typeof splitTracks>[number]
export type Section = {bar: number, name: string}
export type Mix = Record<string, {gain?: number, pan?: number, room?: number, delay?: number, mute?: boolean, solo?: boolean}>
export type EngineState = {
  playing: boolean, offset: number, loop: number[] | null, bars: number, cps: number
  mix: Mix, preview: {at: number, end: number, track?: string} | null
  error: (Error & {guard?: boolean, code?: string, plugin?: PluginManifest}) | null
  loading: boolean, starting: boolean, version: number
}
export type Voice = {
  drumRoll?: number, drumSteps?: (string | null)[]
  attack?: number, speed?: number, loop?: boolean, begin?: number, gain?: number, velocity?: number, duration?: number, release?: number, s?: string
  bank?: string, sound?: string, note?: string | number, n?: number, freq?: number, pitch?: number, drum?: string, clip?: number, legato?: number
}
export type Hit = {
  instrument?: string
  track: string, locations: {start: number, end: number, origin?: 'call' | 'mini'}[], delay: number, duration: number, value: Voice
}
export type Parameter = {name: string, list?: boolean, label?: string, description?: string, unit?: string, format?: string, min?: number, max?: number, default?: number, step?: number}
export type PluginExample = {title: string, description?: string, code: string}
export type PluginManifest = {
  docs?: string, homepage?: string, tags?: string[], examples?: PluginExample[]
  id: string, name: string, version: string, license: string, description?: string, author?: string
  instruments?: string[]
  provides?: Partial<Record<'functions' | 'sounds' | 'effects' | 'worklets', string[]>>
  example?: string, params?: Record<string, Parameter[]>, ui?: string
}
export type PluginOffer = {manifest: PluginManifest, hash: string, load: () => Promise<unknown>}
export type Dependency = {id: string, spec: string, version: string, implicit?: boolean}
export type FolderSources = {
  plugins: {manifest: PluginManifest, hash: string, url: string}[]
  samples: Record<string, string[]>
}
export type RenderOptions = {
  checkDrums?: boolean
  onNote?: (track: string, bar: number) => void
  compareMaster?: import('./audio/masterFx').Master | false
  mix?: Mix
  folder?: FolderSources
  measure?: boolean, from?: number, to?: number, tracks?: string[], sampleRate?: number, tail?: number
  // 'pre' returns what the song asked for, before the song master and the limiter.
  capture?: 'post' | 'pre'
  onChunk?: (data: Float32Array) => void, onProgress?: (done: number, total: number) => void
}
type InstrumentVoice = {node: AudioNode, end?: number, cleanup?: () => void, stop?: (at: number) => void}
export type Instrument = (ctx: BaseAudioContext, time: number, voice: Voice & {midi: number, freq: number}) =>
  InstrumentVoice | Promise<InstrumentVoice>
