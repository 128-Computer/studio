// SPDX-License-Identifier: AGPL-3.0-or-later
import {test} from 'node:test'
import assert from 'node:assert/strict'
import {analyticsPath} from '../lib/analytics.ts'

test('Fathom keeps public page paths and groups private file and share routes', () => {
  for (const path of ['/', '/about', '/guide', '/s/tension-wire', '/community/demo', '/sounds/studio-bank']) {
    assert.equal(analyticsPath(path), path)
  }
  for (const view of ['p', 'r', 'poster', 'embed']) {
    const prefix = '/' + view + '/'
    assert.equal(analyticsPath(prefix + 'iron-bend'), prefix + 'iron-bend')
    assert.equal(analyticsPath(prefix + 'snapshot'), prefix + 'snapshot')
    assert.equal(analyticsPath(prefix + '0123456789abcdef0123456789abcdef'), prefix + 'gist')
    assert.equal(analyticsPath(prefix + 'gist/0123456789abcdef0123/file.js'), prefix + 'gist')
    assert.equal(analyticsPath(prefix + 'gh/user/repo/main/file.js'), prefix + 'gh')
  }
  assert.equal(analyticsPath('/my/draft'), '/my')
  assert.equal(analyticsPath('/local/studio/secret'), '/local')
  assert.equal(analyticsPath('/folder/file'), '/local')
  assert.equal(analyticsPath('/gist/user/secret'), '/gist')
  assert.equal(analyticsPath('/github.com/org/repo/blob/main/song.js'), '/gh')
  assert.equal(analyticsPath('/strudel.cc/something'), '/strudel.cc')
  for (const path of ['/github/callback', '/render', '/admin']) assert.equal(analyticsPath(path), null)
})
