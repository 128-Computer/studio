import {runtime as G} from './hot'

// Audio exports evaluate the same source without requiring WebGL.
export async function createHydra(options, position) {
  const names = 'osc shape noise voronoi gradient solid src render o0 o1 o2 o3 s0 s1 s2 s3 mouse'.split(' ')
  const scope: Record<string, any> = {H: p => () => {
    const t = position()
    return G.strudel.reify(p).queryArc(t, t)[0]?.value ?? 0
  }}
  if (window.__renderReady) {
    const chain = new Proxy(() => chain, {get: (_, name) => name === 'then' ? undefined : chain})
    for (const name of names) scope[name] = chain
    scope.a = chain
    return {scope, instance: chain, feed: false, frame() {}, dispose() {}}
  }
  const {default: Hydra} = await import('hydra-synth')
  const canvas = document.createElement('canvas')
  canvas.width = 960
  canvas.height = 540
  // hydra-synth patches Array.prototype. Restore Strudel's array methods.
  const saved = Object.getOwnPropertyDescriptors(Array.prototype)
  let instance
  try {
    instance = new Hydra({canvas, makeGlobal: false, autoLoop: false, detectAudio: false, enableStreamCapture: false,
      width: 960, height: 540, precision: options.precision})
  } finally {
    for (const name of Object.getOwnPropertyNames(Array.prototype)) {
      if (!Object.hasOwn(saved, name)) Reflect.deleteProperty(Array.prototype, name)
      else Object.defineProperty(Array.prototype, name, saved[name])
    }
  }
  for (const name of names) scope[name] = instance.synth[name]
  // Use the master analyser rather than asking for microphone access.
  let bins = 4, smooth = .4, cutoff = 0, scale = 1, data: Uint8Array<ArrayBuffer>
  const audio = {
    fft: Array(bins).fill(0),
    setBins(n) { bins = Math.max(1, Math.min(128, Math.floor(n))); this.fft = Array(bins).fill(0) },
    setSmooth(n) { smooth = Math.min(1, Math.max(0, n)) },
    setCutoff(n) { cutoff = n },
    setScale(n) { scale = Math.max(.001, n) },
  }
  if (options.detectAudio) scope.a = audio
  let fed = false
  return {scope, instance, feed: !!options.feedStrudel,
    frame(dt, surface: HTMLCanvasElement, analyser?: AnalyserNode) {
      if (options.feedStrudel && !fed) { scope.s0.init({src: surface}); fed = true }
      if (options.detectAudio && analyser) {
        const n = analyser.frequencyBinCount
        if (data?.length !== n) data = new Uint8Array(n)
        analyser.getByteFrequencyData(data)
        for (let i = 0; i < bins; i++) {
          let peak = 0
          for (let b = Math.floor(i*n/bins); b < (i+1)*n/bins; b++) peak = Math.max(peak, data[b])
          audio.fft[i] = smooth * audio.fft[i] + (1 - smooth) * Math.max(0, peak/255 - cutoff) / scale
        }
      }
      // A callback such as () => a.fft[0] is evaluated during tick.
      const before = Object.getOwnPropertyDescriptor(window, 'a')
      if (options.detectAudio) window['a'] = audio
      try { instance.tick(dt) }
      finally {
        if (options.detectAudio) {
          if (before) Object.defineProperty(window, 'a', before)
          else Reflect.deleteProperty(window, 'a')
        }
      }
      return canvas
    },
    dispose() { instance.hush(); instance.regl.destroy() }}
}
