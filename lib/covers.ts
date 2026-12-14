// SPDX-License-Identifier: AGPL-3.0-or-later
// Cover styles: covers/<id>/cover.json (name, params) and cover.jsx (an SVG
// drawn from the song). A song picks one in its header:
//   // @cover <style> [colours] {params}
//   // @cover orbit lilac {rings: 6}
//   // @cover lilac            colours only; the platform's default style
// Every style in covers/ is bundled; a new folder is picked up on the next build
// (in dev, as soon as it's saved).
import {sceneView} from '../components/scenes/view'
import {PAIRS} from './brand'

const CTX = (() => { try { return import.meta.webpackContext('../covers', {recursive: true, regExp: /^\.\/[a-z0-9-]+\/cover\.(jsx|json)$/}) } catch { return null } })()

export const DEFAULT_STYLE = 'score'

export function coverStyles() {
  if (!CTX) return []
  return CTX.keys().filter(k => k.endsWith('.json')).map(k => ({id: k.split('/')[1], ...CTX(k)}))
}

export function coverComponent(id) {
  const key = `./${id}/cover.jsx`
  if (!CTX?.keys().includes(key)) return null
  const m = CTX(key)
  return sceneView(m.default) ?? null
}

function readParams(text) {
  if (!text) return {}
  try { return JSON.parse(text) } catch {}
  try { return JSON.parse(text.replace(/([{,]\s*)([A-Za-z_]\w*)\s*:/g, '$1"$2":').replace(/'/g, '"').replace(/,\s*}/g, '}')) } catch { return {} }
}

// "orbit lilac {rings: 6}" -> {style: 'orbit', palette: 'lilac', params: {rings: 6}}
export function parseCover(value = '', styles = coverStyles().map(s => s.id)) {
  const brace = value.indexOf('{')
  const words = (brace >= 0 ? value.slice(0, brace) : value).trim().toLowerCase().split(/\s+/).filter(Boolean)
  const style = words.find(w => styles.includes(w) || w === 'classic') ?? DEFAULT_STYLE
  const palette = words.find(w => PAIRS.some(p => p.id === w)) ?? null
  return {style, palette, params: readParams(brace >= 0 ? value.slice(brace) : '')}
}

export function withDefaults(manifest, params) {
  const out = {}
  for (const p of manifest?.params ?? []) out[p.name] = p.default
  return {...out, ...params}
}
