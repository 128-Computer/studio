'use client'
import {useEffect, useLayoutEffect, useState} from 'react'

const STEP = 520
const LINGER = 5000

export default function AgentCursor({target, expandedRows, rowsRef, scrollerRef, headerW, rowH}) {
  const tracks = target?.tracks?.length ? target.tracks.slice(-8) : target?.track ? [target.track] : []
  const [step, setStep] = useState(0)
  const [pos, setPos] = useState(null)
  const [gone, setGone] = useState(null)
  const [, tick] = useState(0)

  useEffect(() => {
    setStep(0)
    if (tracks.length < 2) return
    let i = 0
    const t = setInterval(() => { i++; setStep(i); if (i >= tracks.length - 1) clearInterval(t) }, STEP)
    return () => clearInterval(t)
  }, [target?.at]) // eslint-disable-line react-hooks/exhaustive-deps

  const touring = step < tracks.length - 1
  const track = tracks[Math.min(step, tracks.length - 1)]

  useEffect(() => {
    if (!target || target.working || touring) return
    const t = setTimeout(() => tick(n => n + 1), Math.max(0, target.at + tracks.length * STEP + LINGER + 50 - Date.now()))
    return () => clearTimeout(t)
  }, [target?.at, target?.working, touring]) // eslint-disable-line react-hooks/exhaustive-deps

  useLayoutEffect(() => {
    if (!track || !rowsRef.current) return
    const row = rowsRef.current.querySelector(`[data-track="${CSS.escape(track)}"]`)
    if (!row) { setPos(null); return }
    const left = (scrollerRef.current?.scrollLeft ?? 0) + headerW + 36
    setPos(p => ({x: p && Math.abs(p.x - left) < 400 ? p.x : left, y: row.offsetTop + rowH * .5, name: row.querySelector('.trackName')?.textContent}))
  }, [track, target?.at, expandedRows, rowH, headerW, rowsRef, scrollerRef])

  if (!target || !pos || gone === target.at) return null
  const done = !target.working && !touring && Date.now() - target.at > tracks.length * STEP + LINGER
  const label = touring ? (pos.name ? 'on ' + pos.name : null) : target.label
  return <div className={'agentCursor' + (done ? ' done' : '') + (target.working ? ' working' : '')}
    style={{transform: `translate(${pos.x}px, ${pos.y}px)`}}>
    <svg width="18" height="20" viewBox="0 0 18 20" aria-hidden="true"><path d="M1.5 1.5 L16 9.2 L9.4 10.6 L6.3 17.6 Z" fill="var(--agent)" stroke="#0c0c0d" strokeWidth="1.5" strokeLinejoin="round"/></svg>
    <div className="agentTag" key={target.at}>
      <b>{target.who}</b>
      {label && <span>{label}</span>}
      {target.working && <i className="agentDots"><i/><i/><i/></i>}
      <button className="agentTagClose" aria-label="Dismiss" onClick={() => setGone(target.at)}>×</button>
    </div>
  </div>
}
