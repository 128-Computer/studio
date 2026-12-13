'use client'
// SPDX-License-Identifier: GPL-3.0-or-later
import {useCallback, useEffect, useRef, useState} from 'react'
import {usePathname} from 'next/navigation'
import {Sticker} from '../stickers/Stickers'
import s from './NotFound.module.css'

const TITLE = '404 · Track not found · 128.computer'
const BPM = 128
const SIXTEENTH = 60 / BPM / 4
const LOOKAHEAD = 0.12
const ROWS = [
  {id: 'kick', label: 'KICK', sound: 'bd', start: '1000100010001000'},
  {id: 'hat', label: 'HAT', sound: 'hh', start: '0010001000100010'},
]
const fresh = () => Object.fromEntries(ROWS.map(r => [r.id, [...r.start].map(c => c === '1')]))

function kick(ctx, out, t) {
  const o = ctx.createOscillator(), g = ctx.createGain()
  o.type = 'sine'
  o.frequency.setValueAtTime(150, t)
  o.frequency.exponentialRampToValueAtTime(45, t + 0.12)
  g.gain.setValueAtTime(0.0001, t)
  g.gain.exponentialRampToValueAtTime(0.9, t + 0.004)
  g.gain.exponentialRampToValueAtTime(0.0001, t + 0.32)
  o.connect(g).connect(out)
  o.start(t)
  o.stop(t + 0.34)
}

function hat(ctx, out, t, noise) {
  const src = ctx.createBufferSource(), hp = ctx.createBiquadFilter(), g = ctx.createGain()
  src.buffer = noise
  hp.type = 'highpass'
  hp.frequency.value = 7000
  g.gain.setValueAtTime(0.22, t)
  g.gain.exponentialRampToValueAtTime(0.0001, t + 0.05)
  src.connect(hp).connect(g).connect(out)
  src.start(t)
  src.stop(t + 0.06)
}

const mini = (steps, sound) => {
  const beats = []
  for (let i = 0; i < 16; i += 4) beats.push('[' + steps.slice(i, i + 4).map(on => on ? sound : '~').join(' ') + ']')
  return beats.join(' ')
}

export default function NotFound() {
  const path = usePathname() || '/'
  const [grid, setGrid] = useState(fresh)
  const [playing, setPlaying] = useState(false)
  const [step, setStep] = useState(-1)
  const gridRef = useRef(grid)
  gridRef.current = grid
  const audio = useRef(null)
  const bounce = useRef(null)

  const toggle = (row, i) => setGrid(g => ({...g, [row]: g[row].map((on, j) => j === i ? !on : on)}))

  const stop = useCallback(() => {
    const a = audio.current
    if (!a) return
    clearInterval(a.timer)
    cancelAnimationFrame(a.raf)
    a.timer = a.raf = 0
    a.queue = []
    a.master.gain.setTargetAtTime(0, a.ctx.currentTime, 0.01)
    setPlaying(false)
    setStep(-1)
  }, [])

  const start = useCallback(async () => {
    let a = audio.current
    if (!a) {
      const AC = window.AudioContext || (window as Window & {webkitAudioContext?: typeof AudioContext}).webkitAudioContext
      if (!AC) return
      const ctx = new AC()
      const master = ctx.createGain()
      master.connect(ctx.destination)
      const noise = ctx.createBuffer(1, Math.ceil(ctx.sampleRate * 0.1), ctx.sampleRate)
      const d = noise.getChannelData(0)
      for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1
      a = audio.current = {ctx, master, noise, queue: [], timer: 0, raf: 0}
    }
    const {ctx} = a
    if (ctx.state !== 'running') await ctx.resume()
    a.master.gain.cancelScheduledValues(ctx.currentTime)
    a.master.gain.setValueAtTime(0.6, ctx.currentTime)
    a.next = ctx.currentTime + 0.05
    a.index = 0
    a.queue = []
    const schedule = () => {
      while (a.next < ctx.currentTime + LOOKAHEAD) {
        const g = gridRef.current, i = a.index
        if (g.kick[i]) kick(ctx, a.master, a.next)
        if (g.hat[i]) hat(ctx, a.master, a.next, a.noise)
        a.queue.push({i, t: a.next})
        a.next += SIXTEENTH
        a.index = (i + 1) % 16
      }
    }
    const draw = () => {
      let last = null
      while (a.queue.length && a.queue[0].t <= ctx.currentTime) last = a.queue.shift()
      if (last) {
        setStep(last.i)
        if (gridRef.current.kick[last.i] && bounce.current && !matchMedia('(prefers-reduced-motion: reduce)').matches)
          bounce.current.animate([{scale: 1, rotate: '0deg'}, {scale: 1.12, rotate: '-4deg', offset: .25}, {scale: 1, rotate: '0deg'}], {duration: 200, easing: 'cubic-bezier(.3, .7, .2, 1)'})
      }
      a.raf = requestAnimationFrame(draw)
    }
    schedule()
    a.timer = setInterval(schedule, 25)
    a.raf = requestAnimationFrame(draw)
    setPlaying(true)
  }, [])

  useEffect(() => {
    const onKey = e => {
      if (e.code !== 'Space' || e.target.closest?.('button, a, input, textarea')) return
      e.preventDefault()
      audio.current?.timer ? stop() : start()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [start, stop])

  // notFound() routes keep their own metadata title, so set it here too.
  useEffect(() => { document.title = TITLE }, [])

  useEffect(() => () => {
    const a = audio.current
    if (!a) return
    clearInterval(a.timer)
    cancelAnimationFrame(a.raf)
    a.ctx.close()
  }, [])

  const hits = ROWS.reduce((n, r) => n + grid[r.id].filter(Boolean).length, 0)

  return <main className={s.page}>
    <div className={s.sheet}><div className={s.poster}>
      <nav className={s.bar}>
        <a className={s.cell} href="/">128.COMPUTER</a>
        <span className={`${s.cell} ${s.grow}`}>{playing ? 'NOW PLAYING: 404.JS' : 'NOW PLAYING: NOTHING'}</span>
        <span className={`${s.cell} ${s.wide}`}>ERR 404</span>
      </nav>

      <header className={s.hero}>
        <h1 className={s.big} aria-label="404 BPM, track not found">
          <span className={s.num}>404</span>
          <span className={s.side}>
            <span className={s.bpm}>BPM</span>
            <span className={s.sub}>TRACK<br/>NOT FOUND</span>
          </span>
        </h1>
        <span className={s.sticker} ref={bounce}><Sticker name="drummer" size={112} tilt={10}/></span>
      </header>

      <dl className={s.meta}>
        <div><dt>KEY</dt><dd>NOT FOUND</dd></div>
        <div><dt>BARS</dt><dd>0</dd></div>
        <div><dt>SECTION</dt><dd>SILENCE</dd></div>
        <div className={s.path}><dt>PATH</dt><dd>{path}</dd></div>
      </dl>

      <section className={s.seq} aria-label="Step sequencer">
        <div className={s.seqHead}>
          <span>THE SONG ISN&rsquo;T HERE. MAKE ONE WHILE YOU WAIT.</span>
          <span>{BPM} BPM · 1 BAR · {hits} HITS</span>
        </div>
        {ROWS.map(r => <div key={r.id} className={s.row}>
          <span className={s.label}>{r.label}</span>
          <div className={s.steps}>
            {grid[r.id].map((on, i) => <button key={i} type="button"
              className={`${s.step} ${on ? s.on : ''} ${i === step ? s.now : ''}`}
              aria-pressed={on} aria-label={`${r.label} step ${i + 1}`}
              onClick={() => toggle(r.id, i)}/>)}
          </div>
        </div>)}
        <div className={s.row}>
          <span className={s.label}/>
          <div className={`${s.steps} ${s.ruler}`} aria-hidden>
            {Array.from({length: 16}, (_, i) => <i key={i} className={i === step ? s.now : ''}>{i % 4 === 0 ? i / 4 + 1 : '·'}</i>)}
          </div>
        </div>
        <div className={s.controls}>
          <button type="button" className={s.play} onClick={playing ? stop : start} aria-pressed={playing}>
            {playing ? <svg width="12" height="12" viewBox="0 0 12 12" aria-hidden><rect x="1" y="1" width="10" height="10" fill="currentColor"/></svg>
              : <svg width="12" height="12" viewBox="0 0 12 12" aria-hidden><path d="M2 1 L11 6 L2 11 Z" fill="currentColor"/></svg>}
            {playing ? 'STOP' : 'PLAY'}
          </button>
          <button type="button" className={s.ghost} onClick={() => setGrid(fresh())}>RESET</button>
          <button type="button" className={s.ghost} onClick={() => setGrid(Object.fromEntries(ROWS.map(r => [r.id, Array(16).fill(false)])))}>CLEAR</button>
          <span className={s.hint}>SPACE TO PLAY</span>
        </div>
      </section>

      <pre className={s.code} aria-label="This beat as Strudel code"><code>
        <span className={s.dim}>{'// 404.js · this song does not exist (yet)'}</span>{'\n'}
        {'setcpm('}{BPM}{'/4)'}{'\n'}
        {ROWS.map(r => <span key={r.id}>{'$: s("'}{mini(grid[r.id], r.sound)}{'")'}{'\n'}</span>)}
      </code></pre>

      <footer className={s.links}>
        <a className={s.primary} href="/">← BACK TO THE LIBRARY</a>
        <a className={s.ghostLink} href="/about">ABOUT 128.COMPUTER</a>
      </footer>

      <p className={s.print}><span>NO SONG AT THIS ADDRESS</span><span>DOORS: NEVER · ENTRY: FREE</span><span>SIDE B: ALSO MISSING</span></p>
    </div></div>
  </main>
}
