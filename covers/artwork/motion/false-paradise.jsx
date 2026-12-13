// SPDX-License-Identifier: GPL-3.0-or-later
import {film} from '../../../components/motion/film'
import print from '../prints/false-paradise.jpg'

export const {Scene: defaultScene, react} = film({
  print, fps: 10,
  band: 'treble',
  cues: ["reflection","air","breath","thread","lift"],
  curve: [[1,0.48],[25,0.65],[41,0.37],[57,0.61],[73,0.73],[89,0.25],[105,0.67],[113,1],[129,0.88],[145,0.52],[161,0.06]],
  fragment: `
// Branches bend at their crowns. The sand, horizon and sphere stay anchored.
float crown(vec2 p,vec2 center,float scale) {
  vec2 d=(p-center)/scale;
  return (1.-smoothstep(.48,1.16,length(d)))*(1.-smoothstep(.33,.94,d.y));
}
vec3 expose(vec2 p,vec3 c) {
  float wind=.39+.54*strength+.19*cue;
  float palm=crown(p,vec2(394,223),42.)+crown(p,vec2(348,252),33.)
            +crown(p,vec2(292,246),29.)+crown(p,vec2(454,278),24.);
  if(palm>0.) {
    float sway=sin(1.96*t+.047*p.x-.025*p.y)+.39*sin(3.66*t+.11*p.x);
    c=photo(p+wind*palm*vec2(3.3*sway,.92*cos(.26*p.x-2.45*t)));
  }
  vec2 r=(p-vec2(315,312))/vec2(228,223);
  float radius=length(r);
  float rim=band(.79,.99,.025,radius);
  if(rim>0.) {
    float theta=atan(r.y,r.x);
    float arc=4.*theta+1.27*t;
    float film=.85*audio+radius*53.+3.*sin(arc)+1.5*sin(7.*theta-.8*t)+2.*noise(p*.026);
    vec3 prism=.5+.5*cos(film+vec3(0.,2.1,4.2));
    float sheen=.5+.5*sin(3.*theta-.89*t+sin(arc));
    c+=rim*wind*sheen*(prism-.32)*.36;
    c=screen(c,vec3(.9,.96,1.)*rim*wind*.51*pow(.5+.5*cos(arc+.76),25.));
  }
  float sea=spot(p,vec2(330,409),vec2(139.,28.));
  float shadow=spot(p,vec2(211,674),vec2(123.,19.));
  float rays=noise(p*vec2(.033,.135)+t*vec2(.29,-.46));
  float light=band(.53,.63,.036,rays);
  return screen(c,vec3(.79,.99,.88)*(sea*.33+shadow*.45)*light*wind);
}`,
})
export default defaultScene
