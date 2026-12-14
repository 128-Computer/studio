// SPDX-License-Identifier: AGPL-3.0-or-later
import {scene} from '../../../lib/scene'
import print from '../prints/birdstrike.jpg'

export default scene({
  print, fps: 18,
  band: 'treble',
  cues: ['shred', 'jaw', 'shock'], decay: .145,
  curve: [[1,.08],[9,.42],[25,.78],[33,.95],[45,.08],[53,.66],[65,.45],[81,1],[89,.86],[93,.1],[97,0]],
  fragment: `
// Stray barbs torn from the ruff. Draw each with a shaft and cut vanes.
float barb(vec2 p,vec2 root,float lengthPx,float angle,float lift) {
  vec2 d=p-root;
  float s=sin(angle), c=cos(angle);
  vec2 v=mat2(c,-s,s,c)*d;
  float u=clamp(v.x/lengthPx,0.,1.);
  v.y-=u*u*lift;
  float edge=(.5-abs(.5-u))*lengthPx*.35;
  float cuts=smoothstep(.65,.95,fract((v.x-abs(v.y)*.88)*.18));
  float halfWidth=max(.9,edge*(1.-cuts*.86));
  return band(0.,lengthPx,1.,v.x)*(1.-smoothstep(halfWidth-.7,halfWidth+.7,abs(v.y)));
}
// Print a moving second colour through the paper and yellow separations.
// The ripped edges, black key tops and lettering stay in the top layer.
vec3 expose(vec2 p,vec3 c) {
  vec2 q=p-vec2(314.,248.);
  float r=length(q), power=.22+.58*strength+.28*audio+.34*cue;
  float yellow=smoothstep(.22,.66,c.g-c.b)*smoothstep(.48,.91,c.r);
  float paper=smoothstep(.38,.85,c.b);
  vec3 red=vec3(.95,.09,.016);
  float step16=floor(bar*16.);
  float grain=hash(floor(p*.55)+floor(bar*4.));
  // Two staggered ink passes slip on impacts. Hold the masthead and face still.
  float drive=sat(cue*.92+audio*.33)*(.42+.58*strength);
  float flip=mod(floor(bar*8.),2.)*2.-1.;
  float slip=drive*(4.+7.*strength);
  vec2 shift=vec2(flip*slip,slip*.53);
  vec3 offsetInk=photo(p-shift);
  vec3 opposite=photo(p+shift*.62);
  float mask=(1.-smoothstep(585.,634.,p.y))*smoothstep(70.,135.,length(p-vec2(208.,168.)));
  c=mix(c,red,mask*drive*.9*smoothstep(.42,.76,c.g-offsetInk.g));
  c=mix(c,vec3(.035),mask*drive*.76*smoothstep(.45,.72,c.r-opposite.r));
  if(p.y<627.) {
    // Radiating halftone rings, roughened at the edge like a split fountain.
    float wave=fract(r/188.-bar*1.5+grain*.019-drive*.08);
    float ring=band(.18,.24+.16*strength,.035,wave);
    vec2 dotUV=mat2(.8,.6,-.6,.8)*p/9.;
    float dots=1.-smoothstep(.19,.43,length(fract(dotUV)-.5));
    float ink=yellow*ring*(.22+.78*dots)*smoothstep(40.,122.,r);
    c=mix(c,red,ink*sat(power));
  }
  if (p.x<540. && p.y>285. && p.y<621.) {
    // The outer tips drag behind the first sheet of ink.
    float gust=drive*35.+5.*sin(t*6.)*strength;
    float feathers=barb(p,vec2(249.,351.),149.,.57,-gust)
      +barb(p,vec2(230.,417.),181.,.72,17.-gust*.7)
      +barb(p,vec2(197.,483.),109.,1.07,12.+gust*.79)
      +barb(p,vec2(315.,470.),178.,.67,-gust*.83);
    c=mix(c,vec3(.065+.14*grain),sat(feathers)*(.6+.34*strength));
  }
  if(q.x>16. && q.y<300.) {
    // Three fans of keys spring from the mouth at different angles.
    float slope=q.y/q.x;
    float keys=band(-.70,-.32,.03,slope)+band(-.28,.32,.02,slope)+band(.47,.93,.04,slope);
    float row=slope<-.31 ? 0. : slope<.41 ? 1. : 2.;
    float along=q.x*vec3(1.24,1.,1.53)[int(row)]+q.y*vec3(-.64,.08,1.13)[int(row)];
    float key=floor(log(max(1.,along)/20.)*8.+row*3.);
    float chase=mod(key-floor(step16*.5)-floor(drive*3.)*row,7.);
    float printMask=sat(keys)*paper*smoothstep(18.,72.,q.x)*smoothstep(54.,94.,p.y);
    c=mix(c,c*vec3(1.,.15,.04),printMask*(1.-smoothstep(0.,3.,chase))*sat(.48+power));
  }
  // Cut-paper pupil shifts on the beats. Keep the red iris intact.
  vec2 eye=p-vec2(208.,168.);
  float gaze=floor(bar*4.);
  vec2 aim=vec2(-3.+8.*hash(vec2(gaze,3.)),4.*sin(gaze*2.));
  if(length(eye)<22.) {
    c=mix(c,vec3(.82,.046,.006)*(.8+.25*grain),1.-smoothstep(11.,14.,length(eye)));
    float radius=9.+6.*cue+3.*audio;
    c=mix(c,vec3(.044,.025,.02),1.-smoothstep(radius-1.,radius+1.,length(eye-aim)));
  }
  return c;
}
`,
})
