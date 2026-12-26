"use strict";
/* Moving pictures: GIF, with its own encoder, and PNG in motion (APNG). Frames arrive one by one, so long motions fit in memory. */
const Anim = (() => {
  /* 255 colors that stand for all the pixels of the samples: the box with more to split is cut in two each time */
  function palette(samples) {
    const n = new Uint32Array(32768), sum = [new Float64Array(32768), new Float64Array(32768), new Float64Array(32768)];
    for (const { rgba: d } of samples) for (let i = 0; i < d.length; i += 4) { if (d[i + 3] < 128) continue; const k = d[i] >> 3 << 10 | d[i + 1] >> 3 << 5 | d[i + 2] >> 3; n[k]++; for (let c = 0; c < 3; c++) sum[c][k] += d[i + c]; }
    const used = []; n.forEach((v, k) => v && used.push(k));
    const part = (k, c) => k >> 10 - c * 5 & 31;
    const box = list => { let best = 0, wide = -1, count = 0; for (let c = 0; c < 3; c++) { let a = 31, b = 0; for (const k of list) { const v = part(k, c); if (v < a) a = v; if (v > b) b = v; } if (b - a > wide) { wide = b - a; best = c; } } for (const k of list) count += n[k]; return { list, axis: best, wide, score: wide * Math.sqrt(count) }; };
    const boxes = used.length ? [box(used)] : [];
    while (boxes.length < 255) {
      let at = -1; boxes.forEach((b, i) => { if (b.wide > 0 && (at < 0 || b.score > boxes[at].score)) at = i; });
      if (at < 0) break;
      const { list, axis } = boxes[at]; list.sort((a, b) => part(a, axis) - part(b, axis));
      let half = list.reduce((s, k) => s + n[k], 0) / 2, cut = 0; while (cut < list.length - 1 && half > 0) half -= n[list[cut++]];
      cut = Math.max(1, Math.min(list.length - 1, cut)); boxes.splice(at, 1, box(list.slice(0, cut)), box(list.slice(cut)));
    }
    const out = new Uint8Array(768);
    boxes.forEach((b, i) => { const t = b.list.reduce((s, k) => s + n[k], 0); for (let c = 0; c < 3; c++) out[i * 3 + c] = Math.round(b.list.reduce((s, k) => s + sum[c][k], 0) / t); });
    return { colors: out, count: Math.max(1, boxes.length) };
  }

  function lzw(index, out) {
    const block = []; let bits = 0, held = 0, size = 9, next = 258, dict = new Map();
    const byte = b => { block.push(b); if (block.length === 255) flush(); }, flush = () => { if (block.length) { out.push(new Uint8Array([block.length, ...block])); block.length = 0; } };
    const put = code => { held |= code << bits; bits += size; while (bits >= 8) { byte(held & 255); held >>>= 8; bits -= 8; } };
    out.push(new Uint8Array([8])); put(256);
    let now = index[0];
    for (let i = 1; i < index.length; i++) {
      const key = now << 8 | index[i], hit = dict.get(key);
      if (hit !== undefined) { now = hit; continue; }
      put(now);
      if (next === 4096) { put(256); dict = new Map(); size = 9; next = 258; } else { if (next === 1 << size) size++; dict.set(key, next++); }
      now = index[i];
    }
    put(now); put(257); if (bits) byte(held & 255); flush(); out.push(new Uint8Array([0]));
  }

  /* ms per frame; samples: some frames, to choose the colors. Number 255 is the transparent one */
  function gif({ w, h, ms, samples }) {
    const { colors, count } = palette(samples), near = new Int16Array(262144).fill(-1), out = [], u16 = v => [v & 255, v >> 8];
    const MIX = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5].map(v => (v - 7.5) * .55);        // a fine grain instead of bands
    out.push(new TextEncoder().encode("GIF89a"), new Uint8Array([...u16(w), ...u16(h), 0xF7, 255, 0]), colors, new Uint8Array([0x21, 0xFF, 11, ...new TextEncoder().encode("NETSCAPE2.0"), 3, 1, 0, 0, 0]));
    const find = (r, g, b) => { const k = r >> 2 << 12 | g >> 2 << 6 | b >> 2; if (near[k] >= 0) return near[k]; let best = 0, far = 1e9; for (let i = 0; i < count; i++) { const x = colors[i * 3] - r, y = colors[i * 3 + 1] - g, z = colors[i * 3 + 2] - b, d = 3 * x * x + 6 * y * y + z * z; if (d < far) { far = d; best = i; } } return near[k] = best; };
    const hold = v => v < 0 ? 0 : v > 255 ? 255 : v;
    let before = null;
    return {
      add({ rgba: d }) {
        const index = new Uint8Array(w * h); let clear = false;
        for (let y = 0, p = 0; y < h; y++) for (let x = 0; x < w; x++, p++) {
          const i = p * 4; if (d[i + 3] < 128) { index[p] = 255; clear = true; continue; }
          const m = MIX[(y & 3) << 2 | x & 3]; index[p] = find(hold(d[i] + m), hold(d[i + 1] + m), hold(d[i + 2] + m));
        }
        let send = index; if (before && !clear) { send = index.slice(); for (let p = 0; p < send.length; p++) if (send[p] === before[p]) send[p] = 255; }       // only what changes
        before = clear ? null : index;
        out.push(new Uint8Array([0x21, 0xF9, 4, (clear ? 2 : 1) << 2 | 1, ...u16(Math.max(2, Math.round(ms / 10))), 255, 0, 0x2C, 0, 0, 0, 0, ...u16(w), ...u16(h), 0])); lzw(send, out);
      },
      async end() { out.push(new Uint8Array([0x3B])); return new Uint8Array(await new Blob(out).arrayBuffer()); }
    };
  }
  return { gif };
})();
