"use strict";
/* 3D preview: plain WebGL, textures decoded here so it works on any graphics card. */
/* main: the view that this one follows, if it is the second one */
const makeViewer = (canvas, main) => {
  const gl = canvas.getContext("webgl2", { antialias: false, preserveDrawingBuffer: true }) || canvas.getContext("webgl", { antialias: true, preserveDrawingBuffer: true });
  const st = { yaw: 0.45, pitch: 0.08, dist: 3, pan: [0, 0], center: [0, 0, 0], size: 1, tex: true, wire: false, spin: false, pose: "" };
  /* Poses. Each bone turns [x, y, z] degrees around its own place, in the order z, y, x, and its children follow.
     Bones: 1 hips, 3 5 7 left leg, 9 10 spine and chest, 11 12 neck and head, 13 15 17 19 left arm, 29-52 fingers.
     The right side has even numbers; it copies the left one, as in a mirror, unless it has its own. */
  const FIST = [29, 31, 33, 35, 37, 39, 41, 43, 45, 47, 49, 51];
  const curl = z => Object.fromEntries(FIST.map(i => [i, [0, 0, z]]));
  const POSES = {
    stand: { 13: [0, 0, -4], 15: [0, -8, -66], 17: [0, -16, 0], 3: [0, 6, 3], ...curl(-14) }
  };
  /* bones that hold up the clothes and the joints: they are in the same place as the main one but hang from another */
  const DRIVEN = { 84: 15, 85: 17, 86: 17, 87: 5, 88: 3, 89: 16, 90: 18, 91: 18, 92: 6, 93: 4, 94: 15, 95: 16, 96: 10, 97: 10, 98: 13, 99: 13, 100: 14, 101: 14, 102: 2, 103: 2, 104: 2, 105: 2, 106: 2, 107: 2, 108: 2, 109: 2 };
  const HALF = new Set([85, 87, 88, 90, 92, 93]);
  let meshes = [], texs = [], prog, info = null, queued = false;

  const LIGHTS = 6;
  const VS = `attribute vec3 p,n;attribute vec2 u;uniform mat4 m;uniform vec3 fl;varying vec3 N,P;varying vec2 U;void main(){N=n;U=u;P=fl.z>.5?vec3(p.x+max(p.y,0.)*fl.x,0.,p.z+max(p.y,0.)*fl.y):p;gl_Position=m*vec4(P,1.);}`;
  const FS = `varying vec3 N,P;varying vec2 U;uniform sampler2D t,tb;uniform float useTex,line,side,blend,relief,sharp,ambient,shine,scale;uniform vec3 eye,from,tint;
  uniform int count;uniform vec3 lp[${LIGHTS}],lc[${LIGHTS}];
  void main(){if(line>.5&&line<1.5){COLOR=vec4(.95,.55,.4,1.);return;}
  vec4 c=useTex>.5?texture2D(t,U):vec4(.72,.71,.68,1.);if(c.a<(blend>.5?.02:.25))discard;
  if(line>1.5){COLOR=vec4(0.,0.,0.,.36);return;}
  if(useTex>.5&&sharp>0.)c.rgb=clamp(c.rgb+(c.rgb-texture2D(t,U,2.5).rgb)*sharp,0.,1.);
  vec3 n=normalize(N+vec3(1e-6))*side;
  #ifdef SLOPES
  if(relief>.5){vec3 a=dFdx(P),b=dFdy(P);vec2 ua=dFdx(U),ub=dFdy(U);vec3 x=cross(b,n),y=cross(n,a);float s=sign(dot(a,x));
    vec3 T=(x*ua.x+y*ub.x)*s,B=(x*ua.y+y*ub.y)*s;float k=max(dot(T,T),dot(B,B));
    if(k>0.){k=inversesqrt(k);vec3 r=texture2D(tb,U).rgb*2.-1.;n=normalize(T*k*r.x-B*k*r.y+n*max(r.z,.2));}}
  #endif
  vec3 light;vec3 glow=vec3(0.);
  if(count==0){float k=max(dot(n,normalize(eye+vec3(.35,.5,.2))),0.);float f=max(dot(n,normalize(vec3(-.6,.3,-.7))),0.);light=vec3(.42+.72*k+.18*f);}
  else{light=vec3(ambient*(.8+.2*n.y));vec3 V=normalize(from-P);
    for(int i=0;i<${LIGHTS};i++){if(i>=count)break;vec3 L=lp[i]-P;float d=length(L)/scale;L=normalize(L);float a=1./(.35+d*d);float k=max(dot(n,L),0.);
      light+=lc[i]*k*a;glow+=lc[i]*a*pow(max(dot(n,normalize(L+V)),0.),38.)*step(.0001,k)*shine*(.15+.85*max(c.r,max(c.g,c.b)));}}
  COLOR=vec4(min((c.rgb*light+glow)*tint,1.),blend>.5?c.a:1.);}`;

  let slopes = false, aniso = null, packed = null;
  const two = typeof WebGL2RenderingContext !== "undefined" && gl instanceof WebGL2RenderingContext;
  function build() {
    const ext = !two && gl.getExtension("OES_standard_derivatives"); slopes = two || !!ext;
    const def = slopes ? "#define SLOPES\n" : "";
    const vs = two ? "#version 300 es\n#define attribute in\n#define varying out\n" + VS : VS;
    const fs = two ? "#version 300 es\nprecision highp float;precision highp int;\n#define varying in\n#define texture2D texture\nout vec4 COLOR;\n" + def + FS
      : (ext ? "#extension GL_OES_standard_derivatives : enable\n" : "") + "#ifdef GL_FRAGMENT_PRECISION_HIGH\nprecision highp float;\n#else\nprecision mediump float;\n#endif\n#define COLOR gl_FragColor\n" + def + FS;
    const sh = (t, s) => { const x = gl.createShader(t); gl.shaderSource(x, s); gl.compileShader(x); if (!gl.getShaderParameter(x, gl.COMPILE_STATUS)) console.error(gl.getShaderInfoLog(x)); return x; };
    prog = gl.createProgram();
    gl.attachShader(prog, sh(gl.VERTEX_SHADER, vs)); gl.attachShader(prog, sh(gl.FRAGMENT_SHADER, fs));
    ["p", "n", "u"].forEach((a, i) => gl.bindAttribLocation(prog, i, a));
    gl.linkProgram(prog);
    if (!two) gl.getExtension("OES_element_index_uint");
    aniso = gl.getExtension("EXT_texture_filter_anisotropic"); packed = two && gl.getExtension("WEBGL_compressed_texture_s3tc");
    for (const k of ["m", "t", "tb", "useTex", "line", "eye", "side", "blend", "relief", "sharp", "ambient", "shine", "scale", "from", "count", "lp", "lc", "fl", "tint"]) prog[k] = gl.getUniformLocation(prog, k);
  }

  /* How the picture is drawn. aa: samples per pixel at the edges; double: at twice the size, then reduced;
     aniso: textures seen at an angle; sharp: 0 to 1 */
  const look = { aa: 4, double: false, aniso: 16, sharp: 0 };
  function limits() { return gl ? { aa: two ? gl.getParameter(gl.MAX_SAMPLES) : 0, aniso: aniso ? gl.getParameter(aniso.MAX_TEXTURE_MAX_ANISOTROPY_EXT) : 1, relief: slopes } : { aa: 0, aniso: 1, relief: false }; }
  function setLook(o) { Object.assign(look, o); if (gl) for (const t of texs.concat(armTexs)) if (t.gl) filter(t); draw(); }
  function filter(o) {
    gl.bindTexture(gl.TEXTURE_2D, o.gl);
    if (aniso) gl.texParameterf(gl.TEXTURE_2D, aniso.TEXTURE_MAX_ANISOTROPY_EXT, Math.max(1, Math.min(look.aniso, limits().aniso)));
  }
  /* Draws on the canvas through a buffer with several samples per pixel. The canvas already has its size. */
  let buffers = null;
  function smooth(w, h, aa, times, paint) {
    aa = Math.min(aa, limits().aa); const W = w * times, H = h * times;
    if (!two || aa < 2 && times < 2 || Math.max(W, H) > gl.getParameter(gl.MAX_RENDERBUFFER_SIZE)) return paint(w, h);
    const key = [W, H, aa].join();
    if (!buffers || buffers.key !== key) {
      if (buffers) { buffers.f.forEach(f => gl.deleteFramebuffer(f)); buffers.r.forEach(r => gl.deleteRenderbuffer(r)); }
      const f = [gl.createFramebuffer(), gl.createFramebuffer()], r = [];
      const store = (at, format, n) => { const b = gl.createRenderbuffer(); r.push(b); gl.bindRenderbuffer(gl.RENDERBUFFER, b); if (n > 1) gl.renderbufferStorageMultisample(gl.RENDERBUFFER, n, format, W, H); else gl.renderbufferStorage(gl.RENDERBUFFER, format, W, H); gl.framebufferRenderbuffer(gl.FRAMEBUFFER, at, gl.RENDERBUFFER, b); };
      gl.bindFramebuffer(gl.FRAMEBUFFER, f[0]); store(gl.COLOR_ATTACHMENT0, gl.RGBA8, aa); store(gl.DEPTH_ATTACHMENT, gl.DEPTH_COMPONENT24, aa);
      gl.bindFramebuffer(gl.FRAMEBUFFER, f[1]); store(gl.COLOR_ATTACHMENT0, gl.RGBA8, 1);
      buffers = { key, f, r };
    }
    const [many, one] = buffers.f;
    gl.bindFramebuffer(gl.FRAMEBUFFER, many); paint(W, H);
    gl.bindFramebuffer(gl.READ_FRAMEBUFFER, many); gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, one); gl.blitFramebuffer(0, 0, W, H, 0, 0, W, H, gl.COLOR_BUFFER_BIT, gl.NEAREST);
    gl.bindFramebuffer(gl.READ_FRAMEBUFFER, one); gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, null); gl.blitFramebuffer(0, 0, W, H, 0, 0, w, h, gl.COLOR_BUFFER_BIT, times > 1 ? gl.LINEAR : gl.NEAREST);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  }

  /* Lights. Places are measured from the middle of the model, in sizes of the model: right, up and towards us,
     or the axes of the model when they turn with it (held). */
  const lit = { on: false, held: false, relief: true, ambient: .35, shine: .3, list: [] };
  const axes = () => { const cy = Math.cos(st.yaw), sy = Math.sin(st.yaw), cp = Math.cos(st.pitch), sp = Math.sin(st.pitch); return [[cy, 0, -sy], [-sy * sp, cp, -cy * sp], [sy * cp, sp, cy * cp]]; };
  const place = l => { const S = st.size, c = st.center, p = l.at; if (lit.held) return p.map((v, i) => c[i] + v * S); const A = axes(); return [0, 1, 2].map(i => c[i] + (A[0][i] * p[0] + A[1][i] * p[1] + A[2][i] * p[2]) * S); };
  function setLights(o) {
    if (o.held !== undefined && o.held !== lit.held) {          // they stay where they are, measured another way
      const A = axes();
      for (const l of o.list || lit.list) l.at = o.held ? [0, 1, 2].map(i => A[0][i] * l.at[0] + A[1][i] * l.at[1] + A[2][i] * l.at[2]) : A.map(a => a[0] * l.at[0] + a[1] * l.at[1] + a[2] * l.at[2]);
    }
    Object.assign(lit, o); draw();
  }
  /* where each light is seen in the window, in pixels */
  function spots() {
    const r = canvas.getBoundingClientRect(); if (!r.width || !r.height) return [];
    const { m } = camera(r.width, r.height, st.dist, st.pan);
    return lit.list.map(l => { const [x, y, z] = place(l), W = m[3] * x + m[7] * y + m[11] * z + m[15]; return { x: ((m[0] * x + m[4] * y + m[8] * z + m[12]) / W + 1) * r.width / 2, y: (1 - (m[1] * x + m[5] * y + m[9] * z + m[13]) / W) * r.height / 2, w: W, shown: W > 0 }; });
  }
  /* move a light: pixels to the right and down, and sizes of the model towards us */
  function moveLight(i, dx, dy, near = 0) {
    const l = lit.list[i], r = canvas.getBoundingClientRect(), s = spots()[i]; if (!l || !s) return;
    const k = 2 * Math.max(.1 * st.size, s.w) * Math.tan(half) / r.height / st.size, d = [dx * k, -dy * k, near], A = axes();
    const p = l.at.map((v, j) => v + (lit.held ? A[0][j] * d[0] + A[1][j] * d[1] + A[2][j] * d[2] : d[j])), far = Math.hypot(...p);
    l.at = far > 3 ? p.map(v => v * 3 / far) : p; draw();
  }

  function dxt(src, w, h, kind) {
    const out = new Uint8ClampedArray(w * h * 4), step = kind === 1 ? 8 : 16, c = new Uint8Array(16), al = new Uint8Array(8);
    let p = 0;
    for (let y = 0; y < h; y += 4) for (let x = 0; x < w; x += 4, p += step) {
      const q = kind === 1 ? p : p + 8, a = src[q] | src[q + 1] << 8, b = src[q + 2] | src[q + 3] << 8;
      [a, b].forEach((v, i) => { c[i * 4] = (v >> 11 & 31) * 255 / 31; c[i * 4 + 1] = (v >> 5 & 63) * 255 / 63; c[i * 4 + 2] = (v & 31) * 255 / 31; c[i * 4 + 3] = 255; });
      const four = a > b || kind !== 1;
      for (let i = 0; i < 3; i++) {
        c[8 + i] = four ? (2 * c[i] + c[4 + i]) / 3 : (c[i] + c[4 + i]) / 2;
        c[12 + i] = four ? (c[i] + 2 * c[4 + i]) / 3 : 0;
      }
      c[11] = 255; c[15] = four ? 255 : 0;
      if (kind === 5) {
        const s = src[p], e = src[p + 1]; al[0] = s; al[1] = e;
        for (let i = 1; i < (s > e ? 7 : 5); i++) al[i + 1] = s > e ? ((7 - i) * s + i * e) / 7 : ((5 - i) * s + i * e) / 5;
        if (s <= e) { al[6] = 0; al[7] = 255; }
      }
      for (let j = 0; j < 4; j++) for (let i = 0; i < 4; i++) {
        if (x + i >= w || y + j >= h) continue;
        const k = src[q + 4 + j] >> 2 * i & 3, o = ((y + j) * w + x + i) * 4, n = j * 4 + i;
        out[o] = c[k * 4]; out[o + 1] = c[k * 4 + 1]; out[o + 2] = c[k * 4 + 2];
        let v = c[k * 4 + 3];
        if (kind === 3) v = (src[p + (n >> 1)] >> (n & 1) * 4 & 15) * 17;
        if (kind === 5) { const bit = n * 3, at = p + 2 + (bit >> 3); v = al[(src[at] | (src[at + 1] || 0) << 8) >> (bit & 7) & 7]; if (at + 1 > p + 7) v = al[src[at] >> (bit & 7) & 7]; }
        out[o + 3] = v;
      }
    }
    return out;
  }

  function pixels(t, raw) {
    if (t.dxt) return dxt(raw, t.w, t.h, t.dxt);
    const o = new Uint8ClampedArray(raw);
    if (t.bgra) for (let i = 0; i < o.length; i += 4) { const x = o[i]; o[i] = o[i + 2]; o[i + 2] = x; }
    return o;
  }

  function clear() {
    drop(meshes, texs); meshes = []; texs = []; info = body = null; draw();
  }

  function upload(o) {
    if (!gl || !o.rgba) return;
    const pot = !(o.w & o.w - 1) && !(o.h & o.h - 1);
    if (o.gl) gl.deleteTexture(o.gl);
    o.gl = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, o.gl);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, o.w, o.h, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(o.rgba.buffer));
    if (pot) gl.generateMipmap(gl.TEXTURE_2D);
    else for (const k of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D, k, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, pot ? gl.LINEAR_MIPMAP_LINEAR : gl.LINEAR); filter(o);
  }
  /* the texture as it is in the game, with its smaller sizes: it takes much less memory. For scenes, where nobody edits it */
  function whole(o, d) {
    const kind = { 1: packed.COMPRESSED_RGBA_S3TC_DXT1_EXT, 3: packed.COMPRESSED_RGBA_S3TC_DXT3_EXT, 5: packed.COMPRESSED_RGBA_S3TC_DXT5_EXT }[o.dxt], block = o.dxt === 1 ? 8 : 16;
    o.gl = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, o.gl); let at = 0;
    for (let i = 0; i < o.levels; i++) { const w = Math.max(1, o.w >> i), h = Math.max(1, o.h >> i), n = (w + 3 >> 2) * (h + 3 >> 2) * block; gl.compressedTexImage2D(gl.TEXTURE_2D, i, kind, w, h, 0, d.subarray(at, at + n)); at += n; }
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAX_LEVEL, o.levels - 1); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); filter(o);
  }
  /* show other pixels, in the format of the game, on texture i */
  function put(i, buf) { const o = texs[i]; o.rgba = pixels(o, new Uint8Array(buf)); upload(o); draw(); return o; }

  /* a file of the server: { info, texs, meshes } */
  function read(buf) {
    const n = new DataView(buf).getUint32(0, true), base = 4 + n, meshes = [];
    const info = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 4, n)));
    const view = (T, [at, len]) => new T(buf, base + at, len);
    const texs = info.textures.map(t => {
      const o = { ...t, rgba: null, gl: null };
      if (t.whole && packed && !(t.w & 3 || t.h & 3)) { whole(o, view(Uint8Array, t.data)); return o; }
      if (t.data) o.rgba = pixels(t, view(Uint8Array, t.data));
      upload(o); if (t.whole) o.rgba = null;
      return o;
    });
    let tris = 0;
    if (gl) for (const m of info.meshes) {
      const pos = view(Float32Array, m.pos), idx = view(Uint32Array, m.idx);
      const lines = new Uint32Array(idx.length * 2);
      for (let i = 0; i < idx.length; i += 3) lines.set([idx[i], idx[i + 1], idx[i + 1], idx[i + 2], idx[i + 2], idx[i]], i * 2);
      const b = [pos, view(Float32Array, m.nrm), view(Float32Array, m.uv), idx, lines].map((d, i) => {
        const x = gl.createBuffer(), t = i > 2 ? gl.ELEMENT_ARRAY_BUFFER : gl.ARRAY_BUFFER; gl.bindBuffer(t, x); gl.bufferData(t, d, gl.STATIC_DRAW); return x;
      });
      tris += idx.length / 3;
      meshes.push({ b, texs, idx, n: idx.length, tex: m.tex, bump: m.bump, clear: m.clear, model: m.model, pos, nrm: view(Float32Array, m.nrm), ...(m.joints ? { joints: view(Uint16Array, m.joints), weights: view(Float32Array, m.weights) } : {}) });
    }
    info.triangles = tris; info.poses = info.skeletons.some(s => s);
    return { info, texs, meshes };
  }
  function drop(meshes, texs) { if (gl) { meshes.forEach(m => m.b.forEach(b => gl.deleteBuffer(b))); texs.forEach(t => t.gl && gl.deleteTexture(t.gl)); } }
  function load(buf) {
    clear();
    ({ info, texs, meshes } = read(buf));
    if (meshes.length) { fit(meshes.map(m => m.pos)); reset(); }
    if (info.poses && (motion || face || POSES[st.pose])) pose(st.pose); else hold();     // the one chosen before
    draw();
    return { info, texs };
  }

  /* The weapon. Its model has the grip in the middle, and the hand has a bone for it. hands: right, left or both */
  let arms = [], armTexs = [], hands = "right", body = null, usual = null;
  /* two: the model of the right hand and the one of the left. They are the same for most weapons.
     stance: the motion of those who use that weapon, which tells how it is held in the poses that say nothing about it */
  function arm(two, stance) {
    usual = two && stance ? [0, 1].map(hand => grip(motionOf(stance), hand, 0)) : null;
    drop(arms, armTexs); arms = []; armTexs = [];
    if (two) for (const hand of [0, 1]) { const f = read(two[1 - hand]); armTexs.push(...f.texs); arms.push(...f.meshes.map(m => ({ ...m, hand }))); }
    hold(); if (cast); else if (arms.length) st.dist = Math.max(st.dist, 2.9); else if (st.dist === 2.9) st.dist = 2.1;          // weapons are long
    draw();
  }
  function setHands(v) { hands = v; hold(); draw(); }
  const shown = a => (a.info && a.info.poses ? a.meshes.concat(a.arms.filter(x => x.shown)) : a.meshes).concat(a.mount && !alone ? a.mount.meshes : []);
  const mineNow = () => ({ info, meshes, arms, mount, spot });
  const all = () => cast && !alone ? cast.list.flatMap(a => shown(a === cast.now ? mineNow() : a)) : shown(mineNow());

  /* A cast: several models in one picture, for the scene. One of them is the one at hand and lives in the same variables
     as always; the others wait in the list. spot: where it stands, { x, y, z, turn, size } */
  let cast = null, spot = null, mount = null;
  const WIDE = 8000, CROWD = 12;             // how far from the middle they can be, and from how many on each one has its own lights
  /* is this one in the picture? m: the camera */
  const inView = (a, m) => {
    const s = a === cast.now ? spot : a.spot, k = s.size * (a.mount || a.arms.length || a === cast.now && (mount || arms.length) ? 420 : 260), x = s.x, y = s.y + (s.ground || 0) + 90 * s.size, z = s.z, W = m[3] * x + m[7] * y + m[11] * z + m[15];
    return W > -k && Math.abs(m[0] * x + m[4] * y + m[8] * z + m[12]) < W + k * (1 + Math.hypot(m[0], m[4], m[8])) && Math.abs(m[1] * x + m[5] * y + m[9] * z + m[13]) < W + k * (1 + Math.hypot(m[1], m[5], m[9]));
  };
  const kept = () => ({ meshes, texs, info, arms, armTexs, hands, usual, body, motion, middle, spot, face, power, mount, pose: st.pose, frame: st.frame });
  function use(a) {
    if (cast.now === a) return;
    if (cast.now) Object.assign(cast.now, kept());
    cast.now = a; if (a) { ({ meshes, texs, info, arms, armTexs, hands, usual = null, body, motion, middle, spot, face, power, mount = null } = a); st.pose = a.pose; st.frame = a.frame; }
    else { meshes = []; texs = []; arms = []; armTexs = []; info = body = motion = middle = spot = face = mount = usual = null; power = 1; }
  }
  /* The map of the game behind them. level: the height of the floor in the middle of the scene */
  let ground = null;
  const under = s => { if (!ground || !ground.on) return 0; const p = ground.view.toMap(s.x, 0, s.z), y = ground.view.floor(p[0], p[2], ground.view.map.spot[1]); return y == null ? 0 : y - ground.view.map.spot[1]; };
  /* how much sun gets to a place: 1 all of it, 0 it is in the shade */
  const shine = s => { if (!ground || !ground.on) return 1; const p = ground.view.toMap(s.x, 0, s.z); return ground.view.sunAt(p[0], ground.view.map.spot[1] + (s.ground || 0) + s.y, p[2]); };
  const settleAll = () => { for (const a of cast.list) actors.place(a, {}); draw(); };
  /* the camera does not go under the ground */
  function above() {
    if (!ground || !ground.on) return;
    const was = st.pitch; for (let i = 0; ; i++) { if (i > 40 || st.pitch > 1.5) { st.pitch = was; break; } const e = camera(16, 9, st.dist, st.pan, true).from, p = ground.view.toMap(...e), y = ground.view.soil(p[0], p[2]); if (y == null || p[1] > y + 12 || ground.solid && p[1] > ground.view.map.spot[1] + 12) break; st.pitch += .02; }
  }
  const land = {
    get ok() { return two; },
    get on() { return !!(ground && ground.on); },
    get view() { return ground && ground.view; },
    ready() { return ground ||= { view: makeStage(gl, (t, raw) => pixels(t, raw)), on: false, sky: "map", fog: .5, own: true, blur: 0, solid: true, grass: true, fire: true }; },
    load(buf) {
      land.ready(); ground.view.load(buf); ground.on = true; const p = ground.view.places()[0]; land.stand(p.x, p.z); land.face();
      if (!cast.list.length) { Object.assign(st, { center: [0, 90, 0], size: 180, dist: 2.4, pan: [0, 0] }); above(); draw(); }
    },
    sketch(buf, size) { return land.ready().view.sketch(buf, size); },
    get state() { const m = ground.view.map; return { spot: [...m.spot], turn: m.turn, sky: ground.sky, fog: ground.fog, own: ground.own, blur: ground.blur, solid: ground.solid, grass: ground.grass, fire: ground.fire }; },
    drop() { if (!ground) return; ground.on = false; ground.view.clear(); settleAll(); },
    show(on) { if (ground && ground.view.map) { ground.on = on; settleAll(); above(); draw(); } },
    /* the middle of the scene goes to this point of the map. near: the floor at about this height, if there are several */
    stand(x, z, near) { const m = ground.view.map, y = ground.view.floor(x, z, near); if (y == null) return false; m.spot = [x, y, z]; settleAll(); above(); return true; },
    /* turns the map so that the camera, where it is now, has the best view of this place */
    face() { const m = ground.view.map, a = ground.view.side(...m.spot); let v = st.yaw - a; v = Math.atan2(Math.sin(v), Math.cos(v)); land.turn(v); },
    turn(v) { ground.view.map.turn = v; settleAll(); above(); },
    look(o) { Object.assign(ground, o); draw(); },
    /* the map from above, in a square of size pixels */
    above(size) {
      const g = ground.view, P = g.map.pos, A = g.map.all, b = [1e9, 1e9, -1e9, -1e9], was = [g.map.spot, g.map.turn];
      for (let i = 0; i < A.length; i++) { const k = A[i] * 3; b[0] = Math.min(b[0], P[k]); b[1] = Math.min(b[1], P[k + 2]); b[2] = Math.max(b[2], P[k]); b[3] = Math.max(b[3], P[k + 2]); }
      const S = Math.max(b[2] - b[0], b[3] - b[1]) * 1.02, x = (b[0] + b[2]) / 2, z = (b[1] + b[3]) / 2; g.map.spot = [x, 0, z]; g.map.turn = 0;
      try {
        canvas.width = canvas.height = size; const k = 2 / S, m = [k, 0, 0, 0, 0, 0, -1 / 12000, 0, 0, -k, 0, 0, 0, 0, 0, 1], out = new Uint8Array(size * size * 4);
        smooth(size, size, 4, 1, (W, H) => { gl.viewport(0, 0, W, H); gl.clearColor(.07, .08, .09, 1); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT); g.draw({ m, from: [0, 30000, 0] }, { sky: "day", flat: true }); });
        gl.readPixels(0, 0, size, size, gl.RGBA, gl.UNSIGNED_BYTE, out);
        const c = new OffscreenCanvas(size, size), im = new ImageData(size, size); for (let y = 0; y < size; y++) im.data.set(out.subarray((size - 1 - y) * size * 4, (size - y) * size * 4), y * size * 4); c.getContext("2d").putImageData(im, 0, 0); return { picture: c, side: S, left: S / 2 - x, top: S / 2 - z };
      } finally { [g.map.spot, g.map.turn] = was; frame(); }
    }
  };
  const actors = {
    start() { cast = { list: [], now: null, shadow: true }; },
    shadow(on) { cast.shadow = on; draw(); },
    /* a: one that is there gets another costume */
    add(buf, a) {
      use(null); const f = read(buf);
      if (a) drop(a.meshes, a.texs); else cast.list.push(a = { arms: [], armTexs: [], hands: "right", motion: null, face: null, power: 1, pose: "stand", frame: 0, spot: { x: 0, y: 0, z: 0, turn: 0, size: 1 } });
      Object.assign(a, f, { body: null, middle: null }); use(a); skin(); draw(); return a;
    },
    /* an animal under it, or nothing */
    ride(a, buf) { use(a); if (mount) drop(mount.meshes, mount.texs); mount = buf ? read(buf) : null; if (mount && !mount.meshes.length) mount = null; a.mount = mount; skin(); draw(); return !!mount; },
    /* how the animal moves: the answer of the server, or nothing to leave it as it is in its file */
    gait(a, buf, frame = 0) { use(a); if (mount) { mount.gait = buf ? gaitOf(buf) : null; mount.frame = frame % (mount.gait ? mount.gait.frames : 1); } skin(); Object.assign(a, kept()); draw(); },
    remove(a) { use(null); if (a.mount) drop(a.mount.meshes, a.mount.texs); drop(a.meshes.concat(a.arms), a.texs.concat(a.armTexs)); cast.list = cast.list.filter(x => x !== a); draw(); },
    /* do something with one of them: pose, play, arm… */
    act(a, task) { use(a); const out = task(); Object.assign(a, kept()); draw(); return out; },
    place(a, o) { use(a); spot = a.spot = { ...a.spot, ...o }; spot.ground = under(spot); spot.sun = shine(spot); skin(); draw(); },
    /* pixels to the right and down: over the floor */
    push(a, dx, dy) {
      const s = this.screen(a), k = 2 * Math.max(1, s.w) * Math.tan(half) / canvas.getBoundingClientRect().height, cy = Math.cos(st.yaw), sy = Math.sin(st.yaw), far = dy * k / Math.max(.35, Math.abs(Math.sin(st.pitch)));
      const hold_ = v => Math.max(-WIDE, Math.min(WIDE, v)); this.place(a, { x: hold_(a.spot.x + cy * dx * k + sy * far), z: hold_(a.spot.z - sy * dx * k + cy * far) });
    },
    screen(a) {
      const r = canvas.getBoundingClientRect(), { m } = camera(r.width, r.height, st.dist, st.pan), p = [a.spot.x, a.spot.y + (a.spot.ground || 0), a.spot.z], W = m[3] * p[0] + m[7] * p[1] + m[11] * p[2] + m[15];
      return { x: ((m[0] * p[0] + m[4] * p[1] + m[8] * p[2] + m[12]) / W + 1) * r.width / 2, y: (1 - (m[1] * p[0] + m[5] * p[1] + m[9] * p[2] + m[13]) / W) * r.height / 2, w: W };
    },
    /* where the feet of each one are in the picture, from 0 to 1, and how much of its height a unit takes. ratio: of the picture */
    feet(ratio) {
      const r = canvas.getBoundingClientRect(), { m } = camera(ratio || r.width, ratio ? 1 : r.height, st.dist, st.pan);
      return cast.list.map(a => { const s = a.spot, x = s.x, y = s.y + (s.ground || 0), z = s.z, W = m[3] * x + m[7] * y + m[11] * z + m[15]; return { a, x: ((m[0] * x + m[4] * y + m[8] * z + m[12]) / W + 1) / 2, y: (1 - (m[1] * x + m[5] * y + m[9] * z + m[13]) / W) / 2, k: 1 / (2 * Math.tan(half) * W), shown: W > 1 }; });
    },
    /* the one under the pointer, the nearest if there are several. If the pointer is on nobody, the one that is a few pixels away */
    pick(x, y) {
      const r = canvas.getBoundingClientRect(), { m } = camera(r.width, r.height, st.dist, st.pan); let best = null, near = 1e9, almost = null, by = 90;
      for (const a of cast.list) if (inView(a, m)) for (const e of shown(a === cast.now ? mineNow() : a)) {
        const p = e.now || e.pos, n = p.length / 3, X = new Float32Array(n), Y = new Float32Array(n), W = new Float32Array(n), I = e.idx;
        for (let k = 0, i = 0; k < n; k++, i += 3) {
          const w = W[k] = m[3] * p[i] + m[7] * p[i + 1] + m[11] * p[i + 2] + m[15];
          X[k] = ((m[0] * p[i] + m[4] * p[i + 1] + m[8] * p[i + 2] + m[12]) / w + 1) * r.width / 2 - x; Y[k] = (1 - (m[1] * p[i] + m[5] * p[i + 1] + m[9] * p[i + 2] + m[13]) / w) * r.height / 2 - y;
          const d = X[k] * X[k] + Y[k] * Y[k]; if (w > 1 && d < by) { by = d; almost = a; }
        }
        for (let i = 0; i < I.length; i += 3) {
          const a_ = I[i], b = I[i + 1], c = I[i + 2]; if (W[a_] < 1 || W[b] < 1 || W[c] < 1) continue;
          const u = X[a_] * Y[b] - X[b] * Y[a_], v = X[b] * Y[c] - X[c] * Y[b], w = X[c] * Y[a_] - X[a_] * Y[c]; if ((u < 0 || v < 0 || w < 0) && (u > 0 || v > 0 || w > 0)) continue;
          const d = Math.min(W[a_], W[b], W[c]); if (d < near) { near = d; best = a; }
        }
      }
      return best || almost;
    },
    /* all of them inside the picture. lens: another one */
    center(angle, lens) {
      if (lens) half = lens;
      const lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9], r = canvas.getBoundingClientRect();
      for (const x of all()) { const p = x.now || x.pos; for (let i = 0; i < p.length; i++) { const c = i % 3; if (p[i] < lo[c]) lo[c] = p[i]; if (p[i] > hi[c]) hi[c] = p[i]; } }
      if (hi[0] < lo[0]) return;
      const wide = Math.hypot(hi[0] - lo[0], hi[2] - lo[2]) / Math.max(.3, (r.width || 16) / (r.height || 9)) * .95;
      st.center = lo.map((v, i) => (v + hi[i]) / 2); st.size = Math.max(60, hi[1] - lo[1], wide) + (hi[2] - lo[2]) * .25; Object.assign(st, { dist: 1.1, pan: [0, 0] }); if (angle) Object.assign(st, { yaw: angle[0], pitch: angle[1] });
      const W = r.width || 16, H = r.height || 9;             // step back until everybody fits, also the ones that are nearer
      for (let i = 0; i < 40; i++) {
        const b = bounds(camera(W, H, st.dist, st.pan, true).m), k = st.dist * Math.max(1, .8 * H / W) * Math.tan(.36);
        st.pan[0] -= (b[0] + b[2]) / 2 * k * W / H; st.pan[1] -= (b[1] + b[3]) / 2 * k;
        const full = Math.max(b[2] - b[0], b[3] - b[1]) / 2;
        if (cast.list.length > CROWD && i < 8 && (full < .86 || full > .94)) { st.dist *= full / .9; continue; }           // a crowd fills the picture
        if (full < (cast.list.length > CROWD ? .95 : .88)) break;
        st.dist *= 1.06;
      }
      draw();
    },
    /* The scene in motion. Everybody goes on from where they are */
    begin() { for (const a of cast.list) { if (a.mount) a.mount.from = a.mount.frame || 0; const now = a === cast.now, m = now ? motion : a.motion; a.from = m ? now ? st.frame : a.frame : 0; } cast.t0 = hour; },
    /* m: the camera. Whoever is out of the picture waits, so many of them can move at once */
    at(t, m) { hour = cast.t0 + t; const was = cast.now; for (const a of cast.list) { if (m && !inView(a, m)) continue; const g = a.mount && a.mount.gait; if (!(a === cast.now ? motion : a.motion) && !g) continue; use(a); if (motion) st.frame = Math.floor(a.from + t * motion.fps) % motion.frames; if (g) mount.frame = Math.floor((mount.from || 0) + t * g.fps) % g.frames; skin(); Object.assign(a, kept()); } if (was) use(was); },
    run(on) { if (on && !cast.going) { this.begin(); cast.going = performance.now(); draw(); } else if (!on) cast.going = 0; return !!cast.going; },
    get going() { return !!(cast && cast.going); },
    /* how long the longest motion is, in seconds */
    get seconds() { return Math.max(0, ...cast.list.flatMap(a => [a === cast.now ? motion : a.motion, a.mount && a.mount.gait]).filter(Boolean).map(m => m.frames / m.fps)); },
    get moves() { const g = ground && ground.on && ground.view.map; return !!weather.kind || !!(g && (g.fires && ground.fire || g.grass && ground.grass)) || cast.list.some(a => (a === cast.now ? motion : a.motion) || a.mount && a.mount.gait); },
    /* where the camera is, to keep it and to come back to it: { yaw, pitch, dist, pan, center, size } */
    lens(o) { if (o) { Object.assign(st, { yaw: o.yaw, pitch: o.pitch, dist: o.dist, pan: [...o.pan], center: [...o.center], size: o.size }); half = o.lens || .36; above(); draw(); } return { yaw: st.yaw, pitch: st.pitch, dist: st.dist, pan: [...st.pan], center: [...st.center], size: st.size, lens: half }; },
    /* between two of them, t from 0 to 1: it starts and stops softly, and turns by the short side */
    between(a, b, t) {
      const r = .12, soft = v => v * v / (2 * r * (1 - r)); t = t < r ? soft(t) : t > 1 - r ? 1 - soft(1 - t) : (t - r / 2) / (1 - r);      // the same speed all the way, except at both ends
      const mix = (x, y) => x + (y - x) * t, full = Math.PI * 2, turn = ((b.yaw - a.yaw) % full + full * 1.5) % full - Math.PI, far = mix(Math.log(a.dist * a.size), Math.log(b.dist * b.size)), size = mix(a.size, b.size);
      return this.lens({ lens: mix(a.lens || .36, b.lens || .36), yaw: a.yaw + turn * t, pitch: mix(a.pitch, b.pitch), size, dist: Math.exp(far) / size, pan: a.pan.map((v, i) => mix(v * a.size, b.pan[i] * b.size) / size), center: a.center.map((v, i) => mix(v, b.center[i])) });
    },
    /* pictures of the scene for an animation, one by one. circle: the camera goes round once; path: [from, to], and back if it is so */
    async film({ size, ratio, color, count, seconds, circle, path, back, direct, each }) {
      const yaw = st.yaw, h0 = hour, was = this.lens(); this.run(false); this.begin();
      try {
        for (let k = 0; k < count; k++) {
          if (circle) st.yaw = yaw - k / count * Math.PI * 2; if (path) { const t = back ? 1 - Math.abs(1 - k / count * 2) : k / Math.max(1, count - 1); this.between(...path, t); }
          const box = canvas.getBoundingClientRect(), wide = ratio || box.width / box.height, cam = camera(wide, 1, st.dist, st.pan); this.at(k / count * seconds, cam.m);
          let im; if (direct) {                                 // straight from the graphics card, without reading each pixel
            const even = v => Math.max(2, Math.round(v / 2) * 2), w = even(wide >= 1 ? size : size * wide), h = even(wide >= 1 ? size / wide : size); canvas.width = w; canvas.height = h;
            smooth(w, h, Math.max(4, look.aa), Math.max(w, h) <= 2048 ? 2 : 1, (a, b) => scene(a, b, cam, [0, 0, 0, 0])); im = { w, h, canvas };
          } else im = photo({ size, color, frame: "view", ratio, even: true });
          if (await each(im, k) === false) return false;
        }
        return true;
      } finally { this.at(0); hour = h0; this.lens(was); frame(); }
    },
    weather(o) { if (o) { Object.assign(weather, o); draw(); } return weather; },
    get list() { return cast ? cast.list : []; }
  };
  /* the points of a mesh where its model stands */
  function settle(x, pos, nrm) {
    if (!spot) return [pos, nrm];
    const c = Math.cos(spot.turn) * spot.size, s = Math.sin(spot.turn) * spot.size, a = x.p3 ||= new Float32Array(pos.length), b = x.n3 ||= new Float32Array(nrm.length);
    for (let i = 0; i < pos.length; i += 3) {
      const X = pos[i], Z = pos[i + 2], U = nrm[i], W = nrm[i + 2];
      a[i] = X * c + Z * s + spot.x; a[i + 1] = pos[i + 1] * spot.size + spot.y + (spot.ground || 0); a[i + 2] = Z * c - X * s + spot.z;
      b[i] = U * c + W * s; b[i + 1] = nrm[i + 1] * spot.size; b[i + 2] = W * c - U * s;
    }
    return [a, b];
  }
  /* where a motion puts what a hand holds: { at, q }, or null if it leaves that hand empty */
  function grip(m, hand, frame) {
    const f = hand * m.frames * 3 + frame * 3, t = ((20 + hand) * m.frames + frame) * 4, at = Array.from(m.grips.subarray(f, f + 3));
    return Math.hypot(...at) < 3.5 ? null : { at, q: Array.from(m.turns.subarray(t, t + 4)) };
  }
  function hold() {
    const sk = info && info.poses && info.skeletons.find(s => s);
    for (const hand of [0, 1]) {                             // 0 left, 1 right
      const mine = arms.filter(a => a.hand === hand); if (!mine.length || !sk) continue;
      const wrist = 19 + hand, { at, q } = motion && grip(motion, hand, st.frame) || usual && usual[hand] || { at: [8.5, .2, hand ? -2.6 : 2.6], q: [.5, .5, .5, .5] };
      const on = hands === "both" || hands === (hand ? "right" : "left");
      const [d, t] = body ? body[wrist] : [[0, 0, 0, 1], [0, 0, 0]], Q = mulq(d, sk.turn.slice(wrist * 4, wrist * 4 + 4)), P = turn(d, sk.at.slice(wrist * 3, wrist * 3 + 3)), g = turn(Q, at);
      const M = matrices([[mulq(Q, q), [P[0] + t[0] + g[0], P[1] + t[1] + g[1], P[2] + t[2] + g[2]]]]);
      for (const x of mine) {
        x.shown = on; if (!on) continue;
        const A = x.pos, B = x.nrm, a = x.p2 ||= new Float32Array(A.length), b = x.n2 ||= new Float32Array(B.length);
        for (let i = 0; i < A.length; i += 3) for (let c = 0; c < 3; c++) { a[i + c] = M[c * 4] * A[i] + M[c * 4 + 1] * A[i + 1] + M[c * 4 + 2] * A[i + 2] + M[c * 4 + 3]; b[i + c] = M[c * 4] * B[i] + M[c * 4 + 1] * B[i + 1] + M[c * 4 + 2] * B[i + 2]; }
        const put = settle(x, a, b); x.now = put[0];
        put.forEach((v, i) => { gl.bindBuffer(gl.ARRAY_BUFFER, x.b[i]); gl.bufferData(gl.ARRAY_BUFFER, v, gl.DYNAMIC_DRAW); });
      }
    }
  }

  const quat = ([x, y, z]) => { const h = Math.PI / 360, s = Math.sin, c = Math.cos, [a, b, d] = [x * h, y * h, z * h]; return mulq(mulq([s(a), 0, 0, c(a)], [0, s(b), 0, c(b)]), [0, 0, s(d), c(d)]); };
  const mulq = (a, b) => [a[3] * b[0] + a[0] * b[3] + a[1] * b[2] - a[2] * b[1], a[3] * b[1] - a[0] * b[2] + a[1] * b[3] + a[2] * b[0], a[3] * b[2] + a[0] * b[1] - a[1] * b[0] + a[2] * b[3], a[3] * b[3] - a[0] * b[0] - a[1] * b[1] - a[2] * b[2]];
  const turn = (q, v) => { const [x, y, z, w] = q, a = 2 * (y * v[2] - z * v[1]), b = 2 * (z * v[0] - x * v[2]), c = 2 * (x * v[1] - y * v[0]); return [v[0] + w * a + y * c - z * b, v[1] + w * b + z * a - x * c, v[2] + w * c + x * b - y * a]; };
  const halfq = q => { const w = q[3] < 0 ? -1 : 1, r = [q[0] * w, q[1] * w, q[2] * w, q[3] * w + 1], n = Math.hypot(...r); return r.map(v => v / n); };
  /* where each bone takes the points around it: [turn, move] */
  function skeleton(sk, pose, own) {
    const n = sk.parents.length, at = i => sk.at.slice(i * 3, i * 3 + 3), out = [], none = [0, 0, 0, 1];
    const local = i => { if (own) return own[i] || none; const own_ = pose[i]; if (own_) return quat(own_); if (i > 58 || i % 2 || !pose[i - 1] || ONE.has(i - 1)) return none; const [x, y, z] = pose[i - 1]; return quat([x, -y, -z]); };
    const world = i => {
      if (out[i]) return out[i];
      out[i] = [none, [0, 0, 0]];                                   // a loop in the file must not hang the page
      const d = own && own[i] ? null : DRIVEN[i], up = d ?? sk.parents[i], base = up >= 0 && up < n ? world(up) : out[i];
      if (d != null) return out[i] = HALF.has(i) ? about(world(sk.parents[d]), halfq(local(d)), at(d)) : base;
      if (mood && i >= 59 && i <= 80 && up >= 0) return out[i] = moved(base, i, up);
      return out[i] = about(base, local(i), at(i));
    };
    /* the face: how far each bone goes from its rest, in the axes of its parent. A bigger head moves more */
    const mood = mine(sk), turn4 = i => sk.turn.slice(i * 4, i * 4 + 4);
    const moved = (base, i, up) => {
      const k = (i - 59) * 7, d = mood.d, s = mood.power, B = turn4(i), w = Math.min(1, Math.abs(d[k + 6])), a = 2 * Math.acos(w), f = a > 1e-4 ? Math.sin(a * s / 2) / Math.sin(a / 2) * Math.sign(d[k + 6] || 1) : 0, q = [d[k + 3] * f, d[k + 4] * f, d[k + 5] * f, Math.cos(a * s / 2)];
      const [Q, T] = about(base, mulq(mulq(B, q), [-B[0], -B[1], -B[2], B[3]]), at(i)), go = turn(base[0], turn(turn4(up), [0, 1, 2].map(c => d[k + c] * s * mood.scale)));
      return [Q, [T[0] + go[0], T[1] + go[1], T[2] + go[2]]];
    };
    const about = ([q, t], r, p) => { const v = turn(r, p), w = turn(q, [p[0] - v[0], p[1] - v[1], p[2] - v[2]]); return [mulq(q, r), [t[0] + w[0], t[1] + w[1], t[2] + w[2]]]; };
    for (let i = 0; i < n; i++) world(i);
    // the lowest foot stays on the ground
    const foot = Math.min(...[7, 8, 25, 26].map(i => { const [q, t] = out[i]; return turn(q, at(i))[1] + t[1] - at(i)[1]; }));
    for (const b of new Set(out)) b[1] = [b[1][0], b[1][1] - foot, b[1][2]];
    out.foot = foot;
    return out;
  }
  /* The expression: { d: 22 bones x [x, y, z, quaternion], size of the head it comes from }. power: 1 as in the game */
  let face = null, power = 1;
  function mine(sk) {
    const f = face || motion && motion.face && { d: motion.face.subarray(Math.floor(st.frame) * 154, Math.floor(st.frame) * 154 + 154), size: motion.head }; if (!f) return null;
    if (!sk.head) { let sum = 0; for (let i = 61; i < 79; i++) sum += Math.hypot(...[0, 1, 2].map(c => sk.at[i * 3 + c] - sk.at[59 * 3 + c])); sk.head = sum / 18; }
    return { d: f.d, power: face ? power : 1, scale: f.size ? sk.head / f.size : 1 };
  }
  function setFace(f, p) { face = f; if (p != null) power = p; if (info) { skin(); if (motion && middle && !cast) st.center = middle(); draw(); } }
  const ONE = new Set([1, 9, 11]);          // odd bones in the middle of the body: nothing to mirror
  /* A motion of the game: each bone turns from its parent. m: { length, bones, turns: Float32Array [frame][bone][4] } */
  let motion = null, moving = false, clock = 0, middle = null;
  function turns(sk, frame) {
    const own = {}, q4 = i => sk.turn.slice(i * 4, i * 4 + 4);
    for (let b = 1; b <= motion.bones; b++) {
      const at = ((b - 1) * motion.frames + frame) * 4, q = Array.from(motion.turns.subarray(at, at + 4)), up = sk.parents[b], [x, y, z, w] = q4(b);
      own[b] = mulq(mulq(up >= 0 ? q4(up) : [0, 0, 0, 1], q), [-x, -y, -z, w]);
    }
    return own;
  }
  /* the bones on one frame. The hips keep their height, so jumps are seen; the ground is the lowest step of the whole motion */
  function placed(sk, frame) {
    const M = skeleton(sk, {}, turns(sk, frame)), lift = f => motion.hips[f] - sk.at[4], low = sk.low ||= {};
    const heights = (O, up) => { let a = 1e9, b = -1e9; for (const i of [1, 7, 8, 13, 14, 12, 17, 18, 19, 20]) { const p = sk.at.slice(i * 3, i * 3 + 3), y = turn(O[i][0], p)[1] + O[i][1][1] + up; a = Math.min(a, y); b = Math.max(b, y); } return (a + b) / 2; };
    if (low.of !== motion) {
      low.of = motion; low.y = 1e9; const mids = [];
      for (let f = 0; f < motion.frames; f += Math.max(1, motion.frames >> 5)) { const O = f === frame ? M : skeleton(sk, {}, turns(sk, f)); low.y = Math.min(low.y, O.foot + lift(f)); mids.push(heights(O, O.foot + lift(f))); }
      low.jump = Math.max(...mids) - Math.min(...mids); low.mid = mids.reduce((a, b) => a + b) / mids.length - low.y;
    }
    const y = lift(frame) - low.y + M.foot;
    for (const b of new Set(M)) b[1] = [b[1][0], b[1][1] + y, b[1][2]];
    /* the view stays still while the character moves; it only follows long jumps and falls */
    middle = () => [0, low.jump < sk.at[4] * .6 ? low.mid : heights(M, 0), 0];
    return M;
  }
  /* buf: the answer of the server */
  function motionOf(buf) {
    if (!(buf instanceof ArrayBuffer)) return buf;
    const v = new DataView(buf), frames = v.getUint32(0, true), bones = v.getUint32(4, true); let end;
    return { frames, bones, fps: v.getFloat32(8, true) || 60, hips: new Float32Array(buf, 12, frames), grips: new Float32Array(buf, 12 + frames * 4, frames * 6), turns: new Float32Array(buf, 12 + frames * 28, frames * bones * 4), ...(buf.byteLength > (end = 12 + frames * 28 + frames * bones * 16) ? { head: v.getFloat32(end, true), face: new Float32Array(buf, end + 4) } : {}) };
  }
  function play(buf, frame = 0) { motion = buf ? motionOf(buf) : null; moving = false; st.frame = motion ? Math.max(0, Math.min(motion.frames - 1, frame)) : 0; pose(motion ? "" : st.pose); }
  function seek(frame) { if (motion) { st.frame = Math.max(0, Math.min(motion.frames - 1, Math.round(frame))); skin(); if (middle) st.center = middle(); draw(); } }
  function run(on) { moving = !!on && !!motion; clock = performance.now(); draw(); return moving; }
  function pose(name) {
    st.pose = name; if (name) motion = null;
    skin();
    if (motion && middle) fit(meshes.map(m => m.pos)), st.center = middle(); else fit(meshes.map(m => m.now || m.pos));
    draw();
  }
  function skin() {
    const name = st.pose, bones = {}, under_ = mount && mount.gait ? trot() : null;
    middle = body = null;
    for (const x of meshes) {
      if (!x.joints && !spot) continue;
      const sk = x.joints && info.skeletons.find(s => s && s.model === x.model), p = POSES[name];
      let pos = x.pos, nrm = x.nrm;
      if ((p || motion || face) && sk) {
        const M = bones[x.model] ||= matrices(bodyOf(seated(sk, motion ? placed(sk, st.frame) : skeleton(sk, p || {}), under_))), P = x.pos, N = x.nrm, J = x.joints, W = x.weights;
        pos = x.p2 ||= new Float32Array(P.length); nrm = x.n2 ||= new Float32Array(N.length);
        for (let v = 0, k = 0; v < P.length; v += 3, k += 4) {
          const a = P[v], b = P[v + 1], c = P[v + 2], d = N[v], e = N[v + 1], f = N[v + 2];
          let X = 0, Y = 0, Z = 0, U = 0, V = 0, S = 0;
          for (let j = 0; j < 4; j++) {
            const w = W[k + j]; if (!w) continue;
            const o = J[k + j] * 12;
            X += w * (M[o] * a + M[o + 1] * b + M[o + 2] * c + M[o + 3]); Y += w * (M[o + 4] * a + M[o + 5] * b + M[o + 6] * c + M[o + 7]); Z += w * (M[o + 8] * a + M[o + 9] * b + M[o + 10] * c + M[o + 11]);
            U += w * (M[o] * d + M[o + 1] * e + M[o + 2] * f); V += w * (M[o + 4] * d + M[o + 5] * e + M[o + 6] * f); S += w * (M[o + 8] * d + M[o + 9] * e + M[o + 10] * f);
          }
          pos[v] = X; pos[v + 1] = Y; pos[v + 2] = Z; nrm[v] = U; nrm[v + 1] = V; nrm[v + 2] = S;
        }
      }
      [pos, nrm] = settle(x, pos, nrm); x.now = pos;
      [pos, nrm].forEach((d, i) => { gl.bindBuffer(gl.ARRAY_BUFFER, x.b[i]); gl.bufferData(gl.ARRAY_BUFFER, d, gl.DYNAMIC_DRAW); });
    }
    if (mount) for (const x of mount.meshes) { const put = settle(x, ...(under_ && x.joints ? bent(x, under_.M) : [x.pos, x.nrm])); x.now = put[0]; put.forEach((d, i) => { gl.bindBuffer(gl.ARRAY_BUFFER, x.b[i]); gl.bufferData(gl.ARRAY_BUFFER, d, gl.DYNAMIC_DRAW); }); }
    hold();
  }
  /* on an animal, the hips go to its seat. The motions on horseback measure them from there */
  function seated(sk, M, ride) {
    const s = mount && mount.info.seat; if (!s) return M;
    const hip = turn(M[1][0], sk.at.slice(3, 6)), up = motion && Math.abs(motion.hips[Math.floor(st.frame)]) < 40 ? motion.hips[Math.floor(st.frame)] : 0, go = [s[0] - hip[0] - M[1][1][0], s[1] + up - hip[1] - M[1][1][1], s[2] - hip[2] - M[1][1][2]];
    for (const b of new Set(M)) { b[1] = b[1].map((v, i) => v + go[i]); if (ride) { const [Q, T] = ride.seat, t = turn(Q, b[1]); b[0] = mulq(Q, b[0]); b[1] = t.map((v, i) => v + T[i]); } }
    return M;
  }
  /* the animal in motion --------------------------------------------------------- */
  function gaitOf(buf) {
    const v = new DataView(buf), frames = v.getUint32(0, true), n = v.getUint32(4, true);
    return { frames, fps: v.getFloat32(8, true) || 60, hips: new Float32Array(buf, 12, frames), known: new Uint32Array(buf, 12 + frames * 4, n), turns: new Float32Array(buf, 12 + frames * 4 + n * 4, frames * n * 4) };
  }
  const back4 = q => [-q[0], -q[1], -q[2], q[3]];
  /* where its bones are now: { M: what each bone does to the points around it, seat: the same for the seat } */
  function trot() {
    const B = mount.info.beast, g = mount.gait, n = B.parents.length, at = i => B.at.slice(i * 3, i * 3 + 3), turn4 = i => B.turn.slice(i * 4, i * 4 + 4), own = {}, out = [];
    // in step with its rider when both motions last the same
    const same = motion && motion.frames > 4 && Math.abs(Math.log(g.frames / motion.frames)) < .16, f = Math.min(g.frames - 1, Math.floor(same ? st.frame / motion.frames * g.frames : mount.frame || 0));
    g.known.forEach((b, k) => { const i = B.ids[b]; if (i < n) own[i] = Array.from(g.turns.subarray((k * g.frames + f) * 4, (k * g.frames + f) * 4 + 4)); });
    const hip = B.ids[1], world = i => {
      if (out[i]) return out[i]; const p = B.parents[i], bind = turn4(i); out[i] = [bind, at(i)];
      if (p < 0 || p >= n) return out[i];
      const [Q, P] = world(p), un = back4(turn4(p)), a = at(i), b = at(p), step = turn(Q, turn(un, a.map((v, c) => v - b[c]))), q = own[i] || mulq(un, bind);
      return out[i] = [mulq(Q, q), i === hip ? [a[0], g.hips[f], a[2]] : P.map((v, c) => v + step[c])];
    };
    const all_ = B.parents.map((_, i) => { const [Q, P] = world(i), q = mulq(Q, back4(turn4(i))), a = turn(q, at(i)); return [q, P.map((v, c) => v - a[c])]; });
    return { M: matrices(all_), seat: all_[B.seat] };
  }
  function bent(x, M) {
    const P = x.pos, N = x.nrm, J = x.joints, W = x.weights, a = x.p2 ||= new Float32Array(P.length), b = x.n2 ||= new Float32Array(N.length);
    for (let v = 0, k = 0; v < P.length; v += 3, k += 4) {
      a[v] = a[v + 1] = a[v + 2] = b[v] = b[v + 1] = b[v + 2] = 0;
      for (let j = 0; j < 4; j++) { const w = W[k + j]; if (!w) continue; const o = J[k + j] * 12; for (let c = 0; c < 3; c++) { const r = o + c * 4; a[v + c] += w * (M[r] * P[v] + M[r + 1] * P[v + 1] + M[r + 2] * P[v + 2] + M[r + 3]); b[v + c] += w * (M[r] * N[v] + M[r + 1] * N[v + 1] + M[r + 2] * N[v + 2]); } }
    }
    return [a, b];
  }
  const bodyOf = b => body ||= b;
  function matrices(bones) {
    const M = new Float32Array(bones.length * 12);
    bones.forEach(([[x, y, z, w], t], i) => M.set([1 - 2 * (y * y + z * z), 2 * (x * y - z * w), 2 * (x * z + y * w), t[0], 2 * (x * y + z * w), 1 - 2 * (x * x + z * z), 2 * (y * z - x * w), t[1], 2 * (x * z - y * w), 2 * (y * z + x * w), 1 - 2 * (x * x + y * y), t[2]], i * 12));
    return M;
  }
  /* the middle and the size of what is shown */
  function fit(all) {
    if (cast) return;                         // a scene keeps its view
    const lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9];
    for (const p of all) for (let i = 0; i < p.length; i++) if (isFinite(p[i])) { lo[i % 3] = Math.min(lo[i % 3], p[i]); hi[i % 3] = Math.max(hi[i % 3], p[i]); }
    if (hi[0] >= lo[0]) { st.center = lo.map((v, i) => (v + hi[i]) / 2); st.size = Math.max(...hi.map((v, i) => v - lo[i])) || 1; }
  }

  /* a second view that shows its own model as the first one is seen */
  const state = () => ({ st, lit, look, motion, back, hands, face, power });
  function mirror(o) {
    const again = st.pose !== o.st.pose || motion !== o.motion || st.frame !== o.st.frame || face !== o.face || power !== o.power, dull = look.aniso !== o.look.aniso, grip = hands !== o.hands;
    const { yaw, pitch, dist, pan, tex, wire } = o.st;
    Object.assign(st, { yaw, pitch, dist, pan: [...pan], tex, wire, pose: o.st.pose, frame: o.st.frame }); motion = o.motion; back = o.back; hands = o.hands; face = o.face; power = o.power;
    Object.assign(lit, o.lit); Object.assign(look, o.look); if (dull) setLook({});
    if (again && meshes.length) pose(st.pose); else if (grip) hold();
    draw();
  }
  function reset() { Object.assign(st, { yaw: 0.45, pitch: 0.08, dist: arms.length ? 2.9 : 2.1, pan: [0, .09] }); draw(); }
  let back = [.063, .075, .082];            // the panel color of the theme
  function paint() { back = (getComputedStyle(canvas.closest("#side")).backgroundColor.match(/[\d.]+/g) || [16, 19, 21]).slice(0, 3).map(x => x / 255); draw(); }
  function draw() { if (!queued && gl) { queued = true; requestAnimationFrame(frame); } }

  function frame() {
    queued = false;
    const r = canvas.getBoundingClientRect(), k = Math.min(devicePixelRatio || 1, 2), w = Math.round(r.width * k), h = Math.round(r.height * k);
    if (!w || !h) return;
    if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; }
    if (moving && motion && meshes.length) {
      const now = performance.now(), next = (st.frame + (now - clock) * motion.fps / 1000) % motion.frames;
      if (Math.floor(next) !== Math.floor(st.frame)) { st.frame = Math.floor(next); clock = now; skin(); if (middle) st.center = middle(); canvas.dispatchEvent(new Event("frame")); }
    }
    if (st.spin && meshes.length) st.yaw += .008;
    const cam = camera(w, h, st.dist, st.pan);
    if (cast && cast.going) actors.at((performance.now() - cast.going) / 1000, cam.m);
    smooth(w, h, look.aa, look.double ? 2 : 1, (W, H) => scene(W, H, cam, cast ? [0, 0, 0, 0] : [...back, 1]));
    canvas.dispatchEvent(new Event("drawn"));
    if ((st.spin || moving) && meshes.length || cast && cast.going) draw();
  }
  /* through: also behind the walls of the map */
  let wall = {}, half = .36;                 // half of what the lens covers from top to bottom. A longer lens stands farther away: the far rows of a crowd are not so small
  function camera(w, h, dist, pan, through) {
    const cy = Math.cos(st.yaw), sy = Math.sin(st.yaw), cp = Math.cos(st.pitch), sp = Math.sin(st.pitch);
    const eye = [sy * cp, sp, cy * cp], R = [cy, 0, -sy], U = [-sy * sp, cp, -cy * sp], S = st.size; let D = dist * S * Math.max(1, .8 * h / w);
    if (land.on && ground.solid && !through && !alone) {           // the first wall between the scene and the camera
      const p = st.center.map((v, i) => v - R[i] * pan[0] * S - U[i] * pan[1] * S), key = [...p, ...eye, D, ...ground.view.map.spot, ground.view.map.turn].map(v => v.toFixed(3)).join();
      if (wall.key !== key) wall = { key, free: ground.view.sight(ground.view.toMap(...p), ground.view.turned(...eye), D + 25) };
      D = Math.max(Math.min(D, 70), Math.min(D, wall.free - 25));
    }
    D *= Math.tan(.36) / Math.tan(half);
    const f = 1 / Math.tan(half), n = D * .02, F = ground && ground.on ? 95000 : D + S * 4, c = st.center, dot = a => a[0] * c[0] + a[1] * c[1] + a[2] * c[2];
    const T = [-dot(R) + pan[0] * S, -dot(U) + pan[1] * S, -dot(eye) - D], a = f * h / w, z = (F + n) / (n - F), q = 2 * F * n / (n - F);
    const m = [R[0] * a, U[0] * f, eye[0] * z, -eye[0], R[1] * a, U[1] * f, eye[1] * z, -eye[1], R[2] * a, U[2] * f, eye[2] * z, -eye[2], T[0] * a, T[1] * f, T[2] * z + q, -T[2]];
    return { m, eye, R, U, near: n, far: F, D, zoom: 1, from: c.map((v, i) => v + eye[i] * D - R[i] * pan[0] * S - U[i] * pan[1] * S) };
  }
  function scene(w, h, cam, clear) {
    const { m, eye, from } = cam;
    gl.viewport(0, 0, w, h); gl.clearColor(...clear); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    const at = ground && ground.on && !alone;
    if (at) ground.view.draw(cam, { sky: ground.sky, fog: ground.fog, cast: cast.shadow ? all().filter(x => !x.clear) : [], blur: ground.blur, focus: [cam.D, st.size * .6], time: hour, grass: ground.grass, fire: ground.fire });
    actorsOf(w, h, cam, at);
    if (at && ground.fire) ground.view.burn(cam, { fog: ground.fog, time: hour });
    if (cast && !alone && weather.kind) { air ||= makeWeather(gl); air.draw(cam, { ...weather, mid: st.center, size: st.size, tint: at ? SKIES[ground.sky].tint : [1, 1, 1], time: hour }); }
  }
  /* rain, snow or petals. hour: seconds since the scene began to move */
  let air = null, hour = 0; const weather = { kind: "", power: .5 };
  function actorsOf(w, h, { m, eye, from }, at) {
    const all = () => list, list = cast && !alone ? cast.list.filter(a => inView(a, m)).flatMap(a => { const s = a === cast.now ? spot : a.spot, L = shown(a === cast.now ? mineNow() : a); for (const x of L) { x.sun = s.sun ?? 1; x.spot = s; } return L; }) : shown(mineNow());
    if (!list.length) return;
    gl.useProgram(prog); gl.enable(gl.DEPTH_TEST); gl.uniform3fv(prog.tint, at ? SKIES[ground.sky].tint : [1, 1, 1]); gl.uniformMatrix4fv(prog.m, false, m); gl.uniform3fv(prog.eye, eye); gl.uniform1i(prog.t, 0); gl.uniform1i(prog.tb, 1);
    const on = lit.on ? lit.list.filter(l => l.power > 0).slice(0, LIGHTS) : [], dark = lit.on && !on.length;       // with every light out, only the ambient is left
    gl.uniform1i(prog.count, dark ? 1 : on.length); gl.uniform1f(prog.ambient, lit.ambient); gl.uniform1f(prog.shine, lit.shine); gl.uniform1f(prog.scale, st.size); gl.uniform1f(prog.sharp, look.sharp); gl.uniform3fv(prog.from, from);
    let sunFor = null, lampsOf = null;
    if (at && ground.own) {                                   // the sun of the map on the characters, less if they are in the shade
      const M = ground.view.map, d = ground.view.toScene(M.dir), K = SKIES[ground.sky], p = new Float32Array(LIGHTS * 3), c = new Float32Array(LIGHTS * 3), far = 40, k = .35 + far * far;
      p.set(st.center.map((v, i) => v + d[i] * st.size * far)); sunFor = b => { c.set(K.sun.map(v => v * k * .78 * (.18 + .82 * b))); gl.uniform3fv(prog.lc, c); }; p.set(axes()[2].map((v, i) => st.center[i] + (v * .8 + axes()[1][i] * .3) * st.size * far), 3); c.set(K.sky.map(v => v * (.35 + far * far) * .2), 3);
      let more = 2; const fires = ground.fire && ground.view.hearths(hour), warm = fires && ground.view.warmth(K) * .9 / (st.size * st.size);
      for (let i = 0; fires && i < 4; i++) { if (!fires[i * 4 + 3]) break; const q = fires.subarray(i * 4, i * 4 + 4), s = ground.view.map.spot; p.set(ground.view.toScene([q[0] - s[0], q[1] - s[1], q[2] - s[2]]), more * 3); c.set([1, .52, .2].map(v => v * q[3] * warm), more * 3); more++; }
      gl.uniform1i(prog.count, more); gl.uniform1f(prog.ambient, .5); gl.uniform3fv(prog.lp, p); sunFor(1);
    } else if (on.length || dark) { const p = new Float32Array(LIGHTS * 3), c = new Float32Array(LIGHTS * 3); on.forEach((l, i) => { p.set(place(l), i * 3); c.set(l.color.map(v => v * l.power), i * 3); }); gl.uniform3fv(prog.lp, p); gl.uniform3fv(prog.lc, c);
      /* in a crowd the lights go with each one, as if it were alone: otherwise those at the ends are in the dark */
      if (cast && !alone && cast.list.length > CROWD) { let now = null; const far = on.map(l => place(l).map((v, i) => (v - st.center[i]) / st.size)), q = new Float32Array(LIGHTS * 3); lampsOf = s => { if (s === now || !s) return; now = s; const k = 190 * s.size; far.forEach((d, i) => q.set([s.x + d[0] * k, s.y + (s.ground || 0) + 90 * s.size + d[1] * k, s.z + d[2] * k], i * 3)); gl.uniform3fv(prog.lp, q); gl.uniform1f(prog.scale, k); }; gl.uniform3fv(prog.lc, c.map(v => v * .6)); }
    }
    /* Skirts and capes are two cloths in the same place, the outer one and its lining. The sides that look
       away go a little further back, so the one that looks at us always wins. */
    const paintMesh = (x, side) => {
      if (sunFor) sunFor(x.sun ?? 1); if (lampsOf) lampsOf(x.spot);
      [3, 3, 2].forEach((s, i) => { gl.bindBuffer(gl.ARRAY_BUFFER, x.b[i]); gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, s, gl.FLOAT, false, 0, 0); });
      const t = st.tex && x.tex != null && x.texs[x.tex] && x.texs[x.tex].gl;
      gl.uniform1f(prog.useTex, t ? 1 : 0); gl.uniform1f(prog.line, 0); gl.uniform1f(prog.side, side); gl.uniform1f(prog.blend, x.clear && t ? 1 : 0);
      const b = (lit.on || at && ground.own) && lit.relief && st.tex && x.bump != null && x.texs[x.bump] && x.texs[x.bump].gl;
      gl.uniform1f(prog.relief, b ? 1 : 0);
      if (b) { gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, b); gl.activeTexture(gl.TEXTURE0); }
      if (t) gl.bindTexture(gl.TEXTURE_2D, t);
      gl.cullFace(side > 0 ? gl.BACK : gl.FRONT);
      if (side > 0) gl.polygonOffset(1, 1); else gl.polygonOffset(2, 40);
      gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, x.b[3]); gl.drawElements(gl.TRIANGLES, x.n, gl.UNSIGNED_INT, 0);
      if (st.wire && side > 0) { gl.uniform1f(prog.line, 1); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, x.b[4]); gl.drawElements(gl.LINES, x.n * 2, gl.UNSIGNED_INT, 0); }
    };
    /* the shadow on the floor: every model flattened, in one tone. It goes away from the first light */
    if (cast && cast.shadow && !alone && !at) {
      const l = lit.on && lit.list.find(l => l.power > 0), p = l ? place(l).map((v, i) => v - st.center[i]) : [axes()[0][0] * .5 + eye[0], 1, axes()[0][2] * .5 + eye[2]], far = Math.hypot(p[0], p[2]) || 1;
      gl.uniform3f(prog.fl, -p[0] / far * .55, -p[2] / far * .55, 1); gl.disable(gl.DEPTH_TEST); gl.disable(gl.CULL_FACE); gl.uniform1f(prog.line, 2); gl.uniform1f(prog.relief, 0);
      for (const x of all()) {
        [3, 3, 2].forEach((s, i) => { gl.bindBuffer(gl.ARRAY_BUFFER, x.b[i]); gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, s, gl.FLOAT, false, 0, 0); });
        const t = x.tex != null && x.texs[x.tex] && x.texs[x.tex].gl; gl.uniform1f(prog.useTex, t ? 1 : 0); gl.uniform1f(prog.blend, 0); if (t) gl.bindTexture(gl.TEXTURE_2D, t);
        gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, x.b[3]); gl.drawElements(gl.TRIANGLES, x.n, gl.UNSIGNED_INT, 0);
      }
      gl.enable(gl.DEPTH_TEST); gl.uniform1f(prog.line, 0);
    }
    gl.uniform3f(prog.fl, 0, 0, 0);
    gl.depthFunc(gl.LEQUAL); gl.enable(gl.CULL_FACE); gl.enable(gl.POLYGON_OFFSET_FILL);
    for (const side of [1, -1]) for (const x of all()) if (!x.clear) paintMesh(x, side);
    // see-through parts go last, over everything else
    gl.enable(gl.BLEND); gl.blendFuncSeparate(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA, gl.ONE, gl.ONE_MINUS_SRC_ALPHA); gl.depthMask(false);
    for (const x of all()) if (x.clear) { paintMesh(x, -1); paintMesh(x, 1); }
    gl.depthMask(true); gl.disable(gl.BLEND);
  }

  /* Photos. The model is drawn at twice the size, in tiles so that any graphics card can do it, and reduced.
     color: [r, g, b] from 0 to 1, or null for transparent. whole: the model alone, cropped; square: the same on a
     square; otherwise what the window shows. Returns {w, h, rgba}. */
  const TILE = 1024;
  /* where the face is and where it looks: { center, yaw }, or null */
  function headOf() {
    const sk = info && info.poses && info.skeletons.find(s => s); if (!sk) return null;
    const [q, t] = body ? body[12] : [[0, 0, 0, 1], [0, 0, 0]], p = turn(q, [sk.at[177], sk.at[178] + 3, sk.at[179] + 4]).map((v, i) => v + t[i]), d = turn(q, [0, 0, 1]);
    if (spot) { const c = Math.cos(spot.turn), s = Math.sin(spot.turn), k = spot.size, [x, y, z] = p, [a, , b] = d; p.splice(0, 3, (x * c + z * s) * k + spot.x, y * k + spot.y + (spot.ground || 0), (z * c - x * s) * k + spot.z); d[0] = a * c + b * s; d[2] = b * c - a * s; }
    return { center: p, yaw: Math.atan2(d[0], d[2]), pitch: Math.asin(Math.max(-1, Math.min(1, d[1]))) };
  }
  /* close-ups of the face with each expression, from the front and a little to one side. list: expressions, null is none */
  let alone = false;                         // in a scene, only the one at hand
  function portraits(list, size, color, aside = .3) {
    const was = { center: st.center, size: st.size, yaw: st.yaw, pitch: st.pitch }, mood = [face, power], out = [], light = lit.on; alone = true; lit.on = false;            // the lights are placed for the whole body
    try {
      for (const f of list) {
        face = f; power = 1; skin(); const o = headOf(); if (!o) return [];
        Object.assign(st, { center: o.center, size: 14 * (spot ? spot.size : 1), yaw: o.yaw + aside, pitch: Math.max(-1, Math.min(1, o.pitch)) });
        out.push({ w: size, h: size, rgba: shoot(camera(1, 1, 2.6, [0, 0]), [-1, -1, 1, 1], size, size, color) });
      }
      return out;
    } finally { alone = false; lit.on = light; Object.assign(st, was); [face, power] = mood; skin(); frame(); }
  }
  function photo({ size, color, frame: how, ratio: exact, even }) {
    if (!gl || !all().length && !(ground && ground.on)) return null;
    const r = canvas.getBoundingClientRect(), view = how === "view" && r.width && r.height;
    const cam = view ? camera(exact || r.width, exact ? 1 : r.height, st.dist, st.pan) : camera(1, 1, 2.1, [0, 0]);
    let box = [-1, -1, 1, 1], ratio = view ? exact || r.width / r.height : 1;
    try {
      if (!view) {
        box = bounds(cam.m);
        const [bw, bh] = [box[2] - box[0], box[3] - box[1]], k = 256 / Math.max(bw, bh), w = Math.ceil(bw * k), h = Math.ceil(bh * k);
        const seen = trim(shoot(cam, box, w, h, null), w, h);                   // hidden corners of the textures do not count
        if (seen) box = [box[0] + bw * seen[0] / w, box[3] - bh * seen[3] / h, box[0] + bw * seen[2] / w, box[3] - bh * seen[1] / h];
        let mw = box[2] - box[0], mh = box[3] - box[1];
        const edge = Math.max(mw, mh) * .04, wide = how === "square" ? Math.max(mw, mh) : mw, high = how === "square" ? Math.max(mw, mh) : mh, x = (box[0] + box[2]) / 2, y = (box[1] + box[3]) / 2;
        mw = wide / 2 + edge; mh = high / 2 + edge; box = [x - mw, y - mh, x + mw, y + mh]; ratio = mw / mh;
      }
      const full = v => even ? Math.max(2, Math.round(v / 2) * 2) : Math.max(1, Math.round(v)), w = full(ratio >= 1 ? size : size * ratio), h = full(ratio >= 1 ? size / ratio : size);
      return { w, h, ratio, rgba: shoot(cam, box, w, h, color) };
    } finally { frame(); }                       // the window goes back to its own size before it is painted
  }
  /* Pictures of a motion or of a full turn, all with the same framing. times: turns from 0 to 1. Gives them one by one:
     each(picture, number). */
  async function film({ size, color, frame: how, count, what, each }) {
    const was = { frame: st.frame, yaw: st.yaw, center: st.center, moving }; moving = false;
    const go = k => { if (what === "motion" && motion) { st.frame = Math.floor(k / count * motion.frames); skin(); } else st.yaw = was.yaw - k / count * Math.PI * 2; };
    try {
      let box = null;
      const cam = () => camera(1, 1, 2.1, [0, 0]);
      if (how !== "view") {
        box = [9, 9, -9, -9];
        for (let k = 0; k < count; k += Math.max(1, Math.floor(count / 24))) { go(k); const b = bounds(cam().m); box = [Math.min(box[0], b[0]), Math.min(box[1], b[1]), Math.max(box[2], b[2]), Math.max(box[3], b[3])]; }
        const x = (box[0] + box[2]) / 2, y = (box[1] + box[3]) / 2, e = Math.max(box[2] - box[0], box[3] - box[1]) * .03; let w = (box[2] - box[0]) / 2 + e, h = (box[3] - box[1]) / 2 + e; if (how === "square") w = h = Math.max(w, h);
        box = [x - w, y - h, x + w, y + h];
      }
      const r = canvas.getBoundingClientRect(), ratio = box ? (box[2] - box[0]) / (box[3] - box[1]) : r.width / r.height, even = v => Math.max(2, Math.round(v / 2) * 2);
      const w = even(ratio >= 1 ? size : size * ratio), h = even(ratio >= 1 ? size / ratio : size);
      for (let k = 0; k < count; k++) {
        go(k);
        const im = { w, h, rgba: shoot(box ? cam() : camera(r.width, r.height, st.dist, st.pan), box || [-1, -1, 1, 1], w, h, color) };
        frame();
        if (await each(im, k) === false) return false;
      }
      return true;
    } finally { st.frame = was.frame; st.yaw = was.yaw; st.center = was.center; skin(); if (motion && middle) st.center = middle(); run(was.moving); }
  }
  /* the box of the model on the screen, from -1 to 1 */
  function bounds(m) {
    const b = [1e9, 1e9, -1e9, -1e9];
    for (const x of all()) { const p = x.now || x.pos; for (let i = 0; i < p.length; i += 3) {
      const W = m[3] * p[i] + m[7] * p[i + 1] + m[11] * p[i + 2] + m[15]; if (!(W > 1e-6)) continue;
      const X = (m[0] * p[i] + m[4] * p[i + 1] + m[8] * p[i + 2] + m[12]) / W, Y = (m[1] * p[i] + m[5] * p[i + 1] + m[9] * p[i + 2] + m[13]) / W;
      if (X < b[0]) b[0] = X; if (X > b[2]) b[2] = X; if (Y < b[1]) b[1] = Y; if (Y > b[3]) b[3] = Y;
    } }
    return b[2] > b[0] && b[3] > b[1] ? b : [-1, -1, 1, 1];
  }
  function trim(d, w, h) {
    let a = w, b = h, c = 0, e = 0;
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (d[(y * w + x) * 4 + 3] > 3) { a = Math.min(a, x); c = Math.max(c, x + 1); b = Math.min(b, y); e = Math.max(e, y + 1); }
    return c ? [Math.max(0, a - 1), Math.max(0, b - 1), Math.min(w, c + 1), Math.min(h, e + 1)] : null;
  }
  function shoot(cam, box, w, h, color) {
    // where the background is out of focus, each part needs what is around it
    const pad = land.on && ground.blur && !alone ? Math.min(200, Math.ceil(ground.blur * BLUR * h * 4 / (box[3] - box[1]) / 2) * 2) : 0;
    const out = new Uint8ClampedArray(w * h * 4), buf = new Uint8Array(TILE * TILE * 16);
    for (let ty = 0; ty < h; ty += TILE) for (let tx = 0; tx < w; tx += TILE) {
      const tw = Math.min(TILE, w - tx), th = Math.min(TILE, h - ty), W = tw * 2 + pad * 2, H = th * 2 + pad * 2, X = x => box[0] + (box[2] - box[0]) * x / w, Y = y => box[3] - (box[3] - box[1]) * y / h;
      canvas.width = W; canvas.height = H;
      // the part of the picture that this tile covers fills the whole drawing
      const x0 = X(tx - pad / 2), x1 = X(tx + tw + pad / 2), y1 = Y(ty - pad / 2), y0 = Y(ty + th + pad / 2);
      const sx = 2 / (x1 - x0), sy = 2 / (y1 - y0), ox = -(x0 + x1) / (x1 - x0), oy = -(y0 + y1) / (y1 - y0), m = cam.m.slice();
      for (let c = 0; c < 4; c++) { m[c * 4] = m[c * 4] * sx + m[c * 4 + 3] * ox; m[c * 4 + 1] = m[c * 4 + 1] * sy + m[c * 4 + 3] * oy; }
      smooth(W, H, Math.max(4, look.aa), 1, (a, b) => scene(a, b, { ...cam, m, zoom: sy }, color ? [...color, 1] : [0, 0, 0, 0]));
      const L = tw * 2, d = buf.subarray(0, L * th * 2 * 4);
      gl.readPixels(pad, pad, L, th * 2, gl.RGBA, gl.UNSIGNED_BYTE, d);
      for (let y = 0; y < th; y++) for (let x = 0; x < tw; x++) {
        const a = ((th * 2 - 1 - y * 2) * L + x * 2) * 4, b = a - L * 4, o = ((ty + y) * w + tx + x) * 4, A = d[a + 3] + d[a + 7] + d[b + 3] + d[b + 7];
        if (!A) continue;
        for (let i = 0; i < 3; i++) out[o + i] = (d[a + i] + d[a + 4 + i] + d[b + i] + d[b + 4 + i]) * 255 / A;       // the colors come multiplied by their opacity
        out[o + 3] = A / 4;
      }
    }
    return out;
  }

  if (gl) build();
  let drag = null;
  canvas.addEventListener("pointerdown", e => { drag = [e.clientX, e.clientY, e.button === 2 || e.shiftKey]; canvas.setPointerCapture(e.pointerId); });
  canvas.addEventListener("pointermove", e => {
    if (!drag) return;
    const dx = e.clientX - drag[0], dy = e.clientY - drag[1]; drag[0] = e.clientX; drag[1] = e.clientY;
    (main || me).drag(dx, dy, drag[2]);
  });
  canvas.addEventListener("pointerup", () => drag = null);
  canvas.addEventListener("contextmenu", e => e.preventDefault());
  canvas.addEventListener("wheel", e => { e.preventDefault(); (main || me).zoom(e.deltaY); }, { passive: false });
  new ResizeObserver(draw).observe(canvas);
  const me = { drag(dx, dy, move) {
    if (move) { st.pan[0] += dx * st.dist / 900; st.pan[1] -= dy * st.dist / 900; }
    else { st.yaw -= dx * .01; st.pitch = Math.max(-1.5, Math.min(1.5, st.pitch + dy * .01)); }
    above(); draw();
  }, cam() { const r = canvas.getBoundingClientRect(); return camera(r.width, r.height, st.dist, st.pan); }, zoom(d) { st.dist = Math.max(Math.min(.15, 110 / st.size), Math.min(land.on ? 60 : 8, st.dist * Math.exp(d * .001))); above(); draw(); }, land,
  load, put, tex: i => texs[i], view(v) { st.yaw = v; draw(); }, clear, reset, paint, pose, poses: POSES, photo, look, setLook, limits, lit, setLights, spots, moveLight, actors, setFace, portraits, get face() { return face; }, arm, setHands, state, mirror, film, LIGHTS, play, seek, run, get motion() { return motion && { frames: motion.frames, fps: motion.fps, frame: st.frame, moving }; }, orbit(dx, dy) { st.yaw -= dx * .01; st.pitch = Math.max(-1.5, Math.min(1.5, st.pitch + dy * .01)); above(); draw(); }, get armed() { return arms.length > 0; }, angle(a) { if (a) { Object.assign(st, { yaw: a[0], pitch: a[1] }); draw(); } return [st.yaw, st.pitch]; }, get has() { return !!(info && info.poses); }, ok: !!gl, toggle(k) { st[k] = !st[k]; draw(); return st[k]; } };
  return me;
};
const Viewer = makeViewer(document.getElementById("gl"));
