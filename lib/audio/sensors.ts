// SPDX-License-Identifier: AGPL-3.0-or-later
// Expose the Strudel device signals without opening devices during evaluation.
import {isGuest} from '../guest.ts'
import {motionNames} from '../strudelReference.ts'

const motionValues: Record<string, number> = {}
let enabled = false, generation = 0
const clamp = (x: number) => Math.max(0, Math.min(1, x))
function motion(e: DeviceMotionEvent) {
  for (const axis of ['x', 'y', 'z']) {
    if (e.acceleration?.[axis] != null) motionValues['acceleration' + axis.toUpperCase()] = clamp(.5 + e.acceleration[axis] / 2)
    if (e.accelerationIncludingGravity?.[axis] != null) motionValues['gravity' + axis.toUpperCase()] = clamp(.5 + e.accelerationIncludingGravity[axis] / 19.62)
  }
  for (const axis of ['Alpha', 'Beta', 'Gamma']) {
    const value = e.rotationRate?.[axis.toLowerCase()]
    if (value != null) motionValues['rotation' + axis] = clamp(.5 + value / 360)
  }
}
function orientation(e: DeviceOrientationEvent) {
  const prefix = e.type === 'deviceorientationabsolute' ? 'absoluteOrientation' : 'orientation'
  if (e.alpha != null) motionValues[prefix + 'Alpha'] = clamp(e.alpha / 360)
  if (e.beta != null) motionValues[prefix + 'Beta'] = clamp(.5 + e.beta / 360)
  if (e.gamma != null) motionValues[prefix + 'Gamma'] = clamp(.5 + e.gamma / 180)
}
export async function setMotion(on: boolean) {
  const request = ++generation
  if (on) {
    if (isGuest() || !window.DeviceMotionEvent) throw Error('Motion is unavailable in this browser.')
    const permissions = await Promise.all([window.DeviceMotionEvent, window.DeviceOrientationEvent].map(
      (api: any) => api?.requestPermission?.() ?? 'granted'))
    if (request !== generation) return
    if (permissions.some(p => p !== 'granted')) throw Error('Motion permission denied.')
  }
  enabled = on
  const listen = (on ? window.addEventListener : window.removeEventListener).bind(window)
  listen('devicemotion', motion)
  listen('deviceorientation', orientation)
  listen('deviceorientationabsolute', orientation)
  for (const name in motionValues) delete motionValues[name]
  notify()
}

const buttons = ['a','b','x','y','lb','rb','lt','rt','back','start','l3 ls','r3 rs','u up','d down','l left','r right','home']
export function padState() {
  const values: Record<string, number> = {}
  const history: {time: number, key: string}[] = []
  const update = (pad: Gamepad, now: number) => {
    buttons.forEach((names, index) => {
      const value = pad.buttons[index]?.value || 0, name = names.split(' ')[0]
      if (value > .5 && !(values[name] > .5)) {
        values['tgl' + name] = +!values['tgl' + name]
        history.push({time: now, key: name})
        if (history.length > 64) history.shift()
      }
      values[name] = value
    })
    ;['x1','y1','x2','y2'].forEach((name, i) => {
      const axis = pad.axes[i] || 0
      values[name] = (axis + 1) / 2
      values[name + '_2'] = axis
    })
  }
  function sequence(keys: string[], now: number) {
    return +(keys.length > 0 && history.length >= keys.length && now - history.at(-1).time <= 1000 &&
      keys.every((k,i) => history[history.length - keys.length + i].key === k))
  }
  return {values, update, sequence}
}
const pads = new Map<number, ReturnType<typeof padState>>()
const listeners = new Set<() => void>()
const notify = () => listeners.forEach(fn => fn())
export function watchDevices(fn: () => void) { listeners.add(fn); return () => { listeners.delete(fn) } }
let frame: number | null = null
export const deviceStatus = () => ({motion: enabled, gamepad: frame !== null, connectedPads: [...pads.keys()]})
export function setGamepads(on: boolean) {
  if (frame != null) cancelAnimationFrame(frame)
  frame = null
  pads.clear()
  function poll() {
    const before = [...pads.keys()].join()
    let devices: Gamepad[]
    try { devices = navigator.getGamepads() }
    catch { setGamepads(false); return }
    for (const index of pads.keys()) if (!devices[index]?.connected) pads.delete(index)
    for (const pad of devices) if (pad?.connected) {
      if (!pads.has(pad.index)) pads.set(pad.index, padState())
      pads.get(pad.index).update(pad, performance.now())
    }
    frame = requestAnimationFrame(poll)
    if (before !== [...pads.keys()].join()) notify()
  }
  if (on && !isGuest() && navigator.getGamepads) poll()
  notify()
}

export function installInputs(core) {
  for (const [name, source] of Object.entries(motionNames)) window[name] = core.signal(() => motionValues[source] ?? 0)
  window['enableMotion'] = async () => enabled
  window['gamepad'] = (index = 0) => {
    const read = (key: string, off = 0) => core.signal(() => pads.get(index)?.values[key] ?? off)
    const gp = Object.create(null)
    for (const aliases of buttons) {
      const key = aliases.split(' ')[0]
      for (const name of aliases.split(' ')) {
        gp[name] = gp[name.toUpperCase()] = read(key)
        gp['tgl' + name[0].toUpperCase() + name.slice(1)] = gp['tgl' + name.toUpperCase()] = read('tgl' + key)
      }
    }
    for (const name of ['x1','x2','y1','y2']) {
      gp[name] = read(name, .5)
      gp[name + '_2'] = read(name + '_2')
    }
    gp.btnSequence = gp.btnSeq = gp.btnseq = keys => {
      const seq = (Array.isArray(keys) ? keys : [...String(keys)]).map(k => String(k).toLowerCase())
      return core.signal(() => pads.get(index)?.sequence(seq, performance.now()) ?? 0)
    }
    return gp
  }
  window.addEventListener('pagehide', () => { setGamepads(false); void setMotion(false) })
}
