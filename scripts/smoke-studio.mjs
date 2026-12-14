// SPDX-License-Identifier: AGPL-3.0-or-later
// The real static studio in Chrome. Both halves of the HTTPS protocol run
// in memory with SQLite. No local MCP listener or external account.
import assert from 'node:assert/strict'
import {readFile} from 'node:fs/promises'
import {chromium} from 'playwright-core'
import {url, server} from './smoke-server.mjs'
import {d1} from './d1-sqlite.ts'
import {handle} from '../functions/_mcp.ts'
import {POST} from '../functions/api/studio.ts'
import {screen} from '../lib/song/screen.ts'

const db = d1()
const site = 'https://128.computer'
const browser = await chromium.launch({channel:'chrome',args:['--mute-audio']})
const tool = async (name, args={}) => {
  const request = new Request(site+'/mcp',{method:'POST',headers:{'content-type':'application/json'},
    body:JSON.stringify({id:1,jsonrpc:'2.0',method:'tools/call',params:{name,arguments:args}})})
  const {result} = await (await handle(request,{db,screen,catalog:{packs:[],plugins:[]}})).json()
  assert.ok(result && !result.isError, name+' failed')
  return result
}
const next = async (session, action, params={}) => {
  const request = async () => (await tool('studio_request',{session,action,...params})).structuredContent
  let r = await request()
  if (!r.accepted && r.retryAfterSeconds) {
    await new Promise(resolve => setTimeout(resolve, 1000 * r.retryAfterSeconds))
    r = await request()
  }
  assert.ok(r.accepted, action+' not queued')
}
const wait = async (session, phase='ready') => {
  for(let i=0;i<180;i++){
    const r = await tool('studio_status',{session})
    if(r.structuredContent.status===phase) return r
    await new Promise(resolve=>setTimeout(resolve,250))
  }
  throw Error('Timed out waiting for '+phase)
}
try {
  const context = await browser.newContext({viewport:{width:1220,height:730},colorScheme:'dark'})
  await context.addInitScript(()=>{ if (window === top && location.hostname === 'localhost' && !location.hash.startsWith('#connect=')) localStorage.setItem('128.tourSeen','true') })
  await context.route('**/*',async route=>{
    const req = route.request()
    const {origin,pathname} = new URL(req.url())
    if (origin===url && pathname==='/api/studio') {
      const response = await POST(new Request(site+pathname,{method:'POST',headers:{origin:site,'content-type':'application/json'},body:req.postData()}),{env:{DB:db}})
      return route.fulfill({json:await response.json(),status:response.status})
    }
    if (origin===url && !pathname.startsWith('/api/')) return route.continue()
    if (pathname.startsWith('/packs/')) return route.fulfill({response:await context.request.get(url+pathname),headers:{'Access-Control-Allow-Origin':'*'}})
    return route.fulfill({json:{},headers:{'Access-Control-Allow-Origin':'*'}})
  })
  context.setDefaultTimeout(15000)
  const p = await context.newPage()
  const errors = []
  context.on('weberror',e=>errors.push(e.error().message))
  // A first visit from chat. No tour cookie, library song or local draft.
  const original = '// @title Transit\n// @bpm 120\n// @bars 8\nsetcpm(120/4)\nkeys: note("a3 c4 e4 b3").s("sine").gain(.35)'
  const create = async (shareAudio) => {
    const pair = (await tool('create_song',{code:original,who:'Test composer'})).structuredContent
    const tab = await context.newPage()
    await tab.goto(url+'/'+new URL(pair.url).hash)
    const review = tab.getByRole('dialog',{name:'Approve agent connection'})
    const button = review.getByRole('button',{name:'Create and connect'})
    await button.waitFor()
    assert.ok(await button.isDisabled())
    assert.equal(await tab.evaluate(()=>oneTwentyEight.song().slug),null)
    assert.equal(await review.locator('pre').textContent(),original)
    if (!shareAudio) {
      await review.getByLabel('Send short audio',{exact:false}).uncheck()
      await review.getByLabel('Read song code',{exact:false}).uncheck()
    }
    await review.getByLabel('I reviewed and trust this code').check()
    await button.click()
    await tab.waitForFunction(()=>window.oneTwentyEight?.song().slug?.startsWith('my-'))
    const first = await wait(pair.session)
    const state = await tab.evaluate(()=>oneTwentyEight.song())
    assert.equal(state.playing,false)
    assert.equal(state.code,original)
    const info = first.structuredContent.result
    assert.equal(info.created,true,JSON.stringify(info))
    assert.equal(info.audioShared,shareAudio)
    assert.equal(info.seconds,5)
    assert.equal(info.silent,false)
    assert.equal(first.content.length,shareAudio?2:1)
    return {tab,first,info,key:pair.session,slug:state.slug}
  }
  const fresh = await create(true)
  const take = Buffer.from(fresh.first.content[1].data,'base64')
  assert.equal(take.length,220544)
  assert.equal(take.toString('ascii',0,4),'RIFF')
  await fresh.tab.locator('.connectButton').click()
  assert.equal(await fresh.tab.getByRole('radio', {name: 'Live chat'}).isChecked(), true)
  assert.equal(await fresh.tab.getByLabel('Remote MCP URL').count(),0)
  const [file] = await Promise.all([fresh.tab.waitForEvent('download'),
    fresh.tab.getByRole('button',{name:'Download last clip'}).click()])
  assert.deepEqual(await readFile(await file.path()),take)
  await fresh.tab.keyboard.press('Escape')
  // Open an independent tab on the same browser project. Only the owner
  // receives the command or can approve. The observer follows activity.
  const observer = await context.newPage()
  await observer.goto(fresh.tab.url())
  await observer.waitForFunction(()=>window.oneTwentyEight?.song().slug?.startsWith('my-'))
  await observer.locator('.connectButton[data-agent="idle"]').waitFor()
  await fresh.tab.bringToFront()
  await fresh.tab.locator('[data-track="keys"] .trackName').click()
  await next(fresh.key,'presence',{track:'keys',note:'Tuning the keys'})
  const selection = (await wait(fresh.key)).structuredContent.result
  assert.deepEqual(selection,{track:'keys',view:'visual',bar:1,playing:false})
  for (const tab of [fresh.tab,observer]) {
    await tab.locator('.agentCursor.working').getByText('Tuning the keys').waitFor()
    assert.equal(await tab.locator('.agentTag b').textContent(),'Test composer')
  }
  assert.equal(await observer.locator('.agentApproval').count(),0)
  await next(fresh.key,'presence',{status:'done'})
  assert.equal((await wait(fresh.key)).structuredContent.result.cleared,true)
  await observer.locator('.agentCursor.working').waitFor({state:'hidden'})
  const quieter = original.replace('.35','.08')
  await next(fresh.key,'propose_edit',{code:quieter,revision:fresh.info.revision})
  await fresh.tab.getByRole('checkbox',{name:/reviewed/}).check()
  await fresh.tab.getByRole('button',{name:'Trust and run'}).click()
  assert.equal((await wait(fresh.key)).structuredContent.result.applied,true)
  for (const tab of [fresh.tab,observer]) {
    await tab.waitForFunction(text=>oneTwentyEight.song().code===text,quieter)
    await tab.locator('.agentCursor:not(.working) .agentTag').filter({hasText:'changed Keys'}).waitFor()
    await tab.locator('[data-sonner-toast]').filter({hasText:'changed Keys'}).waitFor()
  }
  await next(fresh.key,'gain',{track:'keys',percent:75})
  assert.equal((await wait(fresh.key)).structuredContent.result.applied,true)
  await observer.waitForFunction(id=>JSON.parse(localStorage.getItem('128.mix.'+id))?.keys?.gain===.75,fresh.slug)
  assert.deepEqual(await observer.evaluate(()=>oneTwentyEight.presence({who:'Browser helper',track:'keys',note:'Checking phrase'})),
    {track:null,view:'visual',bar:1,playing:false})
  await fresh.tab.locator('.agentCursor.working').getByText('Checking phrase').waitFor()
  await observer.evaluate(()=>oneTwentyEight.presence({status:'done'}))
  await fresh.tab.locator('.agentCursor.working').waitFor({state:'hidden'})
  console.log('MCP selection, named cursor, approved edit, toast, gain and browser presence across tabs passed')
  await next(fresh.key,'audio',{bar:1})
  const after = await wait(fresh.key)
  assert.ok(after.structuredContent.result.rmsDb < fresh.info.rmsDb-3)
  assert.notDeepEqual(Buffer.from(after.content[1].data,'base64'),take)
  const muted = await create(false)
  assert.notEqual(muted.slug,fresh.slug)
  await next(muted.key,'presence',{track:'keys',note:'Private test'})
  await muted.tab.getByRole('dialog',{name:'Share your selection?'}).getByRole('button',{name:'Decline'}).click()
  assert.deepEqual((await wait(muted.key)).structuredContent.result,{declined:true})
  assert.equal(await fresh.tab.getByText('Private test').count(),0)
  await fresh.tab.bringToFront()
  await fresh.tab.locator('.connectButton').click()
  await fresh.tab.getByRole('button',{name:'Disconnect',exact:true}).click()
  await wait(fresh.key,'closed')
  await observer.locator('.connectButton[data-agent="off"]').waitFor()
  await observer.close()
  assert.equal(await fresh.tab.evaluate(()=>oneTwentyEight.song().code),quieter)
  for (const {key,tab} of [fresh,muted]) {
    await tool('studio_request',{session:key,action:'disconnect'})
    await tab.close()
  }
  console.log('First visit, new song, WAV download, quieter approved edit and audio opt-out passed')
  await p.goto(url+'/s/demo')
  await p.waitForFunction(()=>window.oneTwentyEight?.song()?.slug==='demo')
  await p.evaluate(()=>oneTwentyEight.ready())
  const source = await readFile('public/skills/first-light.js','utf8')
  assert.ok((await p.evaluate(s=>oneTwentyEight.write(s),source)).ok)
  const land = async link=>{
    const a=await context.newPage()
    await a.goto(url+'/'+new URL(link).hash)
    return a
  }
  const {session,url:link}=(await tool('connect_studio',{initial:'measure'})).structuredContent
  const a=await land(link)
  const dialog=a.getByRole('dialog',{name:'Approve agent connection'})
  await dialog.getByText('First light',{exact:true}).waitFor()
  assert.equal(new URL(a.url()).hash,'')
  assert.equal((await tool('studio_status',{session})).structuredContent.status,'pending')
  assert.equal(await dialog.locator('input:checked').count(),4)
  await dialog.getByLabel('Play out loud',{exact:false}).uncheck()
  await dialog.getByLabel('Send short audio',{exact:false}).uncheck()
  await dialog.getByRole('button',{name:'Allow for this song'}).click()
  await a.getByText(/Connected to First light/).waitFor()
  await a.close()
  await p.bringToFront()
  const report=(await wait(session)).structuredContent.result
  assert.ok(report.peakDb<0 && report.peakDb>-80 && !report.clipped,JSON.stringify(report))
  assert.deepEqual(Object.keys(report).sort(),['clipped','from','next','peakDb','preClipped','rmsDb','to'])
  console.log('Real mix',report)
  const replay=await land(link)
  await replay.getByText(/already been used/).waitFor()
  await replay.close()
  await p.bringToFront()
  await next(session,'analyze')
  assert.ok((await wait(session)).structuredContent.result.attacks>0)
  // Source approval never authorizes sharing a GitHub destination.
  await next(session,'github_status')
  await p.getByRole('button',{name:'Decline'}).click()
  assert.deepEqual((await wait(session)).structuredContent.result,{declined:true})
  const linked = await p.evaluate(()=>{
    if (!oneTwentyEight.githubStatus().enabled) return false
    const file={owner:'artist',repo:'private-music',branch:'main',path:'songs/light.js',commit:'a'.repeat(40),blob:'b'.repeat(40)}
    localStorage.setItem('128.github.identity',JSON.stringify({login:'listener',avatar:'https://avatars.githubusercontent.com/u/123',profile:'https://github.com/listener'}))
    localStorage.setItem('128.github.links',JSON.stringify({[oneTwentyEight.song().slug]:file,other:{...file,repo:'unrelated'}}))
    return true
  })
  await next(session,'github_status')
  const details=p.getByRole('dialog',{name:'Share GitHub details?'})
  if (linked) await details.getByText(/artist\/private-music/).waitFor()
  await details.getByRole('button',{name:'Share once'}).click()
  const info=(await wait(session)).structuredContent.result
  assert.equal(info.studio.linked,linked)
  assert.equal(info.file?.path??null,linked?'songs/light.js':null)
  assert.doesNotMatch(JSON.stringify(info),/listener|unrelated|token|https:|First light/)
  if (linked) await p.evaluate(()=>{
    localStorage.removeItem('128.github.identity')
    localStorage.removeItem('128.github.links')
  })
  console.log('GitHub status refusal and scoped disclosure passed, linked fixture:',linked)
  await next(session,'read_code')
  const song=(await wait(session)).structuredContent.result
  assert.equal(song.code,source)
  await next(session,'gain',{track:'bass',percent:85})
  assert.equal((await wait(session)).structuredContent.result.applied,true)
  const code=source.replace('First light','Second light')
  await next(session,'propose_edit',{code,revision:song.revision})
  await p.getByRole('checkbox',{name:/reviewed/}).check()
  assert.equal(await p.evaluate(()=>oneTwentyEight.song().code),source)
  await p.getByRole('button',{name:'Trust and run'}).click()
  assert.ok((await wait(session)).structuredContent.result.applied)
  assert.equal(await p.evaluate(()=>oneTwentyEight.song().code),code)
  await next(session,'play')
  await p.getByRole('button',{name:'Decline'}).click()
  assert.equal((await wait(session)).structuredContent.result.declined,true)
  assert.equal(await p.evaluate(()=>oneTwentyEight.song().playing),false)
  await next(session,'audio',{bar:2})
  await p.getByLabel('Allow for the rest').uncheck()
  await p.getByRole('button',{name:'Send once'}).click()
  const wav=Buffer.from((await wait(session)).content[1].data,'base64')
  assert.equal(wav.toString('ascii',0,4),'RIFF')
  assert.ok(wav.length>44100 && wav.subarray(44).some(x=>x))
  await p.locator('.connectButton').click()
  await p.getByRole('button',{name:'Disconnect',exact:true}).click()
  await wait(session,'closed')
  console.log('Replay, score, source, gain, edit review, playback refusal, WAV and disconnect passed')
  await p.close()
  const t=(await tool('connect_studio')).structuredContent
  const single=await land(t.url)
  await single.setViewportSize({width:375,height:760})
  await single.emulateMedia({colorScheme:'light'})
  await single.getByRole('button',{name:'Choose a song',exact:true}).click()
  await single.locator('.songCard').getByRole('link',{name:'Open Demo',exact:true}).first().click()
  const grant=single.getByRole('button',{name:'Allow for this song'})
  await grant.waitFor()
  assert.ok(await single.locator('.agentApproval').evaluate(e=>e.scrollWidth<=e.clientWidth))
  assert.equal(await single.locator('.agentApproval').evaluate(e=>e.offsetWidth),375)
  await single.getByLabel('Play out loud',{exact:false}).uncheck()
  await grant.click()
  await wait(t.session,'idle')
  await next(t.session,'seek',{bar:2})
  assert.ok(await single.getByLabel('Allow for the rest').isChecked())
  await single.getByRole('button',{name:'Allow for session'}).click()
  assert.equal((await wait(t.session)).structuredContent.result.position,1)
  await next(t.session,'seek',{bar:3})
  assert.equal((await wait(t.session)).structuredContent.result.position,2)
  await single.evaluate(()=>oneTwentyEight.open('iron-bend'))
  await wait(t.session,'closed')
  console.log('Mobile approval, permission reuse and switch-song revocation passed')
  const pairAgain = async () => {
    const pair=(await tool('connect_studio')).structuredContent
    const confirm=await land(pair.url)
    await confirm.getByLabel('Play out loud',{exact:false}).uncheck()
    await confirm.getByRole('button',{name:'Allow for this song'}).click()
    await confirm.getByText(/Connected to /).waitFor()
    await confirm.close()
    await single.bringToFront()
    await wait(pair.session,'idle')
    return pair.session
  }
  const revoked=await pairAgain()
  const before=await single.evaluate(()=>oneTwentyEight.song().position)
  await next(revoked,'seek',{bar:5})
  const apply=single.getByRole('button',{name:'Allow for session'})
  await apply.waitFor()
  await tool('studio_request',{session:revoked,action:'disconnect'})
  await apply.click()
  await single.locator('.agentApproval').waitFor({state:'hidden'})
  await wait(revoked,'closed')
  assert.equal(await single.evaluate(()=>oneTwentyEight.song().position),before)
  const last=await pairAgain()
  // Playwright tears down interception when a page closes. Deliver pagehide
  // while the in-memory route can still receive the keepalive request.
  await single.evaluate(()=>dispatchEvent(new PageTransitionEvent('pagehide')))
  await wait(last,'closed')
  await single.close()
  assert.deepEqual(errors,[])
  console.log('Revocation during review and pagehide passed')
} finally {
  await browser.close()
  server.close()
  db.close()
}
