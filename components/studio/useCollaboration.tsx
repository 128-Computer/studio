'use client'
// SPDX-License-Identifier: AGPL-3.0-or-later
import {useCallback, useEffect, useLayoutEffect, useRef, useState} from 'react'
import {toast} from 'sonner'
import {diffSongs, describe} from '../../lib/song/diff'
import {getSettings} from '../../lib/storage/settings'
import type {AgentFocus} from '../../lib/studioApi'

export type Presence = AgentFocus & {who: string, at: number, via?: string, connected?: boolean}
export type Change = ReturnType<typeof diffSongs> & {id: number, at: number, who: string, text: string}
const lifetime = 90_000
const clean = (s: unknown, n: number) => typeof s === 'string' ? s.replace(/[\u0000-\u001f\u202a-\u202e\u2066-\u2069]/g,'').trim().slice(0,n) : ''

// Shared by file changes, the browser API, paired edits and sibling tabs.
export function announceEdit(before: string, after: string, who: string, names: Record<string,string>,
  add: (entry: Change) => void, select: (track:string) => void, gain?: {track:string, percent:number}) {
  if (before === after && !gain) return
  const d = gain ? {added:[], removed:[], changed:[gain.track], lines:[], names} : diffSongs(before, after)
  const at = Date.now()
  const text = gain ? 'set ' + (names[gain.track] || gain.track) + ' to ' + gain.percent + '%' : describe(d, names)
  const first = d.added[0] ?? d.changed[0]
  add({...d, id:at, at, who, text})
  if (getSettings().agentToasts) toast(<><b>{who}</b> {text}</>, {id:'edit-' + at,
    action:first ? {label:'Show', onClick:() => select(first)} : undefined})
}

export function useCollaboration(project: string, diskAgent: Presence) {
  const [browser, setBrowser] = useState<Presence>(null)
  const [remote, setRemote] = useState<Presence>(null)
  const [peer, setPeer] = useState<Presence>(null)
  const notify = useRef<() => void>(null)
  const here = [browser, remote, diskAgent].filter(Boolean).sort((a,b) => b.at-a.at)[0] ?? null
  const local = useRef<Presence>(null)
  local.current = here
  const report = useCallback((focus:AgentFocus) => {
    setBrowser(focus.status === 'done' ? null : {via:'browser', who:clean(focus.who,40) || 'Browser agent',
      track:clean(focus.track,100), note:clean(focus.note,120), at:Date.now()})
  }, [])
  useEffect(() => {
    if (!browser) return
    const t = setTimeout(() => setBrowser(null), lifetime)
    return () => clearTimeout(t)
  }, [browser])

  // Presence is ephemeral and project-scoped. Never send code, credentials,
  // transport commands or grants over this channel. One tab owns the session.
  useLayoutEffect(() => {
    setBrowser(null); setRemote(null); setPeer(null)
    if (!project || !('BroadcastChannel' in window)) return
    const bus = new BroadcastChannel('128:activity:' + project)
    const id = crypto.randomUUID()
    const peers = new Map<string,Presence>()
    let expiry: ReturnType<typeof setTimeout>
    function refresh() {
      clearTimeout(expiry)
      for (const [key,p] of peers) if (Date.now()-p.at >= lifetime) peers.delete(key)
      const latest = Array.from(peers.values()).sort((a,b) => b.at-a.at)[0]
      setPeer(latest ?? null)
      if (latest) expiry = setTimeout(refresh, Math.max(1, lifetime-(Date.now()-latest.at)))
    }
    const publish = () => {
      const p = local.current
      bus.postMessage({id, agent:p ? {who:p.who, note:p.note, track:p.track, connected:p.connected} : null})
    }
    bus.onmessage = ({data}) => {
      if (data?.hello) { if (local.current) publish(); return }
      if (typeof data?.id !== 'string') return
      const p = data.agent, who = clean(p?.who,40)
      if (!who) peers.delete(data.id)
      else peers.set(data.id, {via:'tab', who, track:clean(p.track,100), note:clean(p.note,120), connected:p.connected === true, at:Date.now()})
      refresh()
    }
    bus.postMessage({hello:true})
    const leave = () => bus.postMessage({id,agent:null})
    addEventListener('pagehide',leave)
    notify.current = publish
    return () => {
      removeEventListener('pagehide',leave)
      clearTimeout(expiry); leave(); bus.close(); notify.current = null
    }
  }, [project])
  useEffect(() => {
    const publish = () => notify.current?.()
    publish()
    if (!here) return
    const t = setInterval(publish,30_000)
    return () => clearInterval(t)
  }, [here,project])
  const active = [here,peer].filter(Boolean).sort((a,b) => Number(!!b.track)-Number(!!a.track) || b.at-a.at)[0] ?? null
  return {active, browser, peer, report, setRemote}
}
