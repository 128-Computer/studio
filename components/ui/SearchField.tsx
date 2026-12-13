'use client'
import type {KeyboardEventHandler} from 'react'
import Icon from '../Icon'

type Props = {
  label: string
  placeholder?: string
  value: string
  onChange: (value: string) => void
  onKeyDown?: KeyboardEventHandler<HTMLInputElement>
  className?: string
}

export default function SearchField({label, placeholder = label, value, onChange, onKeyDown, className = ''}: Props) {
  return <label className={('search ' + className).trim()}>
    <Icon name="search" size={14}/>
    <input type="search" aria-label={label} placeholder={placeholder} value={value}
      onChange={e => onChange(e.target.value)} onKeyDown={onKeyDown}/>
  </label>
}
