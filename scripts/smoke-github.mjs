import {chromium} from 'playwright-core'
import assert from 'node:assert/strict'
import {server, url} from './smoke-server.mjs'
import {handle} from '../functions/api/github/_auth.ts'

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
    await checkAdmin()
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

// Run the real callback and session handler with a simulated GitHub grant.
// Two already-open pages hear the storage change before the callback returns.
async function checkAdmin() {
  const context = await browser.newContext()
  const env = {GITHUB_ALLOWED_ORIGINS: url, GITHUB_CLIENT_ID: 'fixture', GITHUB_CLIENT_SECRET: 'fixture',
    GITHUB_COOKIE_KEY: Buffer.alloc(32, 7).toString('base64')}
  const access = 'fixture'.repeat(6)
  const identity = {github_id: 23, login: 'listener', avatar_url: 'https://avatars.githubusercontent.com/u/23', html_url: 'https://github.com/listener'}
  const grant = {access_token: access, expires_in: 28800, refresh_token: 'secret'.repeat(10)}
  let exchanges = 0, adminStatus = 200, authorizations = 0, hellos = 0
  const summary = {totals: {users: 1, newThisWeek: 1, active7: 1, active30: 1, optedIn: 0}, days: ['2026-01-01'], signups: [1], events: {play: [3]}}
  await context.route('**/*', async route => {
    const req = route.request()
    const {origin, pathname, searchParams} = new URL(req.url())
    if (origin === 'https://github.com' && pathname === '/login/oauth/authorize') {
      authorizations++
      const target = new URL(searchParams.get('redirect_uri'))
      assert.equal(target.href, url + '/github/callback')
      target.searchParams.set('state', searchParams.get('state'))
      target.searchParams.set('code', 'fixture')
      return route.fulfill({contentType: 'text/html', body: '<script>location.replace(' + JSON.stringify(target.href) + ')</script>'})
    }
    if (origin === 'https://api.github.com' && pathname === '/user') {
      return route.fulfill({json: identity, headers: {'access-control-allow-origin': '*', 'access-control-allow-headers': '*'}})
    }
    if (origin !== url) return route.abort()
    if (pathname.startsWith('/api/github/')) {
      const request = new Request(req.url(), {method: 'POST', headers: await req.allHeaders(), body: req.postData()})
      const res = await handle(request, env, async () => {
        exchanges++
        return Response.json(grant)
      })
      return route.fulfill({status: res.status, headers: Object.fromEntries(res.headers), body: await res.text()})
    }
    if (pathname.startsWith('/api/account/admin/')) {
      assert.equal(req.headers().authorization, 'Bearer ' + access)
      return route.fulfill({status: adminStatus, json: adminStatus !== 200 ? {} : pathname.endsWith('/summary') ? summary : {users: [], next_cursor: null}})
    }
    if (pathname === '/api/account/hello') hellos++
    if (pathname.startsWith('/api/account/')) return route.fulfill({json: identity})
    return route.continue()
  })
  const pages = await Promise.all([1, 2, 3].map(() => context.newPage()))
  const login = page => page.getByRole('button', {name: 'Sign in with GitHub'})
  const ready = page => page.getByRole('heading', {name: 'Users'}).waitFor()
  await Promise.all(pages.map(async page => {
    page.setDefaultTimeout(12000)
    await page.goto(url + '/admin')
    await login(page).waitFor()
  }))
  const [page] = pages
  await login(page).click()
  await Promise.all(pages.map(ready))
  await page.reload()
  await ready(page)
  assert.equal(hellos, 1)
  assert.equal(exchanges, 1)
  assert.equal(authorizations, 1)
  adminStatus = 403
  await page.reload()
  await page.getByText(/doesn’t have admin access/).waitFor()
  adminStatus = 401
  await page.reload()
  await login(page).waitFor()
  assert.equal(authorizations, 1)
  await context.close()
  console.log('Verified admin sign-in, multi-tab session reuse, reload, denial and expiry')
}
