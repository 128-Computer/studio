// SPDX-License-Identifier: AGPL-3.0-or-later
// Capture before React Aria handles Space on the last focused button. Enter
// still activates that button. Editors and controls with a local Space action
// keep the keystroke, including when a song is playing behind a dialog.
export function bindPlaybackSpace(toggle: () => void) {
  function down(e: KeyboardEvent) {
    if (e.code !== 'Space' && e.key !== ' ') return
    if (e.defaultPrevented || e.isComposing || e.metaKey || e.ctrlKey || e.altKey || e.shiftKey) return
    const target = e.target
    if (!(target instanceof Element)) return
    if (target instanceof HTMLElement && target.isContentEditable) return
    if (target.closest('textarea, select, input:not([type="range"]), [role="textbox"], [role="combobox"], [role="menu"], [role="listbox"], [role="checkbox"], [role="switch"], [data-studio-tour], .soundsPanelRow')) return
    if (target.closest('[role="dialog"]:not([aria-modal="false"])') && !target.closest('[data-rack-dialog] input[type="range"]')) return
    e.preventDefault()
    e.stopPropagation()
    if (!e.repeat) toggle()
  }
  window.addEventListener('keydown', down, true)
  return () => window.removeEventListener('keydown', down, true)
}
