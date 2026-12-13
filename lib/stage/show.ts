// The visuals window's engine: WebGL scenes with feedback, a post pass,
// a typography layer, beat-exact envelopes and an auto-VJ that cuts scenes
// on section changes and drops.
import {VERT, SCENE, POST, CODE_VERT, CODE_FRAG} from './shaders'
import {display} from '../brand'

export const SCENES = [
  {id: 'messages', name: 'Messages', energy: 'any'},
  {id: 'lasers', name: 'Lasers', energy: 'high'},
  {id: 'flood', name: 'Flood', energy: 'high'},
  {id: 'grid', name: 'Grid', energy: 'high'},
  {id: 'afterburn', name: 'Afterburn', energy: 'high'},
  {id: 'scope', name: 'Scope', energy: 'low'},
  {id: 'bloom', name: 'Bloom', energy: 'low'},
  {id: 'iris', name: 'Iris', energy: 'any'},
  {id: 'dunes', name: 'Dunes', energy: 'low'},
  {id: 'eclipse', name: 'Eclipse', energy: 'any'},
  {id: 'tide', name: 'Tide', energy: 'low'},
  {id: 'prism', name: 'Prism', energy: 'high'},
] as const

const FIRST_SCENE = SCENES.findIndex(s => s.id === 'iris')

export const PALETTES = [
  [[.25, .1, 1], [.06, .9, 1], [1, .32, .1]],       // indigo, ice, tangerine
  [[1, .05, .1], [1, 1, 1], [.25, 0, .05]],        // red, white
  [[.05, .35, 1], [.3, .95, 1], [1, 1, 1]],          // electric blue, cyan
  [[.55, 1, .1], [1, .1, .75], [.1, .2, 1]],         // acid green, magenta
  [[1, .45, .05], [.55, .15, 1], [1, .85, .6]],      // amber, violet
  [[1, .1, .55], [1, .9, .1], [.1, .9, 1]],          // hot pink, yellow
  [[.9, .95, 1], [.4, .5, .65], [1, .2, .1]],        // white, steel, red pop
  [[.1, 1, .7], [.05, .3, 1], [1, 1, 1]],            // mint, deep blue
]

export const INITIAL_CONTROLS = {scene: FIRST_SCENE, auto: true, palette: PALETTES[0], speed: 1, response: 1, text: true, invert: false, flashes: false}

function compile(gl, type, src) {
  const s = gl.createShader(type)
  gl.shaderSource(s, src)
  gl.compileShader(s)
  if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s))
  return s
}
function program(gl, frag, vertex = VERT) {
  const p = gl.createProgram()
  gl.attachShader(p, compile(gl, gl.VERTEX_SHADER, vertex))
  gl.attachShader(p, compile(gl, gl.FRAGMENT_SHADER, frag))
  gl.linkProgram(p)
  if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p))
  const u: Record<string, WebGLUniformLocation> = {}
  const n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS)
  for (let i = 0; i < n; i++) { const {name} = gl.getActiveUniform(p, i); u[name] = gl.getUniformLocation(p, name) }
  return {p, u}
}

// ── Typography ─────────────────────────────────────────────────────────────
// Drawn to a 2D canvas only when its content changes, then uploaded.
class TypeLayer {
  canvas: HTMLCanvasElement
  g: CanvasRenderingContext2D
  key: string
  constructor() { this.canvas = document.createElement('canvas'); this.g = this.canvas.getContext('2d'); this.key = '' }
  size(w, h) { if (this.canvas.width !== w || this.canvas.height !== h) { this.canvas.width = w; this.canvas.height = h; this.key = '' } }
  // Returns true when the canvas changed.
  draw(mode, text, extra: {cursor?: boolean} = {}) {
    const key = mode + '|' + text + '|' + (extra.cursor ? 1 : 0) + '|' + this.canvas.width
    if (key === this.key) return false
    this.key = key
    const {g, canvas: {width: W, height: H}} = this
    g.clearRect(0, 0, W, H)
    g.fillStyle = '#fff'
    g.textBaseline = 'alphabetic'
    if (!text) return true
    if (mode === 'messages') {
      // Left-aligned, lowercase, huge: a phone note on an LED wall.
      const size = Math.round(H * .19)
      g.font = `700 ${size}px "SF Pro Display", "Helvetica Neue", Helvetica, Arial, sans-serif`
      const lines = wrap(g, text, W * .84)
      const lh = size * 1.02
      let y = H / 2 - (lines.length * lh) / 2 + size * .8
      lines.forEach((line, i) => {
        g.fillText(line, W * .08, y)
        if (extra.cursor && i === lines.length - 1) g.fillRect(W * .08 + g.measureText(line).width + size * .08, y - size * .78, size * .09, size * .92)
        y += lh
      })
    } else if (mode === 'flood') {
      const word = text.toUpperCase()
      let size = H * .62
      g.font = display(size)
      const w = g.measureText(word).width
      if (w > W * .92) { size *= W * .92 / w; g.font = display(size) }
      g.textAlign = 'center'
      g.fillText(word, W / 2, H / 2 + size * .36)
      g.textAlign = 'left'
    } else if (mode === 'grid') {
      let size = Math.round(H * .3)
      g.font = `800 ${size}px "SF Mono", Menlo, monospace`
      const tw = g.measureText(text.toUpperCase()).width
      if (tw > W * .9) { size = Math.floor(size * W * .9 / tw); g.font = `800 ${size}px "SF Mono", Menlo, monospace` }
      g.textAlign = 'center'
      g.fillText(text.toUpperCase(), W / 2, H / 2 + size * .35)
      g.textAlign = 'left'
    } else if (mode === 'card') {
      const size = Math.round(H * .16)
      g.font = display(size)
      text = text.toUpperCase()
      g.textAlign = 'center'
      const lines = wrap(g, text, W * .8)
      lines.forEach((l, i) => g.fillText(l, W / 2, H / 2 + (i - (lines.length - 1) / 2) * size * 1.1 + size * .35))
      g.textAlign = 'left'
    }
    return true
  }
}
function wrap(g, text, max) {
  const words = text.split(/\s+/), lines = []
  let line = ''
  for (const w of words) {
    const next = line ? line + ' ' + w : w
    if (g.measureText(next).width > max && line) { lines.push(line); line = w } else line = next
  }
  if (line) lines.push(line)
  return lines.slice(-4)
}

// ── Show ───────────────────────────────────────────────────────────────────
export function createShow(canvas: HTMLCanvasElement, {onState, liveCode, offline = false}: {liveCode?: import('./liveCode').LiveCode, offline?: boolean, onState?: (state: typeof INITIAL_CONTROLS) => void} = {}) {
  const gl = canvas.getContext('webgl2', {alpha: false, antialias: false, powerPreference: 'high-performance', preserveDrawingBuffer: false})
  if (!gl) throw new Error('This display needs WebGL 2 for the visuals.')
  const float = !!gl.getExtension('EXT_color_buffer_float')
  gl.getExtension('OES_texture_float_linear')
  const scene = program(gl, SCENE), post = program(gl, POST)
  gl.bindVertexArray(gl.createVertexArray())

  const tex = (w, h, internal, format, type, filter = gl.LINEAR) => {
    const t = gl.createTexture()
    gl.bindTexture(gl.TEXTURE_2D, t)
    gl.texImage2D(gl.TEXTURE_2D, 0, internal, w, h, 0, format, type, null)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, filter)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, filter)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE)
    return t
  }
  const specTex = tex(128, 1, gl.R8, gl.RED, gl.UNSIGNED_BYTE)
  const waveTex = tex(512, 1, gl.R8, gl.RED, gl.UNSIGNED_BYTE)
  const typeTex = tex(1, 1, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE)
  const codeTex = tex(1, 1, gl.RG8, gl.RG, gl.UNSIGNED_BYTE)
  const codeTarget = liveCode ? gl.createFramebuffer() : null
  if (liveCode) {
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR)
    liveCode.init(gl, program(gl, CODE_FRAG, CODE_VERT))
    gl.bindFramebuffer(gl.FRAMEBUFFER, codeTarget)
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, codeTex, 0)
    gl.bindFramebuffer(gl.FRAMEBUFFER, null)
  }
  let codeWidth = 1, codeHeight = 1
  gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1)
  let quality = 1, sampleStart = 0, samples = 0
  let targets = [], W = 0, H = 0
  function resize() {
    // Bound the pair of feedback textures even on a Retina or 4K projector.
    const width = offline ? canvas.width : canvas.clientWidth, height = offline ? canvas.height : canvas.clientHeight
    const scale = offline ? 1 : quality * Math.min(devicePixelRatio || 1, 1.5, Math.sqrt(2073600 / Math.max(1, width * height)))
    const w = Math.max(2, Math.round(width * scale)), h = Math.max(2, Math.round(height * scale))
    if (w === W && h === H) return
    W = w; H = h; canvas.width = w; canvas.height = h
    for (const t of targets) { gl.deleteTexture(t.tex); gl.deleteFramebuffer(t.fb) }
    targets = [0, 1].map(() => {
      const t = float ? tex(w, h, gl.RGBA16F, gl.RGBA, gl.HALF_FLOAT) : tex(w, h, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE)
      const fb = gl.createFramebuffer()
      gl.bindFramebuffer(gl.FRAMEBUFFER, fb)
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t, 0)
      gl.clearColor(0, 0, 0, 1); gl.clear(gl.COLOR_BUFFER_BIT)
      return {tex: t, fb}
    })
    type.size(Math.min(width, w), Math.min(height, h))
  }
  const type = new TypeLayer()

  // ── State ──
  const st = {
    clock: 0, speed: 1, response: 1,
    auto: INITIAL_CONTROLS.auto, scene: FIRST_SCENE, palette: 0, seed: Math.random(),
    env: {kick: 0, snare: 0, hat: 0, vox: 0, bass: 0, lead: 0},
    flash: 0, flashes: false, strobeUntil: 0, holdStrobe: false, holdBlack: false, invert: 0, textOn: true,
    feed: null, lastFeed: 0, pending: [], song: null, section: -1, travel: 0,
    energySlow: 0, energyFast: 0, message: '', messageAt: -1, card: '', cardUntil: 0, sceneSince: 0,
  }
  const emit = () => onState?.({scene: st.scene, auto: st.auto, palette: PALETTES[st.palette],
    speed: st.speed, response: st.response, text: st.textOn, invert: !!st.invert, flashes: st.flashes})

  function feed(msg) {
    if (!msg.playing || msg.playing !== st.feed?.playing) st.pending.length = 0
    st.feed = msg
    st.lastFeed = performance.now()
    if (msg.song) {
      st.song = msg.song
      st.messageAt = -1
    }
    // Background tabs may keep receiving hits while animation frames are suspended.
    if (!msg.playing || document.hidden) return
    for (const h of msg.hits ?? []) st.pending.push(h)
    if (st.pending.length > 512) st.pending.splice(0, st.pending.length - 512)
  }

  // An unlinked display waits silently. Paused frames use the real playhead.
  const idle = {pos: 0, bpm: 120, section: '', sectionIndex: 0, sectionStart: 0, energy: 0,
    low: 0, mid: 0, high: 0, spec: new Uint8Array(128), wave: new Uint8Array(512).fill(128)}
  const connectedNow = () => !!st.feed && performance.now() - st.lastFeed < 3500
  let still = ''
  let containsCode = false
  function disconnect() {
    st.feed = st.song = null
    st.pending.length = 0
    st.section = -1
    still = ''
  }

  function pickScene(high) {
    const pool = SCENES.map((s, i) => ({s, i})).filter(({s, i}) => i !== st.scene && (s.energy === 'any' || (high ? s.energy === 'high' : s.energy === 'low')))
    return pool[Math.floor(Math.random() * pool.length)]?.i ?? 0
  }
  function setScene(i: number, manual = false) {
    if (manual) st.auto = false
    st.scene = (i + SCENES.length) % SCENES.length
    st.sceneSince = performance.now()
    st.messageAt = -1
    st.seed = Math.random()
    emit()
  }

  let wasLive = false
  let raf, prevT = performance.now(), frame = 0
  function render(now: number) {
    if (!offline) {
      raf = requestAnimationFrame(render)
      // Leave headroom for audio on high-refresh displays. Only resize after
      // sustained load, never on a single missed frame or a background pause.
      if (now - prevT < 13) return
      if (!connectedNow() || !st.feed.playing) {
        // Freeze feedback too. A cue, source edit or manual scene change
        // redraws a still without making the music appear to keep playing.
        const key = [connectedNow(), st.feed?.pos, st.song?.title, st.feed?.section, canvas.clientWidth,
          canvas.clientHeight, st.seed, st.palette, st.invert, st.textOn, st.holdBlack, st.holdStrobe, st.response,
          liveCode?.enabled, liveCode?.revision].join('|')
        if (still === key && !st.holdStrobe && st.flash < .01) { prevT = now; return }
        still = key
        sampleStart = 0
      } else if (still) { still = ''; sampleStart = 0 }
      if (!sampleStart || now - prevT > 500) { sampleStart = now; samples = 0 }
      if (now - sampleStart >= 2500) {
        const fps = samples * 1000 / (now - sampleStart)
        if (fps < 28) quality = Math.max(.6, quality - .2)
        else if (fps > 52) quality = Math.min(1, quality + .1)
        sampleStart = now
        samples = 0
      }
      samples++
    }
    const dt = offline && !frame ? 1 / 30 : Math.max(0, Math.min(.1, (now - prevT) / 1000))
    prevT = now
    const connected = connectedNow()
    const live = offline || connected && st.feed.playing
    const paused = !live
    const f = offline || connected ? st.feed : idle
    if (live) st.clock = offline ? now / 1000 : st.clock + dt * st.speed
    resize()
    if (live !== wasLive) {
      wasLive = live
      if (!live) st.pending.length = 0
      st.section = -1
      st.messageAt = -1
    }
    const song = offline || connected ? st.song : null
    feedTextures(f)

    // Envelopes: hits fire when their time comes, then decay.
    const wall = Date.now()
    let waiting = 0
    for (const h of st.pending) {
      if (h.at > wall + 4) { st.pending[waiting++] = h; continue }
      if (wall - h.at < 250) st.env[h.k] = Math.max(st.env[h.k] ?? 0, Math.min(1, st.response * (.55 + .45 * (h.g ?? 1))))
      if (st.flashes && h.k === 'snare' && st.auto && st.energyFast > .14 && SCENES[st.scene].energy === 'high' && Math.random() < .35) st.flash = Math.max(st.flash, .55)
    }
    st.pending.length = waiting
    const decay = {kick: 9, snare: 7, hat: 16, vox: 2.5, bass: 5, lead: 4}
    for (const k in st.env) st.env[k] *= Math.exp(-dt * (decay[k] ?? 6))

    st.energyFast += (f.energy * st.response - st.energyFast) * Math.min(1, dt * 8)
    st.energySlow += (f.energy * st.response - st.energySlow) * Math.min(1, dt * .4)
    if (live) st.travel += dt * st.speed * (f.bpm / 60) * (.35 + 2.4 * st.energyFast + .6 * st.env.kick)

    // Auto-VJ: cut on new sections; a drop (energy jump) gets a strobe burst.
    if (f.sectionIndex !== st.section) {
      const first = st.section < 0
      st.section = f.sectionIndex
      if (st.auto && !first && !paused) {
        st.palette = (st.palette + 1 + Math.floor(Math.random() * (PALETTES.length - 1))) % PALETTES.length
        const high = st.energyFast > .1
        setScene(pickScene(high))
        if (st.flashes) st.flash = 1
        if (st.flashes && high && st.energyFast > st.energySlow * 1.25) st.strobeUntil = now + 60000 / f.bpm * 2
      }
      st.card = f.section
      st.cardUntil = now + 60000 / f.bpm * 8
    }
    if (st.auto && !paused && now - st.sceneSince > 60000 / f.bpm * 4 * 32) setScene(pickScene(st.energyFast > .1))

    // Words for the type layer.
    const beatPos = f.pos * 4
    let mode = 'card', text = ''
    const sc = SCENES[st.scene].id
    if (sc === 'messages') {
      // A new phrase every bar; typed out one letter per sixteenth.
      const barN = Math.floor(f.pos)
      if (barN !== st.messageAt) {
        st.messageAt = barN
        const pool = [song?.title, f.section, f.section, ...(f.active ?? []), `${Math.round(f.bpm)} bpm`, song?.genre, song?.key].filter(Boolean)
        st.message = String(pool[Math.floor(Math.random() * pool.length)] ?? '').toLowerCase()
      }
      const typed = Math.floor((f.pos - Math.floor(f.pos)) * 16 * 1.5) + 1
      mode = 'messages'; text = st.message.slice(0, typed)
    } else if (sc === 'flood') {
      mode = 'flood'
      const inBar = Math.floor(f.pos - f.sectionStart) + 1
      text = Math.floor(f.pos) % 4 === 3 ? String(inBar) : (f.section || song?.title || '128')
    } else if (sc === 'grid') {
      mode = 'grid'
      const words = (song?.title ?? '128').split(/\s+/)
      text = words[Math.floor(f.pos) % words.length]
    } else if (now < st.cardUntil) { mode = 'card'; text = st.card }
    if (!st.textOn || liveCode?.enabled) text = ''
    const cursor = mode === 'messages' && !!text && Math.floor(beatPos * 2) % 2 === 0
    if ((mode !== 'card' || sc === 'bloom') && type.draw(mode, text, {cursor})) {
      gl.bindTexture(gl.TEXTURE_2D, typeTex)
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, type.canvas)
    }

    // Strobe: held key, a drop burst (16ths), or a one-shot flash decaying.
    let flash = st.flash
    if (st.holdStrobe || now < st.strobeUntil) flash = Math.max(flash, (Math.floor(beatPos * 4) % 2 === 0) ? 1 : 0)
    st.flash *= Math.exp(-dt * 10)

    // Rasterize only when the phrase or its active token changes. Keep the
    // mip chain small even on a projector. It supplies the local light spill.
    const cw = liveCode?.enabled ? W : 1
    const ch = liveCode?.enabled ? Math.max(2, Math.ceil(Math.min(W * .13, H * .25))) : 1
    gl.activeTexture(gl.TEXTURE4)
    gl.bindTexture(gl.TEXTURE_2D, codeTex)
    const resized = cw !== codeWidth || ch !== codeHeight
    if (resized) {
      codeWidth = cw
      codeHeight = ch
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RG8, cw, ch, 0, gl.RG, gl.UNSIGNED_BYTE, null)
    }
    if (liveCode?.enabled) {
      gl.bindFramebuffer(gl.FRAMEBUFFER, codeTarget)
      if (liveCode.draw(now, connected ? st.feed : null, cw, ch, resized)) {
        gl.activeTexture(gl.TEXTURE4)
        gl.generateMipmap(gl.TEXTURE_2D)
      }
    }

    // ── Scene pass ──
    const [src, dst] = frame % 2 ? [targets[1], targets[0]] : [targets[0], targets[1]]
    frame++
    const feedback = sc === 'messages' || sc === 'scope' || sc === 'bloom'
    // Don't seed the trails with a phrase from a non-feedback scene.
    if (feedback && containsCode) {
      gl.bindFramebuffer(gl.FRAMEBUFFER, src.fb)
      gl.clearColor(0, 0, 0, 1)
      gl.clear(gl.COLOR_BUFFER_BIT)
    }
    containsCode = !!liveCode?.enabled && !feedback
    gl.bindFramebuffer(gl.FRAMEBUFFER, dst.fb)
    gl.viewport(0, 0, W, H)
    gl.useProgram(scene.p)
    const u = scene.u, pal = PALETTES[st.palette]
    gl.uniform2f(u.R, W, H)
    gl.uniform1f(u.T, st.clock)
    gl.uniform1f(u.response, st.response)
    gl.uniform1i(u.surfacePass, 0)
    gl.uniform1i(u.lettering, 4)
    gl.uniform1f(u.projection, liveCode?.enabled ? ch / H : 0)
    gl.uniform1f(u.codeMotion, liveCode?.reduced ? 0 : Math.min(1, W / H))
    gl.uniform1f(u.beat, beatPos % 1)
    gl.uniform1f(u.bar, f.pos)
    gl.uniform1f(u.travel, st.travel)
    for (const k of ['kick', 'snare', 'hat', 'vox', 'bass', 'lead']) gl.uniform1f(u[k], Math.min(1, st.env[k]))
    gl.uniform4f(u.bands, Math.min(1, f.low * st.response), Math.min(1, f.mid * st.response), Math.min(1, f.high * st.response), Math.min(1, st.energyFast * 3))
    gl.uniform3fv(u.c1, pal[0]); gl.uniform3fv(u.c2, pal[1]); gl.uniform3fv(u.c3, pal[2])
    gl.uniform1f(u.seed, st.seed)
    gl.uniform1i(u.scene, st.scene)
    const bind = (unit, t, name) => { gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(gl.TEXTURE_2D, t); gl.uniform1i(u[name], unit) }
    bind(0, specTex, 'spec'); bind(1, waveTex, 'wave'); bind(2, typeTex, 'typeTex'); bind(3, src.tex, 'prev')
    gl.drawArrays(gl.TRIANGLES, 0, 3)

    // For accumulating scenes, reuse the now-consumed input for the lit
    // image. Only the clean scene in dst feeds back, even on pause or seek.
    const separate = feedback && liveCode?.enabled
    if (separate) {
      gl.bindFramebuffer(gl.FRAMEBUFFER, src.fb)
      bind(3, dst.tex, 'prev')
      gl.uniform1i(u.surfacePass, 1)
      gl.drawArrays(gl.TRIANGLES, 0, 3)
    }

    // ── Post pass ──
    gl.bindFramebuffer(gl.FRAMEBUFFER, null)
    gl.useProgram(post.p)
    const v = post.u
    gl.uniform1f(v.liveCode, liveCode?.enabled ? 1 : 0)
    gl.uniform2f(v.R, W, H)
    gl.uniform1f(v.T, st.clock)
    gl.uniform1f(v.kick, Math.min(1, st.env.kick))
    gl.uniform1f(v.flash, Math.min(1, flash))
    gl.uniform1f(v.black, st.holdBlack ? 1 : 0)
    gl.uniform1f(v.invert, st.invert)
    gl.uniform1f(v.grain, sc === 'messages' ? .14 : .07)
    gl.uniform1f(v.intensity, .75 + .5 * Math.min(1, st.energySlow * 4))
    gl.uniform1f(v.ca, .001 + .005 * st.env.kick + .003 * st.env.snare)
    gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, separate ? src.tex : dst.tex); gl.uniform1i(v.img, 0)
    gl.drawArrays(gl.TRIANGLES, 0, 3)
  }
  function feedTextures(f) {
    gl.bindTexture(gl.TEXTURE_2D, specTex)
    gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, 128, 1, gl.RED, gl.UNSIGNED_BYTE, f.spec)
    gl.bindTexture(gl.TEXTURE_2D, waveTex)
    gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, 512, 1, gl.RED, gl.UNSIGNED_BYTE, f.wave)
  }
  if (!offline) raf = requestAnimationFrame(render)
  emit()

  return {
    feed, disconnect,
    // Exports advance on the media timeline, independent of display refresh.
    drawFrame: (seconds: number, data: {pos: number, bpm: number, low: number, mid: number, high: number, energy: number, spec: Uint8Array, wave: Uint8Array}) => {
      if (!offline) throw new Error('Expected an offline stage')
      if (gl.isContextLost()) throw new Error('Lost the graphics device. Try Cover instead.')
      st.feed = {...data, playing: true, sectionIndex: 0}
      st.auto = false
      st.textOn = false
      st.seed = .47
      st.env.kick = data.low
      st.env.snare = data.mid
      st.env.hat = data.high
      st.env.bass = data.low
      render(seconds * 1000)
    },
    scene: (i, manual = true) => setScene(i, manual),
    next: d => setScene(st.scene + d, true),
    auto: (on?: boolean) => { st.auto = on ?? !st.auto; emit() },
    flashes: () => { st.flashes = !st.flashes; st.strobeUntil = 0; st.flash = 0; emit() },
    resetMix: () => {
      st.speed = st.response = 1
      st.invert = st.palette = st.flash = st.strobeUntil = 0
      st.flashes = false
      st.textOn = true
      emit()
    },
    flash: () => { st.flash = 1 },
    strobe: on => { st.holdStrobe = on },
    blackout: on => { st.holdBlack = on },
    invert: () => { st.invert = st.invert ? 0 : 1; emit() },
    text: () => { st.textOn = !st.textOn; emit() },
    speed: (value: number) => { st.speed = Math.min(2, Math.max(.25, value)); emit() },
    response: (value: number) => { st.response = Math.min(2, Math.max(0, value)); emit() },
    palette: (index = st.palette + 1) => { st.palette = index % PALETTES.length; emit() },
    state: () => {
      const connected = connectedNow()
      const f = connected ? st.feed : null
      return {connected, bars: connected ? st.song?.bars ?? 0 : 0, playing: !!f?.playing, bar: Math.floor(f?.pos ?? 0) + 1,
        bpm: Math.round(f?.bpm ?? 0), section: f?.section ?? '', song: connected ? st.song?.title ?? '' : ''}
    },
    stop: () => {
      if (offline) { gl.getExtension('WEBGL_lose_context')?.loseContext(); return }
      cancelAnimationFrame(raf)
      liveCode?.dispose()
      for (const t of targets) { gl.deleteFramebuffer(t.fb); gl.deleteTexture(t.tex) }
      targets = []
      gl.deleteFramebuffer(codeTarget)
      for (const tx of [codeTex, specTex, waveTex, typeTex]) gl.deleteTexture(tx)
      for (const p of [scene?.p, post?.p]) if (p) gl.deleteProgram(p)
    },
  }
}
