'use client'
// Edit a piece of text where it is: a song title, a section, a track name.
// Enter or clicking away saves, Escape cancels. The field sizes to its text.
import {useLayoutEffect, useRef, useState} from 'react'

export default function InlineEdit({value = '', onCommit, onCancel, label, className = '', placeholder, maxLength = 80, allowEmpty = false}: {value?: string, onCommit: (v: string) => void, onCancel?: () => void, label: string, className?: string, placeholder?: string, maxLength?: number, allowEmpty?: boolean}) {
  const [text, setText] = useState(value)
  const input = useRef(null)
  const done = useRef(false)
  useLayoutEffect(() => {
    const el = input.current
    el?.focus({preventScroll: true})
    el?.select()
  }, [])
  const finish = save => {
    if (done.current) return
    done.current = true
    const v = text.replace(/\s+/g, ' ').trim()
    if (save && (v || allowEmpty) && v !== value.trim()) onCommit?.(v)
    else onCancel?.()
  }
  return <input ref={input} className={('inlineEdit ' + className).trim()} value={text} aria-label={label} placeholder={placeholder} maxLength={maxLength}
    size={Math.max(4, (text || placeholder || '').length + 1)} spellCheck={false} autoComplete="off"
    onChange={e => setText(e.target.value)}
    onKeyDown={e => {
      e.stopPropagation()
      if (e.key === 'Enter') { e.preventDefault(); finish(true) }
      else if (e.key === 'Escape') { e.preventDefault(); finish(false) }
    }}
    onKeyUp={e => e.stopPropagation()}
    onPointerDown={e => e.stopPropagation()} onClick={e => e.stopPropagation()} onDoubleClick={e => e.stopPropagation()}
    onBlur={() => finish(true)}/>
}
