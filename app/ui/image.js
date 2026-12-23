"use strict";
/* Pictures for the game: reads and writes PNG without touching the transparent pixels, and makes DDS files
   (DXT1, DXT3, DXT5 or 32 bit, with mipmaps). An image is {w, h, rgba}. */
const Img = (() => {
  const pipe = async (bytes, stream) => new Uint8Array(await new Response(new Blob([bytes]).stream().pipeThrough(stream)).arrayBuffer());

  /* the browser loses the color of transparent pixels, and game textures use it: so PNG is read here */
  async function readPng(b) {
    const v = new DataView(b.buffer, b.byteOffset, b.byteLength), parts = [];
    let w, h, bits, kind, lace, pal, trns;
    for (let p = 8; p + 12 <= b.length;) {
      const n = v.getUint32(p), id = String.fromCharCode(...b.subarray(p + 4, p + 8)), d = b.subarray(p + 8, p + 8 + n);
      if (id === "IHDR") { w = v.getUint32(p + 8); h = v.getUint32(p + 12); bits = b[p + 16]; kind = b[p + 17]; lace = b[p + 20]; }
      else if (id === "PLTE") pal = d; else if (id === "tRNS") trns = d; else if (id === "IDAT") parts.push(d); else if (id === "IEND") break;
      p += 12 + n;
    }
    const ch = { 0: 1, 2: 3, 3: 1, 4: 2, 6: 4 }[kind];
    if (lace || !ch || !w || !h) return null;
    const raw = await pipe(new Blob(parts), new DecompressionStream("deflate")), bpp = Math.max(1, ch * bits >> 3), line = Math.ceil(w * ch * bits / 8);
    if (raw.length < (line + 1) * h) return null;
    const out = new Uint8ClampedArray(w * h * 4);
    let prev = new Uint8Array(line);
    for (let y = 0; y < h; y++) {
      const at = y * (line + 1), f = raw[at], row = raw.subarray(at + 1, at + 1 + line);
      for (let i = 0; i < line; i++) {
        const a = i >= bpp ? row[i - bpp] : 0, u = prev[i], c = i >= bpp ? prev[i - bpp] : 0;
        if (f === 1) row[i] += a; else if (f === 2) row[i] += u; else if (f === 3) row[i] += a + u >> 1;
        else if (f === 4) { const q = a + u - c, pa = Math.abs(q - a), pb = Math.abs(q - u), pc = Math.abs(q - c); row[i] += pa <= pb && pa <= pc ? a : pb <= pc ? u : c; }
      }
      prev = row;
      const deep = bits === 16, get = x => deep ? row[x * 2] : bits === 8 ? row[x] : row[x * bits >> 3] >> 8 - bits - (x * bits & 7) & (1 << bits) - 1;
      const full = x => deep ? row[x * 2] << 8 | row[x * 2 + 1] : get(x), top = bits < 8 && kind === 0 ? 255 / ((1 << bits) - 1) : 1;
      for (let x = 0; x < w; x++) {
        const o = (y * w + x) * 4, s = x * ch;
        if (kind === 3) { const k = get(x); out[o] = pal[k * 3]; out[o + 1] = pal[k * 3 + 1]; out[o + 2] = pal[k * 3 + 2]; out[o + 3] = trns && k < trns.length ? trns[k] : 255; continue; }
        const gray = kind === 0 || kind === 4;
        out[o] = get(s) * top; out[o + 1] = gray ? out[o] : get(s + 1); out[o + 2] = gray ? out[o] : get(s + 2);
        out[o + 3] = kind === 4 ? get(s + 1) : kind === 6 ? get(s + 3) : trns && (gray ? full(s) === (trns[0] << 8 | trns[1]) : [0, 1, 2].every(i => full(s + i) === (trns[i * 2] << 8 | trns[i * 2 + 1]))) ? 0 : 255;
      }
    }
    return { w, h, rgba: out };
  }
  async function read(buf) {
    const b = new Uint8Array(buf);
    if (b[0] === 0x89 && b[1] === 0x50 && window.DecompressionStream) try { const p = await readPng(b); if (p) return p; } catch { /* odd PNG: let the browser read it */ }
    let m;
    try { m = await createImageBitmap(new Blob([b])); } catch { throw new Error("This picture cannot be read"); }
    const c = new OffscreenCanvas(m.width, m.height), x = c.getContext("2d");
    x.drawImage(m, 0, 0);
    return { w: m.width, h: m.height, rgba: x.getImageData(0, 0, m.width, m.height).data };
  }

  const CRC = Uint32Array.from({ length: 256 }, (_, n) => { for (let k = 0; k < 8; k++) n = n & 1 ? 0xEDB88320 ^ n >>> 1 : n >>> 1; return n; });
  /* the pixels as a PNG keeps them, packed */
  async function squeeze({ w, h, rgba }) {
    const raw = new Uint8Array((w * 4 + 1) * h);
    for (let y = 0; y < h; y++) {                 // each byte minus the one above: compresses better
      const at = y * (w * 4 + 1), row = y * w * 4;
      raw[at] = 2;
      for (let i = 0; i < w * 4; i++) raw[at + 1 + i] = rgba[row + i] - (y ? rgba[row + i - w * 4] : 0);
    }
    return pipe(raw, new CompressionStream("deflate"));
  }
  const CHUNK = (out, id, d) => { const c = new Uint8Array(12 + d.length), v = new DataView(c.buffer); v.setUint32(0, d.length); for (let i = 0; i < 4; i++) c[4 + i] = id.charCodeAt(i); c.set(d, 8); let n = -1; for (let i = 4; i < 8 + d.length; i++) n = CRC[(n ^ c[i]) & 255] ^ n >>> 8; v.setUint32(8 + d.length, ~n >>> 0); out.push(c); };
  const HEAD = (w, h) => { const head = new Uint8Array(13), v = new DataView(head.buffer); v.setUint32(0, w); v.setUint32(4, h); head[8] = 8; head[9] = 6; return head; };
  const MARK = [0x89, 80, 78, 71, 13, 10, 26, 10];
  async function png(im) {
    const out = [new Uint8Array(MARK)];
    CHUNK(out, "IHDR", HEAD(im.w, im.h)); CHUNK(out, "IDAT", await squeeze(im)); CHUNK(out, "IEND", new Uint8Array(0));
    return new Uint8Array(await new Blob(out).arrayBuffer());
  }
  /* a PNG that moves: every color, and see-through edges */
  function apng({ w, h, ms, count }) {
    const out = [new Uint8Array(MARK)]; let turn = 0, n = 0;
    const words = (...v) => { const b = new Uint8Array(v.length * 4), d = new DataView(b.buffer); v.forEach((x, i) => d.setUint32(i * 4, x)); return b; };
    CHUNK(out, "IHDR", HEAD(w, h)); CHUNK(out, "acTL", words(count, 0));
    return {
      async add(im) {
        const c = new Uint8Array(26), d = new DataView(c.buffer); c.set(words(turn++, w, h, 0, 0)); d.setUint16(20, Math.round(ms)); d.setUint16(22, 1000); CHUNK(out, "fcTL", c);
        const z = await squeeze(im); if (!n++) return CHUNK(out, "IDAT", z);
        const f = new Uint8Array(z.length + 4); f.set(words(turn++)); f.set(z, 4); CHUNK(out, "fdAT", f);
      },
      async end() { CHUNK(out, "IEND", new Uint8Array(0)); return new Uint8Array(await new Blob(out).arrayBuffer()); }
    };
  }

  /* draw it in another size; crop: fill the whole target and cut what is left over */
  function resize(im, w, h, crop) {
    if (im.w === w && im.h === h) return im;
    const a = new OffscreenCanvas(im.w, im.h); a.getContext("2d").putImageData(new ImageData(im.rgba, im.w, im.h), 0, 0);
    const k = crop ? Math.max(w / im.w, h / im.h) : 0, sw = crop ? w / k : im.w, sh = crop ? h / k : im.h;
    let src = a, sx = (im.w - sw) / 2, sy = (im.h - sh) / 2, cw = sw, ch = sh;
    while (cw > w * 2 && ch > h * 2) {            // halves first: a single big jump leaves jagged edges
      const nw = Math.ceil(cw / 2), nh = Math.ceil(ch / 2), t = new OffscreenCanvas(nw, nh); t.getContext("2d").drawImage(src, sx, sy, cw, ch, 0, 0, nw, nh); src = t; sx = sy = 0; cw = nw; ch = nh;
    }
    const c = new OffscreenCanvas(w, h), x = c.getContext("2d"); x.imageSmoothingQuality = "high"; x.drawImage(src, sx, sy, cw, ch, 0, 0, w, h);
    return { w, h, rgba: x.getImageData(0, 0, w, h).data };
  }
  function half({ w, h, rgba }) {
    const W = Math.max(1, w >> 1), H = Math.max(1, h >> 1), o = new Uint8ClampedArray(W * H * 4);
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      const s = [y * 2 * w + x * 2, y * 2 * w + Math.min(w - 1, x * 2 + 1), Math.min(h - 1, y * 2 + 1) * w + x * 2, Math.min(h - 1, y * 2 + 1) * w + Math.min(w - 1, x * 2 + 1)].map(i => i * 4), al = s.reduce((n, i) => n + rgba[i + 3], 0), at = (y * W + x) * 4;
      for (let c = 0; c < 3; c++) o[at + c] = al ? s.reduce((n, i) => n + rgba[i + c] * rgba[i + 3], 0) / al : s.reduce((n, i) => n + rgba[i + c], 0) / 4;
      o[at + 3] = al / 4;
    }
    return { w: W, h: H, rgba: o };
  }

  /* color part of a DXT block: the line through the colors, then the best two ends for it */
  const R = new Float32Array(16), G = new Float32Array(16), B = new Float32Array(16), use = new Uint8Array(16), pal = new Float32Array(12);
  const to565 = (r, g, b) => Math.min(31, Math.max(0, Math.round(r * 31 / 255))) << 11 | Math.min(63, Math.max(0, Math.round(g * 63 / 255))) << 5 | Math.min(31, Math.max(0, Math.round(b * 31 / 255)));
  function match(a, b, three) {
    [a, b].forEach((v, i) => { pal[i * 3] = (v >> 11) * 255 / 31; pal[i * 3 + 1] = (v >> 5 & 63) * 255 / 63; pal[i * 3 + 2] = (v & 31) * 255 / 31; });
    for (let c = 0; c < 3; c++) { pal[6 + c] = three ? (pal[c] + pal[3 + c]) / 2 : (2 * pal[c] + pal[3 + c]) / 3; pal[9 + c] = (pal[c] + 2 * pal[3 + c]) / 3; }
    let bitsOut = 0, err = 0;
    for (let i = 15; i >= 0; i--) {
      let k = 3;
      if (use[i]) {
        let low = Infinity;
        for (let j = 0; j < (three ? 3 : 4); j++) { const x = R[i] - pal[j * 3], y = G[i] - pal[j * 3 + 1], z = B[i] - pal[j * 3 + 2], e = x * x + y * y + z * z; if (e < low) { low = e; k = j; } }
        err += low;
      }
      bitsOut = (bitsOut << 2 | k) >>> 0;
    }
    return { a, b, idx: bitsOut, err };
  }
  function color(out, p, three) {
    let n = 0, mr = 0, mg = 0, mb = 0;
    for (let i = 0; i < 16; i++) if (use[i]) { n++; mr += R[i]; mg += G[i]; mb += B[i]; }
    const v = new DataView(out.buffer, out.byteOffset + p, 8);
    if (!n) { v.setUint16(0, 0, true); v.setUint16(2, 0xFFFF, true); v.setUint32(4, 0xFFFFFFFF, true); return; }
    mr /= n; mg /= n; mb /= n;
    let xx = 0, xy = 0, xz = 0, yy = 0, yz = 0, zz = 0;
    for (let i = 0; i < 16; i++) if (use[i]) { const x = R[i] - mr, y = G[i] - mg, z = B[i] - mb; xx += x * x; xy += x * y; xz += x * z; yy += y * y; yz += y * z; zz += z * z; }
    let ax = 1, ay = 1, az = 1;
    if (xx + yy + zz) {
      if (xx >= yy && xx >= zz) { ax = xx; ay = xy; az = xz; } else if (yy >= zz) { ax = xy; ay = yy; az = yz; } else { ax = xz; ay = yz; az = zz; }
      for (let k = 0; k < 6; k++) { const x = xx * ax + xy * ay + xz * az, y = xy * ax + yy * ay + yz * az, z = xz * ax + yz * ay + zz * az, m = Math.max(Math.abs(x), Math.abs(y), Math.abs(z)) || 1; ax = x / m; ay = y / m; az = z / m; }
    }
    const len = ax * ax + ay * ay + az * az || 1;
    let lo = Infinity, hi = -Infinity;
    for (let i = 0; i < 16; i++) if (use[i]) { const t = ((R[i] - mr) * ax + (G[i] - mg) * ay + (B[i] - mb) * az) / len; if (t < lo) lo = t; if (t > hi) hi = t; }
    let best = null;
    const attempt = (a, b) => { const m = match(a, b, three); if (!best || m.err < best.err) best = m; return m; };
    const ends = (s, e) => attempt(to565(mr + ax * e, mg + ay * e, mb + az * e), to565(mr + ax * s, mg + ay * s, mb + az * s));
    ends(lo, hi); const inset = (hi - lo) / 16; ends(lo + inset, hi - inset);
    for (let turn = 0; turn < 3; turn++) {        // least squares: the ends that suit the chosen steps
      const w = three ? [1, 0, .5] : [1, 0, 2 / 3, 1 / 3];
      let aa = 0, ab = 0, bb = 0, ar = 0, ag = 0, abl = 0, br = 0, bg = 0, bbl = 0;
      for (let i = 0; i < 16; i++) if (use[i]) { const s = w[best.idx >>> i * 2 & 3], t = 1 - s; aa += s * s; ab += s * t; bb += t * t; ar += s * R[i]; ag += s * G[i]; abl += s * B[i]; br += t * R[i]; bg += t * G[i]; bbl += t * B[i]; }
      const det = aa * bb - ab * ab;
      if (Math.abs(det) < 1e-6) break;
      const before = best.err;
      attempt(to565((ar * bb - br * ab) / det, (ag * bb - bg * ab) / det, (abl * bb - bbl * ab) / det), to565((br * aa - ar * ab) / det, (bg * aa - ag * ab) / det, (bbl * aa - abl * ab) / det));
      if (best.err >= before) break;
    }
    if (!three && best.err) for (const d of [1 << 11, 1 << 5, 1]) for (const [da, db] of [[d, 0], [-d, 0], [0, d], [0, -d]]) {
      const a = best.a + da, b = best.b + db, ok = (x, y) => x >= 0 && x <= 0xFFFF && (d === 1 ? x >> 5 === y >> 5 : d === 32 ? x >> 11 === y >> 11 && (x & 31) === (y & 31) : (x & 2047) === (y & 2047));
      if (ok(a, best.a) && ok(b, best.b)) attempt(a, b);
    }
    let { a, b, idx } = best;
    if (three ? a > b : a < b) { [a, b] = [b, a]; idx = three ? swap3(idx) : (idx ^ 0x55555555) >>> 0; }
    if (!three && a === b) idx = 0;               // equal ends would mean transparent pixels in DXT1
    v.setUint16(0, a, true); v.setUint16(2, b, true); v.setUint32(4, idx, true);
  }
  function swap3(idx) { let o = 0; for (let i = 15; i >= 0; i--) { const k = idx >>> i * 2 & 3; o = (o << 2 | (k < 2 ? k ^ 1 : k)) >>> 0; } return o; }
  function alpha(out, p, A) {
    let lo = 255, hi = 0, lo2 = 255, hi2 = 0, ends = false;
    for (const x of A) { lo = Math.min(lo, x); hi = Math.max(hi, x); if (x && x < 255) { lo2 = Math.min(lo2, x); hi2 = Math.max(hi2, x); } else ends = true; }
    const fit = (a, b) => {
      const t = [a, b]; for (let i = 1; i < (a > b ? 7 : 5); i++) t.push(a > b ? ((7 - i) * a + i * b) / 7 : ((5 - i) * a + i * b) / 5); if (a <= b) t.push(0, 255);
      let err = 0; const k = Array.from(A, x => { let low = Infinity, j = 0; t.forEach((y, n) => { const e = (x - y) * (x - y); if (e < low) { low = e; j = n; } }); err += low; return j; });
      return { a, b, k, err };
    };
    let best = fit(hi, lo);
    if (best.err && ends) { const m = hi2 >= lo2 ? fit(lo2, hi2) : fit(0, 255); if (m.err < best.err) best = m; }
    out[p] = best.a; out[p + 1] = best.b;
    for (let half = 0; half < 2; half++) { let n = 0; for (let i = 7; i >= 0; i--) n = n << 3 | best.k[half * 8 + i]; out[p + 2 + half * 3] = n; out[p + 3 + half * 3] = n >> 8; out[p + 4 + half * 3] = n >> 16; }
  }
  /* kind: 1, 3 or 5 for DXT; 0 for 32 bit */
  function encode({ w, h, rgba }, kind, bgra) {
    if (!kind) { const o = new Uint8Array(rgba); if (bgra) for (let i = 0; i < o.length; i += 4) { const x = o[i]; o[i] = o[i + 2]; o[i + 2] = x; } return o; }
    const step = kind === 1 ? 8 : 16, out = new Uint8Array((w + 3 >> 2) * (h + 3 >> 2) * step), A = new Uint8Array(16);
    let p = 0;
    for (let y = 0; y < h; y += 4) for (let x = 0; x < w; x += 4, p += step) {
      let holes = false;
      for (let i = 0; i < 16; i++) {
        const o = (Math.min(h - 1, y + (i >> 2)) * w + Math.min(w - 1, x + (i & 3))) * 4;
        R[i] = rgba[o]; G[i] = rgba[o + 1]; B[i] = rgba[o + 2]; A[i] = rgba[o + 3]; use[i] = 1;
        if (kind === 1 && A[i] < 128) { use[i] = 0; holes = true; }
      }
      if (kind === 5) alpha(out, p, A);
      if (kind === 3) for (let i = 0; i < 8; i++) out[p + i] = Math.round(A[i * 2] / 17) | Math.round(A[i * 2 + 1] / 17) << 4;
      color(out, p + step - 8, holes);
    }
    return out;
  }
  function dds(im, { dxt, levels, bgra }) {
    const parts = [];
    for (let n = 0, m = im; n < levels; n++, m = half(m)) parts.push(encode(m, dxt, bgra));
    const head = new Uint8Array(128), v = new DataView(head.buffer), set = (at, ...x) => x.forEach((n, i) => v.setUint32(at + i * 4, n, true));
    set(0, 0x20534444, 124, 0x1007 | (levels > 1 ? 0x20000 : 0) | (dxt ? 0x80000 : 8), im.h, im.w, dxt ? parts[0].length : im.w * 4, 0, levels);
    if (dxt) set(76, 32, 4, 0x30545844 + dxt * 0x1000000); else set(76, 32, 0x41, 0, 32, bgra ? 0xFF0000 : 0xFF, 0xFF00, bgra ? 0xFF : 0xFF0000, 0xFF000000);
    set(108, levels > 1 ? 0x401008 : 0x1000);
    return join([head, ...parts]);
  }
  function join(parts) { const o = new Uint8Array(parts.reduce((n, x) => n + x.length, 0)); let at = 0; for (const x of parts) { o.set(x, at); at += x.length; } return o; }
  function cut(im, x, y, w, h) { const o = new Uint8ClampedArray(w * h * 4); for (let j = 0; j < h; j++) o.set(im.rgba.subarray(((y + j) * im.w + x) * 4, ((y + j) * im.w + x + w) * 4), j * w * 4); return { w, h, rgba: o }; }
  /* put a picture on a black opaque background of another size, at the top left */
  function onBlack(im, w, h) { const o = new Uint8ClampedArray(w * h * 4); for (let i = 3; i < o.length; i += 4) o[i] = 255; for (let y = 0; y < im.h; y++) for (let x = 0; x < im.w; x++) { const s = (y * im.w + x) * 4, d = (y * w + x) * 4, a = im.rgba[s + 3] / 255; for (let c = 0; c < 3; c++) o[d + c] = im.rgba[s + c] * a; } return { w, h, rgba: o }; }
  /* 1280 x 720 picture -> the 15 tiles (DXT1) and the icon (DXT5) of a game wallpaper */
  function wallpaper(im) {
    const full = onBlack(resize(im, 1280, 720, true), 1280, 768), tiles = [];
    for (let i = 0; i < 15; i++) tiles.push(encode(cut(full, i % 5 * 256, Math.floor(i / 5) * 256, 256, 256), 1));
    return { full, tiles: join(tiles), icon: encode(onBlack(resize(im, 456, 256, true), 512, 256), 5) };
  }
  const base64 = b => new Promise(done => { const f = new FileReader(); f.onload = () => done(f.result.slice(f.result.indexOf(",") + 1)); f.readAsDataURL(new Blob([b])); });
  return { read, png, apng, resize, dds, encode, wallpaper, base64 };
})();
