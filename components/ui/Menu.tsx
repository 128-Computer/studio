'use client'
import type {contextMenu} from './ContextMenu'
import type {Item, Tip} from './types'
// A pull-down menu: a trigger button, a popover that flips to stay on
// screen, and items you pick with the mouse, arrows or typing.
// items: [{id, label, shortcut?, isDisabled?}]. `tooltip` (and `shortcut`) work as on
// IconButton; the label is the accessible name either way.
import {MenuTrigger, Button as RACButton, Menu as RACMenu, MenuItem, Popover as RACPopover} from 'react-aria-components'
import Tooltip from './Tooltip'

export function Popover({className = '', children, ...rest}) {
  return <RACPopover offset={4} containerPadding={8} className={('popover ' + className).trim()} {...rest}>{children}</RACPopover>
}

export function MenuButton({label, context, children, className = 'pullDown', items, onAction, placement = 'bottom start', disabledKeys, tooltip, shortcut}: Tip & {label: string, context?: ReturnType<typeof contextMenu>, children: React.ReactNode, className?: string, items: Item[], onAction: (id: string | number) => void, disabledKeys?: string[]}) {
  return <MenuTrigger>
    <Tooltip content={tooltip} shortcut={shortcut} placement={placement}>
      <RACButton className={className} aria-label={label} {...context}>{children}</RACButton>
    </Tooltip>
    <Popover placement={placement}>
      <RACMenu className="menu" aria-label={label} onAction={onAction} disabledKeys={disabledKeys ?? items.filter(i => i.isDisabled).map(i => i.id)}>
        {items.map(i => <MenuItem key={i.id} id={i.id} className="menuItem" textValue={i.label}>{i.label}{i.shortcut && <kbd className="menuKey">{i.shortcut}</kbd>}</MenuItem>)}
      </RACMenu>
    </Popover>
  </MenuTrigger>
}
