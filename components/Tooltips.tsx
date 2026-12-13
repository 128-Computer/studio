'use client'
// Fallback tooltip layer. Buttons built from components/ui get their
// tooltips from components/ui/Tooltip (React Aria); this covers what is
// left with a plain `title`: section chips, the playhead, track names, the
// mixer knobs, the poster and visuals pages. Any element with a `title` (or
// `data-tip`) gets a styled tooltip instead of the browser's: a short delay
// on the first hover, then instant while you move across a toolbar, kept
// inside the window, and a trailing "(Key)" rendered as key caps.
import {useEffect, useLayoutEffect, useRef, useState} from 'react'

const DELAY = 520, WARM = 700, GAP = 7, EDGE = 8

export default function Tooltips({host}: {host?: Window}) {
  const [tip, setTip] = useState(null)
  const box = useRef(null)

  useEffect(() => { Reflect.set(window, '__128up', true); Reflect.get(window, '__ios128')?.() }, [])
  useEffect(() => {
    const target = host ?? window
    let el: HTMLElement | null = null, timer = 0, shownAt = 0, hiddenAt = -1e9
    function adopt(t) {
      const title = t.getAttribute('title')
      if (title == null) return
      t.dataset.tip = title
      t.removeAttribute('title')
      // The title was the accessible name for icon-only buttons; keep it.
      if (!t.getAttribute('aria-label') && !t.textContent.trim()) t.setAttribute('aria-label', title.replace(/\s*\([^)]*\)$/, ''))
    }
    // The face lives inside a scaled, clipped panel. Keep its readout here,
    // in the same viewport layer as help, and watch only the active control.
    const updates = new MutationObserver(render)
    function render() {
      if (!el?.isConnected) { hide(); return }
      const {tip: text = '', tipValue: value, tipHint: hint, active} = el.dataset
      const compact = value && active
      const keys = !value && text.match(/^(.*?)\s*\(([^)]+)\)$/)
      setTip({value, text: compact ? '' : keys ? keys[1] : text, hint: compact ? null : hint,
        keys: keys ? keys[2] : null, rect: el.getBoundingClientRect()})
    }
    function hide() {
      updates.disconnect()
      clearTimeout(timer)
      if (shownAt) hiddenAt = performance.now()
      shownAt = 0
      el = null
      setTip(null)
    }
    function show(t: HTMLElement | null, immediate = false) {
      const warm = shownAt || performance.now() - hiddenAt < WARM
      hide()
      if (!t) return
      adopt(t)
      if (!t.dataset.tip && !t.dataset.tipValue) return
      el = t
      const open = () => {
        shownAt = performance.now()
        if (t.dataset.tipValue) updates.observe(t, {attributes: true,
          attributeFilter: ['data-tip', 'data-tip-value', 'data-tip-hint', 'data-active']})
        render()
      }
      if (immediate) open()
      else timer = window.setTimeout(open, warm ? 0 : DELAY)
    }
    function over(e) {
      if (e.pointerType === 'touch' || e.buttons) return
      const t = e.target.closest?.('[title],[data-tip],[data-tip-value]')
      if (t !== el) show(t)
    }
    function drag(e) {
      const control = e.target.closest?.('[data-tip-value]')
      if (control?.hasAttribute('data-active')) show(control, true)
    }
    function focus(e) {
      const control = e.target.closest?.('[data-tip-value]')
      if (control && e.target.matches(':focus-visible')) show(control, true)
    }
    function key(e) {
      const control = e.target.closest?.('[data-tip-value]')
      if (control && /^(Arrow(Up|Down|Left|Right)|Home|End|PageUp|PageDown|Delete|Backspace)$/.test(e.key)) {
        if (control !== el || !shownAt) show(control, true)
      } else hide()
    }
    function out(e) { if (el?.contains(e.target) && !el.contains(e.relatedTarget)) hide() }
    target.addEventListener('pointerover', over, true)
    target.addEventListener('pointerout', out, true)
    target.addEventListener('pointerdown', hide, true)
    target.addEventListener('gotpointercapture', drag, true)
    target.addEventListener('lostpointercapture', hide, true)
    target.addEventListener('focusin', focus, true)
    target.addEventListener('focusout', out, true)
    target.addEventListener('keydown', key, true)
    target.addEventListener('resize', hide)
    target.addEventListener('scroll', hide, true)
    target.addEventListener('blur', hide)
    return () => {
      clearTimeout(timer)
      target.removeEventListener('pointerover', over, true)
      target.removeEventListener('pointerout', out, true)
      target.removeEventListener('pointerdown', hide, true)
      updates.disconnect()
      target.removeEventListener('gotpointercapture', drag, true)
      target.removeEventListener('lostpointercapture', hide, true)
      target.removeEventListener('focusin', focus, true)
      target.removeEventListener('focusout', out, true)
      target.removeEventListener('keydown', key, true)
      target.removeEventListener('resize', hide)
      target.removeEventListener('scroll', hide, true)
      target.removeEventListener('blur', hide)
    }
  }, [host])

  // Place below the target, or above when there's no room; clamp to the window.
  useLayoutEffect(() => {
    const b = box.current
    if (!tip || !b) return
    const {innerWidth, innerHeight} = host ?? window
    const {rect} = tip, w = b.offsetWidth, h = b.offsetHeight
    let top = rect.bottom + GAP
    let below = true
    if (top + h > innerHeight - EDGE) { top = rect.top - GAP - h; below = false }
    top = Math.max(EDGE, Math.min(innerHeight - EDGE - h, top))
    const left = Math.max(EDGE, Math.min(innerWidth - EDGE - w, rect.left + rect.width / 2 - w / 2))
    b.style.transform = `translate(${Math.round(left)}px, ${Math.round(top)}px)`
    b.dataset.side = below ? 'below' : 'above'
    b.style.visibility = 'visible'
  }, [tip, host])

  if (!tip) return null
  return <div ref={box} className="tooltip" role="tooltip" style={{visibility: 'hidden'}}>
    <span>
      {tip.value && <strong className="tooltipValue">{tip.value}</strong>}
      {tip.text && <span>{tip.text}</span>}
      {tip.hint && <span className="tooltipHint">{tip.hint}</span>}
    </span>
    {tip.keys && <span className="tooltipKeys">{tip.keys.split(/\s+/).map((k, i) => <kbd key={i}>{k}</kbd>)}</span>}
  </div>
}
