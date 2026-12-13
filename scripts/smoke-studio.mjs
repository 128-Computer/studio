// SPDX-License-Identifier: GPL-3.0-or-later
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
  const {result} = await (await handle(request,{db,screen})).json()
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
  await context.addInitScript(()=>{ if (window === top && location.hostname === 'localhost') localStorage.setItem('128.tourSeen','true') })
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
