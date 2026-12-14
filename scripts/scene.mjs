// SPDX-License-Identifier: AGPL-3.0-or-later
// Use the development server's actual scene loaders. No build or extra bundler.
import assert from 'node:assert/strict'
import {mkdir} from 'node:fs/promises'
import {join} from 'node:path'
import {parseArgs} from 'node:util'
import {chromium} from 'playwright-core'

const {positionals:[action='test',id],values} = parseArgs({allowPositionals:true,options:{
  bar:{type:'string',default:'4.25'},out:{type:'string',default:'renders/scenes'},
  width:{type:'string',default:'800'},scale:{type:'string',default:'1'}
}})
assert.ok(['test','preview','render'].includes(action),'pnpm scene test|preview|render [id]')
const width = Number(values.width), scale = Number(values.scale)
assert.ok(width>=260 && width<=2400 && scale>=1 && scale<=3 && Number.isFinite(Number(values.bar)))
const url = new URL('http://localhost:'+(process.env.PORT||3128)+'/scene')
if (id) url.searchParams.set('id',id)
url.searchParams.set('bar',values.bar)
console.log(url.href)
if (action==='preview') process.exit(0)

const errors = []
const browser = await chromium.launch({channel:'chrome',args:['--mute-audio','--enable-unsafe-swiftshader']})
try {
  const page = await browser.newPage({viewport:{width:width+40,height:920},deviceScaleFactor:scale})
  page.on('pageerror',e=>errors.push(e.message))
  page.on('console',m=>{if (/^\[(cover|128)\].*(Error|didn't load|face:|face frame)/i.test(m.text())) errors.push(m.text())})
  page.on('response',r=>{if (r.status()>=400) errors.push(r.status()+' '+r.url())})
  const response = await page.goto(url.href,{timeout:90000})
  assert.ok(response.ok(),'Run pnpm dev in this checkout first')
  await page.waitForSelector('[data-bench]',{timeout:60000})
  const scenes = page.locator('[data-scene]')
  const total = await scenes.count()
  assert.ok(total,'Unknown scene '+id)
  if (action==='render') await mkdir(values.out,{recursive:true})
  await page.evaluate(()=>document.fonts.ready)
  const start = Date.now()
  for (let i=0;i<total;i++) {
    const root=scenes.nth(i), name=await root.getAttribute('data-scene')
    const isPlugin=await root.locator('[data-mode]').count()
    const target=isPlugin ? root.locator('[data-mode]:not([data-skeleton]) > div').first() : root.locator('.coverLarge')
    await target.scrollIntoViewIfNeeded()
    await target.evaluate(async el=>{
      await Promise.all([...el.querySelectorAll('img')].map(img=>img.decode()))
      await Promise.all([...el.querySelectorAll('image')].map(node=>{
        const img=new Image(); img.src=node.href.baseVal; return img.decode()
      }))
    })
    if (await root.locator('[data-motion] canvas').count()) {
      const painted = root.locator('canvas[data-painted]')
      await painted.waitFor()
      // A submitted WebGL draw may still be waiting for the compositor.
      if (action === 'render') await painted.evaluate(canvas => {
        if (canvas.dataset.painted === 'webgl2') canvas.getContext('webgl2').finish()
        return new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>resolve(true))))
      })
    }
    const {width:w,height:h}=await target.boundingBox()
    assert.ok(w>0 && h>0,name+' has empty bounds')
    if (action==='render') await target.screenshot({path:join(values.out,name+'.png')})
    if (isPlugin && action==='test') {
      const sliders = target.locator('input[type=range]:enabled')
      const count = await sliders.count()
      assert.ok(count || await target.locator('button').count(),name+' has no controls')
      for (let j=0;j<count;j++) {
        const slider = sliders.nth(j)
        const {value,max,label}=await slider.evaluate(el=>({value:el.valueAsNumber,max:Number(el.max),label:el.getAttribute('aria-label')}))
        assert.ok(label,name+' has an unlabelled slider')
        await slider.press(value>=max?'ArrowLeft':'ArrowRight')
        const changed = await slider.evaluate(el=>el.valueAsNumber)
        if (changed===value) errors.push(name+' / '+label+' did not respond to keyboard input')
        else await slider.press(value>=max?'ArrowRight':'ArrowLeft')
      }
    }
    console.log((i+1)+'/'+total,name,Math.round(w)+'×'+Math.round(h),((i+1)*1000/Math.max(1,Date.now()-start)).toFixed(1)+' scenes/s')
  }
  assert.deepEqual(errors,[])
} finally { await browser.close() }
