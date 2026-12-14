'use client'
// SPDX-License-Identifier: AGPL-3.0-or-later
import {useEffect, useRef, useState} from 'react'
import {STICKERS, Sticker, listen, simulate} from './Stickers'

function download(svg, name) {
  const copy = svg.cloneNode(true)
  copy.removeAttribute('style')
  copy.removeAttribute('class')
  copy.setAttribute('width', 512)
  copy.setAttribute('height', 512)
  for (const el of copy.querySelectorAll('[style]')) { el.style.rotate = ''; el.style.translate = ''; el.style.scale = '' }
  const blob = new Blob(['<?xml version="1.0" encoding="UTF-8"?>\n' + new XMLSerializer().serializeToString(copy)], {type: 'image/svg+xml'})
  const a = document.createElement('a')
  a.href = URL.createObjectURL(blob)
  a.download = `128-computer-${name}.svg`
  a.click()
  setTimeout(() => URL.revokeObjectURL(a.href), 1000)
}

function Steps({on}) {
  const ref = useRef(null)
  useEffect(() => {
    if (!on) return
    let last = -1
    const off = listen((k, a) => {
      if (k !== 'beat' || !ref.current) return
      const cells = ref.current.children
      if (last >= 0) cells[last].classList.remove('lit')
      last = a % 4
      cells[last].classList.add('lit')
    })
    return () => { off(); for (const c of ref.current?.children ?? []) c.classList.remove('lit') }
  }, [on])
  return <span ref={ref} className="stickerSteps" aria-hidden="true"><i/><i/><i/><i/></span>
}

export default function StickerSheet() {
  const cells = useRef({})
  const [along, setAlong] = useState(false)
  useEffect(() => { simulate(along); return () => simulate(false) }, [along])
  return <>
    <div className="stickerPlayAlong">
      <button className={'button' + (along ? ' primary' : '')} aria-pressed={along} onClick={() => setAlong(v => !v)}>{along ? 'Stop' : 'Play along'}</button>
      <Steps on={along}/>
      <span className="stickerPlayNote">{along ? '128 BPM, no sound: kick, clap, hats, bass, a vocal and stabs.' : 'See how each sticker moves to the music, without sound.'}</span>
    </div>
    <div className="stickerSheet">
      {STICKERS.map(([id, label], i) => <div key={id} className="stickerCell" ref={el => { cells.current[id] = el }}>
        <Sticker name={id} size={112} tilt={[-6, 5, -3, 7, -8, 4, -5, 6, -2, 8, -7, 3][i % 12]} title={label} live/>
        <span>{label}</span>
        <button className="button" onClick={() => download(cells.current[id].querySelector('svg'), id)}>Download SVG</button>
      </div>)}
    </div>
  </>
}
