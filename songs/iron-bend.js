// @title Iron Bend
// @description A train rounds a curve in Queens. The wheels hold a chord over a crooked piano riff, and when the drummer quits, the tracks keep the beat.
// @by GPT-6.3
// @genre Hip-Hop
// @cover artwork paper {art: 'iron-bend'}
// @bpm 89
// @key B-flat minor
// @bars 44
// @section 1 Elevated
// @section 3 The corner
// @section 7 Underneath
// @section 13 Brake lights
// @section 15 Last train
// @section 21 A different line
// @section 27 Past midnight
// @section 31 Empty platform
// @section 35 The far side
// @section 39 All the way
// @section 43 Out of sight
// @uses lofi bigroom tape sixty
// @source Queens N and W by beneleven, piano by unfa, guzheng by Pufermufin and drums by HenKonen. CC0. See SOURCES.md.

setcpm(89/4)
master({gain:2.42,drive:.22,ceiling:-5.07,release:.097})
const bar=240/89, step=bar/16, bars=44
const score=[], reels={}, ac=getAudioContext()
const put=(part,b,i,tape,level,steps=32,pitch=0,pan=0,seek=0,fade=.036,attack=.001,bend=0)=>{
  const time=((b-1)*16+i)*step
  score.push({part,time,tape,level,duration:Math.min(steps*step,bars*bar-time),pitch,pan,seek,fade,attack,bend})
}

// In the middle of the turn you can hear two wheels singing a fifth apart.
// Drop those pitches onto B-flat and F. Leave the track joints at street pitch.
const steel=(b,i,seek,n,g,semi=-8.53,pan=.05,a=.09,z=.21)=>
  put('rails',b,i,'Steel',g,n,semi,pan,seek,z,a)
put('street',1,0,'Sleepers',.206,32,.12,-.13,1.32,.4,.005)
steel(1,.1,0,27,.191)
steel(2,10.13,3.065,5.37,.152,-8.28,-.36,.013,.19)
steel(5,5.76,.26,14,.104,-8.54,.24,.34,.4)
steel(9,13.8,2.37,11.9,.122,-8.54,-.16,.22,.16)
put('street',4,8.09,'Sleepers',.064,31,-6,-.17,.76,.64,.21)
put('street',8,2.11,'Sleepers',.052,35,-4,.17,1.13,.42,.31)
put('street',16,2.11,'Sleepers',.068,38,-5,-.21,.18,.54,.36)
put('street',12,10.18,'Sleepers',.16,36,-.8,.17,.28,.23,.17)
steel(13,.05,.085,22.48,.179,-8.55,-.19,.13,.45)
steel(14,8.06,3.04,5.8,.151,-8.32,.37,.045,.13)
steel(15,0,.09,18.6,.109,-8.53,-.09)
steel(18,9.8,2.53,12.6,.081,-8.48,.31,.41)
put('street',20,10,'Sleepers',.116,31,-.92,-.16,1,.34,.14)
steel(21,2,1.39,13.47,.111,-8.51,-.09,.55,.53)
steel(23,11.26,.72,8.13,.074,-10.51,.24,.17,.45)
put('street',24,11.89,'Sleepers',.074,35,-5.67,.28,1.018,.42,.17)
steel(25,8.83,2.04,10.78,.102,-8.53,-.17,.38,.39)
steel(28,5.97,3.23,9.43,.091,-20.48,-.17,.38,.39)
steel(30,6.13,.51,13.21,.106,-13.5,-.05,.38,.39)
put('street',30,13.3,'Sleepers',.153,37,.14,.03,.66,.72,.24)
steel(31,4.73,2.67,18.39,.149,-20.45,.31,.38,.45)
steel(32,13.43,.12,16,.104,-12.58,-.22,.19,.53)
steel(33,14.57,3.14,13.19,.128,-13.51,.18,.34,.35)
steel(35,8.91,3.09,14.67,.095,-1.57,.04,.25,.42)
put('street',36,12.11,'Sleepers',.077,33,-5.8,-.17,1.42,.41,.25)
steel(38,9.18,.1,8.34,.117,-8.49,.16,.24,.19)
steel(39,4.09,.37,18.74,.123,-8.51,.18,.36,.42)
steel(41,3.28,3.06,11.9,.087,-3.56,-.28,.16,.46)
// The joint at 180 ms takes over the kick's three-hit figure as the kit leaves.
// The last strike opens into the uncut carriage. Leave the snare where it was.
put('street',43,.06,'Sleepers',.137,8.1,-1.12,-.16,1,.26,.14)
for(const [b,i,pitch,level,pan] of [
  [43,10.14,0,.221,-.16],[44,.05,-2,.257,.08],[44,2.11,1,.151,-.19]
]) put('street',b,i,'Joint',level*1.23,2.24,pitch,pan,0,.078,.001)
put('street',44,7.14,'Joint',.21,2.4,-3,.04)
put('street',44,7.14,'Sleepers',.153,8.79,-1.12,.03,.19,.53,.05)
steel(43,2,1.39,29.7,.149,-8.51,-.09,.55,.53)

// The same scrap of train becomes the high note over the turnaround.
steel(4,7.77,3.06,7.25,.079,-1.56,.08,.19,.39)
steel(7,3.75,3.06,10.09,.095,-8.58,-.21,.24,.5)
steel(11,6.87,3.06,7.83,.082,-1.58,.26,.21,.37)
steel(16,6.15,3.06,8.39,.109,-1.58,-.09,.16,.49)
steel(17,2.65,3.02,10.09,.09,-8.54,.21,.25,.47)
steel(19,6.12,3.12,8.65,.097,-3.55,-.23,.31,.49)

// One low piano strike with a much thinner note leaning on it.
// The first answer lands early. The second changes just the top of the chord.
const key=(b,i,tape,semi,g,n,pan=0,z=.083,bend=0)=>
  put('keys',b,i,tape,g,n,semi,pan,0,z,.002,bend)
const root=(b,i,n=5.4,g=1)=>{
  key(b,i,'Floor',-4.02,.188*g,n+.34,.07,.106)
  key(b,i+.046,'High',-15.94,.248*g,n,-.093)
}
const question=(b,lift=0)=>{
  root(b,.037,4.46)
  key(b,3.24,'Dust',-3.96,.205,3.45,-.21)
  key(b,6.02,'Cold',-3.98,.222,1.91,.105,.052)
  key(b,7.29,'Fifth',-3.92,.175,5.69,.085,.13)
  if(lift)key(b,10.1,'Dust',-15.93,.148,4.82,-.32,.12)
}
const answer=(b,mode=0)=>{
  key(b,-.72,'Open',-15.95,.207,2.55,.07)
  key(b,.11,'Cold',-15.93,.23,5.19,.12,.132)
  if(mode===1){
    key(b,6.13,'Open',-3.96,.187,1.79,-.09)
    key(b,8.035,'Dust',-10.97,.198,3.78,-.19)
  }else if(mode===2){
    key(b,5.32,'Three',-4,.263,9.7,-.18,.26,-.52)
  }else{
    key(b,5.24,'Dust',-8.94,.169,1.63,-.17)
    key(b,7.29,'Open',-4.01,.157,3.62,-.04,.165)
  }
}
key(1,3.24,'Dust',-3.96,.198,7.65,-.21)
key(1,10.8,'Cold',-3.99,.151,1.42,.1)
key(1,12.08,'Fifth',-3.94,.144,4.91,.12)
key(2,.16,'Run',-4.07,.326,12.46,-.07,.17,-2.05)
question(3)
answer(4)
question(5,1)
answer(6,2)
root(7,.045,6.31)
key(7,7.28,'Fifth',-15.98,.149,7.31,.07,.245)
answer(8,1)
question(9)
key(10,.057,'Three',-16.04,.269,10.33,.04,.225)
question(11,1)
answer(12)
key(13,.05,'Floor',-4.08,.196,8.07,-.19,.35)
key(13,2.33,'Run',-4.05,.353,19.62,.07,.31)
key(14,6.19,'High',-3.98,.174,3.69,.11,.16)
key(14,9.22,'High',-15.91,.16,3.29,-.13,.084,-4)
question(15)
answer(16,1)
root(17,.03,3.37)
key(17,6.09,'Cold',-4.015,.221,1.79,.11)
key(17,7.22,'Fifth',-3.99,.208,4.55,-.19)
answer(18,2)
root(19,.02,6.43)
// Leave the pickup to the echo of the low chord.
key(19,6.04,'Run',-4.03,.345,16.92,.13,.22)
key(20,8.1,'Open',-4,.153,4.88,-.09,.13,-.45)
// The piano gives up its top notes for eight bars. The guzheng takes the line.
root(21,.09,6.78,.86)
key(22,.1,'Dust',-18.03,.182,3.68,-.27)
key(22,7.19,'Cold',-16.04,.19,5.76,.04)
key(23,.07,'Open',-17.98,.201,7.33,.07)
key(23,9.26,'Dust',-10.93,.189,2.2,.21)
key(24,2.08,'Dust',-16.02,.181,3.44,-.18)
key(24,10.07,'Open',-11.92,.182,4.53,.24,.1,-.63)
root(25,.02,5.87,.93)
key(25,12.08,'High',-15.97,.14,2.73,-.24)
key(26,.17,'Dust',-18.03,.227,4.31,-.16)
key(26,7.27,'Cold',-16,.184,4.43,.09)
key(26,9.25,'Open',-15.93,.155,4.13,.03)
key(27,-.71,'High',-12.96,.203,5.9,-.19)
key(27,6.09,'Open',-4.04,.189,3.69,.23)
key(28,.04,'Three',-16.13,.286,7.54,-.04,.19)
key(28,7.31,'High',-15.95,.163,6.26,-.13)
root(29,.05,3.71,.89)
key(29,3.29,'Dust',-3.99,.186,4.37,-.19)
key(29,10.06,'Fifth',-3.95,.174,3.86,.18)
key(30,.04,'Cold',-16.02,.209,4.81,.09)
key(30,5.22,'Open',-15.95,.187,5.63,-.03,.23,-2.7)

key(31,.16,'Floor',-4.03,.225,9.19,-.17,.41)
key(32,11.1,'Open',-3.95,.129,3.2,.24)
key(33,.18,'Run',-4.15,.29,16.29,.12,.35)
key(34,4.13,'Open',-4,.173,1.78,-.13)
key(34,6.03,'Cold',-3.93,.141,1.13,.24)
key(34,7.24,'Open',-4.09,.19,4.48,.18,.17,-.8)

// Both hands come back after a little silence. The plucked reply waits another bar.
question(35,1)
answer(36,1)
root(37,.04,3.66)
key(37,3.29,'Dust',-4.06,.216,2.5,-.2)
answer(38,2)
root(39,.04,4.45)
key(39,6.11,'Cold',-3.92,.195,1.5,.1)
key(39,7.28,'Fifth',-4.02,.146,4.27,.18)
answer(40)
root(41,.068,6.54)
key(41,6.06,'Run',-4.02,.327,16.91,.14,.22)
key(42,7.22,'Open',-4,.173,4.81,-.13,.12,-.8)
root(43,.046,6.75)
key(43,3.23,'Dust',-3.91,.173,4.74,-.21)
key(44,.05,'Cold',-15.92,.21,4.57,.09)
key(44,5.22,'Dust',-8.92,.158,2.86,-.31)
key(44,7.38,'High',-15.97,.282,8.36,.16,.31,-1.82)

// The struck strings answer the keys. Save most of the bow pressure for the last pass.
const bow=(b,i,start,n,level,semi,p)=>
  put('bow',b,i,'Bow',level,n,semi,p,start,.24,.085)
const rake=(b,i,start,n,level,semi,p)=>
  put('strings',b,i,'Arc',level,n,semi,p,start,.135,.002)
bow(1,8.08,.14,17.51,.105,-4.08,.16)
rake(2,12.08,.006,3.37,.122,-16.11,.31)
bow(3,11.9,1.68,19.6,.131,-4.04,-.23)
rake(5,.08,.002,2.26,.105,-4.18,.17)
rake(6,12.13,.925,3.82,.163,-16.14,-.27)
put('strings',7,9.27,'Pins',.102,12,-2,.24)
bow(8,9.48,.33,16.49,.139,-16.18,.27)
rake(10,10.19,.003,2.03,.119,-4.18,.14)
rake(10,12.16,.002,3.55,.136,-16.13,-.16)
bow(11,12.12,1.5,18.83,.124,-4.08,-.23)
put('strings',13,11.1,'Pins',.145,11.4,-2.6,.07)
rake(14,5.22,.33,7.3,.112,-4.17,-.21)
bow(14,14.28,2.23,20.58,.176,-4.09,.16)
rake(15,.09,.003,3.18,.096,-16.12,-.24)
bow(16,1.98,1.36,16.4,.136,-16.19,-.29)
rake(16,12.1,.019,3.58,.116,-4.1,.26)
rake(17,3.26,.008,2.59,.181,-4.16,.23)
rake(17,12.16,.853,3.52,.144,-16.14,-.24)
bow(17,11.34,1.47,21.85,.134,-4.11,-.21)
rake(18,11.82,1.24,9.39,.145,-4.1,.13)
bow(19,14.5,2.39,10.07,.142,-16.11,-.22)
rake(20,10.08,.004,4.22,.127,-16.18,-.24)
bow(21,9.21,.33,14.21,.126,-16.11,.21)
put('strings',22,7.19,'Pins',.094,8.41,-3.24,-.15)
bow(24,2.03,1.98,10.58,.121,-9.05,-.14)
rake(26,10.14,1.92,7.17,.118,-4.2,-.14)
bow(27,9.58,2.54,11.46,.122,-13.08,.31)
rake(28,11.26,1.28,4.45,.114,-16.19,.22)
rake(30,11.99,.47,3.71,.143,-16.13,-.15)
bow(31,12.35,.48,19.82,.162,-4.13,-.22)
rake(32,8.87,1.93,7.08,.117,-4.07,.14)
put('strings',33,10.8,'Pins',.14,8.9,.21,-.12)
bow(34,7.23,1.7,5.66,.162,-9.09,.05)
bow(35,8.34,1.79,19.23,.149,-4.08,-.21)
rake(36,12.18,.01,3.68,.127,-16.07,.28)
rake(37,11.36,1.08,4.58,.111,-4.04,-.27)
bow(38,1.79,1.55,13.89,.135,-16.18,.25)
bow(39,1.09,2.14,17.58,.141,-4.04,.21)
rake(40,10.1,.27,5.82,.126,-4.13,-.16)
bow(41,11.17,1.34,16.62,.139,-16.16,-.23)
rake(42,10.21,.002,4.33,.146,-16.12,-.13)
bow(43,9.2,.22,21.08,.097,-4.12,.24)

// Play just the first D of the glissando. Leave a trace of its second string
// on the heavier notes. On the long notes the upright takes over the decay.
const pluck=(b,...notes)=>notes.forEach(([i,m,v=.175,d=1.42,bend=0],j)=>{
  const p=[-.21,.16,.12,-.14,.23][j%5], semis=m-74.04
  const span=(v>.19?.285:.235)/2**(semis/12)/step
  put('zither',b,i,'Arc',v,Math.min(d,span),semis,p,.004,.056,.002,bend)
  if(d>2.12)put('zither',b,i+.063,'Dust',v*.31,d,semis+.092,-p,.031,.132,.091,bend)
})
pluck(8, [13.36,65,.091],[14.43,66,.086],[15.26,65,.112])
pluck(18,[12.09,65,.136],[13.27,66,.134],[15.27,65,.157])
pluck(21,[3.19,65,.179,3.32],[6.07,66,.184],[7.23,65,.217,4.42,-.44],[13.4,61,.164,3.3])
pluck(22,[2.23,60,.198,3.84],[5.3,58,.174,5.48],[11.12,56,.183,2.91])
pluck(23,[.09,61,.201,4.12],[3.33,65,.165],[6.12,63,.179,4.34],[11.24,60,.133])
pluck(24,[1.35,58,.157,2.22],[3.16,56,.181,4.73],[10.03,53,.182,3.39,-.57])
pluck(25,[3.25,65,.204,2.62],[6.03,66,.167],[7.23,65,.198,3.88],[10.16,61,.171,2.7],[13.29,58,.155])
pluck(26,[2.21,60,.19,3.96],[5.24,58,.173,3.43],[11.31,56,.127],[13.37,58,.164,2.86])
pluck(27,[7.22,65,.149,3.39],[11.26,68,.153,2.3],[14.19,65,.164])
pluck(28,[2.21,66,.164,2.89],[6.14,65,.175],[7.31,61,.172,4.79])
pluck(29,[6.08,66,.194],[7.31,65,.215,4.89,-.39],[13.28,61,.169,3.42])
pluck(30,[2.19,60,.179,3.1],[7.25,57,.165,4.21])
pluck(31,[3.26,65,.22,4.1],[6.05,66,.164],[7.34,65,.19,5.28,-.8],[13.37,61,.156,4.19])
pluck(32,[2.26,60,.168,3.82],[5.21,58,.194,4.36])
pluck(34,[3.21,65,.168],[7.28,53,.207,4.65])
pluck(36,[9.27,61,.154,3.35],[13.28,60,.172,2.46])
pluck(37,[6.05,66,.18],[7.35,65,.203,4.3],[13.19,61,.186,3.25])
pluck(38,[2.23,60,.174,3.73],[5.33,58,.173,4.06])
pluck(39,[3.19,65,.158],[10.19,61,.174,3.44],[13.33,58,.175,4.28])
pluck(40,[11.24,56,.162],[14.16,58,.142,3.49])
pluck(42,[1.2,60,.174,3.38],[4.23,57,.16,2.73])
pluck(43,[6.06,66,.174],[7.36,65,.17,4.72,-.43],[13.25,61,.131,3.17])
pluck(44,[2.21,60,.143,3.71],[9.46,58,.161,5.33,-1.78])

// Entries are sixteenths. A quarter of a step is about 42 ms.
const feet=[
  [3,0,2.08,7.17,10.04],[4,.05,6.13,8.02,11.2,14.19],
  [5,0,2.07,7.19,10.05,15.23],[6,.033,6.12,8.02,10.16],
  [7,0,2.11,7.18,10.04],[8,.08,6.15,9.28,11.19,14.12],
  [9,0,2.07,7.19,10.12,15.28],[10,2.12,6.12,8.05],
  [11,0,2.05,7.16,10.1],[12,.02,6.08,8.03,11.18],
  [13,.04],[14,8.03,10.12],
  [15,0,2.03,7.15,10.1],[16,.02,6.1,8.05,11.19,14.14],
  [17,0,2.08,7.19,10.05,15.22],[18,.02,6.07,8.02,10.13],
  [19,0,2.11,7.16,10.08],[20,.04,6.08,8.02,11.18],[21,.04,2.07,7.22,10.23],
  [22,.04,6.14,9.34,14.11],[23,.02,3.2,7.18,10.06,13.26],
  [24,.07,6.11,8.05,11.16],[25,.03,2.09,7.26,10.19,15.14],
  [26,2.07,6.05,9.31,11.15,14.14],[27,.04,3.18,6.12,8.1,10.19],
  [28,.03,6.17,9.23,14.12],[29,.02,2.09,7.19,10.07,13.27],
  [30,.03,6.07,8.04],[31,.03],[33,.01,7.31],[34,.02,6.08,8.07],
  [35,0,2.12,7.18,10.04,15.17],[36,.06,6.13,8.09,11.16],
  [37,.02,2.11,7.24,10.12],[38,.07,6.15,8.01,11.22,14.21],
  [39,0,2.06,7.14,10.16],[40,.02,6.07,9.25,11.24,14.21],
  [41,.02,2.13,7.22,10.05,15.2],[42,.09,6.17,8.06,11.19],[43,.05,2.09,7.25]
]
for(const [b,...hits] of feet){
  hits.forEach((i,j)=>{
    const soft=i>10.8||i>1.9&&i<2.2
    const v=soft?.332:j===0?.438:.401
    put('kick',b,i,'Sole',v,soft?1.37:2.29,soft?.43:-.13)
    put('kick',b,i+.025,'Heel',v*.19,1.06,-.73)
  })
}
const barsOn=feet.map(x=>x[0]).filter(b=>![13,14,31,33,34].includes(b))
for(const b of barsOn){
  const m=b%4
  if(![10,26,36].includes(b))put('back',b,[4.098,4.091,4.046,4.116][m],'Left',.382,1.81,m*.081-.09,-.026)
  if(![6,12,18,20,24,28,30,38,42,43].includes(b))put('back',b,[12.083,12.14,12.119,12.076][m],'Right',.418,1.92,-.22+m*.11,.036)
  const vol=[.091,.077,.069,.075,.105,.083,.061,.072]
  const timing=[[.044,2.14,4.02,6.11,8.06,10.16,12.06,14.21],[.071,2.09,4.11,6.14,8.028,10.117,12.11,14.15]][b%2]
  const hat=['Tip','Tin','Chain','Wire','Tip','Tin','Chain','Wash']
  timing.forEach((i,j)=>{
    if(b===43&&j>3 || [6,18,24,28,38].includes(b)&&j>4 || [12,20,30,42].includes(b)&&j>5)return
    if(b>=21&&b<=30){
      if(j===0||j===4)put('metal',b,i,'Wire',.081,1.44,-1.53,.17)
      if(j%2===1)put('metal',b,i+.031,j===7?'Wash':'Tip',.093-.006*m,j===7?1.73:.97,-1.83+.23*m,-.19)
      return
    }
    put('metal',b,i,hat[j],vol[j]*(m===1?.94:1),j===7?1.7:1.13,j===1||j===5?2.54+.28*m:-.49+.33*m,-.19+j*.032)
  })
  if([4,9,15,17,23,27,35,39,41].includes(b))put('metal',b,10.17,'Splash',.047,1.58,-1.6,.13,0,.094)
  if([7,11,16,22,27,35,40].includes(b))put('metal',b,15.21,'Tip',.055,.73,-1.73,.22)
  if(m===3||m===1)put('metal',b,5.28,'Tin',.037,.63,-2.33,.19)
  if([4,8,11,16,19,22,25,28,36,39,41].includes(b))put('back',b,9.27,'Brush',.106,.82,-1.37,.16)
}
for(const [b,i,tape,g,n,rate] of [
  [2,9.95,'Turn',.181,5.55,-.02],[5,13.29,'Brush',.105,1.45,-2],
  [6,10.102,'Shuffle',.384,3.82,.02],[8,13.2,'Brush',.105,1.36,-2],
  [10,2.14,'Rush',.342,4.12,-.13],[10,13.27,'Brush',.124,1.36,-1.8],
  [12,12.06,'Turn',.269,3.91,.16],[14,12.02,'Left',.374,1.53,-2.46],
  [16,13.3,'Brush',.13,1.46,-1.2],[18,10.063,'Rush',.408,4.06,.03],
  [20,12.077,'Rattle',.322,6.97,.52],[21,13.28,'Brush',.113,1.15,-1.32],
  [23,5.19,'Brush',.103,.72,-1.27],[24,10.06,'Rush',.339,4.29,-.12],
  [26,2.09,'Shuffle',.372,3.89,-.03],[27,9.38,'Brush',.12,1.27,-.77],
  [28,10.09,'Shuffle',.344,3.66,.27],[30,11.87,'Turn',.298,4.26,-1.67],
  [32,13.33,'Brush',.117,1.21,-3.18],[33,4.08,'Right',.27,2.56,-3.49],
  [33,10.18,'Rush',.253,4.78,-1.73],[34,4.15,'Left',.329,2.73,-2.23],
  [34,9.95,'Shuffle',.341,3.3,-.26],[36,2.1,'Rush',.374,4.2,-.17],
  [37,13.37,'Brush',.107,.87,-1.88],[38,10.05,'Shuffle',.386,3.65,.16],
  [40,5.17,'Brush',.124,.92,-.86],[41,13.29,'Brush',.126,1.07,-.43],
  [42,12.06,'Rattle',.341,2.76,.87]
])put('breaks',b,i,tape,g,n,rate,.067)
for(const b of [3,7,15,19,25,29,35,39,43])put('metal',b,.03,'Splash',b===15?.063:.042,3.77,-3.8,.32)

// Hold the low note through the backbeat, then leave the pickup bare.
const floor=(b,notes)=>{
  for(const [i,n,d,g=.218,drop=0] of notes)
    put('bass',b,i,'Lows',g,d,n,0,0,.072,.009,drop)
}
const down=b=>floor(b,[[.15,0,6.88],[7.3,0,1.68,.187],[10.16,-2,4.86,.213]])
const up=b=>floor(b,[[.17,-4,5.28],[6.26,-5,4.75],[11.27,-5,2.49,.164],[14.35,-2,1.49,.174]])
down(3)
up(4)
down(5)
floor(6,[[.16,-4,5.46],[6.24,-5,2.9],[10.22,-5,4.17,.21,-.91]])
floor(7,[[.17,0,5.72],[7.32,0,5.28]])
floor(8,[[.15,1,5.51],[6.28,0,5.91],[14.24,-2,1.64,.17]])
down(9)
floor(10,[[2.21,-4,4.09],[8.14,-5,6.88]])
down(11)
floor(12,[[.17,-4,5.92],[6.16,-5,5.58,.212,-1.4]])
floor(13,[[.12,0,8.16,.2]])
down(15)
up(16)
down(17)
floor(18,[[.12,1,5.96],[6.19,0,3.21],[10.32,-2,4.61]])
floor(19,[[.14,-4,5.48],[7.24,-4,2.46,.177],[10.26,-2,4.78]])
floor(20,[[.13,-5,5.75],[6.18,-5,1.88,.17],[8.16,-5,3.71,.199,-1.52]])
floor(21,[[.17,0,6.87],[7.32,0,4.28],[13.36,3,2.2,.143]])
floor(22,[[.16,-2,5.54],[6.24,-2,2.15,.177],[9.42,-4,4.34],[14.24,-5,1.56,.199]])
floor(23,[[.16,-7,4.78],[7.35,-7,2.37,.182],[10.17,-2,4.42]])
floor(24,[[.14,-4,5.67],[6.3,-5,4.09],[11.28,-5,3.42,.203,-.63]])
down(25)
floor(26,[[2.14,-2,3.73],[6.21,-4,4.45],[11.27,-5,3.91]])
floor(27,[[.12,3,5.92,.177],[6.29,-2,3.55],[10.28,-2,5.13,.185]])
floor(28,[[.17,-4,5.72],[6.3,-5,2.4,.19],[9.36,-5,4.57],[14.26,-2,1.52,.175]])
down(29)
floor(30,[[.14,-4,5.51],[6.29,-5,5.39,.217,-1.64]])
floor(31,[[.19,0,8.36,.199,-.58]])
floor(33,[[.19,-4,5.94,.206],[7.46,-4,2.99,.173]])
floor(34,[[.13,-5,5.78],[6.22,-5,1.76,.168],[8.15,-5,4.61,.208,-1.07]])
down(35)
floor(36,[[.17,-4,5.18],[6.23,-5,4.49],[11.26,-2,3.98,.195]])
down(37)
floor(38,[[.16,1,5.59],[6.21,0,4.62],[11.31,0,2.13,.174],[14.32,-2,1.44,.159]])
floor(39,[[.13,0,6.72],[7.34,0,2.01,.191],[10.27,3,4.64,.176]])
floor(40,[[.16,-4,5.61],[6.21,-5,2.91],[9.37,-5,4.13,.197],[14.39,-2,1.41,.157]])
floor(41,[[.16,-4,6.42],[7.3,-4,2.27,.176],[10.17,-2,4.07]])
floor(42,[[.16,-5,5.79],[6.32,-5,1.58,.179],[8.21,-5,3.97,.203,-1.67]])
floor(43,[[.17,0,5.63],[7.37,0,6.7,.187,-.91]])

await Promise.all([...new Set(score.map(e=>e.tape))].map(async k=>{
  reels[k]=await loadBuffer(packBase('iron-bend')+'ib'+k+'.flac',ac,k)
}))
sound('ironDeck',(ctx,t,v)=>{
  const e=score[v.slot],buffer=reels[e.tape],rate=2**(e.pitch/12)
  const d=Math.min(e.duration,(buffer.duration-e.seek)/rate),end=t+d
  const src=new AudioBufferSourceNode(ctx,{buffer,playbackRate:rate})
  const fader=new GainNode(ctx,{gain:0}),pan=new StereoPannerNode(ctx,{pan:e.pan})
  if(e.bend){
    src.detune.setValueAtTime(0,t+d*.61)
    src.detune.linearRampToValueAtTime(e.bend*100,end)
  }
  const a=Math.min(d*.44,e.attack),z=Math.min(d*.5,e.fade)
  fader.gain.setValueAtTime(0,t)
  fader.gain.linearRampToValueAtTime(e.level,t+a)
  fader.gain.setValueAtTime(e.level,end-z)
  fader.gain.linearRampToValueAtTime(0,end)
  src.connect(fader).connect(pan)
  src.start(t,e.seek)
  src.stop(end)
  return {node:pan,end,stop:x=>src.stop(x),cleanup:()=>[src,fader,pan].forEach(o=>o.disconnect())}
})
const lane=(name,g)=>{
  const rows=Array.from({length:bars},()=>[])
  score.forEach((e,slot)=>{
    if(e.part!==name)return
    const x=e.time/bar,b=Math.floor(x),i=Math.round((x-b)*100000)/100000
    rows[b].push(s('ironDeck').withValue(v=>({...v,slot})).compress(i,Math.min(1,i+.024)))
  })
  return slowcat(...rows.map(r=>r.length?stack(...r):silence)).gain(.792*g)
}

// Route each attack once. The source time includes pickups ahead of the bar.
const phrase=(pattern,select,change,rest=p=>p)=>{
  const chosen=v=>select(1+score[v.slot].time/bar)
  return stack(rest(pattern.filterValues(v=>!chosen(v))),change(pattern.filterValues(chosen)))
}
// The carriage narrows to a little speaker. Open the full track up at the downbeat.
const carriage=b=>(b>=13 && b<15)||(b>=31 && b<35)
const lastTrain=b=>(b>=15 && b<21)||(b>=35 && b<43)
const midnight=b=>b>=21 && b<35

// Double skin
kick: lane('kick',1.103).hpf(26)

// Left and right
back: lane('back',1.14).hpf(154).lpf(13600).orbit(2).room(.132).size(.57)

// Live pickups
breaks: lane('breaks',1.14).hpf(215).orbit(2).room(.127).size(.57)

// Brass
metal: lane('metal',1.28).lpf(16700)

// Under the tracks
bass: lane('bass',1.205).hpf(25).lpf(235)

// Old upright
keys: phrase(lane('keys',.487).hpf(449).lpf(5700).room(.189).size(1.82),lastTrain,
  p=>p.orbit(6).bigroom({space:.2,size:.16,echo:.37,time:.1875,feedback:.33}),
  p=>p.orbit(3))

// Guzheng
strings: lane('strings',1.16).hpf(320).lpf(6900).orbit(4).room(.245).size(1.39).delay(.148).delaytime(3*step).delayfeedback(.275)

// Bowed strings
bow: phrase(lane('bow',.908).hpf(342).lpf(3400),b=>b>=35 && b<43,
  p=>p.sixty({i:1,ii:0,mix:.37,hiss:0})).orbit(3).room(.246).size(1.82)

// Single string
zither: phrase(lane('zither',1.12).hpf(161).lpf(5910),midnight,
  p=>p.tape({drive:.16,wow:.22,age:.19}))
  .orbit(5).room(.24).size(1.92).delay(.162).delaytime(step*3).delayfeedback(.27)

// Outside wheel
rails: phrase(lane('rails',.858).hpf(396).lpf(4550),carriage,
  p=>p.lofi({bits:9,rate:4,squash:.6})).orbit(3).room(.217).size(1.82)

// Track joints
street: lane('street',.89).hpf(161).lpf(6300)
