// SPDX-License-Identifier: AGPL-3.0-or-later
import {scene} from '../../../lib/scene'
import plate from '../prints/silver-halide.jpg'

import print from './silver-halide.jpg'

// Grow the crystal once, not on each frame. Red stores coverage, green is
// distance from a seed along its branches, blue selects that colony's phase.
function grow() {
  const sheet=document.createElement('canvas')
  sheet.width=720
  sheet.height=1600
  const g=sheet.getContext('2d')
  g.fillStyle='black'
  g.fillRect(0,0,sheet.width,sheet.height)
  g.scale(2,2)
  g.lineCap='round'
  let seed=326
  const random=()=> (seed=seed*16807%2147483647)/2147483647
  function branch(x,y,angle,length,radius,depth,age,phase) {
    const count=Math.max(4,Math.ceil(length/3))
    const step=length/count
    let a=angle
    let side=random()<.5?-1:1
    for (let i=0;i<count;i++) {
      const u=i/count
      a+=(angle-a)*.17+(random()-.5)*(.72+.07*depth)
      const nextX=x+step*Math.cos(a), nextY=y+step*Math.sin(a)
      const born=age+u*length
      g.strokeStyle='rgb(255,'+Math.min(255,Math.round(1.36*born))+','+phase+')'
      g.lineWidth=Math.max(.34,radius*(1-.82*u)*(.7+.6*random()))
      g.beginPath()
      g.moveTo(x,y)
      g.lineTo(nextX,nextY)
      g.stroke()
      // Silver grains crystallize around the stems, with smaller grains
      // clustered at the outside of a fork.
      if (depth>=2 && radius>.48) {
        g.fillStyle=g.strokeStyle
        for(let j=0; j<4; j++) {
          const v=Math.sin(i*78.43+phase*9.47+j*28.32+depth)
          const off=(radius+2.2)*v*v*(j%2 ? -1:1)
          const grain=.4+.86*Math.abs(v)
          g.fillRect(x+Math.sin(a)*off+v,y-Math.cos(a)*off,grain,grain)
        }
      }
      if (depth && length>5 && i>0 && random()<.39) {
        const size=length*(.19+.35*random())*(1-.57*u)
        branch(x,y,a+side*(.43+.77*random()),size,radius*.51,depth-1,born,phase)
        if (random()<.78) side=-side
      }
      x=nextX; y=nextY
    }
  }
  // Colonies fan out from the original cracks in the negative.
  for (const [x,y,angle,len] of [[152,183,-1.58,146],[155,151,-.65,124],
    [14,282,-.35,151],[118,398,-.88,106],[174,433,.32,102],
    [44,561,-.62,145],[138,658,.38,128],[61,792,-1.1,122],[225,790,-.55,93]]) {
    const phase=Math.floor(random()*255)
    for(let k=-1;k<=1;k++) branch(x,y,angle+k*.51,len*(.76+.35*random()),2.45,4,0,phase)
  }
  return sheet
}

export function adjustLayers(gl, mist, emulsion, frost) {
  const program=gl.getParameter(gl.CURRENT_PROGRAM)
  gl.uniform3f(gl.getUniformLocation(program,'layers'),mist,emulsion,frost)
}

function prepare(gl) {
  const program=gl.getParameter(gl.CURRENT_PROGRAM)
  gl.activeTexture(gl.TEXTURE2)
  gl.bindTexture(gl.TEXTURE_2D,gl.createTexture())
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR_MIPMAP_LINEAR)
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE)
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE)
  gl.texImage2D(gl.TEXTURE_2D,0,gl.RGB,gl.RGB,gl.UNSIGNED_BYTE,grow())
  gl.generateMipmap(gl.TEXTURE_2D)
  gl.uniform1i(gl.getUniformLocation(program,'crystal'),2)
  adjustLayers(gl,.85,1,.94)
}

export const locomotive = `
// Steam rises under pressure, then shears across the sky in the slipstream.
float vapor(vec2 q) {
  float a=noise(q);
  float b=noise(q*2.3+vec2(7.,a));
  return .54*a+.29*b+.17*noise(q*5.7+b);
}

// Each line of sight sees one stretch of passing light at a time.
// Use log distance so the shutter trails lengthen nearer the camera.
float shutter(float radius,float lane,float rate,float width) {
  float seed=noise(vec2(lane,7.));
  float phase=fract(log(max(1.,radius)/125.)*.94-t*rate+seed);
  return smoothstep(.04,.23,phase)*(1.-smoothstep(.26,.26+width,phase));
}

vec3 train(vec2 p,vec3 c,bool clean) {
  vec2 lamp=vec2(296.,340.);
  vec2 d=p-lamp;
  float r=length(d);
  float bass=bands.x, air=bands.z, horn=bands.y;
  float drive=.58+.28*strength+.25*bass;
  // A joint gives a short bump, then a damped recoil before the next axle.
  float wheel=t*2.84;
  float impact=fract(wheel);
  float bounce=sin(impact*10.)*exp(-impact*4.)*(5.+4.*bass);
  float roll=.015*sin(t*4.8)+.007*sin(t*10.7);
  vec2 ride=vec2(6.*sin(t*3.3)+2.*sin(t*8.3),bounce+1.7*sin(t*7.4));
  vec2 local=abs((p-vec2(307.,421.))/vec2(126.,212.));
  float engine=1.-smoothstep(.79,1.17,length(local));
  engine=max(engine,band(190.,459.,19.,p.x)*band(426.,632.,19.,p.y));
  engine=max(engine,band(250.,329.,8.,p.x)*band(177.,284.,14.,p.y));
  // Body, lamp and pilot travel as one piece. Leave the developed border fixed.
  float image=clean ? 1. : smoothstep(124.,247.,p.x);
  vec2 mount=ride+roll*vec2(-d.y,d.x);
  vec2 q=p-engine*image*mount;
  vec2 light=d-ride;
  float edge=1.-smoothstep(0.,14.,min(min(p.x,640.-p.x),min(p.y,800.-p.y)));

  // The bright platform and rail lines already in the negative rush past
  // the camera. Keep the horizon straight and the paper edges registered.
  float speed=image*(1.-engine)*(1.-edge)*(.23+.77*smoothstep(215.,442.,p.x));
  float rho=log(max(r,1.)/150.);
  float rush=sin(rho*9.-t*13.)+.45*sin(rho*16.-t*22.);
  // The long white shutter marks are straight scratches in the exposure.
  // Keep them registered while the background slides behind them.
  vec2 offset=normalize(d+vec2(.01))*speed*(1.7+1.9*drive)*rush;
  vec3 base=photo(q-offset);
  vec3 smear=photo(q-offset*1.75);
  float scratch=speed*smoothstep(.32,.9,c.g)*smoothstep(400.,500.,p.x);
  c=mix(mix(base,smear,.24*speed),c,scratch);
  if (speed>.001) {
    // Favor the lateral reflections. Fade the shutter over the sky and rails.
    float lane=atan(d.y,d.x)*35.;
    float shine=speed*smoothstep(260.,487.,p.x)*band(177.,577.,95.,p.y);
    float run=shutter(r,lane,1.35,.42);
    float glint=shutter(r,lane+13.,2.03,.19);
    float lightness=smoothstep(.18,.92,c.g);
    c*=1.+shine*(run-.33)*(.25+lightness*.46);
    c=screen(c,vec3(.94,.92,1.)*(.34*run+.22*glint)*shine*lightness);
    // Passing station lights seen through a short shutter.
    float side=(p.y-348.)/max(85.,p.x-175.);
    float line=exp(-abs(side+.183)*184.)+.67*exp(-abs(side-.237)*142.);
    float sweep=fract(t*1.92);
    float head=355.+420.*sweep*sweep;
    float beam=band(head-94.,head,14.,p.x);
    c=screen(c,vec3(1.,.95,.91)*beam*line*shine*(.73+.27*air));
  }

  // Parallel sleepers expand in perspective below the cowcatcher.
  if (p.y>622.) {
    float z=(p.y-567.)/240.;
    float phase=fract(1.45/z+t*4.6);
    float wood=band(.02,.24,.09,phase);
    float track=smoothstep(625.,695.,p.y)*band(177.,482.,26.,p.x-82.*z)*image;
    c*=1.-.44*wood*track;
    c=screen(c,vec3(.88,.76,.65)*track*band(.25,.32,.06,phase)*(.13+.12*bass));
  }

  // Backlit billows above the stack. Rolling fine eddies follow a slower plume.
  if(p.y<205. && p.x>186.) {
    float h=172.-p.y, age=max(0.,h)/172.;
    float axis=289.+age*age*136.+ride.x;
    float across=(p.x-axis)/(28.+age*92.);
    vec2 uv=vec2(across*2.,h*.024-t*2.86);
    float billow=vapor(uv+vec2(.45*sin(h*.048-3.*t),.3*cos(across*3.-t*2.)));
    float plume=(1.-smoothstep(.56,1.42,abs(across)+.29-billow*.46))*smoothstep(-7.,18.,h);
    float vaporLight=smoothstep(.24,.78,billow);
    c=mix(c,vec3(.9,.875,.85)*vaporLight,plume*(.42+.27*drive+.12*cue));
  }

  // Wheel steam jets out beside the pilot. The emulsion keeps its own colours.
  if (p.y>428. && p.y<715. && p.x>352.) {
    vec2 v=p-vec2(395.,557.);
    float life=sat(v.x/245.);
    float jet=spot(v,vec2(102.,28.*life),vec2(141.,23.+32.*life));
    float steam=vapor(vec2(.017*v.x-t*4.,.033*v.y+life*sin(3.*t)));
    c=screen(c,vec3(.92,.91,.93)*jet*smoothstep(.28,.75,steam)*(.26+.28*cue+.15*bass));
    float row=floor(v.y*.29);
    float seed=hash(vec2(row,21.));
    float head=fract(t*(.94+seed)+seed*12.);
    float dx=v.x-head*260.;
    float dy=mod(v.y,3.45)-1.7;
    float spark=band(-35.*seed,0.,3.,dx)*(1.-smoothstep(.15,1.,abs(dy)));
    c=screen(c,vec3(1.,.72,.45)*spark*band(48.,122.,12.,v.y)*(.28+.68*air)*sin(head*3.14159));
  }

  // Expose the existing lace of the film in waves. The sprocket holes stay put.
  if(!clean && p.x<292.) {
    float front=noise(p*.012+vec2(-.62*t,.44*t));
    float silver=smoothstep(.36,.84,c.g);
    float bath=band(.37,.56,.13,front)*(1.-smoothstep(140.,292.,p.x));
    vec3 tint=.55+.37*cos(vec3(0.,2.,4.)+p.y*.023+t*2.8+front*4.);
    c=screen(c,tint*bath*(.15+.43*silver+.16*air));
    c*=1.+(front-.5)*.32*(1.-image);
  }

  float hot=spot(light,vec2(0.),vec2(52.,47.)*(1.+.64*bass));
  float flare=spot(light,vec2(0.),vec2(122.+164.*horn,4.+6.*air));
  float streak=spot(light,vec2(0.),vec2(3.,74.));
  c=screen(c,vec3(1.,.96,.89)*(hot*(.18+.36*bass)+flare*(.18+.46*horn)+streak*cue*.18));
  float dust=hash(floor(p)+mod(floor(t*15.),237.));
  return c+(dust-.5)*.041;
}`

export default scene({
  print, plate, prepare, fps: 30,
  band: 'bass',
  cues: ["shutter","horn","silver","echo"],
  curve: [[1,0.54],[33,0.7],[49,0.82],[81,0.16],[97,0.43],[129,0.9],[161,0.36],[177,0.5],[193,0.94],[217,0.61],[241,0.84],[257,1],[273,0.32],[289,0.05]],
  fragment: locomotive + `
uniform sampler2D crystal;
uniform vec3 layers;

vec3 expose(vec2 p,vec3 unused) {
  // The camera keeps pace on the straight. A bank of vapour hides the
  // change in distance, with the headlight breaking through first.
  float cycle=t*tau/8.;
  float passage=.5-.5*cos(cycle);
  float nearTrain=smoothstep(.015,.82,passage);
  vec2 lamp=vec2(296.,341.);
  vec2 d=p-lamp;
  vec2 q=lamp+d/(1.+.105*nearTrain)+vec2(4.,-3.)*(1.-nearTrain);
  vec3 c=train(q,photo(q),true);
  float pool=spot(d,vec2(0),vec2(235.,274.));

  // Two sheets of mist cross the train at different speeds. The back
  // catches the lamp. The cool foreground veil absorbs the boiler detail.
  vec2 u=p*vec2(.006,.009);
  float eddy=noise(u*.87+vec2(.21*t,-.18*t));
  float rear=vapor(u+vec2(.63*t,eddy*1.7+.22*t));
  float front=vapor(u*1.68+vec2(1.4*t+rear,2.45*rear+.38*t));
  float wisps=noise(u*5.9+vec2(3.6*t,3.1*front+1.7*rear));
  float fog=smoothstep(.18,.88,.52*rear+.35*front+.13*wisps);
  float cloud=sat(1.08-nearTrain+.22*sin(2.*cycle+.9)-.12*bands.x);
  float dense=sat((.12+cloud*1.24)*(.24+1.25*fog)*pool);
  float ripple=noise(p*.092+vec2(t*4.,eddy*4.))-.5;
  float skim=spot(p,vec2(219.,502.),vec2(200.,238.))*smoothstep(.41,.74,front);
  float mist=layers.x*sat(dense+.46*skim);
  float light=spot(d,vec2(0),vec2(96.,84.)*(1.+.61*cloud+.22*bands.x));
  vec3 smoke=vec3(.76,.79,.84)*(.21+.59*fog+.095*ripple)+vec3(1.,.93,.83)*light*.38;
  c=mix(c,smoke,mist*(1.-.81*smoothstep(.76,1.,c.g)));
  c=screen(c,vec3(1.,.93,.86)*light*mist*(.32+.27*bands.y));

  if (p.x<365.) {
    // A capillary front advances from the torn margin and drains back.
    // Original pink edge, oil colours and bubbles stay in print coordinates.
    float top=spot(p,vec2(201.,48.),vec2(178.,110.));
    float foot=spot(p,vec2(182.,750.),vec2(185.,112.));
    float rim=116.+78.*cloud+66.*top+61.*foot+20.*sin(.019*p.y+cycle*2.);
    float vein=vapor(p*.021+vec2(.11*t,.13*t));
    float lip=p.x-rim+96.*(vein-.5)+49.*(rear-.5);
    float emulsion=1.-smoothstep(-54.,28.,lip);
    vec3 printColor=texture(layer,p/size).rgb;
    float chroma=max(max(printColor.r,printColor.b),printColor.g)-min(min(printColor.r,printColor.b),printColor.g);
    float fixedInk=1.-smoothstep(17.,122.,p.x);
    float colour=smoothstep(.045,.20,chroma)*(1.-smoothstep(5.,87.,lip));
    float film=max(fixedInk,max(.90*emulsion,colour));
    float lace=smoothstep(.49,.86,printColor.r)*smoothstep(.37,.65,printColor.g);
    film=max(film,lace*(1.-smoothstep(155.,252.,p.x))*(.63+.34*vein));
    vec3 oil=.6+.4*cos(vec3(1.,3.,5.)+lip*.16+vein*5.+cycle);
    float meniscus=exp(-abs(lip)*.065);
    float distanceFade=1.-smoothstep(290.,356.,p.x);
    c=mix(c,printColor,film*distanceFade*layers.y);
    c=screen(c,oil*meniscus*distanceFade*layers.y*(.34+.23*bands.z));

    // Read the pre-grown dendrites. Each colony develops along the actual
    // forks of the crystal, leaving a faint deposit behind the bright tips.
    vec2 frostUV=(p+vec2(.93,.57)*ripple)/vec2(360.,800.);
    vec3 grain=textureLod(crystal,frostUV,1.).rgb;
    float bed=textureLod(crystal,frostUV,3.4).r;
    float weight=grain.r;
    vec2 branch=grain.gb/max(.001,weight);
    float bloom=.5+.5*sin(cycle*1.58+branch.y*tau+.37*rear);
    float age=.045+.9*bloom+.11*bands.z-branch.x;
    float living=smoothstep(-.045,.045,age);
    float tip=exp(-abs(age)*23.);
    float glint=.5+.5*cos(branch.x*26.-t*4.3);
    vec3 salt=mix(vec3(1.,.71,.65),vec3(.8,.92,1.),branch.y);
    float deposit=.085+living*(.44+.22*glint)+.43*tip;
    c=screen(c,bed*layers.z*distanceFade*(.16+.32*bloom)*oil);
    c=screen(c,salt*weight*layers.z*deposit*distanceFade);
  }
  float grainNoise=hash(floor(p)+floor(t*12.))-.5;
  return c+.044*grainNoise*mist;
}`,
})
