'use client'
import {useEffect, useState} from 'react'
import {Button} from '../ui'
import {isGuest} from '../../lib/guest'
import {brokerStatus, connectBroker, disconnectBroker} from '../../lib/audio/broker'
import {deviceStatus, setGamepads, setMotion, watchDevices} from '../../lib/audio/sensors'
import * as io from '../../lib/audio/routing'

export default function Devices() {
  const [inputs, refresh] = useState(deviceStatus)
  useEffect(() => watchDevices(() => refresh(deviceStatus())), [])
  const broker = brokerStatus()
  const [address, setAddress] = useState('wss://localhost:8883/')
  const [topic, setTopic] = useState('/strudel-pattern')
  const [id, setId] = useState('')
  const [user, setUser] = useState('')
  const [password, setPassword] = useState('')
  const [r, set] = useState(io.routes)
  const [networkOpen] = useState(r.osc != null || broker.connected || broker.connecting)
  const [error, fail] = useState<{source: string, message: string} | null>(null)
  useEffect(() => io.subscribeRoutes(() => set(io.routes())), [])
  if (isGuest()) return null
  const row = (label, ports, value, select) => <label className="setRow">
    <b>{label}</b>
    <select aria-label={label} className="studioSelect" value={value} onChange={e => select(e.target.value)}>
      <option value="">{ports.length ? 'Off' : 'No devices found'}</option>
      {ports.map(p => <option key={p.id} value={p.id}>{p.name || p.id}</option>)}
    </select>
  </label>
  const attempt = (source: string, work: Promise<void>) => {
    fail(null)
    work.catch(e => fail({source, message: e.message}))
  }
  const routeError = source => error?.source === source && <p role="alert" className="setNote">{error.message}</p>
  return <section className="liveRoutes">
    <h3>Live inputs and outputs</h3>
    <p className="setNote">Songs in this tab can use connected devices. Exports skip external outputs.</p>
    <div className="setRow"><span><b>Web MIDI</b><small>{!navigator.requestMIDIAccess ? 'Web MIDI is unavailable in this browser.' :
      !r.enabled ? 'Connect a keyboard, controller or synth.' : r.status || (r.input || r.output ? 'MIDI enabled for this tab.' : 'Choose the ports you want to use.')}</small></span>
      {r.enabled ? <Button onPress={io.disableMidi}>Disconnect</Button> :
        <Button isDisabled={!navigator.requestMIDIAccess} onPress={() => attempt('midi', io.enableMidi())}>Enable MIDI</Button>}
    </div>
    {routeError('midi')}
    {r.enabled && <>
      {row('MIDI input', r.inputs, r.input, io.selectInput)}
      {r.input && <details><summary>Play keys or map a knob</summary>
        <p className="setNote">Play notes with <code>const keys = await midikeys()</code> and <code>keys().s("sine")</code>.</p>
        <p className="setNote">Map CC 1 with <code>const cc = await midin()</code> and <code>.lpf(cc(1).range(200,4000))</code>.</p>
      </details>}
      {row('MIDI output', r.outputs, r.output, io.selectOutput)}
      {r.output && <div className="setRow"><span><b>Send notes or CC</b><small>Append <code>.midichan(1).midi()</code> to a pattern.</small></span><Button onPress={io.panic}>All notes off</Button></div>}
      <details open={r.sysex}><summary>System exclusive</summary>
        <div className="setRow"><span><b>SysEx</b><small>Trusted songs only. SysEx can change hardware settings. Changing permission clears both ports.</small></span>
          <Button onPress={() => attempt('sysex', io.enableMidi(!r.sysex))}>{r.sysex ? 'Disable SysEx' : 'Enable SysEx'}</Button></div>
        {routeError('sysex')}
      </details>
    </>}
    <div className="setRow"><span><b>Gamepads</b><small>{!navigator.getGamepads ? 'Unavailable in this browser.' : inputs.gamepad ? inputs.connectedPads.length ? 'Active indices · ' + inputs.connectedPads.join(', ') : 'Press a button on your controller.' : 'Control patterns with buttons and sticks.'}</small></span>
      <Button isDisabled={!navigator.getGamepads} onPress={() => setGamepads(!inputs.gamepad)}>{inputs.gamepad ? 'Disable gamepads' : 'Enable gamepads'}</Button></div>
    <div className="setRow"><span><b>Device motion</b><small>{!window.DeviceMotionEvent ? 'Unavailable in this browser.' : inputs.motion ? 'Use gravityY to control a pattern with tilt.' : 'Use tilt, rotation or acceleration.'}</small></span>
      <Button isDisabled={!window.DeviceMotionEvent} onPress={() => attempt('motion', setMotion(!inputs.motion))}>{inputs.motion ? 'Disable motion' : 'Enable motion'}</Button></div>
    {routeError('motion')}
    <details open={networkOpen}>
      <summary><span>Network outputs</span> <small>OSC · MQTT</small></summary>
      <div className="setRow"><span><b>OSC bridge</b><small>Send .osc() events to Strudel’s bridge on localhost:8080.</small></span>
        <Button onPress={io.toggleOsc}>{r.osc == null ? 'Connect OSC' : r.osc === 1 ? 'Disconnect OSC' : 'Connecting…'}</Button>
      </div>
      <div className="setRow"><span><b>MQTT</b><small>{broker.connected ? 'Connected to ' + broker.target : 'Publish live events to one WebSocket topic. Any song you play can send to it.'}</small></span>
        {(broker.connected || broker.connecting) && <Button onPress={disconnectBroker}>{broker.connected ? 'Disconnect MQTT' : 'Cancel'}</Button>}</div>
      {!broker.connected && !broker.connecting && <details className="mqttFields" open={error?.source === 'mqtt'}><summary>Set up MQTT</summary>
        <label>Broker URL<input value={address} onChange={e => setAddress(e.target.value)} /></label>
        <label>Publish topic<input value={topic} onChange={e => setTopic(e.target.value)} /></label>
        <label>Client ID<input value={id} placeholder="Automatic" onChange={e => setId(e.target.value)} /></label>
        <label>Username<input autoComplete="off" value={user} placeholder="Optional" onChange={e => setUser(e.target.value)} /></label>
        <label>Password<input autoComplete="new-password" type="password" value={password} onChange={e => setPassword(e.target.value)} /></label>
        <Button onPress={() => { attempt('mqtt', connectBroker(address.trim(), topic, user, password, id)); setPassword('') }}>Connect MQTT</Button>
      </details>}
      {routeError('mqtt')}
    </details>
  </section>
}
