// SPDX-License-Identifier: GPL-3.0-or-later
import {film} from '../../../components/motion/film'
import print from '../prints/vesper.jpg'

export const {Scene: defaultScene, react} = film({
  print, fps: 7,
  band: 'mid',
  cues: ["poem","singer","double","haze"],
  curve: [[1,0.43],[17,0.79],[33,0.29],[41,0.54],[53,0.7],[69,1],[77,0.61],[89,0.41],[97,0.04]],
  fragment: `
// Expose a second negative through a moving front of developer.
// Clamp to the flower so that the paper and type never change registration.
vec3 expose(vec2 p,vec3 c) {
  vec2 r=p-vec2(320,344);
  float radius=length(r);
  float iris=1.-smoothstep(289.,355.,radius);
  iris*=1.-smoothstep(397.,504.,p.y)*smoothstep(320.,379.,p.x);
  if(iris<=0.) return c;
  float bath=noise(p*.015+vec2(.11*t,-.07*t))+.24*noise(p*.05)+.084*hash(floor(p));
  float front=radius*.023-1.37*t+3.9*bath;
  float bloom=.5+.5*cos(front);
  float level=.32+.56*strength+.22*cue;
  vec2 offset=vec2(12.+9.*sin(.59*t),-8.+7.*cos(.88*t));
  vec3 ghost=photo(p+offset*level);
  float silver=max(0.,ghost.g-c.g)*(.18+.58*bloom);
  float fibers=smoothstep(.12,.45,c.g)*(1.-smoothstep(.68,.96,c.g));
  vec3 wash=vec3(.72,.93,1.)*silver+vec3(.18,.15,.115)*fibers*(bloom-.42+.28*audio*bloom);
  return c+wash*iris*level;
}`,
})
export default defaultScene
