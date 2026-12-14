#!/usr/bin/env node
// SPDX-License-Identifier: AGPL-3.0-or-later
// Render a song to WAV through the real 128.computer engine and report how it
// measures: loudness (ITU BS.1770 / EBU R128), peaks, and how hard the master
// limiter had to work, for the whole song and per section.
//
//   pnpm render <slug> [--from 17] [--to 48] [--tracks kick,bass] [--stems] [--balance] [--drums] [--out file.wav] [--json]
//
// Bars are 1-based and inclusive. Uses the dev server on :3128 if running,
// otherwise starts one. Renders in your installed Chrome.
import {chromium} from 'playwright-core'
import {spawn} from 'node:child_process'
import fs from 'node:fs'
import path from 'node:path'
import {fileURLToPath} from 'node:url'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const args = process.argv.slice(2)
const flag = (name, fallback) => {
  const i = args.indexOf('--' + name)
  if (i < 0) return fallback
  const v = args[i + 1]
  return v == null || v.startsWith('--') ? true : v
}
const slug = args.find(a => !a.startsWith('--') && !args[args.indexOf(a) - 1]?.match(/^--(from|to|tracks|out|url)$/))
if (!slug || flag('help')) {
  console.log('Usage: pnpm render <slug> [--from BAR] [--to BAR] [--tracks a,b] [--stems] [--balance] [--drums] [--out file.wav] [--json]')
  process.exit(slug ? 0 : 1)
}
if (!fs.existsSync(path.join(root, 'songs', slug + '.js'))) {
  console.error(`No song at songs/${slug}.js`)
  process.exit(1)
}

async function up(url) {
  try { return (await fetch(url + '/render', {signal: AbortSignal.timeout(4000)})).ok } catch { return false }
}
let base = flag('url', 'http://localhost:' + (process.env.PORT || 3128))
let server = null
if (!(await up(base))) {
  base = 'http://localhost:3130'
  if (!(await up(base))) {
    process.stderr.write('Starting a dev server on :3130… ')
    const t = Date.now()
    // Own process group, so cleanup also stops the workers next dev forks.
    server = spawn(path.join(root, 'node_modules/.bin/next'), ['dev', '--webpack', '-H', '127.0.0.1', '-p', '3130'], {cwd: root, stdio: 'ignore', detached: true, env: {...process.env, NEXT_DIST_DIR: '.next-render'}})
    for (let i = 0; i < 120 && !(await up(base)); i++) await new Promise(r => setTimeout(r, 1000))
    process.stderr.write(`ok (${Math.round((Date.now() - t) / 1000)}s)\n`)
  }
}
let cleaned = false
const cleanup = () => {
  if (cleaned || !server) return
  cleaned = true
  try { process.kill(-server.pid, 'SIGTERM') } catch { server.kill() }
}
process.on('exit', cleanup)
for (const sig of ['SIGINT', 'SIGTERM', 'SIGHUP']) process.on(sig, () => { cleanup(); process.exit(130) })

const executablePath = ['/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', '/usr/bin/google-chrome', '/usr/bin/chromium'].find(p => fs.existsSync(p))
const browser = await chromium.launch({
  headless: true, executablePath, channel: executablePath ? undefined : 'chrome',
  args: ['--autoplay-policy=no-user-gesture-required', '--disable-background-timer-throttling', '--disable-renderer-backgrounding'],
})
const page = await browser.newPage()
const warnings = []
page.on('console', m => {
  const t = m.text()
  if (!/Failed to load resource/.test(t) && /\[render\]|error|failed|not found/i.test(t) && !/Deprecation|code updated|loaded 🌀/.test(t)) warnings.push(t.replace(/%c|background-color[^;]*;?|color:[^;]*;?|border-radius:[^;]*;?/g, '').trim())
})
page.on('pageerror', e => warnings.push(e.message))
page.on('response', r => { if (r.status() >= 400) warnings.push(`Missing (${r.status()}): ${decodeURIComponent(r.url())}`) })
// Hot reload would destroy a render in progress. The HMR socket passes
// through while the page boots, then server messages are dropped.
let hmrQuiet = false
await page.routeWebSocket(/\/_next\/(webpack-)?hmr/, ws => {
  const server = ws.connectToServer()
  server.onMessage(m => { if (!hmrQuiet) ws.send(m) })
  server.onClose(() => {})
})

// exposeFunction binds once per page, so every pass shares one PCM sink.
let pcmChunks = [], progressLabel = ''
await page.exposeFunction('__pcm', b64 => { pcmChunks.push(Buffer.from(b64, 'base64')) })
await page.exposeFunction('__progress', (done, total) => {
  if (!flag('json')) process.stderr.write(`\r  rendering ${progressLabel}${Math.round(done / total * 100)}%   `)
})
let navigations = 0
page.on('framenavigated', f => { if (f === page.mainFrame()) navigations++ })

async function load() {
  const t = Date.now()
  hmrQuiet = false
  await page.goto(base + '/render')
  await page.waitForFunction(() => window.__renderReady, null, {timeout: 120000})
  hmrQuiet = true
  return Date.now() - t
}
const loadMs = await load()
if (!flag('json')) process.stderr.write(`Render page ready in ${(loadMs / 1000).toFixed(1)}s\n`)

const songCode = fs.readFileSync(path.join(root, 'songs', slug + '.js'), 'utf8')

async function renderOne({tracks, out, pcm = true, label = ''}) {
  const opts = {slug, code: songCode, checkDrums: !label, from: Math.max(0, Number(flag('from', 1)) - 1), to: flag('to') ? Number(flag('to')) : undefined, tracks, pcm}
  progressLabel = label
  // A reloaded page restarts the render: tails and limiter state can't be spliced.
  for (let attempt = 1; ; attempt++) {
    pcmChunks = []
    const before = navigations
    const t0 = Date.now()
    try {
      const result = await page.evaluate(o => window.render128(o), opts)
      if (!flag('json')) process.stderr.write('\r')
      result.seconds = (Date.now() - t0) / 1000
      if (!pcm) return {result, samples: null}
      const buf = Buffer.concat(pcmChunks)
      pcmChunks = []
      const samples = new Float32Array(buf.buffer, buf.byteOffset, buf.length / 4)
      fs.mkdirSync(path.dirname(out), {recursive: true})
      fs.writeFileSync(out, wav(samples, result.sampleRate))
      return {result, samples}
    } catch (e) {
      const reloaded = navigations > before || /Execution context was destroyed|Target closed|navigat/i.test(e.message)
      if (!reloaded || attempt >= 3) throw e
      process.stderr.write(`\r  render page reloaded (${e.message.split('\n')[0]}); starting over\n`)
      warnings.push(`Render page reloaded mid-render; restarted (attempt ${attempt + 1}).`)
      await load()
    }
  }
}

const outDefault = path.join(root, 'renders', slug + '.wav')
const tracksArg = flag('tracks') ? String(flag('tracks')).split(',').map(s => s.trim()) : undefined
const main = await renderOne({tracks: tracksArg, out: path.resolve(flag('out', outDefault))})
const report = analyse(main.result, main.samples)
report.file = path.relative(process.cwd(), path.resolve(flag('out', outDefault)))
report.warnings = [...new Set(warnings)].slice(0, 20)

if (flag('stems') || flag('balance')) {
  const mainWarnings = warnings.length
  const t0 = Date.now(), solos = []
  if (flag('stems')) report.stems = []
  const ids = main.result.tracks
  for (const [i, id] of ids.entries()) {
    const out = path.join(root, 'renders', slug, id + '.wav')
    const {result, samples} = await renderOne({tracks: [id], out, pcm: !!flag('stems'), label: `${id} (${i + 1}/${ids.length}) `})
    solos.push({track: id, result})
    if (flag('stems')) {
      const a = analyse(result, samples)
      report.stems.push({track: id, file: path.relative(process.cwd(), out), lufs: a.lufs, peakDb: a.peakDb, preLimiterPeakDb: a.preLimiterPeakDb})
    }
  }
  if (flag('balance')) report.balance = balance(main.result, solos, (Date.now() - t0) / 1000)
  const solo = warnings.splice(mainWarnings).filter(w => !/duck target orbit/.test(w))
  report.warnings = [...new Set([...warnings, ...solo])].slice(0, 20)
}

await browser.close()
fs.writeFileSync(path.join(path.dirname(path.resolve(flag('out', outDefault))), slug + '.json'), JSON.stringify(report, null, 2))
if (flag('json')) console.log(JSON.stringify(report, null, 2))
else print(report)
cleanup()
process.exit(0)

function db(x) { return x > 0 ? 20 * Math.log10(x) : -Infinity }
function fmt(x, d = 1) { return Number.isFinite(x) ? x.toFixed(d) : '-inf' }

// K-weighting filter (BS.1770) coefficients for any sample rate.
function kWeight(fs) {
  let K = Math.tan(Math.PI * 1681.974450955533 / fs), Q = .7071752369554196
  const Vh = 10 ** (3.999843853973347 / 20), Vb = Vh ** .4996667741545416
  let a0 = 1 + K / Q + K * K
  const shelf = {b: [(Vh + Vb * K / Q + K * K) / a0, 2 * (K * K - Vh) / a0, (Vh - Vb * K / Q + K * K) / a0], a: [2 * (K * K - 1) / a0, (1 - K / Q + K * K) / a0]}
  K = Math.tan(Math.PI * 38.13547087602444 / fs); Q = .5003270373238773
  a0 = 1 + K / Q + K * K
  const hp = {b: [1, -2, 1], a: [2 * (K * K - 1) / a0, (1 - K / Q + K * K) / a0]}
  return [shelf, hp]
}
function filter(x, {b, a}) {
  const y = new Float32Array(x.length)
  let x1 = 0, x2 = 0, y1 = 0, y2 = 0
  for (let i = 0; i < x.length; i++) {
    const v = b[0] * x[i] + b[1] * x1 + b[2] * x2 - a[0] * y1 - a[1] * y2
    x2 = x1; x1 = x[i]; y2 = y1; y1 = v; y[i] = v
  }
  return y
}
// Mean square per 100 ms step of the K-weighted signal (both channels summed).
function steps(samples, fs) {
  const n = samples.length / 2
  let L = new Float32Array(n), R = new Float32Array(n)
  for (let i = 0; i < n; i++) { L[i] = samples[2 * i]; R[i] = samples[2 * i + 1] }
  for (const f of kWeight(fs)) { L = filter(L, f); R = filter(R, f) }
  const hop = Math.round(fs / 10), out = []
  for (let i = 0; i + hop <= n; i += hop) {
    let s = 0
    for (let k = i; k < i + hop; k++) s += L[k] * L[k] + R[k] * R[k]
    out.push(s / hop)
  }
  return out
}
function loud(ms) { return -0.691 + 10 * Math.log10(ms) }
function integrated(st, a = 0, b = st.length) {
  const blocks = []
  for (let i = a; i + 4 <= b; i++) blocks.push((st[i] + st[i + 1] + st[i + 2] + st[i + 3]) / 4)
  const abs = blocks.filter(m => loud(m) > -70)
  if (!abs.length) return -Infinity
  const rel = loud(abs.reduce((x, y) => x + y, 0) / abs.length) - 10
  const gated = abs.filter(m => loud(m) > rel)
  return gated.length ? loud(gated.reduce((x, y) => x + y, 0) / gated.length) : -Infinity
}
function shortTermMax(st, a = 0, b = st.length) {
  let max = -Infinity
  for (let i = a; i + 30 <= b; i++) {
    let s = 0
    for (let k = i; k < i + 30; k++) s += st[k]
    max = Math.max(max, loud(s / 30))
  }
  return max
}

function analyse(r, samples) {
  const fs = r.sampleRate, st = steps(samples, fs)
  const secPerBar = 1 / r.cps
  let peak = 0
  for (let i = 0; i < samples.length; i++) { const a = Math.abs(samples[i]); if (a > peak) peak = a }
  // r.pre has one meter reading per bar from the start of the render, then the tail.
  const barsPre = r.pre.slice(0, r.to - r.from).map((p, i) => ({...p, bar: p.bar ?? r.from + i + 1}))
  const prePeak = Math.max(0, ...barsPre.map(p => p.peak))
  const top = loudest(barsPre)
  const sections = r.sections
    .map((s, i) => ({name: s.name, from: s.bar, to: r.sections[i + 1]?.bar ?? r.to}))
    .filter(s => s.to > r.from && s.from < r.to)
    .map(s => {
      const a = Math.max(s.from, r.from) - r.from, b = Math.min(s.to, r.to) - r.from
      const i0 = Math.floor(a * secPerBar * 10), i1 = Math.floor(b * secPerBar * 10)
      let sp = 0
      for (let i = Math.floor(a * secPerBar * fs) * 2; i < Math.min(samples.length, Math.floor(b * secPerBar * fs) * 2); i++) sp = Math.max(sp, Math.abs(samples[i]))
      const pre = barsPre.slice(a, b)
      const pp = Math.max(0, ...pre.map(p => p.peak))
      const lb = loudest(pre)
      return {
        section: s.name, bars: `${Math.max(s.from, r.from) + 1}-${Math.min(s.to, r.to)}`,
        lufs: +fmt(integrated(st, i0, i1)), shortTermMax: +fmt(shortTermMax(st, i0, i1)),
        peakDb: +fmt(db(sp)), preLimiterPeakDb: +fmt(db(pp)),
        ...(r.preSteps ? {preLimiterLufs: +fmt(integrated(r.preSteps, i0, i1))} : {}),
        limiterDb: +fmt(Math.max(0, db(pp) - db(sp))), clippedBars: pre.filter(p => p.over > 0).length,
        peakBar: lb?.bar ?? null, peakBarDb: lb ? +fmt(db(lb.peak)) : null,
        clippedBarNumbers: pre.filter(p => p.over > 0).map(p => p.bar),
      }
    })
  const lufs = integrated(st)
  const notes = []
  if (prePeak > 1) notes.push(`The mix peaks at ${fmt(db(prePeak))} dBFS before the limiter (bar ${top.bar}), which pulls up to ${fmt(Math.max(0, db(prePeak) - db(peak)))} dB. Lower track gains (or .postgain) until pre-limiter peaks sit around -1 dBFS.`)
  if (lufs > -7) notes.push(`Integrated loudness ${fmt(lufs)} LUFS is very loud; the limiter will flatten transients. Club EDM usually sits -9 to -7, streaming masters near -14.`)
  if (lufs < -16) notes.push(`Integrated loudness ${fmt(lufs)} LUFS is quiet next to other EDM; raise gains or check for muted tracks.`)
  for (const s of sections) if (s.clippedBars > 0) notes.push(`${s.section}: ${s.clippedBars} bar(s) over full scale before the limiter (${s.clippedBars === 1 ? 'bar' : 'bars'} ${ranges(s.clippedBarNumbers)}); loudest ${fmt(s.peakBarDb)} dBFS at bar ${s.peakBar}. Audition with --from ${s.peakBar} --to ${s.peakBar}.`)
  return {
    title: r.title, slug, bpm: r.bpm, bars: `${r.from + 1}-${r.to}`, duration: +(r.frames / fs).toFixed(1),
    renderSeconds: r.seconds, speed: +((r.frames / fs) / r.seconds).toFixed(1), haps: r.haps,
    lufs: +fmt(lufs), shortTermMax: +fmt(shortTermMax(st)), peakDb: +fmt(db(peak)), preLimiterPeakDb: +fmt(db(prePeak)),
    ...(r.preSteps ? {preLimiterLufs: +fmt(integrated(r.preSteps, 0, Math.floor((r.to - r.from) * secPerBar * 10)))} : {}),
    peakBar: top?.bar ?? null, clippedBarNumbers: barsPre.filter(p => p.over > 0).map(p => p.bar),
    targets: {lufs: '-10 to -8 (club EDM)', preLimiterPeakDb: '≤ -1'},
    sections, notes, tracks: r.tracks, drums: r.drums,
  }
}

function sectionRanges(r) {
  return r.sections
    .map((s, i) => ({name: s.name, from: s.bar, to: r.sections[i + 1]?.bar ?? r.to}))
    .filter(s => s.to > r.from && s.from < r.to)
    .map(s => ({name: s.name, a: Math.max(s.from, r.from) - r.from, b: Math.min(s.to, r.to) - r.from, bars: `${Math.max(s.from, r.from) + 1}-${Math.min(s.to, r.to)}`}))
}
function median(xs) {
  const v = [...xs].sort((x, y) => x - y), m = v.length >> 1
  return v.length % 2 ? v[m] : (v[m - 1] + v[m]) / 2
}

// Measured before the limiter, so a loud track isn't flattened by it.
function balance(mix, solos, seconds) {
  const BAL = {dominantLu: 6, dominantShare: .5, inaudibleLu: 25, minTracks: 3}
  const secPerBar = 1 / mix.cps
  const measure = (r, a, b) => {
    const i0 = Math.floor(a * secPerBar * 10), i1 = Math.floor(b * secPerBar * 10)
    const st = r.preSteps.slice(i0, i1), bars = r.pre.slice(a, b)
    return {
      lufs: integrated(r.preSteps, i0, i1), shortTermMax: shortTermMax(r.preSteps, i0, i1),
      peak: Math.max(0, ...bars.map(p => p.peak)), onsets: bars.reduce((n, p) => n + (p.onsets ?? 0), 0),
      energy: st.reduce((x, y) => x + y, 0) / Math.max(1, st.length),
    }
  }
  const ranges = [{name: 'Whole', a: 0, b: mix.to - mix.from, bars: `${mix.from + 1}-${mix.to}`}, ...sectionRanges(mix)]
  const flags = []
  const out = ranges.map(({name, a, b, bars}) => {
    const mixLufs = integrated(mix.preSteps, Math.floor(a * secPerBar * 10), Math.floor(b * secPerBar * 10))
    const rows = solos.map(({track, result}) => ({track, ...measure(result, a, b)}))
    const total = rows.reduce((x, t) => x + t.energy, 0)
    const audible = rows.filter(t => t.onsets > 0 && Number.isFinite(t.lufs))
    const med = audible.length ? median(audible.map(t => t.lufs)) : -Infinity
    const sectionFlags = []
    const where = name === 'Whole' ? 'across the render' : `in ${name}`
    for (const t of rows) {
      t.share = total > 0 ? t.energy / total : 0
      t.vsMedian = audible.includes(t) ? t.lufs - med : -Infinity
    }
    const byEnergy = audible.slice().sort((x, y) => y.energy - x.energy)
    const [top, next] = byEnergy
    if (audible.length >= BAL.minTracks && top.energy > 0) {
      const gap = 10 * Math.log10(top.energy / next.energy)
      if (gap >= BAL.dominantLu || top.share > BAL.dominantShare) sectionFlags.push({track: top.track, type: 'dominant',
        text: `${top.track} ${where}: ${Math.round(top.share * 100)}% of the energy of ${audible.length} playing tracks, ${fmt(gap)} LU above the next (${next.track}), ${fmt(top.vsMedian)} LU above the median`})
    }
    for (const t of rows) {
      if (t.onsets > 0 && (!Number.isFinite(t.lufs) || t.lufs < mixLufs - BAL.inaudibleLu)) {
        sectionFlags.push({track: t.track, type: 'inaudible', text: Number.isFinite(t.lufs)
          ? `${t.track} ${where}: plays ${t.onsets} notes but measures ${fmt(t.lufs)} LUFS, ${fmt(mixLufs - t.lufs)} LU below the mix`
          : `${t.track} ${where}: plays ${t.onsets} notes but is silent`})
      }
    }
    if (name !== 'Whole' || ranges.length > 2) flags.push(...sectionFlags.map(f => ({section: name, ...f})))
    return {
      section: name, bars, mixLufs: +fmt(mixLufs), medianLufs: +fmt(med), playing: audible.length,
      tracks: rows.map(t => ({track: t.track, notes: t.onsets, lufs: +fmt(t.lufs), shortTermMax: +fmt(t.shortTermMax), preLimiterPeakDb: +fmt(db(t.peak)), share: +(t.share * 100).toFixed(1), vsMedian: +fmt(t.vsMedian),
        ...(sectionFlags.some(f => f.track === t.track) ? {flags: sectionFlags.filter(f => f.track === t.track).map(f => f.type)} : {})})),
    }
  })
  return {
    seconds: +seconds.toFixed(1), measuredBefore: 'limiter',
    thresholds: {dominant: `loudest track by energy is >= ${BAL.dominantLu} LU above the next, or holds > ${BAL.dominantShare * 100}% of the energy (needs ${BAL.minTracks}+ playing)`, inaudible: `plays notes but > ${BAL.inaudibleLu} LU below the mix`},
    whole: out[0], sections: out.slice(1), flags,
  }
}

function loudest(bars) {
  let best = null
  for (const p of bars) if (!best || p.peak > best.peak) best = p
  return best
}
// [3, 4, 5, 9] → "3-5, 9"
function ranges(nums) {
  const out = []
  for (let i = 0; i < nums.length; i++) {
    let j = i
    while (j + 1 < nums.length && nums[j + 1] === nums[j] + 1) j++
    out.push(j > i ? `${nums[i]}-${nums[j]}` : `${nums[i]}`)
    i = j
  }
  return out.join(', ')
}

function print(r) {
  console.log(`\n${r.title}  ·  ${r.bpm} BPM  ·  bars ${r.bars}  ·  ${r.duration}s  (rendered in ${r.renderSeconds.toFixed(0)}s, ${r.speed}x)`)
  console.log(`${r.file}\n`)
  console.log(`Loudness ${fmt(r.lufs)} LUFS integrated, ${fmt(r.shortTermMax)} short-term max`)
  console.log(`Peak     ${fmt(r.peakDb)} dBFS out, ${fmt(r.preLimiterPeakDb)} dBFS before the limiter${r.peakBar ? ` (bar ${r.peakBar})` : ''}\n`)
  const rows = [['Section', 'Bars', 'LUFS', 'ST max', 'Peak', 'Pre-limit', 'at bar', 'Limiter', 'Clipped bars'],
    ...r.sections.map(s => [s.section, s.bars, fmt(s.lufs), fmt(s.shortTermMax), fmt(s.peakDb), fmt(s.preLimiterPeakDb), s.peakBar ?? '', s.limiterDb ? '-' + fmt(s.limiterDb) + ' dB' : '', ranges(s.clippedBarNumbers)])]
  const w = rows[0].map((_, i) => Math.max(...rows.map(row => String(row[i]).length)))
  for (const row of rows) console.log('  ' + row.map((c, i) => String(c).padEnd(w[i])).join('  '))
  if (r.stems) {
    console.log('\nStems')
    for (const s of r.stems) console.log(`  ${s.track.padEnd(14)} ${fmt(s.lufs).padStart(6)} LUFS  peak ${fmt(s.peakDb)} dBFS  ${s.file}`)
  }
  if (r.balance) {
    const b = r.balance, cols = [b.whole, ...b.sections]
    console.log(`\nBalance  (pre-limiter LUFS and share of track energy; ! = flagged; ${b.seconds.toFixed(0)}s)`)
    const rows = [['Track', ...cols.map(c => c.section)], ['mix', ...cols.map(c => fmt(c.mixLufs))],
      ...b.whole.tracks.map(({track}) => [track, ...cols.map(c => {
        const t = c.tracks.find(x => x.track === track)
        if (!t.notes) return '·'
        return `${fmt(t.lufs)} ${Math.round(t.share)}%${t.flags ? '!' : ''}`
      })])]
    const w = rows[0].map((_, i) => Math.max(...rows.map(row => String(row[i]).length)))
    for (const row of rows) console.log('  ' + row.map((c, i) => String(c).padEnd(w[i])).join('  '))
    if (b.flags.length) console.log(b.flags.map(f => '  ! ' + f.text).join('\n'))
  }
  if (flag('drums')) {
    console.log('\nDrummer  ·  scheduled notes and visual cues')
    const visible = r.drums.tracks.filter(t => tracksArg || t.tagged || t.inferred || t.extraSteps || t.rollHits || r.drums.flags.some(f => f.track === t.track))
    if (!visible.length) console.log('  No drum cues recognized. Inspect expected drum tracks with --tracks.')
    for (const t of visible) {
      const roll = t.rollHits ? ` · ${t.rollHits} roll hits (longest ${t.longestRoll} at bar ${t.rollBar})` : ''
      console.log(`  ${t.track.padEnd(14)} ${t.notes} notes · ${t.tagged} tagged · ${t.inferred} inferred · ${t.extraSteps} extra strokes${roll}`)
    }
  }
  for (const f of r.drums.flags) {
    console.log(`  ! Drummer · ${f.track} (${f.sound || 'unnamed'}) · bar ${f.bar} · ${f.count}×  ${f.message}`)
  }
  if (r.notes.length) console.log('\n' + r.notes.map(n => '• ' + n).join('\n'))
  if (r.warnings.length) console.log('\nWarnings\n' + r.warnings.map(n => '  ' + n).join('\n'))
  console.log()
}

function wav(samples, rate) {
  const data = Buffer.from(samples.buffer, samples.byteOffset, samples.byteLength)
  const h = Buffer.alloc(44)
  h.write('RIFF', 0); h.writeUInt32LE(36 + data.length, 4); h.write('WAVE', 8)
  h.write('fmt ', 12); h.writeUInt32LE(16, 16); h.writeUInt16LE(3, 20); h.writeUInt16LE(2, 22)
  h.writeUInt32LE(rate, 24); h.writeUInt32LE(rate * 8, 28); h.writeUInt16LE(8, 32); h.writeUInt16LE(32, 34)
  h.write('data', 36); h.writeUInt32LE(data.length, 40)
  return Buffer.concat([h, data])
}
