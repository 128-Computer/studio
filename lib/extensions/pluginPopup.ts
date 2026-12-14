'use client'
// SPDX-License-Identifier: AGPL-3.0-or-later
// Open synchronously in the click handler. The studio renders into this
// document through a portal. There is no second player, editor or import.
export function pluginPopup(title: string, aspect: number, onClose: () => void) {
  const width = Math.min(840, Math.max(340, screen.availWidth - 80))
  const height = Math.min(screen.availHeight - 100, Math.round((width - 24) / (aspect || 2) + 56))
  const child = window.open('', '_blank', `popup=yes,resizable=yes,width=${width},height=${Math.max(height, 240)}`)
  if (!child || child.closed) return null
  const doc = child.document
  child.opener = null
  doc.title = title
  doc.documentElement.lang = document.documentElement.lang
  const copyTheme = () => {
    doc.documentElement.dataset.theme = document.documentElement.dataset.theme || 'light'
  }
  copyTheme()
  const theme = new MutationObserver(copyTheme)
  theme.observe(document.documentElement, {attributes: true, attributeFilter: ['data-theme']})
  for (const el of document.head.querySelectorAll('style,link[rel="stylesheet"]')) {
    // A blank document can paint before its linked stylesheets load.
    // Reuse the parsed same-origin CSS so the first knob is already usable.
    if (el instanceof HTMLLinkElement && el.sheet && new URL(el.href).origin === location.origin) {
      const style = doc.createElement('style')
      style.textContent = Array.from(el.sheet.cssRules, rule => rule.cssText).join('\n')
      doc.head.appendChild(style)
    } else doc.head.appendChild(el.cloneNode(true))
  }
  const mount = doc.createElement('div')
  doc.body.appendChild(mount)
  const dispose = () => {
    theme.disconnect()
    child.removeEventListener('pagehide', onClose)
    if (!child.closed) child.close()
  }
  child.addEventListener('pagehide', onClose, {once: true})
  return {child, mount, dispose}
}
