import type {ReactNode} from 'react'
import type {ButtonProps, PopoverProps, PressEvent} from 'react-aria-components'

export type Tip = {tooltip?: ReactNode, shortcut?: string, placement?: PopoverProps['placement']}
export type Control = Tip & {
  className?: string, children?: ReactNode, href?: string, target?: string, rel?: string
  onPress?: (event: PressEvent) => void, isDisabled?: boolean, id?: string, style?: React.CSSProperties
  autoFocus?: boolean, type?: ButtonProps['type']
}
export type Item = {id: string, label: string, shortcut?: string, isDisabled?: boolean}
export type ContextItem = {id?: string, label: string, checked?: boolean, shortcut?: string,
  danger?: boolean, disabled?: boolean, onAction?: () => void}
