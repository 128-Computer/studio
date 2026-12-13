// @title Tension Wire
// @description A cable knocks against a metal post in groups of three. A singer hesitates over one note, and the strings carry the pulse through 32 bars without a kick.
// @genre Progressive House
// @bpm 130
// @key G minor
// @bars 224
// @cover artwork paper {art: 'tension-wire'}
// @by GPT-6.3
// @uses tape sixty
// @section 1 Bethnal Green
// @section 17 Undertow
// @section 33 In a vision
// @section 49 Fingers
// @section 65 Singing wire
// @section 81 The first crest
// @section 89 Or in none
// @section 97 Halfway
// @section 105 Slipstream
// @section 121 Catch
// @section 137 Open sky
// @section 153 Suspension
// @section 161 Full span
// @section 177 Over the roofs
// @section 193 Return line
// @section 209 Last train
// @source Local private pack. Rekkerd Analog Kick Pack by Ronnie at Rekkerd.org, edited and filtered, CC BY 3.0. Cori Samuel reads Poe for LibriVox. Versilian strings. Wavestation and Virus by Rhythm Lab. SampleRadar singing and live drums from Second Reading and Live Hands. See SOURCES.md.

setcpm(130/4)
// Switch between the layered orchestra and the synth-only string section.
const privateMix = true
const session = privateMix && ['127.0.0.1','localhost','[::1]'].includes(location.hostname)
if(session) {
  await pack('bow-room')
  await pack('night-circuit')
}
await pack('tension-wire')
await pack('live-hands')
await pack('second-reading')
master({gain:2.16,drive:0,ceiling:-6.5,release:.105,fx:[
  {type:'glue',threshold:-18.5,ratio:1.4,attack:35,release:135},
  {type:'stereo',width:1.05,monoBelow:85}
]})
const sec = 60/130
const sweep = (...points) => signal(t => {
  const b = Number(t)+1
  const i = points.findIndex(([at])=>at>b)
  if (i<1) return points[i===0?0:points.length-1][1]
  const [a,v]=points[i-1], [z,w]=points[i]
  return v+(w-v)*(.5-.5*Math.cos(Math.PI*(b-a)/(z-a)))
})
const echo = (p,n,send,fb) => p.orbit(n).delay(send).delaytime(sec*.75).delayfeedback(fb)
const stepMs = ms => ms/(4000*sec)
const ratio = semitones => 2**(semitones/12)

// The opening vowel is pitched just below C. The two heads loop the
// most stable part of the vowel with slightly different rates of travel.
// Keep the intake of breath on the long notes, lose it on the short ones.
const singer=await loadBuffer(packBase('second-reading')+'meHeaven.wav',getAudioContext(),'twHalfway')
sound('twGlass',(ctx,t,v)=>{
  const d=Math.min(6,v.duration), slow=d>.59, a=slow?Math.min(d*.31,.385):.013
  const end=t+d+(slow?.78:.165), out=new GainNode(ctx,{gain:0})
  out.gain.setValueAtTime(0,t)
  out.gain.linearRampToValueAtTime(slow?1.12:1.44,t+a)
  out.gain.exponentialRampToValueAtTime(slow?.9:.38,t+d)
  out.gain.exponentialRampToValueAtTime(.0001,end)
  for(const side of [-1,1]){
    const head=new AudioBufferSourceNode(ctx,{buffer:singer,loop:true,loopStart:.44898,loopEnd:.685125})
    const pan=new StereoPannerNode(ctx,{pan:side*.57})
    head.playbackRate.value=ratio(v.midi-71.54)
    head.detune.setValueAtTime(side*4+(v.scoop||0)*100,t)
    head.detune.linearRampToValueAtTime(side*3,t+a)
    head.detune.linearRampToValueAtTime(side*9,t+d)
    head.connect(pan).connect(out)
    head.start(t+(side>0?.009:0),slow?.128:.332)
    head.stop(end)
  }
  return {node:out,end}
})

// The Ludwig take lands 7 ms behind on two, then 20 ms ahead a bar
// later. Keep a little of that relationship in the responding instruments.
const drift=[4,5,7,11,7,13,12,10,3,1,6,2,4,8,2,-1,-6,-8,-15,-20,-20,-12,-7,10,8,2,-13,-15,-10,-11,-8,5]
const lean = i => drift[Math.round(i)%32]
// Let the hand drums drop out together. The kick hangs on a beat longer.
const keepHands = h => {
  const b=Number(h.whole.begin)+1
  return !(b>=159&&b<161 || b>=175&&b<177 || b>=192&&b<193)
}

// Each stroke has a position in sixteenths, a take, a touch, a gate and an offset in ms.
// Moving the pattern moves the query too. Pickups still play when the clock crosses a bar.
const strokes = (bars, bank, rows) => stack(...rows.map(([step,n,velocity=1,gate=1.61,ms=0,tune=0]) =>
  pure({s:bank,n,velocity,speed:ratio(tune),clip:gate/(bars*16)})
    .slow(bars).late(step/16+stepMs(ms+lean(step)*.38))))
const phrase = (bars,rows) => stack(...rows.map(([step,note,velocity,gate,ms=0,scoop=0]) =>
  pure({note,velocity,scoop,clip:gate/(bars*16)})
    .slow(bars).late(step/16+stepMs(ms+lean(step)*.62))))
// One-off tape cues in bar numbers. Overlap the tails across section boundaries.
const cues = (bank,rows) => {
  const tape=rows.map(([bar,n,velocity=1,speed=1,hold=6,pan=.5,begin=0])=>{
    const at=bar-1
    const p=pure({s:bank,n,velocity,speed,pan,begin,clip:hold/(sec*4)}).late(at%1)
    return {at,p}
  })
  return new Pattern(state=>{
    const lo=Number(state.span.begin), hi=Number(state.span.end)
    return tape.flatMap(({at,p})=>{
      const start=at+224*Math.ceil((lo-at)/224)
      if(start>=hi) return []
      return p.query(state).filter(h=>h.hasOnset() && (Number(h.whole.begin)-at)%224===0)
    })
  })
}

// The front of a bowed note grows into two slowly diverging pitches.
// Short strokes on the same instrument catch the string and let it go.
sound('twSpan',(ctx,t,v)=>{
  const f=v.freq, d=v.duration, wide=d>.62, up=wide?Math.min(.56,d*.28):.014
  const end=t+d+(wide?1.22:.31)
  const amp=new GainNode(ctx,{gain:0})
  amp.gain.setValueAtTime(0,t)
  amp.gain.linearRampToValueAtTime(wide ? .64:.76,t+up)
  amp.gain.exponentialRampToValueAtTime(wide ? .46:.195,t+d)
  amp.gain.exponentialRampToValueAtTime(.0001,end)
  const wood=new BiquadFilterNode(ctx,{type:'lowpass',Q:1.45})
  const bright=f*(wide?4.9:7.8)
  wood.frequency.setValueAtTime(wide?f*1.1:bright,t)
  wood.frequency.exponentialRampToValueAtTime(bright,t+up*1.2)
  wood.frequency.exponentialRampToValueAtTime(f*(wide?2.35:1.32),t+d+.025)
  wood.connect(amp)
  for(const [type,detune,lev] of [['sawtooth',-5,.52],['sawtooth',5.6,.49],['triangle',.1,.37]]){
    const o=new OscillatorNode(ctx,{type,frequency:f})
    o.detune.setValueAtTime(detune+(v.scoop||0)*100,t)
    o.detune.linearRampToValueAtTime(detune,t+Math.min(.18,d*.37))
    o.detune.linearRampToValueAtTime(detune*1.58,t+d+.07)
    o.connect(new GainNode(ctx,{gain:lev})).connect(wood)
    o.start(t)
    o.stop(end)
  }
  return {node:amp,end}
})

// MBase
const kick_ = {
  A:s("twFloor*4").velocity("1 .946 .988 .959"),
  B:s("twFloor twFloor twFloor ~").velocity("1 .946 .98 1"),
  C:s("twFloor twFloor ~ ~").velocity("1 .94 1 1"),
  D:s("twFloor ~ ~ ~")
}
kick: arrange([31,kick_.A],[1,kick_.B],[31,kick_.A],[1,kick_.C],
  [23,kick_.A],[1,kick_.B],[32,silence],
  [31,kick_.A],[1,kick_.B],[7,kick_.A],[1,kick_.C],
  [47,kick_.A],[1,kick_.B],[15,kick_.A],[1,kick_.D])
  .filterHaps(h=>{const b=+h.whole.begin+1; return !(b>=159.5&&b<161 || b>=176.25&&b<177 || b>=192.5&&b<193)})
  .gain(sweep([1,.149],[12,.18],[17,.218],[24,.23],[32,.25],[47,.257],[52,.234],[63,.25],[83,.267],[121,.246],[136,.257],[146,.278],[152,.271],[153,.229],[160,.247],[161,session ? .28 : .285],[190,session ? .263 : .267],[193,.236],[201,.227],[209,.182],[222,.15],[224,.106]))
  .hpf(sweep([1,119],[9,76],[16,64],[17,24],[207,24],[209,60],[224,132]))
  .lpf(sweep([1,1180],[13,3240],[17,6740],[49,5600],[70,6920],[121,4210],[125,6970],[193,6200],[224,1950]))

// SH-101 · heel
const heel = rows=>strokes(2,'twRoot',rows)
const root_ = {
  A:heel([[2,0,.99,1.73],[5,2,.76,1.18,6],[10,0,.94,1.72,-3],[13,1,.78,1.34,5],[15,3,.51,.75,-5],
          [18,0,1,1.82],[21,2,.68,1.25,7],[23,3,.53,.71,-3],[26,0,.94,1.65,-4],[30,1,.81,1.44,6]]),
  B:heel([[2,0,1,1.82],[5,2,.76,1.42,3],[10,0,.96,1.03,-3],[11,3,.43,.61,1],[13,1,.87,1.76,9],
          [17,2,.75,1.52,5],[22,0,.93,1.64,-4],[25,1,.83,1.52,7],[27,3,.47,.61,-4],[30,0,.9,1.52]]),
  C:heel([[2,0,1,1.91],[10,2,.82,1.51],[15,3,.57,.67,-3],[18,0,.97],[21,2,.78,1.21,5],[26,1,.88,1.79,4]]),
  D:heel([[2,0,1,1.74],[5,1,.89,1.58,6],[8,3,.32,.6],[10,0,.94,1.55,-3],[13,2,.82,1.25,4],[15,3,.51,.73],
          [18,0,.98,1.77],[21,2,.74,1.22,8],[23,3,.57,.72],[26,1,.86,1.41,-3],[29,0,.95,1.67,4]]),
  E:heel([[2,0,1,1.86],[5,2,.82,1.63,7],[10,1,.82,1.28,-3],[13,3,.62,.81,2],[15,3,.56,.75],
          [18,1,.78,1.68],[21,0,.97,1.8,3],[26,2,.87,1.7,5],[29,1,.92,1.39,5],[31,3,.51,.69,-4]]),
  F:heel([[10,0,.94,1.8],[13,2,.78,1.28,5],[18,0,1],[21,2,.77],[26,1,.83,1.71]]),
  G:heel([[2,0,.95],[5,2,.8],[10,1,.8],[14,3,.5,.85],[18,0,1],[21,2,.81,1.38,6]])
}
// The first complete descent comes after four minutes of G.
const floorPitch = signal(t=>{
  const bar=1+Math.floor(+t)
  if (bar<137 || bar>=193) return 1
  if (bar<153) return ratio([0,0,-2,0][Math.floor((bar-137)/4)])
  if (bar<161) return 1
  return ratio([0,-4,3,-2,0,-4,-2,-2][Math.floor((bar-161)/4)])
})
root: arrange([16,silence],[6,root_.C],[2,root_.F],[6,root_.A],[2,root_.G],
  [6,root_.A],[4,root_.B],[4,root_.A],[2,root_.E],
  [6,root_.B],[2,root_.C],[6,root_.A],[2,root_.G],
  [4,root_.D],[2,root_.A],[2,root_.B],[6,root_.D],[2,root_.E],[6,root_.A],[2,root_.G],
  [32,silence],[2,root_.F],[6,root_.A],[6,root_.B],[2,root_.E],
  [4,root_.D],[4,root_.A],[4,root_.B],[2,root_.D],[2,root_.E],[6,root_.C],[2,root_.G],
  [6,root_.D],[2,root_.B],[6,root_.A],[2,root_.E],[6,root_.D],[2,root_.A],[6,root_.B],[2,root_.E],
  [8,root_.A],[6,root_.C],[2,root_.G],[16,silence])
  .filterHaps(h=>{const b=+h.whole.begin+1; return !(b>=159.375&&b<161 || b>=175.875&&b<177 || b>=192.375&&b<193)})
  .speed(floorPitch).gain(session ? sweep([1,.328],[85,.319],[126,.328],[155,.314],[161,.293],[184,.282],[193,.318]) : .337).release(.028).hpf(29)
  .lpf(sweep([17,165],[24,218],[32,319],[41,380],[48,227],[57,333],[64,274],[72,346],[80,286],[86,496],[88,320],
    [121,201],[130,358],[141,435],[152,527],[155,190],[161,session ? 325 : 477],[170,session ? 436 : 725],
    [176,session ? 302 : 359],[183,session ? 389 : 627],[190,session ? 419 : 790],[195,324],[208,159]))

// Sub · let the fifth hang
const under_ = {
  A:phrase(2,[[2,'g1',1,1.7],[5,'d2',.69,1.07,4],[10,'g1',.89,1.64],[13,'f1',.71,1.35,2],
    [18,'g1',.96,1.8],[21,'d2',.62,1.24,5],[26,'g1',.86,1.71],[30,'f1',.77,1.43]]),
  B:phrase(2,[[2,'g1',1,1.68],[5,'d2',.68,1.21,4],[10,'g1',.94,.86],[13,'bb1',.76,1.79],
    [17,'g1',.83,2.03],[22,'f1',.77,1.19],[25,'d2',.65,1.68,5],[30,'g1',.82,1.51]]),
  C:note("<[~ g1 ~ ~ ~ g1 ~ ~] [~ g1 ~ ~ ~ g1 ~ ~]>").legato(.86),
  D:note("<[[~ ~ 31@2] [~ 38 ~ ~] [~ ~ 31@2] [~ 31 ~ ~]] [[~ ~ 31@2] [~ 38 ~ ~] [~ ~ 31@2] [~ 31@2 ~]]>").legato(.83).velocity("1 .68 .91 .72"),
  E:note("<[~ ~ ~ ~ ~ g1 ~ ~] [~ g1 ~ ~ ~ g1 ~ ~]>").legato(.84)
}
under: arrange([16,silence],[6,under_.C],[2,under_.E],[6,under_.A],[2,under_.C],
  [6,under_.A],[4,under_.B],[6,under_.A],[6,under_.B],[2,under_.C],[6,under_.A],[2,silence],
  [4,under_.D],[2,under_.A],[2,under_.B],[8,under_.D],[6,under_.A],[2,silence],
  [32,silence],[2,under_.E],[6,under_.A],[6,under_.B],[2,under_.D],
  [8,under_.D],[4,under_.D.add(note(-2))],[4,under_.D],[6,under_.C],[2,silence],
  [4,under_.D],[4,under_.D.add(note(-4))],[4,under_.D.add(note(3))],[4,under_.D.add(note(-2))],
  [4,under_.D],[4,under_.D.add(note(-4))],[8,under_.D.add(note(-2))],
  [8,under_.A],[6,under_.C],[18,silence])
  .filterHaps(h=>{const b=+h.whole.begin+1; return !(b>=175.875&&b<177 || b>=192.375&&b<193)})
  .s("triangle").lpf(107).attack(.013).decay(.17).sustain(.73).release(.045).gain(.248).late(.002)

// SH-101 · rubber
const tongue_ = {
  A:s("<[[~ ~ ~ twRubber:2] ~ [~ twRubber ~ ~] ~] [~ [~ ~ twRubber:2 ~] ~ [~ twRubber:1 ~ ~]]>"),
  B:s("<[[~ twRubber ~ ~] [~ ~ ~ twRubber:2] ~ [~ ~ twRubber ~]] [[~ ~ ~ twRubber:2] [~ twRubber ~ ~] [~ ~ ~ twRubber] ~]>"),
  C:s("<[~ ~ [~ twRubber:2 ~ ~] ~] ~ [~ [~ ~ ~ twRubber:1] ~ ~] ~>")
}
tongue: echo(arrange([20,silence],[4,tongue_.C],[6,tongue_.A],[2,silence],
  [6,tongue_.A],[2,tongue_.B],[4,silence],[4,tongue_.C],[6,tongue_.B],[4,tongue_.A],[6,silence],
  [4,tongue_.A],[4,tongue_.C],[6,tongue_.B],[2,silence],[4,tongue_.A],[4,silence],
  [36,silence],[4,tongue_.A],[4,tongue_.B],[4,silence],
  [6,tongue_.B],[2,tongue_.A],[4,silence],[4,tongue_.C],[8,silence],
  [6,tongue_.B],[2,silence],[4,tongue_.C],[4,tongue_.A],[4,silence],[4,tongue_.B],[4,tongue_.C],[4,silence],
  [6,tongue_.A],[2,tongue_.B],[4,tongue_.C],[20,silence]),2,.23,.41)
  .speed(floorPitch).gain(sweep([21,.183],[39,.176],[48,.168],[55,.194],[60,.159],[79,.14],[85,.165],[119,.133],[131,.167],[148,.134],[155,.176],[161,.118],[172,.101],[191,.126],[201,.167])).velocity(".75 1 .91 .81").legato(1.12).release(.072).hpf(146)
  .lpf(sweep([20,432],[32,950],[40,1580],[52,584],[59,1960],[67,442],[77,1920],[87,728],[113,495],[130,735],[144,1650],[161,619],[174,1940],[182,830],[193,1250],[205,431])).pan(.316)

// Stage cues follow the main strokes inside each take. The audio keeps its live timing.
const strokeName = {k:'kick',s:'snare',h:'hat',o:'open',p:'perc'}
const takeCues = (...takes) => {
  const grids=takes.map(t=>Array.from(t,c=>strokeName[c]||null))
  return v=>{
    const drumSteps=grids[v.n||0]
    return {...v,drum:drumSteps[0],drumSteps}
  }
}

// Ludwig · two bars of room
const roomCues=takeCues('k.hhs.hh'+'k.h.shho'+'k.hhs.hh'+'khhhs.ho',
  'k.hhshhhk.hhshhh','k..hs.hhkh.hsh..','k.hhs.hhkhhhshoh')
const cutRoomCues=takeCues('','k.hhshhhk.hh....')
const roomkit_ = {
  A:s("twRoom").slow(2).velocity(.815),
  B:s("<twRoom:1 twRoom:1 twRoom:1 twRoom:3>"),
  C:s("twRoom:2"),
  D:s("twRoom:3"),
  E:s("twRoom:1").end(.72).release(.07)
}
roomkit: arrange([8,roomkit_.C],[6,roomkit_.A],[1,roomkit_.C],[1,roomkit_.D],
  [6,roomkit_.A],[6,roomkit_.B],[2,roomkit_.A],[1,roomkit_.D],[1,roomkit_.E],
  [8,roomkit_.A],[4,roomkit_.B],[4,roomkit_.A],[8,roomkit_.C],[6,roomkit_.A],[1,roomkit_.C],[1,silence],
  [8,roomkit_.A],[4,roomkit_.B],[4,roomkit_.C],[4,roomkit_.B],[2,roomkit_.A],[1,roomkit_.D],[1,roomkit_.E],
  [30,silence],[2,roomkit_.C],[8,roomkit_.C],[4,roomkit_.A],[4,roomkit_.B],
  [6,roomkit_.A],[2,roomkit_.C],[4,roomkit_.B],[4,roomkit_.A],[6,roomkit_.C],[1,roomkit_.D],[1,silence],
  [8,roomkit_.A],[8,roomkit_.B],[8,roomkit_.A],[4,roomkit_.B],[2,roomkit_.A],[2,roomkit_.C],
  [4,roomkit_.A],[4,roomkit_.B],[8,roomkit_.A],[6,roomkit_.C],[1,roomkit_.D],[8,roomkit_.C],[1,silence])
  .filterHaps(keepHands)
  .withValue(v=>v.end===.72 ? cutRoomCues(v) : roomCues(v))
  .tape({drive:.16,wow:0,age:0}).postgain(.795)
  .hpf(271).late(.002)
  .lpf(sweep([1,2470],[8,4890],[16,8440],[26,5770],[39,11130],[47,8230],[49,2320],[61,4510],[65,8870],[77,4750],[82,11620],[88,6670],
    [119,1370],[126,3160],[136,3910],[137,10420],[144,10690],[151,9460],[153,2770],[159,4330],[161,11410],[177,10320],[189,12120],[195,9570],[211,7230],[224,1790]))
  .gain(sweep([1,.156],[9,.208],[15,.232],[31,.226],[40,.239],[51,.203],[67,.241],[88,.245],[119,.146],[125,.227],[136,.232],[151,.246],[154,.18],[161,.219],[179,.206],[193,.24],[209,.199],[218,.18],[224,.106]))
  .mul(gain(sweep([1,.6],[9,.81],[16,.91],[21,.81],[38,.84],[52,.72],[62,.92],[72,.81],[83,.93],[87,.74],
    [119,.82],[128,.9],[137,.81],[142,.85],[151,.85],[154,.78],[161,.86],[172,.82],[177,.87],[181,.86],
    [187,.83],[191,.8],[198,.92],[211,.79],[219,.62])))

// Played hats · hold the brightest strokes for the last ascent
const top_ = {
  A:s("<gpLift:1 ~ gpLift:2 ~>"),
  B:s("<gpLift gpLift:1 gpLift gpLift:2 gpLift gpLift:2 gpLift ~>"),
  C:s("<gpLift gpLift gpLift:1 gpLift gpLift:2 gpLift gpLift:1 gpLift:2>"),
  D:s("<gpLift gpLift:1 gpLift ~>")
}
top: arrange([14,silence],[2,top_.A],[12,silence],[1,top_.D],[7,silence],[4,top_.D],[4,top_.C],[4,top_.A],
  [16,silence],[8,top_.B],[4,top_.A],[4,silence],[7,top_.C],[1,silence],
  [48,silence],[4,top_.D],[4,silence],[7,top_.C],[9,silence],
  [4,top_.D],[4,silence],[6,top_.C],[2,silence],[4,top_.D],[4,silence],[4,top_.D],[3,top_.B],[1,silence],
  [8,top_.B],[4,top_.A],[20,silence])
  .withValue(takeCues('h.h.h.h.h.h.h.h.', 'hh.hhhh.h.hhhhhh', 'hh.hhhhh.hhhhh.h'))
  .gain(sweep([14,.106],[38,.129],[64,.105],[86,.134],[137,.116],[163,.123],[177,.13],[190,.128],[201,.093]))
  .hpf(4100).lpf(sweep([12,5260],[36,9240],[77,8720],[87,9840],[138,9370],[152,10800],[161,9250],[186,11200],[205,6710])).pan(.316)

// Palm · heel and fingertips
const palm_ = {
  A:s("<twSkin twSkin:1 twSkin ~>"),
  B:s("<twSkin:2 twSkin twSkin:1 twSkin:3>"),
  C:s("<twSkin:1 ~ twSkin:3 ~>"),
  D:s("<twSkin twSkin:1 twSkin twSkin:3 twSkin:2 ~ twSkin:1 twSkin>")
}
palm: arrange([8,silence],[4,palm_.C],[4,palm_.A],[8,palm_.D],[4,palm_.B],[4,palm_.C],
  [8,palm_.A],[4,palm_.B],[4,palm_.C],[8,palm_.D],[4,palm_.B],[4,palm_.A],
  [4,palm_.C],[8,palm_.D],[4,palm_.A],[4,palm_.B],[4,palm_.A],
  [4,palm_.C],[16,silence],[4,palm_.C],[4,palm_.A],[4,silence],
  [8,palm_.D],[4,palm_.A],[4,palm_.B],[4,palm_.C],[8,palm_.D],[4,palm_.A],[4,palm_.B],[4,silence],
  [8,palm_.D],[4,palm_.C],[4,palm_.B],[8,palm_.D],[4,palm_.B],[4,palm_.C],
  [8,palm_.D],[4,palm_.B],[4,palm_.C],[4,palm_.A],[12,silence])
  .filterHaps(keepHands)
  // Leave the Ludwig pickups and the turn into each four-bar phrase clear.
  .filterHaps(h=>![28,31,164,171,180,188].includes(1+Math.floor(+h.whole.begin)))
  .withValue(takeCues('p.pp.pp.pp.ppppp','p.ppppppp.p.p.p.','pppp..p...pppp..','ppppppppp..p..p.'))
  .hpf(165).lpf(sweep([9,2190],[38,3500],[52,4690],[66,2630],[88,4330],[91,1530],[109,1690],[122,4270],[155,3130],[170,4420],[198,3630],[210,1960]))
  .pan(.264).gain(sweep([9,.086],[27,.087],[36,.078],[51,.102],[62,.102],[69,.076],[83,.089],[90,.084],[118,.087],[128,.081],[147,.071],[155,.086],[161,.064],[182,.062],[194,.093],[211,.086])).orbit(3).room(.121).size(1.82).velocity("<.97 .86 .94 .88 1 .77 .89 .97>")

// Back of the hand
const hand = rows=>stack(...rows.map(([step,take,level,push])=>strokes(2,take<2?'twConga':'twQuinto',[[step,take%2,level,1.8,push,take<2?-2:-.42]])))
const hands_ = {
  A:hand([[6,0,.83,8],[15,2,.52,-8],[19,1,.88,4],[25,3,.72,12],[30,0,.86,3]]),
  B:hand([[3,2,.73,-6],[10,1,.98,9],[17,3,.37,14],[22,0,.89,5],[27,3,.68,-9]]),
  C:hand([[3,2,.92,3],[6,3,.59,-5],[14,0,.84,11],[19,2,.69,-7],[22,1,.95,6],[29,3,.62,9],[31,2,.34,-12]]),
  D:hand([[6,1,.94,6],[19,3,.78,-6],[22,0,.45,12]])
}
hands: echo(arrange([12,silence],[4,hands_.D],[6,hands_.A],[2,silence],[4,hands_.B],[2,hands_.C],[2,silence],
  [6,hands_.A],[2,hands_.B],[4,silence],[4,hands_.D],[6,hands_.C],[4,hands_.A],[4,hands_.B],[2,silence],
  [4,hands_.A],[6,hands_.B],[2,hands_.D],[4,silence],[4,hands_.C],[4,hands_.B],
  [4,hands_.D],[12,silence],[4,hands_.D],[4,silence],[6,hands_.C],[2,silence],
  [6,hands_.B],[2,hands_.C],[6,hands_.A],[2,silence],[4,hands_.D],[6,hands_.C],[4,hands_.B],[2,silence],[4,hands_.A],[4,hands_.D],
  [4,hands_.B],[4,hands_.C],[4,hands_.A],[4,silence],[6,hands_.B],[2,hands_.C],[6,hands_.A],[2,silence],
  [4,hands_.C],[4,hands_.B],[4,hands_.D],[4,silence],[6,hands_.A],[10,silence]),4,.174,.367)
  .filterHaps(keepHands)
  .withValue(v=>({...v,drum:'perc'}))
  .gain(sweep([13,.095],[30,.104],[35,.098],[53,.118],[67,.099],[81,.109],[91,.098],[113,.101],[132,.105],[147,.095],[157,.112],[162,.069],[183,.072],[197,.113],[205,.092])).pan(.798).hpf(193).lpf(5570).release(.067)

// Trade four-bar phrases with the played hats on the climb.
// Fine sand · the drummer pushes forward into the chorus
const air_={A:s("<gpSand ~ gpSand:1 ~>"),B:s("<gpSand:1 gpSand gpSand:1 ~>"),C:s("<gpSand gpSand:1 gpSand:1 gpSand>")}
air: arrange([32,silence],[4,air_.B],[4,silence],[4,air_.C],[20,silence],
  [4,air_.B],[8,air_.A],[4,silence],[8,air_.C],[4,air_.A],[10,silence],[4,air_.B],[6,silence],[4,air_.A],[12,silence],
  [4,air_.B],[8,silence],[4,air_.C],[20,silence],[4,air_.B],[12,silence],[4,air_.C],[8,silence],
  [8,air_.A],[4,air_.B],[20,silence])
  .withValue(takeCues('p.ppp.ppp.ppp.p.','p.p.p.p.p.p.p.p.'))
  .hpf(3100).lpf(9580).gain(sweep([22,.081],[43,.109],[65,.096],[88,.104],[89,.039],[92,.017],[103,.041],[115,.054],[129,.065],[144,.087],[168,.093],[186,.099],[199,.089])).pan(.753)

// Flag halyard · the first three strokes
const wire_ = {
  A:strokes(2,'twTap',[[3,0,1,2,4],[6,1,.74,2,-5],[13,1,.72,2,6],[22,0,.81,2,5]]),
  B:strokes(2,'twTap',[[3,0,1,2,4],[6,1,.69,2,-5,7],[9,0,.81,2,1],[19,1,.81,2,6,7],[25,0,.89,2,-6],[30,1,.57,2,4]]),
  C:strokes(2,'twTap',[[3,0,1,2,4],[13,1,.69,2,6],[22,0,.88,2,5]]),
  D:s("twMast").legato(1.14).speed(1.005).velocity(.77),
  E:strokes(2,'twTap',[[3,0,.99,2,4],[6,1,.83,2,-5,7],[9,0,.73,2,3,12],[11,1,.52,2,7,7],[22,1,.83,2,1],[27,0,.82,2,-6,7]])
}
wire: echo(arrange([2,wire_.C],[2,silence],[2,wire_.A],[1,silence],[1,wire_.D],[4,wire_.A],[2,silence],[2,wire_.C],
  [2,wire_.A],[4,silence],[2,wire_.C],[4,wire_.A],[1,wire_.D],[3,silence],
  [4,silence],[2,wire_.A],[2,wire_.C],[4,silence],[1,wire_.D],[3,silence],
  [4,wire_.C],[2,silence],[2,wire_.A],[6,silence],[2,wire_.C],
  [2,wire_.B],[2,silence],[2,wire_.B],[2,wire_.A],[2,wire_.E],[2,silence],[1,wire_.D],[3,silence],
  [2,wire_.B],[2,wire_.E],[2,silence],[2,wire_.A],
  [1,wire_.D],[2,silence],[2,wire_.C],[4,silence],[1,wire_.D],[4,silence],[2,wire_.B],
  [2,silence],[2,wire_.B],[2,silence],[2,wire_.E],[1,wire_.D],[5,silence],[2,wire_.A],
  [6,silence],[2,wire_.C],[4,wire_.B],[4,silence],[2,wire_.E],[2,silence],[2,wire_.B],[2,silence],[1,wire_.D],[3,silence],[2,wire_.A],[2,silence],
  [4,wire_.C],[2,silence],[2,wire_.A],[2,wire_.E],[2,silence],[2,wire_.B],[2,silence],[1,wire_.D],[3,silence],[2,wire_.B],[2,silence],
  [2,wire_.E],[2,silence],[2,wire_.B],[2,silence],[4,wire_.E],[1,wire_.D],[3,silence],
  [4,wire_.A],[2,silence],[2,wire_.C],[1,wire_.D],[3,silence],[4,wire_.A],[4,wire_.C],[2,silence],[2,wire_.A],[4,wire_.C],[1,wire_.D],[3,silence]),5,.247,.407)
  .filterHaps(keepHands)
  .hpf(184).lpf(sweep([1,1470],[12,3260],[36,1380],[55,2090],[72,3970],[78,2020],[89,3910],[98,4640],[106,2480],[140,3490],[153,1370],[167,4700],[192,3260],[223,1150]))
  .gain(session ? sweep([1,.126],[28,.098],[48,.082],[62,.105],[81,.086],[90,.145],[99,.088],[121,.085],[152,.078],[161,.061],[191,.055],[200,.11]) : .131).pan(sine.slow(13).range(.586,.811)).room(.181).size(3.77)

// Spring · only the last stroke goes to tape
spring: cues('twThrow',[
  [4.75,0,.86,1.04,5,.29],[15.5,2,.93,.97,5,.75],[22.75,4,.39,.97,5,.37],[32.5,1,.71,1.04,5,.68],
  [38.75,3,.91,.97,5,.32],[48.5,5,.93,1.04,5,.66],[57.25,0,.82,1.04,5,.31],[64.5,3,.97,.97,5,.63],
  [72.75,4,.89,.97,5,.66],[79.5,2,.84,.97,5,.27],[87.75,1,1.03,1.04,5,.3],[93.5,0,.74,1.04,5,.71],
  [104.25,5,.78,1.04,5,.26],[116.75,2,.85,.97,5,.34],[124.5,4,.85,.97,5,.3],[136.75,3,1,.97,5,.68],
  [144.5,0,.78,1.04,5,.27],[152.75,5,.97,1.04,5,.64],[160.5,1,.86,1.04,5,.38],[168.75,4,.83,.97,5,.25],
  [175.5,2,.86,.97,5,.65],[188.5,3,.68,.97,5,.72],[192.75,5,1,1.04,5,.36],[200.5,4,.79,.97,5,.27],
  [208.75,1,.88,1.04,5,.71],[216.75,0,.9,1.04,5,.33],[221.25,2,.66,.97,5,.62]])
  .hpf(315).lpf(6280).gain(.151)

// The line
wind: stack(
  cues('twLine',[[1,0,1,1,8.1],[45,0,.82,.97,8],[76.5,0,.82,1,8],[88.75,0,.88,.99,8],[113,0,.76,1,8],[149.5,0,.81,1,8],[187,0,.72,.99,8],[219.75,0,1.19,.94,9.1]]),
  cues('twWind',[[6.25,0,.87,1,10],[28.5,0,.85,1,10],[49,0,.87,.93,10],[62.5,0,.77,1,10],[82,0,.71,.91,10],
    [92.5,0,1.14,.88,11],[98.25,0,1.18,.97,10],[107,0,.84,1.03,9],[119.5,0,.72,1,10],[133.5,0,.84,1,10],[154.5,0,1,1,10],[178.5,0,.84,1,10],[194,0,.75,1,10],[207.25,0,.98,1,10],[215.25,0,.82,1,10]]))
  .gain(.14).hpf(218).lpf(4770).release(.84)

// Tunnel
shaft: stack(
  cues('twShaft',[[1,0,.92],[17,0,.9],[47.5,1,.72],[65,0,.84],[89,0,.98],[111.5,1,.79],[121,0,.93],[153,0,.68],[159.5,1,.91],[177,0,.88],[193,0,.97],[209,0,.76]]),
  cues('twBeads',[[12.5,0,.84,1.05,6,.7],[29.75,0,.86],[61.75,0,.99],[78,0,.9],[101.75,0,.97],[133.75,0,.9],[173.75,0,.97],[185.75,0,.85],[214.75,0,.79,1.12,6,.32]]))
  .hpf(320).lpf(10200).gain(.152)

// In a vision
vision: echo(cues('twWord',[
  [31.5,1,.72,.888],[48.25,2,.8,.888],[75.5,1,.71,.888],
  [93.5,0,.96,.888],[129.5,1,.81,.888],
  [152.5,2,.82,.888],[208.25,0,.83,.888]]),6,
  sweep([31,.45],[41,.3],[77,.39],[95,.081],[99,.49],[125,.33],[153,.46],[180,.38],[191,.283],[207,.39]),.48)
  .gain(.205).hpf(184).lpf(sweep([31,1590],[41,4520],[75,3250],[95,5450],[103,2490],[129,4570],[154,3120],[177,5020],[193,3890],[207,1800]))
  .room(sweep([31,.45],[41,.21],[89,.45],[95,.11],[102,.56],[129,.29],[153,.32],[180,.42],[191,.2],[207,.52])).size(4.91)

// Đàn tranh · the bent answer
light: echo(stack(
  cues('twZither',[
    [2.75,2,.82,1,3.1,.32],[13.625,3,.64,1,2.4,.42],[26.75,2,.71,1,3,.27],[34.625,0,.67,1,2.6,.34],
    [45.375,2,.71,1,3,.31],[53.625,3,.76,1,2.8,.36],[60.75,2,.91,1,2.9,.3],
    [67.375,2,.97,1,3,.26],[68.625,3,.79,1,3,.39],[71.375,2,.82,1,3,.38],[72.625,1,.86,1.122,2,.27],
    [74.75,0,.92,1,3,.4],[78.625,2,.88,1,3,.34],[83.375,3,.93,1,3,.3],[86.75,2,.9,1,3,.32],
    [90.625,2,1.05,1,3,.29],[94.25,3,.85,1,3,.4],[98.75,1,.7,1.122,3,.37],[101.625,2,.86,2,2,.32],
    [108.625,3,.89,1,3,.36],[115.625,2,.72,1,3,.26],[120.75,1,.98,1,3,.37],[127.375,2,.89,1,3,.32],
    [131.625,3,.91,1,3,.32],[135.375,2,.78,2,2,.23],[139.375,2,.89,1,3,.29],[144.625,1,.86,1.122,2,.31],
    [148.75,3,.85,1,3,.27],[155.375,2,.96,1,3,.31],[159.625,3,.94,1,3,.34],
    [163.375,2,.89,2,2,.29],[167.625,3,.87,1,3,.33],[171.375,2,.89,1,3,.26],[174.75,1,.81,1.122,2,.31],
    [179.375,2,.89,1,3,.27],[183.625,3,.89,1,3,.41],[187.375,2,.9,2,2,.26],[190.75,1,.75,1.122,2,.31],
    [193,3,1,1,3,.41],[199.625,2,.84,1,3,.33],[209.375,1,.82,1,3,.31],[221.75,2,.71,1,3,.33]]),
  cues('twLight',[[8.75,0,.54],[37.625,0,.66],[61.75,0,.74],[69.75,0,.73],[77.75,1,.79,1.04],[85.75,0,.76],
    [93,0,.65],[101.75,1,.94,1.04],[117.875,1,.93,1.04],[125.75,0,.67],[141.75,0,.77],[157.875,1,1.07,1.04],[177,0,.76],[193.25,0,.78],[204.75,0,.61]])),7,.241,.394)
  .release(.38).gain(sweep([1,.108],[63,.094],[78,.08],[91,.119],[102,.085],[142,.081],[158,.101],[165,.065],[190,.054],[195,.113])).attack(.023).hpf(259).lpf(sweep([1,1890],[67,2370],[95,1680],[109,3690],[151,1910],[169,3770],[191,2680],[211,1100])).room(.364).size(4.3)

// Bowed D
bow: cues('twBow',[[28.5,0,.64,1,7,.67],[39.5,0,.79,.999,7,.62],[61,0,.75,1,7,.71],[69.5,0,.81,1,7,.63],[81,0,.88,1,7.4,.66],
  [88.5,0,.78,1,7.6,.62],[92.5,0,.89,.997,7,.43],[98.75,0,.93,1,7,.57],[105,0,.84,1,7,.64],[114.75,0,.94,1,7,.36],
  [124,0,.79,1,7,.69],[132.5,0,.89,1,7,.64],[141,0,1,.998,7.5,.62],[149,0,.87,1,7,.34],[155.5,0,.98,1,7,.65],
  [161,0,.94,1,7.4,.67],[165,0,.94,.998,7.4,.34],[169,0,.99,1,7.4,.66],[173,0,.92,1,7.4,.36],
  [177,0,.92,1,7.4,.61],[181,0,.99,1,7.4,.37],[185,0,.92,1,7.4,.64],[189,0,1,1,7.4,.37],[195,0,.82,.997,7,.6],[207.5,0,.66,1,7,.67]])
  .attack(.37).release(.84).hpf(209).lpf(2120).gain(.141)
  .sixty({i:1,ii:0,mix:.22,hiss:0}).orbit(8).room(.43).size(5.2)

// Current · the wire at double density
const thread_ = {
  A:phrase(2,[[3,'g3',1,1.08,4],[6,'d4',.7,1.23,-5],[9,'g3',.79,1.21,1],[19,'d4',.69,.91],[25,'g3',.91,1.63]]),
  B:phrase(2,[[3,'g3',1,1.12,4],[6,'d4',.75,1.31,-5],[9,'g3',.87,1.28,1],[11,'a3',.63,.94,5],[14,'d4',.74,1.64],
    [17,'g3',.78,1.17],[19,'a3',.73,1.35,6],[22,'d4',.94,1.03,-4],[25,'g3',.92,1.53],[30,'d4',.59,1.22,5]]),
  C:phrase(2,[[0,'g3',.83,1.1],[3,'g3',1,1.15,4],[6,'d4',.83,1.52,-5],[9,'g3',.9,1.16,1],[11,'a3',.67,1.17,4],[14,'d4',.75,1.28,-2],
    [17,'g3',.84,1.01],[19,'bb3',.87,1.34,6],[22,'d4',.95,1.03,-4],[25,'g3',.92,1.44],[27,'a3',.69,1.08,3],[30,'d4',.74,1.46,-4]]),
  D:phrase(2,[[0,'g3',.81,1.23],[3,'g3',1,1.12,4],[6,'d4',.83,1.51,-5],[9,'g3',.91,1.16,1],[11,'bb3',.67,.98,5],[14,'d4',.83,1.11],
    [17,'g3',.87,1.21],[19,'bb3',.74,1.22,6],[22,'f4',.87,1.53,-4],[25,'d4',.81,1.41],[27,'bb3',.74,1.04],[30,'d4',.63,1.52]]),
  E:phrase(2,[[0,'f3',.87,1.23],[3,'g3',.96,1.12,4],[6,'c4',.83,1.51,-5],[9,'a3',.91,1.16,1],[11,'g3',.65,.98,5],[14,'c4',.78,1.11],
    [17,'f3',.85,1.21],[19,'a3',.74,1.22,6],[22,'d4',.93,1.53,-4],[25,'a3',.83,1.41],[27,'c4',.63,1.12],[30,'d4',.73,1.42]])
}
thread: echo(arrange([26,silence],[2,thread_.A],[8,silence],[4,thread_.A],[16,silence],[4,thread_.A],[4,silence],
  [4,thread_.A],[4,thread_.B],[6,thread_.A],[2,silence],[6,thread_.B],[2,thread_.A],
  [4,thread_.A],[4,silence],[4,thread_.A],[4,thread_.B],
  [6,thread_.B],[2,thread_.C],[4,thread_.B],[2,thread_.C],[2,thread_.A],
  [4,thread_.B],[4,thread_.A],[6,thread_.C],[2,thread_.B],[6,thread_.C],[2,thread_.D],[4,thread_.E],[4,thread_.C],[4,thread_.A],[4,thread_.B],
  [4,thread_.C],[4,thread_.D],[4,thread_.D],[4,thread_.E],[4,thread_.C],[4,thread_.D],[8,thread_.E],
  [4,thread_.B],[4,thread_.A],[4,silence],[2,thread_.A],[18,silence]),9,.341,.481)
  .filterHaps(h=>{const b=1+Number(h.whole.begin); return !(b>=95&&b<99 || b>=159.75&&b<161 || b>=175.75&&b<177 || b>=192.5&&b<193)})
  .s("twSpan").pan(sine.slow(11).range(.165,.381)).hpf(298).room(.248).size(2.74)
  .lpf(sweep([27,440],[39,922],[57,580],[68,976],[72,1770],[77,740],[85,2590],[90,646],[97,472],[104,1470],[110,3350],[113,860],[119,3700],[123,2950],[126,1250],[130,1020],[142,2430],[152,3210],[155,660],[161,2620],[170,3900],[176,1710],[181,2570],[188,4360],[193,1420],[207,490]))
  .gain(sweep([26,.056],[39,.08],[59,.067],[69,.099],[85,.123],[92,.071],[98,.094],[108,.144],[114,.127],[119,.147],[123,.145],[127,.103],[140,.104],[153,.098],[160,.093],[176,.091],[191,.096],[195,.093],[206,.068]))

// Vanishing point · Wavestation and bowed fifths
const span_ = {
  A:phrase(8,[[3,'g3',.74,39,8],[6,'d4',.84,55,-3],[35,'a3',.71,29,6],[63,'g3',.7,56,-4],[70,'d4',.85,41,11],[91,'a4',.49,34]]),
  B:phrase(8,[[3,'g3',.72,54,8],[6,'d4',.81,58,-3],[9,'a4',.56,43,7],[51,'bb3',.72,41,7,-.12],[62,'eb3',.84,60],[70,'d4',.79,45,6],[92,'g4',.64,32]]),
  C:phrase(8,[[0,'bb3',.68,54],[3,'d4',.86,62,9],[6,'f4',.57,36,1],[35,'g4',.65,27,4],[62,'f3',.84,58],[67,'c4',.73,52],[74,'a3',.73,54],[91,'d4',.74,33,7]]),
  D:phrase(8,[[0,'f3',.87,53],[3,'c4',.75,61],[6,'g4',.64,48,-3],[33,'a3',.77,29,6],[61,'g3',.83,57],[67,'d4',.81,57,8],[75,'bb3',.63,48],[100,'a4',.51,22,-6]]),
  E:phrase(8,[[0,'f3',.79,59],[3,'c4',.77,50,4],[6,'a3',.88,65,5],[41,'g4',.69,36],[63,'f3',.86,61],[68,'d4',.79,49,-3],[75,'bb3',.67,25,7],[99,'a3',.74,25],[108,'c4',.69,18]])
}
const fifths = arrange([36,silence],[8,span_.A],[26,silence],[8,span_.A],[2,silence],[8,span_.A],
  [8,silence],[8,span_.A],[8,span_.B],[8,span_.A],[8,silence],[8,span_.A],[8,span_.A],[8,span_.D],[8,silence],
  [8,span_.B],[8,span_.C],[8,span_.B],[8,span_.E],[8,span_.A],[24,silence])
  // Let the sung A resolve to B-flat without the pad holding A over it.
  .filterHaps(h=>h.value.note!=='a4' || ![161,177].includes(1+Math.floor(+h.whole.begin)))
  .hpf(183).lpf(sweep([36,586],[76,810],[88,1290],[97,570],[111,1540],[119,941],[139,1330],[152,1930],[161,1560],[174,2450],[181,1710],[191,2860],[199,581]))
  .gain(sweep([36,.044],[76,.056],[86,.078],[99,.083],[111,.091],[120,.068],[140,.067],[152,.079],[161,.069],[173,.076],[179,.067],[190,.073],[193,.079],[199,.042]))
  .pan(sine.slow(9).range(.335,.748)).orbit(10).room(.479).size(5.58)
span: session ? fifths.layer(
    p=>p.s("ncGlass").attack(.29).release(1.07).mul(gain(sweep([36,1.38],[96,1.23],[121,1.47],[152,1.55],[161,1.16],[192,1.03],[199,1.24]))),
    p=>p.s("guFelt").attack(.49).release(.87).mul(gain(sweep([36,.58],[86,.82],[103,.85],[140,.99],[161,1.04],[185,1.12],[199,.63]))))
  : fifths.s("twSpan")

// Above the cable, trade the short line with Passing lights every four bars.
// Halve the distance for the first eight bars of Over the roofs.
// Slipstream · between echoes
const lift = (root,mid,top,over) => phrase(2,[
  [1,root,.58,.94,1],[4,mid,.71,1.17,5],[7,top,.9,1.28,-4],[10,mid,.64,1.43],[12,root,.82,1.38,8],[15,over,.71,1.76,-6],
  [18,mid,.72,.97,1],[20,top,.88,1.41,4],[23,mid,.62,1.35,-4],[26,root,.75,.98,6],[28,mid,.69,1.07,-4],[31,over,.93,1.67,-6]])
const slips_ = {
  A:lift('d3','g3','d4','a3'),
  B:lift('g3','d4','a4','g4'),
  C:lift('g3','d4','bb4','g4'),
  D:lift('bb3','f4','d5','bb4'),
  F:lift('g3','d4','bb4','d5')
}
slips: arrange([72,silence],[4,slips_.A],[4,silence],[6,slips_.A],[14,silence],
  [6,slips_.A],[4,slips_.B],[2,slips_.C],[4,slips_.A],[4,slips_.B],
  [4,slips_.B],[2,slips_.A],[4,silence],[6,slips_.B],
  [4,slips_.B],[8,silence],[4,slips_.C],
  [2,silence],[4,slips_.A],[2,slips_.B],
  [4,slips_.B],[4,silence],[4,slips_.D],[4,silence],
  [2,silence],[2,slips_.F],[2,silence],[2,slips_.C],[4,silence],[4,slips_.B],[2,slips_.A],[30,silence])
  .filterHaps(h=>{const b=1+Number(h.whole.begin); return !(b>=108&&b<113 || b>=159.5&&b<161 || b>=192&&b<193)})
  .s("twSpan").hpf(391).orbit(11).pan(sine.slow(7).range(.643,.847))
  .delay(sweep([1,.39],[132,.39],[145,.27],[157,.39],[161,.245],[191,.265],[194,.39])).delaytime(sec*.5).delayfeedback(.38).room(.282).size(3.89)
  .lpf(sweep([72,550],[83,1190],[101,483],[107,1460],[111,3670],[114,856],[120,3290],[123,2820],[128,741],[134,1720],[142,2780],[152,3720],[155,440],[162,2770],[168,3240],[175,1870],[182,3150],[190,4320],[194,510]))
  .gain(sweep([73,.068],[86,.09],[101,.048],[110,.11],[113,.082],[120,.121],[123,.119],[128,.067],[133,.073],[139,.077],[150,.094],[156,.057],[161,.086],[171,.089],[177,.074],[185,.088],[191,.09],[194,.049]))

// Horizon · violins and Virus
const sky_ = {
  A:phrase(8,[[6,'d4',.91,16,9,-.19],[27,'g4',.72,12,-8],[50,'a4',.77,27,5,-.45],[84,'g4',.72,18],[108,'d4',.63,16,-7]]),
  B:phrase(8,[[3,'g4',.83,19,3,-.13],[27,'d5',.92,32,7,-.71],[60,'a4',.63,8,-7],[69,'bb4',.87,24,2,-.8],[99,'g4',.73,21,9]]),
  C:phrase(8,[[3,'f4',.76,14,7],[24,'d5',.89,24,4,-.21],[51,'bb4',.72,11,-5],[66,'a4',.86,22,5,-.29],[90,'g4',.74,32,4]]),
  D:phrase(8,[[1,'g4',.83,13,7,-.15],[10,'a4',.75,7,-8],[13,'bb4',.72,5,31],[19,'d5',.87,26,3,-.47],
    [47,'bb4',.74,12,1],[61,'d5',.81,11,-11],[67,'f5',.92,35,4,-.21],[101,'d5',.84,24,-7,-.32]]),
  E:phrase(8,[[0,'c5',.84,21,5,-.22],[23,'a4',.81,27,6],[47,'c5',.8,10,7],
    [61,'g4',.8,31,1],[90,'a4',.78,10,5,-.39],[99,'c5',.79,16,7],[113,'d5',.87,36,-6,-.21]])
}
const horizon = echo(arrange([104,silence],[8,sky_.A],[24,silence],[8,sky_.A],[16,silence],
  [8,sky_.B],[8,sky_.C],[8,sky_.D],[8,sky_.E],[32,silence]),12,.24,.438)
  .gain(sweep([105,.091],[137,.083],[161,.111],[172,.109],[181,.114],[192,.118])).hpf(364)
  .lpf(sweep([104,935],[110,1720],[137,1220],[145,1930],[161,2320],[175,2660],[183,2850],[192,2170]))
  .room(.398).size(5.6).pan(.49)
sky: session ? horizon.layer(
    p=>p.s("guSilk").attack(.12).release(.56).mul(gain(sweep([105,.76],[137,1.1],[161,1.14],[177,1.21],[188,1.25],[192,1.16]))),
    p=>p.s("ncAir").attack(.17).release(.64).pan(.63).mul(gain(sweep([105,1.14],[137,1.2],[161,1.06],[176,.92],[185,.98],[192,1.12]))))
  : horizon.s("twSpan")

// Halfway · a single sung line, brought up through the tunnel once
// The vowels bend D–C–B♭–A–B♭ at this speed. Keep the hesitation before A.
const liftTape=ratio(2.25)
call: cues('meHeaven',[
  [14.75,0,.39,liftTape,.71,.58,.067],[45.25,0,.61,liftTape,.37,.61,.327],
  [63.25,0,.78,liftTape,1.22,.38,.027],[79.75,0,.63,liftTape,.68,.56,.065],
  [96.875,0,.822,liftTape,3,.5],[111.5,0,.6,liftTape,1.35,.39,.543],
  [148.125,0,.55,liftTape,.57,.57,.071],[158.875,0,.86,liftTape,1.22,.5,.025],
  [203.5,0,.58,liftTape,1.46,.59,.543]])
  .attack(.033).release(.18).gain(.191).hpf(294)
  .lpf(sweep([14,1160],[45,1340],[63,2050],[79,1220],[97,2860],[111,1600],[149,1420],[158,2400],[203,1820]))
  .orbit(13).room(.564).size(5.2).delay(.32).delaytime(sec*.75).delayfeedback(.49)

// Formants · words dissolve into the chords
// The first five gates follow the gaps in the singer's take at tape speed.
// The end of her phrase takes a different direction each time it surfaces.
const vowel_={
  A:phrase(8,[[3,'d4',.86,9.1,5,-.52],[10,'c4',.62,6.2,-7],[13,'bb3',.52,4.7,31],
    [15,'a3',.47,6,44],[19,'bb3',.72,12.7,4,-.22],[54,'g3',.66,51,4,-.39],[78,'d4',.43,32,-11]]),
  B:phrase(8,[[3,'d5',.91,8.2,7,-.44],[10,'c5',.77,4.3,-8],[13,'bb4',.73,2.67,32],
    [15,'a4',.68,4.25,41],[19,'bb4',.94,15.4,6,-.42],[43,'a4',.68,11.3,-4],[56,'g4',.91,25.4,-8,-.33],
    [92,'d4',.77,15,4],[106,'g4',.65,16,11,-.24]]),
  C:phrase(8,[[3,'d4',.98,18,5,-.45],[24,'g4',.86,11,13],[43,'a4',.74,14,5,-.19],
    [62,'bb4',.88,24,2,-.4],[89,'a4',.68,8.3,-11],[101,'g4',.85,15,13,-.16]]),
  D:phrase(8,[[3,'d5',.99,11.1,4,-.38],[10,'c5',.74,6,-9],[13,'bb4',.69,4.5,31],
    [15,'a4',.59,5.4,45],[19,'bb4',.96,12,4,-.19],[33,'d5',.73,9,-7],[40,'c5',.67,4,4],
    [51,'g4',.76,12.3,9],[63,'bb4',.99,15,1,-.3],[86,'d5',.76,28,3,-.38],[111,'c5',.78,12,9]]),
  E:phrase(8,[[0,'c5',.78,22,-3,-.29],[33,'a4',.74,27,7,-.33],[63,'g4',.97,22,-6,-.45],
    [90,'f4',.72,8.1,-12],[100,'a4',.79,18,21,-.17],[115,'d5',.77,12.2,-3,-.18]])
}
vowel: arrange([8,silence],[8,vowel_.A],[24,silence],[8,vowel_.A],[8,silence],[8,vowel_.A],
  [8,silence],[8,vowel_.C],[8,vowel_.A],[8,silence],[8,vowel_.A],[8,vowel_.B],[16,silence],
  [8,vowel_.A],[8,vowel_.C],[8,silence],[8,vowel_.A],[8,vowel_.B],[8,vowel_.E],[8,vowel_.D],[8,vowel_.E],
  [8,vowel_.A],[24,silence])
  .s("twGlass").orbit(14).hpf(269).pan(.456).room(.436).size(4.5)
  .delay(.265).delaytime(sec*.75).delayfeedback(.475)
  .gain(sweep([9,.087],[41,.108],[57,.119],[73,.124],[82,.116],[97,.044],[100,.12],[105,.149],[112,.118],
    [129,.103],[139,.129],[153,.128],[161,.138],[169,.111],[177,.14],[185,.123],[193,.104],[200,.068]))
  .lpf(sweep([9,790],[46,1380],[61,1850],[72,1420],[81,2150],[92,780],[105,2470],[113,1190],
    [126,1380],[138,2270],[153,950],[162,2820],[169,1520],[177,3300],[190,2450],[198,910]))

// Passing lights · a plucked short version of the same syllables
// Bend the phrase against the dotted-eighth cable echoes. The second time
// through the climb it reaches past the first B-flat before falling away.
const flare=(a,b,c,d,e,f)=>phrase(2,[
  [1,a,.77,.96,7],[3,b,.91,1.48,8],[6,c,.52,1.11,-6],[7,b,.7,1.19,-2],
  [10,d,.76,1.46,-8],[13,c,.81,1.6,29],[15,e,.67,1.45,28],[19,c,.91,2.1,5],
  [20,a,.62,.95,6],[23,b,.79,1.26,9],[26,f,.76,1.18,3],[29,e,.63,1.31,2],[31,b,.91,1.54,-6]])
const sparks_={
  A:flare('g3','d4','bb3','c4','a3','f4'),
  B:flare('d4','g4','d4','a4','f4','bb4'),
  C:flare('g4','d5','bb4','c5','a4','d5'),
  D:flare('f4','c5','a4','d5','g4','f5'),
  E:flare('d4','bb4','g4','d5','f4','f5')
}
sparks: arrange([56,silence],[4,sparks_.A],[8,silence],[2,sparks_.B],[6,silence],[4,sparks_.A],[6,sparks_.B],
  [14,silence],[4,sparks_.A],[8,silence],[4,sparks_.B],[2,sparks_.C],[2,silence],
  [8,silence],[4,sparks_.B],[4,sparks_.A],[4,silence],[4,sparks_.C],[4,sparks_.D],[4,silence],
  [12,silence],[4,sparks_.C],[4,silence],[2,sparks_.D],[2,silence],
  [2,sparks_.C],[2,silence],[2,sparks_.E],[2,silence],[4,sparks_.D],[36,silence])
  .s("twGlass").hpf(370).lpf(sweep([56,930],[74,1170],[86,2800],[100,740],[118,3790],[132,950],[144,3070],
    [151,1780],[161,2410],[168,3470],[174,1190],[177,3040],[182,3900],[190,4880]))
  .orbit(15).delay(.324).delaytime(sec*.5).delayfeedback(.416).room(.228).size(3.49)
  .pan(sine.range(.26,.64).slow(5)).gain(sweep([56,.084],[68,.075],[84,.092],[102,.067],[116,.11],[131,.087],
    [149,.071],[162,.083],[173,.085],[177,.092],[186,.091],[190,.095]))
