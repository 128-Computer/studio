// SPDX-License-Identifier: AGPL-3.0-or-later
// Session-only publisher. A song can address only the broker and topic that
// the musician connected. No auto-connect, saved passwords or subscriptions.
import {isGuest} from '../guest.ts'

let link, connecting = false, generation = 0, notify = () => {}
const timers = new Set<number>()
export function clearPublishes() {
  for (const id of timers) clearTimeout(id)
  timers.clear()
}
export const brokerStatus = () => ({connected: !!link?.client.isConnected(), connecting, target: link ? new URL(link.host).host + ' · ' + link.topic : ''})
export function disconnectBroker() {
  generation++
  clearPublishes()
  const old = link
  link = null
  connecting = false
  try { old?.client.disconnect() } catch {}
  notify()
}
export function brokerURL(address: string) {
  const url = new URL(address)
  const local = ['localhost','127.0.0.1','[::1]'].includes(url.hostname)
  if ((url.protocol !== 'wss:' && !(local && url.protocol === 'ws:')) || url.username || url.password || url.hash)
    throw Error('Use a secure wss:// broker or a local ws:// bridge without embedded credentials.')
  return url.href
}
export async function connectBroker(address: string, topic: string, user = '', password = '', clientId = '') {
  if (isGuest() || window.__renderReady) throw Error('Open 128.computer directly to connect MQTT.')
  const host = brokerURL(address)
  if (!topic || /[#+\0]/.test(topic)) throw Error('Enter one MQTT topic without wildcards.')
  disconnectBroker()
  const seq = generation
  connecting = true
  notify()
  try {
    const {default: Paho} = await import('paho-mqtt')
    if (seq !== generation) return
    const client = new Paho.Client(host, clientId || 'studio-' + crypto.randomUUID().slice(0, 12))
    link = {client, host, topic, user}
    client.onConnectionLost = () => { if (generation === seq) disconnectBroker() }
    await new Promise<void>((resolve, reject) => client.connect({
      useSSL: host.startsWith('wss:'), timeout: 8, mqttVersion: 4, cleanSession: true,
      ...(user ? {userName: user, password} : {}),
      onSuccess: () => { if (seq !== generation) client.disconnect(); resolve() },
      onFailure: () => reject(Error('MQTT connection failed. Check the WebSocket URL and credentials.')),
    }))
  } catch (e) {
    if (seq === generation) { disconnectBroker(); throw e }
  } finally {
    if (seq === generation) { connecting = false; notify() }
  }
}

export function installBroker(core, wa, changed, warn) {
  notify = changed
  window.addEventListener('pagehide', disconnectBroker)
  for (const name of ['topic','motor','move']) {
    if (!core.Pattern.prototype[name]) window[name] = core.registerControl(name)[name]
  }
  core.Pattern.prototype.mqtt = function (user, password, topic, host, clientId, latency = 0, meta = true) {
    return this.onSchedule((hap, t, cps) => {
      try {
        const current = link
        const v = hap.value
        const target = topic ?? (v?.topic == null ? current?.topic : '/' + [v.topic].flat().join('/'))
        if (password != null) return warn('Keep MQTT passwords in Settings and out of song code.')
        if (!current?.client.isConnected() || host && brokerURL(host) !== current.host || target !== current.topic ||
            user && user !== current.user || clientId && clientId !== current.client.clientId)
          return warn('Connect the matching MQTT broker, topic and client in Settings.')
        const payload = typeof v === 'object' ? JSON.stringify(meta ? {...v, duration: +hap.duration / cps, cps} : v) : String(v)
        const wait = (t - wa.getAudioContext().currentTime + Number(latency)) * 1000
        if (!Number.isFinite(wait) || wait > 60000 || timers.size > 1024) return warn('MQTT schedule limit exceeded.')
        const id = window.setTimeout(() => {
          timers.delete(id)
          try {
            if (link === current && current.client.isConnected()) current.client.send(target, payload, 0, false)
          } catch (e) { warn(e) }
        }, Math.max(0, wait))
        timers.add(id)
      } catch (e) { warn(e) }
    })
  }
}
