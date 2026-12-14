'use client'
// SPDX-License-Identifier: AGPL-3.0-or-later
// An image in a box that holds its final size before it loads. The box shows
// a calm skeleton until the image is decoded, then the image fades in.
// Cached images (already complete at hydration) show at once.
import {useLayoutEffect, useRef, useState, type CSSProperties, type ImgHTMLAttributes, type ReactNode} from 'react'

type Source = {type: string, srcSet: string, sizes?: string}
type Props = Omit<ImgHTMLAttributes<HTMLImageElement>, 'width' | 'height' | 'className' | 'style' | 'loading' | 'onLoad' | 'onError'> & {
  src: string, alt?: string,
  /** Intrinsic size: sets the box's aspect ratio and the img attributes. */
  width?: number, height?: number,
  /** The first visible image: eager, high fetch priority. Otherwise lazy. */
  priority?: boolean,
  /** Alternative formats, wrapped in a <picture>. */
  sources?: Source[],
  /** Shown in the box when the image fails. */
  fallback?: ReactNode,
  onFail?: () => void,
  className?: string, imgClassName?: string, style?: CSSProperties,
}

type State = 'loading' | 'loaded' | 'error'

export default function Img({src, alt = '', width, height, priority = false, sources, fallback, onFail, className = '', imgClassName, style, ...rest}: Props) {
  const ref = useRef<HTMLImageElement>(null)
  const [state, setState] = useState<State | null>(null)
  const fail = () => { setState('error'); onFail?.() }
  useLayoutEffect(() => {
    const img = ref.current
    if (!img) return
    if (!img.complete) setState('loading')
    else if (img.naturalWidth) setState('loaded')
    else fail()
  }, [src]) // eslint-disable-line react-hooks/exhaustive-deps
  if (state === 'error' && fallback !== undefined) return <>{fallback}</>
  const ratio = width && height ? `${width} / ${height}` : undefined
  const img = <img ref={ref} loading={priority ? 'eager' : 'lazy'} decoding={priority ? 'auto' : 'async'} fetchPriority={priority ? 'high' : undefined}
    {...rest} alt={alt} width={width} height={height} className={imgClassName} src={src}
    onLoad={() => setState('loaded')} onError={fail}/>
  return <span className={'imgBox ' + className} data-state={state ?? undefined} style={ratio ? {aspectRatio: ratio, ...style} : style}>
    {sources?.length ? <picture>{sources.map(s => <source key={s.type + s.srcSet} type={s.type} srcSet={s.srcSet} sizes={s.sizes}/>)}{img}</picture> : img}
  </span>
}
