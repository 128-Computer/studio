import type {Instrument, RenderOptions} from './contracts'
import type {renderSong} from './audio/render'

declare module 'react' {
  interface CSSProperties {
    [customProperty: `--${string}`]: string | number
  }
}

declare global {
  interface ImportMeta {
    webpackContext(path: string, options: {recursive: boolean, regExp: RegExp, mode?: string}): {
      keys(): string[]
      (key: string): any
    }
  }
  interface Window {
    pack(id: string, options?: {prefix?: string, local?: string}): Promise<string[]>
    packBase(id: string): string
    samples?(...args: any[]): Promise<unknown>
    sound(name: string, make: Instrument, meta?: Record<string, unknown>): void
    worklet(name: string, source: string | (() => void)): Promise<void>
    sliderWithID(id: string, value: number): unknown
    master(options?: Partial<import('./audio/masterFx').Master> | false): void
    render128(options: RenderOptions & {slug: string, code?: string, pcm?: boolean}): ReturnType<typeof renderSong>
    __pcm(data: string): void
    __progress?(done: number, total: number): void
    __renderReady?: boolean
    __128folder?: object
    FileSystemObserver?: new (onChange: () => void) => {
      observe(handle: FileSystemDirectoryHandle, options: {recursive: boolean}): Promise<void>
      disconnect(): void
    }
  }
}
