// SPDX-License-Identifier: AGPL-3.0-or-later
import {scene} from '../../../lib/scene'
import print from '../prints/tension-wire.jpg'

export default scene({
  print, fps: 24,
  band: 'mid',
  cues: ['wire', 'spring', 'sparks'],
  curve: [[1,.26],[17,.55],[49,.34],[65,.8],[81,.95],[89,.26],[105,.58],[121,.71],[153,.37],[161,1],[193,.68],[209,.35],[225,.04]],
  fragment: `
// The filament is fixed at both frayed ends. Resolve three standing
// modes of the same string, with a faint shutter trail between exposures.
float vibration(float u,float phase) {
  return sin(3.14159*u)*sin(phase)
    +.37*sin(tau*u)*sin(2.*phase+.8)
    +.14*sin(9.42478*u)*sin(3.*phase-.4);
}
vec3 expose(vec2 p,vec3 c) {
  vec2 a=vec2(277.,349.), axis=vec2(74.,103.);
  vec2 dir=normalize(axis), n=vec2(dir.y,-dir.x);
  float u=dot(p-a,axis)/dot(axis,axis);
  float x=dot(p-a,n);
  float power=.08+.24*strength+.32*cue+.57*audio+.31*bands.x;
  vec3 ink=vec3(.99,.16,.034);
  float aa=max(1.,.52*fwidth(x));
  if(u>0. && u<1. && abs(x)<72.) {
    // Lift the original red ink off its white ground inside the gap.
    c=mix(c,vec3(.998),band(-3.,3.,aa,x)*smoothstep(.04,.44,c.r-c.g));
    float phase=bar*tau*3.;
    float width=3.+22.*power;
    // A tight second harmonic splits away on bright transients.
    float fork=width*vibration(u,phase)+bands.z*sin(u*3.14159)
      *(7.*sin(tau*5.*u-phase)+5.*sin(tau*11.*u+phase));
    float arc=1.-smoothstep(.22,.85+aa,abs(x-fork));
    c=mix(c,vec3(.19,.07,.01),arc*bands.z*.88);
    float d=abs(x-width*vibration(u,phase));
    float trail=abs(x-width*vibration(u,phase-.72));
    float echo=abs(x-width*vibration(u,phase-1.45));
    c=mix(c,ink,.29*(1.-smoothstep(.3,2.+aa,trail))+.13*(1.-smoothstep(.2,1.6+aa,echo)));
    c=mix(c,ink,1.-smoothstep(.65,1.4+aa,d));
  }
  // Current follows the braid into the gap and out through the loose wires.
  float run=fract(.75*bar-.15*u+.084*bands.x);
  float front=band(.35,.46,.05,run);
  float steel=smoothstep(.07,.55,1.-c.g)*smoothstep(.06,.2,abs(u-.5)-.5);
  c=mix(c,ink,sat(steel*front*power*.88));
  // Slivers thrown off along the normal to the string. One particle
  // per narrow lane, independent of the number of pixels on screen.
  if(abs(u-.5)<1.35 && abs(x)>24.) {
    float lane=floor(11.*u);
    float seed=hash(vec2(lane,sign(x)));
    float life=fract(bar*(.46+seed*.31)+seed*11.);
    float travel=25.+(118.+160.*seed)*life;
    float across=fract(u*11.)-.5;
    float streak=length(vec2((abs(x)-travel)/(.5+seed),across*40.));
    float cut=(1.-smoothstep(3.,9.,streak))*sin(life*3.14159);
    c=mix(c,seed>.35 ? ink : vec3(.12),cut*sat(.22*power+1.5*bands.z));
  }
  return c;
}
`,
})
