// SPDX-License-Identifier: AGPL-3.0-or-later

export const VERT = `#version 300 es
void main(){
  vec2 p = vec2(float((gl_VertexID<<1)&2), float(gl_VertexID&2));
  gl_Position = vec4(p*2.-1., 0., 1.);
}`

const COMMON = `#version 300 es
precision highp float;
uniform vec2 R;
uniform float T, beat, bar, travel;
uniform float kick, snare, hat, vox, bass, lead;
uniform vec4 bands;      // low, mid, high, energy
uniform vec3 c1, c2, c3; // palette
uniform float seed, response, projection, codeMotion;
uniform sampler2D lettering;
uniform bool surfacePass;
uniform int scene;
uniform sampler2D spec, wave, typeTex, prev;
out vec4 o;
#define PI 3.14159265
#define TAU 6.28318531
mat2 rot(float a){ float c=cos(a), s=sin(a); return mat2(c,s,-s,c); }
float hash(vec2 p){ vec3 v=fract(vec3(p.xyx)*vec3(.1031,.1030,.0973)); v+=dot(v,v.yzx+33.33); return fract((v.x+v.y)*v.z); }
float noise(vec2 p){ vec2 f=fract(p), q=floor(p); f=f*f*(3.-2.*f);
  return mix(mix(hash(q),hash(q+vec2(1,0)),f.x), mix(hash(q+vec2(0,1)),hash(q+1.),f.x), f.y); }
float fbm(vec2 q){ float a=0., w=.5; for(int i=0;i<5;i++){ a+=w*noise(q); q=rot(.6)*q*2.03+1.7; w*=.5; } return a; }
float specAt(float x){ return min(1.,response * texture(spec, vec2(clamp(x,0.,1.), .5)).r); }
float waveAt(float x){ return clamp(response*(texture(wave, vec2(clamp(x,0.,1.), .5)).r*2.-1.),-1.,1.); }
float txt(vec2 uv){ return texture(typeTex, vec2(uv.x, 1.-uv.y)).r; }
float glow(float d, float w){ return w/(abs(d)+w); }
`

export const SCENE = COMMON + `

// The line is a material on the scene's surface. The scene supplies signed
// distance from its curve, along-curve position, light and foreground depth.
float coverage = 0.;
vec3 inscribe(vec3 base, float u, float dist, vec3 hue, float depth) {
  if (projection <= 0. || abs(dist) >= .5*projection || u <= 0. || u >= 1.) return base;
  vec2 q = vec2(u, .5 + dist / projection);
  vec2 mask = textureLod(lettering, q, 0.).rg;
  float lod = clamp(log2(R.y * projection) - 4.4, 1., 4.);
  vec2 spill = textureLod(lettering, q, lod).rg;
  float fog = textureLod(lettering, q, lod+1.6).r;
  float fade = 1.-smoothstep(.32,.49,abs(q.y-.5));
  float density = fade * depth;
  float core = mask.r * density;
  float hot = mask.g * density;
  float scatter = (spill.r + spill.g + fog*.52) * density;
  coverage = max(coverage, min(1., core + scatter));
  // Incident light colours the emitting strokes. In bright areas they
  // absorb light instead, so the surface still reads through the glyph.
  float incident = dot(base, vec3(.25,.6,.15));
  float dark = smoothstep(.52,1.22,incident);
  vec3 dye = mix(hue, base / (.24+incident), .55*smoothstep(.01,.5,incident));
  vec3 emission = dye*(1.18+.3*bands.y) + .29;
  vec3 radiance = emission * core + (dye+.64)*hot*.95;
  vec3 halo = dye * scatter * (.37 + .22*bands.w);
  float absorb = .44*smoothstep(.02,.48,scatter)*(1.-dark);
  return base*(1.-.96*core)*(1.-absorb) + (radiance + halo)*(1.-.95*dark);
}

// ── 0 Messages: giant typed words, black and white, inverting on the kick ──
vec3 messages(vec2 uv, vec2 p){
  float zoom = 1. + .035*kick;
  vec2 tuv = (uv-.5)/zoom + .5;
  float t = txt(tuv);
  float inv = step(.55, kick) * step(.5, fract(seed*7.3 + floor(bar)*.37));
  vec3 bg = c1 * .9 * snare * step(.5, fract(seed*3.1));
  vec3 ghost = texture(prev, (uv-.5)*.99+.5).rgb * .55;
  float trace = p.y + .23 - .15*waveAt(uv.x) - .023*sin(12.*p.x+T);
  vec3 col = max(bg, ghost*.6) + mix(c1,c2,uv.x)*glow(trace,.002)*(.25+bands.x);
  col = mix(col, vec3(1.), t);
  return mix(col, vec3(1.)-col, inv);
}

// ── 1 Lasers: fans of beams through haze, sweeping on the bar ──
vec3 lasers(vec2 uv, vec2 p){
  vec3 col = vec3(0.);
  float haze = .35 + .9*fbm(p*2.2 + vec2(T*.05, -T*.11));
  float top = step(.5, fract(seed*5.7 + floor(bar/8.)*.5));
  vec2 o0 = vec2(0., top > .5 ? .62 : -.62);
  float n = 9. + floor(fract(seed*11.)*3.)*4.;
  float swing = sin(bar*PI*.5 + seed*6.) * .55;
  for (int i = 0; i < 21; i++) {
    if (float(i) >= n) break;
    float f = float(i)/(n-1.) - .5;
    float a = f*(1.6 + .6*sin(bar*PI*.25)) + swing*(1.-abs(f)) + (top > .5 ? PI : 0.);
    vec2 dir = vec2(sin(a), cos(a));
    vec2 q = p - o0;
    float along = dot(q, dir);
    float d = abs(q.x*dir.y - q.y*dir.x);
    float on = step(0., along);
    float w = .0016 + .0025*kick;
    vec3 hue = mod(float(i), 2.) < 1. ? c1 : c2;
    float flick = .6 + .4*step(.3, hash(vec2(float(i), floor(bar*8.))));
    col += on * hue * (glow(d, w)*1.4 + exp(-d*d*900.)*.35*haze) * flick * (.7 + .9*kick + .5*bands.w);
    col += on * vec3(1.) * pow(glow(d, w), 3.) * 1.5;
  }
  col += c3 * .12 * haze * exp(-abs(p.y - o0.y)*5.) * (.4 + bands.x);
  col *= .8 + snare*1.2;
  float arc = (top-.5)*(.26*min(2.,p.x*p.x)-.13) + .11*swing*clamp(p.x,-1.,1.);
  return inscribe(col,uv.x,p.y-codeMotion*arc,mix(c1,c2,.5+.5*sin(5.*p.x+swing)),1.);
}

// ── 2 Flood: full-screen colour that changes on every beat, word cut out ──
vec3 flood(vec2 uv, vec2 p){
  float k = mod(floor(bar*4.) + floor(seed*3.), 3.);
  vec3 a = k < 1. ? c1 : k < 2. ? c2 : c3;
  vec3 field = a * (.75 + .5*fbm(p*1.5 + T*.1)) * (.55 + .7*kick);
  float zoom = 1. + .09*kick;
  float t = txt((uv-.5)/zoom + .5);
  float cut = step(.5, fract(floor(bar)*.5 + seed));
  vec3 col = mix(field, cut > .5 ? vec3(0.) : vec3(1.), t);
  col = inscribe(col,uv.x,p.y/zoom,a,1.);
  col *= .85 + .15*sin(uv.y*R.y*1.2);
  return col;
}

// ── 3 Grid: LED panel. Text and an EQ light the dots ──
vec3 grid(vec2 uv, vec2 p){
  float cells = 78.;
  vec2 g = uv * vec2(cells, cells*R.y/R.x);
  vec2 id = floor(g), f = fract(g) - .5;
  vec2 cuv = (id + .5) / vec2(cells, cells*R.y/R.x);
  float t = txt(cuv);
  float eq = step(cuv.y, specAt(cuv.x*.85) * (.45 + .3*bands.w) - .1) * .3;
  float sparkle = step(.985 - hat*.04, hash(id + floor(T*12.)));
  float lit = t > .5 ? 1. : max(eq, sparkle*.6);
  float dot = 1. - smoothstep(.25, .42, length(f));
  vec3 hue = mix(c1, c2, cuv.y + .2*sin(bar*.5));
  hue = mix(hue, vec3(1.), t*.65);
  vec3 col = hue * lit * dot * (1.1 + kick*.8);
  col += hue * .03 * dot;
  // Resolve smaller LEDs inside the strokes so punctuation survives.
  vec2 pixel = fract(gl_FragCoord.xy / clamp(R.x/220.,2.,7.))-.5;
  float lamp = 1.-smoothstep(.26,.51,length(pixel));
  float row = .5+.043*codeMotion*sin(uv.x*6.+bar);
  return inscribe(col,uv.x,uv.y-row,hue,.48+.52*lamp);
}

// ── 4 Afterburn: hexagon tunnel, flying forward with the music ──
float sides(vec2 p, float n){ float a = TAU/n; return cos(mod(atan(p.y,p.x)+.5*a, a)-.5*a)*length(p); }
vec3 afterburn(vec2 uv, vec2 p){
  vec2 center = vec2(.13*sin(.3*T), .08*cos(.44*T));
  vec2 q0 = (p - center) * (1. - .06*kick);
  float r = max(.001, length(q0));
  vec3 col = c1*.006/(r+.05);
  for (int i = 0; i < 24; i++) {
    float n = float(i), id = n + floor(travel), z = n + 1. - fract(travel);
    vec2 q = rot(.17*id + .19*T + .3*sin(bar*.25)) * (q0*z*.66 + center*.6);
    float d = sides(q, 6.) - .99;
    vec3 hue = mix(c1, c2, step(.6, fract(id*.37)));
    float fog = smoothstep(0., 1.8, z) * (1. - smoothstep(14., 24., z));
    col += hue * (glow(d, .0016 + .0003*z)*1.6 + exp(-d*d*400.)*.25) * fog * (.7 + .8*kick + .4*bands.x);
    col += vec3(1.) * pow(glow(d, .0018), 3.) * 2. * fog;
  }
  col += c3 * .0015/(r*r + .002) * (.6 + lead + vox);
  float edge = min(.34,abs(q0.x)*.27+.15);
  return inscribe(col,uv.x,p.y+mix(.22,edge-center.y,.8*codeMotion),mix(c1,c2,uv.x),1.);
}

// ── 5 Scope: the waveform, mirrored into a kaleidoscope, with trails ──
vec3 scope(vec2 uv, vec2 p){
  vec3 trail = texture(prev, (uv-.5)*rot(.004 + .01*kick)*(.97 - .02*bands.w) + .5).rgb * .84;
  float seg = 6.;
  float a = atan(p.y, p.x), r = length(p);
  a = mod(a, TAU/seg); a = abs(a - PI/seg);
  vec2 k = vec2(cos(a), sin(a)) * r;
  float x = fract(k.x*.9 + bar*.125);
  float w = waveAt(x) * (.18 + .4*bands.w);
  float line = glow(k.y - .12 - w, .0035 + .004*kick);
  float bars = step(k.y, specAt(fract(r*1.2))*.35) * step(.18, r) * .25;
  vec3 hue = mix(c1, c2, fract(r*1.5 - bar*.25));
  return min(trail + hue*line*.5 + c3*bars*.06*(.4 + bass), vec3(1.6));
}

// ── 6 Bloom: liquid feedback, colour pushed around by the music ──
vec3 bloom(vec2 uv, vec2 p){
  vec2 flow = vec2(fbm(p*2.5 + T*.08), fbm(p*2.5 - T*.07 + 9.)) - .5;
  vec2 back = (uv - .5) * (.992 - .015*kick) * rot(.002 + .006*bands.y) + .5 + flow*.006*(1. + 3.*bands.w);
  vec3 col = texture(prev, back).rgb * (.95 - .03*snare);
  for (int i = 0; i < 3; i++) {
    float fi = float(i);
    vec2 c = vec2(sin(T*.31 + fi*2.1 + seed*6.), cos(T*.27 + fi*1.7)) * (.25 + .25*bands.y);
    float d = length(p - c);
    vec3 hue = fi < 1. ? c1 : fi < 2. ? c2 : c3;
    float w = .05 + .12*(fi < 1. ? kick : fi < 2. ? bands.y : hat);
    col += hue * exp(-d*d/(w*w)) * .12;
  }
  float t = txt(uv);
  col += vec3(1.) * t * .08 * (1. + vox*3.);
  return min(col, vec3(1.6));
}

// 7 Iris. A twisted bundle of diffraction filaments, lit from both sides.
float dust(vec2 p, float n){
  vec2 cell = floor(p*n), v = fract(p*n)-.5;
  float k = hash(cell);
  v += .73*(vec2(hash(cell+.37),hash(cell+1.7))-.5);
  float pixel = n/R.y;
  return smoothstep(.89,1.,k)*(.6+.4*sin(k*781.+T*1.7))*
    (1.-smoothstep(.0,.052+pixel,length(v)));
}
vec3 iris(vec2 p){
  float t = travel*.105 + T*.087;
  vec2 q = p * max(1.,R.y/R.x) / (1.+.028*kick+.065*bands.x);
  q.x *= .83;
  float r = length(q), a = atan(q.y,q.x);
  vec3 col = c1*.12*exp(-7.*abs(r-.31)) + (.5+c2)*(.24*dust(p,51.)+.43*dust(p,19.));
  // Another strand in the bundle. Its near edge catches light and the
  // outermost fibres cross in front of parts of the phrase.
  if(projection>0.){
    float u=gl_FragCoord.x/R.x;
    float ph=(u-.5)*6.3+t*.8;
    float bend=.112*sin(ph)+.035*sin(2.*ph-t);
    float path=p.y-codeMotion*bend;
    float v=path/projection;
    float fire=.5+.5*cos(ph*1.6-t);
    vec3 hue=mix(mix(c1,c2,.5+.5*sin(ph)),c3,fire*fire*fire);
    float filament=cos(122.*v+1.8*sin(4.*ph+v)+t);
    float ribbon=exp(-28.*v*v)*(.04+.1*pow(.5+.5*filament,3.));
    col+=hue*ribbon*(.6+bands.y);
    col=inscribe(col,u,path,hue,1.);
  }
  if(r>.64) return col;
  float warp = a+.3*sin(2.*a+t*.8) + .12*cos(3.*a-t);
  float wave = .016*waveAt(.5+.43*sin(a+T*.1));
  float aa = 1.3/R.y;
  for(int i=0;i<6;i++){
    float n=float(i), f=n*.2;
    float amp = specAt(.04+.78*f);
    float ph = warp+f*.91+t*.47;
    float bend = sin(3.*ph+t*.54);
    float radius=.185+.17*f+.077*bend+.037*cos(5.*a-1.5*t+f*3.)+
      .014*amp*sin(11.*a+3.*t+n)+wave;
    float w=.015+.034*(1.+cos(3.*ph+t*.54))+.012*amp;
    float d=r-radius, v=d/w;
    float rim=abs(abs(d)-w);
    float light=.5+.5*cos(2.*ph-t*2.+v*.85);
    float fire=smoothstep(.06,.94,sin(3.*a-1.6*t+2.9*f+.36*v));
    vec3 hue=mix(mix(c1,c2,light*light),c3,fire);
    col+=hue*.06*exp(-18.*rim);
    if(abs(v)>1.22) continue;
    float mask=1.-smoothstep(w-aa,w+aa,abs(d));
    float spark=pow(.5+.5*sin(4.*ph+v*2.+t*1.8),9.);
    float threads=.5+.5*cos(44.*v+1.6*sin(7.*ph+v)+n*5.);
    float fine=mix(.22,threads*threads,smoothstep(.009,.061,w*R.y/900.));
    vec3 silk=hue*(.055+.12*light+(.28+1.1*spark+amp)*fine);
    silk+=vec3(1.,.87,.75)*spark*fine*(.3+hat);
    float front = smoothstep(.18,.88,cos(2.*ph-t));
    col=mix(col,silk,.83*mask*(1.-coverage*(.95-.35*front)));
    col+=(hue+.26*spark)*glow(rim,.0014)*(.55+amp+spark*2.)*(1.-.58*coverage);
  }
  return col;
}

// ── 8 Dunes: spectrum ridges in perspective, moving beneath a striped sun. ──
vec3 dunes(vec2 p){
  float horizon = -.035;
  vec2 sky = p - vec2(.0, .11+.018*sin(T*.27));
  float r = length(sky), sun = .204 + .014*kick + .018*bands.x;
  vec3 col = c1*(.045+.28*exp(-abs(p.y-horizon)*5.));
  col += c3*.55*exp(-abs(r-sun)*12.);
  vec2 star = p*92.;
  float light = hash(floor(star));
  col += step(.974,light)*(.45+.35*sin(T+light*830.)+.2*hat)
         * (1.-smoothstep(.01,.16,length(fract(star)-.5)));
  float stripe = smoothstep(-.08,.08, sin(sky.y*206.)+sky.y*6.+.48);
  vec3 disc = mix(c3,vec3(1.,.92,.74),smoothstep(-.1,.21,sky.y));
  col = mix(col,disc*1.7,(1.-smoothstep(sun-.002,sun,r))*stripe);
  float x = p.x+.075*sin(T*.18);
  for(int i=0;i<22;i++){
    float z = (float(i)+fract(travel*.32))/22.;
    float d = z*z;
    if (p.y > horizon - .85*d + .42) break;
    float u = x/(.34+d);
    float n = float(i)-floor(travel*.32);
    float amp = specAt(.04+.82*fract(n*.173));
    float ridge = .046*sin(4.*u+.43*n) + .029*sin(7.*u-.27*n+T*.29) + .012*cos(17.*u+.65*n);
    float y = horizon - .85*d + (.22+smoothstep(.0,.58,abs(x)))*(.103 + ridge*(1.+amp));
    float dist = p.y-y;
    vec3 hue = mix(c1,c2,.45+.45*sin(z*5.+.7+T*.19));
    vec3 ink = hue*(.02+.13*exp(-abs(dist)*110.));
    float fade = smoothstep(0.,.09,z);
    col = mix(col,ink,(1.-smoothstep(-.0015,.0,dist))*fade);
    col += hue*glow(dist,.00085+.0009*z)*(.51+.61*amp+.22*snare)*fade;
  }
  if(projection>0.){
    // A continuous ridge at the front of the moving landscape.
    float u=x/.64, phase=travel*.18;
    float ridge=.052*sin(4.*u+phase)+.023*sin(7.*u-.7*phase+T*.29);
    float dist=p.y-horizon+.225-codeMotion*ridge;
    vec3 hue=mix(c1,c2,.5+.45*sin(u*2.+phase));
    float slope=dist+projection*.18;
    col=mix(col,hue*.035,.84*(1.-smoothstep(-.002,.002,slope)));
    col+=hue*glow(slope,.0013)*(.62+bands.x);
    col=inscribe(col,gl_FragCoord.x/R.x,dist,hue,1.);
  }
  return col;
}

// 9 Eclipse. A spinning disc seen edge on, with a second lensed arc.
vec3 eclipse(vec2 p){
  vec2 q=rot(.22+.12*sin(T*.12))*p*max(1.,R.y/R.x);
  float t=travel*.22, r=length(q), a=atan(q.y,q.x);
  float hole=.167+.009*kick+.018*bands.x;
  vec3 col=(c1*.45+c2*.26+.37)*(dust(p,48.)+.62*dust(p,18.));
  col+=c1*.18*fbm(q*5.+t*.04)*exp(-2.*r);
  float edge=r-hole;
  float fall=exp(-abs(edge)*12.);
  col+=mix(c3,c1,.5+.5*sin(a+.3*T))*.47*fall;
  col*=smoothstep(-.003,.002,edge);
  for(int i=0;i<2;i++){
    bool arc=i==1;
    float y=q.y*(q.y<0.?1.48:1.);
    float dist=arc?length(vec2(q.x*.74,y))-hole-.018:abs(q.y+.014+.07*q.x*q.x);
    float s=arc?dist:dist*2.;
    float speed=arc?a/PI:q.x;
    float id=s*65.+.47*sin(speed*9.+t);
    float plasma=noise(vec2(speed*6.-t,id))+.48*noise(vec2(speed*13.-t*2.,id*3.7));
    float disc=exp(-abs(s)*29.)*(.12+1.85*plasma*plasma);
    float fade=arc?smoothstep(-.008,.027,dist+.02)*smoothstep(.0,.075,abs(q.y)):exp(-1.85*abs(q.x));
    float heat=.5+.5*sin(speed*3.2-.45*t);
    vec3 hue=mix(c1,c3,heat);
    hue=mix(hue,c2,smoothstep(.52,.99,plasma)*(.6+.3*bands.y));
    col+=fade*(disc*hue*(1.5+bands.w)+(.7+.55*hat)*glow(s,.004)*(hue+1.));
  }
  col+=(c3+.6)*glow(edge,.0017)*(.58+.6*bands.x);
  col+=c2*.012/(.012+abs(q.y))*(.28+bands.z);
  float plane=mix(p.y,q.y+.014+.07*q.x*q.x,codeMotion);
  float heat=.5+.5*sin(q.x*3.2-.45*t);
  float lens=.083+.107*exp(-20.*q.x*q.x);
  return inscribe(col,gl_FragCoord.x/R.x,mix(plane,p.y,smoothstep(.8,1.3,abs(p.x)))+lens,mix(c1,c3,heat),1.);
}

// 10 Tide. Drapes of aurora above wind-rippled reflections.
vec3 tide(vec2 p){
  float t=T*.13+travel*.052, h=p.y+.082;
  float x=p.x, y=abs(h);
  float shimmer=0.;
  if(h<0.){
    float n=noise(vec2(x*13.+t,y*185.-t*2.))-.5;
    shimmer=n+noise(vec2(x*29.-t,y*320.))-.5;
    y+=shimmer*(.028+.2*y);
    x+=n*(.035+.32*y);
  }
  vec3 col=c1*(.055+.23*exp(-y*5.))+c3*.44*exp(-y*16.);
  col+=(.5+c2*.4)*dust(vec2(x,y),35.);
  for(int i=0;i<4;i++){
    float f=float(i), u=x+.3*f+.21*t;
    float s=sin(4.*u+t+sin(3.*u-t*.61)*1.5);
    float arc=.15+.094*s+.044*cos(7.*u+f)+.04*f+.018*specAt(.17+f*.2);
    float v=y-arc, ray=u-.24*y;
    float line=noise(vec2(ray*160.,f+t))*.53+noise(vec2(ray*29.,t-f))*.47;
    vec3 hue=mix(c1,c2,.5+.5*sin(3.*u+1.6*f+t));
    hue=mix(hue,c3,.8*smoothstep(.01,.23,v));
    float curtain=exp(-max(v,0.)*(6.+4.*line))*smoothstep(-.014,.014,v);
    col+=hue*(.12+1.45*line*line)*curtain*(.65+.4*bands.x+.24*lead);
    col+=hue*glow(v,.003)*(.16+.31*line+.1*hat);
  }
  if(projection>0.){
    // Fold the same aurora through the water's distorted coordinates.
    float u=x+.21*t;
    float arc=.213+codeMotion*(.052*sin(4.*u+t+sin(3.*u-t*.61)*1.5)+.024*cos(7.*u));
    vec3 hue=mix(c1,c2,.5+.5*sin(3.*u+t));
    col=inscribe(col,.5+x*R.y/R.x,y-arc,hue,h<0.? .52 : 1.);
  }
  for(int i=0;i<3;i++){
    float f=float(i);
    float hill=(.08+.08*abs(x))*fbm(vec2(x*4.+f*20.,f))-.024*f;
    col=mix(c1*(.06-.025*f),col,smoothstep(hill-.001,hill+.001,y));
  }
  if(h<0.) col*=.49+.52*shimmer;
  return col;
}

// 11 Prism. Trace a ray through a rotating octahedron, including internal reflections.
vec3 facets(vec3 p, vec3 d){
  return sign(p+1e-5*d)*.57735027;
}
vec3 studioLight(vec3 rd){
  vec3 col=mix(c1,c2,.5+.5*rd.y)*(.18+.33*rd.y*rd.y);
  float stripe=rd.y+.22*rd.x+.18*sin(rd.z*5.+T*.4);
  col+=mix(c3,c2,step(.0,rd.x))*exp(-abs(stripe)*6.)*2.;
  col+=vec3(1.4)*smoothstep(.88,.99,cos(12.*stripe))*(.4+bands.y);
  col+=c3*pow(max(.0,dot(rd,normalize(vec3(-1.,.7,.3)))),12.)*3.;
  return col;
}
vec3 prism(vec2 p){
  vec2 q=p*max(1.,R.y/R.x);
  float t=.17*T+.072*travel;
  vec3 ro=vec3(q,-1.6), rd=vec3(0.,0.,1.);
  ro.xy*=rot(.46*t);
  mat2 xz=rot(t), yz=rot(.84+.41*sin(t*.64));
  ro.xz*=xz; rd.xz*=xz; ro.yz*=yz; rd.yz*=yz;
  float size=.45+.03*bands.x+.017*kick;
  vec3 col=c1*.26*exp(-4.*length(q))+.22*dust(p,32.);
  col+=c2*.045*exp(-8.*abs(q.y+.3*q.x));
  float u=gl_FragCoord.x/R.x;
  float plane=p.y+.18*clamp(p.x,-1.5,1.5)*codeMotion;
  if(length(q)>size+.04) return inscribe(col,u,plane,c2,1.);
  // Intersect the four pairs of parallel planes bounding the crystal.
  float enter=-10., leave=10., edge=-10.;
  vec3 norm=vec3(0.);
  for(int i=0;i<4;i++){
    vec3 n=vec3(i<2?1.:-1.,i%2==0?1.:-1.,1.);
    float den=dot(rd,n);
    n*=den>0.?-1.:1.;
    float inv=1./max(.00001,abs(den)), a=(dot(ro,n)-size)*inv;
    if(a>enter){ edge=enter; enter=a; norm=n*.57735027; }
    else edge=max(edge,a);
    leave=min(leave,a+2.*size*inv);
  }
  if(enter>leave) return inscribe(col,u,plane,c2,1.);
  vec3 hit=ro+rd*enter;
  vec3 light=studioLight(reflect(rd,norm));
  float fresnel=pow(1.+dot(rd,norm),3.);
  col=light*(.32+fresnel);
  col+=(.35+c2)*glow(enter-edge,.004);
  rd=refract(rd,norm,.72);
  for(int j=0;j<3;j++){
    float dist=10.;
    for(int i=0;i<4;i++){
      vec3 n=vec3(i<2?1.:-1.,i%2==0?1.:-1.,1.);
      float den=dot(rd,n);
      n*=den<0.?-1.:1.;
      dist=min(dist,(size-dot(hit,n))/max(.00001,abs(den)));
    }
    hit+=rd*dist;
    vec3 face=facets(hit,rd);
    vec3 exitRay=reflect(rd,face);
    float specular=pow(1.-abs(dot(rd,face)),3.);
    vec3 tint=j==0?c2:j==1?c3:c1;
    col+=studioLight(exitRay)*(.16+.68*specular)*(.22+tint);
    col+=tint*glow(min(abs(hit.x),min(abs(hit.y),abs(hit.z))),.0025)*(.74+hat);
    rd=exitRay;
  }
  // Refract only the segment inside the crystal, at the actual face boundary.
  vec2 shift=norm.xy*projection*.055*codeMotion;
  return inscribe(col,u+shift.x*R.y/R.x,plane+shift.y,mix(c1,c3,.5+.5*norm.x),1.);
}

// These three scenes accumulate light. Apply their lettering to the clean
// result in the other ping-pong target, keeping the next frame's input clean.
vec3 feedbackSurface(vec2 uv, vec2 p) {
  vec3 col = texture(prev,uv).rgb;
  if(scene==0) {
    float trace=.15*waveAt(uv.x)+.023*sin(12.*p.x+T);
    return inscribe(col,uv.x,p.y+.16-.25*codeMotion*trace,mix(c1,c2,uv.x),1.);
  }
  if(scene==5) {
    vec3 hue=mix(c1,c2,fract(length(p)*1.5-bar*.25));
    return inscribe(col,uv.x,p.y-.036*codeMotion*waveAt(uv.x),hue,1.);
  }
  if(abs(p.y)>.32) return col;
  vec2 flow=vec2(fbm(p*2.5+T*.08),fbm(p*2.5-T*.07+9.))-.5;
  vec2 drift=flow*codeMotion;
  return inscribe(col,uv.x+.018*drift.x,p.y+.19*drift.y,mix(c1,c3,.5+flow.x),1.);
}

void main(){
  vec2 uv = gl_FragCoord.xy / R;
  vec2 p = (gl_FragCoord.xy - .5*R) / R.y;
  vec3 col;
  if (surfacePass) col = feedbackSurface(uv, p);
  else if (scene == 0) col = messages(uv, p);
  else if (scene == 1) col = lasers(uv, p);
  else if (scene == 2) col = flood(uv, p);
  else if (scene == 3) col = grid(uv, p);
  else if (scene == 4) col = afterburn(uv, p);
  else if (scene == 5) col = scope(uv, p);
  else if (scene == 6) col = bloom(uv, p);
  else if (scene == 7) col = iris(p);
  else if (scene == 8) col = dunes(p);
  else if (scene == 9) col = eclipse(p);
  else if (scene == 10) col = tide(p);
  else col = prism(p);
  o = vec4(col, 1.-coverage);
}`

// Unlit coverage atlas for the current phrase. All geometric distortion
// happens in the scene where surface coordinates and depth are known.
export const CODE_VERT = `#version 300 es
precision highp float;
layout(location=0) in vec4 glyph; // centre, advance, atlas index, sounding
uniform vec2 R;
out vec2 uv;
out float lit;
void main() {
  vec2 corner = vec2(float(gl_VertexID / 2), float(gl_VertexID % 2));
  vec2 cell = vec2(mod(glyph.z,16.), floor(glyph.z/16.));
  uv = (cell + mix(vec2(.015), vec2(.985), corner)) / 16.;
  vec2 p = vec2(glyph.x, .5*R.y) + (corner-.5)*glyph.y*vec2(1.32,1.98);
  gl_Position = vec4(p/R*vec2(2.,-2.) + vec2(-1.,1.), 0., 1.);
  lit = glyph.w;
}`

export const CODE_FRAG = `#version 300 es
precision highp float;
uniform sampler2D alphabet;
in vec2 uv;
in float lit;
out vec4 o;
void main() {
  float a = texture(alphabet, uv).a;
  o = vec4(a, a*lit, 0., a);
}`

export const POST = `#version 300 es
precision highp float;
uniform vec2 R;
uniform float T, kick, flash, black, invert, grain, ca, intensity;
uniform sampler2D img;
uniform float liveCode;
out vec4 o;
float hash(vec2 p){ vec3 v=fract(vec3(p.xyx)*vec3(.1031,.1030,.0973)); v+=dot(v,v.yzx+33.33); return fract((v.x+v.y)*v.z); }
vec3 tap(vec2 uv){ return texture(img, uv).rgb; }
void main(){
  vec2 uv = gl_FragCoord.xy / R;
  vec2 d = (uv - .5) * ca;
  vec4 center = texture(img, uv);
  // Keep dispersion smaller across fine strokes. Their light still passes
  // through the same lens, bloom, exposure, inversion and grain as the scene.
  d *= mix(1., .12 + .88*center.a, liveCode);
  vec3 c = vec3(tap(uv + d).r, center.g, tap(uv - d).b);
  // Cheap bloom: a ring of taps around each pixel.
  vec3 b = vec3(0.);
  for (int i = 0; i < 8; i++) {
    float a = float(i) * .785398;
    vec2 off = vec2(cos(a), sin(a)) / R * (3. + 5.*kick);
    b += tap(uv + off * (i%2==0 ? 1. : 2.6));
  }
  c += max(b/8. - .25, 0.) * (.24 + .66*center.a);
  c *= intensity;
  c = vec3(1.) - exp(-c * 1.15);            // tone map
  c = mix(c, vec3(1.) - c, invert);
  c *= 1. - .35*pow(length(uv - .5)*1.3, 2.5); // vignette
  c += (hash(gl_FragCoord.xy + fract(T*61.)*800.) - .5) * grain;
  c = mix(c, vec3(1.), flash);
  c *= 1. - black;
  o = vec4(c, 1.);
}`
