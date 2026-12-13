'use client'
// Right-click menus. Spread `contextMenu(() => items)` (or the hook) on any
// element: it opens a menu at the pointer on right-click, on Shift+F10 or the
// menu key, and on a long press with touch or a pen. One host, mounted once
// (<ContextMenuHost/>), draws whichever menu is open with React Aria's Menu,
// so arrows, typeahead, Enter and Escape work as in any other menu.
//
// items: [{id?, label, onAction, danger?, disabled?, checked?, shortcut?} | '-' (separator) | null (skipped)]
//
// Inside text fields and code editors the browser's own menu is kept.
import {useEffect, useMemo, useRef, useSyncExternalStore} from 'react'
import {Popover as RACPopover, Menu as RACMenu, MenuItem, Separator} from 'react-aria-components'

const EDITABLE = 'input, textarea, select, [contenteditable=""], [contenteditable="true"], .editor'
const LONG_PRESS = 500

let current = null // {items, x, y, keyboard, label}
const subs = new Set<() => void>()
const set = v => { current = v; subs.forEach(f => f()) }
const subscribe = f => { subs.add(f); return () => { subs.delete(f) } }

export const closeContextMenu = () => set(null)
export function openContextMenu(items, {x, y, keyboard = false, label = 'Actions'}) {
  const list = (items ?? []).filter(Boolean)
  // No separators at the ends or twice in a row.
  const clean = list.filter((it, i) => it !== '-' || (i > 0 && i < list.length - 1 && list[i - 1] !== '-'))
  if (!clean.some(it => it !== '-')) return false
  set({items: clean, x, y, keyboard, label, key: Date.now()})
  return true
}

let lastLongPress = 0
let pressing = false // a touch long press is under way; it opens the menu itself

// A mouse pick fires on release; once the menu is gone the click that follows
// would land on whatever was under it (and open a song, say). Eat that click.
function swallowClick(ms = 350) {
  // A fresh press belongs to the next action, even if it comes immediately
  // after the menu opens a dialog or copies a path.
  const stop = () => {
    removeEventListener('click', eat, true)
    removeEventListener('pointerdown', stop, true)
    clearTimeout(timer)
  }
  const eat = ev => { stop(); ev.preventDefault(); ev.stopPropagation() }
  const timer = setTimeout(stop, ms)
  addEventListener('click', eat, true)
  addEventListener('pointerdown', stop, true)
}

// Event props for an element. getItems runs when the menu opens, so it always
// sees the latest state.
export function contextMenu(getItems, {label}: {label?: string} = {}) {
  return {
    'data-contextmenu': '',
    onContextMenu(e) {
      if (e.target.closest?.(EDITABLE)) return
      e.preventDefault()
      e.stopPropagation()
      if (pressing || Date.now() - lastLongPress < 800) return // the long press opens it
      const keyboard = e.clientX === 0 && e.clientY === 0 || e.button === -1
      let {clientX: x, clientY: y} = e
      if (keyboard) { const r = e.currentTarget.getBoundingClientRect(); x = r.left + 8; y = r.bottom }
      openContextMenu(getItems(e), {x, y, keyboard, label})
    },
    // Capture phase, because React Aria buttons stop pointerdown from bubbling.
    // Every menu on the way down registers; the outermost starts the timer and
    // the innermost one opens.
    onPointerDownCapture(e) {
      if (e.pointerType === 'mouse' || e.button !== 0 || e.target.closest?.(EDITABLE)) return
      const menus = e.nativeEvent.__menus ??= []
      menus.push({getItems, label, el: e.currentTarget})
      if (menus.length > 1) return
      const target = e.target, x0 = e.clientX, y0 = e.clientY
      pressing = true
      const done = () => { pressing = false; clearTimeout(timer); removeEventListener('pointermove', move); removeEventListener('pointerup', done); removeEventListener('pointercancel', done) }
      const move = ev => { if (Math.hypot(ev.clientX - x0, ev.clientY - y0) > 10) done() }
      const timer = setTimeout(() => {
        done()
        // Cancel the press that started this, as React Aria's useLongPress does,
        // and swallow the click that follows the lift.
        target.dispatchEvent(new PointerEvent('pointercancel', {bubbles: true}))
        swallowClick(700)
        lastLongPress = Date.now()
        if (navigator.vibrate) try { navigator.vibrate(8) } catch {}
        const m = menus[menus.length - 1]
        openContextMenu(m.getItems({currentTarget: m.el, target}), {x: x0, y: y0, label: m.label})
      }, LONG_PRESS)
      addEventListener('pointermove', move)
      addEventListener('pointerup', done)
      addEventListener('pointercancel', done)
    },
  }
}

export function useContextMenu(getItems, opts) {
  const fn = useRef(getItems)
  fn.current = getItems
  return useMemo(() => contextMenu(e => fn.current(e), opts), [opts?.label]) // eslint-disable-line react-hooks/exhaustive-deps
}

export function ContextMenuHost() {
  const menu = useSyncExternalStore(subscribe, () => current, () => null)
  const anchor = useRef(null)
  // A right-click outside an open menu closes it and opens the menu under the
  // pointer instead (the popover's underlay would otherwise get the event).
  useEffect(() => {
    if (!menu) return
    const onCtx = e => {
      if (e.target.closest?.('.contextMenu')) { e.preventDefault(); return }
      if (e.target.closest?.('[data-contextmenu]') || e.target.closest?.(EDITABLE)) return
      e.preventDefault()
      const {clientX: x, clientY: y} = e
      set(null)
      setTimeout(() => {
        const el = document.elementFromPoint(x, y)
        el?.dispatchEvent(new MouseEvent('contextmenu', {bubbles: true, cancelable: true, clientX: x, clientY: y, button: 2}))
      }, 30)
    }
    addEventListener('contextmenu', onCtx, true)
    addEventListener('blur', closeContextMenu)
    addEventListener('resize', closeContextMenu)
    return () => { removeEventListener('contextmenu', onCtx, true); removeEventListener('blur', closeContextMenu); removeEventListener('resize', closeContextMenu) }
  }, [menu])
  if (!menu) return null
  const byKey = new Map<string, import('./types').ContextItem | '-'>(menu.items.map((it, i) => [String(it.id ?? i), it]))
  const checks = menu.items.some(it => it !== '-' && it.checked != null) // line labels up when any item has a tick
  return <>
    <div ref={anchor} aria-hidden="true" style={{position: 'fixed', left: menu.x, top: menu.y, width: 1, height: 1, pointerEvents: 'none'}}/>
    <RACPopover key={menu.key} triggerRef={anchor} isOpen onOpenChange={o => { if (!o) set(null) }} placement="bottom start" offset={2} crossOffset={-1}
      containerPadding={8} className="popover contextMenu">
      <RACMenu className="menu" aria-label={menu.label} autoFocus={menu.keyboard ? 'first' : true}
        disabledKeys={[...byKey].filter(([, it]) => it !== '-' && it.disabled).map(([k]) => k)}
        onAction={k => { const it = byKey.get(String(k)); swallowClick(); set(null); if (it && it !== '-') it.onAction?.() }}>
        {[...byKey].map(([k, it]) => it === '-'
          ? <Separator key={k} className="menuSeparator"/>
          : <MenuItem key={k} id={k} textValue={it.label} className={'menuItem' + (it.danger ? ' danger' : '') + (checks ? ' checkable' : '')}>
            {checks && <span className="menuCheck" aria-hidden="true">{it.checked ? '✓' : ''}</span>}
            <span className="menuLabel">{it.label}</span>
            {it.shortcut && <kbd className="menuShortcut">{it.shortcut}</kbd>}
          </MenuItem>)}
      </RACMenu>
    </RACPopover>
  </>
}
