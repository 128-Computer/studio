'use client'
// A set poster generated from a song's code: the title shouted, the tracks
// billed as the lineup (busiest first), the arrangement as the artwork and
// the sections as set times. Two colours, no gradients.
import {useEffect, useRef, useState} from 'react'
import * as engine from '../../lib/audio/engine'
import {parseMeta, splitTracks, titleCase, formatTime} from '../../lib/song/parse'
import {PAIRS, pairFor, drawMark, display, mono} from '../../lib/brand'

const W = 1080, H = 1350, M = 54, SCALE = 2

// Bars each track sounds in, with onsets per bar.
function activity(meta) {
  const rows = []
  for (const id of engine.trackIds()) {
    const p = engine.getTrackPattern(id)
    if (!p) continue
    const bars = new Float32Array(meta.bars)
    try {
      for (let a = 0; a < meta.bars; a += 16) {
        for (const h of p.queryArc(a, Math.min(meta.bars, a + 16))) {
          if (!h.hasOnset?.()) continue
          const b = Math.floor(+h.whole.begin)
          if (b >= 0 && b < meta.bars) bars[b]++
        }
      }
    } catch {}
    rows.push({id, bars, total: bars.reduce((x, y) => x + (y > 0 ? 1 : 0), 0)})
  }
  return rows
}

// Wrap words into lines no wider than max.
function wrap(g, words, max, sep = ' ') {
  const lines = []
  let line = ''
  for (const w of words) {
    const next = line ? line + sep + w : w
    if (line && g.measureText(next).width > max) { lines.push(line); line = w } else line = next
  }
  if (line) lines.push(line)
  return lines
}

function draw(g, {meta, rows, names, pair, number, total, slug, shared}) {
  const {ground, ink} = pair
  const inner = W - 2 * M
  g.setTransform(SCALE, 0, 0, SCALE, 0, 0)
  g.fillStyle = ground
  g.fillRect(0, 0, W, H)
  g.fillStyle = ink
  g.strokeStyle = ink
  g.textBaseline = 'alphabetic'
  const rule = (y, w = 2) => { g.fillRect(M, y - w / 2, inner, w) }
  const text = (s, x, y, font, align = 'left') => { g.font = font; g.textAlign = align; g.fillText(s, x, y) }

  // Header: wordmark and the night's number.
  let y = M
  text('128.COMPUTER', M, y + 40, display(44))
  text(`№ ${String(number).padStart(2, '0')} / ${String(total).padStart(2, '0')}`, W - M, y + 36, mono(16), 'right')
  y += 58; rule(y, 3)

  // Measurements, ruled into cells.
  const length = formatTime(meta.bars * 240 / meta.bpm)
  const cells = [`${meta.bpm} BPM`, (meta.key || '—').toUpperCase(), `${meta.bars} BARS`, length]
  const cw = inner / cells.length
  cells.forEach((c, i) => {
    text(c, M + i * cw + (i ? 14 : 0), y + 31, mono(16))
    if (i) g.fillRect(M + i * cw, y, 1.5, 46)
  })
  y += 46; rule(y, 1.5)
  text((meta.genre || 'Strudel').toUpperCase(), M, y + 28, mono(14))
  text('WRITTEN IN CODE', W - M, y + 28, mono(14), 'right')
  const titleTop = y + 46

  // Bottom up: footer, set times, arrangement, lineup. The title gets the rest.
  let b = H - M
  drawMark(g, M, b - 12, 176, ink)
  text(`COMPOSED BY ${(meta.by || 'an agent').toUpperCase()}`, M + 200, b - 1, mono(13))
  text(shared ? "128.COMPUTER" : `128.COMPUTER/P/${slug.toUpperCase()}`, W - M, b - 1, mono(13), 'right')
  b -= 30; rule(b, 3)

  const secs = meta.sections
  const per = Math.ceil(secs.length / 2), rowH = 34
  b -= per * rowH
  const timesTop = b
  secs.forEach((s, i) => {
    const col = i < per ? 0 : 1, r = i % per
    const x = M + col * (inner / 2 + 12), ry = timesTop + r * rowH
    text(formatTime(s.bar * 240 / meta.bpm).padStart(5, '0'), x, ry + 24, mono(14))
    g.font = display(25)
    let name = s.name.toUpperCase()
    const max = inner / 2 - 100
    while (g.measureText(name).width > max && name.length > 3) name = name.slice(0, -2) + '…'
    text(name, x + 76, ry + 25, display(25))
    g.fillRect(x, ry + rowH - 1, inner / 2 - 12, 1)
  })
  b -= 30
  text('SET TIMES', M, b + 18, mono(13))
  text(`${secs.length} SECTIONS`, W - M, b + 18, mono(13), 'right')
  b -= 14

  // The arrangement: every track, every bar.
  const n = Math.max(1, rows.length)
  const cell = inner / meta.bars
  const rh = Math.max(4, Math.min(11, 230 / n))
  const gridH = rh * n
  b -= gridH
  const gridTop = b
  rows.forEach((row, r) => {
    const peak = Math.max(1, ...row.bars)
    for (let k = 0; k < meta.bars; k++) {
      const v = row.bars[k]
      if (!v) continue
      g.globalAlpha = .28 + .72 * Math.min(1, v / peak)
      g.fillRect(M + k * cell, gridTop + r * rh, Math.max(1, cell - (cell > 3 ? 1 : 0)), rh - 1.5)
    }
  })
  g.globalAlpha = 1
  for (const s of secs) if (s.bar > 0) g.fillRect(M + s.bar * cell - .75, gridTop - 6, 1.5, gridH + 6)
  b -= 34
  text('ARRANGEMENT', M, b + 20, mono(13))
  text(`${rows.length} TRACKS × ${meta.bars} BARS`, W - M, b + 20, mono(13), 'right')
  b -= 8; rule(b, 1.5)

  // Lineup: busiest tracks headline, the rest underneath.
  const billed = [...rows].sort((p, q) => q.total - p.total).map(r => (names[r.id] ?? titleCase(r.id)).toUpperCase())
  const head = billed.slice(0, 3), rest = billed.slice(3)
  let hs = 86, rs = 38, headLines, restLines
  for (;;) {
    g.font = display(hs); headLines = wrap(g, head, inner, ' / ')
    g.font = display(rs); restLines = wrap(g, rest, inner, ' / ')
    if ((headLines.length <= 2 && restLines.length <= 3) || hs < 30) break
    hs -= 3; rs -= 1.5
  }
  const lineupH = 38 + headLines.length * hs * .9 + restLines.length * rs * 1.02 + 22
  b -= lineupH
  let ly = b + 26
  text('LINEUP', M, ly - 6, mono(13))
  ly += 6
  for (const l of headLines) { ly += hs * .9; text(l, M, ly, display(hs)) }
  ly += 6
  for (const l of restLines) { ly += rs * 1.02; text(l, M, ly, display(rs)) }
  b -= 18; rule(b, 3)

  // Title: as big as fits between the measurements and the lineup.
  const words = meta.title.toUpperCase().split(/\s+/)
  const room = b - titleTop - 18
  let size = 420, lines
  for (; size > 40; size -= 6) {
    g.font = display(size)
    lines = wrap(g, words, inner)
    if (lines.every(l => g.measureText(l).width <= inner) && lines.length * size * .84 <= room) break
  }
  // Sit the title on the rule above the lineup; any spare room goes above it.
  let ty = b - 18 - (lines.length - 1) * size * .84 - size * .06
  for (const l of lines) { text(l, M - size * .02, ty, display(size)); ty += size * .84 }
}

export default function Poster({slug, code, number, total, back = `/p/${slug}`, shared = false}) {
  const canvas = useRef(null)
  const [data, setData] = useState(null)
  const [shift, setShift] = useState(0)
  const [error, setError] = useState('')
  const pair = pairFor({slug, cover: parseMeta(code, slug).cover}, shift)

  useEffect(() => {
    let off = false
    const meta = parseMeta(code, slug)
    const names = Object.fromEntries(splitTracks(code).map(t => [t.id, t.name]))
    document.fonts.ready
      .then(() => engine.load(code, {bars: meta.bars}))
      .then(() => { if (!off) setData({meta, rows: activity(meta), names}) })
      .catch(e => !off && setError(String(e.message ?? e)))
    return () => { off = true }
  }, [code, slug])

  useEffect(() => {
    if (!data) return
    const c = canvas.current
    c.width = W * SCALE; c.height = H * SCALE
    draw(c.getContext('2d'), {...data, pair, number, total, slug, shared})
  }, [data, pair, number, total, slug, shared])

  useEffect(() => {
    const k = e => {
      if (e.metaKey || e.ctrlKey || e.altKey) return
      if (e.key === 'ArrowRight' || e.key === 'c') setShift(s => s + 1)
      else if (e.key === 'ArrowLeft') setShift(s => s - 1 + PAIRS.length)
      else if (e.key === 'd') save()
    }
    addEventListener('keydown', k)
    return () => removeEventListener('keydown', k)
  })

  function save() {
    canvas.current?.toBlob(b => {
      const a = document.createElement('a')
      a.href = URL.createObjectURL(b)
      a.download = `${slug}-128-poster.png`
      a.click()
      setTimeout(() => URL.revokeObjectURL(a.href), 1000)
    }, 'image/png')
  }

  return <div className="posterPage" style={{'--ground': pair.ground, '--ink': pair.ink}}>
    <div className="posterBar">
      <a className="cell" href={back} target={shared ? '_blank' : '_self'} rel="noopener"  title="Back to the song">← Song</a>
      <span className="cell grow">{data?.meta.title ?? slug} · Poster</span>
      <button className="cell" onClick={() => setShift(s => s - 1 + PAIRS.length)} title="Previous colours (←)">←</button>
      <span className="cell swatch" title={`Colours: ${pair.id}`}><i/>{pair.id}</span>
      <button className="cell" onClick={() => setShift(s => s + 1)} title="Next colours (→)">→</button>
      <button className="cell" onClick={save} disabled={!data} title="Download PNG (D)">Download PNG</button>
    </div>
    <div className="posterStage">
      {error ? <p className="posterError">{error}</p> : <canvas ref={canvas} aria-label={`Poster for ${slug}`} style={{aspectRatio: `${W} / ${H}`, opacity: data ? 1 : 0}}/>}
    </div>
  </div>
}

