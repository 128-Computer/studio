'use client'
// SPDX-License-Identifier: GPL-3.0-or-later
import {useEffect, useRef, useState} from 'react'
import {focusGuest, guestOrigin, type FrameMessage} from '../../lib/guest'
import GuestBanner from './GuestBanner'

// Someone else's song, run by the guest origin in a frame. This page keeps the
// notice and the choice; the frame only reports what song it holds.
export default function SandboxFrame({src, onKeep, onLeave, onSidebar}: {src: string, onKeep: (song: {code: string, title: string}) => void, onLeave: () => void, onSidebar: () => void}) {
  const frame = useRef<HTMLIFrameElement>(null)
  const [song, setSong] = useState<{code: string, title: string} | null>(null)
  const [loaded, setLoaded] = useState(false)
  const toggle = useRef(onSidebar)
  toggle.current = onSidebar
  useEffect(() => {
    setSong(null)
    setLoaded(false)
    // Back can leave the previous destination focused in the persistent sidebar.
    const previousLink = document.activeElement?.closest('.sidebar .sideRow, .sidebar .brandRow')
    let firstSong = true
    const late = setTimeout(() => setLoaded(true), 30000)
    const listen = (e: MessageEvent<FrameMessage>) => {
      if (e.origin !== guestOrigin() || e.source !== frame.current?.contentWindow) return
      if (e.data?.type === '128:song' && typeof e.data.code === 'string') {
        if (firstSong) {
          firstSong = false
          focusGuest(frame.current, previousLink)
        }
        setSong({code: e.data.code, title: String(e.data.title || '')})
        document.title = (e.data.title || 'Shared song') + ' · 128.computer'
      }
      if (e.data?.type === '128:sidebar') toggle.current()
    }
    addEventListener('message', listen)
    return () => { clearTimeout(late); removeEventListener('message', listen) }
  }, [src])
  return <div className="main sandboxMain">
    <GuestBanner onKeep={song?.code ? () => onKeep(song) : null} onLeave={onLeave}/>
    <div className="sandboxStage">
      <iframe ref={frame} key={src} src={src} aria-label="Shared song, in a sandbox" className="sandboxFrame" onLoad={() => setLoaded(true)}
        allow="autoplay; clipboard-write; fullscreen"
        sandbox="allow-scripts allow-same-origin allow-downloads allow-popups allow-popups-to-escape-sandbox allow-modals allow-forms"/>
      {!loaded && !song && <div className="openingCover sandboxWait">Opening song…</div>}
    </div>
  </div>
}
