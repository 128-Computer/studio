// @title Birdstrike
// @description A blackbird two octaves down, a grand piano and four Ludwig breaks cut by hand. The strings learn the bird’s call.
// @by GPT-6
// @genre Breakcore
// @cover artwork sun {art: 'birdstrike'}
// @bpm 192
// @key C minor
// @bars 96
// @section 1 Before glass
// @section 9 Wingbeats
// @section 17 Birdstrike
// @section 33 Splinters
// @section 41 Canopy
// @section 49 Flock
// @section 57 Crosswind
// @section 65 Gravity
// @section 73 Red sky
// @section 81 Through
// @section 89 Open window
// @source Diana Tudor, Common Blackbird song (Turdus merula), CC BY 4.0, filtered, slowed and reversed. https://commons.wikimedia.org/wiki/File:Common_Blackbird_song_(Turdus_merula).ogg
// @source Ludwig breaks by Future Music / MusicRadar from Sirocco. Salamander Grand Piano by Alexander Holm (CC BY 3.0). VSCO 2 CE by Sam Gossner and Simon Dalzell, edited by Elan Hickler (CC0). Pack manifests contain the individual credits.

setcpm(192/4)
master({gain:1.48,drive:0,ceiling:-6.2,release:.125})
await pack('birdstrike')
await pack('sirocco')
await pack('gu-piano')
await pack('bow-room')
const beat=60/192, step=beat/4
const within=(b,a,z)=>b>=a&&b<=z
const move=(x,a,z)=>Math.max(0,Math.min(1,(x-a)/(z-a)))
const loud=b=>within(b,17,40)||within(b,57,88)
const wave=b=>b<9?.14:b<17?.25+.42*move(b,9,16):b<=40?.77+.17*move(b,23,40):b<49?.18:b<57?.33+.51*move(b,49,56):b<65?.93:b<73?.68:b<89?1:.18
const wind=(b,j)=>Math.sin(b*3.134+j*5.194+.52)*Math.cos(b*.569+j*7.68)
// One bar per cycle. The score uses fractional sixteenths so cuts can cross a downbeat.
function part(write){
  const index=Array.from({length:96},()=>[])
  for(let b=1;b<=96;b++){
    function put(at,len,s,gain,options={},ms=0){
      const x=b-1+(at+ms/(1000*step))/16, y=Math.min(96,x+len/16)
      if(x<0||x>=y||gain<=0)return
      const w=new TimeSpan(Math.round(x*96000)/96000,Math.round(y*96000)/96000)
      const value={s,gain,...options}
      for(let n=Math.floor(x);n<y;n++)index[n].push([w,value])
    }
    write(put,b,(b-1)%8,wave(b))
  }
  return new Pattern(state=>{
    const span=state.span, haps=[],first=Math.floor(+span.begin)
    for(let n=first;n<+span.end;n++)for(const [whole,v] of index[n]||[]){
      if(n!==first&&+whole.begin<n)continue
      const slice=whole.intersection(span)
      if(slice)haps.push(new Hap(whole,slice,{...v}))
    }
    return haps
  })
}

// C minor 9, A-flat major 7, E-flat 6, B-flat suspended, F minor 9, G7 flat 9
const chords={c:[36,48,55,58,63,74],a:[32,48,55,60,63,70],e:[39,46,55,60,63,67],b:[34,46,53,60,62,65],f:[29,48,53,56,63,67],g:[31,47,53,56,62,67],d:[38,46,53,56,60,65]}
const changes=['ccccaaag','ccaaeebg','ccaaeebb','ffaaccbg','accbfagg','aacceebg','ffaaddgg','ccaaeebg','ffggaagg','aaeeccbb','faecfagg','ccaaggcc']
const harmony=b=>chords[changes[Math.floor((b-1)/8)][(b-1)%8]]

// Diana Tudor’s call at 7 seconds centers on E-flat, then rises to G.
const calls=[[1,0,'Canopy',.09,1,64],[1,2,'Flute',.102,1,60],[6,5,'Wing',.078,1.02,35],
 [11,7,'Trill',.067,.5,42],[13,4,'Lift',.061,1.04,60],[17,0,'Flute',.131,1,60],
 [25,9,'Wing',.074,.99,36],[32,8,'Trill',.045,.91,16],[38,1,'Lift',.059,1.32,47],
 [40,13,'Canopy',.108,.83,79],[41,4,'Song',.054,.95,44],[43,12,'Flute',.125,1,62],
 [48,9,'Trill',.072,.5,41],[53,1,'Lift',.082,1.11,56],[57,1,'Flute',.126,1,64],
 [63,6,'Wing',.09,1,30],[68,4,'Trill',.086,.5,40],[69,3,'Lift',.093,1.16,56],
 [73,0,'Flute',.15,1,60],[78,9,'Wing',.081,.99,29],[83,12,'Trill',.022,.5,26],
 [88,4,'Lift',.06,1.38,46],[89,1,'Flute',.107,1,59],[91,8,'Canopy',.113,1,70],[93,5,'Song',.037,.94,42]]
// Under the leaves
canopy: part((put,b)=>{
  for(const [bar,t,id,g,speed,len] of calls)if(bar===b)
    put(t,len,'bs'+id,g*(loud(b)?.71:.88),{speed,pan:.51+.19*wind(b,t),release:.33,cutoff:id==='Song'?4250:5200})
}).orbit(1).room(.23).size(2.6).delay(.09).delaytime(beat*1.5).delayfeedback(.24)

// The piano plays across two bars. The last note releases before the drum answer.
// Felt left hand only in the open passages. Under the breaks the cellos own that register.
const question=[
 [[1.83,75,5.3,1],[8.05,79,5.6,.81],[14,77,3.2,.68]],
 [[2.02,74,4.5,.79],[8.09,72,5.5,.74]],
 [[2.08,75,7,.94],[10,72,4.75,.74]],
 [[1.97,67,5,.59],[7.98,68,5,.72]],
 [[1.93,79,6,.87],[9.98,82,4.5,.7]],
 [[1.99,77,5,.78],[8.03,75,6,.72]],
 [[1.98,74,6,.81],[8.04,72,4,.68],[13.9,70,4,.58]],
 [[2,67,4.3,.69],[7.92,71,4,.73]]
]
const answer=[
 [[1.95,75,5.2,.94],[8,79,8,.79]],
 [[2,77,5,.75],[8,75,6,.76]],
 [[2,70,5,.72],[8,75,6,.78]],
 [[2,79,6,.82]],
 [[2,80,5,.86],[8,79,5,.83]],
 [[2,75,6,.71],[8,72,5,.67]],
 [[1.99,74,6,.76],[8,71,6,.67]],[]]
const air=b=>b<=8||within(b,41,48)||b>=89
// Salamander grand
keys: part((put,b,j,w)=>{
  const ch=harmony(b)
  if(air(b)&&[1,5,8,41,45,48,89,91,93,95].includes(b)){
    const notes=b===95?[48,55,63]:[ch[1],ch[4]]
    notes.forEach((note,k)=>put(.07+.29*k,b===95?17:12,'gpFelt',(.078-.011*k)*(b===95?.54:1),{note,pan:.38+.08*k,attack:.008,release:.26}))
  }
  if(b<3||within(b,15,16)||within(b,33,42)||within(b,53,56)||within(b,65,72)||b>=93)return
  const i=b<=8||within(b,43,48)?j-2:j
  const line=(within(b,25,32)||within(b,57,64)||within(b,81,88))?answer[i]:question[i]
  if(within(b,73,80)&&j>=4||within(b,81,88)&&j<4)return
  for(const [at,n,len,weight] of line){
    if((b===24||b===32||b===64||b===88)&&at>5)continue
    const note=b>=89?n-12:n
    const gain=air(b)?.133:b<17?.128:b>=73?.183:.161
    put(at,len,air(b)?'gpFelt':'gpWarm',gain*weight*(note>=79?.88:1),
      {note,pan:.49+.025*wind(b,n),attack:.006,release:air(b)?.26:.14},wind(b,at)*6)
  }
}).hpf(165).lpf(4050).orbit(2).room(.135).size(2.45)

// Low strings
cello: part((put,b,j,w)=>{
  if(b<5||b>94||[16,56,72].includes(b))return
  const ch=harmony(b)
  if(b!==5&&ch===harmony(b-1)&&j%2!==0)return
  const len=ch===harmony(b+1)?31.4:15.25
  for(const k of [1,2])put(.35*k,len-.35*k,'guFelt',(.042+w*.022)*(k===1?1:.81),
    {note:ch[k],pan:k===1?.33:.64,attack:.18,release:.26})
}).orbit(3).hpf(130).lpf(2880).room(.19).size(2.95)

// Violins answer the last piano note. Save the top octave for the return.
strings: part((put,b,j,w)=>{
  const arcs=[
    [21,67,30],[23,65,29],[27,67,30],[29,70,27],[31,65,15],[32,67,12],
    [33,68,15],[34,67,30],[36,65,15],[37,68,15],[38,70,15],[39,71,31],
    [45,67,30],[47,65,15],[48,67,14],[49,68,29],[51,67,30],[53,65,22],[54,68,10],[55,71,25],
    [57,67,31],[59,63,31],[61,67,22],[63,65,15],[64,67,14],[71,68,15],[72,71,15],
    [73,67,31],[75,70,29],[77,75,21],[78,79,10],[79,77,17],[80,74,15],
    [81,80,14],[82,79,16],[83,82,17],[84,84,13],[85,72,31],[87,71,29],[89,72,30],[91,67,31]]
  for(const [bar,n,d] of arcs)if(b===bar){
    const lead=within(b,77,84)
    put(-.51,d,'guSilk',lead?.088:within(b,33,40)?.083:.059,{note:n,attack:.17,release:.28,pan:.65})
  }
}).orbit(3).hpf(255).lpf(3910).room(.19).size(2.95)

// Four Ludwig reels. Each cut begins a few milliseconds ahead of the transient.
// Tuple = reel, offset in milliseconds, level trim, length in original sixteenths.
// The short pickup comes from Snarl. Tins has a ringing cymbal on its kicks.
const cuts={
 K:[0,1786,.91,2],k:[1,1,.92,2],p:[1,1225,.88,.92],S:[0,447,1,1.95],s:[1,450,.99,1.99],
 R:[2,2235,.88,1.92],r:[3,1346,.93,1.1],G:[1,778,.99,1],g:[1,1004,.95,1],
 h:[0,663,1.2,1],t:[1,672,1.2,1],H:[0,892,.94,2],o:[2,904,.68,2],
 A:[0,1786,.92,8],B:[1,1,.95,8],C:[3,904,.95,8],D:[0,1123,.95,6],E:[1,2450,.96,6],
 F:[3,2903,.91,6],J:[1,1793,.97,8],L:[0,0,.84,8],V:[2,2235,.9,8]
}
const drumGain=b=>b<9?0:b<17?.075+move(b,9,16)*.085:b<=40?.202:b<45?0:b<57?.068+.105*move(b,45,56):b<65?.213:b<73?.159:b<=88?.222:b<=90?.08:0
// A single kit keeps the backbeat. The rolls take the place of a slice.
const riffs=[
 '0A8 8H2 10K2 12s2 14h 15g',
 '0K2 2t 4S2 6g 7t 8K2 10H2 12s2 14h',
 '0B8 8h 9G 10D6',
 '0K2 2h 4s2 6t 7g 8p2 10K2 12S2 14G 15t',
 '0B8 8h 10K2 12s2 14G 15t',
 '0k2 2h 3g 4s2 6t 7g 8H2 10K2 12R2 14h 15G',
 '0K2 2t 4S2 6h 8h 10K2 12s2 14H2',
 '0p2 2h 4s2 6G 7g 8k2 10t 11G 12S2 14g 15G'
]
const order=[[6,6,6,6,6,6,6,6],[6,1,6,2,6,1,0,3],[0,1,0,5,2,3,0,7],[0,1,2,3,0,4,5,7],
 [2,7,0,3,4,5,0,7],[6,6,6,6,6,1,6,2],[0,1,6,5,0,3,2,7],[0,3,4,7,0,5,2,7],
 [0,1,0,3,0,1,0,3],[0,1,2,5,0,3,4,7],[0,5,2,7,4,3,0,7],[6,6,0,0,0,0,0,0]]
const turns={
 16:[10,8,5,'S',6],20:[13,5,3,'g',-3],24:[12,10,4,'S',-7],
 28:[14,5,2,'G',4],32:[10,12,6,'s',6],34:[14,5,2,'G',-2],
 36:[8,13,8,'s',-8],38:[12,8,4,'r',4],40:[10,11,5,'S',-9],
 52:[14,5,2,'g',3],54:[12,6,4,'s',3],56:[8,13,7,'s',8],
 58:[13,6,3,'G',4],60:[12,9,4,'r',5],62:[14,5,2,'G',-2],64:[10,12,6,'S',-8],
 68:[13,5,3,'g',3],72:[10,12,5,'s',7],74:[14,5,2,'g',-3],76:[10,11,6,'s',6],
 78:[12,7,4,'S',-4],80:[8,14,8,'R',-8],82:[12,10,4,'s',5],84:[8,13,8,'S',7],
 86:[12,8,4,'G',-4],87:[14,5,2,'g',3],88:[7,18,8,'R',-10]}

// Visual cues for the kit. A, B and D keep several strokes on one piece of tape.
const kitHits={K:'kick',k:'kick',p:'kick',S:'snare',s:'snare',R:'snare',r:'snare',
  G:'rim',g:'rim',h:'hat',t:'hat',H:'open',o:'open',A:'kick',B:'kick',D:'kick'}
const kitSteps={
  A:['kick',null,'hat','hat','snare',null,'hat','hat'],
  B:['kick',null,'hat','kick','snare',null,'hat','rim'],
  D:['kick',null,'snare','kick',null,'hat']
}
function slice(put,b,time,key,len,amp=1,pitch=0,pan=.5,ms=0,drumRoll=undefined){
  const [n,start,g,d]=cuts[key],speed=192/134*Math.pow(2,pitch/12)
  const pos=start/(n===0?7164.18:3582.09)
  const top=b<17?1280+move(b,9,16)*7400:b<57&&b>40?1550+move(b,45,56)*6500:b>=89?1450:8350
  const motion={drum:kitHits[key]}
  if(kitSteps[key])motion.drumSteps=kitSteps[key].slice(0,len)
  if(drumRoll!==undefined)motion.drumRoll=drumRoll
  put(time,len,'siKit',drumGain(b)*g*amp*('sSRr'.includes(key)?.84:'HtoghG'.includes(key)?.68:1),{...motion,n,begin:pos,end:Math.min(1,pos+d/(n===0?64:32)),speed,pan,attack:.0006,release:.009,clip:1,cutoff:top,hcutoff:72},ms)
}
// Ludwig scissors
breaks: part((put,b,j)=>{
  if(!drumGain(b))return
  const turn=turns[b], stops=turn?turn[0]:16
  const half=within(b,65,72)
  let line=riffs[order[Math.floor((b-1)/8)][j]]
  if(half)line=j%2===0?'2t 6h 8S2 11g 14t':'2h 6G 8s2 10t 13g 14h'
  if(b===89||b===90)line='0K2 4g 6t 8S2 12h'
  for(const str of line.split(' ')){
    const [,t,key,l]=str.match(/^(\d+)([a-zA-Z])(\d*)$/),at=+t
    if(at>=stops)continue
    const ghost='ghtG'.includes(key)
    const pitch=half?-3:ghost?wind(b,at)*1.2:0
    slice(put,b,at,key,Math.min(stops-at,+l||1),ghost?.78:1,pitch,.5+(ghost?.18:.046)*wind(b,at),at===0?0:ghost?wind(b,at)*4:1.2*wind(b,at))
  }
})
// Retriggers and tape dives
ratchets: part((put,b)=>{
  if(!turns[b])return
  const [start,count,length,key,sweep]=turns[b]
  for(let i=0;i<count;i++){
    const x=i/count,t=start+length*x
    const woven=[20,28,36,38,52,58,60,68,74,80,82,84,86].includes(b)
    const drum=woven?[key,'g','t',key,'G','h',key,'t'][i%8]:key
    slice(put,b,t,drum,length/count*.91,(i%3===0?.84:.55)*(woven?.8:.57+.21*x),sweep*x+(sweep>0?-3:0)+(woven?0:i%5===4?-4:0),.5+.115*Math.sin(Math.PI*x*2),0,i)
  }
})

// A dry fundamental with two independently beating saw pairs above it.
sound('bsReese',(ctx,t,v)=>{
  const stop=t+v.duration+.042
  const out=new GainNode(ctx,{gain:0})
  const f=new BiquadFilterNode(ctx,{type:'lowpass',frequency:v.open,Q:.72})
  f.connect(out)
  f.frequency.exponentialRampToValueAtTime(Math.max(160,v.open*.22),t+v.duration*.61)
  f.frequency.exponentialRampToValueAtTime(v.open*.68,t+v.duration)
  for(const [mult,detune,g] of [[1,0,.52],[2,-11,.235],[2,11,.235],[4,-14,.079],[4,14,.079]]){
    const o=new OscillatorNode(ctx,{type:mult===1?'sine':mult===4?'triangle':'sawtooth',frequency:v.freq*mult,detune})

    o.connect(new GainNode(ctx,{gain:g})).connect(mult===1?out:f)
    o.start(t);o.stop(stop)
  }
  out.gain.setValueAtTime(0,t)
  out.gain.linearRampToValueAtTime(1,t+.023)
  out.gain.setValueAtTime(.91,t+v.duration)
  out.gain.linearRampToValueAtTime(0,stop)
  return {node:out,end:stop}
})
// Thermal
reese: part((put,b,j,w)=>{
  if(b<10||b>92||b===16||b===41||b===42||b===43||b===44)return
  const n=harmony(b)[0]
  const half=within(b,65,72)
  const phrase=half?[[1.31,5.9],[9.29,5.95]]:!loud(b)?[[.9,14.4]]:j%2===0?[[1.04,8.17],[11.04,4.41]]:[[1.01,6.24],[9.04,6.35]]
  for(const [t,d] of phrase){
    if([40,56,72,88].includes(b)&&t>=8)continue
    put(t,d,'bsReese',(.034+.091*w)*(b<17?.53:b>88?.51:1),{note:n,open:159+530*w*w})
  }
})

// A brief answer in the gaps between phrases
feathers: part((put,b,j,w)=>{
  if(![14,22,30,35,39,47,50,55,59,63,67,71,75,79,85].includes(b))return
  for(const [t,p] of [[0,0],[3,7],[6,4]]){
    put(8+t,1.9,'bsTrill',.051,{speed:.5*2**(p/12),begin:.116,attack:.009,release:.035,pan:t===3?.33:.62,cutoff:2460})
  }
}).orbit(4).room(.16).size(2.3)

// A kick folded into its own tail. This replaces the acoustic kick for eight bars.
sound('bsStone',(ctx,t,v)=>{
  const end=t+v.duration+.02,osc=new OscillatorNode(ctx,{type:'sine',frequency:212})
  osc.frequency.exponentialRampToValueAtTime(76,t+.017)
  osc.frequency.exponentialRampToValueAtTime(v.freq,t+.109)
  const env=new GainNode(ctx,{gain:0}),pre=new GainNode(ctx,{gain:1.52})
  const fold=new WaveShaperNode(ctx,{curve:Float32Array.from({length:513},(_,i)=>Math.tanh((i-256)*.01)),oversample:'2x'})
  const low=new BiquadFilterNode(ctx,{type:'lowpass',frequency:1750})
  pre.gain.exponentialRampToValueAtTime(.29,end)
  env.gain.linearRampToValueAtTime(.81,t+.002)
  env.gain.setValueAtTime(.55,t+.06)
  env.gain.exponentialRampToValueAtTime(.0001,end)
  osc.connect(pre).connect(fold).connect(low).connect(env)
  osc.start(t);osc.stop(end)
  return {node:env,end}
})
// Gravity
stone: part((put,b,j)=>{
  if(!within(b,65,72))return
  for(const t of [0,8])put(t,3.1,'bsStone',t===8?.113:.16,{note:harmony(b)[0],drum:'kick'})
})
