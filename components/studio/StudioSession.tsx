'use client'
// SPDX-License-Identifier: GPL-3.0-or-later
import {createContext, useCallback, useEffect, useLayoutEffect, useRef, useState, type ReactNode} from 'react'
import {toast} from 'sonner'
import {Button, Sheet} from '../ui'
import {isGuest, isFramed} from '../../lib/guest'
import {activity, execute, type Review} from '../../lib/agentSession'
import type {Operation} from '../../functions/_studio'

type Scope = 'source'|'audio'|'transport'|'gain'
const scopes: [Scope, string][] = [
  ['source', 'Read the full song code, including comments'],
  ['gain', 'Adjust track volumes in the mixer'],
  ['transport', 'Play out loud, pause and seek'],
  ['audio', 'Send short audio clips, including private sounds'],
]
const permission: Partial<Record<Operation['action'], Scope>> = {gain:'gain', read_code:'source', audio:'audio', play:'transport', pause:'transport', seek:'transport'}
type Connection = {writer: string, scopes: Scope[], target: string}
type Target = {id: string, title: string}
type Link = {approval: string, expires: number, measure: boolean}
type Question = Review & {scope?: Scope, answer: (allowed: boolean, remember?: boolean) => void}
type Status = {access: string, working: string, asking: boolean, connected: boolean, disconnect: () => void}
export const Session = createContext<Status>(null)
const channel = '128:studio-pair'
const send = async (body: object, signal?: AbortSignal) => {
  const res = await fetch('/api/studio', {method: 'POST', credentials: 'omit', cache: 'no-store',
    headers: {'content-type':'application/json'}, body: JSON.stringify(body), signal, keepalive: 'action' in body && body.action === 'disconnect'})
  const data = await res.json()
  if (!res.ok) throw Error(data.status === 'used' ? 'This link has already been used.' :
    data.status === 'expired' ? 'This link has expired.' : 'The studio could not connect.')
  return data
}
const end = (writer: string) => void send({action:'disconnect', writer}).catch(() => {})
const available = () => !isGuest() && !isFramed() && (location.origin === 'https://128.computer' || location.hostname === 'localhost')

export default function StudioSession({song, project, title, children}: {project:string, song: string | null, title: string, children: ReactNode}) {
  const [target, setTarget] = useState('')
  const [connection, setConnection] = useState<Connection>(null)
  const [extra, setExtra] = useState<Scope[]>([])
  const [working, setWorking] = useState('')
  const [question, setQuestion] = useState<Question>(null)
  const [link, setLink] = useState<Link>(null)
  const [searching, setSearching] = useState(false)
  const [peers, setPeers] = useState<Target[]>([])
  const [chosen, setChosen] = useState('')
  const [grants, setGrants] = useState<Scope[]>([])
  const [selecting, setSelecting] = useState(false)
  const [notice, setNotice] = useState('')
  const [pending, setPending] = useState(false)
  const [remember, setRemember] = useState(false)
  const [trust, setTrust] = useState(false)
  const active = useRef<AbortController>(null)
  const current = useRef('')
  const disconnect = useCallback(() => {
    active.current?.abort()
    setConnection(null)
    setExtra([])
    setWorking('')
    setQuestion(null)
  }, [])

  // Tab identity changes when this tab changes projects, even if two songs
  // share a title. Never write approval secrets to browser storage.
  useLayoutEffect(() => {
    disconnect()
    current.current = song && available() ? crypto.randomUUID() : ''
    setTarget(current.current)
    setChosen('')
    setTrust(false)
    return () => { active.current?.abort(); current.current = '' }
  }, [song, project, disconnect])

  useEffect(() => {
    if (!available()) return
    async function receive() {
      const key = location.hash.match(/^#connect=([0-9a-f]{64})$/)?.[1]
      if (!key) return
      history.replaceState(history.state, '', location.pathname + location.search)
      if (connection || pending || link) return setNotice('Finish the current connection first.')
      setPending(true)
      setSearching(true); setPeers([]); setGrants(scopes.map(([scope]) => scope)); setChosen(''); setSelecting(false)
      try {
        const data = await send({action:'inspect',approval:key})
        setLink({approval:key, expires:Date.now()+data.remaining, measure:data.initial === 'measure'})
      } catch (e) { setNotice(e.message) }
      finally { setPending(false) }
    }
    receive()
    addEventListener('hashchange', receive)
    return () => removeEventListener('hashchange', receive)
  }, [connection, pending, link])

  // Discovery is local to this browser profile. The relay never sees titles.
  // Only the selected song tab accepts the handoff after an explicit approval.
  useEffect(() => {
    if (!target || connection || !('BroadcastChannel' in window)) return
    const bus = new BroadcastChannel(channel)
    bus.onmessage = ({data}) => {
      if (data?.type === 'discover') bus.postMessage({type:'song', query:data.query, id:target, title})
      if (data?.type === 'grant' && typeof data.writer === 'string' && Array.isArray(data.scopes) && data.target === target && current.current === target) {
        bus.postMessage({type:'received',target})
        setConnection({writer:data.writer, scopes:data.scopes, target})
        bus.close()
      }
    }
    return () => bus.close()
  }, [target, title, connection])
  useEffect(() => {
    if (!link) return
    const expiry = setTimeout(() => { setLink(null); setNotice('This link has expired.') }, link.expires - Date.now())
    const bus = !target && !selecting && 'BroadcastChannel' in window ? new BroadcastChannel(channel) : null
    if (bus) {
      const query = crypto.randomUUID()
      bus.onmessage = ({data}) => {
        if (data?.type === 'song' && data.query === query)
          setPeers(list => [...list.filter(p => p.id !== data.id), {id:data.id,title:data.title}])
      }
      bus.postMessage({type:'discover',query})
    }
    const settled = setTimeout(() => setSearching(false), 350)
    return () => { clearTimeout(expiry); clearTimeout(settled); bus?.close() }
  }, [link, target, selecting])

  const options = target ? [{id:target,title}] : selecting ? [] : peers
  const selection = options.find(p => p.id === chosen) ?? (options.length === 1 ? options[0] : null)
  async function decide(allow: boolean) {
    if (pending || !link || allow && !selection) return
    setPending(true)
    setLink(null)
    try {
      const {writer} = await send({action:allow ? 'allow':'decline', approval:link.approval})
      if (!allow) return
      if (selection.id === current.current) {
        setConnection({writer,scopes:grants,target:selection.id})
        return
      }
      const bus = new BroadcastChannel(channel)
      const received = await new Promise<boolean>(resolve => {
        const timer = setTimeout(() => resolve(false), 5000)
        bus.onmessage = ({data}) => {
          if (data?.type === 'received' && data.target === selection.id) { clearTimeout(timer); resolve(true) }
        }
        bus.postMessage({type:'grant',target:selection.id, writer,scopes:grants})
      })
      bus.close()
      if (!received) { end(writer); return setNotice('That tab is no longer available. Ask for a new link.') }
      setNotice('Connected to ' + selection.title + '. Go back to that tab. You can close this one.')
    } catch (e) { setNotice(e.message) }
    finally { setPending(false) }
  }

  useEffect(() => {
    if (!connection || connection.target !== target) return
    const {writer} = connection
    const allowed = new Set(connection.scopes)
    const controller = new AbortController()
    const {signal} = controller
    active.current = controller
    signal.addEventListener('abort', () => end(writer), {once:true})
    let timer: ReturnType<typeof setTimeout>
    let delay = 1200
    let lastJob = ''
    let lastResult: unknown
    let errors = 0
    const check = () => {
      signal.throwIfAborted()
      if (current.current !== target || window.oneTwentyEight?.song().slug !== song) throw Error('Song changed')
    }
    const poll = async () => {
      try {
        const data = await send({action:'poll',writer}, signal)
        check()
        if (data.status === 'closed') return disconnect()
        if (data.status === 'queued') {
          const {job, operation: op} = data as {job: string, operation: Operation}
          if (lastJob !== job) {
            lastJob = job
            setWorking(activity[op.action])
            try {
              lastResult = await execute(window.oneTwentyEight, op, signal, review => {
                if (allowed.has(permission[op.action])) return Promise.resolve(true)
                setTrust(false)
                setRemember(!!permission[op.action])
                return new Promise<boolean>(resolve => {
                  const cancel = () => resolve(false)
                  signal.addEventListener('abort', cancel, {once:true})
                  const scope = permission[op.action]
                  setQuestion({...review,scope,answer(value, remember) {
                    if (value && remember && scope) {
                      allowed.add(scope)
                      setExtra(list => [...list, scope])
                    }
                    signal.removeEventListener('abort',cancel)
                    setQuestion(null)
                    resolve(value)
                  }})
                }).then(async granted => {
                  if (!granted) return false
                  // The agent may have disconnected while the sheet was open.
                  const pending = await send({action:'poll',writer}, signal)
                  check()
                  if (pending.status === 'queued' && pending.job === job) return true
                  disconnect()
                  return false
                })
              })
            } catch { lastResult = {error:'The studio could not complete that request. Check the current song.'} }
          }
          check()
          await send({action:'finish',writer,job,result:lastResult},signal)
          check()
          lastResult = null
          setWorking('')
          delay = 1200
        } else delay = Math.min(4500, delay * 1.2)
        errors = 0
      } catch {
        if (signal.aborted) return
        if (++errors >= 3) { toast.error('Agent disconnected. Ask for a new link.'); return disconnect() }
        delay = 2500
      }
      if (!signal.aborted) timer = setTimeout(poll, delay)
    }
    const timeout = setTimeout(disconnect, 60 * 60 * 1000)
    addEventListener('pagehide', disconnect)
    void poll()
    return () => {
      clearTimeout(timer); clearTimeout(timeout)
      removeEventListener('pagehide', disconnect)
      controller.abort()
    }
  }, [connection, target, song, disconnect])

  const choosing = link && !selection && !options.length
  return <Session.Provider value={{access: ['Measurements', ...(connection?.scopes ?? []), ...extra].join(' · '), working, asking: !!link || !!question, connected: !!connection, disconnect}}>
    {children}
    {link && !choosing && <Sheet label="Approve agent connection" onClose={() => decide(false)} className="agentApproval">
      <h2>{link.measure ? 'Let your agent check this mix?' : 'Connect your agent?'}</h2>
      {options.length > 1 && <select className="studioSelect" aria-label="Studio tab" value={chosen} onChange={e => setChosen(e.target.value)}>
        <option value="">Choose an open song…</option>
        {options.map((p,i) => <option key={p.id} value={p.id}>{p.title} · Tab {i+1}</option>)}
      </select>}
      <p>Connect {selection ? <b>{selection.title}</b> : 'one song'} for one hour. The agent can check the mix and analyze the score. New code always needs your review.</p>
      <fieldset><legend>Also allow this agent to</legend>
        {scopes.map(([scope,label]) => <label key={scope}><input type="checkbox" checked={grants.includes(scope)} onChange={e => setGrants(e.target.checked ? [...grants,scope] : grants.filter(s => s !== scope))}/>{label}</label>)}
      </fieldset>
      <p>Only approve a link you requested. Anyone with the session key can use these permissions. Close the song tab or disconnect to stop.</p>
      <footer><Button variant="quiet" onPress={() => decide(false)}>Decline</Button><Button variant="primary" isDisabled={!selection} onPress={() => decide(true)}>Allow for this song</Button></footer>
    </Sheet>}
    {choosing && !searching && !selecting && <Sheet label="Open a song" className="agentApproval" onClose={() => decide(false)}>
      <h2>Choose a song to connect</h2><p>Open a song in this tab, then review the request. Nothing is shared yet.</p>
      <footer><Button variant="quiet" onPress={() => decide(false)}>Decline</Button><Button variant="primary" onPress={() => setSelecting(true)}>Choose a song</Button></footer>
    </Sheet>}
    {notice && <Sheet label="Agent connection" className="agentApproval" onClose={() => setNotice('')}>
      <h2>Agent connection</h2><p>{notice}</p><footer><Button onPress={() => setNotice('')}>Done</Button></footer>
    </Sheet>}
    {question && <Sheet label={question.title} className="agentApproval" onClose={() => question.answer(false)}>
      <h2>{question.title}</h2><p>{question.detail}</p>
      {question.code && <pre tabIndex={0} className="connectBlock">{question.code}</pre>}
      {question.confirm === 'Trust and run' && <label><input type="checkbox" checked={trust} onChange={e => setTrust(e.target.checked)}/>I reviewed and trust this code</label>}
      {question.scope && <label><input type="checkbox" checked={remember} onChange={e => setRemember(e.target.checked)}/>Allow for the rest of this session</label>}
      <footer><Button variant="quiet" onPress={() => question.answer(false)}>Decline</Button>
        <Button variant="primary" isDisabled={question.confirm === 'Trust and run' && !trust} onPress={() => question.answer(true, remember)}>{remember ? 'Allow for session' : question.confirm}</Button></footer>
    </Sheet>}
  </Session.Provider>
}
