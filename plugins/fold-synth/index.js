export default async function setup({worklet, sound, effect, chain}) {
  chain('foldvoice', (v, p) => ({...v, bank: undefined, s: 'foldsaw', foldDepth: p.amount}))
  await worklet('fold-128', () => {
    registerProcessor('fold-128', class extends AudioWorkletProcessor {
      static get parameterDescriptors() { return [{name: 'drive', defaultValue: 4, minValue: 1, maxValue: 24}] }
      constructor() {
        super()
        this.started = false
        this.idle = 0
        this.dead = false
        this.waitLimit = Math.ceil(sampleRate * 6 / 128)
        this.tailLimit = Math.ceil(sampleRate * .5 / 128)
        this.port.onmessage = e => { if (e.data === 'stop') this.dead = true }
      }
      process([i], [o], {drive}) {
        if (this.dead) return false
        let loud = 0
        for (let c = 0; c < o.length; c++) {
          const a = i[c] ?? i[0]
          if (!a) continue
          for (let k = 0; k < a.length; k++) {
            const x = Number.isFinite(a[k]) ? a[k] : 0
            const d = drive.length > 1 ? drive[k] : drive[0]
            loud = Math.max(loud, Math.abs(x))
            o[c][k] = Math.sin(x * d) / Math.max(1, Math.sqrt(d / 4))
          }
        }
        if (i.length && loud > 1e-6) { this.started = true; this.idle = 0 }
        else this.idle++
        return this.idle < (this.started ? this.tailLimit : this.waitLimit)
      }
    })
  })

  sound('foldsaw', (ctx, t, v) => {
    const hz = Number.isFinite(v.freq) && v.freq > 0 ? v.freq : 220
    const osc = new OscillatorNode(ctx, {type: 'sawtooth', frequency: hz})
    const fold = new AudioWorkletNode(ctx, 'fold-128', {parameterData: {drive: 1 + 8 * (v.foldDepth ?? v.fold ?? .4)}})
    const env = new GainNode(ctx, {gain: 0})
    const end = t + Math.max(.1, v.duration ?? .4) + (v.release ?? .05)
    env.gain.setValueAtTime(0, t)
    env.gain.linearRampToValueAtTime(.5, t + .01)
    env.gain.exponentialRampToValueAtTime(.001, end)
    osc.connect(fold).connect(env)
    osc.start(t)
    osc.stop(end)
    const cleanup = () => { fold.port.postMessage('stop'); fold.disconnect(); osc.disconnect() }
    return {node: env, end, cleanup, stop: at => { try { osc.stop(at) } catch {} }}
  })

  effect('fold', ({audioContext, fx}) => new AudioWorkletNode(audioContext, 'fold-128', {
    parameterData: {drive: 1 + 23 * Math.min(1, Math.max(0, Number(fx.fold) || 0))},
  }))
}
