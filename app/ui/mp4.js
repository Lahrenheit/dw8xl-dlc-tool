"use strict";
/* MP4 videos frame by frame, as long as it takes: the browser packs each picture (H.264) and here they are put in the file.
   Nothing is recorded in real time, so a slow computer gives the same video. */
const Mp4 = (() => {
  const KINDS = ["avc1.640033", "avc1.640028", "avc1.4d0028", "avc1.42e033", "avc1.42e028", "avc1.42e01f"];
  const u32 = v => [v >>> 24 & 255, v >>> 16 & 255, v >>> 8 & 255, v & 255], u16 = v => [v >>> 8 & 255, v & 255], text = t => [...t].map(c => c.charCodeAt(0)), zero = n => new Array(n).fill(0);
  function box(name, ...parts) {
    const all = parts.map(p => p instanceof Uint8Array ? p : new Uint8Array(p)), size = 8 + all.reduce((s, p) => s + p.length, 0), out = new Uint8Array(size); out.set([...u32(size), ...text(name)]); let at = 8; for (const p of all) { out.set(p, at); at += p.length; } return out;
  }
  const list = (v, one) => { const out = new Uint8Array(v.length * 4 * (one || 1)); const d = new DataView(out.buffer); v.flat().forEach((n, i) => d.setInt32(i * 4, n)); return out; };
  function file({ w, h, fps, sizes, keys, shift, info }) {
    const n = sizes.length, ONE = 1000, long = n * ONE, scale = fps * ONE, MATRIX = [...u32(0x10000), ...zero(12), ...u32(0x10000), ...zero(12), ...u32(0x40000000)], late = shift.some(v => v);
    const stbl = at => box("stbl",
      box("stsd", zero(4), u32(1), box("avc1", zero(6), u16(1), zero(16), u16(w), u16(h), u32(0x480000), u32(0x480000), zero(4), u16(1), zero(32), u16(24), [255, 255], box("avcC", info), box("colr", text("nclx"), u16(1), u16(1), u16(1), [0]))),
      box("stts", zero(4), u32(1), u32(n), u32(ONE)), ...(late ? [box("ctts", zero(4), u32(n), list(shift.map(v => [1, v]), 2))] : []),
      box("stss", zero(4), u32(keys.length), list(keys)), box("stsc", zero(4), u32(1), u32(1), u32(n), u32(1)), box("stsz", zero(8), u32(n), list(sizes)), box("stco", zero(4), u32(1), u32(at)));
    const moov = at => box("moov", box("mvhd", zero(12), u32(scale), u32(long), u32(0x10000), [1, 0], zero(10), MATRIX, zero(24), u32(2)),
      box("trak", box("tkhd", [0, 0, 0, 3], zero(8), u32(1), zero(4), u32(long), zero(8), zero(8), MATRIX, u16(w), u16(0), u16(h), u16(0)),
        ...(late ? [box("edts", box("elst", zero(4), u32(1), u32(long), u32(shift[0]), u32(0x10000)))] : []),
        box("mdia", box("mdhd", zero(12), u32(scale), u32(long), u16(0x55C4), u16(0)), box("hdlr", zero(8), text("vide"), zero(12), text("Video"), [0]),
          box("minf", box("vmhd", [0, 0, 0, 1], zero(8)), box("dinf", box("dref", zero(4), u32(1), box("url ", [0, 0, 0, 1]))), stbl(at)))));
    const kind = box("ftyp", text("isom"), u32(512), text("isomiso2avc1mp41")), data = sizes.reduce((a, b) => a + b, 0), head = moov(0).length;
    return [kind, moov(kind.length + head + 8), new Uint8Array([...u32(data + 8), ...text("mdat")])];
  }
  /* what this browser can do for that size, or null */
  async function able(w, h, fps, bitrate) {
    if (!window.VideoEncoder || !window.VideoFrame) return null;
    for (const codec of KINDS) { const o = { codec, width: w, height: h, framerate: fps, bitrate, avc: { format: "avc" }, latencyMode: "quality" }; try { if ((await VideoEncoder.isConfigSupported(o)).supported) return o; } catch { /* the next one */ } }
    return null;
  }
  /* o: the answer of able(). add(picture) one by one, then end() gives the bytes */
  function make(o, fps) {
    const parts = [], sizes = [], keys = [], times = []; let info = null, wrong = null, n = 0; const step = 1e6 / fps;
    const enc = new VideoEncoder({ error: e => wrong = e, output: (c, meta) => { const b = new Uint8Array(c.byteLength); c.copyTo(b); parts.push(b); sizes.push(b.length); times.push(Math.round(c.timestamp / step)); if (c.type === "key") keys.push(sizes.length); if (meta && meta.decoderConfig && meta.decoderConfig.description) { const d = meta.decoderConfig.description; info = d instanceof ArrayBuffer ? new Uint8Array(d.slice(0)) : new Uint8Array(d.buffer, d.byteOffset, d.byteLength).slice(); } } });
    enc.configure(o);
    return {
      async add(picture) {
        if (wrong) throw wrong;
        const f = new VideoFrame(picture, { timestamp: Math.round(n * step), duration: Math.round(step) }); enc.encode(f, { keyFrame: n % (fps * 2) === 0 }); f.close(); n++;
        while (enc.encodeQueueSize > 4 && !wrong) await new Promise(r => setTimeout(r, 2));
      },
      async end() {
        await enc.flush(); enc.close(); if (wrong) throw wrong; if (!info || !sizes.length) throw new Error("The video could not be made. Try GIF.");
        const low = Math.max(0, ...times.map((t, i) => i - t)), shift = times.map((t, i) => (t - i + low) * 1000);
        return new Uint8Array(await new Blob([...file({ w: o.width, h: o.height, fps, sizes, keys, shift, info }), ...parts]).arrayBuffer());
      },
      stop() { try { enc.close(); } catch { /* it was closed */ } }
    };
  }
  return { able, make };
})();
