import {chromium} from 'playwright-core'
import assert from 'node:assert/strict'
import {server, url} from './smoke-server.mjs'

const browser = await chromium.launch({channel: 'chrome', args: ['--mute-audio']})
try {
  const p = await browser.newPage({viewport: {width: 1210, height: 804}})
  p.setDefaultTimeout(9500)
  const calls = [], choices = []
  const identity = {login: 'listener', avatar: 'https://avatars.githubusercontent.com/u/123', profile: 'https://github.com/listener'}
  await p.addInitScript(i => {
    localStorage.setItem('128.github.identity', JSON.stringify(i))
    localStorage.setItem('128.tourSeen', 'true')
  }, identity)
  await p.route('**/*', route => {
    const req = route.request(), {origin, pathname} = new URL(req.url())
    const reply = json => route.fulfill({json, headers: {'access-control-allow-origin': '*', 'access-control-allow-headers': '*'}})
    if (origin === url) {
      if (pathname === '/api/github/refresh') return reply({access_token: 'fixture'.repeat(6), expires_in: 28800})
      if (pathname.startsWith('/api/account/')) {
        if (pathname.endsWith('/consent')) choices.push(req.postDataJSON().optIn)
        return reply({github_id: 123, ...identity, email: 'test@example.invalid', consent_asked: choices.length > 0, email_opt_in: !!choices.at(-1)})
      }
      return route.continue()
    }
    if (origin !== 'https://api.github.com') return route.abort()
    calls.push(pathname)
    if (pathname === '/user/installations') return reply({installations: [{id: 1}]})
    if (pathname === '/user/installations/1/repositories') return reply({repositories: ['library', 'studio'].map(name => ({owner: identity, name, default_branch: 'main'})), total_count: 2})
    return reply([{type: 'file', name: 'beat.js', path: 'songs/beat.js', size: 312, sha: 'b'.repeat(40)}])
  })
  const button = name => p.getByRole('button', {name, exact: true}).first()
  await p.goto(url, {waitUntil: 'domcontentloaded', timeout: 45000})
  await p.waitForFunction(() => !!window.oneTwentyEight)
  const status = await p.evaluate(() => oneTwentyEight.githubStatus())
  if (!status.enabled) {
    console.log('GitHub App disabled for this build. Skipping signed-in checks.')
  } else {
    const dialog = p.getByRole('dialog', {name: 'GitHub connected'})
    await dialog.waitFor()
    assert.equal(await dialog.getByRole('checkbox').isChecked(), true)
    await p.keyboard.press('Escape')
    await dialog.waitFor({state:'hidden'})
    assert.deepEqual(choices, [false])
    assert.deepEqual(calls, [])
    const heading = button('From your GitHub')
    const box = await heading.evaluate(el => [el.clientWidth,el.clientHeight,el.scrollWidth,el.scrollHeight])
    console.log('Heading',box)
    assert.ok(box[0] > 90 && box[1] < 32 && box[2] <= box[0] && box[3] <= box[1])
    await button('Choose repositories…').click()
    await p.getByLabel('listener/library').check()
    await button('Apply').click()
    await button('beat').waitFor()
    assert.equal(calls.some(u => u.includes('/studio/contents')), false)
    assert.ok(calls.includes('/repos/listener/library/contents/songs'))
    assert.equal(calls.some(u => u.endsWith('.js')), false)
    await p.reload()
    await button('beat').waitFor()
    await button('Choose repositories').click()
    await p.getByLabel('listener/library').uncheck()
    await button('Apply').click()
    await button('beat').waitFor({state:'hidden'})
    assert.ok(await p.evaluate(() => oneTwentyEight.capabilities().github.connected))
    console.log('Verified opt-out, layout, selection, listing and persistence')
  }
} finally { await browser.close(); server.close() }
