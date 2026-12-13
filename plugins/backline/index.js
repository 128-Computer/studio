// SPDX-License-Identifier: GPL-3.0-or-later
// Backline. A stereo amp insert for guitar samples.
// ampRide contains optional per-note offsets to the controls. The insert
// keeps its power supply, cone motion and short room tail across notes.
export default async function setup({chain, insert, worklet}) {
  chain('backline', (voice, p) => {
    const controls = {...p}
    for (const k of Object.keys(controls)) {
      const offset = voice.ampRide?.[k]
      if (Number.isFinite(offset)) controls[k] = Math.min(1, Math.max(0, controls[k] + offset))
    }
    return insert(voice, 'backline-128', controls)
  })
  await worklet('backline-128', () => {
    const fs = sampleRate
    const tau = seconds => 1 - Math.exp(-1 / (fs * seconds))
    const pole = f => 1 - Math.exp(-2 * Math.PI * f / fs)
    const smooth = tau(.006), attack = tau(.008), recovery = tau(.087)
    const wooferPole = pole(155)
    const tightPole = pole(290), micPole = pole(2470), dc = pole(42)
    // A different cone and mic position in each channel, in series with
    // the preamp. Direct form II, with constants calculated once.
    function eq(freq, q, mode, gain = 0) {
      const w = 2 * Math.PI * Math.min(freq / fs, .43)
      const c = Math.cos(w), a = Math.sin(w) / (2 * q), A = 10 ** (gain / 40)
      const d = 1 + a / A
      const b = mode === 'hp' ? (1+c)/2 : (1-c)/2
      const b0 = (mode === 'peak' ? 1+a*A : b) / d
      const b1 = (mode === 'peak' ? -2*c : mode === 'hp' ? -2*b : 2*b) / d
      const b2 = (mode === 'peak' ? 1-a*A : b) / d
      const a1 = -2*c/d, a2 = (1-a/A)/d
      let z1 = 0, z2 = 0
      return x => {
        const v = b0*x + z1
        z1 = b1*x - a1*v + z2
        z2 = b2*x - a2*v
        return v
      }
    }
    const sat = x => x / Math.sqrt(1 + x*x)
    function channel(side) {
      const highpass = eq(69, .79, 'hp'), body = eq(side ? 143 : 126, 1.05, 'peak', 2.2)
      const scoop = eq(425, 1.13, 'peak', -2.7), cone = eq(side ? 1680 : 1410, 1.11, 'peak', 2.5)
      const notch = eq(side ? 3580 : 3220, 2.4, 'peak', -3.1)
      const speaker = eq(side ? 5880 : 5420, .76, 'lp'), top = eq(7400, .67, 'lp')
      const early = Math.round(fs*(side ? .0087 : .0067)), late = Math.round(fs*(side ? .0237 : .0197))
      const back = new Float32Array(Math.round(fs*(side ? .0437 : .0483)))
      let low=0, supply=0, bias=0, prev=0, last=sat(.092), off=0, wall=0, j=0
      return (x, p) => {
        const dry = x
        x = highpass(x)
        low += tightPole*(x-low)
        x -= .73*p.tight*low
        const level = Math.abs(x)
        supply += (level-supply)*(level>supply ? attack : recovery)
        // Driven stage at two substeps per sample. Voltage drops on hard
        // attacks and recovers through the spaces between downstrokes.
        const g = 2.3 + p.drive*15
        x *= g / (1 + 7*p.sag*supply)
        const half = sat(.5*(prev+x)+.092), full = sat(x+.092)
        prev = x
        let v = .25*(last+2*half+full)-sat(.092)
        last = full
        bias += dc*(v-bias)
        v = (v-bias)*(.58/Math.sqrt(g))
        v = top(speaker(notch(cone(scoop(body(v))))))
        off += micPole*(v-off)
        v += (off-v)*.86*(1-p.mic)
        const n = back.length
        const air = .52*back[(j+n-early)%n] - .32*back[(j+n-late)%n] + .28*back[j]
        wall += .33*(air-wall)
        back[j] = v+.51*wall
        j = (j+1)%n
        return dry + p.mix*((v+wall*p.room)*2*p.level-dry)
      }
    }
    registerProcessor('backline-128', class extends AudioWorkletProcessor {
      constructor({processorOptions:o}) {
        super()
        this.l = channel(0)
        this.r = channel(1)
        this.p = {...o.params}
        this.keys = Object.keys(this.p)
        this.to = o.params
        this.live = o.live
        this.nextMeter = 0
        this.woofer = this.excursion = 0
        this.leftPeak = this.rightPeak = 0
        this.q = []
        this.port.onmessage = ({data}) => {
          if (data.stop) this.finished = true
          else if (data.edit) { this.to = data.edit; this.q.length = 0 }
          else {
            this.q.push(data)
            if (this.q.length > 1 && data.at < this.q[this.q.length - 2].at) this.q.sort((a, b) => a.at - b.at)
          }
        }
      }
      process([input], [out]) {
        if (this.finished) return false
        const p = this.p
        for (let i=0; i<out[0].length; i++) {
          while (this.q.length && this.q[0].at<=currentFrame+i) this.to = this.q.shift().params
          for(let k=0; k<this.keys.length; k++) {
            const key=this.keys[k]
            p[key] += smooth*(this.to[key]-p[key])
          }
          const x0 = input[0]?.[i], x1 = (input[1] ?? input[0])?.[i]
          out[0][i] = this.l(Number.isFinite(x0) ? x0 : 0, p)
          out[1][i] = this.r(Number.isFinite(x1) ? x1 : 0, p)
          if (this.live) {
            // Meter the low end after the cabinet. Keep this outside the audio path.
            this.woofer += wooferPole*((out[0][i]+out[1][i])*.5-this.woofer)
            this.excursion = Math.max(this.excursion, Math.abs(this.woofer))
            this.leftPeak = Math.max(this.leftPeak, Math.abs(out[0][i]))
            this.rightPeak = Math.max(this.rightPeak, Math.abs(out[1][i]))
          }
        }
        if (this.live && currentFrame >= this.nextMeter) {
          this.port.postMessage({left: this.leftPeak, right: this.rightPeak, bass: this.excursion})
          this.excursion = 0
          this.nextMeter = currentFrame + fs / 30
          this.leftPeak = this.rightPeak = 0
        }
        return true
      }
    })
  })
}
