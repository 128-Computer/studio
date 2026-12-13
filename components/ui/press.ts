// After a mouse or touch press, give focus back to the page so the global
// keyboard shortcuts (Space, arrows, M, S…) keep working instead of acting
// on the button that was clicked. Keyboard presses keep focus where it is,
// and buttons inside a sheet or menu keep it so focus trapping holds.
export function releaseFocus(e) {
  if (e.pointerType === 'keyboard' || e.pointerType === 'virtual') return
  const el = e.target
  if (el?.closest?.('[role="dialog"], [role="menu"]')) return
  requestAnimationFrame(() => { if (document.activeElement === el) el.blur() })
}

export const withRelease = fn => e => { fn?.(e); releaseFocus(e) }
