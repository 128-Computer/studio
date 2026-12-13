// Keep Strudel's painters on the transport clock. Its stock .draw() starts
// a separate RAF and owns document.body, which doesn't survive seeks or edits.
import {runtime as G} from './hot'
import {drawNames as names} from '../strudelReference'
type View = {pattern: any, type: string, opts: any, painter?: Function, data?: Uint8Array<ArrayBuffer>}
let native, spiral
export async function installDraw(core, mod) {
  native = await import('@strudel/draw')
  const proto = core.Pattern.prototype
  spiral = proto.spiral
  for (const type of names) {
    proto[type] = function (opts = {}) {
      G.pendingViews?.push({pattern: this, opts, type})
      return this
    }
    proto['_' + type] = function (id, opts = {}) {
      G.widgetPatterns?.set(id, {pattern: this, opts, type})
      return this
    }
    window[type] = arg => core.isPattern(arg) ? arg[type]() : p => p[type](arg)
    window['_' + type] = window[type]
    mod.registerWidgetType('_' + type)
  }
}

export function paintView(view: View, canvas: HTMLCanvasElement, time: number, analyser?: AnalyserNode) {
  const ctx = canvas.getContext('2d')
  const {width: w, height: h} = canvas
  const {type, pattern, opts} = view
  if (!ctx || !w || !h) return
  ctx.save()
  try {
    ctx.resetTransform()
    if (type !== 'spectrum' || !analyser) ctx.clearRect(0, 0, w, h)
    if (['scope', 'tscope', 'fscope', 'spectrum'].includes(type)) {
      ctx.strokeStyle = ctx.fillStyle = opts.color || '#75baff'
      ctx.lineWidth = opts.thickness || 2
      const n = analyser?.frequencyBinCount ?? 1024
      if (view.data?.length !== n) view.data = new Uint8Array(n)
      const data = view.data
      if (type === 'spectrum' || type === 'fscope') {
        if (!analyser) return
        analyser.getByteFrequencyData(data)
        if (type === 'spectrum') {
          const dx = Math.max(1, Math.round(opts.speed || 2))
          ctx.drawImage(canvas, -dx, 0)
          ctx.clearRect(w - dx, 0, dx, h)
          for (let y = 0; y < h; y++) {
            ctx.globalAlpha = data[Math.floor(n ** (y / h))] / 255
            ctx.fillRect(w - dx, h - y - 1, dx, 1)
          }
        } else for (let i = 0; i < n; i++) ctx.fillRect(w * i / n, h, Math.ceil(w / n), -h * data[i] / 255)
      } else {
        if (analyser) analyser.getByteTimeDomainData(data)
        else data.fill(128)
        ctx.beginPath()
        for (let i = 0; i < n; i++) ctx.lineTo(w * i / (n - 1), h * ((opts.pos ?? .5) - (data[i] - 128) / 128 * (opts.scale ?? .6)))
        ctx.stroke()
      }
      return
    }
    const cycles = Math.min(16, Math.max(.1, Number(opts.cycles) || 4))
    const from = -cycles * (opts.playhead ?? .5), to = cycles + from
    const haps = pattern.queryArc(time + from, time + to, {_cps: G.repl.scheduler.cps}).filter(h => h.whole && (!opts.hideNegative || +h.whole.begin >= 0))
    const common = {...opts, id: undefined, ctx, time, haps, cycles}
    if (type === 'pitchwheel') {
      native.pitchwheel({...common, haps: haps.filter(h => +h.whole.begin <= time && time < +h.endClipped)})
    } else if (type === 'spiral') {
      view.painter ??= spiral.call({onPaint: fn => fn}, {size: Math.min(w,h) / 10, ...opts, id: undefined})
      view.painter(ctx, time, haps, [from, to])
    } else native.__pianoroll({active: '#fff', ...(type === 'wordfall' ? {vertical: 1, labels: 1, stroke: 0, fillActive: 1} : {}), ...common})
  } finally { ctx.restore() }
}

// Hydra owns an offscreen canvas only for songs that request it. Its globals
// (notably shape, osc and noise) are temporary during evaluation.
export function beginVisuals(position, analyser, warn) {
  const views: View[] = G.pendingViews = []
  const previous = new Map<string, PropertyDescriptor>()
  let hydra, last = 0, active = true
  const expose = (name, value) => {
    if (!previous.has(name)) previous.set(name, Object.getOwnPropertyDescriptor(window, name))
    window[name] = value
  }
  expose('initHydra', async (options = {}) => {
    if (hydra) return hydra
    const {createHydra} = await import('./hydra')
    hydra = await createHydra(options, position)
    if (!active) { hydra.dispose(); warn('Use await initHydra() before drawing.'); return }
    for (const [name, value] of Object.entries(hydra.scope)) expose(name, value)
    return hydra.instance
  })
  return {
    finish(commit: boolean) {
      active = false
      G.pendingViews = null
      for (const [name, desc] of previous) {
        if (desc) Object.defineProperty(window, name, desc)
        else Reflect.deleteProperty(window, name)
      }
      if (!commit) { hydra?.dispose(); return }
      G.visuals?.dispose()
      const surface = document.createElement('canvas')
      surface.width = 1280
      surface.height = 720
      const layers = views.map(() => document.createElement('canvas'))
      G.visuals = !views.length && !hydra ? null : {
        compact: !hydra && views.length === 1 && ['pianoroll', 'punchcard', 'scope', 'tscope', 'fscope', 'spectrum'].includes(views[0].type),
        dispose() { hydra?.dispose() },
        paint(canvas: HTMLCanvasElement) {
          const ctx = surface.getContext('2d'), w = surface.width, h = surface.height
          const show = () => {
            const out = canvas.getContext('2d')
            out.clearRect(0, 0, canvas.width, canvas.height)
            out.drawImage(surface, 0, 0, canvas.width, canvas.height)
          }
          const now = performance.now()
          try {
            if (last && now - last < 15) return show()
            ctx.clearRect(0, 0, w, h)
            const delta = last ? Math.min(100, now - last) : 16
            const frame = !hydra?.feed && hydra?.frame(delta, surface, analyser())
            if (frame) ctx.drawImage(frame, 0, 0, w, h)
            last = now
            views.forEach((view, i) => {
              const layer = layers[i]
              if (layer.width !== w || layer.height !== Math.ceil(h / views.length)) {
                layer.width = w
                layer.height = Math.ceil(h / views.length)
              }
              paintView(view, layer, position(), analyser())
              ctx.drawImage(layer, 0, i * layer.height)
            })
            if (hydra?.feed) {
              const result = hydra.frame(delta, surface, analyser())
              ctx.clearRect(0, 0, w, h)
              ctx.drawImage(result, 0, 0, w, h)
            }
            show()
          } catch (e) { warn(e) }
        },
      }
    },
  }
}
