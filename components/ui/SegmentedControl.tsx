'use client'
import type {Item, Tip} from './types'
// One-of-several picker: the toolbar's view switch, track height, the phone
// tab bar. Arrow keys move between segments when one has keyboard focus.
// items: [{id, label, icon?, tooltip?, shortcut?, hideLabel?}]
import {ToggleButtonGroup, ToggleButton} from 'react-aria-components'
import {releaseFocus} from './press'
import Tooltip from './Tooltip'

export default function SegmentedControl({label, value, onChange, items, className = 'segmented', placement}: {label: string, value: string, onChange: (id: string) => void, items: (Omit<Item, 'id'> & Tip & {id: string, icon?: React.ReactNode, hideLabel?: boolean})[], className?: string, placement?: Tip['placement']}) {
  return <ToggleButtonGroup className={className} aria-label={label} selectionMode="single" disallowEmptySelection
    selectedKeys={[value]} onSelectionChange={keys => { const k = [...keys][0]; if (k != null && k !== value) onChange(String(k)) }}>
    {items.map(it => <Tooltip key={it.id} content={it.tooltip} shortcut={it.shortcut} placement={placement}>
      <ToggleButton id={it.id} onPress={releaseFocus} aria-label={it.label}>
        {it.icon}{it.hideLabel ? null : <span>{it.label}</span>}
      </ToggleButton>
    </Tooltip>)}
  </ToggleButtonGroup>
}
