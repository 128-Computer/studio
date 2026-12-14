'use client'
// SPDX-License-Identifier: AGPL-3.0-or-later
import {createContext, useCallback, useEffect, useLayoutEffect, useRef, useState, type ReactNode} from 'react'
import {toast} from 'sonner'
import {Button, Sheet} from '../ui'
import {isGuest, isFramed} from '../../lib/guest'
import {validateSong} from '../../lib/song/validateSong'
import {downloadBlob} from '../../lib/exportSong'
import {activity, execute, type Review} from '../../lib/agentSession'
import type {Presence} from './useCollaboration'
import {diffSongs} from '../../lib/song/diff'
import type {Operation} from '../../functions/_studio'

type Scope = 'source'|'audio'|'transport'|'gain'
const scopes: [Scope, string][] = [
  ['source', 'Read song code, comments, selected track, view and playhead'],
  ['gain', 'Adjust track volumes in the mixer'],
  ['transport', 'Play out loud, pause and seek'],
  ['audio', 'Send short audio clips, including private sounds'],
]
const permission: Partial<Record<Operation['action'], Scope>> = {gain:'gain', read_code:'source', audio:'audio', play:'transport', pause:'transport', seek:'transport'}
type Connection = {who: string, writer: string, scopes: Scope[], target: string}
type Target = {id: string, title: string}
type Link = {who: string, approval: string, expires: number, measure: boolean, draft?: {code: string, title: string}}
type Question = Review & {scope?: Scope, answer: (allowed: boolean, remember?: boolean) => void}
type Status = {who: string, access: string, working: string, asking: boolean, connected: boolean, downloadClip?: () => void, disconnect: () => void}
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

export default function StudioSession({song, project, title, children, report, onGain}: {
  report: (p:Presence) => void, onGain: (who:string, track:string, percent:number) => void, project:string, song: string | null, title: string, children: ReactNode}) {
  const [target, setTarget] = useState('')
  const [connection, setConnection] = useState<Connection>(null)
  const [clip, setClip] = useState<string | null>(null)
  const [extra, setExtra] = useState<Scope[]>([])
  const [focus, setFocus] = useState<Presence>(null)
  const gain = useRef(onGain)
  gain.current = onGain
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
  useEffect(() => {
    if (!focus) return
    const timer = setTimeout(() => setFocus(null), 90_000)
    return () => clearTimeout(timer)
  }, [focus])
  useEffect(() => {
    report(connection ? {via:'remote', who:connection.who, at:focus?.at ?? Date.now(), connected:true,
      note:question ? 'Needs approval' : working || focus?.note, track:focus?.track} : null)
  }, [connection, focus, working, question, report])
  const disconnect = useCallback(() => {
    active.current?.abort()
    setFocus(null)
    setConnection(null)
    setClip(null)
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
        const expires = Date.now() + data.remaining
        let draft: Link['draft']
        if (data.initial === 'create') {
          const check = await validateSong(data.code)
          if (!check.ok || check.warnings.length) {
            await send({action:'decline',approval:key})
            return setNotice('The draft failed the song checks. Ask your chat to fix it and make a new link. ' + (check.errors[0] || check.warnings[0]))
          }
          draft = {code:data.code, title:check.summary.title}
          setTrust(false)
        }
        setLink({who:data.who || 'Remote agent', approval:key, expires, measure:data.initial === 'measure', draft})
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
        setConnection({who:data.who || 'Remote agent', writer:data.writer, scopes:data.scopes, target})
        bus.close()
      }
    }
    return () => bus.close()
  }, [target, title, connection])
  useEffect(() => {
    if (!link) return
    const expiry = setTimeout(() => { setLink(null); setNotice('This link has expired.') }, link.expires - Date.now())
    const bus = !link.draft && !target && !selecting && 'BroadcastChannel' in window ? new BroadcastChannel(channel) : null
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
    if (pending || !link || allow && (link.draft ? !trust : !selection)) return
    setPending(true)
    setLink(null)
    try {
      const action = !allow ? 'decline' : link.draft ? 'allow_create' : 'allow'
      const {writer} = await send({action, approval:link.approval})
      if (!allow) return
      if (link.draft) {
        try {
          const studio = window.oneTwentyEight
          const id = await studio.create(link.draft.code)
          const opened = studio.song()
          if (!current.current || opened.slug !== id || opened.code !== link.draft.code) throw Error('Draft changed')
          setConnection({who:link.who, writer, scopes:grants, target:current.current})
          toast('Song created. Keep this tab open and return to your chat.')
        } catch {
          end(writer)
          setNotice('Could not connect the new song. Check Your songs before requesting another link.')
        }
        return
      }
      if (selection.id === current.current) {
        setConnection({who:link.who, writer,scopes:grants,target:selection.id})
        return
      }
      const bus = new BroadcastChannel(channel)
      const received = await new Promise<boolean>(resolve => {
        const timer = setTimeout(() => resolve(false), 5000)
        bus.onmessage = ({data}) => {
          if (data?.type === 'received' && data.target === selection.id) { clearTimeout(timer); resolve(true) }
        }
        bus.postMessage({type:'grant',target:selection.id, who:link.who, writer,scopes:grants})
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
            if (op.action === 'gain' || op.action === 'propose_edit') {
              const diff = op.code && diffSongs(window.oneTwentyEight.song().code, op.code)
              const track = op.track || diff?.changed[0]
              setFocus(track ? {track, who:connection.who, at:Date.now()} : null)
            }
            try {
              lastResult = await execute(window.oneTwentyEight, op, signal, review => {
                if (op.action === 'presence' && allowed.has('source')) return Promise.resolve(true)
                if (allowed.has(permission[op.action])) return Promise.resolve(true)
                // Respect an unchecked audio scope without a second prompt.
                if (op.firstTake) return Promise.resolve(false)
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
              }, connection.who)
              check()
              if (op.action === 'presence' && lastResult && typeof lastResult === 'object' &&
                  !('error' in lastResult) && !('declined' in lastResult)) {
                if (op.status === 'done') setFocus(null)
                else if (op.track || op.note) setFocus({who:connection.who, at:Date.now(), track:op.track, note:op.note})
              }
              if (op.action === 'gain' && (lastResult as {applied?:boolean})?.applied)
                gain.current(connection.who, op.track, op.percent)
            } catch { lastResult = {error:'The studio could not complete that request. Check the current song.'} }
          }
          if (op.action === 'gain' || op.action === 'propose_edit') setFocus(null)
          check()
          await send({action:'finish',writer,job,result:lastResult},signal)
          check()
          if (lastResult && typeof lastResult === 'object' && 'wav' in lastResult && typeof lastResult.wav === 'string')
            setClip(lastResult.wav)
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

  const choosing = link && !link.draft && !selection && !options.length
  const downloadClip = clip ? () => downloadBlob(new Blob([Uint8Array.from(atob(clip), c => c.charCodeAt(0))], {type:'audio/wav'}), '128-clip.wav') : undefined
  return <Session.Provider value={{who:connection?.who, access: ['Measurements', ...(connection?.scopes ?? []), ...extra].join(' · '), working:working || focus?.note || '', asking: !!link || !!question, connected: !!connection, downloadClip, disconnect}}>
    {children}
    {link && !choosing && <Sheet label="Approve agent connection" onClose={() => decide(false)} className={link.draft ? 'agentApproval agentCreate' : 'agentApproval'}>
      {link.draft ? <>
        <h2>Create “{link.draft.title}”?</h2>
        <p>Save a new song in this browser and connect it to your chat for one hour. The studio checks the opening and shares up to five seconds if audio is enabled.</p>
        <p>This JavaScript can access the studio and connected files. Review it before running it.</p>
        <pre tabIndex={0} className="connectBlock">{link.draft.code}</pre>
        <label><input type="checkbox" checked={trust} onChange={e => setTrust(e.target.checked)}/>I reviewed and trust this code</label>
      </> : <>
      <h2>{link.measure ? 'Let your agent check this mix?' : 'Connect your agent?'}</h2>
      {options.length > 1 && <select className="studioSelect" aria-label="Studio tab" value={chosen} onChange={e => setChosen(e.target.value)}>
        <option value="">Choose an open song…</option>
        {options.map((p,i) => <option key={p.id} value={p.id}>{p.title} · Tab {i+1}</option>)}
      </select>}
      <p>Connect {selection ? <b>{selection.title}</b> : 'one song'} for one hour. The agent can check the mix and analyze the score. New code always needs your review.</p>
      </>}
      <fieldset><legend>Also allow {link.who === 'Remote agent' ? 'this agent' : link.who + ' (self-reported)'} to</legend>
        {scopes.map(([scope,label]) => <label key={scope}><input type="checkbox" checked={grants.includes(scope)} onChange={e => setGrants(e.target.checked ? [...grants,scope] : grants.filter(s => s !== scope))}/>{label}</label>)}
      </fieldset>
      <p>Only approve a link you requested. Anyone with the session key can use these permissions. Close the song tab or disconnect to stop.</p>
      <footer><Button variant="quiet" onPress={() => decide(false)}>Decline</Button><Button variant="primary" isDisabled={link.draft ? !trust : !selection} onPress={() => decide(true)}>{link.draft ? 'Create and connect' : 'Allow for this song'}</Button></footer>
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
