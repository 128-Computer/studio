'use client'
// Development-only bench. Load the same modules, controls and artwork as Studio.
import {useEffect, useState} from 'react'
import PluginFace from '../plugins/Face'
import {unitsIn} from '../../lib/extensions/pluginUi'
import {pluginCall} from '../../lib/extensions/pluginEdits'
import {coverStyles} from '../../lib/covers'
import Cover from '../brand/Cover'
import {motionFor} from './covers'
import SilverStudy from './SilverStudy'
import MotionLayer from './MotionLayer'

function Plugin({plugin}) {
  const [code,setCode] = useState(() => 'bench: note(48)' + pluginCall(plugin))
  const [unit] = unitsIn(code,[plugin])
  return <section data-scene={plugin.id}>
    <PluginFace unit={unit} track={{id:'bench',name:'Bench',start:0}} code={code} setCode={setCode}/>
    <code style={{display:'block',marginTop:10}}>{code}</code>
  </section>
}

export default function Preview() {
  const [data,setData] = useState(null)
  useEffect(()=>{
    const q = new URLSearchParams(location.search)
    Promise.all(['/plugins.json','/library.json'].map(url=>fetch(url).then(r=>r.json())))
      .then(([plugins,songs])=>setData({plugins,songs,id:q.get('id'),live:q.has('live'),bar:Number(q.get('bar')??4.25)}))
  },[])
  if (!data) return null
  const {plugins,songs,id,bar} = data
  if (data.live && id==='silver-halide') return <SilverStudy song={songs.find(s=>s.slug===id)}/>
  const show = name=>!id || name===id
  const base = songs.find(s=>s.slug==='demo') ?? songs[0]
  const covers = [...songs, ...coverStyles().filter(c=>c.id!=='artwork').map(c=>({...base,slug:c.id,cover:c.id}))]
  return <main data-bench="" style={{position:'fixed',inset:0,overflow:'auto',background:'#eee',color:'#222',padding:20}}>
    <div style={{maxWidth:800,margin:'0 auto',display:'grid',gap:24}}>
      {plugins.filter(p=>show(p.id)).map(p=><Plugin key={p.id} plugin={p}/>)}
      {covers.filter(s=>show(s.slug)).map(s=>{
        const scene = motionFor(s)
        return <div key={s.slug} data-scene={s.slug} style={{width:'min(100%,400px)'}}>
          <Cover song={s} size="large" overlay={scene?<MotionLayer scene={scene} song={s} preview={bar}/>:null}/>
        </div>
      })}
    </div>
  </main>
}
