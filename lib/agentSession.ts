// SPDX-License-Identifier: AGPL-3.0-or-later
// Transport accepts a fixed vocabulary, never a property name on the Studio API.
import type {Operation} from '../functions/_studio'
import {getState, setMix, trackIds} from './audio/engine'
import {renderInFrame} from './exportSong'
import {isSynced, linkFor} from './github/linked'
import {githubStatus} from './github/status'
import {validateSong} from './song/validateSong'

export type Studio = NonNullable<Window['oneTwentyEight']>
export type Review = {title: string, detail: string, confirm: string, code?: string}
const db = (v: number) => v > 0 ? Math.round(200 * Math.log10(v)) / 10 : null
const revision = async (s: string) => Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s))),
  b => b.toString(16).padStart(2, '0')).join('')

export const activity = {
  presence: 'Checking selection', github_status: 'Checking the GitHub link',
  measure: 'Checking the mix', analyze: 'Analyzing the score', read_code: 'Reading song code',
  propose_edit: 'Proposing an edit', play: 'Starting playback', pause: 'Pausing playback', seek: 'Moving the playhead',
  gain: 'Adjusting the mixer', audio: 'Rendering audio', disconnect: 'Disconnecting',
}

// Produce a short, bounded mono audition directly from the actual mix.
async function excerpt(code: string, bar: number, bars: number, signal: AbortSignal, share: boolean) {
  const {cps, mix} = getState()
  if (!Number.isFinite(cps) || cps < .05) return {error: 'Cannot render an excerpt at this tempo.'}
  const to = Math.min(bars, bar - 1 + Math.min(16, Math.ceil(5 * cps)))
  const rate = 22050, bytes = new ArrayBuffer(44 + 5 * rate * 2)
  const view = new DataView(bytes)
  let pos = 44, peak = 0, power = 0
  await renderInFrame(code, data => {
    for (let i = 0; i + 3 < data.length && pos < bytes.byteLength; i += 4) {
      const v = (data[i] + data[i+1] + data[i+2] + data[i+3]) / 4
      peak = Math.max(peak, Math.abs(v))
      power += v * v
      view.setInt16(pos, Math.max(-1, Math.min(1, v)) * 32767, true)
      pos += 2
    }
  }, undefined, {mix, from: bar - 1, to, tail: 0, signal})
  const samples = (pos - 44) / 2
  if (!samples) return {error: 'No samples rendered.'}
  const info = {bar, seconds: Math.round(1000 * samples / rate) / 1000, sampleRate: rate, channels: 1,
    peakDb: db(peak), rmsDb: db(Math.sqrt(power / samples)), silent: peak === 0, audioShared: share}
  if (!share) return info
  const tag = (start: number, text: string) => Array.from(text).forEach((s, i) => view.setUint8(start+i, s.charCodeAt(0)))
  tag(0,'RIFF'); view.setUint32(4, pos - 8, true); tag(8,'WAVEfmt '); view.setUint32(16,16,true)
  view.setUint16(20,1,true); view.setUint16(22,1,true); view.setUint32(24,rate,true)
  view.setUint32(28,rate*2,true); view.setUint16(32,2,true); view.setUint16(34,16,true)
  tag(36,'data'); view.setUint32(40,pos-44,true)
  let text = ''
  for (let i = 0; i < pos; i += 16384) text += String.fromCharCode(...new Uint8Array(bytes, i, Math.min(16384, pos - i)))
  return {...info, wav: btoa(text)}
}

export async function execute(studio: Studio, op: Operation, signal: AbortSignal, ask: (review: Review) => Promise<boolean>, who = 'Remote agent') {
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
  if (op.action === 'presence') {
    if (op.status === 'done') return {cleared: true}
    if (!await approve({title:'Share your selection?', detail:'Send the selected track label, view, playback state and current bar to this chat.', confirm:'Share once'})) return declined
    if (op.track && !song.tracks.some(t => t.id === op.track)) return {error:'Choose a track label from the current song.'}
    return studio.presence()
  }
  if (op.action === 'github_status') {
    const state = githubStatus(song.slug)
    const file = state.linked ? linkFor(song.slug) : null
    const target = file ? file.owner + '/' + file.repo + ' · ' + file.branch + ' · ' + file.path : ''
    const detail = file
      ? 'Send your studio sign-in status and this file’s repository, branch, path and saved revision to the chat? This can reveal a private repository. '
      : 'Tell the chat whether this studio has a GitHub account connected and a save destination?'
    if (!await approve({title: 'Share GitHub details?', detail: detail + target, confirm: 'Share once'})) return declined
    // Only describe the reviewed link. Never query GitHub, enumerate other
    // projects or forward a login, access token or remembered destination.
    if (file) {
      const matchesSaved = await isSynced(code, file)
      unchanged()
      const current = linkFor(song.slug)
      if (!githubStatus(song.slug).linked || JSON.stringify(current) !== JSON.stringify(file))
        return {error: 'The GitHub link changed. Request the current details again.'}
      const {owner, repo, branch, path, commit, blob} = file
      return {studio: state, file: {owner, repo, branch, path, commit, blob, matchesSaved}}
    }
    return {studio: state, file: null}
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
      const result = await studio.write(op.code, who)
      return result.ok ? {applied: true, revision: await revision(op.code)} : {error: 'The edited draft failed to evaluate.'}
    }
    case 'gain': {
      if (!op.track || !trackIds().includes(op.track) || !Number.isInteger(op.percent) || op.percent! < 0 || op.percent! > 150)
        return {error: 'Choose an existing track and a gain from 0 to 150 percent.'}
      if (!await approve({title: 'Adjust the mix?', detail: 'Set ' + op.track + ' to ' + op.percent + '% in the mixer. This setting is saved in this browser.', confirm: 'Set gain'})) return declined
      setMix(op.track, {gain: op.percent! / 100})
      return {applied: true}
    }
    case 'audio': {
      const share = await approve({title: 'Send audio to the chat?', detail: 'Share up to five seconds starting at bar ' + bar + ', including any private sounds in the mix.', confirm: 'Send once'})
      if (!share && !op.firstTake) return declined
      const clip = await excerpt(code, bar, bars, signal, share)
      const created = op.firstTake ? {created: true, revision: await revision(code)} : {}
      unchanged()
      return {...created, ...clip}
    }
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
