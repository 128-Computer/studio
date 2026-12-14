'use client'
// SPDX-License-Identifier: AGPL-3.0-or-later
import {useEffect, useLayoutEffect, useRef, useState} from 'react'
import {createPortal} from 'react-dom'
import {toast} from 'sonner'
import {STICKERS, Sticker} from './Stickers'
import {contextMenu} from '../ui/ContextMenu'

type Placed = {
  id: string
  name: string
  x: number
  y: number
  tilt: number
  size?: number
  pin?: {sel: string, top: number}
}

const KEY = '128.stickers'
const SEED = [
  {id: 's1', name: 'badge', x: .58, y: .035, tilt: -12, size: 76},
  {id: 's2', name: 'computer', x: .645, y: .05, tilt: 8, size: 84},
  {id: 's3', name: 'drummer', x: .71, y: .03, tilt: -6, size: 82},
]
const SEED_NARROW = [{id: 'n1', name: 'drummer', x: .74, y: .78, tilt: -8, size: 64}]
// Default stickers left near the top belong in the header slot; ones moved down the page keep their place.
const defaults = [...SEED, ...SEED_NARROW]
function isDefault(s: Placed) {
  return !s.pin && defaults.some(d => d.id === s.id && (d.x === s.x && d.y === s.y || s.y < .12))
}
const narrow = () => matchMedia('(max-width: 760px)').matches
const sizeOf = (s: {size?: number}) => narrow() ? 64 : s.size ?? 88
// Keep the whole sticker, and its remove button, inside the board.
function clampTo(r: {width: number, height: number} | undefined, size: number, x: number, y: number) {
  if (!r?.width || !r?.height) return {x, y}
  const mx = Math.max(0, 1 - size / r.width), my = Math.max(0, 1 - size / r.height)
  return {x: Math.min(mx, Math.max(0, x)), y: Math.min(my, Math.max(0, y))}
}

// A sticker dropped on the library is pinned to it: it scrolls up and down
// with the page and only shows there. Everywhere else stickers stay put.
const AREA = '.welcome'
function areaAt(cx: number, cy: number) {
  const el = document.querySelector(AREA), b = el?.getBoundingClientRect()
  return b && cx >= b.left && cx <= b.right && cy >= b.top && cy <= b.bottom ? {sel: AREA, top: el.scrollTop} : null
}
function placement(s: Placed, boardRect: {top: number, height: number}): {style?: import('react').CSSProperties} {
  if (s.pin?.sel !== AREA) return {}
  const el = document.querySelector(AREA)
  if (!el) return {style: {display: 'none'}}
  const dy = s.pin.top - el.scrollTop
  const a = el.getBoundingClientRect(), y = boardRect.top + s.y * boardRect.height + dy, size = s.size ?? 88
  const t = Math.max(0, a.top - y), b = Math.max(0, y + size - a.bottom)
  return {style: {translate: `0 ${dy}px`, clipPath: `inset(${t ? t + 'px' : '-60px'} -60px ${b ? b + 'px' : '-60px'} -60px)`, visibility: t >= size || b >= size ? 'hidden' : undefined}}
}
const keyFor = () => narrow() ? KEY + '.narrow' : KEY
const load = () => { const seed = narrow() ? SEED_NARROW : SEED; try { return JSON.parse(localStorage.getItem(keyFor())) ?? seed } catch { return seed } }

export default function StickerBoard({home, tray, onCloseTray, onOpenTray = () => {}}) {
  const [slot, setSlot] = useState<HTMLElement | null>(null)
  useLayoutEffect(() => {
    setSlot(home ? document.querySelector<HTMLElement>('.welcomeStickers') : null)
  }, [home])
  const [items, setItems] = useState<Placed[]>(null)
  const [drag, setDrag] = useState(null)
  const board = useRef(null), bin = useRef(null)
  const pinned = items?.some(s => s.pin?.sel === AREA)
  const [, setScrolled] = useState(0)
  useEffect(() => {
    if (!pinned) return
    let raf = 0
    const on = () => { if (!raf) raf = requestAnimationFrame(() => { raf = 0; setScrolled(n => n + 1) }) }
    addEventListener('scroll', on, true)
    addEventListener('resize', on)
    return () => { removeEventListener('scroll', on, true); removeEventListener('resize', on); cancelAnimationFrame(raf) }
  }, [pinned])
  useEffect(() => setItems(load()), [])
  // Incoming state belongs to another tab. Only persist local edits.
  const incoming = useRef<Placed[]>(null)
  useEffect(() => {
    if (!items || items === incoming.current) return
    const text = JSON.stringify(items)
    try { if (localStorage.getItem(keyFor()) !== text) localStorage.setItem(keyFor(), text) } catch {}
  }, [items])
  useEffect(() => {
    const sync = (e: StorageEvent) => {
      if (e.key !== keyFor()) return
      try {
        const next = JSON.parse(e.newValue ?? '[]')
        if (!Array.isArray(next)) return
        incoming.current = next
        setItems(next)
      } catch {}
    }
    addEventListener('storage', sync)
    return () => removeEventListener('storage', sync)
  }, [])

  const update = (id, patch) => setItems(list => list.map(s => s.id === id ? {...s, ...patch} : s))
  const restore = (before: Placed[]) => setItems(before)
  const remove = id => setItems(list => {
    const gone = list.find(s => s.id === id)
    if (!gone) return list
    const label = STICKERS.find(x => x[0] === gone.name)?.[1] ?? 'Sticker'
    queueMicrotask(() => toast(`Removed ${label}`, {id: 'sticker-removed', duration: 8000, action: {label: 'Undo', onClick: () => restore(list)}}))
    return list.filter(s => s.id !== id)
  })
  const clear = () => setItems(list => {
    if (!list.length) return list
    queueMicrotask(() => toast(`Removed ${list.length === 1 ? 'the sticker' : 'all ' + list.length + ' stickers'}`, {id: 'sticker-removed', duration: 8000, action: {label: 'Undo', onClick: () => restore(list)}}))
    return []
  })
  const front = id => setItems(list => { const it = list.find(s => s.id === id); return it ? [...list.filter(s => s.id !== id), it] : list })
  const add = (name, at) => {
    const id = 's' + Date.now().toString(36) + Math.random().toString(36).slice(2, 5)
    const size = PLACED()
    const r = board.current?.getBoundingClientRect()
    const {x, y} = clampTo(r, size, at?.x ?? .35 + Math.random() * .3, at?.y ?? .3 + Math.random() * .3)
    const pin = r && areaAt(r.left + x * r.width + size / 2, r.top + y * r.height + size / 2)
    setItems(list => [...list, {id, name, x, y, tilt: Math.round(Math.random() * 24 - 12), size: 88, ...(pin && {pin})}])
  }

  // Convert the inline sticker to board coordinates only when the user moves it.
  function fromSlot(el: HTMLElement, s: Placed) {
    const r = board.current.getBoundingClientRect(), b = el.getBoundingClientRect()
    const size = narrow() ? 64 : s.size ?? 88
    return {...s, x: (b.left - r.left + (b.width - size) / 2) / r.width,
      y: (b.top - r.top + (b.height - size) / 2) / r.height}
  }

  function grab(e, s) {
    if (e.button !== 0 || e.target.closest('.stickerRemove')) return
    e.preventDefault()
    const inline = isDefault(s)
    // The inline element unmounts as soon as it moves. Keep capture on the board.
    const el = inline ? board.current : e.currentTarget
    if (inline) s = fromSlot(e.currentTarget, s)
    try { el.setPointerCapture(e.pointerId) } catch {}
    e.currentTarget.focus({preventScroll: true})
    const r = board.current.getBoundingClientRect()
    if (!s.pin && !inline) s = {...s, ...clampTo(r, sizeOf(s), s.x, s.y)}
    const el0 = s.pin?.sel === AREA && document.querySelector(AREA)
    if (el0) { s = {...s, y: s.y + (s.pin.top - el0.scrollTop) / r.height}; update(s.id, {y: s.y, pin: undefined}) }
    const dx = e.clientX - (r.left + s.x * r.width), dy = e.clientY - (r.top + s.y * r.height)
    let moved = false
    const overBin = (cx, cy) => {
      const b = bin.current?.getBoundingClientRect()
      return !!b && cx > b.left - 20 && cx < b.right + 20 && cy > b.top - 20 && cy < b.bottom + 20
    }
    const move = ev => {
      if (!moved && Math.hypot(ev.clientX - e.clientX, ev.clientY - e.clientY) < 3) return
      moved = true
      update(s.id, clampTo(r, sizeOf(s), (ev.clientX - dx - r.left) / r.width, (ev.clientY - dy - r.top) / r.height))
      setDrag({id: s.id, overBin: overBin(ev.clientX, ev.clientY)})
    }
    const up = ev => {
      el.removeEventListener('pointermove', move)
      el.removeEventListener('pointerup', up)
      el.removeEventListener('pointercancel', up)
      if (inline && !moved) return
      if (moved && overBin(ev.clientX, ev.clientY)) remove(s.id)
      else setItems(list => list.map(it => {
        if (it.id !== s.id) return it
        const size = narrow() ? 64 : it.size ?? 88
        const pin = areaAt(r.left + it.x * r.width + size / 2, r.top + it.y * r.height + size / 2)
        return pin ? {...it, pin} : {...it, pin: undefined}
      }))
      setDrag(null)
    }
    el.addEventListener('pointermove', move)
    el.addEventListener('pointerup', up)
    el.addEventListener('pointercancel', up)
  }

  function key(e, s) {
    const step = e.shiftKey ? .05 : .01
    const moves = {ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, -step], ArrowDown: [0, step]}
    if (e.key === 'Delete' || e.key === 'Backspace') { e.preventDefault(); e.stopPropagation(); remove(s.id) }
    else if (moves[e.key]) {
      e.preventDefault()
      e.stopPropagation()
      if (isDefault(s)) {
        s = fromSlot(e.currentTarget, s)
        requestAnimationFrame(() => board.current?.querySelector(`[data-sticker="${s.id}"]`)?.focus({preventScroll: true}))
      }
      update(s.id, clampTo(board.current?.getBoundingClientRect(), sizeOf(s), s.x + moves[e.key][0], s.y + moves[e.key][1]))
    }
    else if (e.key === '[' || e.key === ']') { e.stopPropagation(); update(s.id, {tilt: s.tilt + (e.key === ']' ? 8 : -8)}) }
  }

  const br = board.current?.getBoundingClientRect() ?? {left: 0, top: 0, width: 1, height: 1}
  const menuFor = (s: Placed) => contextMenu(() => [
    {label: 'Remove sticker', onAction: () => remove(s.id)},
    '-',
    {label: 'Bring to front', onAction: () => front(s.id)},
    {label: 'Rotate left', shortcut: '[', onAction: () => update(s.id, {tilt: s.tilt - 8})},
    {label: 'Rotate right', shortcut: ']', onAction: () => update(s.id, {tilt: s.tilt + 8})},
    !narrow() && {label: 'Bigger', disabled: (s.size ?? 88) >= 160, onAction: () => update(s.id, {size: Math.min(160, (s.size ?? 88) + 16)})},
    !narrow() && {label: 'Smaller', disabled: (s.size ?? 88) <= 48, onAction: () => update(s.id, {size: Math.max(48, (s.size ?? 88) - 16)})},
    '-',
    {label: 'Add more stickers…', onAction: onOpenTray},
    items.length > 1 && {label: 'Remove all stickers', danger: true, onAction: clear},
  ], {label: 'Sticker'})
  return <>
    <div ref={board} className="stickerBoard" aria-label="Stickers">
      {items?.map(s => {
        const inline = isDefault(s)
        if (inline && !slot) return null
        const sticker = <div key={s.id} data-sticker={s.id} className={'placedSticker' + (drag?.id === s.id ? ' dragging' : '')} tabIndex={0}
          role="group" aria-label={`${STICKERS.find(x => x[0] === s.name)?.[1] ?? s.name} sticker. Drag to move, Delete to remove.`}
          style={inline ? undefined : (p => ({left: p.x * 100 + '%', top: p.y * 100 + '%', ...(drag?.id === s.id ? null : placement(s, br).style)}))(s.pin ? s : clampTo(br, sizeOf(s), s.x, s.y))}
          {...menuFor(s)}
          onPointerDown={e => grab(e, s)} onKeyDown={e => key(e, s)}
          onWheel={e => { e.preventDefault(); update(s.id, {tilt: s.tilt + Math.sign(e.deltaY) * 6}) }}>
          <Sticker name={s.name} size={s.size} tilt={s.tilt} live/>
          <button className="stickerRemove" onPointerDown={e => e.stopPropagation()} onClick={e => { e.stopPropagation(); remove(s.id) }} aria-label="Remove sticker">×</button>
        </div>
        return inline ? createPortal(sticker, slot, s.id) : sticker
      })}
      {drag && <div ref={bin} className={'stickerBin' + (drag.overBin ? ' over' : '')}>Drop here to remove</div>}
    </div>
    {tray && <Tray board={board} onAdd={add} onClear={clear} onClose={onCloseTray}/>}
  </>
}

const PLACED = () => narrow() ? 64 : 88

function Tray({board, onAdd, onClear, onClose}) {
  const panel = useRef(null), ghost = useRef(null), pt = useRef({x: 0, y: 0})
  const [pos, setPos] = useState(null)
  const [dragging, setDragging] = useState(null)

  useLayoutEffect(() => {
    const place = () => {
      if (narrow()) return setPos({drawer: true})
      const a = document.querySelector('[data-sticker-anchor]') ?? document.querySelector('.sideFooterIcon[aria-label="Stickers"], button[aria-label="Stickers"]')
      const r = a?.getBoundingClientRect(), side = a?.closest('.sidebar')?.getBoundingClientRect()
      if (!r || !r.width) return setPos({left: 16, bottom: 16})
      setPos({left: Math.round((side?.right ?? r.right) + 10), bottom: Math.max(8, Math.round(innerHeight - r.bottom - 6))})
    }
    place()
    addEventListener('resize', place)
    return () => removeEventListener('resize', place)
  }, [])

  useEffect(() => {
    const key = e => { if (e.key === 'Escape' && !e.defaultPrevented) { e.preventDefault(); onClose() } }
    addEventListener('keydown', key)
    return () => removeEventListener('keydown', key)
  }, [onClose])

  function down(e, name) {
    if (e.pointerType === 'mouse' && e.button !== 0) return
    e.preventDefault()
    const el = e.currentTarget
    try { el.setPointerCapture(e.pointerId) } catch {}
    const sx = e.clientX, sy = e.clientY
    let moved = false
    const size = PLACED()
    const show = ev => { pt.current = {x: ev.clientX - size / 2, y: ev.clientY - size / 2}; if (ghost.current) ghost.current.style.translate = `${pt.current.x}px ${pt.current.y}px` }
    const move = ev => {
      if (!moved && Math.hypot(ev.clientX - sx, ev.clientY - sy) < 5) return
      show(ev)
      if (!moved) { moved = true; setDragging(name) }
    }
    const end = ev => {
      el.removeEventListener('pointermove', move)
      el.removeEventListener('pointerup', end)
      el.removeEventListener('pointercancel', end)
      setDragging(null)
      if (ev.type === 'pointercancel') return
      if (!moved) return onAdd(name)
      const r = board.current?.getBoundingClientRect(), t = panel.current?.getBoundingClientRect()
      const inTray = t && ev.clientX >= t.left && ev.clientX <= t.right && ev.clientY >= t.top && ev.clientY <= t.bottom
      if (!r || inTray || ev.clientX < r.left || ev.clientX > r.right || ev.clientY < r.top || ev.clientY > r.bottom) return
      onAdd(name, {
        x: Math.max(-.02, Math.min(.98, (ev.clientX - r.left - size / 2) / r.width)),
        y: Math.max(-.02, Math.min(.98, (ev.clientY - r.top - size / 2) / r.height)),
      })
    }
    el.addEventListener('pointermove', move)
    el.addEventListener('pointerup', end)
    el.addEventListener('pointercancel', end)
  }

  if (!pos) return null
  const style = pos.drawer ? undefined : {left: pos.left, bottom: pos.bottom}
  return createPortal(<>
    <div ref={panel} className={'stickerTray' + (pos.drawer ? ' drawer' : '')} style={style} role="dialog" aria-label="Stickers">
      <header>
        <h2>Stickers</h2>
        <button className="stickerTrayClose" onClick={onClose} aria-label="Close stickers">×</button>
      </header>
      <p>Drag one onto the page, or click to add it. They play along with the music.</p>
      <div className="stickerTrayGrid">
        {STICKERS.map(([id, label]) => <button key={id} className={dragging === id ? 'lifted' : undefined} title={label}
          onPointerDown={e => down(e, id)} onClick={e => { if (e.detail === 0) onAdd(id) }}>
          <Sticker name={id} size={pos.drawer ? 48 : 60}/><span>{label}</span>
        </button>)}
      </div>
      <div className="stickerTrayFoot">
        <button className="button quiet" onClick={onClear}>Remove all</button>
        <a className="button quiet" href="/stickers">Download the pack</a>
      </div>
    </div>
    {dragging && <div ref={ghost} className="stickerGhost" aria-hidden="true" style={{translate: `${pt.current.x}px ${pt.current.y}px`}}><Sticker name={dragging} size={PLACED()} tilt={-6}/></div>}
  </>, document.body)
}
