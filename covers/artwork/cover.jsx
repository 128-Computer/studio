// SPDX-License-Identifier: GPL-3.0-or-later
// Next serves each print as a cacheable, content-hashed asset. Only the
// server component layer (the static share-card rasterizer) needs inline bytes.
// Small and card covers use the WebP copies from `pnpm images` when present.
const prints = import.meta.webpackContext('./prints', {recursive: false, regExp: /^\.\/[a-z0-9-]+\.jpg$/})
const sized = {
  thumb: import.meta.webpackContext('./prints/thumb', {recursive: false, regExp: /^\.\/[a-z0-9-]+\.webp$/}),
  card: import.meta.webpackContext('./prints/card', {recursive: false, regExp: /^\.\/[a-z0-9-]+\.webp$/}),
}
const available = new Set(prints.keys())

function source(name, res) {
  if (typeof window === 'undefined' && __webpack_layer__ === 'rsc') {
    const bytes = require('fs').readFileSync('covers/artwork/prints/' + name + '.jpg')
    return 'data:image/jpeg;base64,' + bytes.toString('base64')
  }
  const copy = sized[res]
  if (copy?.keys().includes('./' + name + '.webp')) return copy('./' + name + '.webp').default.src
  return prints('./' + name + '.jpg').default.src
}

export default function Artwork({song, params, ink, kit, res = 'full'}) {
  const name = params.art || song.slug
  if (!available.has('./' + name + '.jpg')) return <kit.Title title={song.title} fill={ink}/>
  return <image width="400" height="500" preserveAspectRatio="xMidYMid slice" href={source(name, res)}/>
}
