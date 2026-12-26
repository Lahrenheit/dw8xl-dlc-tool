"use strict";
/* A map of the game behind the characters. The files arrive as they are in the game, with a table that says what is where;
   see stage.py. The map keeps its own axes, and turn and spot say which point of it is the middle of the scene. */
const SKIES = {
  map: { name: "Colors of the map" },                               // from the map itself, when it is opened
  day: { name: "Day", sun: [1.22, 1.14, 1.0], sky: [.80, .88, 1.0], top: [.20, .40, .70], low: [.72, .80, .87], glow: [1, .95, .8], high: .95, cloud: .55, tint: [1, 1, 1] },
  cloudy: { name: "Cloudy", sun: [.42, .44, .46], sky: [.98, 1.0, 1.05], top: [.50, .55, .60], low: [.74, .77, .79], glow: [0, 0, 0], high: 1.1, cloud: .95, tint: [.93, .95, .97] },
  sunset: { name: "Sunset", sun: [1.35, .80, .45], sky: [1.02, .78, .78], top: [.20, .23, .42], low: [.93, .58, .36], glow: [1, .55, .2], high: .22, cloud: .6, tint: [1.04, .90, .78] },
  night: { name: "Night", sun: [.20, .27, .42], sky: [.20, .26, .42], top: [.015, .025, .07], low: [.07, .10, .18], glow: [.25, .3, .4], high: .8, cloud: .4, tint: [.50, .58, .80] }
};
/* the sky with the colors that the game keeps for the place. A dark place has less sun */
function skyOfMap(o) {
  const D = SKIES.day; if (!o) return Object.assign(SKIES.map, D, { name: "Colors of the map" });
  const light = a => a[0] * .3 + a[1] * .59 + a[2] * .11, L = light(o.top), k = Math.max(.45, Math.min(1.08, .35 + L)), gray = a => { const m = light(a) || 1; return a.map(v => Math.max(.7, Math.min(1.35, v / m))); }, hue = gray(o.top);
  return Object.assign(SKIES.map, { sun: D.sun.map((v, i) => v * k * (.6 + .4 * hue[i])), sky: D.sky.map((v, i) => (.45 + .55 * v) * (.6 + .4 * k) * hue[i]), top: o.top.map(v => v * .86), low: o.low.map((v, i) => .5 * v + .5 * o.top[i]), glow: hue.map(v => v * .55 * L), high: D.high, cloud: .75, tint: hue.map(v => (.72 + .28 * k) * (.7 + .3 * v)) });
}
skyOfMap(null);
const BLUR = .03;                          // the most that the background is out of focus, in heights of the picture
const makeStage = (gl, decode) => {
  const s3 = gl.getExtension("WEBGL_compressed_texture_s3tc"), aniso = gl.getExtension("EXT_texture_filter_anisotropic");
  const NOISE = `float hash(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}
  float noise(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+vec2(1,1)),f.x),f.y);}
  float cloudy(vec2 p){float a=.5,s=0.;for(int i=0;i<5;i++){s+=a*noise(p);p=p*2.03+17.;a*=.5;}return s;}`;
  const SKY = `uniform vec3 top,low,glow,dir;uniform float cloud;${NOISE}
  vec3 heaven(vec3 d,float full){float y=max(d.y,0.);vec3 c=mix(low,top,1.-exp(-y*3.2));float s=max(dot(d,dir),0.);c+=glow*(pow(s,8.)*.18+pow(s,420.)*.9*full);
    if(full>.5&&d.y>.01){float n=cloudy(d.xz/(d.y+.12)*1.1);float k=smoothstep(1.-cloud,1.35-cloud*.55,n+.12)*smoothstep(.01,.22,d.y);c=mix(c,mix(low,vec3(dot(low,vec3(.34)))*1.12+glow*.06,.55),k*.75);}return c;}`;
  const HEAD = "#version 300 es\nprecision highp float;precision highp int;precision highp sampler2DArray;precision highp sampler2DShadow;\n";
  const LIT = `uniform vec4 lamps[6];uniform float warm;uniform vec3 from,sun,sky;uniform float fog;uniform highp sampler2DShadow dark;uniform mat4 cm;uniform float casts;
  float shade(vec3 P){if(casts<.5)return 1.;vec4 q=cm*vec4(P,1.);vec3 c=q.xyz*.5+.5;if(c.x<0.||c.y<0.||c.x>1.||c.y>1.||c.z>1.)return 1.;c.z-=.0015;float s=0.;float e=1.2/2048.;
    for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++)s+=texture(dark,vec3(c.xy+vec2(x,y)*e,c.z));return s/9.;}
  vec3 air(vec3 c,vec3 P){vec3 d=P-from;float l=length(d);return mix(heaven(normalize(vec3(d.x,max(d.y,0.)*.4,d.z)),0.),c,exp(-pow(l*fog,1.4)));}
  vec3 bend(vec3 n,vec3 r,vec3 P,vec2 U){vec3 a=dFdx(P),b=dFdy(P);vec2 ua=dFdx(U),ub=dFdy(U);vec3 x=cross(b,n),y=cross(n,a);float s=sign(dot(a,x));vec3 T=(x*ua.x+y*ub.x)*s,B=(x*ua.y+y*ub.y)*s;float k=max(dot(T,T),dot(B,B));
    if(k<=0.)return n;k=inversesqrt(k);return normalize(T*k*r.x-B*k*r.y+n*max(r.z,.25));}
  /* light: what the game keeps for this place, rgb for the sky and a for the sun */
  vec3 lit(vec3 c,vec3 n,vec3 g,vec4 light,vec3 P){float k=max(dot(n,dir),0.)/max(dot(g,dir),.28);float s=shade(P);
    vec3 h=(light.rgb*7.+.17)*(.74+.26*n.y)*(.62+.38*s);vec3 f=vec3(0.);
    if(warm>0.)for(int i=0;i<6;i++){vec3 L=lamps[i].xyz-P;float q=dot(L,L);f+=lamps[i].w/(q+24000.)*(.25+.75*max(dot(n,L*inversesqrt(q+1.)),0.));}
    return c*(sky*h+sun*min(light.a*2.4,1.5)*clamp(k,.15,1.7)*s+vec3(1.,.52,.2)*f*warm);}`;
  const program = (vs, fs, names) => {
    const sh = (t, s) => { const x = gl.createShader(t); gl.shaderSource(x, HEAD + s); gl.compileShader(x); if (!gl.getShaderParameter(x, gl.COMPILE_STATUS)) console.error(gl.getShaderInfoLog(x)); return x; };
    const p = gl.createProgram(); gl.attachShader(p, sh(gl.VERTEX_SHADER, vs)); gl.attachShader(p, sh(gl.FRAGMENT_SHADER, fs));
    ["p", "n", "u", "v"].forEach((a, i) => gl.bindAttribLocation(p, i, a)); gl.linkProgram(p);
    const o = { p }; for (const k of ["m", "w", "from", "sun", "sky", "top", "low", "glow", "dir", "cloud", "fog", "dark", "cm", "casts", "lamps", "warm", ...names]) o[k] = gl.getUniformLocation(p, k); return o;
  };
  const THING = program(`in vec3 p,n;in vec2 u,v;uniform mat4 m,w;out vec3 P,N;out vec2 U,V;void main(){vec4 q=w*vec4(p,1.);P=q.xyz;N=mat3(w)*n;U=u;V=v;gl_Position=m*q;}`,
    `in vec3 P,N;in vec2 U,V;uniform sampler2D t,tb,tl;uniform float relief,baked;out vec4 o;${SKY}${LIT}
    void main(){vec4 c=texture(t,U);if(c.a<.35)discard;vec3 g=normalize(N+1e-6),n=g;if(relief>.5)n=bend(g,texture(tb,U).rgb*2.-1.,P,U);
      vec4 l=baked>.5?texture(tl,V):vec4(.1,.1,.1,.2);o=vec4(air(lit(c.rgb,n,g,l,P),P),1.);}`, ["t", "tb", "tl", "relief", "baked"]);
  const WATER = program(`in vec3 p;uniform mat4 m,w;out vec3 P;void main(){vec4 q=w*vec4(p,1.);P=q.xyz;gl_Position=m*q;}`,
    `in vec3 P;out vec4 o;${SKY}${LIT}
    void main(){vec2 q=P.xz*.006;float e=.35,a=cloudy(q)+.5*cloudy(q*3.1+5.),b=cloudy(q+vec2(e,0))+.5*cloudy(q*3.1+5.+vec2(e*3.1,0)),c=cloudy(q+vec2(0,e))+.5*cloudy(q*3.1+5.+vec2(0,e*3.1));
      vec3 V=normalize(from-P);float far=1./(1.+length(from-P)*.0004);vec3 n=normalize(vec3((a-b)*.55*far,1.,(a-c)*.55*far));float f=.04+.96*pow(1.-max(dot(n,V),0.),5.);vec3 r=reflect(-V,n);r.y=abs(r.y);
      vec3 deep=(sky*.5+sun*.4)*vec3(.10,.15,.14);vec3 k=mix(deep,heaven(r,1.),clamp(f+.1,0.,1.));k*=.7+.3*shade(P);o=vec4(air(k,P),clamp(.62+f,0.,1.));}`, []);
  const GROUND = program(`in vec3 p,n;uniform mat4 m;out vec3 P,N;void main(){P=p;N=n;gl_Position=m*vec4(p,1.);}`,
    `in vec3 P,N;uniform sampler2D ma,mb,tl;uniform sampler2DArray ta,tn;uniform vec2 size;uniform float scale[8],bumps[8];uniform int count;out vec4 o;${SKY}${LIT}
    void main(){vec2 q=P.xz/size;vec4 a=texture(ma,q),b=texture(mb,q);float w[8]=float[8](a.r,a.g,a.b,a.a,b.r,b.g,b.b,b.a);vec3 c=vec3(0.),r=vec3(0.);float s=1e-4;vec2 dx=dFdx(P.xz),dy=dFdy(P.xz);
      for(int i=0;i<8;i++){if(i>=count)break;if(w[i]<.02)continue;float k=scale[i];vec3 z=vec3(P.xz*k,float(i));c+=w[i]*textureGrad(ta,z,dx*k,dy*k).rgb;r+=w[i]*(bumps[i]>.5?textureGrad(tn,z,dx*k,dy*k).rgb*2.-1.:vec3(0.,0.,1.));s+=w[i];}
      c/=s;vec3 g=normalize(N),n=bend(g,normalize(r/s*vec3(.6,.6,1.)),P,P.xz);vec4 l=texture(tl,q);o=vec4(air(lit(c,n,g,l,P),P),1.);}`, ["ma", "mb", "tl", "ta", "tn", "size", "scale", "bumps", "count"]);
  const HEAVEN = program(`in vec3 p;uniform mat4 w;out vec3 D;void main(){D=mat3(w)*vec3(p.xy,1.);gl_Position=vec4(p.xy,1.,1.);}`, `in vec3 D;out vec4 o;${SKY}void main(){vec3 d=normalize(D);o=vec4(d.y<0.?mix(low,low*.8,min(-d.y*4.,1.)):heaven(d,1.),1.);}`, []);
  const FAR = program(`in vec3 p;out vec2 q;void main(){q=p.xy*.5+.5;gl_Position=vec4(p.xy,0.,1.);}`,
    `in vec2 q;uniform sampler2D c,z;uniform vec2 px;uniform vec4 lens;uniform vec2 span;out vec4 o;
    float away(vec2 u){float d=texture(z,u).r*2.-1.;return 2.*lens.z*lens.w/(lens.w+lens.z-d*(lens.w-lens.z));}
    float soft(float d){float a=abs(d-lens.x)-span.x;return clamp(a/d*1.6,0.,1.)*lens.y;}
    void main(){float d=away(q),me=soft(d);vec3 s=texture(c,q).rgb;float w=1.;
      if(lens.y>.5)for(int i=1;i<72;i++){float r=sqrt(float(i)/72.)*lens.y,a=float(i)*2.39996;vec2 u=q+vec2(cos(a),sin(a))*r*px;float e=away(u),it=soft(e),k=e>d?min(it,me*2.):it;float g=smoothstep(r-1.,r+1.,k);s+=texture(c,u).rgb*g;w+=g;}
      o=vec4(s/w,1.);gl_FragDepth=texture(z,q).r;}`, ["c", "z", "px", "lens", "span"]);
  const DEEP = program(`in vec3 p;uniform mat4 m;void main(){gl_Position=m*vec4(p,1.);}`, `out vec4 o;void main(){o=vec4(1.);}`, []);

  /* the plants: two crossed pictures each. a: place and turn, b: size, sway and a number of its own, c: which part of the picture */
  const PLANTS = program(`in vec4 p,n,u;uniform mat4 m;uniform float t;out vec3 P;out vec2 U,G;out float tall;uniform vec2 size;
    void main(){int k=gl_VertexID%6;vec2 c=vec2(k==1||k==2||k==4?1.:0.,k==2||k==4||k==5?1.:0.);float a=p.w+(gl_VertexID>5?1.5708:0.);vec2 d=vec2(cos(a),sin(a));vec3 q=p.xyz;q.xz+=d*(c.x-.5)*n.x;
      float w=t*1.7+q.x*.004+q.z*.003+n.w*6.;q.x+=c.y*c.y*n.z*n.y*.22*(sin(w)+.4*sin(w*2.3));q.y+=c.y*n.y;P=q;tall=c.y;vec2 e=vec2(.004);U=u.xy+mix(e,u.zw-e,vec2(c.x,1.-c.y));G=p.xz/size;gl_Position=m*vec4(q,1.);}`,
    `in vec3 P;in vec2 U,G;in float tall;uniform sampler2D tx,tl;uniform vec3 hue;out vec4 o;${SKY}${LIT}
    void main(){vec2 d=fwidth(U)*512.;vec4 c=texture(tx,U);if(c.a*(1.+.35*max(0.,log2(max(d.x,d.y))))<.39)discard;vec3 up=vec3(0.,1.,0.);o=vec4(air(lit(c.rgb*hue*(.55+.45*tall),up,up,texture(tl,G),P),P),1.);}`, ["t", "tx", "tl", "size", "hue"]);
  /* the fires: the pictures of the game, one after another, always facing the camera */
  const FIRES = program(`in vec4 p;uniform mat4 m;uniform vec3 from;uniform float t;uniform vec4 sheet;out vec2 U,V;out float k,l;
    void main(){int i=gl_VertexID;vec2 c=vec2(i==1||i==2||i==4?1.:0.,i==2||i==4||i==5?1.:0.);vec2 d=normalize(from.xz-p.xz+1e-4);float s=p.w*1.3,h=fract(sin(p.x*.13+p.z*.71)*437.5);vec3 q=p.xyz;q.xz+=vec2(d.y,-d.x)*(c.x-.5)*s;q.y+=(c.y-sheet.w*.2)*s*1.1*(sheet.z>1.?1.:2.*(1.+.1*sin(t*9.+h*40.)+.06*sin(t*21.+h*9.)));l=length(q-from);
      float f=t*22.+h*32.,a=mod(floor(f),sheet.z),b=mod(a+1.,sheet.z);k=fract(f);vec2 e=vec2(c.x,1.-c.y)*.96+.02;U=(vec2(mod(a,sheet.x),floor(a/sheet.x))+e)/sheet.xy;V=(vec2(mod(b,sheet.x),floor(b/sheet.x))+e)/sheet.xy;gl_Position=m*vec4(q,1.);}`,
    `in vec2 U,V;in float k,l;uniform sampler2D tx;uniform float fog;out vec4 o;void main(){vec4 a=texture(tx,U),b=texture(tx,V);vec4 c=mix(vec4(a.rgb*a.a,a.a),vec4(b.rgb*b.a,b.a),k);if(c.a<.01)discard;float f=exp(-pow(l*fog,1.4));o=vec4(c.rgb*1.45*f,c.a*.55*f);}`, ["t", "tx", "sheet"]);

  let map = null, made = { t: [], b: [], v: [] };
  const buffer = (kind, data) => { const b = gl.createBuffer(); made.b.push(b); gl.bindBuffer(kind, b); gl.bufferData(kind, data, gl.STATIC_DRAW); return b; };
  const texture = (kind = gl.TEXTURE_2D) => { const t = gl.createTexture(); made.t.push(t); gl.bindTexture(kind, t); return t; };
  function finish(kind, levels, edge) {
    gl.texParameteri(kind, gl.TEXTURE_MIN_FILTER, levels > 1 ? gl.LINEAR_MIPMAP_LINEAR : gl.LINEAR); gl.texParameteri(kind, gl.TEXTURE_MAG_FILTER, gl.LINEAR); gl.texParameteri(kind, gl.TEXTURE_MAX_LEVEL, levels - 1);
    if (edge) for (const k of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(kind, k, gl.CLAMP_TO_EDGE);
    if (aniso && !edge) gl.texParameterf(kind, aniso.TEXTURE_MAX_ANISOTROPY_EXT, Math.min(8, gl.getParameter(aniso.MAX_TEXTURE_MAX_ANISOTROPY_EXT)));
  }
  const step = t => ({ 1: 8, 3: 16, 5: 16 }[t.dxt]);
  /* the pixels of a texture; level: 0 is the biggest */
  function pixels(raw, t, level = 0) {
    let at = t.at, w = t.w, h = t.h;
    for (let i = 0; i < level; i++) { at += t.dxt ? Math.ceil(w / 4) * Math.ceil(h / 4) * step(t) : w * h * 4; w = Math.max(1, w >> 1); h = Math.max(1, h >> 1); }
    return { w, h, rgba: decode({ ...t, w, h }, new Uint8Array(raw, at, t.dxt ? Math.ceil(w / 4) * Math.ceil(h / 4) * step(t) : w * h * 4)) };
  }
  function send(raw, t, edge) {
    const x = texture();
    if (t.dxt && s3) {
      let at = t.at, w = t.w, h = t.h, n = 0;
      for (; n < t.levels; n++) { const size = Math.ceil(w / 4) * Math.ceil(h / 4) * step(t); if (at + size > raw.byteLength) break; gl.compressedTexImage2D(gl.TEXTURE_2D, n, { 1: 0x83F1, 3: 0x83F2, 5: 0x83F3 }[t.dxt], w, h, 0, new Uint8Array(raw, at, size)); at += size; w = Math.max(1, w >> 1); h = Math.max(1, h >> 1); }
      finish(gl.TEXTURE_2D, n, edge);
    } else { const p = pixels(raw, t); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, p.w, p.h, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(p.rgba.buffer)); gl.generateMipmap(gl.TEXTURE_2D); finish(gl.TEXTURE_2D, 12, edge); }
    return x;
  }
  /* leaves, grids and other textures with holes: light and the camera go through them */
  function leafy(raw, t) {
    if (t.dxt !== 5) return false; let lv = 0; while (lv + 1 < t.levels && t.w >> lv + 1 >= 32 && t.h >> lv + 1 >= 32) lv++;
    const p = pixels(raw, t, lv).rgba; let n = 0; for (let i = 3; i < p.length; i += 4) n += p[i] < 90; return n > p.length / 4 * .12;
  }
  /* every layer of the ground in one texture of many sheets */
  function sheets(raw, list, side) {
    const x = texture(gl.TEXTURE_2D_ARRAY), n = Math.log2(side) + 1; gl.texStorage3D(gl.TEXTURE_2D_ARRAY, n, gl.RGBA8, side, side, Math.max(1, list.length));
    list.forEach((t, i) => {
      if (!t) return;
      const p = pixels(raw, t); for (let k = 3; k < p.rgba.length; k += 4) p.rgba[k] = 255;
      let data = p.rgba;
      if (p.w !== side || p.h !== side) { const a = new OffscreenCanvas(p.w, p.h), b = new OffscreenCanvas(side, side), c = b.getContext("2d"); a.getContext("2d").putImageData(new ImageData(p.rgba, p.w, p.h), 0, 0); c.imageSmoothingQuality = "high"; c.drawImage(a, 0, 0, side, side); data = c.getImageData(0, 0, side, side).data; }
      gl.texSubImage3D(gl.TEXTURE_2D_ARRAY, 0, 0, 0, i, side, side, 1, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(data.buffer));
    });
    gl.generateMipmap(gl.TEXTURE_2D_ARRAY); finish(gl.TEXTURE_2D_ARRAY, n); x.side = side; return x;
  }
  const triangles = (idx, strip, n0, n, stop, each) => {
    if (!strip) { for (let i = n0; i + 2 < n0 + n; i += 3) each(idx[i], idx[i + 1], idx[i + 2]); return; }
    let odd = 0; for (let i = n0; i + 2 < n0 + n; i++) { const a = idx[i], b = idx[i + 1], c = idx[i + 2]; if (c === stop || b === stop || a === stop) { odd = 0; if (a === stop) continue; continue; } if (a !== b && b !== c && a !== c) { if (odd & 1) each(a, c, b); else each(a, b, c); } odd++; }
  };
  /* Which layer goes where. The masks say where the ground changes, but not to what. The triangles of the ground do say
     which layers they have: each value of the masks is the layer that its triangles have in common. */
  function weigh(raw, G, g) {
    const n = Math.min(8, G.layers.length), M = G.masks.map(t => pixels(raw, t)), w = M.length ? M[0].w : 1, d = M.length ? M[0].h : 1, code = new Uint32Array(w * d), out = [new Uint8Array(w * d * 4), new Uint8Array(w * d * 4)];
    M.forEach((m, i) => { if (m.w === w && m.h === d) for (let k = 0; k < code.length; k++) for (let c = 0; c < 3; c++) if (m.rgba[k * 4 + c] > 127) code[k] |= 1 << i * 3 + c; });
    const votes = new Map(), P = g.pos, sx = w / g.size[0], sz = d / g.size[1], at = [[.34, .33, .33], [.6, .2, .2], [.2, .6, .2], [.2, .2, .6]];
    if (n > 1) for (const [v, start, count, list] of G.tells) triangles(g.idx, true, start, count, 65535, (a, b, c) => {
      const A = (a + v) * 3, B = (b + v) * 3, C = (c + v) * 3;
      for (const [p, q, r] of at) {
        const x = Math.min(w - 1, Math.floor((P[A] * p + P[B] * q + P[C] * r) * sx)), z = Math.min(d - 1, Math.floor((P[A + 2] * p + P[B + 2] * q + P[C + 2] * r) * sz)), k = code[z * w + x];
        let o = votes.get(k); if (!o) votes.set(k, o = new Float64Array(n)); for (const i of list) if (i < n) o[i] += list.length === 1 ? 6 : 1;
      }
    });
    const what = g.what = { w, d, list: new Uint8Array(w * d) }, layer = new Map([...votes].map(([k, o]) => [k, o.indexOf(Math.max(...o))]));
    for (let k = 0; k < code.length; k++) { const i = what.list[k] = layer.get(code[k]) || 0; out[i >> 2][k * 4 + (i & 3)] = 255; }
    return out.map(d_ => { const t = texture(); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, w, d, 0, gl.RGBA, gl.UNSIGNED_BYTE, d_); finish(gl.TEXTURE_2D, 1, true); return t; });
  }
  /* Where the sun was when the game made the light of this map: the slopes of the ground without shadows are as bright as
     they face it. Flat maps say nothing, and then it is the one of most of them. Also how bright each place is. */
  const USUAL = [.695, .608, .384];
  function sunOf(raw, G, at) {
    const none = { dir: USUAL, bright: () => 1 }, t = G.light[0]; if (!t) return none;
    const lv = Math.max(0, Math.min(t.levels - 1, Math.round(Math.log2(t.w / G.cells[0])) - 2)), p = pixels(raw, t, lv), nx = p.w / G.cells[0], nz = p.h / G.cells[1]; let list = [];
    if (nx >= 1) for (let z = 0; z < G.cells[1]; z++) for (let x = 0; x < G.cells[0]; x++) {
      let lo = 255, hi = 0, sum = 0, n = 0; for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) { const a = p.rgba[((z * nz + j) * p.w + x * nx + i) * 4 + 3]; lo = Math.min(lo, a); hi = Math.max(hi, a); sum += a; n++; }
      if (hi - lo > 12 || sum / n < 40) continue;
      const a = at(x, z), b = at(x + 1, z), c = at(x, z + 1), d = at(x + 1, z + 1), dx = (b + d - a - c) / 2, dz = (c + d - a - b) / 2, l = Math.hypot(dx, G.cell, dz); if (Math.abs(dx) + Math.abs(dz) > 25) list.push([-dx / l, G.cell / l, -dz / l, sum / n]);
    }
    let v = null;
    for (let k = 0; k < 8 && list.length >= 25; k++) {               // least squares, without the ones that do not agree
      const A = [0, 0, 0, 0, 0, 0], B = [0, 0, 0]; for (const [x, y, z, a] of list) { A[0] += x * x; A[1] += x * y; A[2] += x * z; A[3] += y * y; A[4] += y * z; A[5] += z * z; B[0] += x * a; B[1] += y * a; B[2] += z * a; }
      const [a, b, c, d, e, f] = A, D = a * (d * f - e * e) - b * (b * f - c * e) + c * (b * e - c * d); if (Math.abs(D) < 1e-6) break;
      v = [(B[0] * (d * f - e * e) - b * (B[1] * f - e * B[2]) + c * (B[1] * e - d * B[2])) / D, (a * (B[1] * f - e * B[2]) - B[0] * (b * f - c * e) + c * (b * B[2] - B[1] * c)) / D, (a * (d * B[2] - B[1] * e) - b * (b * B[2] - B[1] * c) + B[0] * (b * e - c * d)) / D];
      const off = list.map(q => Math.abs(q[0] * v[0] + q[1] * v[1] + q[2] * v[2] - q[3])), mid = [...off].sort((a, b) => a - b)[off.length >> 1] * 3 + 1, next = list.filter((_, i) => off[i] < mid); if (next.length === list.length) break; list = next;
    }
    const F = v ? Math.hypot(...v) : 0, good = v && list.length >= 25 && F > 45 && F < 600 && v[1] / F > .15, dir = good ? v.map(x => x / F) : USUAL, full = (good ? F : 160) * dir[1];
    return { dir, found: !!good, bright: (x, z) => { const X = Math.floor(x / G.cell * nx), Z = Math.floor(z / G.cell * nz); return X < 0 || Z < 0 || X >= p.w || Z >= p.h ? 1 : Math.min(1, p.rgba[(Z * p.w + X) * 4 + 3] / full); } };
  }
  const vertexArray = set => { const v = gl.createVertexArray(); made.v.push(v); gl.bindVertexArray(v); set(); gl.bindVertexArray(null); return v; };

  /* numbers of a file, also when they do not begin where the computer would like */
  const take = (T, raw, at, n) => at % T.BYTES_PER_ELEMENT ? new T(raw.slice(at, at + n * T.BYTES_PER_ELEMENT)) : new T(raw, at, n);
  function readGround(raw, G) {
    const [cx, cz] = G.cells, w = cx + 1, H = take(Uint32Array, raw, G.heights, w * (cz + 1)), size = [cx * G.cell, cz * G.cell], at = (x, z) => G.low + H[Math.max(0, Math.min(cz, z)) * w + Math.max(0, Math.min(cx, x))] / 4294967296 * (G.high - G.low);
    const src = take(Uint16Array, raw, G.points, G.point_count * 8), pos = new Float32Array(G.point_count * 3), nrm = new Float32Array(G.point_count * 3), idx = take(Uint16Array, raw, G.index, G.index_count), tris = [];
    for (let i = 0; i < G.point_count; i++) { const x = src[i * 8], z = src[i * 8 + 2]; pos[i * 3] = x * G.cell; pos[i * 3 + 1] = at(x, z); pos[i * 3 + 2] = z * G.cell; const a = at(x - 1, z) - at(x + 1, z), b = at(x, z - 1) - at(x, z + 1), l = Math.hypot(a, 2 * G.cell, b); nrm[i * 3] = a / l; nrm[i * 3 + 1] = 2 * G.cell / l; nrm[i * 3 + 2] = b / l; }
    for (const [v, , i, n] of G.patches) triangles(idx, true, i, n, 65535, (a, b, c) => tris.push(a + v, b + v, c + v));
    const all = new Uint32Array(tris);
    return { size, at, pos, all, idx, nrm };
  }
  function load(raw) {
    clear();
    const n = new DataView(raw).getUint32(0, true), J = JSON.parse(new TextDecoder().decode(new Uint8Array(raw, 4, n))), base = 4 + n; raw = raw.slice(base);
    const G = J.ground, g = readGround(raw, G), layers = G.layers.slice(0, 8);
    const side = list => Math.min(1024, Math.max(256, ...list.map(t => t ? t.w : 0)));
    const vao = vertexArray(() => { [g.pos, g.nrm].forEach((d, i) => { buffer(gl.ARRAY_BUFFER, d); gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, 3, gl.FLOAT, false, 0, 0); }); buffer(gl.ELEMENT_ARRAY_BUFFER, g.all); });
    const colors = layers.map(l => l.color), bumps = layers.map(l => l.bump);
    map = { ...g, ...sunOf(raw, G, g.at), vao, layers, masks: weigh(raw, G, g), ta: sheets(raw, colors, side(colors)), tn: sheets(raw, bumps, side(bumps)), light: G.light[0] ? send(raw, G.light[0], true) : null, kinds: [], items: [], spot: [g.size[0] / 2, 0, g.size[1] / 2], turn: 0 };
    map.what = g.what;
    if (J.models) {
      map.info = J; map.holes = J.textures.map(t => leafy(raw, t)); map.texs = J.textures.map(t => t.dxt || t.w * t.h * 4 === t.size ? send(raw, t) : null); map.lights = J.lights.map(t => send(raw, t, true));
      map.kinds = J.models.map(m => {
        const vb = m.vb.map(([o, stride, n]) => buffer(gl.ARRAY_BUFFER, new Uint8Array(raw, o, stride * n)));
        const ib = m.ib.map(([o, n, w]) => ({ w, b: buffer(gl.ELEMENT_ARRAY_BUFFER, new Uint8Array(raw, o, n * w)), at: o, n }));
        return { m, meshes: m.meshes.map(x => ({ ...x, w: ib[x.ib].w, vao: vertexArray(() => {
          ["p", "n", "u", "v"].forEach((k, i) => { const a = x.a[k]; if (!a) return; gl.bindBuffer(gl.ARRAY_BUFFER, vb[a[0]]); gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, { 1: 2, 2: 3, 3: 4, 10: 2, 11: 4 }[a[2]], a[2] > 9 ? gl.HALF_FLOAT : gl.FLOAT, false, m.vb[a[0]][1], a[1]); });
          gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ib[x.ib].b); }) })) };
      });
      map.items = J.items.map(([kind, light, M, B]) => {
        const lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9];
        for (let i = 0; i < 8; i++) for (let r = 0; r < 3; r++) { const v = M[r * 4] * B[i & 1 ? 3 : 0] + M[r * 4 + 1] * B[i & 2 ? 4 : 1] + M[r * 4 + 2] * B[i & 4 ? 5 : 2] + M[r * 4 + 3]; lo[r] = Math.min(lo[r], v); hi[r] = Math.max(hi[r], v); }
        return { kind, light, M, w: new Float32Array([M[0], M[4], M[8], 0, M[1], M[5], M[9], 0, M[2], M[6], M[10], 0, M[3], M[7], M[11], 1]), lo, hi, mid: lo.map((v, i) => (v + hi[i]) / 2), far: Math.hypot(...lo.map((v, i) => hi[i] - v)) / 2 };
      });
      map.fires = null;
      if (J.fires && J.fires.length && J.fire.length) map.fires = { n: J.fires.length, all: J.fires, sets: [[8, 4, 32, 1], [1, 1, 1, 1.6]].map((sheet, k) => {
        const mine = J.fires.filter(f => f[4] === k); if (!mine.length) return null;
        return { sheet, n: mine.length, tex: send(raw, J.fire[k], true), v: vertexArray(() => { buffer(gl.ARRAY_BUFFER, new Float32Array(mine.flatMap(f => f.slice(0, 4)))); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 4, gl.FLOAT, false, 0, 0); gl.vertexAttribDivisor(0, 1); }) };
      }).filter(Boolean) };
      map.grass = J.grass ? sow(raw, J.grass) : null; skyOfMap(J.horizon);
      map.raw = raw;                       // the places of the points, to know where the floor is
    }
    return map;
  }
  /* where each plant is: the squares of the map say which ones grow there, and each number of a square gives always the same places */
  function sow(raw, g) {
    const side = [map.size[0] / g.w, map.size[1] / g.h], cell = side[0] * side[1], grid = new Uint8Array(raw, g.at, g.w * g.h), lots = new Map(), out = [], near = 8;
    let seed = 1; const any = () => { seed = seed * 16807 % 2147483647; return seed / 2147483647; };
    for (let z = 0; z < g.h; z++) for (let x = 0; x < g.w; x++) {
      const kinds = g.sets[grid[z * g.w + x]]; if (!kinds || !kinds.length) continue; seed = 1 + (z * 7919 + x * 104729) % 2147483646; any();
      const width = kinds.reduce((a, k) => a + k[4], 0) / kinds.length, count = Math.round(Math.max(1, Math.min(34, cell * .8 / (width * width)))), key = Math.floor(z / near) * 4096 + Math.floor(x / near);
      for (let i = 0; i < count; i++) {
        const k = kinds[Math.floor(any() * kinds.length)], X = (x + any()) * side[0], Z = (z + any()) * side[1], Y = soil(X, Z), w = Math.max(8, k[4] + (any() * 2 - 1) * k[5] * .5), h = Math.max(8, k[6] + (any() * 2 - 1) * k[7] * .5), a = any() * 3.14, own = any(); if (Y == null) continue;
        if (!lots.has(key)) lots.set(key, []); lots.get(key).push(X, Y - 2, Z, a, w, h, k[8], own, k[0], k[1], k[2], k[3]);
      }
    }
    if (!lots.size) return null;
    const list = [...lots.values()].map(d => { const lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9]; for (let i = 0; i < d.length; i += 12) for (let c = 0; c < 3; c++) { lo[c] = Math.min(lo[c], d[i + c]); hi[c] = Math.max(hi[c], d[i + c]); } const at = out.length; for (const v of d) out.push(v); return { at: at / 12, n: d.length / 12, mid: lo.map((v, i) => (v + hi[i]) / 2), far: Math.hypot(...lo.map((v, i) => hi[i] - v)) / 2 + 120 }; });
    return { list, b: buffer(gl.ARRAY_BUFFER, new Float32Array(out)), v: vertexArray(() => {}), tex: send(raw, g.tex, true), far: Math.min(g.far, 16000), hue: g.tint.map(v => Math.min(1, .45 + v * .75)) };
  }
  function clear() { made.t.forEach(t => gl.deleteTexture(t)); made.b.forEach(b => gl.deleteBuffer(b)); made.v.forEach(v => gl.deleteVertexArray(v)); made = { t: [], b: [], v: [] }; map = null; }

  /* the floor ------------------------------------------------------------------------ */
  const over = (x, z, ax, ay, az, bx, by, bz, cx, cy, cz) => {            // the height of a triangle at this point, or null
    const d = (bz - cz) * (ax - cx) + (cx - bx) * (az - cz); if (Math.abs(d) < 1e-3) return null;
    const a = ((bz - cz) * (x - cx) + (cx - bx) * (z - cz)) / d, b = ((cz - az) * (x - cx) + (ax - cx) * (z - cz)) / d; if (a < -1e-4 || b < -1e-4 || a + b > 1.0001) return null;
    const nx = (by - ay) * (cz - az) - (bz - az) * (cy - ay), ny = (bz - az) * (cx - ax) - (bx - ax) * (cz - az), nz = (bx - ax) * (cy - ay) - (by - ay) * (cx - ax);
    return Math.abs(ny) < .5 * Math.hypot(nx, ny, nz) ? null : a * ay + b * by + (1 - a - b) * cy;
  };
  const cells = () => {                                                // the triangles of the ground, by squares of the map
    if (map.grid) return map.grid;
    const n = 64, g = map.grid = { n, list: Array.from({ length: n * n }, () => []) }, p = map.pos, a = map.all, sx = n / map.size[0], sz = n / map.size[1], c = v => Math.max(0, Math.min(n - 1, v));
    for (let i = 0; i < a.length; i += 3) { const X = [0, 1, 2].map(k => p[a[i + k] * 3] * sx), Z = [0, 1, 2].map(k => p[a[i + k] * 3 + 2] * sz); for (let z = c(Math.floor(Math.min(...Z))); z <= c(Math.floor(Math.max(...Z) - 1e-6)); z++) for (let x = c(Math.floor(Math.min(...X))); x <= c(Math.floor(Math.max(...X) - 1e-6)); x++) g.list[z * n + x].push(i); }
    return g;
  };
  function soil(x, z) {
    if (!map || x < 0 || z < 0 || x >= map.size[0] || z >= map.size[1]) return null;
    const g = cells(), p = map.pos, a = map.all; let best = null;
    for (const i of g.list[Math.floor(z / map.size[1] * g.n) * g.n + Math.floor(x / map.size[0] * g.n)]) { const A = a[i] * 3, B = a[i + 1] * 3, C = a[i + 2] * 3, h = over(x, z, p[A], p[A + 1], p[A + 2], p[B], p[B + 1], p[B + 2], p[C], p[C + 1], p[C + 2]); if (h != null && (best == null || h > best)) best = h; }
    return best;
  }
  /* the corners of a mesh where its thing is on the map */
  function points(K, m, M) {
    const [o, stride, count] = K.m.vb[m.a.p[0]], [io, n, w] = K.m.ib[m.ib], P = m.pts ||= take(Float32Array, map.raw, o + m.a.p[1], Math.floor((count * stride - m.a.p[1]) / 4)), I = m.idx ||= take(w === 1 ? Uint8Array : w === 2 ? Uint16Array : Uint32Array, map.raw, io, n), s = stride / 4;
    const at = r => i => M[r] * P[i * s] + M[r + 1] * P[i * s + 1] + M[r + 2] * P[i * s + 2] + M[r + 3];
    return { X: at(0), Y: at(4), Z: at(8), I, stop: w === 1 ? 255 : w === 2 ? 65535 : 4294967295 };
  }
  /* how far one can see from a point in a direction, up to a limit. leaves: they count too */
  function sight(from, dir, most, leaves) {
    let best = most; const to = from.map((v, i) => v + dir[i] * most);
    for (let d = 100; d < most; d += 100) { const y = soil(from[0] + dir[0] * d, from[2] + dir[2] * d); if (y != null && y > from[1] + dir[1] * d) { best = d; break; } }
    for (const t of map.items) {
      if ([0, 1, 2].some(i => Math.min(from[i], to[i]) > t.hi[i] || Math.max(from[i], to[i]) < t.lo[i])) continue;
      const K = map.kinds[t.kind];
      for (const m of K.meshes) {
        if (m.water || m.clear || !m.a.p || !leaves && map.holes[m.tex]) continue;
        const { X, Y, Z, I, stop } = points(K, m, t.M);
        triangles(I, m.strip, m.i, m.n, stop, (a, b, c) => {
          const ax = X(a), ay = Y(a), az = Z(a), ex = X(b) - ax, ey = Y(b) - ay, ez = Z(b) - az, fx = X(c) - ax, fy = Y(c) - ay, fz = Z(c) - az;
          const px = dir[1] * fz - dir[2] * fy, py = dir[2] * fx - dir[0] * fz, pz = dir[0] * fy - dir[1] * fx, det = ex * px + ey * py + ez * pz; if (Math.abs(det) < 1e-6) return;
          const sx = from[0] - ax, sy = from[1] - ay, sz = from[2] - az, u = (sx * px + sy * py + sz * pz) / det; if (u < 0 || u > 1) return;
          const qx = sy * ez - sz * ey, qy = sz * ex - sx * ez, qz = sx * ey - sy * ex, v = (dir[0] * qx + dir[1] * qy + dir[2] * qz) / det; if (v < 0 || u + v > 1) return;
          const d = (fx * qx + fy * qy + fz * qz) / det; if (d > 1 && d < best) best = d;
        });
      }
    }
    return best;
  }
  /* how much sun gets to a person at a point: by what is in the way, and by the light that the game keeps for the ground */
  function sunAt(x, y, z) {
    let sum = 0; for (const h of [55, 140]) { const p = [x, y + h, z]; sum += sight(p, map.dir, 9000) < 9000 ? 0 : sight(p, map.dir, 5000, true) < 5000 ? .5 : 1; }
    const base = soil(x, z); return base != null && Math.abs(base - y) < 60 ? sum / 2 * .7 + map.bright(x, z) * .3 : sum / 2;
  }
  /* the best side to look from at a point of the map: room behind the camera, something to see at the back, and the sun in front */
  function side(x, y, z) {
    let best = [-1e9, 0];
    for (let k = 0; k < 16; k++) {
      const a = k * Math.PI / 8, d = [Math.sin(a), 0, Math.cos(a)], free = Math.min(...[-.12, 0, .12].map(o => sight([x, y + 110, z], [Math.sin(a + o), .06, Math.cos(a + o)], 1500))), back = sight([x, y + 150, z], [-d[0], .06, -d[2]], 5000);
      const v = Math.min(free, 1200) / 120 + (back < 450 ? -3 : back < 4900 ? 2.5 : 0) + 1.5 * (d[0] * map.dir[0] + d[2] * map.dir[2]); if (v > best[0]) best = [v, a];
    }
    return best[1];
  }
  /* the floors at a point of the map with room for a person, from the lowest one */
  function floors(x, z) {
    if (!map) return [];
    const earth = soil(x, z), list = earth == null ? [] : [earth];
    for (const t of map.items) {
      if (x < t.lo[0] || x > t.hi[0] || z < t.lo[2] || z > t.hi[2] || earth != null && t.hi[1] < earth) continue;
      const K = map.kinds[t.kind], M = t.M;
      for (const m of K.meshes) {
        if (m.water || m.clear || !m.a.p) continue;
        const { X, Y, Z, I, stop } = points(K, m, M);
        triangles(I, m.strip, m.i, m.n, stop, (a, b, c) => { const h = over(x, z, X(a), Y(a), Z(a), X(b), Y(b), Z(b), X(c), Y(c), Z(c)); if (h != null && (earth == null || h > earth - 3)) list.push(h); });
      }
    }
    list.sort((a, b) => a - b); return list.filter((h, i) => i === list.length - 1 || list[i + 1] > h + 190);
  }
  /* where the feet go: the lowest one, or the one that is closest to a height */
  function floor(x, z, near) { const free = floors(x, z); return !free.length ? null : near == null ? free[0] : free.reduce((a, b) => Math.abs(b - near) < Math.abs(a - near) ? b : a); }
  /* good places for a photo: flat ground with things around, but not on top */
  function places() {
    if (map.good) return map.good;
    const out = [], C = 500;
    for (let z = C * 4; z < map.size[1] - C * 4; z += C) for (let x = C * 4; x < map.size[0] - C * 4; x += C) {
      const y = soil(x, z); if (y == null) continue; let flat = 0;
      for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const q = soil(x + a * C * .8, z + b * C * .8); flat = Math.max(flat, q == null ? 1e3 : Math.abs(q - y)); }
      if (flat > 60) continue;
      let close = 0, around = 0; const sides = [0, 0, 0, 0];
      for (const t of map.items) { if (map.kinds[t.kind].meshes[0].water) { if (t.lo[1] > y - 20 && x > t.lo[0] && x < t.hi[0] && z > t.lo[2] && z < t.hi[2]) close = 9; continue; } const dx = Math.max(t.lo[0] - x, 0, x - t.hi[0]), dz = Math.max(t.lo[2] - z, 0, z - t.hi[2]), d = Math.hypot(dx, dz); if (d < 260 && t.hi[1] > y + 40) close++; else if (d < 3500 && t.hi[1] > y + 200) { around += Math.min(1, t.far / 700); sides[(t.mid[0] > x ? 1 : 0) + (t.mid[2] > z ? 2 : 0)] += 1; } }
      if (!close && around > 2) out.push({ x, z, score: Math.min(around, 25) + sides.filter(Boolean).length * 2, sides });
    }
    out.sort((a, b) => b.score - a.score); return map.good = out.length ? out : [{ x: map.size[0] / 2, z: map.size[1] / 2, sides: [0, 0, 0, 0] }];
  }

  /* a small picture of a map seen from above, from its ground alone */
  function sketch(raw, size) {
    const n = new DataView(raw).getUint32(0, true), G = JSON.parse(new TextDecoder().decode(new Uint8Array(raw, 4, n))).ground; raw = raw.slice(4 + n);
    const g = readGround(raw, G), P = g.pos, c = new OffscreenCanvas(size, size), x = c.getContext("2d"), b = [1e9, 1e9, -1e9, -1e9];
    for (let i = 0; i < g.all.length; i++) { const k = g.all[i] * 3; b[0] = Math.min(b[0], P[k]); b[1] = Math.min(b[1], P[k + 2]); b[2] = Math.max(b[2], P[k]); b[3] = Math.max(b[3], P[k + 2]); }
    if (!G.far.length || b[2] <= b[0]) return c;
    const k = size * .96 / Math.max(b[2] - b[0], b[3] - b[1]), ox = (size - (b[2] - b[0]) * k) / 2 - b[0] * k, oz = (size - (b[3] - b[1]) * k) / 2 - b[1] * k;
    x.beginPath(); for (let i = 0; i < g.all.length; i += 3) { const [A, B, C] = [0, 1, 2].map(j => g.all[i + j] * 3); x.moveTo(P[A] * k + ox, P[A + 2] * k + oz); x.lineTo(P[B] * k + ox, P[B + 2] * k + oz); x.lineTo(P[C] * k + ox, P[C + 2] * k + oz); } x.fill("nonzero"); x.globalCompositeOperation = "source-atop";
    const F = pixels(raw, G.far[0], G.far[0].levels > 2 ? 1 : 0), f = new OffscreenCanvas(F.w, F.h), [cx, cz] = G.cells; f.getContext("2d").putImageData(new ImageData(F.rgba, F.w, F.h), 0, 0); x.drawImage(f, ox, oz, g.size[0] * k, g.size[1] * k);
    const im = new ImageData(cx, cz); for (let z = 0; z < cz; z++) for (let i = 0; i < cx; i++) { const s = (g.at(i, z) + g.at(i, z + 1) - g.at(i + 1, z) - g.at(i + 1, z + 1) + g.at(i, z) + g.at(i + 1, z) - g.at(i, z + 1) - g.at(i + 1, z + 1)) / 900, o = (z * cx + i) * 4, v = s > 0 ? 255 : 0; im.data.set([v, v, v, Math.min(150, Math.abs(s) * 110)], o); }
    const s = new OffscreenCanvas(cx, cz); s.getContext("2d").putImageData(im, 0, 0); x.drawImage(s, ox, oz, g.size[0] * k, g.size[1] * k);
    return c;
  }

  /* drawing ----------------------------------------------------------------------------- */
  const mul = (a, b) => { const o = new Float32Array(16); for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) o[c * 4 + r] = a[r] * b[c * 4] + a[4 + r] * b[c * 4 + 1] + a[8 + r] * b[c * 4 + 2] + a[12 + r] * b[c * 4 + 3]; return o; };
  /* from the map to the scene */
  const move = () => { const c = Math.cos(map.turn), s = Math.sin(map.turn), [x, y, z] = map.spot; return new Float32Array([c, 0, -s, 0, 0, 1, 0, 0, s, 0, c, 0, -(c * x + s * z), -y, s * x - c * z, 1]); };
  const toMap = (x, y, z) => { const c = Math.cos(map.turn), s = Math.sin(map.turn), p = map.spot; return [c * x - s * z + p[0], y + p[1], s * x + c * z + p[2]]; };
  const turned = (x, y, z) => { const c = Math.cos(map.turn), s = Math.sin(map.turn); return [c * x - s * z, y, s * x + c * z]; };
  const toScene = ([x, y, z]) => { const c = Math.cos(map.turn), s = Math.sin(map.turn); return [c * x + s * z, y, c * z - s * x]; };
  const SHADOW = 2048; let deep = null;
  function shadow(cast, dir) {
    if (!deep) {
      deep = { t: gl.createTexture(), f: gl.createFramebuffer() }; gl.bindTexture(gl.TEXTURE_2D, deep.t); gl.texStorage2D(gl.TEXTURE_2D, 1, gl.DEPTH_COMPONENT24, SHADOW, SHADOW);
      for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE], [gl.TEXTURE_COMPARE_MODE, gl.COMPARE_REF_TO_TEXTURE], [gl.TEXTURE_COMPARE_FUNC, gl.LEQUAL]]) gl.texParameteri(gl.TEXTURE_2D, k, v);
    }
    const lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9]; for (const x of cast) { const p = x.now || x.pos; for (let i = 0; i < p.length; i += 21) for (let c = 0; c < 3; c++) { lo[c] = Math.min(lo[c], p[i + c]); hi[c] = Math.max(hi[c], p[i + c]); } }
    const mid = lo.map((v, i) => (v + hi[i]) / 2), R = Math.max(60, Math.hypot(...lo.map((v, i) => hi[i] - v)) / 2) * 1.08, up = Math.abs(dir[1]) > .95 ? [1, 0, 0] : [0, 1, 0], cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], unit = a => { const l = Math.hypot(...a); return a.map(v => v / l); }, X = unit(cross(up, dir)), Y = cross(dir, X), dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], F = R * 5;
    const m = new Float32Array([X[0] / R, Y[0] / R, -dir[0] / F, 0, X[1] / R, Y[1] / R, -dir[1] / F, 0, X[2] / R, Y[2] / R, -dir[2] / F, 0, -dot(X, mid) / R, -dot(Y, mid) / R, dot(dir, mid) / F, 1]);
    const was = gl.getParameter(gl.FRAMEBUFFER_BINDING), view = gl.getParameter(gl.VIEWPORT);
    gl.bindFramebuffer(gl.FRAMEBUFFER, deep.f); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, deep.t, 0); gl.drawBuffers([gl.NONE]);
    gl.viewport(0, 0, SHADOW, SHADOW); gl.enable(gl.DEPTH_TEST); gl.depthMask(true); gl.clear(gl.DEPTH_BUFFER_BIT); gl.disable(gl.CULL_FACE); gl.enable(gl.POLYGON_OFFSET_FILL); gl.polygonOffset(2, 8);
    gl.useProgram(DEEP.p); gl.uniformMatrix4fv(DEEP.m, false, m); for (const i of [1, 2]) gl.disableVertexAttribArray(i);
    for (const x of cast) { gl.bindBuffer(gl.ARRAY_BUFFER, x.b[0]); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 0, 0); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, x.b[3]); gl.drawElements(gl.TRIANGLES, x.n, gl.UNSIGNED_INT, 0); }
    gl.disable(gl.POLYGON_OFFSET_FILL); gl.bindFramebuffer(gl.FRAMEBUFFER, was); gl.viewport(...view);
    return m;
  }
  /* one triangle that covers the whole picture */
  let corner = null; const corners = () => corner ||= (() => { const v = gl.createVertexArray(); gl.bindVertexArray(v); const b = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), gl.STATIC_DRAW); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 0, 0); return v; })();
  /* cam: the camera of the scene. dir: where the light comes from, in the scene. cast: who throws a shadow */
  let sheet = null;
  function draw(cam, o) {
    if (!o.blur || o.flat) return paintAll(cam, o);
    const was = gl.getParameter(gl.FRAMEBUFFER_BINDING), [, , W, H] = gl.getParameter(gl.VIEWPORT), n = Math.min(4, gl.getParameter(gl.MAX_SAMPLES)), key = W + "x" + H;
    if (!sheet || sheet.key !== key) {
      if (sheet) { sheet.f.forEach(f => gl.deleteFramebuffer(f)); sheet.r.forEach(r => gl.deleteRenderbuffer(r)); sheet.t.forEach(t => gl.deleteTexture(t)); }
      const f = [gl.createFramebuffer(), gl.createFramebuffer()], r = [], t = [];
      gl.bindFramebuffer(gl.FRAMEBUFFER, f[0]); for (const [at, form] of [[gl.COLOR_ATTACHMENT0, gl.RGBA8], [gl.DEPTH_ATTACHMENT, gl.DEPTH_COMPONENT24]]) { const b = gl.createRenderbuffer(); r.push(b); gl.bindRenderbuffer(gl.RENDERBUFFER, b); gl.renderbufferStorageMultisample(gl.RENDERBUFFER, n, form, W, H); gl.framebufferRenderbuffer(gl.FRAMEBUFFER, at, gl.RENDERBUFFER, b); }
      gl.activeTexture(gl.TEXTURE0); gl.bindFramebuffer(gl.FRAMEBUFFER, f[1]); for (const [at, form] of [[gl.COLOR_ATTACHMENT0, gl.RGBA8], [gl.DEPTH_ATTACHMENT, gl.DEPTH_COMPONENT24]]) { const x = gl.createTexture(); t.push(x); gl.bindTexture(gl.TEXTURE_2D, x); gl.texStorage2D(gl.TEXTURE_2D, 1, form, W, H); for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, form === gl.RGBA8 ? gl.LINEAR : gl.NEAREST], [gl.TEXTURE_MAG_FILTER, form === gl.RGBA8 ? gl.LINEAR : gl.NEAREST], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, v); gl.framebufferTexture2D(gl.FRAMEBUFFER, at, gl.TEXTURE_2D, x, 0); }
      sheet = { key, f, r, t };
    }
    gl.bindFramebuffer(gl.FRAMEBUFFER, sheet.f[0]); gl.viewport(0, 0, W, H); gl.depthMask(true); gl.clearColor(0, 0, 0, 1); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT); paintAll(cam, o);
    gl.bindFramebuffer(gl.READ_FRAMEBUFFER, sheet.f[0]); gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, sheet.f[1]); gl.blitFramebuffer(0, 0, W, H, 0, 0, W, H, gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT, gl.NEAREST);
    gl.bindFramebuffer(gl.FRAMEBUFFER, was); gl.viewport(0, 0, W, H); gl.useProgram(FAR.p); gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, sheet.t[1]); gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, sheet.t[0]);
    gl.uniform1i(FAR.c, 0); gl.uniform1i(FAR.z, 1); gl.uniform2f(FAR.px, 1 / W, 1 / H); gl.uniform4f(FAR.lens, o.focus[0], o.blur * BLUR * H * cam.zoom, cam.near, cam.far); gl.uniform2f(FAR.span, o.focus[1], 0);
    gl.disable(gl.BLEND); gl.disable(gl.CULL_FACE); gl.enable(gl.DEPTH_TEST); gl.depthFunc(gl.ALWAYS); gl.bindVertexArray(corners()); gl.drawArrays(gl.TRIANGLES, 0, 3); gl.bindVertexArray(null); gl.depthFunc(gl.LEQUAL);
    gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, null); gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, null);
  }
  function paintAll(cam, { sky = "day", fog = .5, cast = [], flat = false, time = 0, grass = true, fire = true }) {
    const K = SKIES[sky] || SKIES.day, T = move(), m = mul(cam.m, T), from = toMap(...cam.from), sun = map.dir, dir = toScene(sun), far = flat ? 0 : .000004 + fog * fog * .00026;
    const cm = cast.length ? mul(shadow(cast, dir), T) : null;
    const near = !flat && fire ? hearths(time) : null;
    const use = p => {
      gl.useProgram(p.p); gl.uniform1f(p.warm, near ? warmth(K) : 0); if (near) gl.uniform4fv(p.lamps, near); gl.uniformMatrix4fv(p.m, false, m); gl.uniform3fv(p.from, from); gl.uniform3fv(p.sun, K.sun); gl.uniform3fv(p.sky, K.sky); gl.uniform3fv(p.top, K.top); gl.uniform3fv(p.low, K.low); gl.uniform3fv(p.glow, K.glow); gl.uniform3fv(p.dir, sun); gl.uniform1f(p.cloud, K.cloud); gl.uniform1f(p.fog, far);
      gl.uniform1f(p.casts, cm ? 1 : 0); gl.uniform1i(p.dark, 7); if (cm) { gl.uniformMatrix4fv(p.cm, false, cm); bind(7, deep.t); }
    };
    const bind = (i, t, kind = gl.TEXTURE_2D) => { gl.activeTexture(gl.TEXTURE0 + i); gl.bindTexture(kind, t); };
    gl.disable(gl.CULL_FACE); gl.disable(gl.BLEND); gl.enable(gl.DEPTH_TEST); gl.depthFunc(gl.LEQUAL); gl.depthMask(true);
    if (!flat) {                                                     // the sky: from each corner of the picture, where it looks
      const c = cam.m, W = (x, y) => { const A = [c[0] - x * c[3], c[4] - x * c[7], c[8] - x * c[11]], B = [c[1] - y * c[3], c[5] - y * c[7], c[9] - y * c[11]], d = [A[1] * B[2] - A[2] * B[1], A[2] * B[0] - A[0] * B[2], A[0] * B[1] - A[1] * B[0]], l = d[0] * c[3] + d[1] * c[7] + d[2] * c[11]; return turned(...d.map(v => v / l)); };
      const o = W(0, 0), a = W(1, 0).map((v, i) => v - o[i]), b = W(0, 1).map((v, i) => v - o[i]);
      use(HEAVEN); gl.uniformMatrix4fv(HEAVEN.w, false, new Float32Array([...a, 0, ...b, 0, ...o, 0, 0, 0, 0, 1])); gl.depthMask(false); gl.bindVertexArray(corners()); gl.drawArrays(gl.TRIANGLES, 0, 3); gl.depthMask(true);
    }
    const L = map.layers;
    use(GROUND); gl.uniform2fv(GROUND.size, map.size); gl.uniform1i(GROUND.count, L.length); gl.uniform1fv(GROUND.scale, new Float32Array(8).map((_, i) => L[i] ? L[i].scale : 0)); gl.uniform1fv(GROUND.bumps, new Float32Array(8).map((_, i) => L[i] && L[i].bump ? 1 : 0));
    ["ma", "mb", "tl", "ta", "tn"].forEach((k, i) => gl.uniform1i(GROUND[k], i)); bind(0, map.masks[0]); bind(1, map.masks[1]); bind(2, map.light); bind(3, map.ta, gl.TEXTURE_2D_ARRAY); bind(4, map.tn, gl.TEXTURE_2D_ARRAY);
    gl.bindVertexArray(map.vao); gl.drawElements(gl.TRIANGLES, map.all.length, gl.UNSIGNED_INT, 0);
    // the things that are inside the picture
    const planes = [[1, 0], [-1, 0], [0, 1], [0, -1]].map(([a, b]) => { const p = [0, 1, 2, 3].map(i => m[i * 4 + 3] + a * m[i * 4] + b * m[i * 4 + 1]), l = Math.hypot(p[0], p[1], p[2]); return p.map(v => v / l); });
    const seen = map.items.filter(t => planes.every(p => p[0] * t.mid[0] + p[1] * t.mid[1] + p[2] * t.mid[2] + p[3] > -t.far) && (flat || t.far * 900 > Math.hypot(t.mid[0] - from[0], t.mid[2] - from[2])));
    if (map.grass && grass && !flat) {
      const g = map.grass; use(PLANTS); gl.uniform1i(PLANTS.tx, 0); gl.uniform1i(PLANTS.tl, 2); gl.uniform2fv(PLANTS.size, map.size); gl.uniform1f(PLANTS.t, time); gl.uniform3fv(PLANTS.hue, g.hue); bind(0, g.tex); bind(2, map.light); gl.bindVertexArray(g.v); gl.bindBuffer(gl.ARRAY_BUFFER, g.b);
      for (const i of [0, 1, 2]) { gl.enableVertexAttribArray(i); gl.vertexAttribDivisor(i, 1); }
      for (const c of g.list) {
        const d = Math.hypot(c.mid[0] - from[0], c.mid[2] - from[2]) - c.far; if (d > g.far || !planes.every(p => p[0] * c.mid[0] + p[1] * c.mid[1] + p[2] * c.mid[2] + p[3] > -c.far)) continue;
        for (const i of [0, 1, 2]) gl.vertexAttribPointer(i, 4, gl.FLOAT, false, 48, c.at * 48 + i * 16);
        gl.drawArraysInstanced(gl.TRIANGLES, 0, 12, d > g.far * .5 ? c.n >> 1 : c.n);
      }
    }
    const paint = (P, water) => {
      use(P); if (!water) { gl.uniform1i(P.t, 0); gl.uniform1i(P.tb, 1); gl.uniform1i(P.tl, 2); }
      for (const t of seen) for (const x of map.kinds[t.kind].meshes) {
        if (x.water !== water || !water && !map.texs[x.tex]) continue;
        gl.uniformMatrix4fv(P.w, false, t.w);
        if (!water) { const b = map.texs[x.bump], l = x.a.v && map.lights[t.light]; bind(0, map.texs[x.tex]); gl.uniform1f(P.relief, b ? 1 : 0); if (b) bind(1, b); gl.uniform1f(P.baked, l ? 1 : 0); if (l) bind(2, l); }
        gl.bindVertexArray(x.vao); gl.drawElements(x.strip ? gl.TRIANGLE_STRIP : gl.TRIANGLES, x.n, x.w === 1 ? gl.UNSIGNED_BYTE : x.w === 2 ? gl.UNSIGNED_SHORT : gl.UNSIGNED_INT, x.i * x.w);
      }
    };
    if (map.texs) { paint(THING, false); gl.enable(gl.BLEND); gl.blendFuncSeparate(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA, gl.ONE, gl.ONE_MINUS_SRC_ALPHA); paint(WATER, true); gl.disable(gl.BLEND); }
    gl.bindVertexArray(null); for (let i = 0; i < 8; i++) { bind(i, null); if (i === 3 || i === 4) bind(i, null, gl.TEXTURE_2D_ARRAY); } gl.activeTexture(gl.TEXTURE0);
  }
  /* how much the fires light the place: a lot at night, a little by day */
  const warmth = K => Math.max(.12, 1.25 - 1.05 * (K.sun[0] * .3 + K.sun[1] * .6 + K.sun[2] * .1));
  /* the fires that are closest to the scene, on the map: x, y, z and the square of how far they light */
  function hearths(time) {
    const f = map && map.fires; if (!f) return null; const [x, , z] = map.spot, key = x + "," + z;
    if (f.key !== key) { f.key = key; f.near = f.all.map(q => [Math.hypot(q[0] - x, q[2] - z), q]).sort((a, b) => a[0] - b[0]).slice(0, 6).filter(q => q[0] < 6000).map(q => q[1]); }
    if (!f.near.length) return null; const out = new Float32Array(24);
    f.near.forEach((q, i) => out.set([q[0], q[1] + q[3] * .5, q[2], (q[4] ? 30000 : 115000 + q[3] * 900) * (1 + .1 * Math.sin(time * 11 + i * 2.1) + .07 * Math.sin(time * 17.3 + i))], i * 4)); return out;
  }
  /* the fires go after the characters, because one sees through them */
  function burn(cam, { fog = .5, time = 0 }) {
    const f = map && map.fires; if (!f) return; const from = toMap(...cam.from);
    gl.useProgram(FIRES.p); gl.uniformMatrix4fv(FIRES.m, false, mul(cam.m, move())); gl.uniform3fv(FIRES.from, from); gl.uniform1f(FIRES.t, time); gl.uniform1f(FIRES.fog, .000004 + fog * fog * .00026); gl.uniform1i(FIRES.tx, 0); gl.activeTexture(gl.TEXTURE0);
    gl.enable(gl.DEPTH_TEST); gl.depthMask(false); gl.disable(gl.CULL_FACE); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    for (const x of f.sets) { gl.bindTexture(gl.TEXTURE_2D, x.tex); gl.uniform4fv(FIRES.sheet, x.sheet); gl.bindVertexArray(x.v); gl.drawArraysInstanced(gl.TRIANGLES, 0, 6, x.n); } gl.bindVertexArray(null); gl.disable(gl.BLEND); gl.depthMask(true); gl.bindTexture(gl.TEXTURE_2D, null);
  }
  /* the textures of the map, for the window that shows them: [{ part, file, index, w, h, …, use }] */
  function textures() {
    const G = map.info.ground, out = [], add = (t, part, use, set) => { if (t) out.push({ ...t, part, use, set }); };
    map.layers.forEach((l, i) => { add(l.color && { ...l.color, layer: i }, "ground", `Ground ${i + 1}`, p => layer(map.ta, i, p)); });
    G.far.forEach(t => add({ ...t, far: true }, "ground", "Ground seen from afar", () => {}));
    if (map.info.grass) add(map.info.grass.tex, "ground", "Plants", p => { if (map.grass) map.grass.tex = swap(map.grass.tex, p, true); });
    const color = new Set(), bump = new Set(); for (const k of map.kinds) for (const m of k.meshes) { if (m.tex != null) color.add(m.tex); if (m.bump != null) bump.add(m.bump); }
    map.info.textures.forEach((t, i) => { if (color.has(i)) add(t, "things", `Object ${i + 1}`, p => renew(i, p)); });
    map.layers.forEach((l, i) => { add(l.bump, "ground", `Relief of ground ${i + 1}`, p => layer(map.tn, i, p)); });
    map.info.textures.forEach((t, i) => { if (bump.has(i) && !color.has(i)) add(t, "things", `Relief ${i + 1}`, p => renew(i, p)); });
    return out;
  }
  /* the texture of the ground from afar, t, when some layers have other pictures: each point takes as much more or less of
     each color as the new picture has. fresh: Map of layer → picture */
  function afar(t, fresh) {
    if (!map || !map.what || !fresh.size) return null;
    const mean = p => { const s = [0, 0, 0], n = p.rgba.length / 4; for (let i = 0; i < p.rgba.length; i += 4) for (let c = 0; c < 3; c++) s[c] += p.rgba[i + c]; return s.map(v => v / n + 2); };
    const F = pixels(map.raw, t), W = map.what, out = new Uint8ClampedArray(F.rgba), ratio = [];
    for (const [i, p] of fresh) { const l = map.layers[i]; if (!l || !l.color) continue; const a = mean(pixels(map.raw, l.color)), b = mean(p); ratio[i] = b.map((v, c) => v / a[c]); }
    for (let y = 0; y < F.h; y++) for (let x = 0; x < F.w; x++) { const r = ratio[W.list[Math.floor((y + .5) / F.h * W.d) * W.w + Math.floor((x + .5) / F.w * W.w)]]; if (!r) continue; const k = (y * F.w + x) * 4; for (let c = 0; c < 3; c++) out[k + c] = F.rgba[k + c] * r[c]; }
    return { w: F.w, h: F.h, rgba: out };
  }
  /* p: { w, h, rgba } */
  function swap(x, p, edge) { gl.deleteTexture(x); made.t = made.t.filter(t => t !== x); const n = texture(); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, p.w, p.h, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(p.rgba.buffer.slice(0))); gl.generateMipmap(gl.TEXTURE_2D); finish(gl.TEXTURE_2D, 12, edge); return n; }
  function renew(i, p) { map.texs[i] = swap(map.texs[i], p); }
  function layer(x, i, p) {
    const side = x.side, a = new OffscreenCanvas(p.w, p.h), b = new OffscreenCanvas(side, side), c = b.getContext("2d"), d = new Uint8ClampedArray(p.rgba); for (let k = 3; k < d.length; k += 4) d[k] = 255;
    a.getContext("2d").putImageData(new ImageData(d, p.w, p.h), 0, 0); c.imageSmoothingQuality = "high"; c.drawImage(a, 0, 0, side, side);
    gl.bindTexture(gl.TEXTURE_2D_ARRAY, x); gl.texSubImage3D(gl.TEXTURE_2D_ARRAY, 0, 0, 0, i, side, side, 1, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(c.getImageData(0, 0, side, side).data.buffer)); gl.generateMipmap(gl.TEXTURE_2D_ARRAY); gl.bindTexture(gl.TEXTURE_2D_ARRAY, null);
  }
  return { load, clear, draw, burn, afar, hearths, warmth, sight, sunAt, turned, textures, floor, floors, side, sketch, soil, places, toMap, toScene, pixels, get map() { return map; } };
};

/* rain, snow and petals: they have no files, each one knows its place from its number */
const WEATHERS = { "": "None", rain: "Rain", snow: "Snow", petals: "Petals" };
const makeWeather = gl => {
  const sh = (t, s) => { const x = gl.createShader(t); gl.shaderSource(x, "#version 300 es\nprecision highp float;precision highp int;\n" + s); gl.compileShader(x); if (!gl.getShaderParameter(x, gl.COMPILE_STATUS)) console.error(gl.getShaderInfoLog(x)); return x; }, p = gl.createProgram();
  gl.attachShader(p, sh(gl.VERTEX_SHADER, `uniform mat4 m;uniform vec3 mid,from,R,Y;uniform float box,t,dot_;uniform int kind;out vec2 q;out float near;
    float h(float n){return fract(sin(n)*43758.5453);}
    void main(){float i=float(gl_InstanceID);vec3 r=vec3(h(i*1.17+.3),h(i*2.31+.7),h(i*3.73+.1));vec2 c=vec2(gl_VertexID==1||gl_VertexID==2||gl_VertexID==4?1.:-1.,gl_VertexID==2||gl_VertexID==4||gl_VertexID==5?1.:-1.);q=c;
      vec3 v=kind==0?vec3(-150.,-1500.,60.):kind==1?vec3(-26.,-75.-40.*r.x,12.):vec3(-65.,-62.-26.*r.z,28.);
      vec3 w=r*box+v*t;if(kind>0)w+=vec3(sin(t*(.6+r.y)+r.x*40.),.25*sin(t*1.7+r.z*30.),cos(t*(.5+r.x)+r.z*40.))*(kind==1?14.:34.);
      vec3 P=mod(w,box)-box*.5+mid+vec3(0.,box*.12,0.);vec3 d=P-from;float D=length(d),W=1.;near=smoothstep(25.,95.,D);vec3 a,b;
      if(kind==0){a=normalize(v);W=max(.34,D*dot_*.8);b=normalize(cross(a,d))*W;near*=max(.45,.34/W);a*=24.+14.*r.x;}else if(kind==1){float s=max(1.2+1.9*r.z,D*dot_*1.1);a=Y*s;b=R*s;}
      else{float k=t*(1.+r.x)+r.z*50.,l=r.y*6.28;a=vec3(cos(l),sin(k)*.8,sin(l));b=normalize(cross(a,vec3(sin(k*.7),1.,cos(k))));float s=max(1.,D*dot_*.35);a*=6.4*s;b*=4.6*s;}
      gl_Position=m*vec4(P+a*c.y+b*c.x,1.);}`));
  gl.attachShader(p, sh(gl.FRAGMENT_SHADER, `in vec2 q;in float near;uniform vec3 tint;uniform int kind;out vec4 o;void main(){float a;vec3 c;
      if(kind==0){a=.42*(1.-abs(q.x)*.6)*(1.-q.y*q.y);c=vec3(.80,.86,.93);}else if(kind==1){a=.92*(1.-smoothstep(.35,1.,length(q)));c=vec3(1.);}
      else{float w=sqrt(max(0.,1.-q.y*q.y))*(.75+.25*q.y);if(abs(q.x)>w||(q.y>.72&&abs(q.x)<(q.y-.72)*1.1))discard;a=.96;c=mix(vec3(.98,.80,.86),vec3(.93,.52,.66),.5-.5*q.y);}
      if(a*near<.004)discard;o=vec4(c*tint,a*near);}`));
  gl.linkProgram(p); const u = {}; for (const k of ["m", "mid", "from", "R", "Y", "box", "t", "dot_", "kind", "tint"]) u[k] = gl.getUniformLocation(p, k); const none = gl.createVertexArray();
  return { draw(cam, { kind, power, mid, tint, time }) {
    const n = { rain: 0, snow: 1, petals: 2 }[kind]; if (n == null) return; const box = Math.max(900, Math.min(3200, cam.D * 2.2));
    gl.useProgram(p); gl.uniformMatrix4fv(u.m, false, cam.m); gl.uniform3fv(u.mid, mid); gl.uniform3fv(u.from, cam.from); gl.uniform3fv(u.R, cam.R); gl.uniform3fv(u.Y, cam.U); gl.uniform1f(u.box, box); gl.uniform1f(u.dot_, 2 * Math.tan(.36) / (gl.getParameter(gl.VIEWPORT)[3] * cam.zoom)); gl.uniform1f(u.t, time + 40); gl.uniform1i(u.kind, n); gl.uniform3fv(u.tint, tint.map(v => Math.max(.45, v)));
    gl.enable(gl.DEPTH_TEST); gl.depthMask(false); gl.disable(gl.CULL_FACE); gl.disable(gl.POLYGON_OFFSET_FILL); gl.enable(gl.BLEND); gl.blendFuncSeparate(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA, gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    gl.bindVertexArray(none); gl.drawArraysInstanced(gl.TRIANGLES, 0, 6, Math.round([9000, 5200, 1500][n] * (.1 + .9 * power))); gl.bindVertexArray(null); gl.disable(gl.BLEND); gl.depthMask(true);
  } };
};
