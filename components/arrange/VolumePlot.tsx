'use client'
import {memo, useEffect, useMemo, useRef, useState} from 'react'
import {curveGain, formatGain, nearestPoint, volumeGraph, type Point, type Volume} from './volume'

export function AutomationIcon() {
  return <svg aria-hidden="true" width="17" height="17" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.7">
    <path d="M0 14h4m2-1 7-7m2-1h5"/><circle cx="5" cy="14" r="1.8"/><circle cx="14.5" cy="5" r="1.8"/>
  </svg>
}

function visibleWidth(scroller: HTMLElement) {
  return scroller.clientWidth - scroller.querySelector<HTMLElement>('.arrangeTools').offsetWidth
}

function tipPosition(scroller: HTMLElement, x: number) {
  const left = scroller.scrollLeft, width = visibleWidth(scroller)
  const pad = Math.min(width / 2, 78)
  return Math.max(left + pad, Math.min(x, left + width - pad))
}

type Props = {volume: Volume, name: string, bars: number, barW: number, height: number, expanded?: boolean}

// Keep the overlay transparent to all clip interactions, including seeking,
// context menus and double-clicking for inline code.
export const VolumePlot = memo(function VolumePlot({volume, name, bars, barW, height, expanded}: Props) {
  const ref = useRef<HTMLDivElement>(null)
  const [cursor, setCursor] = useState<{index: number, tip: number, point: Point} | null>(null)
  const graph = useMemo(() => volumeGraph(volume, barW, height, bars), [volume, barW, height, bars])
  const points = volume.points
  const label = volume.kind === 'curve' ? 'Volume' : 'Event gain'
  const width = bars * barW

  useEffect(() => {
    const plot = ref.current
    const host = plot.parentElement
    const scroller = host.closest<HTMLElement>('.arrange')
    setCursor(null)
    const inspect = (e: PointerEvent) => {
      const box = host.getBoundingClientRect()
      const x = e.clientX - box.left
      const at = x / box.width * bars
      const index = nearestPoint(points, at)
      const distance = Math.abs(points[index][0] - at) * barW
      // Empty space between isolated notes has no programmed level.
      if (volume.kind === 'events' && distance > 10) return setCursor(null)
      const snap = volume.kind === 'events' || distance < 6
      const point: Point = snap ? points[index] : [at, curveGain(points, at)]
      const tip = tipPosition(scroller, point[0] * barW)
      setCursor(prev => prev?.point === point && prev.tip === tip ? prev : {index, point, tip})
    }
    const clear = () => {
      if (!plot.matches(':focus-visible')) setCursor(null)
    }
    host.addEventListener('pointermove', inspect)
    host.addEventListener('pointerdown', inspect)
    host.addEventListener('pointerleave', clear)
    scroller?.addEventListener('scroll', clear)
    return () => {
      host.removeEventListener('pointermove', inspect)
      host.removeEventListener('pointerdown', inspect)
      host.removeEventListener('pointerleave', clear)
      scroller?.removeEventListener('scroll', clear)
    }
  }, [points, bars, barW, volume.kind])

  function inspectKey(index: number) {
    const plot = ref.current
    const scroller = plot.closest<HTMLElement>('.arrange')
    const left = scroller.scrollLeft
    const view = visibleWidth(scroller)
    const x = points[index][0] * barW
    if (x < left || x > left + view) scroller.scrollLeft = Math.max(0, x - view / 2)
    setCursor({index, point: points[index], tip: tipPosition(scroller, x)})
  }

  const point = cursor?.point
  const readout = point && 'Bar ' + Number((point[0] + 1).toFixed(3)) + ' · ' + formatGain(point[1])
  const tipEdge = point && graph.y(point[1]) < 23 ? {bottom: 3} : {top: 3}
  const plot = <div className="volumePlot" ref={ref} role="group" aria-label={name + ' ' + label + ', read only'}
    tabIndex={expanded ? 0 : undefined}
    onFocus={e => {
      if (e.currentTarget.matches(':focus-visible')) inspectKey(nearestPoint(points, e.currentTarget.closest('.arrange').scrollLeft / barW))
    }}
    onBlur={() => setCursor(null)}
    onKeyDown={e => {
      if (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft') return
      e.preventDefault()
      const next = (cursor?.index ?? 0) + (e.key === 'ArrowRight' ? 1 : -1)
      inspectKey(Math.max(0, Math.min(points.length - 1, next)))
    }}>
    <svg aria-hidden="true" viewBox={'0 0 ' + width + ' ' + height} preserveAspectRatio="none">
      <path className="gainUnder" d={graph.path}/>
      <path className="gainLine" d={graph.path}/>
      {graph.marks && <path className="gainMarks" d={graph.marks}/>}
      {point && <circle cx={point[0]*barW} cy={graph.y(point[1])} r={4}/>}
    </svg>
    {point && <span className="gainTip" aria-live="polite" style={{left: cursor.tip, ...tipEdge}}>{readout}</span>}
  </div>
  if (!expanded) return plot
  return <div className="volumeRow">
    <div className="trackHead">
      <div><b>{label}</b><small>{volume.kind === 'curve' ? points.length + ' points' : 'Sampled peaks'}</small></div>
      <span>{graph.top} dB<br/>{graph.bottom} dB</span>
    </div>
    <div className="lane" style={{width: 'calc(var(--bar) * ' + bars + ')', height}}>{plot}</div>
  </div>
})
