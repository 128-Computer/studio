// SPDX-License-Identifier: GPL-3.0-or-later
// Transport accepts a fixed vocabulary, never a property name on the Studio API.
import type {Operation} from '../functions/_studio'
import {getState, setMix, trackIds} from './audio/engine'
import {renderInFrame} from './exportSong'
import {validateSong} from './song/validateSong'

export type Studio = NonNullable<Window['oneTwentyEight']>
export type Review = {title: string, detail: string, confirm: string, code?: string}
const db = (v: number) => v > 0 ? Math.round(200 * Math.log10(v)) / 10 : null
const revision = async (s: string) => Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s))),
  b => b.toString(16).padStart(2, '0')).join('')

export const activity = {
  measure: 'Checking the mix', analyze: 'Analyzing the score', read_code: 'Reading song code',
  propose_edit: 'Proposing an edit', play: 'Starting playback', pause: 'Pausing playback', seek: 'Moving the playhead',
  gain: 'Adjusting the mixer', audio: 'Rendering audio', disconnect: 'Disconnecting',
}

// Produce a short, bounded mono audition directly from the actual mix.
async function excerpt(code: string, bar: number, signal: AbortSignal) {
  const rate = 22050, bytes = new ArrayBuffer(44 + 5 * rate * 2)
  const view = new DataView(bytes)
  let pos = 44
  await renderInFrame(code, data => {
    for (let i = 0; i + 3 < data.length && pos < bytes.byteLength; i += 4) {
      const v = (data[i] + data[i+1] + data[i+2] + data[i+3]) / 4
      view.setInt16(pos, Math.max(-1, Math.min(1, v)) * 32767, true)
      pos += 2
    }
  }, undefined, {mix: getState().mix, from: bar - 1, to: bar, tail: 0, signal})
  const tag = (start: number, text: string) => Array.from(text).forEach((s, i) => view.setUint8(start+i, s.charCodeAt(0)))
  tag(0,'RIFF'); view.setUint32(4, pos - 8, true); tag(8,'WAVEfmt '); view.setUint32(16,16,true)
  view.setUint16(20,1,true); view.setUint16(22,1,true); view.setUint32(24,rate,true)
  view.setUint32(28,rate*2,true); view.setUint16(32,2,true); view.setUint16(34,16,true)
  tag(36,'data'); view.setUint32(40,pos-44,true)
  let text = ''
  for (let i = 0; i < pos; i += 16384) text += String.fromCharCode(...new Uint8Array(bytes, i, Math.min(16384, pos - i)))
  return {bar, wav: btoa(text)}
}

export async function execute(studio: Studio, op: Operation, signal: AbortSignal, ask: (review: Review) => Promise<boolean>) {
  const song = studio.song()
  const {code, bars} = song
  const bar = op.bar ?? 1
  const declined = {declined: true}
  const unchanged = () => {
    signal.throwIfAborted()
    const now = studio.song()
    if (now.slug !== song.slug || now.code !== code) throw Error('Changed song')
  }
  const approve = async (review: Review) => {
    unchanged()
    const accepted = await ask(review)
    unchanged()
    return accepted
  }
  if (song.error && !['read_code','propose_edit','pause'].includes(op.action)) return {error: 'Song has an evaluation error.'}
  if (bar > bars || bar < 1 || !Number.isInteger(bar)) return {error: 'Bar outside the song.'}
  switch (op.action) {
    case 'measure': {
      // Avoid unbounded remote allocations. Longer scores can be measured in sections.
      const from = bar - 1
      const to = Math.min(bars, from + Math.floor(600 * getState().cps))
      if (to <= from) return {error: 'Cannot measure this tempo.'}
      const {levels, pre} = await renderInFrame(code, undefined, undefined, {mix: getState().mix, signal, from, to})
      unchanged()
      const peak = Math.max(...levels.map(l => l.peak))
      const rms = Math.sqrt(levels.reduce((total, l) => total + l.rms ** 2, 0) / levels.length)
      const raw = pre.filter(l => l.bar <= to)
      return {from: bar, to, next: to < bars ? to + 1 : null, peakDb: db(peak), rmsDb: db(rms), clipped: peak >= 1,
        preClipped: raw.length === levels.length ? raw.some(l => l.over > 0) : null}
    }
    case 'analyze': {
      const r = await studio.analyze({from: bar, to: Math.min(bars, bar + 63)})
      unchanged()
      return {from: r.from, to: r.to, bpm: r.bpm, events: r.events, attacks: r.attacks, collisions: r.collisions.count,
        peakBar: r.momentum.peakBar, pitchedNotes: r.harmony.pitchedNotes, conflicts: r.conflicts.findings.length}
    }
    case 'read_code':
      if (code.length > 48000) return {error: 'This song is too large to share in chat.'}
      if (!await approve({title: 'Share song code?', detail: 'The full source, including comments, credits and sample names, will go to the requesting chat. Review it for private details.', code, confirm: 'Share once'})) return declined
      return {code, revision: await revision(code)}
    case 'propose_edit': {
      if (!op.code || op.revision !== await revision(code)) return {error: 'The song changed. Request the current version again.'}
      const check = await validateSong(op.code)
      if (!check.ok || check.warnings.length) return {error: 'Proposed code failed the song checks.'}
      if (!await approve({title: 'Trust and run this edit?', detail: 'This replaces the open draft with executable JavaScript. It can access this tab and connected files. Review the entire song and only run code you trust. Browser songs autosave.', code: op.code, confirm: 'Trust and run'})) return declined
      const result = await studio.write(op.code)
      return result.ok ? {applied: true, revision: await revision(op.code)} : {error: 'The edited draft failed to evaluate.'}
    }
    case 'gain': {
      if (!op.track || !trackIds().includes(op.track) || !Number.isInteger(op.percent) || op.percent! < 0 || op.percent! > 150)
        return {error: 'Choose an existing track and a gain from 0 to 150 percent.'}
      if (!await approve({title: 'Adjust the mix?', detail: 'Set ' + op.track + ' to ' + op.percent + '% in the mixer. This setting is saved in this browser.', confirm: 'Set gain'})) return declined
      setMix(op.track, {gain: op.percent! / 100})
      return {applied: true}
    }
    case 'audio':
      if (!await approve({title: 'Send audio to the chat?', detail: 'Share up to five seconds of bar ' + bar + ', including any private sounds in the mix.', confirm: 'Send once'})) return declined
      return excerpt(code, bar, signal)
    case 'play':
    case 'pause':
    case 'seek': {
      const title = op.action === 'seek' ? 'Jump to bar ' + bar : op.action === 'pause' ? 'Pause playback' : 'Play out loud'
      if (!await approve({title: title + '?', detail: 'The agent wants to control playback in this tab.', confirm: title})) return declined
      if (op.action === 'seek') return studio.seek(bar - 1)
      return op.action === 'pause' ? studio.pause() : studio.play(op.bar == null ? undefined : bar - 1)
    }
    default: throw Error('Unsupported command')
  }
}
