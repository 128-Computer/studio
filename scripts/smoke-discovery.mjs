// SPDX-License-Identifier: AGPL-3.0-or-later
// Test the exported site in a disposable browser profile. The "folder" lives
// entirely in that profile's private filesystem. No speakers or real devices.
import assert from 'node:assert/strict'
import {chromium} from 'playwright-core'
import {server, url as site} from './smoke-server.mjs'

const online = process.argv.includes('--online')
let browser
try {
  browser = await chromium.launch({channel: 'chrome', args: ['--mute-audio', '--enable-unsafe-swiftshader']})
  const context = await browser.newContext({acceptDownloads: false})
  const page = await context.newPage()
  const errors = []
  page.on('pageerror', e => errors.push(e.message))
  await context.route('**/*', route => {
    const target = route.request().url()
    if (target.startsWith(site + '/')) return route.continue()
    if (online && /^https:\/\/(strudel\.b-cdn\.net|cdn\.jsdelivr\.net|raw\.githubusercontent\.com|felixroos\.github\.io)\//.test(target)) return route.continue()
    if (target.startsWith('https://raw.githubusercontent.com/'))
      return route.fulfill({json: target.endsWith('/vcsl.json') ? {_base: site + '/packs/room-takes/', harp: ['rtFoot1.wav']} : {},
        headers: {'access-control-allow-origin': '*'}})
    return route.abort()
  })
  await page.addInitScript(() => {
    window.showDirectoryPicker = async () => (await navigator.storage.getDirectory()).getDirectoryHandle('Agent', {create: true})
    Object.defineProperty(navigator, 'requestMIDIAccess', {value() { throw Error('Unexpected MIDI permission request') }})
    window.peak = async blob => {
      const decoded = await new OfflineAudioContext(2, 1, 44100).decodeAudioData(await blob.arrayBuffer())
      return decoded.getChannelData(0).reduce((max, x) => Math.max(max, Math.abs(x)), 0)
    }
  })
  // A URL handed to a reader without JavaScript must lead straight to the same instructions.
  const reader = await browser.newPage({javaScriptEnabled: false})
  await reader.route('**/*', route => route.request().url().startsWith(site + '/') ? route.continue() : route.abort())
  await reader.goto(site)
  const instructions = await reader.locator('a[href="/SKILL.md"]').getAttribute('href')
  const skill = await reader.request.get(new URL(instructions, site).href)
  assert.equal(skill.status(), 200)
  const start = await skill.text()
  assert.match(start, /ask one musical question/)
  assert.match(start, /#setup/)
  assert.match(start, /create_song/)
  assert.match(start, /downloadable Strudel/)
  await reader.close()
  // Start from the exact link and file the agent would hand the listener.
  const listener = await browser.newPage()
  await listener.route('**/*', route => route.request().url().startsWith(site + '/') ? route.continue() : route.abort())
  await listener.goto(site + '/local/night-sessions/night-bus#setup')
  const pickFolder = listener.getByRole('button', {name:'Choose the folder…'})
  await pickFolder.waitFor()
  assert.equal(await listener.locator('.agentStart, [data-studio-tour]').count(), 0)
  await listener.evaluate(async () => {
    const root = await navigator.storage.getDirectory()
    const directory = await root.getDirectoryHandle('Night sessions', {create:true})
    const song = await directory.getFileHandle('night-bus.js', {create:true})
    const writer = await song.createWritable()
    await writer.write('// @title Night Bus\nsetcpm(120/4)\nbass: note("c2 d2").s("sine").gain(.2)')
    await writer.close()
    let attempt = 0
    window.showDirectoryPicker = async () => attempt++ ? directory : root.getDirectoryHandle('Elsewhere', {create:true})
  })
  await pickFolder.click()
  await listener.getByRole('dialog', {name:'Check folder'}).getByRole('button',{name:'Back'}).click()
  await pickFolder.click()
  await listener.getByRole('button', {name:'Connect folder'}).click()
  await listener.waitForFunction(() => oneTwentyEight.song().slug === 'fs:night-bus' && !!document.querySelector('.trackRow'))
  assert.equal(new URL(listener.url()).hash, '')
  assert.equal(await listener.evaluate(() => oneTwentyEight.song().playing), false)
  await listener.close()
  await page.goto(site)
  await page.waitForFunction(() => window.oneTwentyEight)
  assert.equal(await page.locator('[data-studio-tour]').count(), 0)
  const status = await page.evaluate(() => oneTwentyEight.ready())
  assert.ok(status.ready && status.manifestLoaded && !status.guest && !status.midi.enabled && !status.osc.connected)
  assert.deepEqual(status.github, await page.evaluate(() => oneTwentyEight.githubStatus()))
  assert.equal(status.github.connected, false)
  assert.deepEqual(Object.keys(status.github).sort(), ['connected', 'enabled', 'hasTarget', 'linked', 'saveMode', 'session'])
  assert.equal(status.instruments.gm, 125)
  assert.ok(status.instruments.vcsl > 0 && status.instruments.pack > 0)
  console.log(status.methods, 'runtime entries', status.instruments)
  // Resolve the public skill links through the same API that an agent uses.
  // Inspect referenced calls without executing examples or requesting permissions.
  const docsCheck = await page.evaluate(async () => {
    const index = await oneTwentyEight.docs('skills')
    const topics = [...index.matchAll(/\(skills\/strudel-([a-z-]+)\/SKILL\.md\)/g)].map(m => m[1])
    const skills = await Promise.all(topics.map(topic => oneTwentyEight.docs(topic)))
    const text = [index, ...skills, await oneTwentyEight.docs()].join('\n')
    const calls = new Set([...text.matchAll(/\boneTwentyEight((?:\.\w+)+)\(/g)].map(m => m[1]))
    return {
      names: topics.filter((topic, i) => skills[i].includes('name: strudel-' + topic)).sort(),
      missing: [...calls].filter(path => typeof path.slice(1).split('.').reduce((api, key) => api?.[key], oneTwentyEight) !== 'function'),
    }
  })
  assert.deepEqual(docsCheck, {names: ['arrangement','listen','mastering','mix','producer','reference','samples'], missing: []})
  const checks = await page.evaluate(async () => {
    const a = oneTwentyEight.capabilities()
    const reference = JSON.parse(await oneTwentyEight.docs('strudel'))
    const guitar = oneTwentyEight.instruments('electric guitar').find(r => r.key === 'gm_electric_guitar_clean')
    const names = [...a.visuals.methods, ...a.visuals.inline, ...a.midi.calls, ...a.inputs.calls, ...a.inputs.motionSignals, ...a.mqtt.calls, ...a.notation.calls, ...a.csound.calls, 'initHydra', 'H', 'osc', 'slider',
      'arrange', 'jux', 'setcpm', 'setcps', 'master', 'pack', 'packBase', 'samples', 'sound', 'worklet', 'cutoff', 's', 'note']
    return {
      missing: names.filter(name => !oneTwentyEight.describe(name)),
      help: oneTwentyEight.help().includes('oneTwentyEight.instruments') && oneTwentyEight.methods('filter').some(m => m.name === 'lpf'),
      docs: JSON.parse(await oneTwentyEight.docs('strudel:lpf')).name === oneTwentyEight.describe('.lpf()').name &&
        reference.methods.length === a.methods && !oneTwentyEight.describe('constructor') && oneTwentyEight.describe('sysex').routed && !a.midi.sysex && !a.inputs.motion && !a.inputs.gamepad && !a.mqtt.connected,
      plugins: oneTwentyEight.methods().some(e => e.kind === 'plugin' && e.uses && e.example) &&
        oneTwentyEight.plugins().some(p => p.id === 'fold-synth' && p.instruments.includes('foldvoice') && p.effects.includes('fold')) &&
        oneTwentyEight.describe('fretboard').role === 'instrument' && oneTwentyEight.describe('backline').role === 'effect',
      preset: guitar.registered && guitar.presets.length > 1 && guitar.license && guitar.credit && guitar.call.includes(guitar.key),
      sounds: (await oneTwentyEight.docs('sounds')).startsWith('# 128.computer sounds\n'),
      skills: (await oneTwentyEight.docs('samples')).includes('oneTwentyEight.preview') && (await oneTwentyEight.docs()).includes('oneTwentyEight.ready()'),
    }
  })
  assert.deepEqual(checks, {missing: [], help: true, docs: true, plugins: true, preset: true, sounds: true, skills: true})
  const demo = await page.evaluate(async () => {
    const before = oneTwentyEight.song().code
    const examples = JSON.parse(await oneTwentyEight.docs('plugins'))
    const wet = await oneTwentyEight.pluginDemo('glacier', {render: true})
    const dry = await oneTwentyEight.pluginDemo('glacier', {bypass: true, render: true})
    return examples.every(p => p.demo?.code && oneTwentyEight.plugins().some(m => m.id === p.id && m.demo?.code === p.demo.code))
      && await window.peak(wet.wav) > .001 && await window.peak(dry.wav) > .001 && before === oneTwentyEight.song().code
  })
  assert.ok(demo, 'plugin examples and isolated processed sample renders')
  await assert.rejects(page.evaluate(() => oneTwentyEight.preview('not_a_real_key')), /exact key/)
  await assert.rejects(page.evaluate(() => oneTwentyEight.preview('gm_piano', {note: 999})), /MIDI note/)
  // The exported edition must resolve without consulting a local recording session.
  const localRequests = []
  page.on('request', req => { if (req.url().includes('/packs/birdstrike-local/')) localRequests.push(req.url()) })
  const bird = await page.evaluate(async () => {
    await oneTwentyEight.open('birdstrike')
    const pack = oneTwentyEight.instruments('birdstrike-196')
    const bars = []
    for (const from of [9, 45]) bars.push(await window.peak(await oneTwentyEight.audio('wav', {from, to: from + 1})))
    return {count: pack.length, bars, error: oneTwentyEight.song().error, missing: (await oneTwentyEight.samples.analyze()).unresolved}
  })
  console.log('Birdstrike public pack', bird)
  assert.equal(bird.count, 15)
  assert.ok(bird.bars.every(x => x > .01))
  assert.deepEqual(bird.missing, [])
  assert.equal(bird.error, null)
  assert.deepEqual(localRequests, [])
  // An agent should be able to use the supplied example verbatim.
  for (const name of ['mondo','mondi','tune','xen','gamepad','gravityY','mqtt','midimaps','sysex',...(online ? ['csound','csoundm'] : [])]) {
    const test = await page.evaluate(async name => {
      const example = oneTwentyEight.describe(name)?.example
      if (!example) throw Error('Missing example for ' + name)
      if (!window.agentDraft) {
        await oneTwentyEight.create('// @title Reference checks\nlead: s("sine")')
        window.agentDraft = true
      }
      const result = await oneTwentyEight.write('// @title Reference checks\n// @bars 1\n' + example)
      if (!result.ok) throw Error(name + ' ' + result.error)
      const events = (await oneTwentyEight.analyze()).events
      const peak = ['csound','csoundm'].includes(name) ? await window.peak(await oneTwentyEight.audio('wav')) : null
      return {events, peak}
    }, name)
    if (name !== 'gamepad') assert.ok(test.events > 0, name)
    if (test.peak != null) assert.ok(test.peak > .001, name)
  }
  const instrument = online ? 'gm_electric_guitar_clean' : 'sine'
  await page.evaluate(async instrument => {
    const dir = await window.showDirectoryPicker()
    const w = await (await dir.getFileHandle('fixture.js', {create: true})).createWritable()
    await w.write('// @title Instrument test\n// @bars 1\nsetcpm(60)\nlead: note("d2 f2 [a2 c3] d3").s("' + instrument + '").pianoroll()._spiral()')
    await w.close()
  }, instrument)
  await page.locator('.sidebar').getByText('Open a folder…').first().click()
  await page.getByRole('dialog', {name: 'Connect folder'}).getByRole('button', {name: 'Connect folder'}).click()
  await page.waitForFunction(() => oneTwentyEight.list().some(s => s.slug === 'fs:fixture'))
  await page.evaluate(() => oneTwentyEight.open('fs:fixture'))
  await page.waitForFunction(() => oneTwentyEight.song().slug === 'fs:fixture')
  await page.locator('button[aria-label="Code"]:visible').first().click()
  const editor = page.locator('.codeCard:not(.preamble) textarea').first()
  await editor.focus()
  await editor.evaluate(el => {
    const pos = el.value.indexOf('note(')
    el.setSelectionRange(pos, pos)
  })
  await editor.press('ArrowRight')
  const hint = page.locator('.callHelp[aria-label="note help"]')
  await hint.waitFor()
  await editor.press('F1')
  await hint.locator('div code').waitFor()
  await editor.press('Escape')
  await hint.waitFor({state:'hidden'})
  await page.locator('.terminalBar').click()
  const input = page.getByRole('textbox', {name: 'Command', exact: true})
  await input.fill('describe lpf')
  await input.press('Enter')
  await page.locator('.consoleLog').getByText(/low-pass filter/).first().waitFor()
  await input.fill('instruments electric guitar')
  await input.press('Enter')
  await page.locator('.consoleLog').getByText(/gm_electric_guitar_clean/).first().waitFor()
  const before = await page.evaluate(() => oneTwentyEight.song().code)
  assert.ok(before.includes(instrument))
  const synths = await page.evaluate(async () => {
    const {synths} = await fetch('/sounds.json').then(r => r.json())
    const keys = new Set(oneTwentyEight.instruments().map(row => row.key))
    return [...synths.sounds.map(s => s.name), 'studio_bank_pulse'].filter(key => !keys.has(key))
  })
  assert.deepEqual(synths, [], 'Every advertised synth and the banked pulse vocal must be discoverable')
  for (const key of [instrument, 'pulse', 'studio_bank_pulse', 'foldsaw', 'room_takes_foot', 'vcsl_harp', ...(online ? ['gm_electric_guitar_muted','oh','uzu_rim','tr909_bd','mridangam_ka','wt_digital'] : [])]) {
    const peak = await page.evaluate(async k => window.peak(await oneTwentyEight.preview(k, {note: 50})), key)
    console.log('preview', key, peak)
    assert.ok(peak > .001, key)
  }
  for (const format of ['wav', 'mp3']) {
    const peak = await page.evaluate(async f => window.peak(await oneTwentyEight.audio(f)), format)
    console.log(format, peak)
    assert.ok(peak > .001)
  }
  assert.equal(await page.evaluate(() => oneTwentyEight.song().code), before)
  assert.deepEqual(await page.evaluate(async () => (await oneTwentyEight.samples.analyze()).unresolved), [])
  const lines = ['capabilities', 'methods filter', 'describe lpf', 'instruments electric guitar', 'docs strudel', 'docs strudel:midin',
    '{"cmd":"instruments","query":"gm","offset":2,"limit":3}', 'describe unknownEntry', '{"cmd":"listen","song":"other"}', 'listen']
  const log = await page.evaluate(async lines => {
    const meta = await (await window.showDirectoryPicker()).getDirectoryHandle('.128')
    window.snapshot = async () => JSON.parse(await (await (await meta.getFileHandle('studio.json')).getFile()).text())
    const file = await meta.getFileHandle('commands.jsonl', {create: true})
    const stream = await file.createWritable({keepExistingData: true})
    await stream.seek((await file.getFile()).size)
    await stream.write(lines.join('\n') + '\n')
    await stream.close()
    return (await window.snapshot()).capabilities
  }, lines)
  assert.equal(log.strudel, 1)
  let recent = []
  for (let i = 0; i < 150; i++) {
    recent = await page.evaluate(async () => (await window.snapshot()).commands.recent)
    if (recent.at(-1)?.line === 'listen') break
    await new Promise(resolve => setTimeout(resolve, 200))
  }
  assert.deepEqual(recent.map(c => c.line), lines)
  assert.deepEqual(recent.map(c => c.ok), [true,true,true,true,true,true,true,false,false,true], JSON.stringify(recent.filter(c => !c.ok)))
  const results = recent.map(c => c.result)
  assert.ok(results[0].csound.available && results[0].inputs.motionSignals.includes('gravityY') && results[0].mqtt.calls.includes('mqtt'))
  assert.ok(results[0].ready && results[1].total && results[2].name === 'lpf')
  assert.ok(results[3].items.some(r => r.key === instrument || r.key === 'gm_electric_guitar_clean'))
  assert.equal(results[4].links.reference, '/strudel-reference.json')
  assert.equal(results[5].name, 'midin')
  assert.equal(results[6].next, 5)
  assert.ok(results[9].slug === 'fs:fixture' && results[9].peakDb > -60 && results[9].rmsDbPerBar[0] > -60)
  assert.equal(await page.evaluate(() => oneTwentyEight.song().playing), false)
  // Test opt-in routing examples without a physical port or speaker playback.
  const rendered = await page.evaluate(async () => {
    const header = oneTwentyEight.describe('initHydra').example
    const calls = ['midin', 'midikeys', 'midi', 'osc'].map(name => oneTwentyEight.describe(name).example)
    const code = ['// @bars 1', 'setcpm(60)', header, calls[0], calls[1].replace('lead:', 'keysIn:'),
      'notesOut: ' + calls[2], 'bridge: ' + calls[3]].join('\n')
    const write = await oneTwentyEight.write(code)
    if (!write.ok) throw Error(write.error)
    const level = await oneTwentyEight.listen()
    return {peak: level.peakDb, midi: oneTwentyEight.capabilities().midi.enabled, osc: oneTwentyEight.capabilities().osc.connected}
  })
  assert.ok(rendered.peak > -60 && !rendered.midi && !rendered.osc)
  await page.locator('button[aria-label="Sounds"]:visible').first().click()
  await page.getByRole('combobox', {name: 'Source', exact: true}).selectOption('gm')
  await page.getByPlaceholder('Search sounds').fill('electric guitar')
  await page.getByText('Electric guitar clean', {exact: true}).first().click()
  const info = page.getByRole('region', {name: 'Sound details'})
  await info.getByLabel('Soundfont preset').selectOption('2')
  assert.equal(await info.locator('code').isVisible(),false)
  await info.getByText('Code and credits').click()
  assert.equal(await info.locator('code').textContent(), 'note("c4").s("gm_electric_guitar_clean").n(2)')
  if (online) {
    const response = page.waitForResponse(r => r.url().endsWith('/0270_FluidR3_GM_sf2_file.js'))
    await info.getByRole('button', {name: 'Preview'}).click()
    assert.ok((await response).ok())
    await info.getByRole('button', {name: 'Add track'}).click()
    await page.waitForFunction(() => oneTwentyEight.song().code.includes('.s("gm_electric_guitar_clean").n(2)'))
    const peak = await page.evaluate(async () => window.peak(await oneTwentyEight.audio('wav', {from: 1, to: 1, tracks: ['gm_electric_guitar_clean']})))
    console.log('Isolated GM preset track', peak)
    assert.ok(peak > .001)
  }
  await page.getByRole('button', {name: 'Close sounds', exact: true}).first().click()
  // Place a known test extension only in this browser's disposable folder.
  await page.evaluate(async () => {
    const dir = await (await window.showDirectoryPicker()).getDirectoryHandle('plugins', {create: true})
    const plugin = await dir.getDirectoryHandle('quiet', {create: true})
    const write = async (name, text) => {
      const stream = await (await plugin.getFileHandle(name, {create: true})).createWritable()
      await stream.write(text)
      await stream.close()
    }
    await write('index.js', 'export default ({chain}) => chain("quiet", (v, p) => ({...v, gain: p.gain}))')
    await write('plugin.json', JSON.stringify({id: 'quiet', name: 'Quiet', version: '1.0.0', license: 'GPL-3.0-or-later',
      provides: {functions: ['quiet']}, params: {quiet: [{name: 'gain', default: .12}]}}))
  })
  await page.waitForFunction(() => oneTwentyEight.capabilities().folderPlugins.some(p => p.id === 'quiet' && p.state === 'pending'))
  assert.equal(await page.evaluate(() => oneTwentyEight.describe('quiet')), null)
  await page.getByRole('button', {name: 'Enable', exact: true}).click()
  await page.waitForFunction(() => oneTwentyEight.describe('quiet')?.uses === '// @uses quiet')
  assert.equal(await page.evaluate(async () => JSON.parse(await oneTwentyEight.docs('plugin:quiet')).id), 'quiet')
  const quiet = await page.evaluate(async () => {
    const {uses, example} = oneTwentyEight.describe('quiet')
    const result = await oneTwentyEight.write([uses, '// @bars 1', 'tone: note("a3").s("sine")' + example].join('\n'))
    if (!result.ok) throw Error(result.error)
    return (await oneTwentyEight.listen()).peakDb
  })
  assert.ok(quiet > -60 && quiet < -5)
  assert.deepEqual(errors, [])
  console.log('Agent discovery, silent previews, song exports and folder commands passed')
} finally {
  await browser?.close()
  server.close()
}
