// SPDX-License-Identifier: AGPL-3.0-or-later
import {test} from 'node:test'
import assert from 'node:assert/strict'
import {d1} from '../scripts/d1-sqlite.ts'
import {browserSession, connect, status, enqueue} from '../functions/_studio.ts'
import {handle} from '../functions/_mcp.ts'
import {encodeShare} from '../lib/shareCodec.ts'
import {screen} from '../lib/song/screen.ts'

const origin = 'https://128.computer'
function fixture(t: import('node:test').TestContext) {
  const db = d1()
  t.after(() => db.close())
  const browser = async (payload: object, site = origin) => {
    const res = await browserSession(new Request(origin + '/api/studio', {method:'POST',
      headers: {origin:site,'content-type':'application/json'}, body:JSON.stringify(payload)}),db)
    assert.match(res.headers.get('cache-control')!, /no-store/)
    return res.json()
  }
  const tool = async (name: string, args: object) => {
    const res = await handle(new Request(origin + '/mcp', {method:'POST',headers:{'content-type':'application/json'},
      body:JSON.stringify({jsonrpc:'2.0',id:1,method:'tools/call',params:{name,arguments:args}})}),{db,screen,encodeShare,catalog:{example:"",songs:[],packs:[],sounds:[],plugins:[],methods:[]}})
    return (await res.json()).result
  }
  return {db,browser,tool}
}

test('presence is scoped to an approved song and uses a self-reported name', async t => {
  const {browser,tool} = fixture(t)
  const {url,session} = (await tool('connect_studio',{who:'Test composer'})).structuredContent
  const approval = url.split('=')[1]
  assert.equal((await browser({action:'inspect',approval})).who,'Test composer')
  const args = {session,action:'presence',track:'keys',note:'Checking a phrase'}
  assert.equal((await tool('studio_request',args)).structuredContent.accepted,false)
  const {writer} = await browser({action:'allow',approval})
  for (const input of [{status:'done'},{action:'read_code'},{percent:50},{bar:1},{note:'a'.repeat(121)}])
    assert.ok((await tool('studio_request',{...args,...input})).isError)
  assert.ok((await tool('studio_request',args)).structuredContent.accepted)
  const {operation} = await browser({action:'poll',writer})
  assert.deepEqual(operation,{action:'presence',track:'keys',note:'Checking a phrase'})
})

test('a new song is encrypted pending review and cannot bind to an old song', async t => {
  const {db,browser,tool} = fixture(t)
  for (const code of ['not music', 's("bd")', 'kick: s("bd")\nfetch("x")', 'kick: s("bd")\n// @uses missing'])
    assert.ok((await tool('create_song',{code})).isError)
  const code = '// @title First take\nkick: s("bd")\n//' + 'a'.repeat(38000)
  for (const action of ['decline','allow_create']) {
    const {session,url} = (await tool('create_song',{code})).structuredContent
    const approval = url.split('=')[1]
    assert.equal(url.includes(session),false)
    assert.deepEqual(await status(db,session),{status:'pending'})
    const pending = await browser({action:'inspect',approval})
    assert.equal(pending.code,code)
    assert.equal(pending.initial,'create')
    const parts = await db.prepare('SELECT COUNT(*) AS n FROM studio_parts').first<{n:number}>()
    assert.ok(parts.n>1)
    assert.equal((await browser({action:'allow',approval})).status,'invalid')
    const paired = await browser({action,approval})
    assert.equal((await browser({action:'inspect',approval})).status,'used')
    assert.equal((await db.prepare('SELECT COUNT(*) AS n FROM studio_parts').first<{n:number}>()).n,0)
    if (action==='decline') {
      assert.equal((await status(db,session)).status,'declined')
      continue
    }
    const {writer} = paired
    const {job,operation} = await browser({action:'poll',writer})
    assert.deepEqual(operation,{action:'audio',firstTake:true})
    assert.ok((await tool('studio_request',{session,action:'audio',firstTake:true})).isError)
    await browser({action:'finish',writer,job,result:{wav:'UklGRg==',peakDb:-10}})
    const summary = await tool('studio_status',{session,format:'summary'})
    assert.equal(summary.content.length,1)
    assert.deepEqual(summary.structuredContent.result,{peakDb:-10})
    assert.equal((await tool('studio_status',{session})).content[1].data,'UklGRg==')
  }
})

test('only one browser can claim a request, credentials are separate and the link is short lived', async t => {
  const {db,browser} = fixture(t)
  const {url,session} = await connect(db,'measure')
  assert.ok(!url.includes(session))
  const approval = url.split('=')[1]
  assert.equal((await browser({action:'allow',approval},'https://play.128.computer')).status,'forbidden')
  const inspect = await browser({action:'inspect',approval})
  assert.ok(inspect.remaining > 295000 && inspect.remaining <= 300000)
  assert.equal(inspect.initial,'measure')
  assert.equal((await status(db,approval)).status,'expired')
  assert.equal((await browser({action:'allow',approval:session})).status,'expired')
  const pair = await Promise.all([browser({action:'allow',approval}),browser({action:'allow',approval})])
  assert.deepEqual(pair.map(o=>o.status).sort(), ['queued','used'])
  const writer = pair.find(o=>o.writer).writer
  assert.equal((await browser({action:'poll',writer:approval})).status,'expired')
  assert.equal((await browser({action:'poll',writer:session})).status,'expired')
  assert.equal((await browser({action:'decline',approval})).status,'used')
  const row = await db.prepare('SELECT * FROM studio_sessions').first<{expires:number}>()
  assert.ok(row.expires > Date.now()+3590000 && row.expires <= Date.now()+3600000)
  for(const token of [writer,approval,session]) assert.ok(!JSON.stringify(row).includes(token))
  const job = await browser({action:'poll',writer})
  assert.equal(job.operation.action,'measure')
  assert.equal((await browser({action:'finish',writer,job:'stale',result:{}})).status,'stale')
  assert.equal((await browser({action:'finish',writer,job:job.job,result:{peakDb:-4}})).status,'ready')
  assert.equal((await status(db,session)).result.peakDb,-4)
  await browser({action:'disconnect',writer})
  assert.deepEqual(await status(db,session),{status:'closed'})
  assert.equal((await db.prepare('SELECT payload FROM studio_sessions').first()).payload,null)
})

test('disconnect during a multipart audio read returns closed without exposing the stale clip', async t => {
  const {db,browser} = fixture(t)
  const {url,session} = await connect(db,'measure')
  const {writer} = await browser({action:'allow',approval:url.split('=')[1]})
  const {job} = await browser({action:'poll',writer})
  await browser({action:'finish',writer,job,result:{wav:'x'.repeat(95000)}})
  const racing = {prepare(sql:string) {
    if (!sql.startsWith('SELECT ciphertext')) return db.prepare(sql)
    return {...db.prepare(sql), bind(...args:unknown[]) {
      const statement = db.prepare(sql).bind(...args)
      return {...statement, async first<T>() {
        if (args[1] === 1) await browser({action:'disconnect',writer})
        return statement.first<T>()
      }}
    }}
  }}
  assert.deepEqual(await status(racing,session),{status:'closed'})
})

test('large clips and source cross bounded SQL bindings, expire and clear on replacement or disconnect', async t => {
  const {db,browser} = fixture(t)
  const {url,session} = await connect(db,'measure')
  const {writer} = await browser({action:'allow',approval:url.split('=')[1]})
  const count = async () => (await db.prepare('SELECT COUNT(*) AS n FROM studio_parts').first<{n:number}>()).n
  const {job} = await browser({action:'poll',writer})
  const wav = Buffer.alloc(220544,3).toString('base64')
  await db.exec("CREATE TRIGGER fail_part BEFORE INSERT ON studio_parts WHEN NEW.part_no=2 BEGIN SELECT RAISE(ABORT,'part unavailable'); END")
  assert.equal((await browser({action:'finish',writer,job,result:{wav}})).status,'unavailable')
  assert.equal(await count(),0)
  assert.equal((await status(db,session)).status,'queued')
  await db.exec('DROP TRIGGER fail_part')
  assert.equal((await browser({action:'finish',writer,job,result:{wav}})).status,'ready')
  assert.ok(await count() > 1)
  assert.equal((await status(db,session)).result.wav,wav)
  assert.ok((await db.prepare('SELECT MAX(length(ciphertext)) AS n FROM studio_parts').first<{n:number}>()).n <= 40000)
  const code = '/'.repeat(47500)
  await enqueue(db,session,{action:'propose_edit',code})
  const request = await browser({action:'poll',writer})
  assert.equal(request.operation.code,code)
  assert.equal(await count(),2)
  await browser({action:'finish',writer,job:request.job,result:{code}})
  assert.equal((await status(db,session)).result.code,code)
  assert.equal(await count(),2)
  await browser({action:'disconnect',writer})
  assert.equal(await count(),0)
  await db.exec("INSERT INTO studio_parts VALUES ('old',0,'unreachable',0)")
  await connect(db,'idle')
  assert.equal(await count(),0)
})

test('MCP transports encrypted jobs and WAV results, scopes arguments, rejects stale and overlapping operations', async t => {
  const {db,browser,tool} = fixture(t)
  const {url,session} = (await tool('connect_studio',{})).structuredContent
  const approval = url.split('=')[1]
  const {writer} = await browser({action:'allow',approval})
  for (const args of [{action:'eval'},{action:'gain',track:'kick',percent:151},{action:'propose_edit',code:'s("bd")'},
    {action:'propose_edit',revision:'f'.repeat(64),code:'fetch("url"); s("bd")'},{action:'audio',bar:0}])
    assert.ok((await tool('studio_request',{session,...args})).isError)
  const code = 'kick: s("bd")'
  const request = await tool('studio_request',{session,action:'propose_edit',revision:'f'.repeat(64),code})
  assert.ok(request.structuredContent.accepted)
  assert.deepEqual(await enqueue(db,session,{action:'measure'}),{status:'queued',accepted:false})
  const first = await browser({action:'poll',writer})
  assert.equal(first.operation.code,code)
  assert.doesNotMatch((await db.prepare('SELECT payload FROM studio_sessions').first<{payload:string}>()).payload,/kick/)
  await browser({action:'finish',writer,job:first.job,result:{declined:true}})
  await db.exec('UPDATE studio_sessions SET last_job=0')
  await enqueue(db,session,{action:'audio'})
  const {job} = await browser({action:'poll',writer})
  assert.notEqual(first.job,job)
  assert.equal((await browser({action:'finish',writer,job:first.job,result:{}})).status,'stale')
  await browser({action:'finish',writer,job,result:{bar:1,wav:'UklGRg=='}})
  const result = await tool('studio_status',{session})
  assert.equal(result.content[1].mimeType,'audio/wav')
  assert.ok(!JSON.stringify(result.structuredContent).includes('UklGRg=='))
  const disconnected = await tool('studio_request',{session,action:'disconnect'})
  assert.equal(disconnected.structuredContent.status,'closed')
  assert.equal((await browser({action:'poll',writer})).status,'closed')
})

test('declined and expired links never activate', async t => {
  const {db,browser} = fixture(t)
  const {url,session} = await connect(db,'idle')
  const approval = url.split('=')[1]
  await browser({action:'decline',approval})
  assert.equal((await browser({action:'allow',approval})).status,'used')
  assert.equal((await status(db,session)).status,'declined')
  const other = await connect(db,'idle')
  await db.exec('UPDATE studio_sessions SET expires=0')
  assert.equal((await browser({action:'allow',approval:other.url.split('=')[1]})).status,'expired')
  assert.equal((await status(db,other.session)).status,'expired')
})
