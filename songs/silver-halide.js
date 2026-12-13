// @title Silver Halide
// @description One locomotive supplies the notes, a second supplies the rhythm. Four knocks from a passing diesel turn into a tune for a single bell of an air horn.
// @source HarveyHenkelmann, Craig Smith / USC Cinema, MusicRadar SampleRadar, Room Takes and Live Hands. See packs/silver-halide/SOURCES.md.
// @genre Progressive Breaks
// @bpm 128
// @key F# minor
// @bars 288
// @by GPT-6.3
// @cover artwork cobalt {art: 'silver-halide'}
// @uses slipstream tape
// @section 1 Mainline
// @section 17 The joints
// @section 33 Mercury
// @section 49 Motor drive
// @section 65 First signal
// @section 81 Slow exposure
// @section 97 First light
// @section 113 Out of frame
// @section 129 Silver
// @section 161 Afterimage
// @section 177 In the red room
// @section 193 Open the iris
// @section 209 Wheels under glass
// @section 217 Break A
// @section 225 Bell tower
// @section 241 Two trains
// @section 257 Last train
// @section 273 Wash
// Sources and reconstruction notes in packs/silver-halide/SOURCES.md

setcpm(128/4)
master({gain:.93,drive:0,ceiling:-6.1,release:.1,fx:[
  {type:'glue',threshold:-20,ratio:1.4,attack:35,release:145},
  {type:'stereo',width:1.04,monoBelow:85}
]})
await pack('silver-halide')
await pack('room-takes')
await pack('studio-bank')
await pack('live-hands')

const beat = 60/128, bar = 4*beat
const between = (b,lo,hi) => b >= lo && b <= hi
const ramp = (x,a,b) => Math.max(0, Math.min(1,(x-a)/(b-a)))
const drift = (b,n) => Math.sin(43.37*b+n*73.52) * Math.cos(1.86*b+n*2.64)

// Draw a performance on a 16th grid. Each hit carries its own offset in ms.
// Index sustained notes across bar lines so long slides and breaths stay intact.
function score(write) {
  const byBar = new Map()
  function hit(b, step, len, s, gain, opts={}, ms=0) {
    if (gain < .0001) return
    const start = b-1+step/16+ms/(1000*bar), stop = start+len/16
    const span = new TimeSpan(Math.round(start*48000)/48000, Math.round(stop*48000)/48000)
    const v = {s, gain, ...opts}
    for (let i=Math.floor(start); i<stop; i++) {
      if (!byBar.has(i)) byBar.set(i,[])
      byBar.get(i).push([span,v])
    }
  }
  for (let b=1; b<=288; b++) write(hit,b,(b-1)%8,(b-1)%16)
  return new Pattern(state => {
    const result = []
    const first = Math.floor(+state.span.begin)
    for (let i=first; i<+state.span.end; i++) {
      for (const [whole,v] of byBar.get(i) || []) {
        if (i!==first && +whole.begin<i) continue
        const part = whole.intersection(state.span)
        if (part) result.push(new Hap(whole,part,{...v}))
      }
    }
    return result
  })
}

// Automation points are in bars. Straight lines here also shape individual hits.
const line = (...points) => x => {
  if (x<points[0]) return 0
  for (let i=2; i<points.length; i+=2) {
    if (x<points[i]) return points[i-1]+(points[i+1]-points[i-1])*ramp(x,points[i-2],points[i])
  }
  return points[points.length-1]
}
const force = line(17,.36,25,.45,33,.52,41,.62,45,.56,47,.25,48,.09,49,.94,65,1,
  80,1,81,.64,89,.39,94,.55,96,.23,97,1,112,1,113,.82,125,.87,129,1,
  160,1,161,.65,169,.44,176,.19,177,0,193,.12,200,.6,201,.27,205,.57,208,.61,
  209,1,256,1,257,.94,265,.87,272,.62,273,.4,279,.26,280,.1,281,0)
const aperture = line(17,.12,32,.35,41,.61,47,.15,49,.86,65,1,80,.94,81,.3,89,.17,96,.66,
  97,.92,112,1,113,.43,129,.95,145,1,160,1,161,.46,177,0,193,.08,200,.44,201,.22,
  209,1,256,1,257,.9,272,.6,273,.19,281,0)
const fill = b => [32,40,48,56,64,72,80,96,104,112,128,136,144,152,160,176,200,208,216,224,232,240,248,256,264,272,280].includes(b)
// The passing wheels take the place of the top loop, or the whole kit.
const onRails = b => between(b,9,24) || between(b,41,48) || between(b,81,88) ||
  between(b,169,204) || between(b,209,216) || between(b,265,277)
const strong = b => between(b,49,80)||between(b,97,160)||between(b,209,272)
const kicks = (b,j) => {
  if (!strong(b)) return b>=197 && b<=208 ? [0,10] : j===6 ? [0,10] : [0]
  if (fill(b)) return b%16===0 ? [0,6] : [0,10]
  if (j===3) return [0,7,10]
  return j===5 || j===1 && b>=129 ? [0,6,10] : [0,10]
}

// A phase-locked low sine under two slightly slipping reeds. Only the reeds
// hit the drive circuit. The last few ms of each note clear the next kick.
const clipper = Float32Array.from({length:2049},(_,i)=>Math.tanh((i-1024)*.0027))
function voice(ctx,t,d) {
  const sources = []
  const out = new GainNode(ctx,{gain:0})
  function osc(type,hz,level,cents,target,bend=0,slide=.04) {
    const o = new OscillatorNode(ctx,{type,frequency:hz})
    o.detune.setValueAtTime(cents+bend,t)
    o.detune.linearRampToValueAtTime(cents,t+slide)
    o.connect(new GainNode(ctx,{gain:level})).connect(target)
    o.start(t); o.stop(t+d)
    sources.push(o)
    return o
  }
  const finish = () => ({node:out,end:t+d,stop:at=>sources.forEach(o=>o.stop(Math.min(t+d,at)))})
  return {osc,out,finish}
}
sound('shmotor',(ctx,t,v)=>{
  const d = v.duration+.027, f = v.freq
  const {osc,out,finish} = voice(ctx,t,d)
  const filter = new BiquadFilterNode(ctx,{type:'lowpass',Q:3.7})
  const sat = new WaveShaperNode(ctx,{curve:clipper,oversample:'2x'})
  sat.connect(filter).connect(new GainNode(ctx,{gain:.44})).connect(out)
  const tone = v.bark ?? .5
  const slide = v.glide || 0
  osc('sine',f,.49,0,out,slide,.064)
  osc('sawtooth',f*2,.52,-5,sat,slide,.064)
  osc('triangle',f,.42,0,sat,slide,.064)
  osc('triangle',f*2,.42,6,sat,slide,.064)
  filter.frequency.setValueAtTime(f*2.2,t)
  filter.frequency.exponentialRampToValueAtTime(f*3+tone*710,t+Math.min(.072,d*.22))
  filter.frequency.exponentialRampToValueAtTime(f*2.15+tone*70,t+d*.86)
  const g = out.gain
  g.setValueAtTime(0,t)
  g.linearRampToValueAtTime(.93,t+.024)
  g.linearRampToValueAtTime(.74,t+d-.055)
  g.exponentialRampToValueAtTime(.0001,t+d)
  return finish()
})

// Two bent strings through one preamp, then separate cabinet resonances.
// Harder strokes bring out the octave. A quiet fifth speaks on held notes.
sound('shcoil',(ctx,t,v)=>{
  const d=v.duration+.33, f=v.freq, bite=v.pick ?? .6
  const {osc,out,finish}=voice(ctx,t,d)
  const amp=new WaveShaperNode(ctx,{curve:clipper,oversample:'2x'})
  const tone=new BiquadFilterNode(ctx,{type:'lowpass',Q:2.3})
  const bridge=new BiquadFilterNode(ctx,{type:'peaking',frequency:1280,Q:1.7,gain:1.8})
  amp.connect(bridge).connect(tone).connect(out)
  const bend = v.glide ?? 23
  const a = osc('sawtooth',f,.325,2,amp,bend,.054)
  const b = osc('triangle',f,.65,-6,amp,bend*.95,.073)
  osc('triangle',2*f,.13*bite,4,amp,bend,.04)
  if (d>.7) osc('sine',1.5*f,.135,1,amp,bend,.04)
  const vib=osc('sine',4.75,5.7,0,a.detune)
  vib.connect(new GainNode(ctx,{gain:4})).connect(b.detune)
  tone.frequency.setValueAtTime(530+f,t)
  tone.frequency.linearRampToValueAtTime(910+3500*bite,t+.011)
  tone.frequency.exponentialRampToValueAtTime(320+f+740*bite,t+d*.58)
  const g=out.gain
  g.setValueAtTime(0,t)
  g.linearRampToValueAtTime(.79,t+.006)
  g.exponentialRampToValueAtTime(.39,t+d-.31)
  g.exponentialRampToValueAtTime(.0001,t+d)
  return finish()
})

// Singing rail. The partials move from a bowed fundamental into an octave
// and a fifth. A slow, shallow pressure bend catches the end of a long note.
sound('shWire',(ctx,t,v)=>{
  const d=v.duration+.36, f=v.freq, air=v.pressure ?? .5
  const {osc,out,finish}=voice(ctx,t,d)
  const strings=new GainNode(ctx,{gain:.64})
  const edge=new GainNode(ctx,{gain:0})
  const cabinet=new BiquadFilterNode(ctx,{type:'lowpass',Q:1.6})
  const amp=new WaveShaperNode(ctx,{curve:clipper,oversample:'2x'})
  strings.connect(amp).connect(cabinet).connect(out)
  edge.connect(strings)
  const pressure=new GainNode(ctx,{gain:0})
  osc('sine',5.1,1,0,pressure)
  pressure.gain.setValueAtTime(.5,t)
  pressure.gain.linearRampToValueAtTime(10*air,t+d*.62)
  const bend=v.glide || 0
  for (const [type,ratio,level,cents,dest] of [
    ['triangle',1,.62,0,strings],['sawtooth',1,.21,-6,strings],
    ['sine',2,.42,4,edge],['sine',3,.21,-1,edge]]) {
    const o=osc(type,f*ratio,level,cents,dest,bend,.12)
    pressure.connect(o.detune)
  }
  edge.gain.setValueAtTime(.02,t)
  edge.gain.linearRampToValueAtTime(air,t+d*.65)
  edge.gain.linearRampToValueAtTime(.18,t+d)
  cabinet.frequency.setValueAtTime(f*1.6,t)
  cabinet.frequency.exponentialRampToValueAtTime(1200+2150*air,t+d*.48)
  cabinet.frequency.exponentialRampToValueAtTime(f*1.7,t+d)
  out.gain.setValueAtTime(0,t)
  out.gain.linearRampToValueAtTime(.65,t+.075)
  out.gain.linearRampToValueAtTime(.91,t+d*.59)
  out.gain.linearRampToValueAtTime(.68,t+d-.32)
  out.gain.exponentialRampToValueAtTime(.0001,t+d)
  return finish()
})

// Developer bath. Sweep an independent noise band past each ear.
// Fast attack for a wide cymbal tail, slow attack for the two rising waves.
let grains
sound('shsilver',(ctx,t,v)=>{
  if (!grains) {
    grains=ctx.createBuffer(2,Math.floor(ctx.sampleRate*2.71),ctx.sampleRate)
    let seed=128
    for (let c=0;c<2;c++) {
      const x=grains.getChannelData(c)
      for (let i=0;i<x.length;i++) {
        seed=(Math.imul(seed,1664525)+1013904223)>>>0
        x[i]=seed/2147483648-1
      }
    }
  }
  const d=v.duration, up=v.swell, end=t+d
  const src=new AudioBufferSourceNode(ctx,{buffer:grains,loop:true})
  const band=new BiquadFilterNode(ctx,{type:'bandpass',Q:up?1.13 : .67})
  const env=new GainNode(ctx,{gain:0})
  band.frequency.setValueAtTime(up?470:8950,t)
  band.frequency.exponentialRampToValueAtTime(up?7250:870,end)
  env.gain.setValueAtTime(0,t)
  env.gain.linearRampToValueAtTime(up ? .025 : .57,t+(up?d*.45 : .018))
  if (up) env.gain.exponentialRampToValueAtTime(.56,end-.072)
  env.gain.exponentialRampToValueAtTime(.0001,end)
  src.connect(band).connect(env)
  src.start(t); src.stop(end)
  return {node:env,end,stop:at=>src.stop(Math.min(end,at))}
})

// Roots, close voicings and the open fifths above them. The same line
// comes back over D and B minor in the last sixteen.
const chordBook = {
  F:[30,45,52,56,61], D:[38,45,52,54,61], A:[33,47,52,57,61],
  E:[40,47,52,56,59], B:[35,45,50,54,61], C:[37,44,52,56,59],
  S:[37,47,53,56,61], G:[32,47,52,56,59]
}
function harmony(b) {
  const code = b<65?'FFFF':b<81?'FFDF':b<97?'DDBE':
    b<113?'FDAE':b<129?'FBDE':b<145?'FDAE':b<161?'DBFE':
    b<177?'DAEB':b<193?'BFDE':b<201?'DBFC':b<209?'DBCS':
    b<225?'FDAE':b<241?'DBAE':b<249?'DBFG':b<257?'DBEF':b<265?'FFDF':'FFFF'
  return chordBook[code[Math.floor((b-1)%8/2)]]
}
const bassLevel=line(33,.13,41,.32,46,.21,48,0,49,.91,65,1,80,1,81,.55,88,.34,93,.51,96,.19,
  97,1,112,1,113,.81,129,.98,160,1,161,.63,169,.48,177,.27,185,.39,192,.18,
  193,.4,200,.77,201,.38,208,.5,209,1,256,1,257,.95,265,.71,272,.42,273,0)

// Low step
kick: score((hit,b,j)=>{
  const power = force(b)
  for (const n of kicks(b,j)) {
    const accent = n===0 ? 1 : n===10 ? .84 : .57
    hit(b,n,n ? 1.02 : 1.26,'rtStep',power*accent*(.96+.04*drift(b,n)),
      {n:n===0?0:1,cutoff:650+aperture(b)*6600,hcutoff:strong(b)?37:108-72*power,speed:.965,release:.037},n?2:0)
  }
}).postgain(.31)

// Snare · two different rooms
snare: score((hit,b,j)=>{
  const power = force(b)**.73
  for (const n of [4,12]) {
    if (n===12 && [48,96,176,208,280].includes(b)) continue
    const back=n===12, late=7+drift(b,n)*4
    const g=power*(back?1:.87)
    hit(b,n,3.5,'rtBack',g,{n:back?0:1,speed:back ? .84 : .93,cutoff:1450+aperture(b)*10400,hcutoff:132},late)
    hit(b,n,4,'snap',g*(back ? .29 : .13),{speed:.842,cutoff:950+aperture(b)*8450,hcutoff:680,attack:.004},late+3)
  }
  if (j===2 || j===6 || fill(b)) hit(b,7,1.4,'rtWire',power*.27,{n:0,speed:.93,cutoff:3850},13)
  if (fill(b) && b!==176 && b!==280 && b!==208) {
    const notes=b%32===0?[9,11,13,14]:b%16===0?[11,14]:[13,15]
    notes.forEach((n,i)=>hit(b,n,1.9,i%2?'rtLow':'rtHigh',power*(.3+.115*i),
      {n:i%2?0:1,speed:1.03-.046*i,cutoff:4800},7+drift(b,i)*5))
  }
}).orbit(1).room(.105).size(1.18).postgain(.184)

// Main attacks in each quarter of Break A, before the high-pass.
const breakCues = [
  ['hat','kick',null,'kick'], ['snare','hat','perc','kick'],
  ['hat','snare',null,'kick'], ['kick',null,'snare',null]
]

// Break A · the wrists
breaks: score((hit,b,j)=>{
  const p=force(b), light=aperture(b)
  if (!p || b<25 || onRails(b)) return
  // Give the toms the second half of the long fills.
  const slices = fill(b) ? (b%16===0 ? [0,1] : [0,1,2])
    : j===3 ? [0,1,3,1] : j===6 ? [0,3,2,1] : [0,1,2,3]
  slices.forEach((n,i)=>hit(b,i*4,4,'break',(.74+.26*drift(b,i))*p**.65,
    {begin:n/4,end:(n+1)/4,speed:128/130,hcutoff:330+390*light,cutoff:870+light*5950,
      drum:breakCues[n][0],drumSteps:breakCues[n]},i%2?6:1))
}).tape({drive:.14,wow:0,age:0}).postgain(.149)

const woodLevel=line(9,.19,17,.39,25,.57,41,.79,48,.21,49,.89,65,1,80,.86,81,.74,96,.52,97,.35,113,.55,
    129,.43,145,.25,161,.39,169,.57,177,.23,185,.11,193,.43,201,.65,209,.34,225,.25,241,.39,257,.81,273,.58,281,.14,284,0)
function woodSteps(b) {
  if (b<33 || onRails(b) || !woodLevel(b) || between(b,201,256) || woodLevel(b)<.41 && strong(b)) return []
  return b<17 || between(b,177,192) || b>=281 ? [6,14] : fill(b) ? [2,6,9] : [2,6,10,14]
}

// Brushed metal
hats: score((hit,b,j)=>{
  const air = aperture(b)
  if (b<49 || air<.02 || onRails(b) || between(b,217,224)) return
  // Let the shaker play its own offbeats. Leave the return to the kit
  // for sixteen bars before the first full strip of brushed metal.
  const sand = j!==7 && j!==4
  if (sand) {
    // The first take includes the next downbeat. Cut in the gap before it.
    const strokes = j%2 ? [0,2,4,6,8,10,12] : [0,2,3,4,6,7,8,10,11,12,14]
    hit(b,0,16,'gpSand',air*(b>=225 ? .82:.9),{
      n:j%2,end:j%2 ? 1 : .975,speed:128/130,hcutoff:3650,cutoff:10100,pan:.65,
      drum:'hat',drumSteps:Array.from({length:16},(_,i)=>strokes.includes(i)?'hat':null)},2)
  }
  for (let n of [2,6,10,14]) {
    if (sand || woodSteps(b).includes(n) || kicks(b,j).includes(n) || (fill(b) && n>=10)) continue
    hit(b,n,1.14,'hat',air*(n===6 ? .86:n===14 ? .68 : .49)*(.9+.095*drift(b,n)),
      {pan:.46+.15*drift(b,n),speed:.91+.04*drift(n,b),cutoff:9600,hcutoff:5100,attack:.007},7+5*drift(b,n))
  }
  if ([49,65,97,129,145,161,209,225,241,257].includes(b)) {
    hit(b,0,21,'rtRide',b===145 || b>=225 ? .72 : .9,{n:1,speed:.71,cutoff:12800,hcutoff:1280,pan:.44})
  }
}).orbit(1).room(.13).size(1.18).postgain(.145)

// Wheel joints · two passes from G48-11
wheels: score((hit,b,j)=>{
  if (!onRails(b)) return
  const lift=line(9,.22,17,.4,24,.56,41,.54,48,.7,81,.61,88,.4,169,.43,
    177,.28,183,.38,193,.55,200,.76,204,.83,209,.79,216,.55,265,.52,277,.3)
  if ([14,177,185,193].includes(b)) return
  const close=between(b,181,192) || b<17
  hit(b,0,16,j===3 || j===6 ? 'shRail':'shAxle',lift(b),
    {hcutoff:close?310:660,cutoff:close?2400:4280,pan:.54+.1*drift(b,3),
      attack:.014,release:.039},-36)
}).orbit(1).room(.14).size(1.18).postgain(.063)

// Mainline · K5LA and passing diesel
horn: score((hit,b)=>{
  // The short chord leaves D hanging. The longer blast resolves it to C#.
  const long = [1,9,25,49,65,89,105,129,161,209,241,257,281]
  const short = [8,16,48,64,96,128,160,192,200,208,224,240,256,272,280]
  if (long.includes(b)) {
    const far = b===25 || b===89 || b===105 || b===161
    hit(b,b===209?-1.5:0,114,'shMainline',far ? .61:b===281 ? .76:b===209?1.31:strong(b)?1.26 : .88,
      {cutoff:far?1450:b===209?4850:3350,hcutoff:146,pan:.49})
  }
  if (short.includes(b))
    hit(b,3,67,'shShort',b===208?1.22:b%32===0 ? .9 : .71,{cutoff:3100,pan:.37},5)
  if ([21,39,57,77,103,137,171,195,267].includes(b))
    hit(b,2,77,'shDistance',strong(b) ? .97 : .58,{cutoff:1840,pan:.62,hcutoff:155})
  if ([45,125,189,253,277].includes(b))
    hit(b,0,166,'shCrossing',b===277 ? .89 : .65,{cutoff:b===277?4350:2270,hcutoff:172,pan:.44})
}).orbit(3).room(.23).size(2.85).postgain(.182)

// Signal box · the second air horn, one bell at a time
relay: score((hit,b,j)=>{
  // Only the fourth note is new when the train reaches us at bar 211.
  const hints=[5,13,29,37,45,53,61,67,75,85,93,101,109,125,133,141,157,165,173,181,189,193,197,201,203,261,269,277,285]
  const calls=[211,215,219,223,225,229,233,237,243,247,251,255]
  if (!hints.includes(b) && !calls.includes(b)) return
  const late=between(b,225,256), full=calls.includes(b)
  const gain=full ? (late?1.17:1.04) : b===285 ? .13 : b<41 ? .42 : b>=257 ? .59 :
    between(b,181,203) ? .52+.27*ramp(b,181,203) : strong(b) ? .81 : .55
  const notes = b===255 ? [71,73,68,66] : b===243 || b===251 ? [66,69,73,71] :
    full && j===6 ? [64,66,64,59] : full && j===4 ? [69,73,71,68] : [66,69,64,61]
  const count=full ? 4 : b===285 || b===5 ? 1 : b<65 || b>=257 || b===181 ? 2 : 3
  // Three, two, three. Double the spacing when the drums fall away.
  const space=between(b,169,193) || b<41 || b>=257 ? 2 : 1
  const open=full ? (late ? 3900:2840) : b<65 ? 1520 : 2110
  for (let i=0;i<count;i++) {
    const pitch=notes[i]-(full || b===193 ? 0:12)
    const len=i===count-1 ? (b===255?10:full?5.7:2.25) : [2.05,1.26,2.22][i]
    hit(b,[0,3,5,8][i]*space,len*space,'shRelay',gain*[1,.79,.71,.96][i],
      {pitch,speed:2**((pitch-66)/12),cutoff:open,hcutoff:full?210:128,
        attack:full ? .018 : .047,release:.117,pan:.48+.11*drift(b,i)},[-32,-27,-40,-26][i])
  }
}).orbit(5).delay(.245).delaytime(beat).delayfeedback(.34).room(.26).size(2.95).postgain(.16)

// Signals off the far wall · filtered valve, one beat between reflections
echo: score((hit,b)=>{
  if (![1,9,17,25,33,45,65,81,113,129,161,177,185,193,201,209,257,273,281].includes(b)) return
  const level=b===1 ? .61 : b<=17 || b===177 || b===185 || b>=273 ? 1 : strong(b) ? .7:.83
  for (let i=0;i<10;i++) {
    const lift=i>5 && !strong(b)
    hit(b,(b===1 ? 12:4)+i*4,1.1+.17*i,'shRelay',level*(.69**i+(lift ? .042*(i-5) : 0)),
      {begin:.004,speed:b%16===1 ? .5:.375,attack:.008+.008*i,release:.173,
        pan:i%2 ? .75:.27,hcutoff:175,cutoff:2360-185*i},-18)
  }
}).tape({drive:.11,wow:.13,age:.15}).orbit(5).room(.38).size(2.95).postgain(.125)

// Silver grains · distant reflections
shutter: score((hit,b,j)=>{
  if ([11,17,31,41,55,63,81,95,111,159,167,177,202,221,263,273,285].includes(b)) {
    hit(b,0,64,'shShutter',b===285 ? .48:b<=17 || !strong(b) ? .95 : .71,
      {speed:j===4 ? .75:1,begin:.039,attack:.092,cutoff:b===285?1320:2370,pan:j===4 ? .57 : .44})
  }
}).orbit(3).room(.29).size(2.85).postgain(.082)

// Reverse guitar
bloom: score((hit,b)=>{
  if ([13,29,45,61,77,93,109,125,141,157,173,189,197,205,221,237,253,269].includes(b))
    hit(b,0,64,'shBloom',b===13 ? .28:b===205?1:.62,{cutoff:b<45?2300:6700})
}).orbit(3).room(.23).size(2.85).postgain(.215)

// Eighth-note reflections · marimba
glass: score((hit,b,j)=>{
  for (const n of woodSteps(b)) {
    const p = n===6?73:n===14 && j>=6?71:66
    const g = (n===6?1:n===10 ? .39:n===14 ? .61 : .52) * woodLevel(b) * (.88+.12*drift(b,n))
    const plucked = between(b,89,96) || between(b,113,128)
    hit(b,n,plucked?1.35:.43,plucked?'rtHarp':'rtWood',g*(plucked ? .72:1),{note:p,release:.11,pan:.49+.32*Math.sin(n+b/3),hcutoff:480,cutoff:4300},11+drift(b,n)*4)
  }
}).orbit(2).delay(.21).delaytime(beat*.75).delayfeedback(.24).room(.24).size(2.47).postgain(.116)

// Two reeds and a sub
bass: score((hit,b,j)=>{
  const root=harmony(b)[0], level=bassLevel(b)
  if (!level) return
  function play(n,len,note,accent,tone,bend=0) {
    // Cut windows in the bass line for the actual kick pattern, including
    // its displaced hits. Units here are seconds from the bar line.
    const step = beat/4
    let start = n*step+.003
    const end = Math.min((n+len)*step+.003,bar-.03)
    function segment(until) {
      if (until-start < .095) return
      hit(b,start/step,(until-start)/step,'shmotor',level*accent,
        {note,bark:tone*(.3+.7*aperture(b)),glide:bend})
    }
    if (force(b)) for (const k of kicks(b,j)) {
      const at = k*step+(k ? .002 : 0)
      if (at-.03 >= end) break
      segment(at-.03)
      start = Math.max(start,at+(k ? .145 : .17))
    }
    segment(end)
  }
  if (!strong(b) && b<193) {
    play(.25, b<49?6:13.8,root,.81,.26)
    if (j%2===1 && b>=81 && b<=96) play(14,1.75,root+12,.68,.59)
    return
  }
  // Carry the same spacing down into the bass beneath the answering horn.
  if (between(b,209,256) && (j===2 || j===6)) {
    play(1.47,3.78,root,.96,.58)
    play(5.44,1.98,root+12,.69,.84,-105)
    play(7.8,1.92,root,.75,.53)
    play(11.38,4.23,root,.91,.75)
    return
  }
  const edge = .61+.18*Math.sin(b*.39)
  const double = kicks(b,j).length===3
  play(1.18,double?4.62:5.64,root,.92,edge)
  if (!double) play(7,2.75,j===2 || j===6?root+12:root,.74,edge+.2, j===6?-180:0)
  else play(7.56,2.15,root,.68,.51)
  if (fill(b) && b%16===0) {
    play(10.22,2.61,root,.77,.85)
    if (b!==208) play(13,2.6,harmony(b+1)[0]+12,.65,.7,-185)
  } else {
    play(11.2,j%2?2.57:4.44,root,.86,edge*.6)
    if (j%2) play(14,1.91,j===3 || j===7?harmony(b+1)[0]:root+12,.7,.96, j===7?-205:0)
  }
}).postgain(.151)

// Held negative
choir: score((hit,b,j)=>{
  if (j!==0 || b===281) return
  const level = line(1,.19,9,.27,25,.13,41,.42,49,.21,65,.26,81,.64,97,.38,113,.25,129,.4,
    145,.52,161,.75,177,.87,193,.47,201,.62,209,.38,225,.49,241,.65,257,.26,273,.35)
  hit(b,0,140,'shNegative',level(b),{speed:b===169||b===185?1.1892:1,cutoff:2450})
}).orbit(3).room(.18).size(2.85).postgain(.265)

// Coil · the tune
lead: score((hit,b,j,k)=>{
  // Pickups fall just ahead of the next beat. On alternate turns the
  // second phrase hangs on B instead of coming home to F sharp.
  const verse = [
    [[0,54,4.6],[6,61,2.6],[9,64,4.4],[14,61,1.65]],
    [[1,59,4.8],[7,57,1.7],[10,56,2.6],[13,52,2.4]],
    [[0,54,6.3],[7,57,2.6],[10,64,4.6]],
    [[2,61,3.6],[6,59,5.7],[14,57,1.66]],
    [[0,52,4.5],[6,61,2.6],[9,64,4.4],[14,66,1.65]],
    [[1,64,5.6],[8,61,2.5],[11,59,4.5]],
    [[0,56,6.7],[7,59,2.6],[10,64,4.7]],
    k===7 ? [[1,59,7.8],[10,56,2.3],[13,57,2.6]] : [[0,59,5.5],[7,56,2.6],[10,52,2.4],[13,49,2.7]]
  ]
  // The electric strings learn the spacing before they answer the bell.
  if ([55,63,71,79,111,135,143,151,159,175,187,212,216,220,224,226,230,234,238,244,248,252,256,263,271].includes(b)) {
    const high = between(b,225,256)
    const notes = b===256 ? [61,59,57,54] : high ? [61,64,66,69] :
      b<97 ? [54,57,52] : [61,59,57,56]
    const level=b<97 ? .56:b===175 || b===187 ? .46:high ? .91:.78
    const answer=high && b>=244 ? notes.slice(0,2) : notes
    answer.forEach((p,i)=>hit(b,[1,4,6,9][i],[2.1,1.45,2.2,5.4][i],
      'shcoil',level*[.9,.64,.78,1][i],{note:p,pick:level,glide:i===3?-137:14,
      cutoff:1200+level*2800,pan:.59+.13*drift(i,b)},[7,13,5,12][i]))
    return
  }
  const full = between(b,97,112)||between(b,129,160)||between(b,209,256)
  const hint = between(b,57,80) && (j===0 || j===4) || between(b,85,96) || between(b,113,128)&&j>=6 ||
    between(b,161,173) || between(b,193,206) || b===261 || b===269
  if (!full && !hint) return
  if ([72,80,91,108,112,136,144,148,152,156,160,204,228,232,236,240,242,246,250,254].includes(b)) return
  const lift = between(b,145,160) || between(b,225,256)
  const bright = full ? lift ? .96 : .72 : b<81 ? .21:b<97 ? .32+ramp(b,85,97)*.25:b<193 ? .41 : .22+.55*ramp(b,193,209)
  const vel = full ? (b>=225 ? .82 : .92) : b<81 ? .51:b>=193 ? .29+.25*ramp(b,193,209):.61
  for (const [i,[n,p,d]] of verse[j].entries()) {
    if (hint && (i>1 && b<81 || b>=161 && b<205 && i%2 || b>256 && i!==0)) continue
    if (b===96 && n>6) continue
    if (between(b,209,256) && (j%2===0 || b===210 || b===242)) continue
    if ([101,109,133,141,157,165,173,193,197,201,203].includes(b) && n<10) continue
    let pitch = p
    if (lift && j===6 && i===0) pitch=61
    if (b>=241 && j===7 && i===0) pitch=64
    const accent = i===0 ? 1 : i===2 ? .86 : .66
    hit(b,n,d,'shcoil',vel*accent,{note:pitch,pick:bright*accent,glide:i===2 && j%2===0?-174:16,
      cutoff:1150+bright*3900,pan:.45+.18*drift(i,b)},n===0?5:drift(b,n)*9)
  }
}).orbit(2).delay(.23).delaytime(beat*.75).delayfeedback(.24).room(.21).size(2.47).postgain(.136)

// HOG · live strings
guitar: score((hit,b,j)=>{
  // Tuck the pick under the call, especially on the first exposed bend.
  const tuck = [145,177,217,249,265].includes(b) ? .76 : b>=97 ? .84 : 1
  if ([69,87,97,137,145,153,177,217,249,265].includes(b)) {
    hit(b,.12,45,'shBend',tuck*(b<81 ? .47:b===177 ? .7 : .97),
      {pan:.79,cutoff:b<97?1800:4820,hcutoff:206},-3)
  }
  if ([91,99,107,119,131,139,147,155,163,171,187,221,227,235,245].includes(b)) {
    hit(b,0,32,'shLetRing',b===91 ? .51 : [131,139,147,155,245].includes(b) ? .64 : .75,{pan:.25,cutoff:b<97?2600:6400,hcutoff:217},6)
  }
}).orbit(3).delay(.12).delaytime(beat*1.5).delayfeedback(.24).room(.2).size(2.85).postgain(.161)

// Polariser · moving chords
pad: score((hit,b,j)=>{
  if (j%2 || b<41 || b>=265) return
  const level=line(41,.18,47,.5,49,.23,73,.36,81,.74,89,.93,97,.68,113,.43,129,.76,145,.89,
    161,.95,177,.62,189,.56,193,.61,201,.84,207,1,209,.75,225,.95,241,1,257,.37,263,.14)
  const chord = harmony(b)
  chord.slice(1).forEach((note,i)=>{
    // Thin the inner voices where the call needs to carry.
    if (between(b,97,160) && (i===3 || i===1 && between(b,129,144))) return
    if (between(b,209,256) && (i===2 || b<225 && i===3)) return
    // Let the upper strings carry D against B minor on the last pass.
    if ((b===243 || b===251) && i===3) return
    const top = between(b,225,240) && i===1
    hit(b,i*.062,31.7,'sawtooth',level(b)*(between(b,129,160)||between(b,225,256) ? .91 : 1)*[.87,.69,.78,.6][i],
      {note:note+(top?12:0),pan:[.34,.69,.22,.76][i],cutoff:420+level(b)*1610,hcutoff:212,attack:.095})
  })
}).slipstream({colour:.48,spread:.75,rise:.69,hold:.78,bite:.18,grit:.11}).orbit(2).room(.23).size(2.47).postgain(.12)

// Voice · breath, call, long answer
vocal: score((hit,b,j)=>{
  // Phrase rides in dB. The opening, drumless break and outro expose
  // even a quiet breath. Let the passing train take over on the way out.
  const ride = {
    33:-7,41:-1.5,43:-5.5,81:-2.2,89:-2,113:-2,121:-1,123:-1.5,
    166:-1,169:-1,173:-3,177:-4.6,179:-1,180:-3.5,183:-7.5,
    189:-2.5,190:-3.5,195:-1.5,199:-1,273:-5.5,275:-6.5
  }
  const trim = 10**((ride[b] ?? 0)/20)
  const phrase = (name,step,len,vol,lp,pan=.5,begin=0) =>
    hit(b,step,len,'sh'+name,vol*trim,{cutoff:lp,hcutoff:215,begin,pan,release:.2},-19)
  if ([33,41,73,81,89,113,121,145,161,169,177,218,273].includes(b)) {
    const near = between(b,113,128)||between(b,177,192)
    phrase('Call',b===177 ? .25:1.9,31,near ? .86:b<81 ? .42 : .67,near?8100:b<97?1480:3900,.54)
  }
  if ([43,83,107,115,131,139,147,155,163,183,195,220,236,275].includes(b))
    phrase('Sigh',6,21,b<97 || b>256 ? .47 : .75,b<97?1450:5700,.41)
  if ([117,165,179,189,199,245].includes(b)) phrase('Low',.5,16,.79,5700,.56)
  if ([118,166,180,190,246].includes(b)) phrase('High',1.5,25,.86,6500,.46)
  if ([93,123,149,173,185,205,221,238].includes(b))
    phrase('Arc',.7,55,b===93 ? .48:b===185 || b===205 ? .69 : .8,b===93?1980:6500,.53)
}).orbit(4).delay(.14).delaytime(beat*.75).delayfeedback(.24).room(.215).size(2.46).postgain(.175)

// Loop the first vowel as the room closes
vowel: score((hit,b,j)=>{
  if (!between(b,194,204)) return
  if ([197,201,203].includes(b)) return
  const x = b<201 ? ramp(b,192,201) : ramp(b,200,208)
  // Leave a pocket for the uncut low answer on bar 199.
  const tuck = line(194,1,196,.94,198,.8,199,.64,200,.79,201,1)
  const steps = b<197?[2]:b<201?[2,10]:[2,6,10,14]
  for (const n of steps) {
    hit(b,n,b<201?5.6:2.6,'shCall',(.34+.64*x)*tuck(b),
      {begin:.042,attack:.022,release:.13,cutoff:620+3550*x,hcutoff:305,pan:.5+.27*Math.sin(n+b*.8)})
  }
}).orbit(4).delay(.19).delaytime(beat*.75).delayfeedback(.24).room(.205).size(2.46).postgain(.148)

// Upper strings · across the barline
sky: score((hit,b,j)=>{
  if (!(between(b,145,176)||between(b,201,208)||between(b,233,256))) return
  const notes = [
    [[0,73,19]],[],[[1,69,10],[12,71,12]],[[10,64,5]],
    [[0,68,9],[10,69,17]],[[13,73,5]],[[3,71,18]],[[8,68,7]]
  ]
  const weight = b<161 ? .74:b<177 ? .85:b<209 ? .31+ramp(b,201,209)*.19:1
  if (b>=225) {
    if (b<241 && (j===0 || j===4)) {
      const pitch = j===0 ? 66 : 68
      hit(b,1.2,29,'sawtooth',.62,
        {note:pitch,pan:.68,cutoff:1950,hcutoff:350,attack:.37})
    }
    // Unfold the chord above the train only on its second approach.
    // Let the F# on top turn into the ninth of E, then settle onto F#m.
    if (b>=241 && j%2===0) {
      const upper = [[73,76],[71,74],[69,73],[68,71],[73,76],[71,74],[66,71],[69,73]]
      const pair=upper[(b-241)/2]
      pair.forEach((p,i)=>hit(b,.4+i*.15,31.4,'sawtooth',
        (.34+.17*ramp(b,241,254))*(i ? .74 : 1),
        {note:p,pan:i ? .8 : .24,cutoff:1480+1000*ramp(b,241,254),
          hcutoff:410,attack:.46,release:.19}))
    }
    return
  }
  for (const [n,p,d] of notes[j]) {
    if (b===160) continue
    hit(b,n,d,'sawtooth',weight,{note:p,pan:.57+.17*drift(b,n),cutoff:2660,hcutoff:355,attack:.062},17)
  }
}).slipstream({colour:.57,spread:.81,bite:.25,rise:.42,hold:.75,grit:.12}).orbit(3).delay(.16).delaytime(beat*1.5).delayfeedback(.24).room(.29).size(2.85).postgain(.125)

// Singing rail · the long answer
wire: score((hit,b)=>{
  // Start in the gap after the call, then carry the bend over the next bar.
  const part={
    72:[[5,61,12,-90]], 80:[[6,59,11,-35]], 91:[[9,57,18,22]],
    108:[[7,61,15,-152]], 112:[[6,59,12,18]],
    136:[[8,64,14,-162]], 144:[[7,61,15,-175]],
    148:[[6,66,19,-117]], 152:[[6,64,14,22]], 156:[[6,69,9,-191]],
    160:[[5,68,7,20],[13,66,23,125]],
    184:[[6,61,19,-55]], 192:[[6,59,16,-76]],
    204:[[10,61,9,42]], 206:[[2,64,11,-167]], 207:[[9,65,20,-78]],
    228:[[6,66,13,-155]], 232:[[7,64,13,36]],
    236:[[5,69,13,-180]], 240:[[5,68,9,-88]],
    242:[[8,66,11,-145]], 244:[[8,69,12,-192]], 246:[[8,71,12,-150]],
    248:[[4,73,9,-192],[14,71,8,171]], 250:[[8,69,17,-92]],
    252:[[6,66,17,171]], 254:[[4,68,7,-78],[12,69,16,-97]],
    256:[[3,66,27,170]], 268:[[7,61,21,-140]]
  }
  const pressure=line(72,.23,108,.36,129,.41,160,.76,177,.23,201,.35,
    208,.75,216,.22,225,.38,240,.73,248,1,256,.87,265,.2)
  for (const [n,p,d,bend] of part[b] || []) {
    hit(b,n,d,'shWire',.48+.6*pressure(b),{note:p,glide:bend,pressure:pressure(b),
      hcutoff:190,pan:.34+.07*drift(b,p)},-12)
  }
}).orbit(6).room(.35).size(3.42).delay(.245).delaytime(beat*.75).delayfeedback(.29).postgain(.094)

// Overexposure
silver: score((hit,b)=>{
  if ([1,17,33,49,65,81,97,113,129,145,161,177,193,201,209,225,241,257,273,281].includes(b)) {
    const bright = [49,97,129,145,209,225,241,257].includes(b)
    hit(b,0,bright?54:42,'shsilver',b===209 ? .79:bright?1:.35,{swell:false,cutoff:bright?12800:5200})
  }
  if ([45,77,89,121,137,157,189,201,217,237,253,269].includes(b)) {
    const big=[89,189,201,217].includes(b)
    hit(b,0,big?128:64,'shsilver',b===201 ? .97:big ? .71 : .46,{swell:true})
  }
}).orbit(3).room(.25).size(2.85).postgain(.104)
