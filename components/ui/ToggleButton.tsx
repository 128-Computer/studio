'use client'
import type {Tip} from './types'
// A button that stays on or off (aria-pressed, data-selected).
import {ToggleButton as RACToggleButton} from 'react-aria-components'
import {releaseFocus} from './press'
import Tooltip from './Tooltip'

export default function ToggleButton({className = 'iconButton', isSelected, onChange, label, tooltip = label, shortcut, placement, children, ...rest}: Tip & {className?: string, isSelected: boolean, onChange: (next: boolean) => void, label: string, children: React.ReactNode, isDisabled?: boolean}) {
  return <Tooltip content={tooltip} shortcut={shortcut} placement={placement}>
    <RACToggleButton className={className} isSelected={!!isSelected} onChange={onChange} onPress={releaseFocus} aria-label={label} {...rest}>{children}</RACToggleButton>
  </Tooltip>
}
