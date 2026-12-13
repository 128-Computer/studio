'use client'
import type {Control} from './types'
// Text button in the macOS style. variant: default | primary | quiet, or
// "plain" for an unstyled button that only carries its own className.
// With href it renders a link that looks the same.
import {Button as RACButton, Link} from 'react-aria-components'
import {withRelease} from './press'
import Tooltip from './Tooltip'

export const buttonClass = (variant = 'default', className = '') =>
  [variant === 'plain' ? '' : 'button', variant === 'default' || variant === 'plain' ? '' : variant, className].filter(Boolean).join(' ')

export default function Button({variant, className, small, onPress, href, target, rel, current, tooltip, shortcut, placement, ...rest}: Control & {variant?: 'default' | 'primary' | 'quiet' | 'plain', small?: boolean, current?: boolean}) {
  const cls = buttonClass(variant, (className ?? '') + (small ? ' small' : ''))
  const el = href
    ? <Link className={cls} href={href} target={target} rel={rel} onPress={onPress} aria-current={current ? 'page' : undefined} {...rest}/>
    : <RACButton className={cls} onPress={withRelease(onPress)} aria-current={current ? 'true' : undefined} {...rest}/>
  return <Tooltip content={tooltip} shortcut={shortcut} placement={placement}>{el}</Tooltip>
}
