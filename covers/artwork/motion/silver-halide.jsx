// SPDX-License-Identifier: GPL-3.0-or-later
import {film} from '../../../components/motion/film'
import print from '../prints/silver-halide.jpg'

export const {Scene: defaultScene, react} = film({
  print, fps: 10,
  band: 'bass',
  cues: ["shutter","horn","silver","echo"],
  curve: [[1,0.54],[33,0.7],[49,0.82],[81,0.16],[97,0.43],[129,0.9],[161,0.36],[177,0.5],[193,0.94],[217,0.61],[241,0.84],[257,1],[273,0.32],[289,0.05]],
  fragment: `
// Uneven emulsion along one sprocket edge. Keep the hard white lights
// out of the moving bath. Let the negative catch briefly in the gate.
vec3 expose(vec2 p,vec3 c) {
  float gate=fract((bar+.88)/5.);
  float slip=band(.41,.438,.009,gate)-.32*band(.44,.466,.009,gate);
  if(abs(slip)>.001) c=photo(p+vec2(-.65,1.65)*slip);
  float power=.33+.57*strength+.22*cue;
  float edge=1.-smoothstep(38.,264.,p.x+39.*sin(.02*p.y));
  if(edge>0.) {
    vec2 q=p*.038+vec2(.14*t,-.29*t);
    float bath=noise(q)+.33*noise(q*2.63+.23*t)+.18*noise(q*5.4);
    float bubbles=band(.57,.63,.025,bath)+.47*band(.68,.71,.021,bath);
    float leak=exp(-p.x*.023)*pow(.5+.5*sin(.013*p.y-2.*t+noise(q*.17)),2.);
    vec3 tint=.61+.39*cos(vec3(0.,2.,4.)+p.y*.035+.81*t+3.*bath);
    c=screen(c,edge*power*(bubbles*.48*tint+vec3(.72,.12,.26)*leak));
  }
  float glow=spot(p,vec2(296,340),vec2(77.,62.));
  float flare=spot(p,vec2(296,340),vec2(188.,7.));
  return screen(c,vec3(1.,.92,.81)*((glow+.55*flare)*(.045+.16*cue+.065*sin(3.2*t)*power)+.088*audio*glow));
}`,
})
export default defaultScene
