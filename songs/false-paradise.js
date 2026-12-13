// @title False Paradise
// @cover artwork mint {art: 'false-paradise'}
// @genre Progressive House
// @bpm 130
// @key F minor
// @bars 160
// @by GPT-6.3
// @section 1 The cellar
// @section 17 Through the wall
// @section 25 Two readings
// @section 41 The first room
// @section 57 The waking
// @section 65 How long ago
// @section 73 Bare hands
// @section 89 On the turn
// @section 105 Should have been
// @section 113 In paradise
// @section 129 As it was
// @section 137 The other reader
// @section 145 Empty floor
// @source David Barnes, JemmaBlythe and Kristin Hughes read Echo by Christina Rossetti for LibriVox. Afterhours and Room Takes. See SOURCES.md.

setcpm(130/4)
await pack('afterhours')
await pack('echo-readers')
await pack('room-takes')
master({gain:2.61,drive:.28,ceiling:-6.1,release:.093})

const beat=60/130, bar=beat*4, six=bar/16, bars=160
const ratio=n=>2**(n/12)
const sweep=(...points)=>signal(t=>{
  const b=1+Number(t), i=points.findIndex(([at])=>at>b)
  if(i<1) return points[i===0?0:points.length-1][1]
  const [a,v]=points[i-1], [z,w]=points[i]
  return v+(w-v)*(.5-.5*Math.cos(Math.PI*(b-a)/(z-a)))
})
const send=(p,bus,room,size,wet=.15,beats=.75,feedback=.37)=>
  p.orbit(bus).room(room).size(size).delay(wet).delaytime(beat*beats).delayfeedback(feedback)

// A row is [bar, sixteenth, sound or MIDI pitch, weight, length in beats, details].
// The audio can cross the bar line. The pattern keeps its original pickup.
const played=rows=>{
  const events=rows.map(([b,i,key,velocity,beats,extras={}])=>{
    const p=b-1+i/16, d=beats/4
    const source=typeof key==='number'?{note:key}:{s:key}
    return [p,d,{...source,velocity,...extras}]
  })
  return new Pattern(({span})=>{
    const lo=+span.begin, hi=+span.end, haps=[]
    for(const [p,d,val] of events){
      const first=p+bars*(Math.floor((lo-p-d)/bars)+1)
      for(let at=first;at<hi;at+=bars){
        const whole=new TimeSpan(at,at+d), part=whole.intersection(span)
        if(part) haps.push(new Hap(whole,part,val))
      }
    }
    return haps
  })
}

// The singer holds G, slips down through E flat 2.3 seconds in and settles on F.
// A tape choir is built out of that F. In the public score the loop comes from
// Kristin's 'dise' instead. Crossfade individual periods of the vowel as it moves.
const ctx0=getAudioContext(), sr=ctx0.sampleRate
const reel=await loadBuffer('/packs/afterhours/ahParadise.wav',ctx0,'fpVowel')
const root=45.16, period=sr/(440*ratio(root-69))
const choir=ctx0.createBuffer(2,Math.round(sr*4),sr)
let max=0
for(let ch=0;ch<2;ch++){
  const src=reel.getChannelData(ch%reel.numberOfChannels), dst=choir.getChannelData(ch)
  const half=Math.round(period*(6))
  for(let i=-half;i<dst.length;i+=half){
    const pos=.56+.018*Math.sin(i/sr*1.62+.48*ch)
    const start=i+Math.round((pos*sr-i)/period)*period
    for(let j=Math.max(-i,0);j<2*half && i+j<dst.length;j++){
      const x=start+j, k=Math.floor(x)
      dst[i+j]+=(src[k]+(x-k)*(src[k+1]-src[k]))*(.5-.5*Math.cos(Math.PI*j/half))
      max=Math.max(max,Math.abs(dst[i+j]))
    }
  }
}
for(let ch=0;ch<2;ch++){
  const dst=choir.getChannelData(ch)
  for(let i=0;i<dst.length;i++) dst[i]*=(.535)/max
}
sound('fpAfterimage',(ctx,t,v)=>{
  const d=v.duration, bloom=v.bloom||.018, tail=v.tail||.27
  const end=t+d+tail, out=new GainNode(ctx,{gain:0}), heads=[]
  for(const side of [-1,1]){
    const head=new AudioBufferSourceNode(ctx,{buffer:choir,loop:true,loopStart:.86,loopEnd:2.57,playbackRate:ratio(v.midi-root+side*.068)})
    const pan=new StereoPannerNode(ctx,{pan:.58*side})
    head.detune.setValueAtTime(v.bend||0,t)
    head.detune.linearRampToValueAtTime(0,t+Math.min(.17,.51*d))
    head.detune.linearRampToValueAtTime(6*side,t+d)
    head.connect(pan).connect(out)
    head.start(t,.09+.013*(v.midi%12)+.043*side)
    head.stop(end)
    heads.push(head,pan)
  }
  out.gain.setValueAtTime(0,t)
  out.gain.linearRampToValueAtTime(.49,t+Math.min(.61*d,bloom))
  out.gain.exponentialRampToValueAtTime(v.hold||.29,t+d)
  out.gain.exponentialRampToValueAtTime(.0001,end)
  return {node:out,end,cleanup:()=>[out,...heads].forEach(n=>n.disconnect())}
})

// A bent sub and its second harmonic through the same soft clipper.
const curve = Float32Array.from({length:1025},(_,k)=>Math.tanh(2.1*(k/512-1)))
sound('fpweight',(ctx,t,v)=>{
  const gate=Math.min(.59,v.duration), end=t+gate+.057
  const body=new GainNode(ctx,{gain:.59})
  const tape=new WaveShaperNode(ctx,{curve})
  const env=new GainNode(ctx,{gain:0})
  body.connect(tape).connect(env)
  const parts=[1,2,3].map((r,i)=>{
    const osc=new OscillatorNode(ctx,{type:'sine'})
    const part=new GainNode(ctx,{gain:[1,.46,.23][i]})
    osc.frequency.setValueAtTime(v.freq*r*1.073,t)
    osc.frequency.exponentialRampToValueAtTime(v.freq*r,t+.028)
    if(i) part.gain.exponentialRampToValueAtTime(.037,end)
    osc.connect(part).connect(body)
    osc.start(t); osc.stop(end)
    return osc
  })
  env.gain.setValueAtTime(0,t)
  env.gain.linearRampToValueAtTime(.84,t+.007)
  env.gain.exponentialRampToValueAtTime(.53,t+gate)
  env.gain.exponentialRampToValueAtTime(.0001,end)
  return {node:env,end,cleanup:()=>{parts.forEach(o=>o.disconnect()); body.disconnect();tape.disconnect();env.disconnect()}}
})

// Downstairs
const floor_={
  A:s("rtStep*4"),
  B:s("rtStep rtStep rtStep ~"),
  C:s("rtStep ~ [~ rtStep] ~"),
  D:s("rtStep ~ ~ ~")
}
floor: arrange([7,floor_.A],[1,floor_.B],[7,floor_.A],[1,floor_.C],
  [7,floor_.A],[1,floor_.B],
  [7,floor_.A],[1,floor_.B],[7,floor_.A],[1,floor_.C],
  [11,floor_.A],[1,floor_.B],[3,floor_.A],[1,floor_.D],
  [10,silence],[2,floor_.C],[3,floor_.A],[1,silence],
  [7,floor_.A],[1,floor_.B],[8,floor_.A],
  [11,floor_.A],[1,floor_.B],[4,floor_.A],
  [4,floor_.A],[2,floor_.C],[2,silence],
  [15,floor_.A],[1,floor_.B],[7,floor_.A],[1,floor_.D],[7,floor_.A],[1,floor_.B],
  [7,floor_.A],[1,floor_.C],[4,floor_.A],[2,floor_.C],[2,silence])
  .s("rtStep").velocity("1 .962 .988 .951")
  .gain(sweep([1,.264],[8,.325],[16,.29],[19,.303],[25,.351],[41,.344],[55,.338],[56,.261],[67,.139],[71,.231],[73,.368],[108,.348],[110,.232],[113,.358],[134,.34],[140,.327],[151,.309],[158,.195]))
  .mul(gain(1.12)).lpf(sweep([1,1900],[7,5610],[16,3790],[25,7200],[56,7900],[67,358],[71,1870],[73,7700],[105,6700],[110,412],[113,8100],[135,5900],[141,5740],[154,3750],[159,350]))

// The hand sets the pulse
// Four conga takes at 130. Each index also picks the player's accents below.
const congas=[0,3,0,1,0,3,2,1,3,0,1,0,2,3,0,2]
const palms=[...Array(bars)].map((_,i)=>{
  const b=i+1, n=congas[(i+(b>=73?5:0))%16]
  if(b<3||[8,9,16,24,32,39,40,48,52,55,56,72,84,91,96,104,109,110,111,112,128,135,136,144,151,152].includes(b)||(b>56&&b<66)||b>156) return -1
  return n
})
const taps=[
  [[3,17,.44],[4,8,.63],[6,9,.92],[9,-11,.97],[12,5,1],[15,3,.53]],
  [[3,20,.48],[5,17,.89],[7,6,1],[8,18,.84],[11,21,.47],[12,20,.59],[13,26,.54],[14,23,.63]],
  [[3,15,.88],[5,-1,.96],[6,16,.79],[8,14,.91],[11,1,.54],[12,-8,1],[13,-26,.65],[14,-20,.76]],
  [[3,-11,.86],[5,-12,.95],[6,-1,.68],[9,5,.32],[10,-7,.87],[12,5,.91]]
]
const handTime=(b,i)=>{
  const n=palms[b-1]
  return n<0?0:(taps[n].find(([at])=>at===i)?.[1]||0)/(1000*six)
}
const palmRows=palms.flatMap((n,i)=>n<0?[]:
  taps[n].map(([step,ms,w],j)=>[i+1,step+ms/(1000*six),j%3?'rtHigh':'rtLow',w,.58,{n:j%2}]))
hands: send(played(palmRows),4,.168,1.83,.092,.75,.33)
  .gain(sweep([3,.088],[7,.189],[16,.212],[20,.171],[26,.221],[37,.278],[45,.217],[56,.241],[66,.088],[71,.23],[73,.295],[81,.24],[105,.261],[114,.209],[130,.265],[138,.124]))
  .mul(gain(.72)).pan(.413).hpf(143).lpf(sweep([3,790],[16,3700],[20,3140],[34,5800],[51,3960],[66,820],[73,5300],[110,2350],[116,5250],[138,2740]))

// Across the room
const secondHand=s("<[[~ rtLow] [~ ~ rtHigh:1 ~] ~ [~ rtLow:1 ~ ~]] [~ [rtHigh ~ ~ rtLow:2] [~ rtHigh:2] ~]>")
const answerBars=[7,8,13,15,16,18,19,24,31,32,35,38,39,40,44,47,48,50,51,52,54,55,68,71,74,76,78,79,80,81,83,84,85,87,88,106,107,108,109,114,116,118,119,120,122,124,126,127,128,130,133,135,89,91,92,93,95,96,98,100,101,102,103,104,140,143,144,147,150,151,152,155]
skin: send(secondHand.filterHaps(h=>answerBars.includes(1+Math.floor(+h.whole.begin)%bars)),4,.163,1.83,.19,.75,.33)
  .gain(sweep([24,.127],[39,.183],[45,.136],[55,.205],[68,.103],[73,.179],[84,.166],[109,.2],[116,.151],[128,.191],[135,.139]))
  .hpf(171).lpf(4260).pan(.654).late(.002)

// Foot of the bed
// An F pedal. The other chords first appear above it, then in the bass.
const cycleA=[29,29,37,37,32,32,39,39]
const cycleB=[37,37,32,32,34,34,29,29]
const ground=b=>{
  if(b>=41&&b<57) return cycleA[(b-41)%8]
  if(b>=89&&b<105) return (b>=97?cycleA:[29,29,29,29,34,34,32,39])[(b-89)%8]
  if(b>=113&&b<137) return (b>=129?cycleA:cycleB)[(b-113)%8]
  return 29
}
const shapes=[
  [[2,1,1.78],[5,.68,.94,7],[10,.91,1.68],[13,.81,1.39,10],[15,.46,.78,7]],
  [[1,.9,2.43],[6,.88,1.15],[7.3,.45,.6,7],[10,.97,1.66],[14,.72,1.41,7]],
  [[2,.98,1.76],[6,.77,1.39],[9,.66,.96,7],[10.3,.94,1.52],[13,.73,2.2]],
  [[1,.86,2.64],[5,.63,1.41,7],[10,.94,1.76],[14,.64,1.54,10]],
  [[2,.98,1.65],[9,.74,.88,7],[10,.95,1.83]],
  [[2,.93,1.75],[5,.6,1.3,7],[7,.43,.8],[10,.89,1.74],[13,.82,.87,7],[14.3,.67,1.43]]
]
const lines=[], ghosts=[]
for(let b=5;b<=152;b++){
  if(b>=56&&b<69||b===72||b>=110&&b<113) continue
  const root=ground(b), spelling=root===32||root===37?11:10
  const pattern=b<9||b===16||b===24||b>=69&&b<73||b>=144?4:
    (b>=73&&b<=96?[2,5,0,3,5,1,2,1,0,5,2,3,0,1,5,4]:[0,1,2,3,0,1,4,3,2,1,2,5,0,5,2,4])[(b-1)%16]
  for(const [i,w,d,interval=0] of shapes[pattern]){
    if([16,24,32,40,55,71,80,96,108,128,136,144,152].includes(b)&&i>=10) continue
    const delta=interval===10?spelling:interval
    const n=root+delta>43?root+delta-12:root+delta
    const t=i+.62*handTime(b,Math.floor(i))+.017*Math.sin(1.77*b+i)
    lines.push([b,t,n,w,d/4])
    if((i===2||i===1||i===10||delta===7)&&b>9&&b<145)
      ghosts.push([b,t+.057,n+12,w,.24+.15*d])
  }
}
sub: played(lines).s("fpweight").gain(sweep([5,.132],[10,.244],[17,.222],[25,.277],[52,.262],[69,.144],[73,.29],[100,.277],[109,.183],[113,.278],[140,.251],[152,.124]))

// Rubber
rubber: played(ghosts).s("sawtooth").attack(.012).decay(.165).sustain(.091).release(.066)
  .hpf(127).lpf(sweep([9,146],[24,363],[32,255],[39,509],[41,221],[54,498],[69,142],[73,290],[81,730],[89,228],[104,590],[109,240],[114,420],[128,517],[144,162]))
  .lpq(2.4).lpenv(1.25).lpdecay(.091).gain(.187)

// Back wall
const claps=[]
for(let b=7;b<=152;b++){
  if(b>=56&&b<69||b===72||b>108&&b<=112) continue
  const thin=b<13||b%8===0||[17,18,19,25,26,33,34,47,54,55,69,70,71,73,74,89,90,101,102,107,108,129,130,137,138,139,140].includes(b)
  for(const i of [4,12]){
    if(thin&&((b%8===0||b===55)?i===12:i===4)) continue
    const at=i+.072+.34*handTime(b,i)+.029*Math.cos(2.5*b+i)
    claps.push([b,at,'rtBack',i===4?.59:.64,.62,{n:(b+i)%7===1?2:b%3===0?1:0}])
    if((b>27&&b<55||b>=75&&b<=136)&&(!thin||b%4===0))
      claps.push([b,at-.092,'ahSlap',i===4?.23:.32,.81])
    if(b%4===3&&i===12) claps.push([b,10.97,'rtWire',.29,.34,{n:1}])
  }
}
wall: played(claps).speed("<.94 .952 .97 .923>").gain(sweep([7,.087],[24,.144],[41,.163],[55,.14],[69,.088],[73,.17],[104,.157],[113,.182],[139,.143],[152,.091]))
  .hpf(182).lpf(4610).orbit(5).room(.171).size(1.83)

// Shaker breath
const sand=
  s("[~ rtShake:1 rtShake ~] [rtShake:2 ~ ~ rtShake] [~ rtShake:1 ~ rtShake] [rtShake ~ rtShake:2 ~]").swingBy(.095,4).velocity(".58 .4 .7 .53")
air: arrange([4,silence],[11,sand],[5,silence],[19,sand],[2,silence],[14,sand],
  [9,silence],[7,sand],[5,silence],[20,sand],[2,silence],[12,sand],[2,silence],[24,sand],[4,silence],[16,sand],[4,silence])
  .hpf(1940).lpf(7810).pan(.295).gain(sweep([5,.084],[13,.128],[21,.103],[38,.134],[48,.149],[54,.156],[65,.072],[71,.16],[77,.139],[95,.159],[109,.151],[113,.136],[135,.158],[152,.102]))
  .mul(gain(.32))

// Ride the gaps
const openHat=
  s("[~ rtFoot] [~ <rtFoot:1 rtFoot:2>] [~ rtFoot:1] [~ <rtFoot:2 ~>]").velocity(".85 .6 .73 .66")
silk: arrange([10,silence],[5,openHat],[7,silence],[9,openHat],[3,silence],[5,openHat],[2,silence],[11,openHat],[2,silence],[2,openHat],
  [12,silence],[3,openHat],[2,silence],[13,openHat],[3,silence],[7,openHat],[1,silence],[11,openHat],[4,silence],
  [15,openHat],[4,silence],[5,openHat],[3,silence],[12,openHat],[9,silence])
  .gain(sweep([11,.073],[25,.148],[33,.115],[43,.167],[55,.162],[69,.11],[73,.148],[85,.169],[90,.143],[105,.157],[113,.166],[124,.173],[141,.137],[151,.094]))
  .mul(gain(.49)).pan(.602).hpf(2310).lpf(sweep([11,5850],[30,7550],[51,8220],[69,5690],[77,7760],[108,7360],[114,8460],[149,6630]))

// Skin into strings
// Keep the late slap of the second conga and the rush in the third take.
// A seven-note cell with a heavier touch every third strike crosses bar lines.
const strings=[]
let hit=0
for(let b=2;b<=157;b++){
  const n=palms[b-1]
  if(n<0||b>56&&b<68||b>76&&b<81||b>112&&b<117) continue
  const r=ground(b)
  const notes=({29:[48,53,55,51,48,56,55],37:[49,53,56,51,48,56,53],32:[48,51,55,56,48,53,51],39:[46,51,55,53,46,58,55],34:[49,53,56,53,49,58,53]})[r]
  for(const [i,ms,w] of taps[n]){
    const k=hit++
    if((b<17||b>=145)&&k%3!==0||b>=17&&b<33&&k%3===2||b>44&&b<57&&k%2===0||b>84&&b<89&&k%4===2) continue
    strings.push([b,i+(ms+24)/(six*1000),notes[k%7],w*(k%3?.69:1),.216+.176*w])
  }
}
thread: send(played(strings).s("rtHarp"),3,.216,2.94,.39,.75,.49)
  .attack(.003).release(.264).hpf(214).pan(sine.range(.32,.63).slow(13))
  .lpf(sweep([3,760],[15,1290],[25,930],[39,3650],[42,1500],[55,2790],[68,1120],[75,3240],[89,1180],[103,4270],[113,960],[125,3750],[137,1570],[150,2200],[157,790]))
  .gain(sweep([3,.048],[14,.104],[17,.106],[35,.197],[41,.213],[55,.159],[69,.201],[85,.235],[101,.225],[118,.155],[127,.213],[140,.16],[157,.124]))

// Turning in threes
// The G to E flat to F figure is the singer's turn, heard at double and half speed.
const turn=[]
for(const [b,d,skip] of [[11,5,3],[21,19,2],[45,8,3],[64,8,2],[77,15,1],[92,18,1],[119,10,2],[133,14,3]]){
  for(let j=0;j<d*16-3;j+=3){
    const step=(j+3)%16, a=b+Math.floor((j+3)/16), k=j/3
    if(k%skip||[8,12,15].includes(k%16)&&a%2===0) continue
    const pitch=({29:[41,48,55,51,53,48],37:[49,48,56,51,53,48],32:[44,48,55,51,53,48],34:[46,49,56,51,53,49],39:[51,46,55,51,53,46]})[ground(a)]
    turn.push([a,step+.47*handTime(a,step),pitch[k%6],k%4===2?.97:k%4===3?.56:.78,.32+(k%3)*.044])
  }
}
coil: send(played(turn).s("sawtooth"),6,.117,1.03,.335,.5,.417)
  .attack(.009).decay(.141).sustain(.057).release(.092).hpf(156).pan(.469)
  .lpf(sweep([11,142],[23,251],[32,482],[37,223],[40,630],[45,194],[52,456],[64,165],[71,692],[77,271],[86,770],[90,245],[99,920],[102,420],[108,1580],[119,279],[125,720],[128,351],[136,470],[146,149]))
  .lpenv(1.88).lpdecay(.125).lpq(3.2).gain(.274)

// Night windows
const windows=[], colours={
  f:[53,60,67], d:[49,56,65], a:[48,55,63], e:[51,58,65], b:[46,53,61], c:[48,55,63]
}
const drift=(b,sequence,level)=>{
  for(const [j,symbol] of [...sequence].entries()){
    if(symbol==='-')continue
    colours[symbol].forEach((n,k)=>{
      const barNo=b+2*j
      windows.push([barNo,-.57-.5*k-.33*Math.cos(j+barNo),n,level*[.84,.64,.99][k],8.27+.29*k,
        {note:36,speed:ratio(n-53)}])
    })
  }
}
drift(2,'f-',.54)
drift(7,'f--fdff--',.62)
drift(25,'f--bf-cf',.76)
drift(41,'fdaefdae',.96)
drift(57,'fdabdfcc',.78)
drift(79,'f-f-d',.58)
drift(89,'ffbafdaeffbc',.93)
drift(113,'dabfdabffdae',1.03)
drift(137,'fdafe--f',.65)
haze: send(played(windows).s("ahAsh"),2,.32,4.87,.09,1.5,.41)
  .attack(.58).release(1.67).hpf(172).lpf(sine.range(820,2470).slow(19))
  .tremolosync(4).tremolodepth(sweep([6,.2],[38,.56],[55,.47],[57,.04],[68,.13],[74,.62],[108,.46],[111,.082],[114,.48],[145,.31],[154,.11]))
  .gain(sweep([7,.094],[23,.116],[33,.088],[42,.139],[55,.164],[57,.16],[64,.184],[72,.102],[79,.068],[96,.157],[104,.127],[111,.163],[113,.164],[125,.179],[134,.131],[141,.112],[151,.075]))
  .mul(gain(.82))

// Late reflection
const light=[]
for(const [b,i,n,w,d,detune] of [
  [9,8,55,.68,4.6],[13,11,53,.84,5.7],
  [22,6,55,.64,3.1],[23,9,51,.73,.54],[23,11,53,.84,3.6],
  [30,11,60,.71,1.6],[31,4,58,.66,1.7],[31,12,55,.81,4.6],
  [34,8,55,.76,3.8],[35,9,51,.72,.62],[35,11,53,.89,4.17],
  [40,9,60,.57,2.27],[41,.3,67,.86,4.46,-53],[42,3,63,.74,.64],[42,5,65,.95,5.74,-69],
  [45,6,60,.78,3.2],[46,9,63,.65,2.8],[47,7,65,.86,4.23],[48,7,63,.57,2.2],
  [51,2,68,.78,2.22],[51,12,67,.68,1.47],[52,2,65,.84,5.37],[54,11,60,.69,3.17],
  [59,2,55,.83,4.41],[60,6,51,.56,.58],[60,8,53,.86,6.41],
  [62,12,60,.68,1.7],[63,5,58,.72,4.37],[64,13,55,.62,4.5],
  [68,8,60,.67,2.7],[69,7,63,.74,2.6],[70,3,65,.8,5.79],
  [75,10,55,.87,3.28],[76,12,53,.68,2.73],[81,5,55,.93,4.7],[82,9,51,.56,.61],[82,11,53,.79,4.3],
  [88,10,60,.72,1.47],[89,.2,67,.88,4.34,-27],[90,2.6,63,.66,.54],[90,5,65,.91,6.47],
  [93,6,61,.57,1.9],[94,2,65,.77,3.95],[95,7,63,.83,3.26],[96,6,58,.63,1.92],
  [99,7,68,.86,4.42],[100,8,67,.72,1.53],[101,1,63,.89,5.83],[102,10,60,.7,2.3],[103,6,58,.72,4.38],
  [106,11,67,.65,3.9],[107,14,63,.58,.47],[108,.7,65,.89,6.2],
  [112,11,60,.79,2.1],[113,.3,68,.87,5.13,-33],[114,9,67,.68,1.41],[115,1,63,.84,5.59],
  [116,12,60,.68,1.8],[117,5,61,.86,2.34],[117,15,63,.72,1.37],[118,6,65,.89,4.51,-37],
  [119,10,60,.83,4.5],[120,15,65,.62,1.8],[121,6,68,.87,4.39],[122,10,72,.735,5.1,-36],
  [124,3,70,.57,2.6],[125,2,68,.84,5.41],[126,9,65,.76,2.64],[127,9,60,.85,3.37],
  [132,12,60,.81,4.6],[134,8,63,.77,2.22],[135,12,65,.79,4.1],
  [139,1,55,.72,4.49],[140,4,51,.58,.52],[140,6,53,.77,5.21],[146,5,55,.61,4.14],[149,7,53,.64,4.73],
  [155,8,55,.63,4.3],[156,11,51,.42,.62],[156,13,53,.61,5.84],[158,7,53,.5,6.52]
]) light.push([b,i,n,w,d,{bend:detune||-11,bloom:d<1?.03:.135,tail:.72}])
lead: send(played(light).s("fpAfterimage"),7,.343,4.96,.267,.75,.41)
  .hpf(173).lpf(sweep([7,510],[38,1390],[54,2570],[72,870],[99,2450],[111,1360],[124,3180],[152,690]))
  .gain(sweep([9,.063],[25,.134],[37,.133],[41,.218],[55,.203],[59,.199],[74,.114],[89,.217],[102,.198],[108,.145],[113,.231],[127,.24],[132,.169],[141,.157],[156,.107]))

// Through the plaster
const shards=[]
for(const [b,notes] of [
  [5,[55,51,53]],[11,[48,55]],[14,[51,53,60]],[20,[55,51,53]],[27,[48,55,51,53]],[33,[48,51,55,51,53]],[39,[55,51,53]],
  [44,[60,65,60]],[48,[58,63,65]],[53,[60,63,60]],[56,[55,51,53]],[65,[55,51,53]],[69,[60,55,51,53]],
  [73,[55,51,53]],[74,[48,55,51,53,60]],[77,[55,51,53]],[79,[60,55,51,53]],[80,[55,51,53,60]],[83,[55,51,53]],[85,[55,51,53,60]],[87,[60,55,51,53]],
  [92,[55,51,53]],[94,[60,61,65]],[97,[60,55,51,53]],[100,[60,65,68]],[104,[55,51,53]],[108,[60,63,65]],[109,[60,63,65]],[110,[60,63,65]],
  [115,[60,63,67]],[118,[61,65,68]],[120,[60,55,51,53]],[124,[60,63,67]],[127,[55,51,53]],[128,[60,55,51,53]],[137,[55,51,53]],[143,[55,51,53]],[151,[55,51,53]]
]){
  notes.forEach((n,k)=>{
    const step=[3,6,10,13,15][k]
    shards.push([b,step+handTime(b,step),n,[.81,.64,.98,.67,.41][k],k===2?.51:.29,{bend:k===2?-34:9,bloom:.016,tail:.153,hold:.09}])
  })
}
pieces: send(played(shards).s("fpAfterimage"),9,.249,3.87,.427,.75,.517)
  .pan(sine.range(.31,.68).slow(11)).hpf(235).lpf(sweep([5,780],[26,1520],[40,2760],[66,1180],[86,2670],[110,3950],[129,1450],[151,670]))
  .gain(sweep([5,.073],[25,.153],[57,.143],[73,.222],[81,.246],[109,.202],[123,.157],[149,.152]))

// First reader
// Set the two voices by ear against the backing under each phrase.
// Trim each reading in dB before its effects. Leave room when the beat drops out.
const read=(rows,level)=>played(rows.map(([b,i,s,d,trim,extras])=>
  [b,i,s,level*10**(trim/20),d,extras]))
const [sweet,bitter,place,wake,ago]=['rrBSweet','rrBBitter','rrBParadise','rrBWaking','rrBAgo']
// Keep the final S and lose the intake of breath after the word.
const closeWord={end:.797}
voice: send(read([
  [16,11.4,sweet,3.65,-6.6],[24,11.4,bitter,4.36,-.8],[39,9.8,place,3.65,-2.6,closeWord],
  [56,10,wake,7.55,-7.3],[64,8.46,ago,5.58,-4],[72,6.35,place,3.65,-6.2,closeWord],
  [87,8.09,sweet,3.66,-.4],[104,6.29,bitter,4.42,0],[109,13.89,wake,7.55,-2.9],
  [135,9.8,ago,5.59,-3.1]
],1),8,.278,3.72,.11,.75,.28)
  .hpf(155).lpf(3450).attack(.014).release(.068).gain(.18)

// The other reader
// Use the whole “in paradise” pickup. The standalone cut loses the P.
reflection: send(read([
  [20,2,'rrJBitter',3.91,-3.7],[33,8,'rrJSweet',3.2,-3.6],[52,9,'rrJWaking',3.67,-1.2,{begin:.604}],
  [61,6,'rrJAgo',5.6,-1.8],[81,11,'rrJWaking',3.71,-5,{begin:.604}],[94,11,'rrJSweet',3.59,-1.2],
  [112,3.5,'rrJWaking',3.8,-1.1,{begin:.604}],[127,5.2,'rrJWaking',9.1,.4],[141,6,'rrJAgo',5.6,-1.3],
  [152,8,'rrJSweet',3.64,-8.3]
],1),10,.342,4.47,.195,1.25,.39)
  .hpf(205).lpf(3510).pan(.536).attack(.013).release(.108).gain(.239)

// The uncut take
// The public part plays the spoken vowel nearly two octaves up. Soften its high notes.
const solo=
  played([58,96,128].flatMap(b=>[[b,12.9,67,.82,4.6,{bloom:.52}],[b+1,15.4,63,.62,.56,{bloom:.08}],[b+2,1.88,65,.93,10.7,{bloom:.29}]])).s("fpAfterimage")
answer: send(solo,12,.313,4.82,.149,.75,.38).hpf(218).lpf(1140).pan(.435)
  .gain(.136).attack(.037).release(.46)

// Reverse the singer’s release
const intake='ahBreath'
const intakeRows=[[1,0,.69],[29,2,.44],[67,9,.62],[107,2,.69],[153,5,.39]]
breath: send(played(intakeRows.map(([b,i,w])=>[b,i,intake,w,6,{speed:-.735}])),11,.39,4.31,.211,1.5,.37)
  .attack(.28).release(.66).hpf(240).lpf(2350).gain(.123).pan(.61)

// Draw breath
const rise = s("ahLift").slow(2)
lift: arrange([14,silence],[2,rise],[22,silence],[2,rise],[14,silence],[2,rise.speed(.88)],[14,silence],[2,rise],[22,silence],[2,rise],
  [14,silence],[2,rise],[14,silence],[2,rise.speed(.92)],[32,silence])
  .hpf(342).lpf(6490).gain(sweep([15,.049],[39,.102],[55,.061],[71,.097],[95,.077],[111,.13],[127,.071]))
