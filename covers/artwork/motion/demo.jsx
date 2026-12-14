// SPDX-License-Identifier: AGPL-3.0-or-later
import {scene} from '../../../lib/scene'
import print from '../prints/demo.jpg'

export default scene({
  print, fps: 12,
  band: 'bass',
  cues: ['kick', 'bass', 'drums'],
  curve: [[1,.55],[9,.9],[25,.64],[33,1],[49,.77],[65,.5]],
  fragment: `
// Clay stop-motion. Both hubs advance the same tape, but the winding
// reel gradually slows while the radius of the supply reel shrinks.
vec3 expose(vec2 p,vec3 c) {
  float beat=bar*4.;
  float thump=sat(1.24*audio+.16*cue);
  float click=sat(1.3*bands.y+.5*bands.z);
  // Resolve all moving parts in print space before sampling the texture.
  // Implicit mip levels are undefined inside divergent shader branches.
  vec2 sampleAt=p;
  bool left=p.x<360.;
  vec2 hub=left ? vec2(292.,485.) : vec2(426.,477.5);
  vec2 d=p-hub;
  if(length(d)<18.) {
    float progress=sat(bar/64.);
    float rate=left ? 1.+.16*progress : 1.31-.16*progress;
    float a=t*2.58*rate;
    vec2 pos=mat2(cos(a),-sin(a),sin(a),cos(a))*d;
    sampleAt=mix(p,hub+pos,1.-smoothstep(15.,18.,length(d)));
  }
  // The soft play key beds into its shadow. Pin the neighbouring keys.
  vec2 key=p-vec2(270.,317.);
  float press=band(-33.,33.,6.,key.x)*band(-25.,25.,5.,key.y);
  sampleAt+=press*click*(.14*key-vec2(0.,5.));
  // Move the tape through its window. The loose end flicks on each beat.
  if(p.y>552.) {
    float flex=spot(p,vec2(383.,654.),vec2(56.,57.))*smoothstep(552.,622.,p.y);
    float x=sin(.032*(p.y-552.)-tau*beat*.5)*(4.+13.*thump+14.*bands.z);
    sampleAt+=vec2(x,6.*cos(tau*beat*.5))*flex;
  }
  // Punch the clay speaker cone out slightly, leaving the shell in place.
  vec2 cone=p-vec2(144.,466.);
  float grille=spot(p,vec2(144.,466.),vec2(55.,76.));
  sampleAt-=cone*grille*thump*.31;
  // Each letter gets a turn on one beat of the bar.
  vec2 letter=vec2(272.+58.*floor(fract(bar)*4.),427.);
  vec2 local=p-letter;
  float pop=spot(p,letter,vec2(26.,27.))*click;
  sampleAt+=pop*(vec2(0.,10.)-local*.31);
  c=photo(sampleAt);
  float shine=spot(p,vec2(319.+85.*fract(bar*2.),481.),vec2(9.,14.));
  float windowMask=band(329.,393.,2.,p.x)*band(465.,498.,2.,p.y);
  c=screen(c,vec3(.68,.31,.18)*shine*windowMask*(.18+.78*bands.z));
  float led=spot(p,vec2(475.5,338.),vec2(19.,18.));
  float pool=spot(p,vec2(475.5,338.),vec2(48.,46.));
  return screen(c,vec3(1.,.39,.12)*(led+.39*pool)*(.29+1.37*thump));
}
`,
})
