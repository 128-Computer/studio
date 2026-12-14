// SPDX-License-Identifier: AGPL-3.0-or-later
import test from 'node:test'
import assert from 'node:assert/strict'
import {folderSlug, parseFolderPath} from '../lib/storage/folderPath.ts'

test('folder songs live at /local/<folder>/<file>; old /folder links still open', () => {
  assert.equal(folderSlug('128 Projects'), '128-projects')
  assert.equal(folderSlug('Café Démos!'), 'cafe-demos')
  assert.equal(folderSlug(''), 'folder')
  assert.equal(parseFolderPath('/local/128-projects/bent-nickel-pocket')?.id, 'fs:bent-nickel-pocket')
  assert.equal(parseFolderPath('/local/128-projects/bent-nickel-pocket')?.folder, '128-projects')
  assert.equal(parseFolderPath('/folder/bent-nickel-pocket')?.id, 'fs:bent-nickel-pocket')
  assert.equal(parseFolderPath('/folder/bent-nickel-pocket')?.folder, null)
  assert.equal(parseFolderPath('/local/128-projects/../x'), null)
  assert.equal(parseFolderPath('/s/vesper'), null)
  assert.equal(parseFolderPath('/local/a b/x'), null)
})
