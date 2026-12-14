// SPDX-License-Identifier: AGPL-3.0-or-later
// Online opt-in. Only run the exact reviewed official tunes. If a digest
// changes, inspect the new examples before updating the pin. No song files,
// device privileges, external outputs or listening profile are used.
import assert from 'node:assert/strict'
import {createHash} from 'node:crypto'
import {chromium} from 'playwright-core'
import {server, url} from './smoke-server.mjs'

const sources = {
  'workshop/first-sounds': '6385a801bdad297523b5a7a7b0b93879812ab3f6a2354c9f070e7cad872af01f',
  'workshop/first-notes': '9674ffcc23061c118c38b74021a21aed14086c4a953c26eaabb016cec71e4ba2',
  'workshop/first-effects': '8b1adc2d09df7255e65fa0d4640b0062490a2ee9e23f68fae271a8c9500f4ddb',
  'workshop/pattern-effects': '0fd797f5b21e74e4df105407110524b154b1196bd999637cf376653928826bc9',
  'recipes/recipes': '8d07ffaaa5c43fd960345702a4e4b4e35cd84ce23c267579d22fb7ced67eace1',
  'learn/mini-notation': '22ae21243a1cf34314432c67a0d27b103c68676d52418a3c837a5aa86f7638ce',
  'learn/lfo': 'ce2be134151d0321e9e17bf42cab58fde981a94630caf06bf412365d5f2c2977',
  'learn/tonal': 'fdb49221fb3cea9a685a00322c904c314f4f6cd0b3301e98706f4b0bda7bf62a',
  'learn/stepwise': '94ab21446a7352eccaf3b0a9d94f20a0dbc04639ecb9599a318b4a42d5dbc9ec',
  'learn/xen': 'd6e18672312e31565934ca280def3d9272f19fe7306813568cb2c80fe8a1e0c6',
  'understand/voicings': '920e69011bbec60327d81f268d3e86c700b76387e34c246e86c97f9ebc849050',
  'csound': 'f88b76c293059bfe12f2ebe45fdea1fef7d6a489a262e6e40dee2ff1d375bf1f',
  'devicemotion': '067f3ae4c8d4f26d46ee4cb27ef3aeb8ddd5bde83358fd03fbd577285e819e72',
  'effects': '300c31148ffbbb356bbb761fdbcb56b9f0f33511a5698bac4597e5a7352fd258',
  'hydra': '9c60eb64226f190d77178426c220d8f548d267cf3254b5a39f9652546c28f0a6',
  'input-devices': 'dbe1816bf72c96ea99db1318f5056b2204464c83153777ec081fc44b126c457f',
  'input-output': '0fa217144a768b3e96c65a14e6a74d9eda88fef409f9b769ad052e82d7b1dc74',
  'mondo-notation': 'e7f9970d58ad5053d740fd06b2fdba977a170762db86ee4348f0cecb33658a01',
  'samples': 'c964ac4a5e770a0ee115e0a686b79f7cac6a324428298390e8155ed47524a858',
  'synths': '704f8d17b2c87c33cfcc48ed333809728857f5bcebf381dab5285f9cde2e9d72',
  'visual-feedback': '584b698a841781ba33356dc755b05870ec1bb8d4c46930ec2e079ae65d6b2991',
}
function examples(html) {
  const rows = []
  for (const [, encoded] of html.matchAll(/ props="([^"]*)"/g)) {
    if (!encoded.includes('tune&quot;')) continue
    const p = JSON.parse(encoded.replaceAll('&quot;', '"').replaceAll('&#39;', "'")
      .replaceAll('&lt;', '<').replaceAll('&gt;', '>').replaceAll('&amp;', '&'))
    if (p.tune) rows.push(p.mondo?.[1] ? 'mondolang\x60' + p.tune[1] + '\x60' : p.tune[1])
  }
  return rows
}
const fingerprint = rows => createHash('sha256').update(JSON.stringify(rows)).digest('hex')

let browser
try {
  const pages = await Promise.all(Object.entries(sources).map(async ([slug, expected]) => {
    const response = await fetch('https://strudel.cc/' + (slug.includes('/') ? slug : 'learn/' + slug) + '/', {signal: AbortSignal.timeout(25000)})
    assert.ok(response.ok, slug)
    const tunes = examples(await response.text())
    assert.equal(fingerprint(tunes), expected, 'Review changed Strudel examples at ' + slug)
    return {slug, tunes}
  }))
  browser = await chromium.launch({channel:'chrome', args:['--mute-audio','--enable-unsafe-swiftshader']})
  const ctx = await browser.newContext({acceptDownloads:false})
  const p = await ctx.newPage()
  const errors = []
  p.on('pageerror', e => errors.push('Page: ' + e.message))
  await ctx.route('**/*', r => {
    const path = r.request().url()
    // The private localhost server and speech/sample generators in the
    // tutorial are fixtures. Exercise the real Strudel URL and map loaders.
    if (path.startsWith('http://localhost:5432/') || path.startsWith('https://shabda.ndre.gr/')) {
      const names = ['swoop','smash','bass','hihat','rimshot','the_drum','forever','magnifique']
      const samples = Object.fromEntries(names.map(n => [n,['rtFoot1.wav']]))
      return r.fulfill({json:{_base:url + '/packs/room-takes/', ...samples}, headers:{'access-control-allow-origin':'*'}})
    }
    if (r.request().method() !== 'GET') return r.abort()
    if (path.startsWith(url + '/') || /^https:\/\/(strudel\.b-cdn\.net|raw\.githubusercontent\.com|felixroos\.github\.io|cdn\.jsdelivr\.net)\//.test(path)) return r.continue()
    return r.abort()
  })
  await ctx.routeWebSocket(/.*/, socket => { errors.push('Unexpected socket'); socket.close() })
  await p.addInitScript(() => {
    localStorage.setItem('128.tourSeen','true')
    const deny = () => { window.unexpectedAccess = true; throw Error('Unexpected device access') }
    for (const key of ['requestMIDIAccess','getGamepads']) Object.defineProperty(navigator, key, {value:deny})
    if (navigator.mediaDevices) navigator.mediaDevices.getUserMedia = deny
  })
  await p.goto(url)
  await p.waitForFunction(() => window.oneTwentyEight)
  await p.evaluate(async () => {
    await oneTwentyEight.ready()
    await oneTwentyEight.create('// @title Compatibility\nlead: note("a3")')
  })
  await p.waitForFunction(() => oneTwentyEight.song().title === 'Compatibility')
  let passed = 0
  for (const {slug, tunes} of pages) {
    for (const [i, code] of tunes.entries()) {
      const label = slug + '/' + i
      try {
        const result = await p.evaluate(async ({code, slug, i}) => {
          const r = await oneTwentyEight.write('// @title Compatibility\n// @bars 2\n' + code)
          if (!r.ok) throw Error(r.error)
          const g = window[Symbol.for('128.studio.runtime')]
          const report = r.tracks.length ? await oneTwentyEight.analyze({from:1,to:2}) : null
          const events = report?.events ?? 0
          const missing = report?.samples?.unresolved ?? []
          if (missing.length) throw Error('Unresolved sounds ' + missing.join(', '))
          if (window.unexpectedAccess) throw Error('Unexpected device access')
          if (slug === 'hydra' || slug === 'visual-feedback' && i === 2) {
            const canvas = document.createElement('canvas')
            g.visuals.paint(canvas)
            g.visuals.paint(canvas)
            if (!canvas.getContext('2d').getImageData(0,0,300,150).data.some((x,index)=>index % 4 !== 3 && x)) throw Error('Blank visualization')
          }
          if (slug === 'csound' || ['synths/1','mondo-notation/6','learn/xen/6','learn/tonal/3',
              'workshop/first-sounds/3','learn/lfo/5','effects/7','hydra/1'].includes(slug + '/' + i)) {
            const wav = await oneTwentyEight.audio('wav', {from:1, to:1})
            const pcm = await new OfflineAudioContext(2,1,44100).decodeAudioData(await wav.arrayBuffer())
            const peak = pcm.getChannelData(0).reduce((m,v)=>Math.max(m,Math.abs(v)),0)
            if (!(peak > .001)) throw Error('Silent render')
            return {peak}
          }
          if (!events && !['input-devices','devicemotion'].includes(slug)) throw Error('No events')
          return {events}
        }, {code, slug, i})
        if (result.peak) console.log(label, result)
        passed++
      } catch (e) {
        errors.push(label + ' ' + e.message.slice(0,320))
        console.log(errors.at(-1))
      }
    }
    console.log(slug, passed, 'cumulative passed')
  }
  console.log('Official examples passed',passed)
  assert.deepEqual(errors, [])
} finally {
  await browser?.close()
  server.close()
}
