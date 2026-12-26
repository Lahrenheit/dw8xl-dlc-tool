"use strict";
/* Choosing by looking: costumes and weapons with a small picture. Each picture is made once and kept in the folder "thumbs" */

const Thumbs = {
  seen: new Map(), queue: [], view: null, busy: false,
  /* a canvas that paints itself when it comes into sight. ref: the model; long: a weapon, which is seen from its flat side */
  canvas(ref, long) {
    const cv = h("canvas", { width: long ? 176 : 150, height: long ? 132 : 200, "aria-hidden": "true" }); cv.ref = ref; cv.long = !!long;
    this.eye ||= new IntersectionObserver(all => { for (const e of all) if (e.isIntersecting) { this.eye.unobserve(e.target); this.queue.push(e.target); this.work(); } }, { rootMargin: "150px" });
    this.eye.observe(cv); return cv;
  },
  async work() {
    if (this.busy) return; this.busy = true;
    try { for (let cv; (cv = this.queue.shift());) if (cv.isConnected) { try { this.paint(cv, await this.get(cv.ref, cv.long, cv.width, cv.height)); } catch { cv.classList.add("none"); } await new Promise(r => setTimeout(r)); } } finally { this.busy = false; }
  },
  paint(cv, im) { cv.getContext("2d").drawImage(im, 0, 0); cv.dataset.done = "1"; },
  async get(ref, long, w, h_) {
    const key = JSON.stringify(ref); let im = this.seen.get(key); if (im) return im;
    const kept = await call("thumb", { ref }, true);
    if (kept.byteLength > 20) im = await createImageBitmap(new Blob([kept])).catch(() => null);
    if (!im) {
      im = this.make(await call("preview", { ref }, true), long, w, h_);
      const b = await im.convertToBlob({ type: "image/webp", quality: .86 }); await call("thumb_keep", { ref, data: await Img.base64(new Uint8Array(await b.arrayBuffer())) }).catch(() => {});
    }
    this.seen.set(key, im); return im;
  },
  make(buf, long, w, h_) {
    const v = this.view ||= (() => { const v = makeViewer(h("canvas", { width: 8, height: 8 })); Object.assign(v.look, { aa: 4, aniso: 4 }); v.lit.on = true; v.lit.list = lightSet("studio"); v.lit.ambient = .55; return v; })();
    v.load(buf); if (v.has) v.pose("stand"); v.angle(long ? [0, 1.5] : [.35, .06]);
    const p = v.photo({ size: Math.max(w, h_) * 1.6, frame: "whole", color: null }); if (!p) throw new Error("empty");
    const from = new OffscreenCanvas(p.w, p.h), to = new OffscreenCanvas(w, h_), x = to.getContext("2d"); from.getContext("2d").putImageData(new ImageData(p.rgba, p.w, p.h), 0, 0);
    // long weapons lie across the picture, from corner to corner
    const tilt = long && p.w > p.h * 1.6 ? -Math.atan(h_ / w) : 0, c = Math.cos(tilt), s = Math.abs(Math.sin(tilt)), k = Math.min((w - 6) / (p.w * c + p.h * s), (h_ - 6) / (p.w * s + p.h * c));
    x.imageSmoothingQuality = "high"; x.translate(w / 2, h_ / 2); x.rotate(tilt); x.drawImage(from, -p.w * k / 2, -p.h * k / 2, p.w * k, p.h * k);
    return to;
  }
};
/* cards to choose from. cards: [{ ref, long, title, small, on, pick }] */
const thumbGrid = (box, note, cards, what) => fillRows(box, note, cards, x => h("button", { type: "button", class: x.on ? "on" : "", onclick: x.pick }, x.ref ? Thumbs.canvas(x.ref, x.long) : null, h("strong", {}, raw(x.title)), x.small && h("span", { class: "dim" }, raw(x.small))), what);

/* the list of costumes to choose from ---------------------------------------- */
async function chooseCostume(title, who) {
  if (!S.chars.length) S.chars = await call("characters");
  const { items, notes } = await call("wardrobe"), f = Scene.filter ||= { text: "", who: "", from: "" }; if (who != null) f.who = who;
  return dialog(c => {
    const box = h("div", { class: "picks" }), note = h("p", { class: "dim", "aria-live": "polite" }), named = x => x.name || (x.number ? `Costume ${x.number}` : "Costume");
    const name = x => x.who == null ? tl("Animal") : tl(S.chars[x.who].name), said = x => x.name ? (x.who == null ? tl(x.name) : x.name) : tl(named(x)), asList = () => !!S.settings.pick_list;
    const fill = () => {
      const rows = items.filter(x => (f.who === "" || x.who === +f.who) && (f.from === "" || (f.from === "dlc") === !!x.control) && has(`${name(x)} ${said(x)} ${x.number ?? ""}`, f.text)), count = r => r.length ? `${r.length} of ${plural(items.length, "costume")}.` : "Nothing matches these filters.";
      if (!asList()) { box.className = "picks people"; return thumbGrid(box, note, rows.map(x => ({ ref: x.ref, title: name(x), small: `${said(x)}${x.number != null ? ` (${x.number})` : ""}`, pick: () => c(x) })), count); }
      const body = h("tbody"); box.className = "files wide"; box.replaceChildren(h("table", {}, h("thead", {}, h("tr", {}, ["Character", "Costume", "N.", "Source"].map(t => h("th", {}, t)))), body));
      fillRows(body, note, rows, x => h("tr", { tabindex: "0", onclick: () => c(x), onkeydown: e => { if (e.key === "Enter") c(x); } }, h("td", {}, raw(name(x))), h("td", {}, raw(said(x))), h("td", { class: "num" }, x.number ?? ""), h("td", { class: "dim" }, x.control ? raw(x.control) : "Game")), count);
    };
    const how = h("div", { class: "parts", role: "group", "aria-label": "How to see them" }, [[false, "Pictures"], [true, "List"]].map(([v, t]) => h("button", { type: "button", "aria-pressed": v === asList(), onclick: e => { remember({ pick_list: v }); for (const b of e.target.parentElement.children) b.setAttribute("aria-pressed", b === e.target); fill(); } }, t)));
    setTimeout(fill);
    return h("div", { class: "wardrobe" }, h("h2", {}, title), h("div", { class: "bar filter" }, filterText("Character or costume", f, "text", fill), filterList("Character", f, "who", [["", "All characters"], ...S.chars.map((x, i) => [i, x.name])], fill), filterList("Where from", f, "from", [["", "DLC and game"], ["dlc", "Only DLC"], ["game", "Only the game"]], fill), how), note,
      ...notes.map(n => h("p", { class: "warn" }, n)), box, h("div", { class: "foot" }, btn("Cancel", () => c()), btn("From a file…", () => c("file"))));
  });
}

/* weapons ----------------------------------------------------------------------
   A weapon is known by a text: the path of its file, or "game:right:left:type" with the numbers of its models in the game.
   Each type is the one of a character, in the same order, and its motions are the ones of that character */
const armOfGame = p => /^game:(\d*):(\d*):(\d*)$/.exec(p || "");
const armUser = p => { const m = armOfGame(p); return m && m[3] ? +m[3] : null; };
/* how it is held by those who use it, or null */
async function armStance(path) {
  const who = armUser(path); if (who == null) return null;
  try { return await call("motion", { kind: "weapon", who, n: findMotion(await call("motions", { kind: "weapon", who }), { n: 0, id: 0 }).n }, true); } catch { return null; }
}
async function armModels(path) {
  const m = armOfGame(path); if (!m) { const b = await call("preview", { ref: { path } }, true); return [b, b]; }
  const [r, l] = await Promise.all([m[1], m[2] !== m[1] && m[2]].map(n => n ? call("preview", { ref: { game: +n } }, true) : null)); return [r || l, l || r];
}
const armHand = path => { const m = armOfGame(path); return !m ? "right" : m[1] && m[2] ? "both" : m[2] ? "left" : "right"; };
/* gives { path, name, hand }, "file" or nothing */
async function chooseArm(now, who) {
  if (who != null && !S.chars.length) S.chars = await call("characters");
  const f = S.armFilter ||= { text: "", type: "" }, items = []; let wrong = "";
  if (S.settings.game) {
    try { for (const w of await call("weapons")) items.push({ path: w.path, name: w.name, small: w.file, ref: { path: w.path }, type: "dlc" }); } catch { /* the ones of the game are still there */ }
    try { for (const w of await call("game_arms")) items.push({ path: `game:${w.right ?? ""}:${w.left ?? ""}:${w.who}`, name: w.name || tl(w.type), small: tl(w.type), ref: { game: w.right ?? w.left }, type: w.type, who: w.who }); } catch (e) { wrong = e.message; }
  }
  const types = [...new Set(items.map(x => x.type))].filter(t => t !== "dlc"), mine = who != null && items.some(x => x.who === who); if (f.type === "mine" && !mine) f.type = "";
  const x = await dialog(c => {
    const box = h("div", { class: "picks" }), note = h("p", { class: "dim", "aria-live": "polite" });
    const fill = () => thumbGrid(box, note, items.filter(x => (f.type === "" || (f.type === "game" ? x.type !== "dlc" : f.type === "mine" ? x.who === who : x.type === f.type)) && has(`${x.name} ${x.small}`, f.text)).map(x => ({ ref: x.ref, long: true, title: x.name, small: x.small, on: x.path === now, pick: () => c(x) })), r => r.length ? `${r.length} of ${plural(items.length, "weapon")}.` : "Nothing matches these filters.");
    setTimeout(fill);
    return h("div", { class: "wardrobe" }, h("h2", {}, "Choose a weapon"), h("div", { class: "bar filter" }, filterText("Name of the weapon", f, "text", fill), filterList("Type of weapon", f, "type", [["", "All types"], ...(mine ? [["mine", `The ones of ${S.chars[who].name}`]] : []), ["dlc", "Only DLC"], ["game", "Only the game"], ...types.map(t => [t, t])], fill)), note,
      wrong && h("p", { class: "warn" }, wrong), box, h("div", { class: "foot" }, now && btn("No weapon", () => c("none")), btn("Cancel", () => c()), btn("From a file…", () => c("file"))));
  });
  if (!x) return null; if (x === "none") return { path: "", name: "", hand: "right" };
  if (x !== "file") return { path: x.path, name: x.name, hand: armHand(x.path) };
  const p = await pick({ title: "Model of the weapon", key: "arm", exts: ".bin .data" }); return p ? { path: p, name: p.split(/[\\/]/).pop(), hand: "right" } : null;
}

/* the error report ---------------------------------------------------------------- */
const aboutWindow = () => {
  let card = ""; try { const g = document.createElement("canvas").getContext("webgl2"), e = g && g.getExtension("WEBGL_debug_renderer_info"); card = g ? g.getParameter(e ? e.UNMASKED_RENDERER_WEBGL : g.RENDERER) : "WebGL 2 is not there"; g?.getExtension("WEBGL_lose_context")?.loseContext(); } catch { /* it is only one line */ }
  return { Browser: navigator.userAgent, Graphics: card, Window: `${innerWidth} x ${innerHeight}, ${Lang.id}`, Tab: S.tab, messages: S.said || [] };
};
async function reportDialog() {
  const about = aboutWindow(), parts = await call("report", { window: about }), show = t => [t["report.txt"], t["settings.txt"], t["errors.txt"]].join("\n----------------------------------------\n\n");
  const v = await dialog(c => {
    const note = h("textarea", { rows: 4, maxlength: 4000, "aria-label": "What happened", placeholder: tl("What you were doing and what you expected") }), see = h("pre", { class: "report", tabindex: "0" }, raw(show(parts)));
    return h("div", { class: "wardrobe" }, h("h2", {}, "Error report"), h("p", {}, "It saves a ZIP to send to whoever fixes the program. Nothing is sent by itself."),
      field("What happened", note), h("p", { class: "dim" }, "This is all that goes inside. Your user name, the name of your computer and your folders are left out:"), see,
      h("div", { class: "foot" }, btn("Cancel", () => c()), btn("Save report", () => c({ note: note.value }), "main")));
  });
  if (!v) return;
  const path = await pick({ title: "Save the report as", mode: "save", exts: ".zip", key: "report", name: `DLC Tool ${tl("report")} ${new Date().toISOString().slice(0, 10)}.zip` }); if (!path) return;
  const r = await call("report", { note: v.note, window: about, path }); toast(`Report saved: ${r.path.split(/[\\/]/).pop()} (${size(r.size)})`);
}
$("#report").onclick = () => run(reportDialog);
