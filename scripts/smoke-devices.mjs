// SPDX-License-Identifier: AGPL-3.0-or-later
// Browser-level permission, route and packet checks with simulated devices.
import assert from 'node:assert/strict'
import {chromium} from 'playwright-core'
import {server, url} from './smoke-server.mjs'

let browser
try {
  browser = await chromium.launch({channel:'chrome', args:['--mute-audio']})
  const ctx = await browser.newContext()
  const p = await ctx.newPage()
  p.setDefaultTimeout(8000)
  const errors = [], osc = [], publishes = []
  let connections = 0
  p.on('pageerror', e => errors.push(e.message))
  await ctx.route('**/*', r => r.request().url().startsWith(url + '/') ? r.continue() : r.abort())
  await ctx.routeWebSocket(/.*/, socket => {
    connections++
    if (socket.url() === 'ws://localhost:8080/') {
      socket.onMessage(data => osc.push(JSON.parse(data)))
    } else if (socket.url() === 'wss://localhost:8883/') {
      socket.onMessage(data => {
        if (data[0] === 16) socket.send(Buffer.from([32,2,0,0]))
        if (data[0] === 48) {
          let i = 1
          while (data[i++] & 128) {}
          const end = i + 2 + data.readUInt16BE(i)
          publishes.push({topic:data.toString('utf8',i + 2,end), body:data.toString('utf8',end)})
        }
      })
    } else errors.push('Unexpected connection')
  })
  await p.addInitScript(() => {
    localStorage.setItem('128.tourSeen','true')
    window.accessLog = []
    window.sent = []
    const port = window.fakePort = {name:'Keys',id:'port',state:'connected',close(){},clear(){},send(v){window.sent.push(v)}}
    Object.defineProperty(navigator,'requestMIDIAccess',{value: async ({sysex}) => {
      window.accessLog.push(sysex ? 'sysex' : 'midi')
      const ports = new Map([['port',port]])
      return {inputs:ports,outputs:ports,sysexEnabled:sysex}
    }})
    Object.defineProperty(navigator,'getGamepads',{value: () => {
      window.readPads = true
      return [{index:0,connected:true,axes:[.5,0,0,0],buttons:[{value:1}]}]
    }})
    window.DeviceMotionEvent.requestPermission = async () => { window.accessLog.push('motion'); return 'granted' }
  })
  await p.goto(url)
  await p.waitForFunction(() => window.oneTwentyEight)
  const code = [
    '// @title Routes','// @bars 4','setcpm(60)','enableMotion()',
    'const gp = gamepad(0)','const cc = await midin()', 'const kb = await midikeys()',
    'await midimaps({knobs:{pan:10}})',
    'keys: kb(.25).s("sine")',
    'internal: note("a3*4").s("sine").gain(.1)',
    'messages: note("c4*4").midichan(3).midibend(.5).miditouch(.5).nrpnn("1:8").nrpv(67).sysex(0x7d,[1,2]).midi()',
    'mapped: note("d4*4").pan(gp.x1).midimap("knobs").ccn(9).ccv(cc(1)).midi()',
    'tilt: ccn("42*4").ccv(gravityY).midi()',
    'clock: midicmd("clock*8").midi()',
    'mqttTrack: s("bd*4").mqtt()',
    'blocked: s("sd*4").mqtt(undefined,undefined,\'/other\')',
    'bridge: note("a3*4").osc()',
  ].join('\n')
  await p.evaluate(async code => { await oneTwentyEight.ready(); await oneTwentyEight.create(code) },code)
  await p.waitForFunction(() => oneTwentyEight.song().title === 'Routes')
  assert.equal(await p.evaluate(() => oneTwentyEight.song().error), null)
  assert.deepEqual(await p.evaluate(() => [accessLog,!!window.readPads]), [[],false])
  assert.equal(connections,0)
  const click = name => p.getByRole('button',{name,exact:true}).first().click()
  const settings = async () => {
    await p.keyboard.press('Control+,')
    await p.locator('.settingsNav button[aria-label="General"]').waitFor()
    assert.equal(await p.getByRole('button',{name:'Enable MIDI'}).count(),0)
    await p.locator('.settingsNav button[aria-label="Devices"]').click()
  }
  const ports = async () => {
    for (const name of ['MIDI input','MIDI output']) await p.getByLabel(name,{exact:true}).selectOption('port')
  }
  await settings()
  await click('Enable MIDI')
  await ports()
  await click('Enable gamepads')
  await click('Enable motion')
  await p.getByText('Network outputs',{exact:true}).click()
  await click('Connect OSC')
  await p.getByText('Set up MQTT',{exact:true}).click()
  await click('Connect MQTT')
  await p.waitForFunction(() => oneTwentyEight.capabilities().mqtt.connected)
  await click('Done')
  await p.evaluate(async () => {
    window.dispatchEvent(Object.assign(new Event('devicemotion'),{accelerationIncludingGravity:{y:9.81}}))
    window.fakePort.onmidimessage({data:[176,1,90]})
    await oneTwentyEight.play()
  })
  await p.waitForTimeout(520)
  await p.evaluate(() => oneTwentyEight.stop())
  const packets = await p.evaluate(() => window.sent)
  for (const data of [[226,0,96],[210,64],[178,99,1],[178,98,8],[178,6,67],[176,10,95],[176,9,90],[176,42,127],[248]]) {
    assert.ok(packets.some(row => String(row) === String(data)), 'Missing ' + data + ' from ' + JSON.stringify(packets.slice(0,24)))
  }
  assert.ok(!packets.some(row => row[0] === 240))
  assert.ok(publishes.length && publishes.every(m => m.topic === '/strudel-pattern' && JSON.parse(m.body).s === 'bd'))
  assert.equal(osc[0]?.address, '/dirt/play')
  assert.equal(connections,2)
  await settings()
  await p.getByText('System exclusive',{exact:true}).click()
  await click('Enable SysEx')
  await p.waitForFunction(() => oneTwentyEight.capabilities().midi.sysex)
  assert.equal(await p.evaluate(() => oneTwentyEight.capabilities().midi.output),false)
  await ports()
  await click('Done')
  await p.evaluate(() => oneTwentyEight.play())
  await p.waitForTimeout(360)
  await p.evaluate(() => oneTwentyEight.stop())
  const sysex = await p.evaluate(() => window.sent.filter(m=>m[0]===240))
  assert.deepEqual(sysex[0],[240,125,1,2,247])
  const before = [osc.length,publishes.length,await p.evaluate(() => window.sent.length)]
  const peak = await p.evaluate(async () => (await oneTwentyEight.listen({from:1,to:1})).peakDb)
  assert.ok(peak > -70)
  assert.deepEqual([osc.length,publishes.length,await p.evaluate(() => window.sent.length)],before)
  assert.deepEqual(await p.evaluate(() => window.accessLog),['midi','motion','sysex'])
  assert.deepEqual(errors,[])
  console.log('Verified MIDI, opt-in SysEx, motion, gamepads, OSC, scoped MQTT and silent export isolation')
} finally { await browser?.close(); server.close() }
