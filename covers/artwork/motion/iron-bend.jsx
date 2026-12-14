// SPDX-License-Identifier: AGPL-3.0-or-later
import {scene} from '../../../lib/scene'
import print from '../prints/iron-bend.jpg'
import plate from './iron-bend.jpg'

export default scene({
  print, plate, fps: 12,
  band: 'bass',
  cues: ["rails","street"],
  curve: [[1,0.9],[3,0.55],[7,0.28],[13,0.65],[15,0.94],[21,0.42],[31,0.14],[35,0.67],[40,0.87],[45,0.15]],
  fragment: `
// Fit the elevated track through the three changes in perspective.
float track(float x) {
  float u=x*.01;
  if(u<2.) return 411.-21.*u-15.*u*u;
  if(u<4.) {u-=2.; return 309.-81.*u-12.*u*u;}
  u-=4.;
  return 99.-129.*u+25.*u*u;
}
vec3 expose(vec2 p,vec3 c) {
  float x=p.x, y=p.y-track(x);
  float height=35.+.205*x;
  float v=y/height+.395;
  float mask=band(.095,.84,.084,v)*smoothstep(6.,40.,x);
  if(mask>0.) {
    // The far end foreshortens. Project the mullions and integrate over
    // a short shutter interval, leaving the viaduct and lettering in place.
    float u=2.18*log(1.+x/151.)-.0022*y;
    u-=t*.38+.066*sin(t*1.56)+.12*sin(bar*1.22);
    vec3 car=vec3(0);
    // Filter before the strip wraps so the distant windows don't shimmer.
    vec2 coord=vec2(.887*u,v);
    vec2 dx=dFdx(coord), dy=dFdy(coord);
    for(int i=-2;i<=2;i++) {
      vec2 sampleAt=vec2(.02+.887*fract(u+float(i)*.004),v);
      car+=textureGrad(layer,sampleAt,dx,dy).rgb*.2;
    }
    car=car*vec3(.92,.98,1.09)+vec3(.039,.041,.049);
    // Only lit carriage windows brighten. The train body keeps its black point.
    float glass=smoothstep(.27,.72,car.r);
    car=screen(car,vec3(.8,.51,.17)*glass*(.65*bands.y+.3*bands.z));
    car*=.86+.16*strength+.12*cue+.12*smoothstep(10.,320.,x);
    // Sparse glints stay locked to the aged printing stock.
    car+=.04*(hash(floor(p))-.5);
    c=mix(c,car,mask*.976);
  }
  float buzz=pow(noise(vec2(floor(t*4.),9.)),9.);
  float light=.09+.034*sin(t*3.2)+.27*buzz+.065*cue+.18*bands.y;
  c=screen(c,vec3(1.,.55,.13)*light*spot(p,vec2(59,449),vec2(42,29)));
  // Break the shop lights into short, displaced strips in the puddles.
  if(p.y>620.) {
    float row=floor(p.y*.36);
    float shard=hash(vec2(row,floor(t*6.)));
    float offset=(shard-.5)*(9.+40.*audio)+9.*sin(.35*row+t*2.);
    float wet=spot(p,vec2(362.+offset,700.),vec2(40.,74.))
      +spot(p,vec2(466.-offset,734.),vec2(31.,57.));
    float glint=smoothstep(.36,.93,shard)*wet;
    c=screen(c,vec3(1.,.69,.34)*glint*(.08+.38*audio+.28*bands.z));
  }
  float reflection=spot(p,vec2(46.,728.),vec2(24.,86.))*noise(p*vec2(.04,.65));
  return screen(c,vec3(1.,.49,.13)*reflection*(light+.15*audio));
}`,
})
