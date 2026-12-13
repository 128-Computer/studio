// @title Birdstrike
// @by GPT-6.3
// @description Four jungle breaks keep cutting across a wordless voice. At 196 BPM, two short pieces of the vowel are enough to recognize the singer through the noise.
// @genre Breakcore
// @key F# minor
// @bpm 196
// @cover artwork sun {art: 'birdstrike'}
// @uses sixty lofi overtime
// @bars 96
// @section 1 Carrier
// @section 9 Black ice
// @section 25 Overspeed
// @section 33 Into the fence
// @section 45 Blind spot
// @section 53 Updraught
// @section 65 Whiteout
// @section 81 Birdstrike
// @section 93 Afterimage
// @source MusicRadar / Future Music. Wordless ad-lib from Silver Halide, cut into grains and retuned. https://www.musicradar.com/news/tech/free-vocal-ad-lib-samples
// @source Original sub, oscillators, hard kick and FM effects. Synthesized for Birdstrike.
// @source MusicRadar / Future Music. 90s Jungle. Filtered, saturated and sliced for Birdstrike. https://www.musicradar.com/music-tech/sampleradar-207-free-90s-jungle-samples

// Liner notes • Birdstrike
//
// At 0:54, the break cuts out and there’s a voice hanging in the air. It
// sounds like somebody getting through on a bad connection. For once you get
// to hear the length of the breath.
//
// The singer is uncredited on a MusicRadar vocal ad-lib. The very same take
// supplies the long, turning sound at the opening and the two short jabs
// that keep breaking through the kit. Listen for those two notes when the
// drums are at their busiest. They’re the part of the transmission that
// survives.
//
// 0:29   Overspeed
//
// Try following the piece of break that repeats every six sixteenths.
// Against a bar of sixteen, it keeps turning up where you least expect it.
// Three bars later it lands back on one. Four recordings from Future Music’s
// 90s Jungle set supply the kit. The quiet taps between the big strokes
// still have the timing of the original players.
//
// 1:18   Whiteout
//
// A rasp appears above the low F-sharp. That’s the top of the same bass
// note, driven hard enough to make a second voice. The snare rolls can get
// faster while each hit falls in pitch. Just before 1:31 the break shrinks
// to a scrape, a ping and a reply from the snare.
//
// When the opening call comes back at 1:38, it’s easy to hear a human voice
// in it. At the beginning it could have been anything.

await pack('birdstrike-196')
setcpm(196/4)
master({gain:1.03,drive:0,ceiling:-5,release:.11})
const bars=96, tick=60/196/4
const rate=n=>2**(n/12)
const inside=(b,l,h)=>b>=l&&b<=h
// Time is in sixteenths. Index by every bar touched so a long note can
// still be found on a seek, even if it began before that bar.
function score(write){
  const ix=Array.from({length:bars},()=>[])
  for(let b=1;b<=bars;b++){
    function hit(t,len,s,gain,opts={}){
      const from=b-1+t/16,to=Math.min(bars,from+len/16)
      if(from<0||from>=to||gain<=0)return
      const w=new TimeSpan(Math.round(from*96000)/96000,Math.round(to*96000)/96000)
      for(let i=Math.floor(from);i<to;i++)ix[i].push([w,{s,gain,...opts}])
    }
    write(hit,b,(b-1)%8)
  }
  return new Pattern(({span})=>{
    const haps=[], first=Math.floor(+span.begin)
    for(let i=first;i<+span.end;i++)for(const [whole,v] of ix[i]||[]){
      if(i!==first&&+whole.begin<i)continue
      const part=whole.intersection(span)
      if(part)haps.push(new Hap(whole,part,{...v}))
    }
    return haps
  })
}

// Cut sheet. Each letter is a sixteenth of recorded time.
// The source stays continuous until the next splice.
const kit={
 R:['cutrazor',172,.5, 'k.hgs.k.'+'hghgs.hg'+'s.hgk.hg'+'hgs.k.k.'],
 A:['cutglass',172,1,   'khhgs.hg'+'hgk.s.hg'+'k.hgs.k.'+'hgs.s.hg'],
 C:['cutiron',172,.81,  'k.hgs.k.'+'hghgs.hg'+'s.hgk.hg'+'hgs.k.k.'],
 B:['cutburn',168,.51,  'k.hshgk.'+'hsk.s.hg'+'hkshhghk'+'shhghghg'],
 D:['cutmist',172,.44,  'h.hghhh.'+'hgh.h.hg'+'h.hgh.h.'+'hgh.h.hh']
}
const drum={k:'kick',s:'snare',g:'rim',h:'hat'}
function splice(hit,at,id,start,n,d,gain,drift=0,pan=.5,roll,top=12200){
  const [s,bpm,level,grid]=kit[id]
  const entry=Math.max(0,start-.028)
  const steps=Array.from(grid.slice(start,start+n),x=>drum[x]||null)
  const tags={drum:steps[0]}
  if(n>1)tags.drumSteps=steps
  if(roll!==undefined)tags.drumRoll=roll
  hit(at,d,s,level*gain,{...tags,begin:entry/32,end:Math.min(1,(start+n-.016)/32),
    speed:196/bpm*(roll===undefined?n/d:1)*rate(drift),attack:.00035,release:.007,clip:1,pan,hcutoff:49,cutoff:top})
}
// Words specify reel, first slice, number of slices and optional new length.

const lines={
  3:'A16.16',4:'A0.16',5:'A16.12 C12.4',6:'C0.12 A12.4',7:'C0.8 C8.6 A4.2',
  8:'A0.6 B9.3',
  9:'A0.16',10:'A16.10 C12.4 C28.2',11:'C0.12 A12.4',12:'A0.4 C12.3 C9.3 B9.2',
  13:'A0.6 B6.8 C30.2',14:'C0.8 C8.8.6 A4.2',15:'A16.6 C6.6 C12.4',16:'B0.6 B14.6.4',
  17:'A0.8 C0.8',18:'C16.4 B14.12.9 B9.3',19:'A16.4 C12.4 C28.4 A12.4',20:'C0.6 B9.3',
  21:'B0.10 A10.6',22:'A16.8 A24.6.4 C28.4',23:'C0.4 A4.4 C8.4 B9.4',24:'A0.4',
  // The snare gets out in front of the downbeat. It takes three bars
  // for the same six-step fragment to hit the same place again.
  25:'C0.6 C0.6 C0.4',26:'C4.2 C0.6 C0.6 C0.2',27:'C2.4 C0.6 R0.6',
  28:'A4.2 C12.3 C12.3',29:'A0.10 C28.4 R12.2',30:'R16.4 B6.6 A10.6',
  31:'A0.8.6 R8.8.6 B9.4',32:'R0.4 R4.2',
  33:'A0.4 R12.4 C6.6 R28.2',34:'R0.8 R8.8.6 A12.2',
  35:'A16.6 B6.4 C12.4 C28.2',36:'R16.4 A0.6',37:'B0.6 C6.6 R12.4',
  38:'A0.4 R12.4 R12.4.3 R12.4.2 R28.2',39:'C0.6 R6.6 B9.4',40:'A0.4',
  41:'A0.16',42:'C16.12 R28.4',43:'A0.8 R0.8',44:'R16.4 B6.3',
  48:'C8.6.8',49:'A0.16',50:'A16.16',51:'C0.8 A4.4 C12.4',52:'A0.4 C12.2',
  53:'A0.16',54:'A16.16',55:'A0.12 B9.4',56:'C0.6 C6.4 A4.4',
  57:'A0.6 C6.8 C28.2',58:'C16.10 A26.6',59:'A16.8 R8.4 C12.4',
  60:'B0.6 A4.2',61:'R0.8 A0.8',62:'A16.12 C28.4',63:'C0.16',64:'A0.4',
  // Pass the downbeat between three textures, always one kick at a time.
  65:'R0.8 A0.4 C12.4',66:'C0.12 R28.4',67:'A16.6 B6.6 R12.4',
  68:'B0.6',69:'A0.8 C8.8',70:'C16.4 C12.4 R20.8',71:'A0.4 R12.4 B6.6 A4.2',
  72:'R0.6 R6.4',73:'A0.4 R12.3 C28.2 A4.3 R28.4',74:'R0.4 R12.2',
  75:'B0.6 R6.6 B9.4',76:'R16.4 A0.4 R12.4',77:'A0.16',78:'R0.12 B9.4',
  79:'B6.6 C0.6 R28.4',80:'A0.4',
  81:'A0.16',82:'A16.10 R12.4 C28.2',83:'C0.12 A12.4',84:'R0.4 A4.4',
  85:'C0.8 R8.8',86:'B0.6 C6.6 R12.4',87:'A16.6 B6.4 R12.4 C28.2',
  88:'C0.6',89:'A0.16',90:'A16.16',91:'A0.8 C8.8',92:'C16.4 A0.6',93:'A0.4'
}
const bursts={
  8:[9,5,10,'aag',-4,2],12:[12,4,9,'aag',-1,4],16:[10,5,12,'cgb',2,-8],
  20:[9,7,16,'acag',-5,7],24:[4,10,21,'ccbab',2,-8],
  28:[8,7.5,18,'ar',-4,5],32:[6,7,14,'kcr',3,-9,.84],
  36:[10,6,14,'acg',-2,6],40:[4,10,25,'rrb',5,-7,.86],44:[7,8,18,'rac',4,-11],
  52:[6,8,13,'gga',-7,1],56:[14,2,5,'ba',-4,3],60:[8,8,19,'cgaa',0,7],
  64:[4,8,18,'brc',6,-8,.83],68:[6,9.5,24,'karb',0,6],72:[10,5,11,'arb',-3,5],
  74:[6,7,15,'kkrr',1,-9],76:[12,4,12,'rb',3,-3],80:[4,9,23,'raggc',-5,6,1.31],
  84:[8,8,17,'ggac',-1,5],88:[6,9,22,'arrb',3,-8],92:[10,5,12,'ag',2,-7]
}
const reelLevel=b=>b<9?.05+.021*(b-3):inside(b,45,52)?.074+.029*(b-48):b===93?.13:inside(b,33,44)||inside(b,65,88)?.273:.257
const colour=b=>b<9?780+(b-3)*1750:inside(b,48,52)?1120+(b-48)*1300:inside(b,89,93)?14600-(b-89)*2340:13500

// Break pressure
breaks: score((hit,b)=>{
  if(!lines[b])return
  let t=0
  for(const word of lines[b].split(' ')){
    const [start,n,d=n]=word.slice(1).split('.').map(Number)
    splice(hit,t,word[0],start,n,d,reelLevel(b),0,.5,undefined,colour(b))
    t+=d
  }
})

// Double exposure
air: score((hit,b,j)=>{
  if(!lines[b]||[8,24,32,40,44,52,64,74,80,88,92,93].includes(b))return
  const start=[0,16,8,0,16,0,8,16][j]
  splice(hit,0,'D',start,16,16,b<9||b<53&&b>44?.038:.123,0,.57)
})

// Reset the hands at the start of every burst
shred: score((hit,b)=>{
  if(!bursts[b])return
  const [at,d,count,word,start,end,power=1.12]=bursts[b]
  const src={r:['R',12],a:['A',4],c:['C',12],b:['B',9],g:['A',7],k:['B',0]}
  for(let i=0;i<count;i++){
    const x=i/count, pos=d*x**power, dt=d*((i+1)/count)**power-pos
    const [id,n]=src[word[i%word.length]]
    splice(hit,at+pos,id,n,1,dt*.97,reelLevel(b)*(i%3?.7:.93),start+(end-start)*x,.5+.13*Math.sin(9*x),i)
  }
})

// Kick reinforcement where the cut needs a longer, torn tail
jaw: score((hit,b)=>{
  const hits={9:[0],13:[0,6],17:[0,8],19:[0,8],20:[0,6],21:[0,6,10],22:[0,12],23:[0],24:[0],
    25:[0,6,12],26:[2,8,14],27:[4,10],29:[0,10],30:[4,10],32:[0],
    33:[0,8,14],34:[0,6],35:[0,6,14],36:[4],37:[0,6],38:[0,13],39:[0,6],40:[0],
    41:[0,10],42:[4,12],43:[0,8],44:[4],53:[0],57:[0],59:[0],60:[0],61:[0,8],64:[0],
    65:[0,6,8],66:[0,6,12],67:[0,6],68:[0],69:[0],70:[8],71:[0,8],72:[0,6],
    73:[0,7,12],74:[0],75:[0,6],76:[4],77:[0,10],78:[0,6],79:[0,6,12],80:[0],
    81:[0,10],82:[0,6],83:[0,6],84:[0],85:[0,6],86:[0,6],87:[0,6],88:[0],89:[0],93:[0]}
  for(const t of hits[b]||[])hit(t,b>=65&&b<81?3.19:2.46,'cutjaw',inside(b,33,40)||inside(b,65,80)?.166:.116,
    {speed:t===6?1.13:b===93?.5:1,drum:'kick',attack:.001,release:.021})
})

// n is the displacement from F sharp. Use the brighter take only when
// the bass takes the foreground. The last two beats often belong to the kit.
const notes={
  5:[[1,24,0]],7:[[0,14,-4]],8:[[0,6,-2]],
  9:[[1,22,0]],10:[[10,4,7]],11:[[0,28,0]],13:[[0,29,-4]],15:[[1,13,-4]],16:[[1,8,-2]],
  17:[[.8,14,0]],18:[[2,6,7],[10,5,0]],19:[[1,19,0]],20:[[6,2,12],[9,4,0]],
  21:[[.5,12,-2]],22:[[0,8,-2],[11,4,5]],23:[[0,14,-2]],24:[[0,4,-5]],
  25:[[.75,16,0]],26:[[2,4,7],[8,4,0],[14,3.5,0]],27:[[4,4,7],[10,9,0]],
  29:[[0,8,-4],[10,4,8]],30:[[0,15,-4]],31:[[0,6,-2],[9,5,-2]],32:[[0,5,-5]],
  33:[[1,6,0],[8.4,4,0],[14,1.6,12]],34:[[0,13,0]],35:[[0,4,0],[6,6,3],[14,3,0]],
  36:[[4,4,0],[10,5,-5]],37:[[0,13,-4]],38:[[0,3,-4],[5,3,8],[10,4,-4]],
  39:[[0,6,-2],[6.7,8,-2]],40:[[0,3,-5]],41:[[0,22,0]],42:[[9,4,7]],
  43:[[0,12,0]],44:[[0,6,0]],49:[[0,27,-4]],51:[[0,13,-2]],52:[[0,4,-5]],
  53:[[1,27,-4]],55:[[0,23,3]],56:[[11,4,7]],57:[[.8,20,-2]],58:[[7,6,5]],
  59:[[0,22,0]],60:[[8,5,-5]],61:[[0,15,0]],62:[[0,9,0],[11,4,7]],63:[[1,11,-2]],64:[[0,3,-5]],
  65:[[1,4,0],[8.5,10,0]],66:[[6,3,12],[12,7,0]],67:[[6,9,0]],68:[[0,5,0],[7,5,-5]],
  69:[[0,14,-4]],70:[[0,4,-4],[8,6,8]],71:[[0,6,-2],[8,6,-2]],72:[[0,8,-5]],
  73:[[.63,5,0],[7,3,12],[12,5,0]],74:[[1,3,0]],75:[[.6,12,-5]],76:[[4,7,-5]],
  77:[[.5,19,-4]],78:[[6,6,-4]],79:[[.5,9,-2],[12,3,5]],80:[[.5,3,-5]],
  81:[[.9,21,0]],82:[[9,6,7]],83:[[.6,20,0]],84:[[9,4,0]],85:[[0,21,-4]],
  86:[[9,6,3]],87:[[.6,15,-2]],88:[[.52,5,-2]],89:[[.8,27,0]],91:[[0,14,0]],92:[[.3,8,-5]],93:[[1,26,0]]
}
// Sub and tearing harmonics
pressure: score((hit,b)=>{
  const rip=inside(b,17,44)||inside(b,61,88)
  const level=b<9?.085:inside(b,45,52)||b>=93?.082:rip?.127:.119
  for(const [t,d,n] of notes[b]||[])hit(t,d,rip?'cutmotor':'cutdepth',level,
    {speed:rate(n),attack:.015,release:.064,cutoff:rip?3470:1140})
})

// A second print of the F sharp, all rasp above 235 Hz.
// Let a longer vowel through, then catch it on a moving head.
throat: score((hit,b)=>{
  const stabs={
    30:[[4,2,-4],[10,3,-4]],32:[[0,4,-5]],
    33:[[.4,5,0],[8,2,0],[14,1,0]],34:[[1,10,-12]],36:[[5,3,0],[10,4,-5]],
    37:[[0,6,-4],[10,3,-4]],38:[[0,2,-4],[4,2,-4],[8,1.5,-4],[11,1,-4],[13,1,-4]],
    40:[[0,3,-5]],44:[[2,4,0]],
    63:[[8,3,-2]],65:[[.3,5,0],[8,6,0]],66:[[6,3,0],[12,3,0]],
    68:[[0,4,0],[6,7,-5]],69:[[0,12,-4]],70:[[0,3,-4],[8,6,-4]],
    71:[[0,4,-2],[8,5,-2]],72:[[1,7,-5]],
    73:[[0,3,0],[7,2,0],[12,3,0]],74:[[0,4,0]],75:[[1,9,-5]],76:[[4,6,-5]],
    80:[[0,3,-5]],84:[[8,3,0]],88:[[0,3,-2]]}
  for(const [t,d,p] of stabs[b]||[])hit(t,d,'cutgrind',b<65?.068:.086,{
    speed:rate(p),begin:t===0?0:t>7?.29:.102,attack:.006,release:.026,cutoff:2820,pan:t>7?.59:.42})
  if(b===35||b===67||b===79)for(let i=0;i<6;i++){
    hit(10+i*.82,.57,'cutgrind',.064,{speed:rate((b===79?-2:0)-i*1.5),begin:.13,attack:.003,release:.012,pan:i%2?.63:.37,cutoff:3410})
  }
})

// A broken transmission. Let the first syllable hang in the air,
// bring back the entire breath at half distance in the eye of the storm.
signal: score((hit,b)=>{
  const phrases={
    1:[1,85,.113,1],9:[.3,113,.154,1],17:[.3,96,.131,1.003],29:[1,36,.114,.84],
    41:[.3,49,.132,1],45:[.3,117,.155,1],53:[0,91,.146,1.002],
    61:[.15,49,.123,1],69:[.35,31,.108,.84],77:[0,47,.119,.841],
    81:[.26,100,.164,1],89:[0,123,.137,1]}
  if(!phrases[b])return
  const [at,d,g,speed]=phrases[b]
  hit(at,d,'cutveil',g,{speed,attack:.18,release:.52,cutoff:b<9?2480:4590})
})
  .sixty({i:1,ii:0,mix:.38,hiss:0}).postgain(1.09)
  .orbit(1).room(.23).size(3.1).delay(.16).delaytime(tick*6).delayfeedback(.31)

// Vapour
haze: score((hit,b)=>{
  const beds={1:'void',5:'ache',9:'void',13:'ache',17:'void',21:'lift',25:'void',
    29:'ache',33:'void',37:'ache',41:'void',45:'void',49:'ache',51:'lift',53:'ache',
    55:'void',57:'lift',59:'void',61:'void',65:'void',69:'ache',73:'void',77:'ache',
    79:'lift',81:'void',85:'ache',87:'lift',89:'void',93:'void'}
  if(!beds[b])return
  const n=inside(b,33,40)||inside(b,65,76)?.088:inside(b,53,60)||inside(b,81,88)?.194:.16
  const d=({25:48,41:56,61:49,73:21,93:51})[b]||(beds[b+2]?36:84)
  hit(0,d,'cut'+beds[b],b===93?.09:n,{attack:.047,release:.56,hcutoff:171})
})

// Re-pitch grains from the first vowel. These two short jabs come back
// inside the violent passage, where the sustained vocal has disappeared.
ghost: score((hit,b)=>{
  const echoes={6:[6,2],10:[10,0],14:[10,0],18:[8,0],22:[8,-2],26:[2,0],27:[4,0],
    34:[8,-5],35:[8,-5],38:[4,-2],40:[8,0],44:[8,-5],48:[6,0],50:[10,0],
    54:[10,0],58:[10,-2],62:[10,0],66:[4,0],68:[2,7],70:[8,0],72:[10,-2],
    73:[0,0],74:[0,0],75:[0,-5],76:[0,-5],82:[10,0],86:[10,0],90:[10,0]}
  if(!echoes[b])return
  const [at,p]=echoes[b]
  for(const i of [0,1])hit(at+i*2,1.29,'cutveil',b<9||b===48||b===50?.061:.105,
    {begin:.123,speed:rate(p+(i?12:7)),pan:i?.62:.4,attack:.008,release:.027,hcutoff:410,cutoff:3330})
})
  .lofi({bits:12,rate:2,squash:.67})
  .orbit(2).delay(.29).delaytime(tick*3).delayfeedback(.4).room(.17).size(1.7)

// Doppler
radar: score((hit,b)=>{
  const p={2:[8,-12],8:[11,0],16:[11,0],24:[9,-5],32:[13,-12],44:[11,-12],
    47:[4,-5],52:[12,0],60:[8,0],64:[11,-12],74:[12,0],80:[10,-5],88:[12,0],94:[0,-12]}
  if(!p[b])return
  const [at,n]=p[b]
  hit(at,44,'cutping',b<9||b>=93?.043:.063,{speed:rate(n),pan:b%3?.67:.35,attack:.013,release:.44,cutoff:3130})
})
  .overtime({mode:2,length:3,mix:.24}).postgain(1.19)

// Torn metal
shock: score((hit,b)=>{
  if([9,17,25,33,37,41,45,53,61,65,73,81,89,93].includes(b))
    hit(0,30,'cutfall',b===45||b===93?.076:.139,{speed:b===33||b===65?.69:1,attack:.002,release:.14,pan:.47,drum:'crash'})
  if([8,24,32,52,64,80,88].includes(b))
    hit(-1,17,'cutfall',.103,{speed:-2.35,attack:.009,release:.07,pan:.61,hcutoff:338})
})
