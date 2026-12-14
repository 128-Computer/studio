// SPDX-License-Identifier: AGPL-3.0-or-later
// Shared controls: field, label, bounds, step, default and unit.
export const modules = {
  eq: {name: 'Equalizer', controls: [
    ['low', '90 Hz', -6, 6, .1, 0, ' dB'],
    ['mid', '350 Hz', -6, 6, .1, 0, ' dB'],
    ['high', '9 kHz', -6, 6, .1, 0, ' dB'],
  ]},
  glue: {name: 'Glue compressor', controls: [
    ['threshold', 'Threshold', -36, 0, .5, -16, ' dB'],
    ['ratio', 'Ratio', 1, 6, .1, 1.5, '∶1'],
    ['attack', 'Attack', 1, 100, 1, 30, ' ms'],
    ['release', 'Release', 25, 500, 5, 150, ' ms'],
  ]},
  tape: {name: 'Tape saturation', controls: [
    ['drive', 'Drive', 0, 1, .01, .2, ''],
    ['mix', 'Blend', 0, 1, .01, .5, ''],
  ]},
  stereo: {name: 'Stereo width', controls: [
    ['width', 'Width', 0, 2, .01, 1, '×'],
    ['monoBelow', 'Low cut on sides', 0, 250, 5, 90, ' Hz'],
  ]},
} as const
export type Kind = keyof typeof modules
export type Effect = {type: Kind, bypass?: boolean} & Record<string, number | boolean | string>
export type Master = {gain: number, drive: number, ceiling: number, release: number, limiter?: boolean, fx?: Effect[]}

export function normalizeFX(raw: unknown): Effect[] {
  if (!Array.isArray(raw)) throw new Error('master.fx must be an array')
  const seen = new Set<string>()
  return raw.map(item => {
    if (!item || typeof item.type !== 'string' || !Object.hasOwn(modules, item.type)) throw new Error('Use eq, glue, tape or stereo in master.fx')
    if (seen.has(item.type)) throw new Error('Duplicate master effect: ' + item.type)
    seen.add(item.type)
    const type = item.type as Kind, {controls} = modules[type]
    for (const key of Object.keys(item)) {
      if (key !== 'type' && key !== 'bypass' && !controls.some(c => c[0] === key)) throw new Error('Unknown ' + type + ' control: ' + key)
    }
    if (item.bypass !== undefined && typeof item.bypass !== 'boolean') throw new Error('bypass must be true or false')
    const fx: Effect = {type}
    if (item.bypass) fx.bypass = true
    for (const [key, , min, max, , initial] of controls) {
      const val = item[key] === undefined ? initial : item[key]
      if (!Number.isFinite(val)) throw new Error(type + '.' + key + ' must be a number')
      fx[key] = Math.min(max, Math.max(min, val))
    }
    return Object.freeze(fx)
  })
}

// Stereo-linked soft knee without automatic makeup, and a mid/side filter.
// EQ and saturation use native filters and oversampling.
export const BUS_PROCESSOR = `
class Bus128 extends AudioWorkletProcessor {
  constructor(o) {
    super()
    this.env = this.smooth = this.side = this.old = this.n = this.gr = 0
    this.dead = false
    this.update(o.processorOptions)
    this.port.onmessage = e => {
      if (e.data === 'stop') this.dead = true
      else this.update(e.data)
    }
  }
  update(f) {
    this.f = f
    if (f.type === 'glue') {
      this.a = 1 - Math.exp(-1000 / (sampleRate * f.attack))
      this.r = 1 - Math.exp(-1000 / (sampleRate * f.release))
      this.slope = 1 - 1 / f.ratio
      this.rms = 1 - Math.exp(-1 / (sampleRate * .006))
    } else this.hp = Math.exp(-2 * Math.PI * f.monoBelow / sampleRate)
  }
  process([input], [output]) {
    if (this.dead) return false
    const l = input[0], r = input[1] || l, f = this.f
    for (let i = 0; i < output[0].length; i++) {
      const x = l && Number.isFinite(l[i]) ? l[i] : 0, y = r && Number.isFinite(r[i]) ? r[i] : 0
      if (f.type === 'glue') {
        this.env += (Math.max(x*x,y*y) - this.env) * this.rms
        const d = 10 * Math.log10(this.env + 1e-12) - f.threshold
        const target = this.slope * (d < -3 ? 0 : d > 3 ? d : (d+3)*(d+3)/12)
        this.smooth += (target - this.smooth) * (target > this.smooth ? this.a : this.r)
        const g = 10 ** (-this.smooth / 20)
        this.gr = Math.max(this.gr, this.smooth)
        output[0][i] = x*g
        output[1][i] = y*g
      } else {
        const mid = (x+y)*.5, side = (x-y)*.5
        this.side = this.hp * this.side + (1+this.hp)*.5*(side-this.old)
        this.old = side
        const wide = (f.monoBelow ? this.side : side) * f.width
        output[0][i] = mid+wide
        output[1][i] = mid-wide
      }
    }
    if (f.type === 'glue' && (this.n += output[0].length) >= sampleRate / 8) {
      this.port.postMessage(this.gr)
      this.gr = this.n = 0
    }
    return true
  }
}
registerProcessor('bus-128', Bus128)
`

function insert(ctx: BaseAudioContext, f: Effect) {
  if (f.type === 'eq') {
    const nodes = (['lowshelf', 'peaking', 'highshelf'] as const).map((type, i) =>
      new BiquadFilterNode(ctx, {type, frequency: [90, 350, 9000][i], Q: .77}))
    nodes[0].connect(nodes[1]).connect(nodes[2])
    return {start: nodes[0], end: nodes[2], reduction: 0, update(f: Effect, smooth: boolean) {
      nodes.forEach((node, i) => {
        const value = Number(f[modules.eq.controls[i][0]])
        if (smooth) node.gain.setTargetAtTime(value, ctx.currentTime, .015)
        else { node.gain.cancelScheduledValues(0); node.gain.value = value }
      })
    }}
  }
  if (f.type === 'tape') {
    const node = new WaveShaperNode(ctx, {oversample: '4x'})
    return {start: node, end: node, reduction: 0, update(f: Effect) {
      const mix = Number(f.mix), amt = Number(f.drive) * 3
      node.curve = Float32Array.from({length: 4097}, (_, i) => {
        const x = i / 2048 - 1
        return amt ? x + mix * (Math.tanh(amt * x) / amt - x) : x
      })
    }}
  }
  const node = new AudioWorkletNode(ctx, 'bus-128', {processorOptions: f, outputChannelCount: [2], channelCount: 2, channelCountMode: 'explicit'})
  const slot = {start: node, end: node, reduction: 0, update(f: Effect) { node.port.postMessage(f) }, dispose() { node.port.onmessage = null; node.port.postMessage('stop'); node.disconnect() }}
  node.port.onmessage = e => { slot.reduction = e.data }
  return slot
}

export function rack(ctx: BaseAudioContext, input: GainNode, output: GainNode) {
  const slots = new Map<Kind, ReturnType<typeof insert>>()
  let order = '', last = new Map<Kind, string>()
  input.connect(output)
  return {
    reduction: () => last.has('glue') ? slots.get('glue')!.reduction : 0,
    dispose: () => { for (const s of slots.values()) (s as any).dispose?.(); slots.clear() },
    set(effects: Effect[] = []) {
      const active = effects.filter(f => !f.bypass && !(f.type === 'tape' && (!f.drive || !f.mix)))
      const key = active.map(f => f.type).join(',')
      const next = new Map<Kind, string>()
      for (const f of active) {
        if (!slots.has(f.type)) slots.set(f.type, insert(ctx, f))
        const signature = JSON.stringify(f)
        if (last.get(f.type) !== signature) slots.get(f.type)!.update(f, last.has(f.type))
        next.set(f.type, signature)
      }
      if (key !== order) {
        input.disconnect()
        for (const id of last.keys()) slots.get(id)!.end.disconnect()
        let source: AudioNode = input
        for (const f of active) {
          const slot = slots.get(f.type)!
          source.connect(slot.start)
          source = slot.end
        }
        source.connect(output)
        order = key
      }
      last = next
    },
  }
}
