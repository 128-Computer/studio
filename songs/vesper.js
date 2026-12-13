// @title Vesper
// @genre UK Garage
// @bpm 124
// @key D minor
// @bars 96
// @by GPT-6.3
// @cover artwork ultra {art: 'vesper'}
// @section 1 Night air
// @section 9 On the stairs
// @section 17 Come back
// @section 33 Catch your breath
// @section 41 Pulse for pulse
// @section 53 Too late
// @section 69 All the lights
// @section 77 The long way home
// @section 89 In dreams
// @uses sixty bigroom
// @source Kristin Hughes reads Echo by Christina Rossetti for LibriVox. Groove MIDI Dataset, Google LLC (CC BY 4.0). Room Takes. Details in SOURCES.md.

setcpm(124/4)
master({gain:2.715,drive:.29,ceiling:-6.05,release:.079})
const bar=240/124, step=bar/16, total=96, ratio=n=>2**(n/12)
const ctx0=getAudioContext(), bank={}, score=[], kicks=[]
const points=(t,row)=>{
  let i=1
  while(i<row.length && row[i][0]<t) i++
  if(i===row.length) return row[i-1][1]
  const [a,v]=row[i-1], [b,w]=row[i]
  return v+(w-v)*Math.max(0,(t-a)/(b-a))
}
// A single rubato curve for the piano, the singer and the low string.
// In the break they get almost an eighth of a second behind the drummer.
const lean=[[1,0],[2,65],[3,17],[4,49],[5,6],[7,-12],[8,32],[9,6],[12,17],[15,-12],[16,28],[17,1],[21,-6],
  [24,13],[25,-9],[29,4],[32,-16],[33,2],[35,-12],[37,6],[39,-8],[40,16],[41,57],[42,84],[43,26],[44,-22],
  [45,35],[46,95],[47,117],[48,27],[49,-8],[50,-26],[51,30],[52,69],[53,-6],[56,6],[57,26],[60,-11],[62,7],
  [65,-22],[68,34],[69,4],[72,-14],[74,-9],[76,22],[77,-7],[80,9],[83,-16],[85,-5],[87,12],[89,62],[91,27],[94,104],[96,178]]
const at=(b,i=0)=>bar*(b-1)+step*i+points(b+i/16,lean)*.001
const paths={}
const use=(k,path)=>{paths[k]=path+'.wav'}
for(const k of ['Step1','Back0','Back2','Wire1','Foot0','Foot1','Foot3','Shake0','Shake1','Stick2','Low1','Sweep0','Ride1','HarpD4','HarpA4']) use(k,'/packs/room-takes/rt'+k)
use('Snap','/packs/afterhours/ahSnap')
use('Cloud','/packs/afterhours/ahCloud')
for(const k of ['night','pulse','speak','dreams','breath']) paths[k]='/packs/echo-readers/rrH'+k[0].toUpperCase()+k.slice(1)+'.flac'
const anchors=[49,51,53,55,57,61,63,65,67,69,73,75,77,79,81]
const names=['C','Cs','D','Ds','E','F','Fs','G','Gs','A','As','B']
const sampleFor=(m,v)=>{
  const root=anchors.reduce((a,k)=>Math.abs(k-m)<Math.abs(a-m)?k:a)
  const noteName=names[root%12]+(Math.floor(root/12)-1)
  const color=v<.58?'Felt':v<.76?'Warm':v<.94?'Clear':'Bright'
  const key='rtUpright'+noteName
  use(key,'/packs/room-takes/'+key)
  return [key,m-root]
}
const play=(part,time,key,weight,len=5,pitch=0,pan=0,from=0,a=.002,r=.034,glide=0)=>{
  if(time>=0 && time<total*bar) score.push({part,time,key,weight,len,pitch,pan,from,a,r,glide})
}

// Drummer 1, session 1 take 5 and session 3 take 7, Google Groove MIDI Dataset.
// Hundredths of a sixteenth, limb, velocity. Preserve the little double hits.
const kit=[
  [-20,3,65,-5,0,38,175,3,53,182,1,17,182,2,102,280,3,46,296,0,37,385,3,57,393,1,67,506,1,19,583,2,97,591,3,59,685,3,49,699,0,43,783,3,61,880,1,54,974,2,85,977,0,25,977,3,53,1077,0,35,1081,3,39,1173,3,59,1177,1,78,1289,1,26,1373,3,62,1374,2,107,1467,1,26,1469,3,51],
  [-38,3,62,-24,0,40,171,2,100,174,3,54,178,1,22,280,0,38,280,3,49,380,3,71,391,1,72,503,1,19,582,2,107,594,3,56,603,1,15,690,0,44,692,3,51,789,3,72,886,1,32,967,0,30,976,2,85,978,3,55,1075,3,50,1078,0,43,1169,3,77,1172,1,57,1269,1,31,1365,2,102,1372,3,64,1465,1,58,1468,3,54,1551,2,20],
  [-39,0,40,-33,3,49,79,1,14,158,2,102,170,3,55,172,1,19,271,0,40,273,3,43,378,1,46,388,3,48,461,0,29,553,2,100,578,1,91,578,3,96,682,1,43,752,2,20,772,1,29,877,0,29,885,3,77,955,1,20,959,2,102,1058,3,59,1153,2,17,1161,3,117,1203,1,76,1367,2,107,1368,3,105,1471,1,71],
  [-28,0,46,-24,3,106,80,1,16,162,2,92,168,3,46,179,1,19,267,3,46,268,0,40,376,3,88,383,1,66,568,2,100,570,3,64,662,3,53,667,1,35,762,3,54,765,0,29,964,3,54,968,2,102,1072,3,52,1075,0,44,1179,3,91,1180,1,61,1271,1,30,1372,2,105,1373,3,62,1458,1,66,1462,3,59],
  [-35,3,54,-23,0,38,60,1,19,166,3,56,172,1,22,178,2,100,266,3,49,275,0,44,375,3,83,388,1,69,484,1,30,578,3,62,587,2,100,678,3,61,682,1,74,783,2,17,786,3,93,973,0,28,983,2,95,989,3,64,997,1,26,1080,0,41,1092,3,55,1170,2,22,1193,3,86,1196,1,71,1303,1,21,1377,2,100,1392,3,99,1481,1,54,1487,3,69],
  [-30,2,27,-19,3,61,-14,0,36,66,1,22,172,2,102,181,3,75,183,1,26,261,0,42,280,3,62,364,2,22,382,1,56,384,3,64,482,1,21,561,2,100,578,3,81,584,1,19,671,3,56,673,0,39,762,3,64,868,1,22,950,2,92,953,3,76,954,0,25,1057,3,57,1071,0,40,1160,3,84,1174,1,72,1270,1,33,1365,2,105,1373,3,88,1469,1,70],
  [-37,0,40,-24,3,64,77,3,30,170,3,58,171,2,102,265,3,68,282,0,48,366,3,79,481,3,123,573,0,45,573,3,76,575,2,97,678,3,47,784,3,49,866,0,37,876,3,108,972,3,97,973,2,95,1069,3,80,1172,0,53,1179,3,108,1278,3,45,1356,0,46,1370,2,95,1370,3,101,1477,3,75],
  [-31,0,53,-23,3,77,178,2,100,195,3,53,279,0,46,388,3,65,393,1,102,495,1,31,589,2,102,600,3,64,674,1,51,703,3,62,776,2,27,783,0,40,802,3,57,871,1,40,975,2,97,981,1,35,982,3,65,1074,0,46,1172,2,17,1182,3,94,1193,1,76,1296,1,35,1387,2,105,1393,3,63,1482,1,62],
  [-31,0,53,-23,3,77,178,2,100,195,3,53,279,0,46,388,3,65,393,1,102,495,1,31,589,2,102,600,3,64,674,1,51,703,3,62,776,2,27,783,0,40,802,3,57,871,1,40,975,2,97,981,1,35,982,3,65,1074,0,46,1172,2,17,1182,3,94,1193,1,76,1296,1,35,1387,2,105,1393,3,63,1482,1,62],
  [-33,2,17,0,3,45,1,0,46,82,1,18,173,2,97,179,1,25,193,3,64,293,0,43,369,2,27,385,1,79,393,3,121,582,2,102,588,3,57,678,3,58,689,1,68,789,0,39,789,3,49,888,1,29,979,3,58,981,2,100,982,1,25,1083,0,49,1167,2,30,1186,1,76,1194,3,89,1288,1,36,1378,2,100,1383,3,51,1472,1,73],
  [-18,0,46,-14,3,48,77,3,42,172,2,100,178,3,73,276,0,45,361,2,17,380,1,77,389,3,84,487,3,44,581,2,102,583,3,73,689,1,55,793,0,43,797,3,46,886,3,46,985,2,100,991,3,79,1093,0,45,1189,1,72,1198,3,92,1292,1,34,1398,2,97,1400,3,70,1494,1,74],
  [-6,0,44,0,3,48,86,1,21,195,2,97,197,1,27,198,3,77,292,0,43,383,2,22,389,1,61,397,3,95,486,1,37,588,3,79,596,2,102,684,3,66,707,1,66,783,0,38,784,2,17,794,3,64,891,3,57,988,3,90,991,2,100,1080,3,93,1172,2,30,1173,3,80,1255,3,97,1357,3,84,1375,2,95,1447,3,115,1510,0,30],
  [-42,3,88,-28,2,60,-26,0,30,92,1,24,172,3,51,175,2,100,282,0,51,365,2,32,378,1,74,378,3,88,478,1,23,577,2,100,597,3,62,681,3,62,686,1,61,774,2,30,787,3,62,788,0,40,887,1,22,982,2,97,986,1,30,993,3,61,1080,0,49,1085,3,52,1172,2,25,1186,3,67,1200,1,59,1303,1,23,1378,2,100,1388,3,92,1477,1,51,1480,3,58],
  [-39,2,25,-31,3,56,-15,0,41,166,2,100,168,3,73,175,1,16,263,0,44,268,3,57,368,3,70,377,1,62,485,1,16,564,2,102,572,3,75,673,3,62,680,1,55,770,3,58,850,1,22,952,1,32,954,3,77,962,2,105,964,0,39,1064,0,41,1067,3,64,1147,2,22,1167,3,105,1173,1,65,1265,1,24,1355,2,97,1364,3,79,1459,3,64,1465,1,40],
  [-43,0,55,-35,3,53,53,1,18,157,2,95,166,1,25,171,3,63,258,0,54,280,3,52,374,1,64,377,3,72,479,1,26,558,2,97,580,3,66,673,1,64,675,3,58,754,2,22,776,3,64,870,1,20,964,2,97,967,0,34,967,3,68,973,1,26,1069,3,58,1076,0,45,1153,2,35,1164,3,72,1180,1,70,1286,0,40,1365,3,69,1369,2,97,1480,1,79],
  [-17,0,49,-10,3,76,82,1,26,177,2,92,182,3,110,273,1,30,371,1,19,466,3,113,480,0,52,559,1,87,582,2,102,662,1,33,761,0,55,763,3,111,770,2,20,854,1,29,957,1,29,973,2,95,1064,0,57,1164,1,96,1173,3,114,1371,2,97,1488,1,79],
  [-37,0,120,-28,2,48,55,2,24,155,2,118,269,2,37,345,2,34,365,0,97,461,2,31,553,2,106,662,2,66,765,0,87,767,2,49,862,2,69,963,2,123,1075,2,84,1172,0,84,1183,2,55,1288,2,55,1378,2,96,1493,2,55],
  [-33,0,103,-12,2,47,87,2,65,184,2,111,282,2,67,381,0,98,389,2,50,481,2,38,572,2,106,682,2,57,772,2,51,787,0,85,875,2,67,965,2,101,1071,2,79,1151,2,30,1176,0,98,1176,3,73,1263,3,101,1368,3,96,1458,3,112],
  [-41,0,127,176,2,127,315,2,26,350,2,40,366,0,127,382,2,55,486,2,47,566,2,112,693,2,46,757,2,37,786,0,127,795,2,42,885,2,51,971,2,88,1112,2,48,1165,2,30,1199,0,120,1200,2,53,1302,2,41,1396,2,101,1509,2,43],
  [-42,2,30,-10,0,118,-5,2,50,93,2,51,188,2,105,310,2,29,356,2,30,391,0,127,398,2,45,501,2,39,588,2,109,703,2,54,747,2,30,793,0,107,799,2,38,898,2,49,999,2,85,1101,2,52,1176,2,25,1196,3,127,1203,0,127,1297,2,30,1394,2,106,1507,2,28,1556,2,27],
  [-18,0,123,-10,2,40,82,2,19,182,2,100,302,2,44,355,2,27,380,2,47,382,0,119,494,2,50,573,2,104,696,2,49,732,2,30,784,2,43,786,0,116,891,2,51,979,2,122,1102,2,52,1132,2,27,1187,2,53,1189,0,127,1293,2,45,1381,2,92,1488,2,42,1533,2,25],
  [-24,2,32,-16,0,127,70,2,31,167,2,108,267,2,31,318,2,22,366,2,51,374,0,118,444,2,27,553,2,101,652,2,28,723,2,25,767,2,37,771,0,106,864,2,48,966,2,76,1064,2,52,1143,2,25,1168,3,127,1185,0,120,1278,2,23,1372,2,77,1472,2,122,1527,2,30],
  [-28,0,118,-24,2,29,172,2,102,303,2,35,334,2,30,384,0,121,397,2,48,503,2,30,591,2,96,704,2,49,744,2,22,789,0,110,803,2,41,901,2,41,994,2,99,1099,2,33,1142,2,25,1189,0,107,1202,2,27,1296,2,35,1394,2,100,1507,2,42,1537,2,25],
  [-15,0,92,-4,2,54,93,2,36,188,2,110,294,2,33,327,2,25,387,0,90,397,2,37,489,2,28,578,2,119,688,2,41,729,2,25,774,0,89,777,2,64,857,2,56,957,2,125,1061,3,103,1116,2,25,1153,0,125,1166,3,127,1267,2,48,1362,2,127,1470,2,38,1520,2,40,1551,0,127]
]
const power=[[5,.32],[8,.53],[9,.78],[15,.89],[16,.72],[17,1],[24,.91],[25,.95],[31,1],[32,.85],[33,.93],[39,1],[40,.58],[41,0],
  [45,.21],[49,.6],[51,.72],[52,.31],[53,1.02],[60,.93],[61,1],[66,1.02],[68,.82],[69,.99],[76,.91],[77,1.035],[84,.986],[85,.93],[88,.57]]
const stopAt={8:9,16:7.8,24:12.8,28:14,32:10,36:13,40:5,48:11,52:3,56:14,60:9,64:12.6,68:4,76:10,84:12,88:6}
const fourOn=b=>(b>=33&&b<40)||(b>=69&&b<85)
const kickAt=(t,g)=>{
  kicks.push([t,g])
  play('kick',t,'Step1',g,.31,-.34,0,0,.0004)
}
for(let b=5;b<=88;b++){
  if(b>=41&&b<45) continue
  const four=fourOn(b), level=points(b,power), thin=b<9||(b>=45&&b<53)
  const first=four?16:(b>=25&&b<=32)||(b>=53&&b<=60)?8:0
  const n=first+(b+((b>=53&&b<69)?3:7))%8, row=kit[n]
  const cutoff=stopAt[b]??16
  if(thin && b!==8 && b!==52) kickAt((b-1)*bar+.003,level*.81)
  if(thin && (b%2||b===50)) kickAt((b-1)*bar+step*2.81,level*.58)
  for(let j=0;j<row.length;j+=3){
    const x=row[j]/100,k=row[j+1],v=row[j+2],i=Math.round(x)
    if(x>cutoff) continue
    const swing=i%2 && !four?.16:0
    const t=(b-1)*bar+step*(i+swing+(x-i)*(k===0?.5:.82)+(four?.087:.095))
    if(k===0 && !thin){
      if(!four && (i===3 && ![18,22,25,31,55,62,66,86].includes(b) || i===10 || i>11)) continue
      const g=four?.74+.25*v/127:i===0?1:i===3?.57:.65+.31*Math.min(v/51,1)
      kickAt(t,g*level)
    }else if(k===1 && !four){
      const main=i===4||i===12
      if(main&&!thin) play('pin',t+.014,i===4?'Back2':'Back0',level*Math.min(1,v/75+.13),.26,.81,-.056)
      if(!main||thin) play('wood',t+.007,i===7?'Low1':v>43?'Stick2':'Wire1',level*v/117,.17,i%2?-.7:1.1,i%3?.29:-.36)
    }else if(k===2||k===3){
      if(k===2 && (thin||v<33) && i%2===0) continue
      const quiet=k===3
      const side=quiet?-.37:.32
      const id=quiet?'Shake'+(b+i)%2:'Foot'+[1,0,3][(b+j/3)%3]
      play('feet',t+(quiet?-.008:.005),id,level*(v/116)**.88*(quiet?.38:1.14),quiet?.108:.143,quiet?-2:1.09,side)
    }
  }
  if(!thin){
    for(const i of [4,12]) if(i<cutoff){
      const t=(b-1)*bar+i*step+[.014,.011,.022,.007,.015,.019,.009][b%7]
      if(four) play('pin',t-.006,'Back2',.86*level,.219,1.2,-.09)
      play('clap',t+.002,'Snap',level*(i===4?1:.83),.137,-1.27,.18,.003,.001,.045)
    }
    if(!four && !row.some((x,j)=>j%3===1&&x===0&&Math.abs(row[j-1])<44)) kickAt((b-1)*bar+.002,level*.92)
  }
}
for(const [b,i,v] of [[8,10,.6],[16,6,.77],[24,11,.48],[32,9,.66],[40,1,.44],[51,8,.65],[60,6,.57],[68,2,.79],[76,9,.71],[88,4,.58]]){
  play('brush',at(b,i),'Sweep0',v,1.3,-2,-.25,0,.02,.19)
}
for(const [b,i,v] of [[17,0,.81],[33,0,.61],[53,0,.72],[69,0,.85],[77,0,.9],[78,14,.35],[81,0,.79],[83,6,.4],[85,0,.42]]){
  play('brush',at(b,i),'Ride1',v,1.72,-4.5,.23,0,.001,.36)
}

// Two bars of harmony at a time. The last eight move the same top line
// over F and a descending bass. The last C finally resolves at 85.
const chords={
  d:[38,50,57,60,64,65],b:[34,46,53,57,60,62],g:[31,43,50,53,58,62],
  c:[36,48,55,58,62,64],a:[33,45,52,55,60,64],e:[40,48,55,60,62,67],
  f:[29,48,53,57,64,67],h:[33,45,52,55,58,61],s:[33,45,52,55,58,62],
  j:[34,46,53,57,62,65],p:[33,45,53,57,60,65],m:[38,50,57,62,65,69]
}
const changes=['dbgc','dbga','dbgc','bpgs','dbgc','jpag','dbsh','dbga','jpga','dbgc','femb','dbgd'].join('')
const left=(b,i,notes,vol,len,roll)=>{
  notes.forEach((m,j)=>{
    const touch=vol*(j===notes.length-1?1:j?.74:.93)
    const [id,p]=sampleFor(m,touch)
    const spread=(roll<0?notes.length-j-1:j)*Math.abs(roll)
    play('keys',at(b,i)+spread,id,touch,len*step,p,(m-60)*.016-.12,0,.003,Math.min(len*.046,.47))
  })
}
const gait=[[1.93,4.9,0,.96],[7.24,1.64,12,.63],[10.28,2.7,7,.76],[13.29,2.67,0,.82],
  [17.69,3.74,0,.96],[22.18,3.26,7,.8],[27.48,2.27,12,.62],[30.09,1.53,7,.63]]
const moving=[[.33,5.96,0,1],[6.19,1.71,12,.77],[9.21,3.77,0,.95],[14.13,1.43,7,.68],
  [16.22,5.7,0,.95],[22.33,3.11,12,.61],[26.25,2.59,7,.79],[29.23,2.39,0,.84]]
const drive=[[.21,7.43,0,1],[8.14,3.36,0,.92],[12.36,2.93,7,.78],[15.22,6.46,0,.96],[22.16,1.76,12,.61],[24.08,5.32,0,.92],[30.07,1.55,7,.7]]
for(let b=1;b<=96;b+=2){
  const tag=changes[(b-1)/2], [root,...voicing]=chords[tag]
  const tail=b<9||b>=89||b===41||b===43||b===45||b===47||b===49||b===51
  const high=b>=69&&b<85, turnaround=[15,31,39,51,59,67,75,83,87,95].includes(b)
  const dyad=voicing.slice(-2), inner=voicing.slice(1,4)
  if(tail){
    if(b!==51) left(b,b===1?1.54:b===45?4.3:b===95?1.23:.18,voicing,b<9||b>=89?.66:.76,b===95?25:17,.017)
    if(![1,41,47,91,95].includes(b)) left(b,19.35,inner,.54,6.3,-.014)
    if([5,43,47,49,89].includes(b)) left(b,26.21,dyad,.63,4,.013)
  }else{
    const opening=b<17?.74:high?.95:.85
    const ahead=[19,25,29,37,55,63,71,79,83].includes(b)
    left(b,ahead?-1.71:.09,voicing,opening,high?10.9:7.5,.008)
    if(![9,17,27,35,53,57,61,73,81].includes(b)) left(b,b%4===1?6.15:9.28,dyad,.64,3.37,-.011)
    if(![13,31,67,85].includes(b)) left(b,[23,55,63,79].includes(b)?14.08:18.19,inner,opening*.78,6.8,-.006)
    if(!turnaround) left(b,[17,25,57,65,77].includes(b)?25.16:26.21,dyad,.74,3.7,.01)
    if(high||b>=53&&b<67||b>=25&&b<32){
      const stabs=high?[2.07,10.19,14.03,22.13,27.18]:[6.13,15.24,22.16]
      for(const i of stabs){
        if(i>=16+(stopAt[b+1]??16)) continue
        for(const m of inner) play('chop',at(b,i)-.012,'reed',.63,.22,m,.17)
      }
    }
  }
  if((b>=9&&b<41)||(b>=53&&b<89)){
    const line=fourOn(b)?drive:[11,21,27,31,53,59,63,65,85].includes(b)?moving:gait
    for(const [i,d,p,g] of line){
      const limit=16+(stopAt[b+1]??16)
      if(i>limit-.7||b<17&&p===12||turnaround&&i>=24) continue
      const pitch=root+p
      play('low',at(b,i)-.012,'bass',g*(b<17?.76:1),Math.min(limit-i,d+.23)*step,pitch,0,0,.009,.043,p===12?-1.51:0)
    }
  }else if([5,7,41,45,49,89].includes(b)) play('low',at(b,1.05),'bass',.41,1.39,root,0,0,.16,.48)
  if(![3,9,11,17,19,33,51,53,55,73,85,93,95].includes(b)){
    const notes=[voicing[2],voicing[4]]
    notes.forEach((m,j)=>play('haze',at(b,j?.36:1.7),'hush',high?.89:tail?.52:.73,turnaround?2.8:4.18,m-65,j?.46:-.41,0,.55,.95))
  }
}
// Her falling turn. A different hand takes the last two notes on each pass.
const motif=[[.2,65,.92,5.42],[5.72,64,.71,1.6],[7.38,60,.64,4.2],[11.3,57,.67,3.2],[14.81,62,1,7.3]]
const tear=[[2.11,69,.67,2.5],[5.25,72,.79,3.75],[10.08,74,.96,6.4],[19.3,69,.7,2.4],[22.48,65,.57,4.1]]
const highTurn=[[.32,77,1,4.99],[5.83,76,.79,1.8],[7.69,72,.8,3.87],[11.16,69,.7,2.63],[14.29,74,1,8.12]]
const tailAnswer=[[3.38,69,.74,3.29],[6.61,72,.67,4.09],[13.26,67,.63,5],[22.23,64,.54,3.5],[26.41,65,.7,4.24]]
const phrase=(b,tune,g=1,harp=0)=>{
  tune.forEach(([i,m,v,d],j)=>{
    const [key,p]=sampleFor(m,v*g)
    if(harp!==2) play('right',at(b,i)+.018,key,v*g,d*step+.22,p,.21,0,.002,.21)
    if(harp&&(j%2===0||harp===2)) play('harp',at(b,i)-.013,m<67?'HarpD4':'HarpA4',v*g*(harp===2?1:.55),d*step+.19,m-(m<67?62:69),-.36,0,.003,.17)
  })
}
phrase(3,motif.slice(0,3),.83)
phrase(6,[[2.8,57,.68,2.4],[6.19,62,.88,6]],.87,2)
phrase(9,motif,.92,1)
phrase(13,tear,.78,2)
phrase(15,[[1.91,67,.53,2.7],[5.44,65,.9,4.63],[11.25,64,.75,4.8]])
phrase(19,tear)
phrase(23,tailAnswer,.87,2)
phrase(25,highTurn,.97)
phrase(29,tear,.96,1)
phrase(31,[[1.64,65,.76,4.47],[6.02,64,.72,4.5],[10.26,62,.84,6.8],[18.4,61,.69,3.8]])
phrase(35,motif,.89,2)
phrase(39,tailAnswer,.96)
phrase(43,tear,.73)
phrase(47,motif,.77,1)
phrase(50,[[.3,62,.59,7.2],[7.63,65,.71,3.8],[10.4,64,.85,4.29],[14.12,61,.73,8.97]])
phrase(55,tear,1,1)
phrase(61,[[1.98,69,.82,3.25],[5.3,72,.84,3.85],[11.24,74,.98,7.67],[23.17,72,.59,3.15],[26.3,69,.78,4.1]])
phrase(59,tailAnswer,.9,2)
phrase(63,tear,.97)
phrase(66,[[1.35,65,.74,3],[5.13,69,.87,3.2],[9.04,72,.83,4],[14.32,74,.93,6.8]])
phrase(69,highTurn,1.05,1)
phrase(71,tear,.94)
phrase(75,tailAnswer,.93,1)
phrase(77,[[2.16,69,.74,2.66],[5.4,72,.85,3.76],[10.07,77,.94,5.13],[19.58,76,.7,3.3],[23.11,72,.73,4.31]],1,1)
phrase(79,[[2.17,72,.79,2],[5.11,76,.92,4.63],[10.19,79,.9,4.87],[15.37,76,.69,4.12],[18.11,74,.74,6.17]],1,1)
phrase(81,highTurn,1.06)
phrase(83,[[1.91,74,.8,2.3],[5.01,77,1,3.74],[10.3,76,.79,2],[13.39,74,.95,8.1]])
phrase(85,motif,.83,2)
phrase(91,motif,.79)
phrase(94,[[2.71,57,.63,3.3],[8.32,62,.73,7.4]],.79,2)

// Until the last line, she never gets to finish the sentence.
const say=(b,i,name,g=1,offset=0,len=4,transpose=0,part='poem')=>{
  if(name==='dreams' && offset===0 && len>.9 && len<1) len=1.035
  play(part,at(b,i),name,g,len,transpose,0,offset,.009,len>1&&len<1.1?.087:.036)
}
say(1,.12,'night',.93)
say(7,6.33,'dreams',.9,0,.591)
say(12,5.4,'dreams',1,0,.625)
say(16,5.15,'dreams',1.04,0,.958)
say(20,10.15,'dreams',.83,.298,.351,.73,'cuts')
say(24,3.26,'dreams',.89,0,.59)
say(28,5.7,'dreams',.86,.64,.316,.16,'cuts')
say(32,4.01,'breath',.91)
say(36,6.27,'dreams',.86,0,.93)
say(40,8.11,'dreams',.75,0,.53,-.61,'cuts')
say(41,3,'pulse',.96)
say(43,3.01,'breath',.97)
say(45,7.2,'speak',1.03)
say(51,10.6,'dreams',1.09,0,.954)
say(60,6.1,'dreams',.96,0,.962)
say(64,2.26,'dreams',.9,.299,.35,.64,'cuts')
say(67,5.43,'dreams',.86,0,.58)
say(72,4.83,'dreams',.85,0,.95)
say(76,4.54,'dreams',1.03,0,.979)
say(86,2.14,'dreams',.88,.302,.349,.64,'cuts')
say(88,8.24,'dreams',.78,0,.61)
say(89,2.04,'dreams',1.06)
say(93,6.35,'speak',.82)
for(const b of [13,21,33,57,81]) phrase(b,motif,.75,2)
// Keep the word “dreams” for the last sentence on both arrangements.
for(const b of [52,56,60,68,76,80,84]) say(b,11.3,'dreams',.91,.30,.68,1.82,'cuts')

// Load only the piano notes that were touched. Name files by their full path.
await Promise.all(Object.entries(paths).map(async ([key,url])=>{
  bank[key]=await loadBuffer(url,ctx0,'vesper'+key)
}))
const sr=ctx0.sampleRate
// Make the room from the singer. Crossfade overlapping slices across the
// held F. The scattered playback positions repeat exactly when seeking.
const vowel=bank.Cloud
const breath=ctx0.createBuffer(2,sr*5,sr)
for(let c=0;c<2;c++){
  const dest=breath.getChannelData(c), data=vowel.getChannelData(c%vowel.numberOfChannels)
  for(let k=0;k<123;k++){
    const t=Math.round(sr*k*.041), dur=Math.round(sr*(.152+.015*Math.sin(k*11.7)))
    const offset=Math.round(sr*(.64+.22*Math.cos(k*4+c)))
    const rate=1+.006*Math.cos(k*.84+c*2)
    for(let j=0;j<dur&&t+j<dest.length;j++) dest[t+j]+=data[offset+Math.floor(j*rate)]*(.5-.5*Math.cos(2*Math.PI*j/dur))
  }
}
bank.hush=breath
const turn=ctx0.createBuffer(2,sr*3,sr)
for(let c=0;c<2;c++){
  const src=(bank.Cloud)
  turn.copyToChannel(src.getChannelData(c%src.numberOfChannels).slice(0,sr*3).reverse(),c)
}
bank.turn=turn
for(const b of [7,15,31,39,50,67,75,87]){
  play('lift',at(b,1.24),'turn',b===39||b===87?.49:.81,3.42,-3,.08,0,.4,.17)
}

// The bass reed carries three upper partials. A short glide into the first
// cycle of each high answer and the fading reed give the sub a soft attack.
const wave=(ctx,coef)=>ctx.createPeriodicWave(new Float32Array(coef.length),new Float32Array(coef))
const waves=new WeakMap()
const getWave=ctx=>{
  if(!waves.has(ctx)) waves.set(ctx,{
    bass:wave(ctx,[0,1,.26,.157,.024,.064,.021,.013]),
    reed:wave(ctx,[0,1,.18,.29,.157,.21,.076,.099,.061,.043,.063,.02,.017])
  })
  return waves.get(ctx)
}
const depth={low:.91,haze:.68,keys:.43,right:.21,chop:.51,hands:.29,singer:.16,double:.38,harp:.29,cuts:.19,lift:.5}
const curve=[[-.007,0],[.001,.83],[.02,1],[.069,.69],[.139,.27],[.213,.056],[.26,0]]
sound('vesperHead',(ctx,t,v)=>{
  const e=score[v.slot],{part,key,pitch,pan,weight,time}=e
  const synth=key==='bass'||key==='reed'
  const speed=ratio(pitch)
  const duration=synth?e.len:Math.min(e.len,(bank[key].duration-e.from)/speed)
  const end=t+duration
  const voice=synth?new OscillatorNode(ctx,{periodicWave:getWave(ctx)[key],frequency:440*ratio(pitch-69)}):
    new AudioBufferSourceNode(ctx,{buffer:bank[key],playbackRate:speed})
  const amp=new GainNode(ctx,{gain:0}), seat=new StereoPannerNode(ctx,{pan})
  const around=depth[part]?kicks.filter(([s])=>s>time-.27 && s<time+duration+.009):[]
  const shape=new Float32Array(Math.ceil(duration*500)+1)
  const count=shape.length-1
  for(let j=0;j<=count;j++){
    const x=j*duration/count
    let duck=0
    for(const [s,g] of around) duck=Math.max(duck,g*points(time+x-s,curve))
    const gate=Math.min(1,x/e.a,(duration-x)/e.r)
    const decay=key==='reed'?Math.exp(-10*x):key==='bass'?.74+.26*Math.exp(-x*5):1
    shape[j]=weight*gate*decay*(1-Math.min(.98,(depth[part]??0)*duck))
  }
  amp.gain.setValueCurveAtTime(shape,t,duration)
  if(e.glide){
    voice.detune.setValueAtTime(100*e.glide,t)
    voice.detune.linearRampToValueAtTime(0,t+.079)
  }
  if(key.startsWith('late') && key!=='late0'){
    for(let j=0;j<=32;j++) voice.detune.linearRampToValueAtTime(11*Math.sin(j*1.93),t+j*duration/32)
  }
  voice.connect(amp).connect(seat)
  if(synth) voice.start(t)
  else voice.start(t,e.from)
  voice.stop(end)
  return {node:seat,end,stop:when=>voice.stop(when),cleanup:()=>[voice,amp,seat].forEach(n=>n.disconnect())}
})
// Keep pickups at their real times even when they cross a section boundary.
const lane=(part,gain)=>{
  const rows=Array.from({length:total},()=>[])
  score.forEach((e,slot)=>{
    if(e.part!==part) return
    const p=e.time/bar, j=Math.floor(p), x=Math.round((p-j)*100000)/100000
    rows[j].push(s('vesperHead').withValue(v=>({...v,slot})).compress(x,Math.min(1,x+.024)))
  })
  return slowcat(...rows.map(r=>r.length?stack(...r):silence)).gain(gain)
}
const sweep=(...knots)=>signal(t=>points(1+Number(t),knots))
const air=(p,n,wet,size,echo=0)=>p.orbit(n).room(wet).size(size).delay(echo).delaytime(3*step).delayfeedback(.35)

// Foot of the stairs
kick: lane('kick',.296).lpf(sweep([5,430],[9,2800],[17,7600],[39,6300],[45,490],[52,800],[53,7600],[85,6100],[88,680]))

// Backbeat
pin: air(lane('pin',.196).hpf(175).lpf(8350),1,.131,1.32)

// Two palms
clap: air(lane('clap',.087).hpf(510).lpf(7120),1,.172,1.32)

// Ankle
feet: lane('feet',.139).hpf(2840).lpf(8100)

// Stick chatter
wood: air(lane('wood',.146).hpf(238).lpf(4970),2,.19,1.6,.091)

// Cajón into kit
hands: lane('hands',.101).hpf(366).lpf(7150)

// The chair moves
brush: air(lane('brush',.119).hpf(530).lpf(7400),1,.185,1.32)

// Under the floor
low: lane('low',.212).hpf(27).lpf(sweep([5,118],[15,290],[22,480],[30,226],[38,719],[41,118],[52,130],[58,340],[65,580],[68,237],[77,720],[86,273],[89,127]))

// Felt to open lid
keys: air(lane('keys',.151).hpf(126).lpf(sweep([1,2700],[9,4630],[23,5920],[38,3540],[45,4820],[53,3770],[69,6910],[78,8350],[88,3150])),3,.205,2.94,.045)

// Falling fifth
right: air(lane('right',.248).hpf(225).lpf(7330),3,.286,2.94,.162)

// Left of the piano
harp: air(lane('harp',.178).hpf(285).lpf(3980),4,.326,3.45,.215)

// Reeds
chop: air(lane('chop',.059).hpf(305).lpf(sweep([25,690],[34,1440],[52,520],[66,1470],[68,630],[78,2470],[84,1140])),5,.18,1.32,.118)
  .sixty({i:1,ii:0,mix:.32,hiss:0})

// Inside the last vowel
haze: air(lane('haze',.155).hpf(203).lpf(1930),6,.39,4.17)
  .sixty({i:1,ii:0,mix:.41,hiss:0})

// Come back
poem: air(lane('poem',.262).hpf(133).lpf(7950),7,.145,1.62,.079)

// A mouthful of notes
cuts: lane('cuts',.153).hpf(223).lpf(5120).orbit(8)
  .bigroom({space:.24,size:.21,echo:.25,time:.1875,feedback:.41})

// Too late
singer: air(lane('singer',.488).hpf(167).lpf(10470),9,.233,2.82,.13)

// Up the stairs
double: lane('double',.202).hpf(350).lpf(4980).orbit(10)
  .bigroom({space:.38,size:.37,echo:.33,time:.25,feedback:.42})

// Reverse breath
lift: air(lane('lift',.157).hpf(362).lpf(5480),6,.29,4.17)
