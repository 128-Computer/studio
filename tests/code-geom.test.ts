// SPDX-License-Identifier: AGPL-3.0-or-later
import assert from 'node:assert/strict'
import test from 'node:test'
import {lineStarts, selectionBoxes} from '../lib/editor/codeGeom.ts'

test('selectionBoxes covers multi-line text, newline tails, and interior blank lines', () => {
  const text = '// @title Test\n\nsetcpm(128/4)\nkick: s("bd*4")'
  const entry = {
    text,
    lines: lineStarts(text),
    m: {ch: 8, lh: 20, top: 10, left: 4},
  }

  const all = selectionBoxes(entry, 0, text.length)
  assert.equal(all.length, 4, 'all 4 lines (including the blank line) should produce a box')
  assert.deepEqual(all[0], {x: 4, y: 10, w: (14 + 0.5) * 8, h: 20})
  assert.equal(all[1].y, 30)
  assert.ok(all[1].w > 0, 'blank line inside selection gets a visible highlight')
  assert.deepEqual(all[3], {x: 4, y: 70, w: 15 * 8, h: 20})

  const partial = selectionBoxes(entry, 3, 9)
  assert.deepEqual(partial, [{x: 4 + 3 * 8, y: 10, w: 6 * 8, h: 20}])
  assert.deepEqual(selectionBoxes(entry, 5, 5), [])
})
