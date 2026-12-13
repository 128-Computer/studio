declare module '@strudel/transpiler' {
  export function transpiler(source: string, options: {
    emitMiniLocations?: boolean, emitWidgets?: boolean, wrapAsync?: boolean
  }): {output: string, widgets?: unknown[]}
}
