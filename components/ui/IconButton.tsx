'use client'
import type {Control} from './types'
// Icon-only button. `label` is required: it is the accessible name and the
// tooltip (override with `tooltip`, or tooltip={false} for none).
// `plain` leaves out the .iconButton look for buttons styled on their own
// (the play button on a song card).
import {Button as RACButton, Link} from 'react-aria-components'
import {withRelease} from './press'
import Tooltip from './Tooltip'

export default function IconButton({label, tooltip = label, shortcut, placement, className = '', href, target, rel, onPress, expanded, plain, children, ...rest}: Control & {label: string, expanded?: boolean, plain?: boolean}) {
  if (!label && process.env.NODE_ENV !== 'production') console.warn('IconButton needs a label')
  const cls = ((plain ? '' : 'iconButton ') + className).trim()
  const el = href
    ? <Link className={cls} href={href} target={target} rel={rel} aria-label={label} {...rest}>{children}</Link>
    : <RACButton className={cls} aria-label={label} aria-expanded={expanded} onPress={withRelease(onPress)} {...rest}>{children}</RACButton>
  return <Tooltip content={tooltip} shortcut={shortcut} placement={placement}>{el}</Tooltip>
}
