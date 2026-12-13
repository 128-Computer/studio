'use client'
import {useMemo} from 'react'
import {ART, CUT, O, PAPER, at, curve} from './art'
import {REACT} from './motion'
import {useMotion} from '../motion/useMotion'
export {listen, simulate} from '../motion/bus'
export {STICKERS} from './art'

const DEFS = <defs>
  <pattern id="s128dots" width="3.4" height="3.4" patternUnits="userSpaceOnUse" patternTransform="rotate(24)"><circle cx="1.7" cy="1.7" r=".78" fill={O}/></pattern>
  <pattern id="s128dotsP" width="3.4" height="3.4" patternUnits="userSpaceOnUse" patternTransform="rotate(24)"><circle cx="1.7" cy="1.7" r=".7" fill={PAPER}/></pattern>
</defs>

export function Sticker({name, size = 96, tilt = 0, className = '', title = undefined, live = false, style = undefined}) {
  const def = ART[name] ?? ART.badge
  const {reg} = useMotion(REACT[name], live)
  const Art = def.art
  const art = useMemo(() => <Art reg={reg}/>, [Art, reg])
  const cut = useMemo(() => curve(def.cut), [def])
  return <svg className={'sticker ' + className} width={size} height={size} viewBox="-10 -10 140 140" style={{...(tilt ? {rotate: tilt + 'deg'} : null), ...style}}
    role={title ? 'img' : undefined} aria-label={title} aria-hidden={title ? undefined : true} xmlns="http://www.w3.org/2000/svg">
    <style>{CUT}</style>
    {DEFS}
    <g ref={reg('root')} style={at(60, 60)}>
      <g className="s128cut"><path d={cut}/>{art}</g>
      {art}
    </g>
  </svg>
}

export function Drummer({size = 40, className = '', title = 'Drummer'}) {
  return <Sticker name="drummer" size={size} className={className} title={title} live/>
}
