// Use Strudel's exact GM names and n() ordering. The upstream loader runs
// remote .js via Function. Parse only the preset literal, never its script.
import gm from '@strudel/soundfonts/gm.mjs'

type Zone = {
  originalPitch: number, coarseTune: number, fineTune: number, keyRangeLow: number, keyRangeHigh: number,
  loopStart: number, loopEnd: number, sampleRate: number, file: string
}
const presets = new Map<string, Promise<Zone[]>>()
const buffers = new WeakMap<Zone, Promise<AudioBuffer>>()

export async function readPreset(text: string): Promise<Zone[]> {
  const {default: JSON5} = await import('json5')
  const literal = text.slice(text.indexOf('{'), text.lastIndexOf('}') + 1)
  const {zones} = JSON5.parse(literal)
  if (!Array.isArray(zones) || !zones.length) throw Error('Empty preset')
  return zones
}

async function load(name: string) {
  const response = await fetch(`https://felixroos.github.io/webaudiofontdata/sound/${name}.js`, {signal: AbortSignal.timeout(15000)})
  if (!response.ok) throw Error('HTTP ' + response.status)
  return readPreset(await response.text())
}

export function registerGM(core, wa) {
  for (const [key, fonts] of Object.entries<string[]>(gm)) {
    async function prepare(value, ctx: BaseAudioContext) {
      const name = fonts[core.getSoundIndex(value.n, fonts.length)]
      const pitch = value.freq ? core.freqToMidi(value.freq) : core.valueToMidi(value, 48)
      try {
        if (!presets.has(name)) {
          // Bound memory when browsing a large number of instruments.
          if (presets.size >= 24) presets.delete(presets.keys().next().value)
          presets.set(name, load(name).catch(e => { presets.delete(name); throw e }))
        }
        const zones = await presets.get(name)
        const z = zones.find(z => z.keyRangeLow <= pitch && z.keyRangeHigh + 1 >= pitch)
        if (!z?.file) throw Error('No sample at pitch ' + pitch)
        if (!buffers.has(z)) {
          const bytes = Uint8Array.from(atob(z.file), c => c.charCodeAt(0))
          buffers.set(z, ctx.decodeAudioData(bytes.buffer).catch(e => { buffers.delete(z); throw e }))
        }
        return {z, pitch, buffer: await buffers.get(z)}
      } catch (e) { throw Error(`Cannot load ${key} (${name}). ${e.message}`) }
    }

    wa.registerSound(key, async (t, value, ended) => {
      const ctx = wa.getAudioContext()
      const {z, pitch, buffer} = await prepare(value, ctx)
      const source = ctx.createBufferSource()
      source.buffer = buffer
      source.playbackRate.value = 2 ** ((100 * (pitch + z.coarseTune) + z.fineTune - z.originalPitch) / 1200)
      if (z.loopStart > 1 && z.loopStart < z.loopEnd) {
        source.loop = true
        source.loopStart = z.loopStart / z.sampleRate
        source.loopEnd = z.loopEnd / z.sampleRate
      }
      const node = source.connect(ctx.createGain())
      const end = t + value.duration
      const [a, d, s, r] = wa.getADSRValues([value.attack, value.decay, value.sustain, value.release])
      wa.getParamADSR(node.gain, a, d, s, r, 0, .3, t, end, 'linear')
      const vibrato = wa.getVibratoOscillator(source.detune, value, t)
      wa.getPitchEnvelope(source.detune, value, t, end)
      wa.onceEnded(source, () => { wa.releaseAudioNode(source); vibrato?.stop(); ended() })
      source.start(t)
      source.stop(end + r + .01)
      return {node, stop: at => source.stop(at), nodes: {source: [source], ...vibrato?.nodes}}
    }, {type: 'soundfont', fonts, prepare})
  }
}
