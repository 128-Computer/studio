// SPDX-License-Identifier: AGPL-3.0-or-later
// Csound runs as a file renderer in a worker. Only decoded PCM reaches
// SuperDough, so solo, effects, the master and offline exports share one path.
const url = 'https://cdn.jsdelivr.net/npm/@csound/browser@7.0.0/dist/csound.js'
const integrity = 'sha384-aHvAdmAAwvIb5ohBbdcwnBaxhohjkbp36XX0FwX1/b16NejEINU4T/+LURfOPTwa'
let worker: Promise<any>, serial = Promise.resolve()
async function create() {
  const response = await fetch(url, {integrity, signal: AbortSignal.timeout(20000)})
  if (!response.ok) throw Error('Could not load Csound with HTTP ' + response.status)
  const source = URL.createObjectURL(await response.blob())
  try {
    const {Csound} = await import(/* webpackIgnore: true */ source)
    const cs = await Csound({useWorker: true, useSAB: false, autoConnect: false})
    cs.removeAllListeners('message')
    return cs
  } finally { URL.revokeObjectURL(source) }
}

async function render(orc: string, score: string) {
  const cs = await (worker ??= create().catch(e => { worker = undefined; throw e }))
  let message = ''
  const log = text => { if (/error|invalid|unknown|not found/i.test(text) && !/^0 errors/.test(text)) message ||= String(text) }
  cs.on('message', log)
  try {
    await cs.setOption('-o128.wav')
    await cs.setOption('-W')
    await cs.setOption('-m0')
    if (await cs.compileOrc('sr=44100\nksmps=32\nnchnls=2\n0dbfs=1\n' + orc + '\n')) throw Error(message || 'Invalid orchestra')
    if (await cs.readScore(score + '\ne\n')) throw Error(message || 'Invalid note')
    const done = new Promise<void>(resolve => cs.once('renderEnded', resolve))
    if (await cs.start()) throw Error(message || 'Render failed')
    await done
    if (message) throw Error(message)
    return (await cs.fs.readFile('128.wav')).slice().buffer
  } finally {
    cs.off('message', log)
    await cs.reset()
  }
}
async function bounded(orc, score) {
  let timer
  const timeout = new Promise<never>((_, reject) => {
    timer = setTimeout(() => {
      const old = worker
      worker = undefined
      void old?.then(cs => cs.terminateInstance()).catch(() => {})
      reject(Error('Worker timed out'))
    }, 25000)
  })
  try { return await Promise.race([render(orc, score), timeout]) }
  catch (e) { throw Error('Csound: ' + e.message) }
  finally { clearTimeout(timer) }
}

export async function beginOrchestra(core, wa) {
  let orchestra = ''
  const cache = new Map<string, Promise<AudioBuffer>>()
  const append = (code = '') => {
    orchestra += '\n' + String(code)
    cache.clear()
  }
  window['loadCsound'] = window['loadCSound'] = window['loadcsound'] = append
  window['loadOrc'] = async address => {
    const path = String(address).replace(/^github:/, 'https://raw.githubusercontent.com/')
    const response = await fetch(path, {signal: AbortSignal.timeout(15000)})
    if (!response.ok) throw Error('Csound: orchestra download failed, HTTP ' + response.status)
    append(await response.text())
  }
  function prepare(v, ctx: BaseAudioContext) {
    const name = String(v.csInstrument)
    if (!/^(?:[a-zA-Z_]\w*|\d+(?:\.\d+)?)$/.test(name)) throw Error('Csound: invalid instrument name')
    if (!orchestra.trim()) throw Error('Csound: use loadCsound or loadOrc in the song header.')
    const midi = v.freq ? core.freqToMidi(v.freq) : core.valueToMidi(v, 60)
    const freq = 440 * 2 ** ((midi - 69) / 12)
    const seconds = Math.round(Number(v.duration ?? .5) * 10000) / 10000
    if (!Number.isFinite(freq) || !(seconds > 0 && seconds <= 60)) throw Error('Csound: check pitch and duration (maximum 60 seconds).')
    const instrument = /^\d/.test(name) ? name : '"' + name + '"'
    // SuperDough applies gain and velocity after synthesis.
    const controls = Object.entries({...v, freq}).filter(([k,value]) =>
      !['duration','gain','velocity','s','analyze','csInstrument','csMidi','orbit'].includes(k) &&
      (typeof value === 'number' || typeof value === 'string')).flat().join('/').replace(/[^a-zA-Z0-9./_ -]/g, '')
    const score = ['i', instrument, 0, seconds, v.csMidi ? midi : freq, v.csMidi ? 127 : .2, '"' + controls + '"'].join(' ')
    if (!cache.has(score)) {
      if (cache.size >= 32) cache.delete(cache.keys().next().value)
      const source = orchestra
      const result = serial.then(() => bounded(source, score))
      serial = result.then(() => {}, () => {})
      cache.set(score, result.then(data => ctx.decodeAudioData(data)).catch(e => { cache.delete(score); throw e }))
    }
    return cache.get(score)
  }
  wa.registerSound('csound', async (t, value, ended) => {
    const ctx = wa.getAudioContext()
    const buffer = await prepare(value, ctx)
    const node = new AudioBufferSourceNode(ctx, {buffer})
    node.onended = ended
    node.start(t)
    return {node, stop: at => node.stop(at)}
  }, {tag: 'csound', prepare})
}
