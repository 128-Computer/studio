// Exercise the static export through our own loopback server.
import {chromium} from 'playwright-core'
import {readProject} from '../lib/storage/project.ts'
import {decodeShare} from '../lib/shareCodec.ts'
import {root, server, url} from './smoke-server.mjs'
import {readFile, readdir} from 'node:fs/promises'
import {resolve} from 'node:path'
import assert from 'node:assert/strict'

let browser
try {
  browser = await chromium.launch({channel: 'chrome', args: ['--mute-audio', '--autoplay-policy=no-user-gesture-required']})
  await checkSharedKeyboard(browser)
  const context = await browser.newContext({viewport: {width: 1366, height: 850}})
  const page = await context.newPage()
  page.setDefaultTimeout(25000)
  // Remote community sample indexes change independently. Use local packs and synths.
  await context.route('https://strudel.b-cdn.net/**', route => route.fulfill({json: {}, headers: {'access-control-allow-origin': '*'}}))
  await context.route('https://raw.githubusercontent.com/**', route => route.fulfill({json: {}, headers: {'access-control-allow-origin': '*'}}))
  await page.addInitScript(() => {
    window.showDirectoryPicker = async () => (await navigator.storage.getDirectory()).getDirectoryHandle('Agent', {create: true})
  })
  // Account events use an optional server function outside the static export.
  await context.route(url + '/api/account/event', route => route.fulfill({status: 204}))
  const errors = [], requests = []
  page.on('console', m => { if (m.type() === 'error') console.log(m.text().slice(0, 1500)) })
  page.on('pageerror', err => { errors.push(err.message); console.error(err.message) })
  page.on('request', r => {
    if (r.url().startsWith(url) && r.url() !== url + '/api/account/event') requests.push(new URL(r.url()).pathname)
  })
  page.on('response', r => {
    if (!r.url().startsWith(url)) return
    const path = new URL(r.url()).pathname
    if (r.status() >= 400) { errors.push(path + ' ' + r.status()); console.error(path, r.status()) }
  })
  const visit = async path => {
    const response = await page.goto(url + path)
    assert.equal(response.status(), 200)
    await page.waitForSelector('body > :not(script):visible')
    console.log(path, (await page.title()).slice(0, 55))
  }
  await visit('/')
  await page.waitForFunction(() => !!window.oneTwentyEight)
  for (const href of ['/plugins', '/sounds']) assert.equal(await page.locator('.sidebar a[href="' + href + '"]').count(), 1)
  const intro = page.getByRole('dialog', {name: 'Welcome to 128.computer'})
  const tour = page.getByRole('dialog', {name: /^(Tour|Welcome)/})
  const handoff = page.getByRole('dialog', {name: 'Set up my agent'})
  await intro.waitFor()
  const film = intro.locator('video')
  assert.equal(await film.evaluate(v => v.paused && v.preload === 'none'), true)
  assert.ok(!requests.includes('/studio-tour.mp4'), 'Wait for a click before fetching the film')
  await intro.getByRole('button', {name: /Watch.*0:44/}).click()
  await page.waitForFunction(() => document.querySelector('[data-studio-tour] video')?.currentTime > 0)
  assert.equal(await film.evaluate(v => Math.round(v.duration)), 44)
  await film.evaluate(v => { v.textTracks[0].mode = 'hidden' })
  await page.waitForFunction(() => document.querySelector('[data-studio-tour] video').textTracks[0].cues?.length > 0)
  await intro.getByRole('button', {name: 'Prompt', exact: true}).click()
  await page.waitForFunction(() => document.querySelector('[data-studio-tour] video').currentTime >= 20.5)
  // Exercise the actual ended event and replay control at accelerated speed.
  await film.evaluate(v => { v.playbackRate = 12 })
  await intro.getByRole('button', {name: /Replay/}).click()
  await page.waitForFunction(() => {
    const v = document.querySelector('[data-studio-tour] video')
    return !v.paused && v.currentTime > 0 && v.currentTime < 5
  })
  await intro.getByRole('button', {name: 'Set up my agent'}).click()
  assert.equal(await handoff.getByRole('radio', {name: 'Folder'}).isChecked(), true)
  await handoff.getByText('Try GPT-6.3 for your first song.', {exact: true}).waitFor()
  await handoff.getByRole('radio', {name: 'Chat app'}).click()
  await handoff.getByLabel('What should your AI make?').fill('Keep the drums')
  await handoff.getByText('See the prompt').click()
  const prompt = await handoff.locator('pre').innerText()
  assert.match(prompt, /Keep the drums/)
  assert.match(prompt, /native audio input/)
  assert.match(prompt, /https:\/\/128\.computer\/producer\.txt/)
  assert.doesNotMatch(prompt, /127\.0\.0\.1|localhost|pnpm render/)
  await handoff.getByRole('button', {name: 'Back'}).click()
  await intro.getByRole('button', {name: 'Skip', exact: true}).click()
  await intro.waitFor({state: 'hidden'})
  await visit('/')
  await page.waitForFunction(() => !!window.oneTwentyEight)
  assert.equal(await intro.count(), 0)
  await page.getByRole('button', {name: 'Tour', exact: true}).click()
  await intro.waitFor()
  await page.keyboard.press('Escape')
  await intro.waitFor({state: 'hidden'})
  await page.getByRole('button', {name: 'Tour', exact: true}).click()
  await intro.getByRole('button', {name: 'New song', exact: true}).click()
  const fresh = page.getByRole('dialog', {name: 'New song'})
  await fresh.getByRole('button', {name: 'Open a folder…'}).waitFor()
  await page.keyboard.press('Escape')
  await fresh.waitFor({state: 'hidden'})
  await page.locator('.welcome').waitFor()
  // Title actions must never steal space from genre and duration.
  const checkCaptions = async () => {
    const captions = page.locator('.songCardCaption')
    await captions.first().waitFor()
    assert.ok(await captions.evaluateAll(cards => cards.every(card => {
      const title = card.querySelector('b')
      const meta = card.querySelector('.songCardMeta')
      const duration = meta.querySelector('.songDuration')
      const oneLine = el => el.clientHeight <= Math.ceil(parseFloat(getComputedStyle(el).lineHeight))
      return oneLine(title) && oneLine(meta) && meta.clientWidth >= card.clientWidth - 4 &&
        meta.scrollWidth <= meta.clientWidth && (!duration || duration.scrollWidth <= duration.clientWidth)
    })), 'Song card captions must fit on two rows at ' + page.viewportSize().width + 'px')
  }
  // Hold the score response so even a fast local preview has a loading phase.
  const previewURL = url + '/songs/tension-wire.js'
  const holdPreview = Promise.withResolvers()
  // Let the request finish before Playwright removes its interception.
  await page.route(previewURL, async route => {
    await holdPreview.promise
    await route.continue()
  }, {times: 1})
  try {
    await page.locator('.songCardPlay[aria-label="Play Tension Wire"]').click()
    await page.locator('.songCardPlay[aria-label="Cancel loading Tension Wire"] .previewSpinner').waitFor()
    await page.locator('.nowPlaying .previewSpinner').waitFor()
    await page.getByRole('radio', {name: 'Table view'}).click()
    const cancelPreview = page.locator('.projectTable [aria-label="Cancel loading Tension Wire"]')
    await cancelPreview.locator('.previewSpinner').waitFor()
    await cancelPreview.click()
    await page.locator('.nowPlaying').waitFor({state: 'detached'})
    assert.equal(await page.locator('.previewSpinner').count(), 0)
    await page.getByRole('radio', {name: 'Grid view'}).click()
  } finally {
    holdPreview.resolve()
  }

  // Two personal songs can share art. Only the playing song's thumbnail
  // should animate, without turning the homepage into an open song.
  await page.evaluate(() => {
    const songs = ['one', 'two'].map(name => ['my-preview-' + name, {
      created: 1, updated: 1,
      code: "// @title Preview " + name + "\n// @genre Extra long progressive breakbeat genre for a narrow card\n// @cover artwork ultra {art: 'iron-bend'}\nlead: note('c3').s('sine')"
    }])
    localStorage.setItem('128.mysongs', JSON.stringify(Object.fromEntries(songs)))
    dispatchEvent(new Event('128-mysongs'))
  })
  const previewRows = page.locator('.sidebar .songRow[href^="/my/preview-"]')
  await page.locator('.songCardDetail').filter({hasText: 'Extra long progressive'}).first().waitFor()
  await checkCaptions()
  // The two layouts share a filter, row actions and preview transport.
  const tableMode = page.getByRole('radio', {name: 'Table view'})
  const gridMode = page.getByRole('radio', {name: 'Grid view'})
  const personalTable = page.getByRole('table', {name: 'Your songs'})
  const tableNames = personalTable.locator('.projectName')
  await tableMode.click()
  await personalTable.getByRole('button', {name: 'Name', exact: true}).click()
  await personalTable.getByRole('button', {name: 'Name', exact: true}).click()
  assert.equal(await tableNames.first().getAttribute('aria-label'), 'Open Preview two')
  await tableNames.first().focus()
  await page.keyboard.press('ArrowDown')
  assert.equal(await tableNames.last().evaluate(el => el === document.activeElement), true)
  const libraryFilter = page.getByLabel('Filter songs', {exact: true})
  await libraryFilter.fill('Preview one')
  assert.equal(await tableNames.count(), 1)
  await personalTable.getByLabel('Play Preview one', {exact: true}).click()
  await personalTable.getByLabel('Pause Preview one', {exact: true}).waitFor()
  // The pagination fixtures below expect newest first. The grid shares this sort.
  await personalTable.getByRole('button', {name: 'Date Modified', exact: true}).click()
  await gridMode.click()
  await page.locator('.songCardPlay[aria-label="Pause Preview one"]').waitFor()
  await page.locator('.nowPlaying [aria-label="Stop"]').click()
  await libraryFilter.fill('')
  for (const name of ['one', 'two']) {
    await page.locator('.songCardPlay[aria-label="Play Preview ' + name + '"]').click()
    await previewRows.locator('[data-motion="my-preview-' + name + '"]').waitFor({state: 'attached'})
    assert.equal(await previewRows.locator('[data-motion]').count(), 1)
    assert.equal(await previewRows.locator('.playingDot').count(), 1)
    assert.equal(await page.locator('.sidebar .songRow[aria-current]').count(), 0)
    assert.equal(new URL(page.url()).pathname, '/')
  }
  const scrubber = page.getByRole('region', {name: 'Now playing'}).getByRole('slider', {name: 'Seek'})
  const range = await scrubber.boundingBox()
  const midpoint = range.y + range.height / 2
  const halfway = await scrubber.evaluate(input => Number(input.max) / 2)
  await page.mouse.move(range.x + range.width * .2, midpoint)
  await page.mouse.down()
  await page.mouse.move(range.x + range.width / 2, midpoint, {steps: 6})
  await page.mouse.up()
  await page.waitForFunction(target => {
    const song = oneTwentyEight.song()
    return song.playing && Math.abs(song.position - target) < 1
  }, halfway)
  await page.locator('.nowPlaying [aria-label="Pause"]').click()
  await previewRows.locator('[data-motion], .playingDot').waitFor({state: 'detached'})
  await scrubber.press('Home')
  await page.waitForFunction(() => oneTwentyEight.song().position === 0)
  assert.equal(await page.evaluate(() => oneTwentyEight.song().playing), false)
  await page.locator('.welcome').evaluate(el => el.scrollTop = el.scrollHeight)
  assert.ok(await page.locator('.nowPlaying').evaluate(el =>
    el.getBoundingClientRect().top - el.previousElementSibling.getBoundingClientRect().bottom >= 16))
  await page.locator('.nowPlaying [aria-label="Stop"]').click()
  await page.evaluate(() => {
    localStorage.removeItem('128.mysongs')
    dispatchEvent(new Event('128-mysongs'))
  })
  await previewRows.first().waitFor({state: 'detached'})
  console.log('Homepage preview and sidebar covers stay in sync')
  // Overflow in a long archive used to collapse the main field to the text height.
  const searchStyle = field => field.evaluate(input => {
    const style = getComputedStyle(input.closest('label'))
    return [style.height, style.borderRadius, style.backgroundColor, getComputedStyle(input).fontSize]
  })
  const libraryRows = page.locator('.sidebar .songRow[href^="/s/"]')
  const libraryCount = await page.evaluate(() => oneTwentyEight.list().length)
  assert.ok(libraryCount > 0)
  assert.equal(await libraryRows.count(), Math.min(24, libraryCount))
  assert.equal(await page.locator('.sidebar .songRow[href="/s/iron-bend"]').count(), 1)
  const archiveSearch = page.getByRole('searchbox', {name: 'Filter songs'})
  // Introductory copy should never push the actions off the title row.
  for (const width of [1366, 1024]) {
    await page.setViewportSize({width, height: 850})
    const aligned = await page.locator('.welcomeHead').evaluate(header => {
      const title = header.querySelector('h1').getBoundingClientRect()
      const center = title.y + title.height / 2
      const actions = header.querySelectorAll('.welcomeActions .button')
      return actions.length > 0 && [...actions].every(button => {
        const box = button.getBoundingClientRect()
        return Math.abs(box.y + box.height / 2 - center) < 1 && box.right <= header.getBoundingClientRect().right + 1
      })
    })
    assert.ok(aligned, 'Library actions should align with the title at ' + width + 'px')
  }
  // On a phone the title owns the menu and both song actions share a row.
  for (const width of [320, 390]) {
    await page.setViewportSize({width, height: 680})
    await page.locator('.window.noSidebar').waitFor()
    await checkCaptions()
    const layout = await page.locator('.welcome').evaluate(el => {
      const box = selector => el.querySelector(selector).getBoundingClientRect()
      const center = selector => box(selector).top + box(selector).height / 2
      return [
        center('.welcomeMenu') - center('.welcomeTitle h1'),
        box('.welcomeHead p').left - box('.welcomeSearch').left,
        center('.welcomeNew') - center('.welcomeActions .primary'),
        box('.welcomeActions .primary').right - box('.welcomeHead').right
      ]
    })
    assert.ok(layout.every(offset => Math.abs(offset) < 1), 'Library header at ' + width + 'px: ' + layout)
  }
  await page.setViewportSize({width: 909, height: 550})
  await page.locator('.window:not(.noSidebar)').waitFor()
  const desktopSearch = await searchStyle(archiveSearch)
  assert.equal(desktopSearch[0], '28px')
  await archiveSearch.fill('no-match-128')
  await page.locator('.welcomeEmpty').waitFor()
  assert.deepEqual(await searchStyle(archiveSearch), desktopSearch)
  await archiveSearch.fill('  gpt  ')
  // The home filter also narrows the sidebar without a second input.
  const hits = await page.evaluate(() => oneTwentyEight.list().filter(s =>
    [s.title, s.genre, s.by].some(value => value?.toLowerCase().includes('gpt'))).length)
  assert.ok(hits > 0)
  assert.equal(await page.locator('.welcome .songCardOpen').count(), Math.min(48, hits))
  assert.equal(await page.locator('.sidebar .songRow').count(), Math.min(24, hits))
  await archiveSearch.fill('')
  await page.setViewportSize({width: 1366, height: 850})
  // Load a multi-page library in this temporary browser profile only.
  const seedArchive = count => page.evaluate(n => {
    const songs = Array.from({length: n}, (_, i) => ['my-page-' + i, {
      created: 1, updated: 1000 - i, code: '// @title Fixture ' + i + '\n// @bpm 120\n\nkick: s("bd")'
    }])
    if (n) localStorage.setItem('128.mysongs', JSON.stringify(Object.fromEntries(songs)))
    else localStorage.removeItem('128.mysongs')
    dispatchEvent(new Event('128-mysongs'))
  }, count)
  await seedArchive(97)
  await page.waitForFunction(() => oneTwentyEight.list().filter(s => s.slug.startsWith('my-page-')).length === 97)
  const cards = page.locator('.welcome .songCardRemove')
  const sideSongs = page.locator('.sidebar .songRow[href^="/my/"]')
  const firstCard = page.locator('.welcome .songCardOpen').first()
  const jump = page.getByRole('combobox', {name: 'Jump to page of your songs', exact: true})
  assert.equal(await cards.count(), 48)
  assert.equal(await libraryRows.count(), Math.min(24, libraryCount))
  assert.equal(await page.locator('.sidebar .sideRow').filter({hasText: 'All Songs'}).locator('.count').textContent(), String(libraryCount + 97))
  assert.equal(await sideSongs.count(), 24)
  await page.getByRole('button', {name: 'Next page of your songs', exact: true}).last().click()
  assert.equal(await firstCard.getAttribute('aria-label'), 'Open Fixture 48')
  await jump.selectOption('2')
  assert.equal(await cards.count(), 1)
  assert.equal(await firstCard.getAttribute('aria-label'), 'Open Fixture 96')
  await seedArchive(96)
  await page.waitForFunction(() => !oneTwentyEight.list().some(s => s.slug === 'my-page-96'))
  assert.equal(await firstCard.getAttribute('aria-label'), 'Open Fixture 48')
  await archiveSearch.fill('Fixture 31')
  assert.equal(await sideSongs.count(), 1)
  assert.equal(await libraryRows.count(), 0)
  assert.equal(await firstCard.getAttribute('aria-label'), 'Open Fixture 31')
  assert.equal(await jump.count(), 0)
  await archiveSearch.fill('')
  assert.equal(await firstCard.getAttribute('aria-label'), 'Open Fixture 0')
  await page.getByRole('button', {name: 'Next page of your songs in sidebar'}).click()
  assert.match(await sideSongs.first().innerText(), /Fixture 24/)
  await seedArchive(0)
  await cards.first().waitFor({state: 'detached'})
  await page.locator('.sideScroll').evaluate(el => { el.scrollTop = 0 })
  console.log('Archive page limits, jump, deletion, search and full agent listing passed')
  // Unmoved stickers have their own space and never cover the studio toolbar.
  await page.locator('.welcomeStickers .placedSticker').first().waitFor()
  const guide = page.getByRole('link', {name: 'Guide', exact: true}).last()
  await guide.click({trial: true})
  await page.locator('.placedSticker').first().waitFor()
  const peer = await context.newPage()
  // Hold one sample so the timeline can receive Space before evaluation ends.
  const sampleGate = Promise.withResolvers()
  await peer.route('**/packs/iron-bend/ibSleepers.flac', async route => {
    await sampleGate.promise
    await route.continue()
  }, {times: 1})
  await peer.goto(url + '/s/iron-bend', {waitUntil: 'domcontentloaded'})
  await peer.locator('.trackRow').first().waitFor()
  assert.equal(await peer.locator('.placedSticker').count(), 0)
  await peer.locator('button.play:enabled:visible').first().waitFor()
  const starting = peer.locator('.statusbar').getByText('Starting…')
  await peer.keyboard.press('Space')
  await starting.waitFor()
  await peer.keyboard.press('Space')
  await starting.waitFor({state: 'hidden'})
  await peer.keyboard.press('Space')
  await starting.waitFor()
  sampleGate.resolve()
  await peer.waitForFunction(() => oneTwentyEight.song().playing)
  await peer.keyboard.press('Space')
  await peer.waitForFunction(() => !oneTwentyEight.song().playing)
  await peer.goto(url + '/')
  await peer.locator('.placedSticker').first().waitFor()
  const stickers = page.locator('.placedSticker')
  const count = await stickers.count()
  await stickers.first().press('Delete')
  await peer.waitForFunction(n => document.querySelectorAll('.placedSticker').length === n, count - 1)
  await peer.locator('.placedSticker').first().press('Delete')
  await page.waitForFunction(n => document.querySelectorAll('.placedSticker').length === n, count - 2)
  await peer.close()
  console.log('Sticker changes propagated in both directions')
  const last = stickers.first()
  const box = await last.boundingBox()
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2)
  await page.mouse.down()
  await page.mouse.move(box.x - 160, box.y + 125, {steps: 6})
  await page.mouse.up()
  await page.locator('.stickerBoard .placedSticker').waitFor()
  await last.press('Delete')
  const demoCard = page.locator('.songCard').filter({has: page.getByRole('link', {name: 'Open Iron Bend', exact: true})})
  const credit = demoCard.getByRole('button', {name: /^Credits for Iron Bend .*OpenAI .*GPT/})
  const booklet = demoCard.getByRole('button', {name: 'Liner notes for Iron Bend'})
  const opacity = button => button.evaluate(el => getComputedStyle(el).opacity)
  await page.mouse.move(0, 0)
  assert.equal(await opacity(booklet), '0')
  assert.equal(await opacity(credit), '1')
  const creditBox = await credit.boundingBox()
  await demoCard.hover()
  assert.equal(await opacity(booklet), '1')
  assert.deepEqual(await credit.boundingBox(), creditBox)
  await page.mouse.move(0, 0)
  await demoCard.getByRole('button', {name: 'Play Iron Bend'}).focus()
  await page.keyboard.press('Tab')
  assert.equal(await booklet.evaluate(el => el === document.activeElement), true)
  assert.equal(await opacity(booklet), '1')
  await page.keyboard.press('Tab')
  await page.locator('.songCreditTip').waitFor({state: 'visible'})
  assert.match(await page.locator('.songCreditTip').innerText(), /OpenAI .*GPT/)
  await credit.click()
  const byline = page.getByRole('dialog', {name: 'Credits for Iron Bend'})
  assert.match(await byline.innerText(), /GPT/)
  await page.keyboard.press('Escape')
  await byline.waitFor({state: 'hidden'})
  // Library card notes load on demand and never expose a write control.
  const notes = page.getByRole('dialog', {name: 'Liner notes for Iron Bend'})
  await page.getByRole('link', {name: 'Open Iron Bend', exact: true}).hover()
  await page.getByRole('button', {name: 'Liner notes for Iron Bend'}).click()
  await page.waitForFunction(() => document.querySelector('.linerBody article')?.textContent)
  await notes.getByRole('button', {name: 'Enlarge cover'}).click()
  const enlarged = page.getByRole('dialog', {name: 'Cover art for Iron Bend'})
  await enlarged.locator('svg image').first().waitFor()
  assert.equal(await enlarged.locator('[data-motion]').count(), 0)
  await page.keyboard.press('Escape')
  await enlarged.waitFor({state: 'hidden'})
  assert.equal(await notes.locator('textarea').count(), 0)
  assert.equal(await notes.getByText('Edit notes').count(), 0)
  assert.ok((await notes.locator('article').innerText()).trim().length > 0)
  await notes.getByRole('button', {name: 'Done'}).click()
  await notes.waitFor({state: 'hidden'})
  // Keep all operations in one browser turn. Extra waits hide stale React closures.
  const first = await page.evaluate(async () => {
    const id = await oneTwentyEight.create('// @title First\n\none: s("sine")')
    const visible = oneTwentyEight.song().slug
    const edit = await oneTwentyEight.write('// @title Keep me\n\none: s("sine")')
    const saved = await oneTwentyEight.save()
    const second = await oneTwentyEight.create('// @title Second\n\ntwo: s("sine")')
    const invalid = await oneTwentyEight.write('broken: note(')
    const immediateError = oneTwentyEight.song().error
    const fixed = await oneTwentyEight.write('// @title Fixed\n\ntwo: s("sine")')
    const cleared = oneTwentyEight.song().error
    const savedSecond = await oneTwentyEight.save()
    const original = await oneTwentyEight.open(id)
    return {id, visible, edit, saved, second, invalid, immediateError, fixed, cleared, savedSecond, original}
  })
  assert.equal(first.visible, first.id)
  assert.equal(first.edit.ok, true)
  assert.deepEqual(first.saved, {ok: true, slug: first.id})
  assert.equal(first.invalid.ok, false)
  assert.ok(first.immediateError)
  assert.equal(first.fixed.ok, true)
  assert.equal(first.cleared, null)
  assert.deepEqual(first.savedSecond, {ok: true, slug: first.second})
  assert.equal(first.original.slug, first.id)
  assert.equal(first.original.title, 'Keep me')
  const checkpoint = await page.evaluate(async () => {
    const old = (await oneTwentyEight.history()).versions[0]
    const named = await oneTwentyEight.checkpoint('Keep this take')
    await oneTwentyEight.restore(old.id)
    const prior = oneTwentyEight.song().title
    await oneTwentyEight.restore(named.id)
    return {prior, now:oneTwentyEight.song().title, versions:(await oneTwentyEight.history()).versions}
  })
  assert.equal(checkpoint.prior, 'First')
  assert.equal(checkpoint.now, 'Keep me')
  assert.ok(checkpoint.versions.every(row => !('code' in row)))
  await page.getByRole('button', {name: 'More', exact: true}).click()
  await page.getByRole('menuitem', {name:'Version history'}).click()
  const historySheet = page.getByRole('dialog',{name:'Version history'})
  await historySheet.getByText('Keep this take').waitFor()
  await historySheet.getByRole('button',{name:'Done'}).click()
  // A label arriving after evaluation cannot change the published mixer or
  // break the next song's replaceMix call.
  await page.evaluate(() => { window.note('c3').p('lateLabel') })
  assert.deepEqual(await page.evaluate(() => Object.keys(oneTwentyEight.levels().tracks)), ['one'])
  assert.equal((await page.evaluate(id => oneTwentyEight.open(id), first.second)).title, 'Fixed')
  const quick = await page.evaluate(async ({id, second}) => {
    await oneTwentyEight.open(id)
    await oneTwentyEight.write('// @title Switched fast\n\none: s("sine")')
    await oneTwentyEight.open(second)
    await new Promise(r => setTimeout(r, 700))
    return (await oneTwentyEight.open(id)).title
  }, first)
  assert.equal(quick, 'Switched fast', 'An unsaved edit was lost when switching songs')
  console.log('Consecutive agent edits, instant switches, late labels and recovery passed')
  await page.getByRole('button', {name: 'More', exact: true}).click()
  await page.getByRole('menuitem', {name: 'Tour'}).click()
  await intro.getByRole('button', {name: /Take the tour/}).click()
  const nextTip = () => tour.getByRole('button', {name: 'Next'}).click()
  await nextTip()
  await page.locator('.inlineCode').waitFor()
  await nextTip()
  await page.locator('.soundsPanel[aria-label="Sounds"]').waitFor()
  await nextTip()
  await page.locator('.pluginsPanel').waitFor()
  await tour.getByRole('button', {name: 'Back'}).click()
  await page.locator('.soundsPanel[aria-label="Sounds"]').waitFor()
  await nextTip()
  await nextTip()
  await tour.getByRole('button', {name: 'Set up my agent'}).click()
  await handoff.waitFor()
  await page.keyboard.press('Escape')
  await handoff.waitFor({state: 'hidden'})
  const noteRequests = []
  const trackNotes = req => { if (req.url().endsWith('.notes.md')) noteRequests.push(req.url()) }
  page.on('request', trackNotes)
  await visit('/s/iron-bend#notes')
  await page.waitForFunction(() => window.oneTwentyEight?.song().slug === 'iron-bend')
  // Let authors change the story and its section links freely.
  await notes.locator('article').waitFor()
  await page.waitForFunction(() => document.querySelector('.linerBody article')?.textContent)
  page.off('request', trackNotes)
  assert.deepEqual(noteRequests, [], 'Published notes should already be in the song document')
  const jumps = notes.locator('.barLink')
  if (await jumps.count()) {
    const link = jumps.last()
    const bar = Number((await link.getAttribute('title')).split(' ').pop())
    await link.click()
    await page.waitForFunction(bar => oneTwentyEight.song().position === bar - 1, bar)
  } else await notes.getByRole('button', {name: 'Done'}).click()
  assert.equal(await page.evaluate(() => oneTwentyEight.song().playing), false)
  assert.equal(new URL(page.url()).hash, '')
  await visit('/s/iron-bend')
  await page.locator('.trackRow').first().waitFor()
  await page.locator('button.play:enabled:visible').first().waitFor()
  const composer = page.locator('.statusCredit')
  assert.equal(await composer.textContent(), 'Composed by GPT-6.3')
  assert.equal(await composer.locator('[title="OpenAI"] svg').count(), 1)
  assert.match(await page.evaluate(() => oneTwentyEight.docs('song')), /^# Iron Bend\n/)
  assert.equal(await page.evaluate(async () => JSON.parse(await oneTwentyEight.docs('covers')).default), 'score')
  const banner = page.locator('.banner.error')
  assert.deepEqual(await banner.allTextContents(), [])
  const click = name => page.locator('button[aria-label="' + name + '"]:visible').first().click()
  // Never touch the operator's clipboard in a test.
  const mockClipboard = async (tab = page) => {
    await tab.evaluate(() => {
      window.copiedLink = null
      Object.defineProperty(navigator, 'clipboard', {configurable: true, value: {
        writeText: async text => { window.copiedLink = text }
      }})
    })
  }
  // Empty space does not take focus. Outside dismissal must work without blur.
  const agentDialog = page.getByRole('dialog', {name: 'Connect your agent'})
  const brief = agentDialog.getByLabel('What should your AI make or change?')
  const agentMode = agentDialog.getByRole('combobox', {name: 'Where your agent runs'})
  const fullPrompt = agentDialog.getByLabel('Full prompt')
  await mockClipboard()
  const footer = await page.locator('.statusbar').boundingBox()
  await click('Connect your agent')
  assert.equal(await agentMode.inputValue(), 'folder')
  await agentDialog.getByRole('button', {name: 'Choose a folder…'}).waitFor()
  await agentMode.selectOption('paste')
  await brief.fill('Keep the drums.')
  await agentDialog.getByRole('button', {name: 'Preview'}).click()
  await agentDialog.getByRole('button', {name: 'Copy prompt + code'}).click()
  assert.equal(await fullPrompt.inputValue(), await page.evaluate(() => window.copiedLink))
  assert.ok(await page.evaluate(() => window.copiedLink.endsWith(oneTwentyEight.song().code)))
  await agentMode.selectOption('browser')
  assert.match(await fullPrompt.inputValue(), /window\.oneTwentyEight\.help/)
  assert.doesNotMatch(await fullPrompt.inputValue(), /Current song code/)
  await page.mouse.click(footer.x + 3, footer.y + footer.height / 2)
  await agentDialog.waitFor({state: 'detached'})
  await click('Connect your agent')
  assert.equal(await brief.inputValue(), 'Keep the drums.')
  assert.equal(await agentMode.inputValue(), 'browser')
  assert.equal(await fullPrompt.count(), 0)
  await page.keyboard.press('Escape')
  await agentDialog.waitFor({state: 'detached'})
  await page.locator('.connectButton:focus').waitFor()
  const copyLink = async () => {
    await mockClipboard()
    await click('Share')
    await page.getByRole('menuitem', {name: 'Copy listening link', exact: true}).click()
    await page.waitForFunction(() => !!window.copiedLink)
    return page.evaluate(() => window.copiedLink)
  }
  const listening = await copyLink()
  assert.equal(listening, url + '/p/iron-bend')
  const player = await browser.newPage({viewport: {width: 390, height: 844}})
  // A rate-limited initial chunk should recover without reloading the player.
  let shareRequests = 0
  await player.route('**/_next/static/chunks/app/share/page-*.js', route =>
    ++shareRequests === 1 ? route.fulfill({status: 429, body: ''}) : route.continue())
  await player.goto(listening)
  await player.getByRole('button', {name: 'Play', exact: true}).click()
  await player.getByRole('button', {name: 'Pause', exact: true}).click()
  assert.equal(shareRequests, 2)
  assert.equal(await player.evaluate(() => performance.getEntriesByType('navigation')[0].type), 'navigate')
  const seek = player.getByRole('slider', {name: 'Seek'})
  await seek.press('Home')
  await seek.press('ArrowRight')
  assert.equal(await seek.getAttribute('aria-valuetext'), '0:05')
  assert.equal(await player.locator('a[href*="/r/"]').getAttribute('href'), url + '/r/iron-bend')
  await player.close()
  await page.bringToFront()
  const originalCode = await page.evaluate(() => oneTwentyEight.song().code)
  const remix = originalCode + '\n// Browser-only variation'
  await page.evaluate(text => oneTwentyEight.write(text), remix)
  assert.equal((await decodeShare(await copyLink())).code, remix)
  const quickDownload = page.getByRole('button', {name: 'Download .js', exact: true})
  assert.equal(await quickDownload.locator('kbd').textContent(), 'Ctrl+D')
  const readSource = async trigger => {
    const [songFile] = await Promise.all([page.waitForEvent('download'), trigger()])
    assert.equal(songFile.suggestedFilename(), 'iron-bend.js')
    return readFile(await songFile.path(), 'utf8')
  }
  const sourceFile = await readSource(() => quickDownload.click())
  assert.ok(sourceFile.includes('// Browser-only variation'))
  assert.match(sourceFile, /^\/\/ @from /m)
  await click('Code')
  const songHeader = page.getByRole('textbox', {name: 'Song header'})
  await songHeader.focus()
  assert.equal(await readSource(() => songHeader.press('Control+d')), sourceFile)
  assert.equal(await page.evaluate(() => oneTwentyEight.song().code), remix)
  await click('Visual')
  console.log('Song download button and Ctrl+D export the current draft')
  await page.evaluate(text => oneTwentyEight.write(text), originalCode)
  console.log('Published song URL and editable snapshot link passed')
  // Open the real second window. WebGL compilation failures surface as stageError.
  const visuals = page.locator('.statusbar .keysButton + .keysButton', {hasText: 'Visuals'})
  const [stage] = await Promise.all([page.waitForEvent('popup'), visuals.click()])
  stage.on('pageerror', err => errors.push(err.message))
  await stage.setViewportSize({width: 800, height: 450})
  await stage.locator('.stageError, .showBar .play:enabled').first().waitFor({state: 'attached'})
  assert.deepEqual(await stage.locator('.stageError').allTextContents(), [])
  assert.equal(await stage.locator('.now b').textContent(), 'Iron Bend')
  const scene = stage.locator('.scenes [aria-pressed="true"]')
  assert.equal(await scene.getAttribute('aria-label'), 'Iris')
  await stage.keyboard.press('9')
  await stage.locator('.scenes [aria-label="Dunes"][aria-pressed="true"]').waitFor()
  assert.equal(await stage.locator('.auto').getAttribute('aria-pressed'), 'false')
  const colours = () => stage.locator('.swatches i').evaluateAll(nodes => nodes.map(n => n.style.background))
  const before = await colours()
  await stage.getByRole('button', {name: 'Next colours'}).press('Enter')
  assert.notDeepEqual(await colours(), before)
  assert.equal(await stage.locator('.scenePreview').count(), 12)
  // Source is opt-in. Only the actual popup gets the evaluated score.
  const liveCode = stage.getByRole('button', {name: 'Live code'})
  assert.equal(await stage.locator('.stage > canvas').count(), 1)
  // Read the scene before post-processing. Its alpha marks the actual
  // strokes so a late screen overlay cannot pass as scene integration.
  const sceneHasCode = () => stage.evaluate(() => {
    const gl = document.querySelector('.stage > canvas').getContext('webgl2')
    const fb = gl.createFramebuffer()
    gl.bindFramebuffer(gl.READ_FRAMEBUFFER, fb)
    try {
      const scene = gl.getParameter(gl.TEXTURE_BINDING_2D)
      gl.framebufferTexture2D(gl.READ_FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, scene, 0)
      const bytes = gl.getParameter(gl.IMPLEMENTATION_COLOR_READ_TYPE) === gl.UNSIGNED_BYTE
      const size = gl.drawingBufferWidth * gl.drawingBufferHeight * 4
      const pixels = bytes ? new Uint8Array(size) : new Float32Array(size)
      gl.readPixels(0, 0, gl.drawingBufferWidth, gl.drawingBufferHeight, gl.RGBA, bytes ? gl.UNSIGNED_BYTE : gl.FLOAT, pixels)
      if (gl.getError() !== gl.NO_ERROR) throw new Error('Could not read the WebGL scene')
      for (let i = 3; i < size; i += 4) if (pixels[i] < (bytes ? 220 : .86)) return true
      return false
    } finally {
      gl.bindFramebuffer(gl.READ_FRAMEBUFFER, null)
      gl.deleteFramebuffer(fb)
    }
  })
  const codePass = enabled => stage.waitForFunction(value => {
    const gl = document.querySelector('.stage > canvas').getContext('webgl2')
    const program = gl.getParameter(gl.CURRENT_PROGRAM)
    const uniform = program && gl.getUniformLocation(program, 'liveCode')
    return uniform && gl.getUniform(program, uniform) === value
  }, Number(enabled))
  await codePass(false)
  await stage.evaluate(() => {
    window.scoreUpdates = []
    window.playedCalls = []
    addEventListener('message', e => {
      if (e.data?.type !== 'stage-score') return
      if (e.data.source) window.scoreUpdates.push(e.data.source)
      for (const h of e.data.strikes) for (const loc of h.locations) {
        if (loc.origin === 'call') window.playedCalls.push(window.scoreUpdates.at(-1)?.slice(loc.start, loc.end))
      }
    })
  })
  await stage.keyboard.press('l')
  assert.equal(await liveCode.getAttribute('aria-pressed'), 'true')
  await stage.waitForFunction(source => window.scoreUpdates.includes(source), originalCode)
  await codePass(true)
  assert.equal(await sceneHasCode(), true)
  // Both transports control the same scheduler. Iron Bend uses a score of
  // sample slots, so its hits should light the generating code in the header.
  await click('Code')
  await page.locator('.preamble textarea').waitFor()
  await page.evaluate(() => {
    oneTwentyEight.stop()
    window.sawGenerator = false
    const header = document.querySelector('.preamble')
    const observer = new MutationObserver(() => {
      if (header.querySelector('.hlBox:not([hidden])')) {
        window.sawGenerator = true
        observer.disconnect()
      }
    })
    observer.observe(header, {attributes: true, childList: true, subtree: true})
  })
  await stage.mouse.move(200, 150)
  await stage.locator('.showTransport .play[aria-label="Play"]').click()
  await page.waitForFunction(() => oneTwentyEight.song().playing && window.sawGenerator)
  await stage.waitForFunction(() => window.playedCalls.some(s => s?.startsWith('put(')))
  await page.locator('.toolbar .play[aria-label="Pause"]').click()
  await stage.locator('.showTransport .play[aria-label="Play"]').waitFor({state: 'attached'})
  await page.locator('.toolbar .play[aria-label="Play"]').click()
  await stage.locator('.showTransport .play[aria-label="Pause"]').waitFor({state: 'attached'})
  await stage.locator('.scenes [aria-label="Dunes"]').focus()
  await stage.keyboard.press('Space')
  await page.waitForFunction(() => !oneTwentyEight.song().playing)
  // Spaces still belong to the editor until Escape releases focus.
  await page.locator('.preamble textarea').focus()
  assert.equal(await page.evaluate(() => document.activeElement.dispatchEvent(
    new KeyboardEvent('keydown', {code: 'Space', key: ' ', bubbles: true, cancelable: true})
  )), true)
  await page.keyboard.press('Escape')
  assert.equal(await page.locator('.preamble textarea:focus').count(), 0)
  // Holding Space must not retrigger playback or activate the last view button.
  await page.locator('.toolbar button[aria-label="Mix"]').focus()
  await page.keyboard.down('Space')
  await page.waitForFunction(() => oneTwentyEight.song().playing)
  await page.keyboard.down('Space')
  await page.keyboard.up('Space')
  assert.equal(await page.evaluate(() => oneTwentyEight.song().playing), true)
  assert.equal(await page.locator('.preamble textarea').isVisible(), true)
  await page.keyboard.press('Space')
  await page.waitForFunction(() => !oneTwentyEight.song().playing)
  await click('Visual')
  await click('L')
  await page.locator('.trackRow input[type="range"]').first().focus()
  await page.keyboard.press('Space')
  await page.waitForFunction(() => oneTwentyEight.song().playing)
  await page.keyboard.press('Space')
  await page.waitForFunction(() => !oneTwentyEight.song().playing)
  await click('M')
  await page.evaluate(() => oneTwentyEight.stop())
  console.log('Space playback, keyboard focus and repeat handling passed')
  await page.evaluate(text => oneTwentyEight.write(text), remix)
  await stage.waitForFunction(source => window.scoreUpdates.includes(source), remix)
  await liveCode.click()
  await codePass(false)
  assert.equal(await sceneHasCode(), false)
  await page.evaluate(text => oneTwentyEight.write(text), originalCode)
  for (const [key, name] of [['0', 'Eclipse'], ['-', 'Tide'], ['=', 'Prism']]) {
    await stage.keyboard.press(key)
    assert.equal(await scene.getAttribute('aria-label'), name)
  }
  await stage.keyboard.press('m')
  const motion = stage.getByRole('slider', {name: 'Motion'})
  await motion.press('ArrowLeft')
  assert.equal(await motion.inputValue(), '0.95')
  assert.equal(await scene.getAttribute('aria-label'), 'Prism')
  const response = stage.getByRole('slider', {name: 'Response'})
  await response.press('Home')
  assert.equal(await response.inputValue(), '0')
  assert.equal(await stage.getByRole('button', {name: 'Auto flash'}).getAttribute('aria-pressed'), 'false')
  await stage.getByRole('button', {name: 'Reset'}).press('Enter')
  assert.equal(await response.inputValue(), '1')
  assert.equal(await motion.inputValue(), '1')
  await stage.keyboard.press('Escape')
  const cue = stage.getByRole('slider', {name: 'Song bar'})
  await cue.press('End')
  await page.waitForFunction(() => oneTwentyEight.song().position === oneTwentyEight.song().bars - 1)
  await stage.waitForFunction(() => {
    const bar = document.querySelector('.stageTimeline input')
    return bar.value === bar.max
  })
  await cue.press('Home')
  await page.waitForFunction(() => oneTwentyEight.song().position === 0)
  await stage.keyboard.press('8')
  await stage.locator('.scenes [aria-label="Iris"][aria-pressed="true"]').waitFor()
  await stage.close()
  console.log('Visuals window, shaders and scene controls passed')
  await click('Mix')
  await page.locator('.strip').first().waitFor()
  for (const width of [1366, 1024, 768, 375, 320]) {
    await page.setViewportSize({width, height: 740})
    const bar = page.locator('.toolbar')
    await page.locator('.strip.master').waitFor()
    // The library column transitions to its narrower width at tablet sizes.
    await page.locator('.window').first().evaluate(el => Promise.allSettled(el.getAnimations().map(a => a.finished)))
    assert.ok(await bar.evaluate(el => el.scrollWidth <= el.clientWidth + 1), 'Toolbar overflow at ' + width)
    assert.ok(await bar.locator('.titleBlock').evaluate(el => el.clientWidth >= 40), 'Missing song title at ' + width)
  }
  await page.setViewportSize({width: 1366, height: 850})
  console.log('Search fields, responsive toolbar and master strip passed')
  await click('Code')
  await page.locator('textarea').first().waitFor()
  await click('Visual')
  await click('Sounds')
  await page.locator('.soundsPanelName').first().waitFor()
  assert.deepEqual(await searchStyle(page.getByPlaceholder('Search sounds')), desktopSearch)
  await page.getByPlaceholder('Search sounds').fill('floor')
  await page.locator('.soundsPanelName').filter({hasText: /floor/i}).first().waitFor()
  await click('Plugins')
  await page.locator('.pluginRow').first().waitFor()
  assert.deepEqual(await searchStyle(page.getByPlaceholder('Search plugins')), desktopSearch)
  await page.setViewportSize({width: 768, height: 740})
  await page.waitForFunction(() => {
    const panel = document.querySelector('.pluginsPanel').getBoundingClientRect()
    const surface = document.querySelector('.surface').getBoundingClientRect()
    return panel.left >= 0 && panel.right <= innerWidth && panel.width > 200 && surface.width > 350
  })
  assert.deepEqual(await page.locator('.arrangeTools .segmented button').allInnerTexts(), ['S', 'M', 'L'])
  await page.setViewportSize({width: 1366, height: 850})
  await page.locator('.pluginRow').filter({hasText: 'Slipstream'}).waitFor()
  await page.locator('.nativeRow').filter({hasText: 'Fade out'}).waitFor()
  assert.equal(await page.locator('.nativeRow').count(), await page.evaluate(() => oneTwentyEight.effects().length))
  console.log('Plugin count', await page.locator('.pluginRow').count())
  await click('Plugins')
  // Keep both scroll directions testable even when the current demo fits in one screen.
  await page.evaluate(() => oneTwentyEight.create('// @title Scroll test\n// @bars 160\nsetcpm(60)\nlead: note("c3").s("sine")'))
  await page.waitForFunction(() => document.querySelector('.arrange')?.scrollWidth > innerWidth)
  await click('Play')
  await page.getByRole('button', {name: 'Pause', exact: true}).first().waitFor()
  await page.evaluate(() => { oneTwentyEight.seek(2); oneTwentyEight.seek(6); oneTwentyEight.seek(3) })
  await page.waitForFunction(() => oneTwentyEight.song().playing && oneTwentyEight.song().position >= 3)
  // Scroll beyond the playhead in both directions. Wait for the audio clock
  // to advance so a frame that snaps back cannot go unnoticed.
  const timeline = page.locator('.arrange')
  const scrollDuringPlayback = async (end) => {
    const {left, bar} = await timeline.evaluate((el, end) => {
      el.scrollLeft = end ? el.scrollWidth : 0
      return {left: el.scrollLeft, bar: oneTwentyEight.song().position}
    }, end)
    assert.ok(end ? left > 100 : left === 0)
    await page.waitForFunction(bar => oneTwentyEight.song().playing && oneTwentyEight.song().position > bar + 0.1, bar)
    assert.equal(await timeline.evaluate(el => el.scrollLeft), left)
  }
  await scrollDuringPlayback(true)
  await page.evaluate(() => oneTwentyEight.seek(oneTwentyEight.song().bars - 6))
  await page.waitForFunction(() => oneTwentyEight.song().playing && oneTwentyEight.song().position >= oneTwentyEight.song().bars - 6)
  await scrollDuringPlayback(false)
  await page.evaluate(() => { oneTwentyEight.seek(6); oneTwentyEight.stop() })
  await page.waitForFunction(() => !oneTwentyEight.song().playing)
  await page.waitForTimeout(2100)
  assert.equal(await page.evaluate(() => oneTwentyEight.song().playing), false)
  assert.deepEqual(await banner.allTextContents(), [])
  assert.deepEqual(requests.filter(p => p.startsWith('/api/') || p === '/library.json'), [])
  await page.waitForFunction(() => window.oneTwentyEight?.sounds('floor').length)
  const library = JSON.parse(await readFile(resolve(root, 'library.json'), 'utf8'))
  for (const song of library) {
    const loaded = await page.evaluate(id => oneTwentyEight.open(id), song.slug)
    assert.equal(loaded.slug, song.slug)
    assert.equal(loaded.title, song.title)
    // The starter template is intentionally empty. Check each public score against its catalog.
    assert.equal(loaded.tracks.length, song.facts.tracks.length, song.slug)
    await page.waitForFunction(() => !document.body.innerText.includes('Loading sounds…'))
    const current = await page.evaluate(() => oneTwentyEight.song())
    // Report catalog errors with the other browser errors after exercising the
    // remaining workflows. A broken demo must still fail the smoke run.
    if (current.error) {
      errors.push(song.slug + ' failed: ' + current.error)
      console.error(errors.at(-1))
      continue
    }
    console.log('Opened', song.slug, loaded.tracks.length, 'tracks')
  }
  // Keep the automation check independent of the current demo selection.
  await page.evaluate(() => {
    const tracks = Array.from({length: 12}, (_, i) =>
      (i ? 'part' + i : 'floor') + ': s("sine").gain(sweep([1,.264],[8,.325],[16,.29]))')
    return oneTwentyEight.create(['// @title Automation', '// @bars 16', 'setcpm(30)',
      'const sweep = (...points) => signal(t => points.filter(([bar]) => bar <= Number(t) + 1).at(-1)[1])',
      '', ...tracks].join('\n'))
  })
  const snapshot = () => page.evaluate(() => {
    const {code, position, playing} = oneTwentyEight.song()
    return {code, position, playing}
  })
  const beforeInspection = await snapshot()
  await click('Mix')
  await page.locator('.mixAutomation').nth(11).waitFor()
  assert.equal(await page.locator('.mixAutomation').count(), 12)
  const trims = () => page.locator('.strip .fader').evaluateAll(nodes => nodes.map(n => n.getAttribute('aria-valuenow')))
  const levels = await trims()
  await click('Visual')
  await page.keyboard.press('a')
  const floor = page.locator('.trackRow[data-track="floor"]')
  await floor.locator('.gainMarks').waitFor({state: 'attached'})
  await floor.locator('.volumeButton').click()
  const plot = page.locator('.volumeRow .volumePlot')
  await plot.hover({position: {x: 2, y: 40}})
  assert.match(await plot.locator('.gainTip').innerText(), /^Bar 1 · −11.6 dB$/)
  await plot.press('ArrowRight')
  assert.equal(await plot.locator('.gainTip').innerText(), 'Bar 8 · −9.8 dB')
  await click('Volume automation')
  assert.equal(await page.locator('.volumePlot').count(), 0)
  assert.deepEqual(await snapshot(), beforeInspection)
  await click('Mix')
  await page.locator('.mixAutomation').nth(11).waitFor()
  assert.deepEqual(await trims(), levels)
  await click('Visual')
  // Edits made through the browser agent API refresh the same track in place.
  const part = '// @title Gain test\n// @bars 4\nsetcpm(30)\nkeys: note("c3 e3").s("sine")'
  await page.evaluate(code => oneTwentyEight.create(code + '.gain("0.2 0.5")'), part)
  await click('Volume automation')
  const lane = page.locator('[data-track="keys"] .volumeButton')
  await lane.click()
  assert.equal(await page.locator('.volumeRow b').innerText(), 'Event gain')
  await page.evaluate(code => oneTwentyEight.write(code + '.gain(.3)'), part)
  await lane.waitFor({state: 'detached'})
  assert.equal(await page.locator('.volumePlot').count(), 0)
  await click('Volume automation')
  console.log('Read-only volume curves, agent gain edits and independent mixer trims passed')
  // A rack follows the draft, including implicit plugins and bypassed calls.
  const rackButton = page.getByRole('button', {name: /^Open plugin rack for Keys,/})
  const rack = page.getByRole('dialog', {name: 'Plugin rack for Keys'})
  const chain = part + '.lofi().tapeOff() // .sixty()'
  await page.evaluate(code => oneTwentyEight.write(code), chain)
  await rackButton.waitFor()
  assert.equal(await rackButton.innerText(), '2')
  assert.equal(await rackButton.getAttribute('aria-label'), 'Open plugin rack for Keys, Byte Me → Meltdown (off)')
  assert.equal(await rackButton.getAttribute('data-bypassed'), null)
  await rackButton.hover()
  await page.getByRole('tooltip').filter({hasText: 'Byte Me → Meltdown (off)'}).waitFor()
  await rackButton.click()
  // Plugin help and the live value share one layer, even above a rack popover.
  const bits = rack.getByRole('slider', {name: 'Bits', exact: true})
  const dial = bits.locator('..')
  await dial.hover()
  const help = page.getByRole('tooltip').filter({hasText: 'Lower the bit depth'})
  await help.waitFor()
  assert.equal(await page.getByRole('tooltip').count(), 1)
  assert.equal(await dial.getAttribute('title'), null)
  assert.equal(await help.locator('.tooltipValue').innerText(), 'Bits 6')
  assert.match(await help.innerText(), /Double-click to reset to 6/)
  assert.equal(await help.evaluate(el => {
    const r = el.getBoundingClientRect()
    const popover = document.querySelector('[data-rack-dialog]').closest('.popover')
    return el.scrollWidth <= el.clientWidth && el.scrollHeight <= el.clientHeight &&
      r.left >= 7 && r.right <= innerWidth - 7 && r.top >= 7 && r.bottom <= innerHeight - 7 &&
      Number(getComputedStyle(el).zIndex) > Number(getComputedStyle(popover).zIndex)
  }), true)
  await page.mouse.move(1, 1)
  await help.waitFor({state: 'detached'})
  await rack.getByRole('switch', {name: 'Byte Me on Keys'}).click()
  assert.equal(await rackButton.getAttribute('data-bypassed'), 'true')
  assert.equal(await rack.getByRole('switch', {name: 'Byte Me on Keys'}).evaluate(el => el === document.activeElement), true)
  await page.keyboard.press('Escape')
  await rack.waitFor({state: 'detached'})
  await click('Mix')
  await rackButton.waitFor()
  assert.equal(await rackButton.getAttribute('data-bypassed'), 'true')
  await rackButton.press('Enter')
  await rack.getByRole('button', {name: 'Remove Meltdown from Keys'}).click()
  assert.equal(await rackButton.innerText(), '')
  await rack.getByRole('switch', {name: 'Byte Me on Keys'}).click()
  assert.equal(await rackButton.getAttribute('data-bypassed'), null)
  await rack.getByRole('button', {name: 'Open Byte Me on Keys in a window'}).click()
  await rack.waitFor({state: 'detached'})
  // Detach an existing panel. Its controls stay connected to the same
  // source, and docking must release the browser window.
  const [popup] = await Promise.all([page.waitForEvent('popup'), click('Pop out Byte Me on Keys')])
  const detached = popup.locator('[data-mode="popup"]:not([data-skeleton])')
  await detached.waitFor()
  assert.match(await popup.title(), /Byte Me.*Keys/)
  await popup.getByRole('button', {name: 'Turn off Byte Me'}).click()
  await page.waitForFunction(() => document.querySelector('[data-rack-trigger][aria-label*="Byte Me (off)"]'))
  await popup.getByRole('button', {name: 'Turn on Byte Me'}).click()
  await Promise.all([popup.waitForEvent('close'), popup.getByRole('button', {name:'Dock'}).click()])
  await click('Close Byte Me')
  await page.evaluate(code => oneTwentyEight.write(code), part)
  await rackButton.waitFor({state: 'detached'})
  await click('Visual')
  console.log('Track plugin badges, bypass, removal and rack windows passed')
  // Play a 24-track score while the arrangement is still being analysed.
  // Keep timing diagnostics separate from correctness on shared CI runners.
  const stress = await page.evaluate(async () => {
    const tracks = Array.from({length: 24}, (_, i) =>
      'part' + i + ': note("c3 ~ g3 ~ eb3 ~ g3 ~").s("sine").gain(.004)')
    tracks[0] += '.orbit(23).room(.2).size(6)'
    await oneTwentyEight.create(['// @title Dense arrangement', '// @bars 128', 'setcpm(32)', ...tracks].join('\n'))
    await oneTwentyEight.play(32)
    const before = oneTwentyEight.song().position
    await new Promise(resolve => setTimeout(resolve, 2300))
    const {position, error, playing} = oneTwentyEight.song()
    const room = window.getSuperdoughAudioController().nodes[23].reverbNode.buffer
    const roomFrames = room?.length
    const stats = window.getAudioContext?.().playbackStats
    oneTwentyEight.stop()
    return {before, position, error, playing, roomFrames, count: Object.keys(oneTwentyEight.levels().tracks).length, underruns: stats?.underrunEvents}
  })
  assert.equal(stress.error, null)
  assert.equal(stress.count, 24)
  assert.ok(stress.roomFrames > 0 && stress.roomFrames <= 120000)
  assert.ok(stress.playing && stress.position > stress.before)
  console.log('Dense arrangement playback', stress)
  const example = '// @title Smoke\n// @bars 2\n// @bpm 120\n// @uses lofi@1\n\nsetcpm(120/4)\n\nbass: note("c2 g2").s("sine").lofi().gain(.1)'
  assert.match(await page.evaluate(() => oneTwentyEight.docs()), /window.oneTwentyEight/)
  const libraryDoc = await page.evaluate(() => oneTwentyEight.docs('skills'))
  assert.match(libraryDoc, /strudel-producer/)
  const firstLight = await (await page.request.get(url + '/skills/first-light.js')).text()
  assert.ok(libraryDoc.includes(firstLight) && firstLight.includes('@uses room-takes'))
  await page.evaluate(code => oneTwentyEight.create(code), firstLight)
  const scoreStart = requests.length
  const score = await page.evaluate(() => oneTwentyEight.analyze({tracks: ['kick', 'bass'], phraseBars: 4}))
  assert.equal(score.attacks, 44)
  assert.equal(score.collisions.count, 14)
  assert.equal(score.harmony.pitchedNotes, 16)
  assert.equal(score.harmony.available, true)
  assert.equal(score.harmony.coverage.find(r => r.track === 'kick').pitched, 0)
  assert.equal(score.momentum.phrases.length, 2)
  assert.deepEqual(score.samples.unresolved, [])
  assert.deepEqual(await page.evaluate(() => oneTwentyEight.collisions({from: 4, to: 4, tracks: ['kick', 'bass']})),
    {withinMs: 25, count: 0, pairCount: 0, pairs: []})
  assert.equal(await page.evaluate(async () => (await oneTwentyEight.harmony({tracks: ['bass']})).pitchedNotes), 16)
  assert.equal(await page.evaluate(async () => (await oneTwentyEight.groove({tracks: ['kick']})).tracks[0].medianMs), 0)
  assert.equal(await page.evaluate(async () => (await oneTwentyEight.momentum({phraseBars: 4})).phraseCount), 2)
  const inspected = await page.evaluate(() => oneTwentyEight.samples.analyze({tracks: ['kick'], inspect: true}))
  assert.ok(inspected.recordings[0].durationMs > 0)
  assert.equal(await page.evaluate(() => oneTwentyEight.math.cycles(20,120)), .01)
  assert.equal(await page.evaluate(() => oneTwentyEight.song().playing), false)
  assert.equal(await page.evaluate(() => oneTwentyEight.song().code), firstLight)
  assert.equal(requests.slice(scoreStart).some(p => p === '/render'), false)
  console.log('Score analysis, phrase changes and source inspection passed without rendering')
  const draftLevels = await page.evaluate(() => oneTwentyEight.listen())
  assert.equal(draftLevels.clipped, false)
  assert.equal(draftLevels.rmsDbPerBar.length, 8)
  assert.deepEqual(draftLevels.silentBars, [])
  assert.ok(draftLevels.rmsDbPerBar[4] > draftLevels.rmsDbPerBar[3] + 3, 'Missing kick return after bar 4')
  for (const skill of ['producer', 'listen', 'mix', 'mastering', 'reference', 'samples', 'arrangement']) {
    const doc = await page.evaluate(name => oneTwentyEight.docs(name), skill)
    assert.ok(doc.includes('name: strudel-' + skill))
  }
  assert.equal(await page.evaluate(() => oneTwentyEight.plugins().some(p => p.id === 'lofi')), true)
  const sixty = await page.evaluate(async () => JSON.parse(await oneTwentyEight.docs('plugin:sixty')))
  assert.equal(sixty.docsUrl, '/plugins/sixty#manual')
  assert.match(sixty.manual, /Choosing a chorus/)
  assert.ok(sixty.params.sixty.every(p => p.description))
  // A delayed cyclic note has a predecessor before bar one. The renderer
  // never plays it. Only the note at 250 ms overlaps the 800 ms custom note.
  await page.evaluate(() => oneTwentyEight.write('// @bars 1\nsetcpm(120/4)\nlead: s("sine").withValue(v => ({...v, scoreMidi:60, scoreSeconds:.8}))\nbass: note("cs4").late(.125)'))
  const customNotes = await page.evaluate(() => oneTwentyEight.harmony())
  assert.deepEqual(customNotes.overlaps.map(o => o.ms), [550])
  // Use the duration Strudel schedules, including short and extended gates.
  const gates = await page.evaluate(async () => {
    const code = '// @bars 2\n// @bpm 120\nsetcpm(120/4)\n'
    const report = async (text, bar = 1) => {
      const result = await oneTwentyEight.write(code + text)
      if (!result.ok) throw Error(result.error)
      return oneTwentyEight.analyze({from: bar, to: bar})
    }
    const short = await report('a: note("c4").clip(.1)\nb: note("cs4").late(.2)')
    const dur = await report('a: note("c4").dur(.25)\nb: note("~ cs4")')
    const held = await report('a: note("c4 ~").legato(1.5)\nb: note("~ cs4")')
    const carry = await report('a: note("<c4 ~>").legato(1.5)\nb: note("<cs4 ~>").legato(1.5)', 2)
    const cut = await report("a: s('sine').withValue(v=>({...v,drum:'kick',drumSteps:['kick',null,'snare',null]}))\nb: note(\"~ c4\")")
    return [short.harmony.closeIntervals, dur.harmony.closeIntervals, held.harmony.overlaps[0]?.ms,
      carry.harmony.available, carry.harmony.overlaps[0]?.ms, cut.collisions.count, cut.events, cut.attacks]
  })
  assert.deepEqual(gates, [0, 0, 500, true, 1000, 1, 2, 3])
  // A protected output can conceal overload at the input to the master bus.
  await page.evaluate(() => oneTwentyEight.write('// @bars 2\nsetcpm(120/4)\nmaster({ceiling:-12})\na: note("c4").s("sine").gain(8)'))
  const limited = await page.evaluate(() => oneTwentyEight.listen())
  assert.equal(limited.clipped, false)
  assert.ok(limited.peakDb < 0 && limited.preMaster.peakDb > 0)
  assert.deepEqual(limited.preMaster.clippedBars, [1, 2])
  console.log('Scheduled gates, marked drum strokes and raw overload checks passed')
  const slug = await page.evaluate(code => oneTwentyEight.create(code), example)
  assert.equal(await page.evaluate(() => oneTwentyEight.song().slug), slug)
  const result = await page.evaluate(code => oneTwentyEight.write(code.replace('g2', 'b2')), example)
  console.log('Agent edit', result)
  assert.equal(result.ok, true)
  assert.ok(result.tracks.includes('bass'))
  const saved = await page.evaluate(() => oneTwentyEight.save())
  assert.equal(saved.ok, true)
  const report = await page.evaluate(() => oneTwentyEight.listen())
  console.log('Offline listen', report)
  assert.equal(report.rmsDbPerBar.length, 2)
  assert.equal(report.silentBars.length, 0)
  assert.equal(report.clipped, false)
  assert.equal((await decodeShare(await copyLink())).code, await page.evaluate(() => oneTwentyEight.song().code))
  // Compare the same performance, apply the draft, then export that song.
  await click('Mix')
  await page.locator('.strip.master .masterSpacer button').click()
  const masterRack = page.getByRole('dialog', {name: 'Master FX'})
  await masterRack.getByLabel('Master preset').selectOption({label: 'Warm print'})
  await masterRack.getByRole('button', {name: 'Measure A/B'}).click()
  await masterRack.getByRole('button', {name: 'Play matched'}).click()
  assert.equal(await masterRack.locator('tbody tr').count(), 2)
  await masterRack.getByText('A · Original', {exact: true}).click()
  await masterRack.getByRole('button', {name: 'Stop loop'}).click()
  await masterRack.getByRole('button', {name: 'Apply to song'}).click()
  await masterRack.waitFor({state: 'hidden'})
  await click('Visual')
  assert.match(await page.evaluate(() => oneTwentyEight.song().code), /type: 'tape'/)
  const download = page.waitForEvent('download')
  await click('Share')
  await page.getByText('Download WAV', {exact: true}).click()
  const wav = await readFile(await (await download).path())
  assert.equal(wav.toString('ascii', 0, 4), 'RIFF')
  assert.equal(wav.readUInt32LE(40), wav.length - 44)
  assert.ok(wav.subarray(44).some(b => b !== 0))
  const mp3Download = page.waitForEvent('download')
  await click('Share')
  await page.getByText('Download MP3', {exact: true}).click()
  const mp3 = await readFile(await (await mp3Download).path())
  assert.equal(mp3[0], 0xff)
  assert.equal(mp3[1] & 0xe0, 0xe0)
  assert.ok(mp3.length > 50000)
  // The browser picks H.264/AAC or VP9/Opus according to platform support.
  await click('Share')
  await page.getByText('Export video…', {exact: true}).click()
  const videoSheet = page.getByRole('dialog', {name: 'Export video'})
  await videoSheet.getByLabel('First bar').fill('1')
  await videoSheet.getByLabel('Last bar').fill('1')
  await videoSheet.getByRole('button', {name: 'Create video'}).click()
  const preview = videoSheet.locator('video')
  await preview.waitFor({timeout: 60000})
  await page.waitForFunction(() => document.querySelector('video[aria-label="Finished video"]')?.readyState >= 2)
  const [w, h, duration] = await preview.evaluate(v => [v.videoWidth, v.videoHeight, v.duration])
  assert.deepEqual([w, h], [1080, 1080])
  assert.ok(Math.abs(duration - 240 / (await page.evaluate(() => oneTwentyEight.song().bpm))) < .1)
  const movie = page.waitForEvent('download')
  await videoSheet.getByRole('button', {name: /^Download /}).click()
  const file = await movie
  assert.match(file.suggestedFilename(), /-1-1\.(mp4|webm)$/)
  const bytes = await readFile(await file.path())
  assert.ok(bytes.length > 10000)
  if (file.suggestedFilename().endsWith('.mp4')) {
    assert.ok(bytes.includes('avc1') && bytes.includes('mp4a'))
  } else assert.ok(bytes.includes('V_VP9') && bytes.includes('A_OPUS'))
  await videoSheet.getByRole('button', {name: 'Done'}).click()

  assert.equal(await page.evaluate(async () => {
    const blob = await oneTwentyEight.audio()
    const ctx = new OfflineAudioContext(2, 1, 44100)
    const decoded = await ctx.decodeAudioData(await blob.arrayBuffer())
    return blob.type === 'audio/mpeg' && decoded.duration >= 4 && decoded.getChannelData(0).some(x => Math.abs(x) > .001)
  }), true)
  assert.equal(new URL(page.url()).pathname, '/my/' + slug.slice(3))
  await page.reload()
  await page.waitForFunction(id => window.oneTwentyEight?.song().slug === id && oneTwentyEight.song().code.includes('b2'), slug)
  await visit('/?song=' + slug)
  await page.waitForFunction(id => window.oneTwentyEight?.song().slug === id, slug)
  assert.equal(new URL(page.url()).pathname, '/my/' + slug.slice(3))
  // Supply a real browser-owned directory in place of the OS picker.
  await page.evaluate(async () => {
    const dir = await window.showDirectoryPicker()
    const plugin = await (await dir.getDirectoryHandle('plugins', {create: true})).getDirectoryHandle('quiet', {create: true})
    const write = async (d, name, value) => {
      const stream = await (await d.getFileHandle(name, {create: true})).createWritable()
      await stream.write(value)
      await stream.close()
    }
    await write(plugin, 'plugin.json', JSON.stringify({name: 'Quiet', id: 'quiet', version: '1.0.0', license: 'GPL-3.0-or-later',
      provides: {functions: ['quiet']}, params: {quiet: [{name: 'gain', min: 0, max: 1, step: .01, default: .12}]}}))
    await write(plugin, 'index.js', 'export default ({chain}) => chain("quiet", (v, p) => ({...v, gain: p.gain}))')
    await write(dir, 'folder-test.js', '// @title Folder test\n// @bars 1\n// @uses quiet@1\n\nlead: note("a3").s("sine").quiet(.1)')
  })
  await page.locator('.sidebar').getByText('Open a folder…').first().click()
  const connection = page.getByRole('dialog', {name: 'Connect folder'})
  assert.equal(await connection.getByRole('checkbox', {name: 'Create AGENTS.md'}).isChecked(), false)
  await connection.getByRole('button', {name: 'Connect folder'}).click()
  await page.waitForFunction(() => oneTwentyEight.list().some(s => s.slug === 'fs:folder-test'))
  await click('Plugins')
  const folderPlugin = page.locator('.pluginsPanel .folderPlugins .pluginRow').filter({hasText: 'Quiet'})
  await folderPlugin.getByText('Needs approval').waitFor()
  await page.evaluate(() => oneTwentyEight.ready())
  assert.equal(await page.evaluate(() => oneTwentyEight.describe('quiet')), null)
  assert.equal(await folderPlugin.getAttribute('draggable'), 'false')
  await page.getByRole('button', {name: 'Enable', exact: true}).click()
  await folderPlugin.getByText('.quiet(.12)', {exact: true}).waitFor()
  assert.equal(await page.evaluate(() => oneTwentyEight.describe('quiet')?.uses), '// @uses quiet')
  assert.equal(await page.evaluate(async () => JSON.parse(await oneTwentyEight.docs('plugin:quiet')).id), 'quiet')
  assert.equal(await folderPlugin.getAttribute('draggable'), 'true')
  await click('Close plugins')
  await page.evaluate(() => oneTwentyEight.open('fs:folder-test'))
  await mockClipboard()
  await click('Connect your agent')
  assert.equal(await agentMode.inputValue(), 'folder')
  await agentDialog.getByRole('button', {name: 'Copy prompt', exact: true}).click()
  assert.match(await page.evaluate(() => window.copiedLink), /Agent\/folder-test\.js/)
  await page.keyboard.press('Escape')
  await agentDialog.waitFor({state: 'detached'})
  assert.match(new URL(page.url()).pathname, /^\/local\/[\w-]+\/folder-test$/)
  // Opening the editor can finish before the folder agent sees its first snapshot.
  await page.waitForFunction(async () => {
    const dir = await (await window.showDirectoryPicker()).getDirectoryHandle('.128')
    try {
      const snapshot = await (await dir.getFileHandle('studio.json')).getFile()
      if (!snapshot.size) return false
      const state = JSON.parse(await snapshot.text())
      return state.source === 'folder' && state.song === 'folder-test'
    } catch (e) {
      if (e.name === 'NotFoundError' || e.name === 'NotReadableError') return false
      throw e
    }
  })
  await page.evaluate(async () => {
    const meta = await (await window.showDirectoryPicker()).getDirectoryHandle('.128')
    const stream = await (await meta.getFileHandle('commands.jsonl', {create:true})).createWritable()
    await stream.write('checkpoint Before external edit\nanalyze 1 1 lead\n')
    await stream.close()
  })
  const analysisRow = await page.evaluate(async () => {
    const meta = await (await window.showDirectoryPicker()).getDirectoryHandle('.128')
    const handle = await meta.getFileHandle('studio.json')
    for (let i = 0; i < 50; i++) {
      const {commands} = JSON.parse(await (await handle.getFile()).text())
      const result = commands.recent.find(row => row.line === 'analyze 1 1 lead')
      if (result) return result
      await new Promise(resolve => setTimeout(resolve, 150))
    }
    throw new Error('Connected folder did not receive the analysis result')
  })
  assert.equal(analysisRow.ok, true, String(analysisRow.result))
  assert.equal(analysisRow.result.slug, 'fs:folder-test')
  assert.equal(analysisRow.result.attacks, 1)
  await page.getByRole('button', {name: 'Open plugin rack for Lead, Quiet'}).waitFor()
  assert.deepEqual((await page.evaluate(() => oneTwentyEight.listen())).silentBars, [])
  await page.evaluate(async () => {
    const dir = await window.showDirectoryPicker()
    const f = await dir.getFileHandle('folder-test.js')
    const code = await (await f.getFile()).text()
    const stream = await f.createWritable()
    await stream.write(code.replace('Folder test', 'Live update'))
    await stream.close()
  })
  await page.waitForFunction(() => oneTwentyEight.song().title === 'Live update')
  const folderTake = await page.evaluate(async () => (await oneTwentyEight.history()).versions[0])
  assert.equal(folderTake.name, 'Before external edit')
  // An agent edit arriving with a browser draft must preserve both versions.
  await page.evaluate(async () => {
    const code = oneTwentyEight.song().code
    await oneTwentyEight.write(code.replace('Live update','Browser draft'))
    const dir = await window.showDirectoryPicker()
    const stream = await (await dir.getFileHandle('folder-test.js')).createWritable()
    await stream.write(code.replace('Live update','External take'))
    await stream.close()
    if ((await oneTwentyEight.save()).ok) throw new Error('Stale save overwrote an external edit')
  })
  await page.getByRole('button',{name:'Load disk version'}).click()
  await page.waitForFunction(() => oneTwentyEight.song().title === 'External take')
  const recovered = await page.evaluate(async () => {
    const rows = (await oneTwentyEight.history()).versions
    await oneTwentyEight.restore(rows.find(v=>v.kind==='discard').id)
    const dir = await window.showDirectoryPicker()
    const text = await (await (await dir.getFileHandle('folder-test.js')).getFile()).text()
    for (let i=0;i<4;i++) {
      await oneTwentyEight.write(text.replace('Browser draft','Revision '+i))
      await oneTwentyEight.save()
    }
    return {text, versions:(await oneTwentyEight.history()).versions}
  })
  assert.match(recovered.text,/Browser draft/)
  assert.equal(recovered.versions.filter(v=>v.kind==='save').length,1)
  assert.ok(recovered.versions.some(v=>v.id===folderTake.id))
  console.log('Song history, agent checkpoints, conflicting saves and grouped editor saves passed')
  await page.evaluate(async () => {
    const dir = await window.showDirectoryPicker()
    const plugins = await dir.getDirectoryHandle('plugins')
    const file = await (await plugins.getDirectoryHandle('quiet')).getFileHandle('index.js')
    const stream = await file.createWritable()
    await stream.write('throw new Error("Unapproved code ran")\nexport default () => {}')
    await stream.close()
  })
  await page.getByRole('button', {name: 'Block', exact: true}).click()
  const blocked = await page.evaluate(() => oneTwentyEight.write(oneTwentyEight.song().code))
  assert.equal(blocked.ok, false)
  assert.match(blocked.error, /needs your OK/)
  console.log('WAV, folder reload and plugin reapproval passed')
  await visit('/embed/iron-bend')
  await page.locator('.embedPlay:enabled').waitFor()
  const stems = page.locator('.embedStem button')
  assert.equal(await stems.count(), library.find(s => s.slug === 'iron-bend').facts.tracks.length)
  await stems.first().click()
  await page.locator('.embedStem.solo').waitFor()
  await page.locator('.embedPlay').click()
  await page.locator('.embedPlay[aria-label="Pause"]').waitFor()
  await stems.first().focus()
  await page.keyboard.press('Space')
  await page.locator('.embedPlay[aria-label="Play"]').waitFor()
  await page.locator('.embedStem.solo').waitFor()
  await page.setViewportSize({width: 390, height: 844})
  await page.emulateMedia({colorScheme: 'dark'})
  await visit('/s/iron-bend')
  await page.locator('.trackRow').first().waitFor()
  assert.deepEqual(await banner.allTextContents(), [])
  await click('Code')
  await page.locator('textarea').first().waitFor()
  await page.setViewportSize({width: 320, height: 680})
  // Public catalogs share the studio shell and load pack audio only on demand.
  await visit('/s/demo?lesson=1')
  const lesson = page.frameLocator('iframe[src*="#demo=lesson"]')
  const lessonButton = name => lesson.getByRole('button', {name, exact: true})
  const lessonCode = lesson.getByLabel('Song code')
  const lessonDocs = lesson.getByRole('link', {name: /Learn to code a beat/})
  assert.equal(await lessonDocs.getAttribute('href'), 'https://strudel.cc/workshop/first-sounds/')
  assert.equal(await lessonDocs.getAttribute('target'), '_blank')
  await lessonButton('Kick step 2').click()
  assert.match(await lessonCode.inputValue(), /ahFloor ahFloor/)
  await lessonButton('Reset step').click()
  assert.doesNotMatch(await lessonCode.inputValue(), /ahFloor ahFloor/)
  await lessonButton('Add a melody →').click()
  const chord = lesson.locator('.t-note.scrub').first()
  await chord.click({trial: true})
  const pos = await chord.boundingBox()
  await page.mouse.move(pos.x + 8, pos.y + 6)
  await page.mouse.down()
  await page.mouse.move(pos.x + 8, pos.y - 12)
  await page.mouse.up()
  assert.match(await lessonCode.inputValue(), /\[d4,f4,a4\]/)
  await lessonButton('Add an effect →').click()
  await lesson.locator('input[type=range]').first().press('ArrowUp')
  await lessonButton('Try an AI prompt →').click()
  assert.match(await lessonCode.inputValue(), /\[d4,f4,a4\][\s\S]*space: \.25/)
  await page.getByRole('button', {name: 'Close demo'}).click()
  assert.equal(await page.evaluate(() => oneTwentyEight.song().tracks.length), 0)
  console.log('Guided edits, reset and closing without changing the demo')

  // Stop the previous song's preloader before observing catalog traffic.
  // A sample requested by Iron Bend can finish after the next navigation.
  await page.goto('about:blank')
  const startCatalog = requests.length
  await visit('/plugins')
  await page.getByLabel('Search plugins').fill('wavefolder')
  const fold = page.locator('a[href="/plugins/fold-synth"]')
  await fold.locator('img').evaluate(img => img.decode())
  assert.equal(await page.locator('a[href="/plugins/bigroom"]').count(), 0)
  await fold.click()
  const pluginExamples = page.getByRole('link', {name: /^Try .* in 128 Computer$/})
  await pluginExamples.first().waitFor()
  const links = await pluginExamples.evaluateAll(els => els.map(a => a.getAttribute('href')))
  assert.ok(links.length >= 2 && new Set(links).size === links.length)
  for (const link of links) assert.match((await decodeShare(link)).code, /@uses fold-synth/)
  assert.equal(await page.locator('.welcome').evaluate(el => el.scrollWidth <= el.clientWidth), true)
  await visit('/sounds')
  await page.getByLabel('Sound pack', {exact: true}).selectOption('room-takes')
  await page.getByLabel('Sound role').selectOption('keys')
  await page.getByLabel('Search sounds').fill('upright')
  assert.equal(await page.locator('.welcome li').count(), 1)
  await page.locator('a[href="/sounds/room-takes"]').click()
  await page.waitForFunction(() => !!window.oneTwentyEight)
  assert.equal(await page.evaluate(() => !!oneTwentyEight.song().slug), false)
  assert.deepEqual(requests.slice(startCatalog).filter(p => p.startsWith('/packs/')), [])
  await mockClipboard()
  const upright = '// @uses room-takes\nnote("c#4").s("upright").bank("room_takes")'
  // The pack page can render before it hydrates; repeat the choice until it takes.
  for (let i = 0; i < 20; i++) {
    await page.getByLabel('Room Takes upright note').selectOption({label: 'C#4'})
    await click('Copy code for Room Takes upright')
    if (await page.evaluate(() => window.copiedLink) === upright) break
    await page.waitForTimeout(250)
  }
  assert.equal(await page.evaluate(() => window.copiedLink), upright)
  const played = page.waitForResponse(r => r.url().endsWith('/packs/room-takes/rtUprightCs4.wav'))
  await click('Play Room Takes upright')
  assert.ok((await played).ok())
  await click('Stop Room Takes upright')
  await page.getByLabel('Room Takes step variant').selectOption('1')
  await click('Copy code for Room Takes step')
  assert.match(await page.evaluate(() => window.copiedLink), /s\("step:1"\)/)
  assert.equal(await page.locator('.welcome').evaluate(el => el.scrollWidth <= el.clientWidth), true)
  console.log('Plugin examples, on-demand samples and Strudel snippets passed')
  const guideShots = []
  for (const path of ['/guide', '/guide/studio', '/guide/agent', '/guide/songs', '/guide/github', '/guide/more', '/guide/for-agents', '/about', '/stickers', '/poster/iron-bend']) {
    const beforeVisit = requests.length
    await visit(path)
    if (path === '/about') {
      assert.equal(await page.locator('.about').evaluate(el => el.scrollWidth <= el.clientWidth), true)
      assert.equal(requests.slice(beforeVisit).includes('/songs/iron-bend.js'), false)
      assert.equal(await page.locator('a[href="/s/iron-bend#notes"]').count(), 1)
      const position = page.getByRole('slider', {name: 'Song position'})
      await page.getByRole('button', {name: 'Play from bar 39'}).click()
      await page.getByRole('button', {name: 'Pause Iron Bend'}).waitFor()
      await page.waitForFunction(() => document.querySelector('input[aria-label="Song position"]').valueAsNumber > 38)
      await page.getByRole('button', {name: 'Pause Iron Bend'}).click()
      await page.getByRole('button', {name: 'Play Iron Bend'}).waitFor()
      assert.ok(Number(await position.inputValue()) >= 38)
    }
    if (path.startsWith('/guide')) {
      const images = page.locator('.guideShot img')
      guideShots.push(...await images.evaluateAll(nodes => nodes.map(img => new URL(img.src).pathname)))
      assert.equal(await images.evaluateAll(nodes => nodes.every(img =>
        img.alt && img.closest('a')?.href === img.src && img.closest('figure')?.querySelector('figcaption')?.textContent)), true)
      await images.evaluateAll(nodes => Promise.all(nodes.map(img => { img.loading = 'eager'; return img.decode() })))
      assert.equal(await page.locator('.guide').evaluate(el => el.scrollWidth <= el.clientWidth), true)
    }
    if (path === '/guide/studio') assert.equal(await page.locator('.guideShot img[src="/guide/mastering.png"]').count(), 1)
    if (path === '/guide/agent') {
      const setup = page.locator('.guideSetup')
      await setup.getByText('See the prompt').click()
      await setup.getByLabel('What should your AI make?').fill('Keep the piano')
      for (const [name, hint] of [['Folder', 'Open a folder'], ['Chrome', 'oneTwentyEight.create'], ['Chat app', 'Paste code']]) {
        await setup.getByRole('radio', {name}).click()
        const text = await setup.locator('pre').innerText()
        assert.ok(text.includes('Keep the piano') && text.includes(hint) && text.includes('https://128.computer/SKILL.md'))
      }
    }
    const overflow = await page.locator('.aboutBand h1, .posterBar').evaluateAll(nodes =>
      nodes.filter(el => el.scrollWidth > el.clientWidth + 1).map(el => el.tagName))
    assert.deepEqual(overflow, [], path + ' should fit a narrow screen')
  }
  const screenshots = (await readdir(resolve(root, 'guide'))).filter(file => file.endsWith('.png'))
  assert.deepEqual(guideShots.sort(), screenshots.map(file => '/guide/' + file).sort(),
    'Each exported guide screenshot should appear exactly once')
  // Transfer selected private audio between isolated profiles. No server-side
  // song or sample state is shared, including on a reload of the new draft.
  const projectPage = async path => {
    const tab = await browser.newPage({viewport: {width: 1366, height: 850}})
    await tab.route('https://raw.githubusercontent.com/**', route => route.fulfill({json: {}, headers: {'access-control-allow-origin': '*'}}))
    await tab.addInitScript(() => {
      localStorage.setItem('128.tourSeen', 'true')
      localStorage.setItem('128.dock', '"sounds"')
    })
    await tab.goto(url + path)
    await tab.waitForFunction(() => !!window.oneTwentyEight)
    return tab
  }
  // A library song needs its own editable file before an agent can work on it.
  const handoffPage = await projectPage('/s/iron-bend')
  await handoffPage.waitForFunction(() => oneTwentyEight.song().slug === 'iron-bend')
  await handoffPage.evaluate(() => {
    window.showDirectoryPicker = async () => (await navigator.storage.getDirectory()).getDirectoryHandle('My Beats', {create: true})
  })
  const connectAgent = handoffPage.getByRole('button', {name: 'Connect your agent'})
  const folderDialog = handoffPage.getByRole('dialog', {name: 'Connect your agent'})
  await connectAgent.click()
  await folderDialog.getByRole('button', {name: 'Choose a folder…'}).click()
  await handoffPage.getByRole('button', {name: 'Connect folder', exact: true}).click()
  await handoffPage.locator('.sidebar').getByText('My Beats', {exact: true}).first().waitFor()
  if (!await folderDialog.isVisible()) await connectAgent.click()
  await folderDialog.getByRole('button', {name: 'Save and open folder copy'}).click()
  await handoffPage.waitForFunction(() => oneTwentyEight.song().slug?.startsWith('fs:') && oneTwentyEight.song().remix === 'iron-bend')
  await connectAgent.click()
  await folderDialog.getByRole('button', {name: 'Preview', exact: true}).click()
  const folderBrief = await folderDialog.getByLabel('Full prompt').inputValue()
  assert.match(folderBrief, /My Beats\/iron-bend-remix\.js/)
  assert.doesNotMatch(folderBrief, /Current song code/)
  await handoffPage.close()
  const sender = await projectPage('/s/iron-bend')
  await sender.waitForFunction(() => oneTwentyEight.song().slug === 'iron-bend')
  // Remixes keep library credits after a rename, reload and return to source.
  const template = await sender.evaluate(() => oneTwentyEight.song())
  await sender.getByRole('button', {name: 'Remix', exact: true}).click()
  await sender.waitForFunction(() => oneTwentyEight.song().remix === 'iron-bend' && oneTwentyEight.song().slug?.startsWith('my-'))
  const parent = sender.getByRole('link', {name: 'Remix of Iron Bend'})
  assert.equal(await parent.getAttribute('href'), '/s/iron-bend')
  const copy = await sender.evaluate(() => oneTwentyEight.song())
  assert.equal(copy.title, 'Iron Bend (Remix)')
  assert.ok(copy.code.includes(template.code.match(/^\/\/ @by .*$/m)[0]))
  await sender.evaluate(() => oneTwentyEight.write(oneTwentyEight.song().code.replace('Iron Bend (Remix)', 'After dark')))
  await sender.evaluate(() => oneTwentyEight.save())
  await sender.reload()
  await sender.waitForFunction(() => window.oneTwentyEight?.song().title === 'After dark' && !!oneTwentyEight.song().slug)
  await parent.click()
  await sender.waitForFunction(() => oneTwentyEight.song().slug === 'iron-bend')
  assert.equal(await sender.evaluate(() => oneTwentyEight.song().code), template.code)
  console.log('Remix attribution and original song passed')
  await sender.evaluate(() => oneTwentyEight.create('// @title Portable\n// @bars 2\nsetcpm(30)\nhit: s("portablehit:0 portablehit:1").bank("mine")'))
  const takes = await Promise.all(['portablehit1', 'portablehit2', 'unrelated'].map(async (name, i) => ({
    name: name + '.wav', mimeType: 'audio/wav', buffer: await readFile(resolve(root, 'packs/room-takes/rtFoot' + i + '.wav')),
  })))
  await sender.locator('.soundsPanel input[type=file]').first().setInputFiles(takes)
  await sender.waitForFunction(() => oneTwentyEight.sounds('portablehit').length > 0)
  const original = await sender.evaluate(() => oneTwentyEight.listen())
  assert.deepEqual(original.silentBars, [])
  await sender.locator('button[aria-label="Share"]:visible').first().click()
  await sender.getByRole('menuitem', {name: /Export project/}).click()
  const exporting = sender.getByRole('dialog', {name: 'Export project'})
  await exporting.getByText('unrelated').waitFor()
  assert.equal(await exporting.locator('input:checked').count(), 0)
  await exporting.getByRole('button', {name: /Select suggested/}).click()
  const [zip] = await Promise.all([sender.waitForEvent('download'), exporting.getByRole('button', {name: 'Download ZIP'}).click()])
  const archive = await readFile(await zip.path())
  const project = await readProject(new Blob([archive]))
  assert.equal(project.sounds.length, 1)
  assert.equal(project.sounds[0].files.length, 2)
  for (const [i, file] of project.sounds[0].files.entries()) assert.ok(Buffer.from(await file.blob.arrayBuffer()).equals(takes[i].buffer))
  // The editor remembers its panel, but the archive must fill the available
  // width on desktop and height on tablets, including on a fresh page load.
  const checkHomeLayout = async tab => {
    const home = tab.locator('.window:not(.prePaint) .welcomeSurface')
    await home.waitFor()
    const box = await home.boundingBox()
    const {width, height} = tab.viewportSize()
    assert.ok(width - box.x - box.width <= 9, 'Home reserved space for a right panel')
    assert.ok(height - box.y - box.height <= 9, 'Home reserved space for a bottom panel')
  }
  await sender.locator('.sidebar .brandRow').click()
  await checkHomeLayout(sender)
  await sender.setViewportSize({width: 940, height: 800})
  await checkHomeLayout(sender)
  await sender.close()
  const receiver = await projectPage('/')
  await checkHomeLayout(receiver)
  await receiver.locator('.sidebar').getByRole('button', {name: 'New song', exact: true}).first().click()
  const [picker] = await Promise.all([receiver.waitForEvent('filechooser'), receiver.getByRole('button', {name: 'Choose file…'}).click()])
  await picker.setFiles({name: 'portable.zip', mimeType: 'application/zip', buffer: archive})
  const importing = receiver.getByRole('dialog', {name: 'Import project'})
  await importing.getByText('Review code').click()
  assert.equal(await receiver.evaluate(() => oneTwentyEight.sounds('portablehit').length), 0)
  await importing.getByRole('button', {name: 'Import project'}).click()
  const opened = () => receiver.waitForFunction(() => window.oneTwentyEight?.song().slug?.startsWith('my-') && oneTwentyEight.song().title === 'Portable')
  await opened()
  await receiver.reload()
  await opened()
  await receiver.locator('.soundsPanel').waitFor()
  assert.deepEqual(await receiver.evaluate(() => oneTwentyEight.listen()), original)
  await receiver.close()
  console.log('Private project ZIP round trip passed')
  // Two folders with the same filename must never share editor drafts.
  const folders = await projectPage('/')
  await folders.evaluate(async () => {
    const root = await navigator.storage.getDirectory()
    const dirs = []
    for (const name of ['Projects', 'Archive']) {
      const dir = await root.getDirectoryHandle(name, {create: true})
      const file = await dir.getFileHandle('same.js', {create: true})
      const writer = await file.createWritable()
      await writer.write('// @title ' + name + ' song\nlead: note("a3").s("sine")')
      await writer.close()
      dirs.push(dir)
    }
    window.showDirectoryPicker = async () => dirs.shift()
  })
  await folders.evaluate(() => document.fonts.ready)
  const tools = folders.locator('.welcomeTools')
  await tools.getByRole('radio', {name: 'Table view'}).click()
  await folders.locator('.projectList').first().waitFor()
  await tools.getByLabel('Open a folder…').click()
  const dialog = folders.getByRole('dialog', {name: 'Connect folder'})
  const guideOption = dialog.getByRole('checkbox', {name: 'Create AGENTS.md'})
  const confirmFolder = dialog.getByRole('button', {name: 'Connect folder'})
  assert.equal(await guideOption.isChecked(), false)
  await dialog.getByText('Preview instructions', {exact: true}).click()
  const instructions = await readFile(resolve(root, 'AGENTS.md'), 'utf8')
  assert.equal(await dialog.locator('pre').textContent(), instructions)
  await guideOption.check()
  await confirmFolder.click()
  const openRow = async (name, title) => {
    await folders.locator('.projectList').getByLabel('Open ' + name + ' song', {exact: true}).click()
    await folders.waitForFunction(expected => oneTwentyEight.song().slug === 'fs:same' && oneTwentyEight.song().title === expected, title)
  }
  const switchFolder = async name => {
    await tools.getByRole('button', {name: /^Switch folder/}).click()
    await folders.getByRole('menuitem', {name, exact: true}).click()
  }
  // Check the completed write and preserve personal rules across connections.
  const readGuide = name => folders.evaluate(async folder => {
    const dir = await (await navigator.storage.getDirectory()).getDirectoryHandle(folder)
    try { return await (await (await dir.getFileHandle('AGENTS.md')).getFile()).text() }
    catch (error) { if (error.name === 'NotFoundError') return null; throw error }
  }, name)
  await folders.getByText('Created AGENTS.md in Projects', {exact: true}).waitFor()
  assert.equal(await readGuide('Projects'), instructions)
  await folders.evaluate(async () => {
    const dir = await (await navigator.storage.getDirectory()).getDirectoryHandle('Projects')
    const out = await (await dir.getFileHandle('AGENTS.md')).createWritable()
    await out.write('Custom rules for Projects')
    await out.close()
  })
  const folderName = folders.locator('.sideFolderHeading > span:first-child')
  const copyFolderPath = async target => {
    await folders.evaluate(() => { window.copiedLink = null })
    await target.click({button: 'right'})
    await folders.getByRole('menuitem', {name: 'Copy path', exact: true}).click()
  }
  const projectPath = '/Users/test/Music/My Songs/Projects'
  await mockClipboard(folders)
  await copyFolderPath(folderName)
  const pathDialog = folders.getByRole('dialog', {name: 'Folder path'})
  await pathDialog.getByLabel('Folder path', {exact: true}).fill(projectPath)
  await pathDialog.getByRole('button', {name: 'Save and copy'}).click()
  await pathDialog.waitFor({state: 'hidden'})
  assert.equal(await folders.evaluate(() => window.copiedLink), projectPath)
  await copyFolderPath(tools.locator('.folderPicker'))
  assert.equal(await folders.evaluate(() => window.copiedLink), projectPath)
  await openRow('Projects', 'Projects song')
  const editDraft = await folders.evaluate(() => oneTwentyEight.write('// @title Unsaved take\nlead: note("c3").s("sine")'))
  assert.equal(editDraft.ok, true, editDraft.error)
  await folders.waitForFunction(() => oneTwentyEight.song().title === 'Unsaved take')
  await folders.goBack()
  await switchFolder('Add a folder…')
  assert.equal(await guideOption.isChecked(), false)
  await confirmFolder.click()
  await copyFolderPath(folders.locator('.sidebar .sideNew').filter({hasText: 'Projects'}))
  await folders.waitForFunction(() => !!window.copiedLink)
  assert.equal(await folders.evaluate(() => window.copiedLink), projectPath)
  assert.equal(await folderName.innerText(), 'Archive')
  await openRow('Archive', 'Archive song')
  await folders.goBack()
  await switchFolder('Projects')
  await openRow('Projects', 'Unsaved take')
  assert.equal(await readGuide('Projects'), 'Custom rules for Projects')
  await folders.goBack()
  await switchFolder('Archive')
  await openRow('Archive', 'Archive song')
  assert.equal(await readGuide('Archive'), null)
  await folders.close()
  console.log('Project table and folder draft isolation passed')
  assert.deepEqual([...new Set(errors)], [])
  console.log('Studio smoke test passed')
} finally {
  await browser?.close()
  if (server.listening) server.close()
}

async function checkSharedKeyboard(browser) {
  const page = await browser.newPage({viewport: {width: 1440, height: 900}})
  const id = 'abc123'.repeat(5)
  const song = '// @title Guest song\n// @bpm 120\n// @bars 16\nsetcpm(30)\nlead: note("c3*4").s("sine")\n'
  const headers = {'access-control-allow-origin': '*'}
  await page.addInitScript(() => localStorage.setItem('128.tourSeen', 'true'))
  await page.route('https://api.github.com/gists/' + id, route =>
    route.fulfill({json: {files: {song: {filename: 'song.js', content: song}}}, headers}))
  for (const host of ['strudel.b-cdn.net', 'raw.githubusercontent.com']) {
    await page.route('https://' + host + '/**', route => route.fulfill({json: {}, headers}))
  }
  const remix = url + '/r/' + id
  const studio = page.frameLocator('.sandboxFrame')
  const ready = async () => {
    await studio.locator('.toolbar .play:enabled').waitFor()
    await page.waitForFunction(() => document.activeElement?.matches('.sandboxFrame'))
  }
  await page.goto(remix)
  await ready()
  const outerRequests = await page.evaluate(() => performance.getEntriesByType('resource').map(r => r.name))
  assert.ok(!outerRequests.some(path => path.includes('strudel-runtime.')), 'Only the guest should warm the audio engine')
  assert.ok(!outerRequests.some(path => /\/chunks\/\d+-[a-f0-9]+\.js$/.test(path)), 'Avoid refetching startup scripts')
  await page.keyboard.press('Control+2')
  await studio.locator('.viewPane[data-pane="mix"]').waitFor()
  await page.keyboard.press('Control+0')
  await page.locator('.window.noSidebar').waitFor()
  await page.keyboard.press('Control+0')
  await page.locator('.sidebar .brandRow').waitFor()
  await page.keyboard.press('Space')
  await studio.locator('.toolbar .play[aria-label="Pause"]').waitFor()
  await page.keyboard.press('Space')
  await studio.locator('.toolbar .play[aria-label="Play"]').waitFor()
  await page.locator('.sidebar a[href="/plugins"]').click()
  await page.waitForURL(url + '/plugins')
  await page.locator('.sandboxFrame').waitFor({state: 'detached'})
  await page.goBack()
  await ready()
  await page.goForward()
  await page.waitForURL(url + '/plugins')
  await page.goBack()
  await ready()
  await page.locator('.brandRow').click()
  await page.waitForURL(url + '/')
  await page.locator('.sandboxFrame').waitFor({state: 'detached'})
  await page.goto(url + '/p/' + id)
  const player = page.frameLocator('iframe[title="Shared song"]')
  await player.getByRole('button', {name: 'Play', exact: true}).waitFor()
  await page.waitForFunction(() => document.activeElement?.tagName === 'IFRAME')
  await page.keyboard.press('Space')
  await player.getByRole('button', {name: 'Pause', exact: true}).waitFor()
  await page.close()
  console.log('Shared remix navigation, sidebar, view and playback shortcuts passed')
}
