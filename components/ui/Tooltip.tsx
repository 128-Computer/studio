'use client'
import type {Tip} from './types'
// A styled tooltip on any RAC Button, ToggleButton or Link. Opens after a
// short delay on hover or keyboard focus (never on touch), then instantly
// while you move across neighbours. Placement flips and stays inside the
// window. A shortcut renders as key caps: shortcut="⌘ 1" or "Space".
import {TooltipTrigger, Tooltip as RACTooltip} from 'react-aria-components'

export function Keys({keys}) {
  return <span className="tooltipKeys">{keys.split(/\s+/).map((k, i) => <kbd key={i}>{k}</kbd>)}</span>
}

export default function Tooltip({content, shortcut, placement = 'bottom', isDisabled, children}: {content?: React.ReactNode, shortcut?: string, placement?: Tip['placement'], isDisabled?: boolean, children: React.ReactNode}) {
  if (!content) return children
  return <TooltipTrigger delay={520} closeDelay={0} isDisabled={isDisabled}>
    {children}
    <RACTooltip className="tooltip uiTooltip" placement={placement} offset={7} containerPadding={8}>
      <span>{content}</span>
      {shortcut && <Keys keys={shortcut}/>}
    </RACTooltip>
  </TooltipTrigger>
}
