"use strict";
const token = new URLSearchParams(location.search).get("t");
const $ = s => document.querySelector(s);

/* language ---------------------------------------------------------------
   The texts are written in English. h() and tl() change them with the table in lang.js; raw() is for
   names that belong to the user or to the game, which are never translated. */
const LANGUAGES = [["en", "English"], ["es", "Español"], ["zh-TW", "繁體中文"], ["zh-CN", "简体中文"], ["ja", "日本語"]];
const Lang = { id: "en", exact: new Map(), patterns: [], units: new Map(), seen: new Map(), missing: new Set() };
function setLanguage(id) {
  const col = LANGUAGES.findIndex(l => l[0] === id);
  Object.assign(Lang, { id: col < 0 ? "en" : id, exact: new Map(), patterns: [], units: new Map(), seen: new Map(), missing: new Set() });
  document.documentElement.lang = Lang.id;
  if (col > 0) {
    for (const r of TEXTS) {
      if (!r[0].includes("{")) { Lang.exact.set(r[0], r[col]); continue; }
      const order = [], src = r[0].replace(/[.*+?^$()|[\]\\]/g, "\\$&").replace(/\{(\d)\}/g, (_, n) => { order.push(n); return "([\\s\\S]+?)"; })
        .replace(/^\(\[\\s\\S\]\+\?\)(?= (textures|records|data files|items|of \())/, "(\\d[\\d.,]*)");     // a count, not a sentence
      Lang.patterns.push({ re: new RegExp("^" + src + "$"), order, out: r[col], size: r[0].replace(/\{\d\}/g, "").length });
    }
    Lang.patterns.sort((a, b) => b.size - a.size);
    UNITS.forEach(u => Lang.units.set(u[0], u[col]));
    if (id !== "es") NAMES.forEach(n => Lang.exact.set(n[0], n[col - 1]));
  }
  document.querySelectorAll("[data-en],#viewbar button,#motionbar [title],#motionbar [aria-label],header [title],#side,#nav").forEach(e => {
    const d = e.dataset;
    if (d.en === undefined) { d.en = e.children.length || e.id === "game" ? "" : e.textContent.trim(); d.tip = e.title || ""; d.aria = e.getAttribute("aria-label") || ""; }
    if (d.en) e.textContent = tl(d.en);
    if (d.tip) e.title = tl(d.tip);
    if (d.aria) e.setAttribute("aria-label", tl(d.aria));
  });
}
function tl(t) {
  if (Lang.id === "en" || typeof t !== "string" || !/[A-Za-z]{2}/.test(t)) return t;
  let out = Lang.seen.get(t);
  if (out === undefined) {
    const [, a, mid, b] = /^(\s*)([\s\S]*?)(\s*)$/.exec(t), said = translate(mid);
    out = a + said + b;
    if (said === mid) Lang.missing.add(mid);
    if (Lang.seen.size > 6000) Lang.seen.clear();
    Lang.seen.set(t, out);
  }
  return out;
}
function translate(s) {
  if (Lang.exact.has(s)) return Lang.exact.get(s);
  const u = /^(\d[\d.,]*) ([a-z ]+?)(\.?)$/.exec(s), unit = u && (Lang.units.get(u[2]) || Lang.units.get(u[2].replace(/s$/, "")));
  if (unit) return (Array.isArray(unit) ? `${u[1]} ${unit[u[1] === "1" ? 0 : 1]}` : unit.replace("{n}", u[1])) + (u[3] && (Lang.id === "es" ? "." : "。"));
  for (const p of Lang.patterns) {
    const m = p.re.exec(s);
    if (m) return p.out.replace(/\{(\d)\}/g, (_, n) => part(m[1 + p.order.indexOf(n)]));
  }
  const at = s.indexOf(": "), rest = at > 0 && s.slice(at + 2), said = rest && translate(rest);      // "file.dds: what happened"
  return rest && said !== rest ? s.slice(0, at + 2) + said : s;
}
/* what goes inside a sentence: another sentence, or a list such as "costume Lu Bu, 48 (Name); music (Name)" */
function part(s) {
  if (s.includes(" (official DLC)")) return s.replace(/\d+ \(official DLC\)/g, translate);
  const out = translate(s);
  if (Lang.id === "es" && /^(Inglés|Japonés|Chino|Francés|Alemán)$/.test(out)) return out.toLowerCase();
  if (out !== s || !/^(costume|music|weapon|animal|wallpaper|equipment|coat color)\b/.test(s)) return out;
  return s.split("; ").map(x => x.replace(/^(costume|music|weapon|animal|wallpaper|equipment|coat color)( [A-Z][A-Za-z ]+?)?(?=,| \(|…|$)/, (_, k, who) => tl(k) + (who ? " " + tl(who.trim()) : ""))).join("; ");
}
const raw = t => document.createTextNode(t);

/* helpers ---------------------------------------------------------------- */
const TOLD = ["title", "placeholder", "aria-label"];
function h(tag, props, ...kids) {
  const e = document.createElement(tag);
  for (let [k, v] of Object.entries(props || {})) {
    if (v == null || v === false) continue;
    if (TOLD.includes(k)) v = tl(v);
    if (k.startsWith("on")) e.addEventListener(k.slice(2), v);
    else if (k === "class" || k === "for" || k.includes("-") || k === "role") e.setAttribute(k, v);
    else e[k] = v;
  }
  e.append(...kids.flat(9).filter(x => x != null && x !== false).map(tl));
  return e;
}
const btn = (text, onclick, cls = "", props = {}) => h("button", { class: "btn " + cls, type: "button", onclick, ...props }, text);
function toast(text, err) {
  if (err) { (S.said ||= []).push(`${new Date().toLocaleTimeString("en-GB")}  ${text}`); if (S.said.length > 60) S.said.shift(); }          // for the error report
  const m = h("div", { class: "msg" + (err ? " err" : "") }, text);
  const box = $("#toast");
  box.append(m);
  if (box.showPopover) { try { box.hidePopover(); } catch { /* it was closed */ } box.showPopover(); }     // above an open dialog
  setTimeout(() => m.remove(), err ? 11000 : 4500);
}
async function call(name, args = {}, raw) {
  let r;
  try {
    r = await fetch("/api/" + name, { method: "POST", headers: { "X-Token": token }, body: JSON.stringify(args) });
  } catch { throw new Error("DW8XL DLC Tool was closed. Start it again from its launcher."); }
  if (!r.ok) throw new Error((await r.json().catch(() => ({}))).error || "The command failed");
  return raw ? r.arrayBuffer() : r.json();
}
/* run a task with its button disabled and show errors */
async function run(task, button) {
  if (button) button.disabled = true;
  document.body.style.cursor = "progress";
  try { return await task(); } catch (e) { toast(e.message, true); } finally { document.body.style.cursor = ""; if (button) button.disabled = false; }
}
const put = (e, ...kids) => e.append(...kids.flat(9).filter(x => x != null && x !== false).map(tl));
const act = f => e => run(f, e.currentTarget);
const S = { tab: "mods", settings: {}, char: 0, chars: [], costumes: null, dlc: null, ref: null,
  cf: { who: "", name: "", number: "", show: "" }, df: { name: "", char: "", number: "" }, lf: { letter: null }, sf: { on: false, letter: "", name: "", char: "", number: "", show: "" } };
const remember = o => { Object.assign(S.settings, o); return call("settings", o); };
const plural = (n, w) => `${n} ${w}${n === 1 ? "" : "s"}`;

/* dialogs ------------------------------------------------------------------ */
function dialog(fill) {
  return new Promise(done => {
    const d = $("#dlg");
    d.replaceChildren();
    let out = null;
    const close = v => { out = v; d.close(); };
    put(d, fill(close));
    d.onclose = () => { d.querySelectorAll("audio").forEach(quiet); d.replaceChildren(); done(out); };
    d.showModal();
    const t = $("#toast");
    if (t.childElementCount && t.showPopover) { t.hidePopover(); t.showPopover(); }     // messages stay above the dialog
  });
}
const ask = (title, text, yes = "Continue") => dialog(c => [h("h2", {}, title), h("p", {}, text),
  h("div", { class: "foot" }, btn("Cancel", () => c(false)), btn(yes, () => c(true), "main"))]);

/* pick a file, several files, a folder, or a name to save */
function pick({ title, exts = "", mode = "file", key = "files", name = "" }) {
  return dialog(close => {
    const path = h("input", { "aria-label": "Folder", style: "flex:1" });
    const box = h("div", { class: "files", role: "listbox" });
    const file = h("input", { "aria-label": "File name", value: name, style: "flex:1" });
    const ok = btn({ file: "Open", files: "Open", dir: "Use this folder", save: "Save" }[mode], () => finish(), "main");
    let here = "", chosen = new Set(), asked = 0, typed = false;
    const finish = () => {
      if (mode === "dir") return here && done(here);
      if (mode === "save") return here && file.value.trim() && done(here.replace(/[\\/]$/, "") + (here.includes("\\") ? "\\" : "/") + file.value.trim());
      if (chosen.size) done(mode === "files" ? [...chosen] : [...chosen][0]);
    };
    const done = v => { remember({ ["last_" + key]: here }); close(v); };
    const update = () => ok.disabled = mode === "dir" ? !here : mode === "save" ? !here : !chosen.size;
    async function go(p) {
      const mine = ++asked;
      typed = false;
      try {
        const r = await call("browse", { path: p, exts });
        if (mine !== asked) return;
        here = r.path; chosen.clear();
        if (!typed) path.value = here;          // do not overwrite a path being typed
        box.replaceChildren(); box.scrollTop = 0;
        if (r.parent != null) box.append(h("button", { class: "d", onclick: () => go(r.parent) }, "Up one folder"));
        r.dirs.forEach(d => box.append(h("button", { class: "d", onclick: () => go(d.path) }, d.name)));
        if (mode !== "dir") r.files.forEach(f => {
          const b = h("button", { role: "option", "aria-selected": "false", onclick: () => {
            if (mode === "save") { file.value = f.name; return; }
            if (mode === "file") { chosen.clear(); box.querySelectorAll("[aria-selected=true]").forEach(x => x.setAttribute("aria-selected", "false")); }
            const on = !chosen.has(f.path); on ? chosen.add(f.path) : chosen.delete(f.path);
            b.setAttribute("aria-selected", on); update();
          }, ondblclick: () => { if (mode === "file") { chosen = new Set([f.path]); finish(); } } }, f.name, h("span", { class: "dim" }, size(f.size)));
          box.append(b);
        });
        if (!r.dirs.length && !r.files.length) box.append(h("p", { class: "dim", style: "padding:12px" }, exts && mode !== "dir" ? `No ${exts} files here.` : "This folder is empty."));
        update();
      } catch (e) { if (p) go(""); toast(e.message, true); }
    }
    path.addEventListener("input", () => typed = true);
    path.addEventListener("keydown", e => { if (e.key === "Enter") { e.preventDefault(); go(path.value.trim().replace(/^"|"$/g, "")); } });
    go(S.settings["last_" + key] || "");
    return [h("h2", {}, title), h("div", { class: "bar" }, path, btn("Go", () => go(path.value.trim().replace(/^"|"$/g, ""))), btn("Drives", () => go(""))), box,
      mode === "save" && h("div", { class: "bar" }, h("span", {}, "File name"), file),
      h("div", { class: "foot" }, mode === "files" && btn("Select all", () => { chosen = new Set(); box.querySelectorAll("[role=option]").forEach(b => { b.setAttribute("aria-selected", "false"); b.click(); }); }), btn("Cancel", () => close(null)), ok)];
  });
}
const size = n => n > 1048576 ? (n / 1048576).toFixed(1) + " MB" : n > 1024 ? Math.round(n / 1024) + " KB" : n + " B";
function field(label, input, button) { const id = "f" + Math.random().toString(36).slice(2); input.id = id; return h("div", { class: "field" }, h("label", { for: id }, label), input, button); }
/* text box with a Browse button */
/* a name with its length: long ones damage the game's list */
const NAME = { limit: 63, safe: 39 };
const bytes = (t, letter) => [...t].reduce((n, c) => n + (letter !== "E" && c > "\x7f" ? 2 : c === "\u2026" ? 3 : 1), 0);
const nameNote = `Names: up to ${NAME.safe} letters is safe. ${NAME.limit} is the limit.`;
function nameInput(value, letter, props = {}, limit = NAME.limit) {
  const i = h(limit > NAME.limit ? "textarea" : "input", { ...props, value }), out = h("span", { class: "count" });
  const show = () => { const n = bytes(i.value, letter); out.textContent = `${n}/${limit}`; out.className = "count " + (n > limit ? "bad" : n > NAME.safe && limit === NAME.limit ? "warn" : "dim"); out.title = tl(n > limit ? "Too long: it would damage the names in the game" : n > NAME.safe ? "Longer than any name seen in real DLC files" : ""); n > limit ? i.setAttribute("aria-invalid", "true") : i.removeAttribute("aria-invalid"); };
  i.addEventListener("input", show); show();
  return [i, out, () => bytes(i.value, letter) <= limit];
}
/* filter bar: each part is [label, control]; change() runs on every key */
function filterText(label, state, key, change) { const i = h("input", { type: "search", placeholder: label, "aria-label": label, value: state[key] || "" }); i.addEventListener("input", () => { state[key] = i.value; change(); }); return i; }
function filterList(label, state, key, options, change) { const s = h("select", { "aria-label": label, onchange: () => { state[key] = s.value; change(); } }, options.map(([v, t]) => h("option", { value: v, selected: String(state[key] ?? "") === String(v) }, t))); return s; }
const has = (text, part) => !part || text.toLowerCase().includes(part.trim().toLowerCase());
const ROWS = 300;
/* long lists are drawn in part, so typing in a filter stays quick */
function fillRows(body, note, rows, draw, what) {
  const paint = n => { body.replaceChildren(...rows.slice(0, n).map(draw)); note.replaceChildren(tl(what(rows)), ...(rows.length > n ? [tl(` Showing the first ${n}. `), btn("Show all", () => paint(rows.length), "small")] : [])); };
  paint(ROWS);
}
function pathField(label, opts, value = "") {
  const i = h("input", { value });
  return [field(label, i, btn("Browse", async () => { const p = await pick(opts); if (p) { i.value = p; i.dispatchEvent(new Event("change")); } })), i];
}

/* preview -------------------------------------------------------------------- */
const quiet = a => { a.pause(); URL.revokeObjectURL(a.src); };
const audio = buf => { const a = h("audio", { controls: true, autoplay: true }); a.src = URL.createObjectURL(new Blob([buf], { type: "audio/ogg" })); return a; };
function stage(text) { $("#flat")?.querySelectorAll("audio").forEach(quiet); $("#flat")?.remove(); $("#stagemsg").textContent = tl(text || ""); $("#viewbar").hidden = !!text; if (text) $("#motionbar").hidden = true; strips(); if (text) viewMenu(false); }
/* music plays in the same panel as the models */
async function listen(ref, label) {
  const mine = S.song = {};
  S.ref = null; Viewer.clear(); $("#viewinfo").replaceChildren(); stage("Loading…");
  try {
    const buf = await call("listen", { ref }, true);
    if (S.song !== mine) return;
    stage(""); $("#viewbar").hidden = $("#motionbar").hidden = true; strips();
    $("#stage").append(h("div", { id: "flat", class: "player" }, h("strong", {}, raw(label)), audio(buf)));
  } catch (e) { if (S.song === mine) stage(e.message); }
}
async function preview(ref, label) {
  S.ref = ref; S.label = label; S.song = null;
  stopLive(); $("#viewinfo").replaceChildren();
  Viewer.clear();
  stage("Loading…");
  try {
    const buf = S.buf = await call("preview", { ref }, true);
    if (S.ref !== ref) return;
    const { info, texs } = Viewer.load(buf);
    $("#pose").hidden = $('#viewbar [data-v="arm"]').hidden = $('#viewbar [data-v="face"]').hidden = !Viewer.has; S.faceFrom = null; nameTwins();
    if (Viewer.has && gamePose()) await loadMotion(); if (S.ref !== ref) return;
    stage(!Viewer.ok ? "3D is not available: this browser has WebGL turned off." : info.meshes.length ? "" : "This file has textures but no 3D model.");
    const wall = !info.meshes.length && texs.length >= 15 && texs.slice(0, 15).every(t => t.rgba && t.w === 256 && t.h === 256);
    if (wall) {                                 // a wallpaper is 5 x 3 tiles; the last 48 lines are filling
      const c = h("canvas", { id: "flat", width: 1280, height: 720, role: "img", "aria-label": label || "Wallpaper" }), x = c.getContext("2d");
      texs.slice(0, 15).forEach((t, i) => x.putImageData(new ImageData(t.rgba, 256, 256), i % 5 * 256, Math.floor(i / 5) * 256));
      stage(""); $("#viewbar").hidden = $("#motionbar").hidden = true; strips(); $("#stage").append(c);
    }
    const facts = [info.meshes.length && `${info.triangles.toLocaleString("en")} triangles`, plural(texs.length, "texture"), info.version && "model version " + info.version].filter(Boolean).map(tl).join(", ");
    const notes = [...info.notes, info.skipped && `${plural(info.skipped, "part")} of the model could not be drawn`].filter(Boolean);
    $("#viewinfo").append(h("strong", {}, label || info.title), h("div", { class: "dim" }, `${info.title}. ${facts}.`), ...notes.map(n => h("div", { class: "warn" }, n + ".")),
      texs.length > 1 ? h("div", { class: "bar" }, btn("Export all as PNG", () => exportAll(ref, texs), "small")) : "",
      texs.length ? h("div", { class: "texs" }, texs.map((t, i) => {
        const c = h("canvas", { width: t.w, height: t.h });
        if (t.rgba) c.getContext("2d").putImageData(new ImageData(t.rgba, t.w, t.h), 0, 0);
        return h("button", { class: "tex", title: "Export or replace this texture", onclick: () => texture(ref, t, i, label) }, c, `${t.w}×${t.h} ${t.format}`);
      })) : "");
  } catch (e) { if (S.ref === ref) stage(e.message); }
}
const PICTURES = ".png .jpg .jpeg .webp .bmp", isPicture = p => /\.(png|jpe?g|webp|bmp)$/i.test(p);
const loadPicture = async path => Img.read(await call("image", { path }, true));
async function texture(ref, t, i, label) {
  const what = await dialog(c => [h("h2", {}, "Texture " + (i + 1)), h("p", {}, `${t.w} × ${t.h}, ${t.format}, ${plural(t.levels, "level")}.`), h("p", { class: "dim" }, "A PNG or JPG is converted to the format of the game. A DDS has to be in that format already."),
    h("div", { class: "foot" }, btn("Cancel", () => c()), btn("Edit live", () => c("live"), "", { disabled: !t.rgba, title: "Edit the texture in your image editor and see it on the model each time you save" }), btn("Replace", () => c("in")), btn("Export DDS", () => c("dds")), btn("Export PNG", () => c("png"), "main", { disabled: !t.rgba }))]);
  if (what === "dds" || what === "png") {
    const output = await pick({ title: "Export texture", mode: "save", key: "dds", exts: "." + what, name: `texture_${i + 1}.${what}` });
    if (output) run(async () => { if (what === "dds") await call("dds_export", { ref, file: t.file, index: t.index, output }); else await savePng(t, output); toast("Texture exported"); });
  } else if (what === "in") {
    const source = await pick({ title: "Replace texture", key: "dds", exts: ".dds " + PICTURES });
    if (source) run(async () => {
      let data = null;
      if (isPicture(source)) {
        let im = await loadPicture(source);
        if (im.w !== t.w || im.h !== t.h) { if (!await ask("Change the size", `The picture is ${im.w} × ${im.h} and the texture is ${t.w} × ${t.h}. It is stretched to fit.`)) return; im = Img.resize(im, t.w, t.h); }
        data = await Img.base64(Img.dds(im, t));
      }
      const args = { ref, file: t.file, index: t.index, source, data }, bytes = await call("dds_try", args, true);
      if (S.ref !== ref) return;
      showTry(ref, label, i, Viewer.put(i, bytes), args);
      if (isPicture(source)) watch(ref, label, t, i, source);
    });
  } else if (what === "live") liveEdit(ref, label, t, i);
}
/* the new texture is on the model, but in no file yet */
function showTry(ref, label, i, t, args) {
  const img = new ImageData(t.rgba, t.w, t.h), flat = $("canvas#flat");
  $("#viewinfo").querySelectorAll(".tex canvas")[i].getContext("2d").putImageData(img, 0, 0);
  if (flat && i < 15) flat.getContext("2d").putImageData(img, i % 5 * 256, Math.floor(i / 5) * 256);
  $("#try")?.remove();
  $("#viewinfo").prepend(h("div", { id: "try", class: "issue" }, h("span", { class: "tag warn" }, "not saved"), h("p", {}, `This is how texture ${i + 1} would look.`),
    h("span", { id: "live", class: "dim", role: "status" }), btn("Discard", () => preview(ref, label), "small"), btn("Save texture", act(async () => { stopLive(); await call("dds_import", args); toast("Texture replaced"); if ("dlc" in ref && S.tab === "dlc" && !S.sf.on) { S.dlc = await call("dlc_open", { path: S.dlc.path }); S.goto = ref.dlc; render(); } else preview(ref, label); }), "main small")));
  $("#viewinfo").scrollTop = 0;
}
async function savePng(t, path) { await call("save_png", { path: /\.png$/i.test(path) ? path : path + ".png", data: await Img.base64(await Img.png(t)) }); }
async function exportAll(ref, texs) {
  const dir = await pick({ title: "Folder for the PNG files", mode: "dir", key: "dds" });
  if (!dir) return;
  await run(async () => {
    const name = "game" in ref ? String(ref.game).padStart(4, "0") : "texture", sep = dir.includes("\\") ? "\\" : "/", good = texs.filter(t => t.rgba);
    for (const t of good) await savePng(t, `${dir.replace(/[\\/]$/, "")}${sep}${name}-${texs.indexOf(t)}.png`);
    toast(`${plural(good.length, "texture")} exported`);
  });
}
/* many pictures for one file of the game: 0008-114.png. Returns what the server needs, or null */
async function batchPictures(files, wanted) {
  const pics = files.filter(isPicture);
  if (!pics.length) return wanted == null ? { files } : { files, number: wanted };
  const parts = files.map(f => /(\d+)[-_](\d+)/.exec(f.split(/[\\/]/).pop())), odd = parts.indexOf(null);
  if (odd >= 0) throw new Error(`${files[odd].split(/[\\/]/).pop()}: the name must start with the file and texture numbers, as 0008-114`);
  if (new Set(parts.map(x => +x[1])).size > 1) throw new Error("Choose DDS files of one game file at a time");
  const { number } = wanted != null ? { number: wanted } : await call("texture_file", { number: +parts[0][1], most: Math.max(...parts.map(x => +x[2])) }), slots = await call("texture_slots", { number }), ims = new Map();
  for (const f of pics) ims.set(f, await loadPicture(f));
  const wrong = base => pics.map(f => [f, slots[+parts[files.indexOf(f)][2] - base], ims.get(f)]).find(([, t, im]) => !t || t.w !== im.w || t.h !== im.h);
  let bases = [0, 1].filter(b => !wrong(b));
  if (!bases.length) { const [f, t, im] = wrong(0), n = f.split(/[\\/]/).pop(); throw new Error(t ? `${n}: The picture is ${im.w}x${im.h} but the game texture is ${t.w}x${t.h}` : `${n}: the file has ${slots.length} textures`); }
  if (bases.length === 2) { const b = await firstNumber(); if (!b) return null; bases = [+b]; }
  const data = {};
  for (const f of pics) data[f] = await Img.base64(Img.dds(ims.get(f), slots[+parts[files.indexOf(f)][2] - bases[0]]));
  return { files, data, number, base: bases[0] };
}
async function findTextures(files) {
  toast("Looking through the game…");
  const sizes = {};
  for (const f of files.filter(isPicture)) { const im = await loadPicture(f); sizes[f] = [im.w, im.h]; }
  const found = await call("texture_find", { files, sizes });
  if (!found.length) throw new Error("No file of this game has textures of those sizes in those places. Nothing was changed");
  return dialog(c => {
    const no = h("select", {}, found.map(x => h("option", { value: x.number }, `File ${x.number}`, raw(` (${x.textures})`))));
    return [h("h2", {}, found.length === 1 ? "File found" : "More than one file fits"), field("File number", no), h("p", { class: "dim" }, "Only the sizes were compared. Check the result in the game: the original stays in the backups."),
      h("div", { class: "foot" }, btn("Cancel", () => c()), btn("Continue", () => c(+no.value), "main"))];
  });
}
const firstNumber = () => dialog(c => [h("h2", {}, "First texture number"), h("p", {}, "The files fit the game in two ways. Choose how the pack counts textures. Check the result in the game; you can bring the original back from the backups."), h("div", { class: "foot" }, btn("Cancel", () => c()), btn("Starts at 1", () => c("1")), btn("Starts at 0", () => c("0"), "main"))]);
/* poses of the characters: it always says which ones are of this program and which ones of the game */
const POSE_NAMES = { stand: "Standing" };
/* the ones made by hand, except standing, are only for those who do not have the ones of the game */
const programPoses = () => Object.keys(Viewer.poses);
async function askMotions() { S.gameMotions = !!S.settings.game && (await call("has_motions").catch(() => ({}))).ok; fillPoses(); }
function fillPoses(e = $("#pose")) {
  const now = S.settings.pose || "", one = (from, k) => h("option", { value: k, selected: k === now }, `${tl(POSE_NAMES[k] || k)} (${tl(from)})`);
  e.replaceChildren(h("option", { value: "", selected: !now }, "Arms out, as in the file"), h("optgroup", { label: tl("Poses of this program") }, programPoses().map(k => one("program", k))),
    h("optgroup", { label: tl("Poses of the game") }, Object.keys(GAME_POSES).filter(k => k !== "ride").map(k => h("option", { value: k, selected: k === now }, GAME_POSES[k]))));
  e.setAttribute("aria-label", tl("Pose")); e.title = tl("The poses of this program are made by hand: they are not those of the game. Only the preview changes, not the costume.");
}
/* The motions of the game are read from the game when they are needed. The stance is the first motion of the weapon of the character. */
/* The poses of the game: the number of the action, the same for every character */
const QUICK = { stance: 0, ease: 29, walking: 6, running: 5, block: 11, jumping: 22, cheer: 31, spread: 103, kneel: 25, charge: 978, ride: 37 };
const GAME_POSES = { stance: "Combat stance of the character", ease: "At ease", walking: "Walking, of the game", running: "Running", block: "Blocking", jumping: "Jumping", cheer: "Raising the weapon", spread: "Arms spread", kneel: "Hard landing", charge: "Charge attack", ride: "On horseback", motion: "Choose a motion…" };
/* names of the actions: [from, to, name, group] */
const ACTIONS = [
  [0, 0, "Combat stance", "Standing and moving"], [1, 4, "Starting to run", "Standing and moving"], [5, 5, "Running", "Standing and moving"], [6, 9, "Walking", "Standing and moving"], [26, 27, "Turning around", "Standing and moving"], [28, 30, "At ease", "Standing and moving"], [31, 31, "Raising the weapon", "Standing and moving"], [103, 103, "Arms spread", "Standing and moving"],
  [10, 12, "Blocking", "Blocking"], [13, 20, "Moving while blocking", "Blocking"], [97, 97, "Hit while blocking", "Blocking"],
  [21, 23, "Jumping", "Jumps"], [24, 25, "Landing", "Jumps"], [98, 99, "Recovering in the air", "Jumps"], [104, 105, "Rolling on the ground", "Jumps"],
  [33, 36, "Mounting and dismounting", "On horseback"], [37, 58, "On horseback", "On horseback"], [82, 83, "Hit on horseback", "On horseback"], [85, 85, "Hit on horseback", "On horseback"], [100, 100, "Hit on horseback", "On horseback"], [716, 779, "Attack on horseback", "On horseback"], [1068, 1097, "Attack on horseback", "On horseback"],
  [464, 651, "Attack", "Attacks"], [652, 682, "Attack while running", "Attacks"], [683, 715, "Attack in the air", "Attacks"], [780, 1067, "Charge attack", "Attacks"], [1098, 1234, "Special attack", "Attacks"], [1235, 1299, "Attack in the air", "Attacks"],
  [59, 66, "Getting up", "Hits and falls"], [67, 81, "Hit", "Hits and falls"], [84, 84, "Hit", "Hits and falls"], [101, 102, "Exhausted", "Hits and falls"],
  [1500, 1540, "Special attack", "Special attacks"], [1541, 1573, "First Musou", "Special attacks"], [1574, 1606, "Aerial Musou", "Special attacks"], [1607, 1639, "Second Musou", "Special attacks"], [1640, 1999, "Chained attack", "Special attacks"],
  [3000, 3031, "Hit", "Hits and falls"], [3032, 3035, "Falling down", "Hits and falls"], [3036, 3057, "On the ground", "Hits and falls"], [3101, 3102, "Defeated", "Hits and falls"], [3106, 3107, "Exhausted", "Hits and falls"], [3111, 3113, "Dizzy", "Hits and falls"], [3120, 3122, "Dizzy", "Hits and falls"], [3114, 3119, "Hurt", "Hits and falls"], [3153, 3175, "Falling down", "Hits and falls"],
  [3058, 3062, "Mounting and dismounting", "On horseback"], [3126, 3127, "Mounting and dismounting", "On horseback"], [3070, 3077, "Hanging", "Climbing"], [3078, 3089, "Climbing", "Climbing"]
];
/* the options of a list of motions, with their names and in groups */
function motionOptions(list, now) {
  const groups = new Map(), count = {}, seen = {}, of = x => x.id == null ? null : ACTIONS.find(a => x.id >= a[0] && x.id <= a[1]);
  list.forEach(x => { const a = of(x), k = a ? a[2] : ""; count[k] = (count[k] || 0) + 1; });
  for (const x of list) {
    const a = of(x), k = a ? a[2] : "", g = a ? a[3] : "Others"; seen[k] = (seen[k] || 0) + 1;
    const name = !a ? `Motion ${x.n + 1}` : count[k] > 1 ? `${tl(k)} ${seen[k]}` : tl(k);
    x.name = tl(name); if (!groups.has(g)) groups.set(g, []);
    groups.get(g).push(h("option", { value: x.n, selected: x.n === now }, raw(`${x.name} (${x.seconds} s)`)));
  }
  if (groups.size === 1) return [...groups.values()][0];
  return [...groups].sort((a, b) => (a[0] === "Others") - (b[0] === "Others")).map(([g, all]) => h("optgroup", { label: tl(g) }, all));
}
/* which motion of the list: the one of an action, or the nearest number */
const findMotion = (list, m) => (m.id != null && (list.find(x => x.id === m.id) || (m.id && list.find(x => x.id === 0)) || list[0])) || list.find(x => x.n >= m.n) || list[list.length - 1];
const MOTION_SETS = { weapon: "With their weapon", own: "Their own", shared: "Shared by all" };
const gamePose = () => GAME_POSES[S.settings.pose] ? S.settings.pose : "";
const SPARE = 10;                                 // Zhao Yun, for a costume whose character is not known
function motionNow() {
  const s = S.settings, mine = S.ref && (S.ref.who ?? S.ref.char), who = mine ?? s.motion_last ?? SPARE;
  if (QUICK[s.pose] != null) return { kind: "weapon", who: armUser(s.arm_path) ?? who, n: 0, id: QUICK[s.pose] };
  return { kind: MOTION_SETS[s.motion_set] ? s.motion_set : "weapon", who: s.motion_who >= 0 ? s.motion_who : (MOTION_SETS[s.motion_set] && s.motion_set !== "weapon" ? null : armUser(s.arm_path)) ?? who, n: s.motion_n || 0 };
}
const MOTIONS = {};                               // the lists already asked for
async function loadMotion(frame, quiet) {
  const m = motionNow(), stance = S.settings.pose !== "motion", mine = S.motion = {}, was = Viewer.motion;
  try {
    if (!S.chars.length) S.chars = await call("characters");
    const key = [S.settings.game, m.kind, m.kind === "shared" ? "" : m.who].join("|"), list = MOTIONS[key] ||= await call("motions", { kind: m.kind, who: m.who });
    const n = findMotion(list, m).n, buf = await call("motion", { kind: m.kind, who: m.who, n }, true);
    if (S.motion !== mine) return;
    Viewer.play(buf, frame ?? S.settings.motion_at ?? 0); if (was && was.moving) Viewer.run(true);
    $("#mwho").replaceChildren(h("option", { value: -1, selected: !(S.settings.motion_who >= 0) }, "Character of the costume"), ...S.chars.map((c, i) => h("option", { value: i, selected: i === S.settings.motion_who }, c.name)));
    $("#mset").replaceChildren(...Object.entries(MOTION_SETS).map(([k, t]) => h("option", { value: k, selected: k === m.kind }, t)));
    $("#mnum").replaceChildren(...motionOptions(list, n)); S.motionName = (list.find(x => x.n === n) || {}).name;
    document.querySelectorAll("#motionbar .bar").forEach((b, i) => b.hidden = stance && i < 2); $("#mwho").hidden = m.kind === "shared";
    $("#motionbar").hidden = false; showFrame();
  } catch (e) {
    if (S.motion !== mine) return;
    Viewer.play(null); Viewer.pose("stand"); $("#motionbar").hidden = true; if (!quiet) toast(e.message, true);      // the choice stays for the next costume
  }
}
function showFrame() {
  const m = Viewer.motion; if (!m) return;
  const at = $("#mat"); at.max = m.frames - 1; at.value = m.frame; $("#mtime").textContent = `${(m.frame / m.fps).toFixed(2)} / ${(m.frames / m.fps).toFixed(2)} s`;
  const b = $('[data-m="play"]'); b.dataset.on = m.moving ? "1" : ""; b.textContent = tl(m.moving ? "Stop" : "Play");
}
$("#gl").addEventListener("frame", showFrame);
const holdFrame = () => { if (Viewer.motion) remember({ motion_at: Viewer.motion.frame }); };
$("#mat").addEventListener("input", e => { Viewer.run(false); Viewer.seek(+e.target.value); showFrame(); });
$("#mat").addEventListener("change", holdFrame);
$("#mwho").onchange = e => { remember({ motion_who: +e.target.value, motion_at: 0 }); loadMotion(); };
$("#mset").onchange = e => { remember({ motion_set: e.target.value, motion_n: 0, motion_at: 0 }); loadMotion(); };
$("#mnum").onchange = e => { remember({ motion_n: +e.target.value, motion_at: 0 }); loadMotion(); };
$("#motionbar").addEventListener("click", e => {
  const v = e.target.dataset.m; if (!v) return;
  if (v === "play") { if (!Viewer.run(!Viewer.motion.moving)) holdFrame(); return showFrame(); }
  const s = $("#mnum"), i = s.selectedIndex + +v; if (i >= 0 && i < s.options.length) { s.selectedIndex = i; s.onchange({ target: s }); }
});
async function choosePose(v) {
  remember(GAME_POSES[v] ? { pose: v, motion_at: 0 } : { pose: v });
  if (GAME_POSES[v]) return loadMotion(0);
  S.motion = null; $("#motionbar").hidden = true; Viewer.play(null); Viewer.pose(v);
}
$("#pose").onchange = e => choosePose(e.target.value);
$("#viewbar").addEventListener("click", e => {
  const v = e.target.dataset.v;
  if (v === "lights") return toggleLights(); if (v === "look" || v === "arm" || v === "face") { S.panel = S.panel === v ? "" : v; return strips(); }
  if (v === "menu") return viewMenu($("#viewmenu").hidden);
  if (v === "photo") return photoDialog(); if (v === "film") return filmDialog(); if (v === "twin") return toggleTwin(); if (v === "reset") Viewer.reset(); else if (v) e.target.setAttribute("aria-pressed", Viewer.toggle(v));
});

/* lights and quality of the 3D view ------------------------------------------ */
const hex = c => "#" + c.map(v => Math.round(v * 255).toString(16).padStart(2, "0")).join(""), unhex = c => [1, 3, 5].map(i => parseInt(c.slice(i, i + 2), 16) / 255);
const LIGHT_SETS = {
  one: ["One light", [[[.45, .28, .6], "#ffffff", 1.2]]],
  studio: ["Studio, three lights", [[[.55, .28, .6], "#fff4e6", 1.1], [[-.55, .1, .6], "#dbe8ff", .55], [[-.35, .55, -.7], "#ffffff", 1]]],
  rim: ["From behind", [[[.5, .35, -.3], "#ffd9a8", 2.4], [[-.5, .25, -.3], "#a8c8ff", 2.4]]],
  color: ["Two colors", [[[.55, .2, .55], "#ff5a3c", 1.4], [[-.55, .2, .55], "#3c78ff", 1.4]]]
};
const lightSet = k => LIGHT_SETS[k][1].map(([at, color, power]) => ({ at: [...at], color: unhex(color), power }));
/* .strip: the rows below the view; the lamps are the round handles over it */
function strips() {
  const on = !$("#viewbar").hidden, lit = Viewer.lit;
  $("#lamps").hidden = !on || !lit.on; $("#lookbar").hidden = !on || S.panel !== "look"; $("#armbar").hidden = !on || S.panel !== "arm" || !Viewer.has; $("#facebar").hidden = !on || S.panel !== "face" || !Viewer.has; $("#lightbar").hidden = !on || !lit.on || !!S.panel;      // one at a time: the room is for the model
  $('#viewbar [data-v="lights"]').setAttribute("aria-pressed", lit.on); $('#viewbar [data-v="look"]').setAttribute("aria-pressed", S.panel === "look"); $('#viewbar [data-v="arm"]').setAttribute("aria-pressed", S.panel === "arm"); $('#viewbar [data-v="face"]').setAttribute("aria-pressed", S.panel === "face"); if (!$("#armbar").hidden) drawArm(); if (!$("#facebar").hidden) drawFaces();
  if (!$("#lightbar").hidden) drawLights(); else lamps();
  if (!$("#lookbar").hidden) drawLook();
}
function keepLights() {
  const l = Viewer.lit;
  remember({ lights: JSON.stringify({ on: l.on, held: l.held, relief: l.relief, ambient: l.ambient, shine: l.shine, list: l.list.map(x => ({ at: x.at.map(v => +v.toFixed(3)), color: hex(x.color), power: x.power })) }) });
}
function readLights() {
  try {
    const o = JSON.parse(S.settings.lights), n = (v, a, b, d) => typeof v === "number" && isFinite(v) ? Math.max(a, Math.min(b, v)) : d;
    Object.assign(Viewer.lit, { held: !!o.held });              // before the places: they are already measured that way
    Viewer.setLights({ on: !!o.on, relief: o.relief !== false, ambient: n(o.ambient, 0, 1, .35), shine: n(o.shine, 0, 1, .3),
      list: o.list.slice(0, Viewer.LIGHTS).map(l => ({ at: [0, 1, 2].map(i => n(l.at[i], -3, 3, .5)), color: unhex(/^#[0-9a-f]{6}$/i.test(l.color) ? l.color : "#ffffff"), power: n(l.power, 0, 3, 1) })) });
  } catch { /* nothing saved yet */ }
  if (!Viewer.lit.list.length) Viewer.lit.list = lightSet("one");
}
function toggleLights() { S.panel = ""; Viewer.setLights({ on: !Viewer.lit.on }); MAIN.lamp = 0; strips(); keepLights(); }
const slide = (label, value, min, max, change, done) => h("label", {}, h("span", {}, label), h("input", { type: "range", min, max, value, "aria-label": label, oninput: e => change(+e.target.value), onchange: done }));
/* at: the view that the lights belong to: { v, bar, box, keep, lamp } */
function drawLights(at = MAIN) {
  const lit = at.v.lit, list = lit.list, now = list[at.lamp = Math.max(0, Math.min(list.length - 1, at.lamp || 0))], again = o => { if (o) at.v.setLights(o); drawLights(at); at.keep(); };
  const add = () => { list.push({ at: [(list.length % 2 ? -1 : 1) * .6, .35, .5], color: [1, 1, 1], power: 1 }); at.lamp = list.length - 1; again({}); };
  at.bar.replaceChildren(...[
    h("div", { class: "bar wide" }, list.map((l, i) => h("button", { "aria-pressed": i === at.lamp, title: "Choose this light", onclick: () => { at.lamp = i; drawLights(at); } }, `Light ${i + 1}`)),
      h("button", { onclick: add, disabled: list.length >= at.v.LIGHTS }, "Add light"),
      h("select", { "aria-label": "Ready-made lights", onchange: e => { if (!e.target.value) return; at.lamp = 0; const held = lit.held; lit.held = false; lit.list = lightSet(e.target.value); if (held) at.v.setLights({ held }); again({}); } }, h("option", { value: "" }, "Ready-made lights…"), Object.entries(LIGHT_SETS).map(([k, [t]]) => h("option", { value: k }, t)))),
    now && h("div", { class: "bar wide" }, h("input", { type: "color", value: hex(now.color), "aria-label": "Color of the light", title: "Color of the light", oninput: e => { now.color = unhex(e.target.value); at.v.setLights({}); lamps(false, at); }, onchange: at.keep }),
      h("div", { style: "flex:1;min-width:150px;display:flex" }, slide("Intensity", Math.round(now.power * 100), 0, 300, v => { now.power = v / 100; at.v.setLights({}); lamps(false, at); }, at.keep)),
      h("button", { title: "Bring the light closer to you", onclick: () => { at.v.moveLight(at.lamp, 0, 0, .15); at.keep(); } }, "Closer"), h("button", { title: "Take the light away from you, behind the model", onclick: () => { at.v.moveLight(at.lamp, 0, 0, -.15); at.keep(); } }, "Farther"),
      h("button", { onclick: () => { list.splice(at.lamp, 1); again({}); } }, "Remove light")),
    slide("Ambient light", Math.round(lit.ambient * 100), 0, 100, v => at.v.setLights({ ambient: v / 100 }), at.keep),
    slide("Shine", Math.round(lit.shine * 100), 0, 100, v => at.v.setLights({ shine: v / 100 }), at.keep),
    h("label", {}, h("input", { type: "checkbox", checked: lit.relief, disabled: !at.v.limits().relief, onchange: e => again({ relief: e.target.checked }) }), " ", h("span", {}, "Relief of the textures")),
    h("label", {}, h("input", { type: "checkbox", checked: lit.held, onchange: e => again({ held: e.target.checked }) }), " ", h("span", {}, "Lights turn with the model"))
  ].filter(Boolean));
  lamps(true, at);
}
/* the round handles: drag one to move its light; the wheel over it brings it closer or takes it away */
function lamps(fresh, at = MAIN) {
  const box = at.box, list = at.v.lit.list; if (box.hidden) return;
  if (fresh || box.children.length !== list.length) box.replaceChildren(...list.map((l, i) => {
    let from = null; const move = (x, y, z) => { at.v.moveLight(i, x, y, z); }, choose = () => { if (at.lamp !== i) { at.lamp = i; const b = box.children[i]; [...box.children].forEach(x => x.classList.toggle("on", x === b)); } };
    return h("button", { type: "button", "aria-label": `Light ${i + 1}`, title: "Drag to move the light. The wheel brings it closer or takes it away.",
      onpointerdown: e => { choose(); const b = e.currentTarget.getBoundingClientRect(); from = [e.clientX - b.x - b.width / 2, e.clientY - b.y - b.height / 2]; e.currentTarget.setPointerCapture(e.pointerId); },
      onpointermove: e => { if (!from) return; const a = box.getBoundingClientRect(), s = at.v.spots()[i]; move(e.clientX - from[0] - a.x - s.x, e.clientY - from[1] - a.y - s.y); },
      onpointerup: () => { from = null; drawLights(at); at.keep(); }, onpointercancel: () => from = null,
      onwheel: e => { e.preventDefault(); choose(); move(0, 0, e.deltaY < 0 ? .06 : -.06); clearTimeout(at.timer); at.timer = setTimeout(at.keep, 400); },
      onkeydown: e => { const d = { ArrowLeft: [-12, 0], ArrowRight: [12, 0], ArrowUp: [0, -12], ArrowDown: [0, 12] }[e.key]; if (d) { e.preventDefault(); choose(); move(...d); at.keep(); } } }, String(i + 1));
  }));
  const r = box.getBoundingClientRect(); if (!r.width) return;
  at.v.spots().forEach((s, i) => {
    const b = box.children[i], l = list[i]; if (!b) return;
    b.style.left = Math.max(17, Math.min(r.width - 17, s.x)) + "px"; b.style.top = Math.max(17, Math.min(r.height - 17, s.y)) + "px";
    b.style.background = hex(l.color); b.style.setProperty("--glow", l.power ? hex(l.color) : "transparent");
    b.classList.toggle("on", i === at.lamp); b.classList.toggle("off", !l.power);
  });
}
$("#gl").addEventListener("drawn", () => lamps());
const MAIN = { v: Viewer, bar: $("#lightbar"), box: $("#lamps"), lamp: 0, keep: () => keepLights() };
function drawLook() {
  const L = Viewer.limits(), k = Viewer.look, set = o => { Viewer.setLook(o); keepLook(); };
  const edge = [[0, "Off"], [2, "2×"], [4, "4×"], [8, "8×"]].filter(([v]) => v <= Math.max(0, L.aa)), best = Math.min(8, L.aa), now = k.double ? "best" : String(Math.min(k.aa, best));
  const angle = [[1, "Off"], [2, "2×"], [4, "4×"], [8, "8×"], [16, "16×"]].filter(([v]) => v <= Math.max(1, L.aniso));
  $("#lookbar").replaceChildren(
    h("label", {}, h("span", {}, "Antialiasing"), h("select", { onchange: e => set(e.target.value === "best" ? { aa: best, double: true } : { aa: +e.target.value, double: false }) }, edge.map(([v, t]) => h("option", { value: v, selected: String(v) === now }, t)), L.aa ? h("option", { value: "best", selected: now === "best" }, `${best}× and double size`) : "")),
    h("label", {}, h("span", {}, "Anisotropic"), h("select", { onchange: e => set({ aniso: +e.target.value }) }, angle.map(([v, t]) => h("option", { value: v, selected: v === Math.min(k.aniso, L.aniso) }, t)))),
    slide("Sharpness", Math.round(k.sharp * 100), 0, 100, v => Viewer.setLook({ sharp: v / 100 }), keepLook));
}
const keepLook = () => { const k = Viewer.look; remember({ look_aa: k.aa, look_double: k.double, look_aniso: k.aniso, look_sharp: Math.round(k.sharp * 100) }); };
function readLook() {
  const s = S.settings, n = (v, all, d) => all.includes(v) ? v : d;
  Viewer.setLook({ aa: n(s.look_aa, [0, 2, 4, 8], 4), double: s.look_double === true, aniso: n(s.look_aniso, [1, 2, 4, 8, 16], 16), sharp: s.look_sharp >= 0 && s.look_sharp <= 100 ? s.look_sharp / 100 : 0 });
}

/* the background of photos, animations and the pictures of a whole DLC */
const backColor = () => S.settings.photo_back ? unhex(S.settings.photo_color || "#ffffff") : null;
function backChoice(show) {
  const s = S.settings, set = o => { remember(o); show(); }, once = (value, label, on, change) => h("label", {}, h("input", { type: "radio", name: "back", value, checked: on, onchange: change }), " ", label);
  const pickColor = h("input", { type: "color", value: s.photo_color || "#ffffff", "aria-label": "Background color", oninput: e => dye(e.target.value) });
  const solid = once("color", "One color", !!s.photo_back, () => set({ photo_back: true })), clear = once("none", "Transparent", !s.photo_back, () => set({ photo_back: false }));
  const dye = x => { pickColor.value = x; solid.firstChild.checked = true; set({ photo_back: true, photo_color: x }); };
  const quick = [["#ffffff", "White"], ["#000000", "Black"], ["#808080", "Gray"], ["#00b140", "Green"], ["#1f4e9c", "Blue"], ["#b3391f", "Red"]].map(([x, n]) => h("button", { type: "button", class: "swatch", style: `background:${x}`, title: n, "aria-label": n, onclick: () => dye(x) }));
  return h("fieldset", {}, h("legend", {}, "Background"), clear, h("div", { class: "dye" }, solid, pickColor, quick));
}
/* a name for the file: the costume and the pose */
const cleanName = t => t.replace(/\s*[:/\\|]\s*/g, " - ").replace(/[<>"?*\x00-\x1f]/g, "").replace(/[. ]+$/, "").slice(0, 120);
function modelName(spare) {
  const g = gamePose() && motionNow(), pose = !Viewer.has || !S.settings.pose ? "" : g ? tl(S.settings.pose === "stance" ? "Combat stance" : S.settings.pose === "motion" ? S.motionName || `Motion ${g.n + 1}` : GAME_POSES[S.settings.pose]) : tl(POSE_NAMES[S.settings.pose] || S.settings.pose);
  return cleanName([tl(S.label || "") || tl(spare), pose].filter(Boolean).join(" - "));
}
/* photos of the model: the picture is seen as it will be saved, and dragging it turns the model */
async function photoDialog() {
  for (;;) {
    const s = S.settings, ready = () => ({ size: s.photo_size || 2048, frame: s.photo_frame || "whole", color: backColor() });
    const v = await dialog(c => {
      const view = h("canvas", { role: "img", "aria-label": "Photo" }), note = h("p", { class: "dim", role: "status" });
      let waiting = false;
      const show = () => { if (waiting) return; waiting = true; requestAnimationFrame(() => {
        waiting = false; if (!view.isConnected) return;
        const o = ready(), im = takePhoto({ ...o, size: 480 }); if (!im) return;
        view.width = im.w; view.height = im.h; view.getContext("2d").putImageData(new ImageData(im.rgba, im.w, im.h), 0, 0);
        const q = im.ratio, z = o.size; note.textContent = q >= 1 ? `${z} × ${Math.round(z / q)}` : `${Math.round(z * q)} × ${z}`;
      }); };
      const set = o => { remember(o); show(); }, backs = backChoice(show);
      const list = (label, key, now, all) => field(label, h("select", { onchange: e => set({ [key]: typeof now === "number" ? +e.target.value : e.target.value }) }, all.map(([x, t]) => h("option", { value: x, selected: x === now }, t))));
      const pose = h("select", { onchange: async e => { await choosePose(e.target.value); fillPoses(); fillPoses(pose); moment(); show(); } }); if (Viewer.has) fillPoses(pose);
      const at = h("input", { type: "range", min: 0, "aria-label": "Moment of the motion", oninput: () => { Viewer.seek(+at.value); showFrame(); show(); }, onchange: holdFrame }), when = field("Moment of the motion", at);
      const moment = () => { const m = Viewer.motion; when.hidden = !m; if (m) { at.max = m.frames - 1; at.value = m.frame; } };
      Viewer.run(false); holdFrame(); showFrame(); moment();
      let from = null;
      view.onpointerdown = e => { from = [e.clientX, e.clientY]; view.setPointerCapture(e.pointerId); };
      view.onpointermove = e => { if (!from) return; Viewer.orbit(e.clientX - from[0], e.clientY - from[1]); from = [e.clientX, e.clientY]; show(); };
      view.onpointerup = view.onpointercancel = () => from = null;
      const copy = act(async () => {
        const im = takePhoto(ready());
        try { await navigator.clipboard.write([new ClipboardItem({ "image/png": new Blob([await Img.png(im)], { type: "image/png" }) })]); } catch { throw new Error("The browser did not allow copying. Save the photo instead."); }
        toast("Photo copied. You can paste it in another program.");
      });
      show();
      return h("div", { class: "photo" }, h("h2", {}, "Photo of the model"), h("div", { class: "two" }, h("div", { class: "photobox" }, view), h("div", {},
        backs, S.twin && h("label", { class: "chk" }, h("input", { type: "checkbox", checked: !!s.photo_both, onchange: e => set({ photo_both: e.target.checked }) }), " ", "The two models"),
        Viewer.has ? [field("Pose", pose), when] : "",
        list("Framing", "photo_frame", s.photo_frame || "whole", [["whole", "The model, cropped"], ["square", "The model, square"], ["view", "As in the window"]]),
        list("Longest side", "photo_size", s.photo_size || 2048, [[1024, "1024 pixels"], [2048, "2048 pixels"], [4096, "4096 pixels"]]),
        note, h("p", { class: "dim" }, "Drag the picture to turn the model."))),
        h("div", { class: "foot" }, btn("Close", () => c()), btn("Copy photo", copy), btn("Save PNG", () => c(true), "main")));
    });
    if (!v) return;
    const name = modelName("Photo");
    const path = await pick({ title: "Save the photo as", mode: "save", exts: ".png", key: "photo", name: name + ".png" });
    if (path) await run(async () => {
      const im = takePhoto(ready()), r = await call("save_png", { path: /\.png$/i.test(path) ? path : path + ".png", data: await Img.base64(await Img.png(im)), fresh: true });
      toast(`Photo saved: ${r.path.split(/[\\/]/).pop()}`);
    });
  }
}

/* game folder ------------------------------------------------------------------- */
function showGame() { $("#game").textContent = S.settings.game ? "\u200e" + S.settings.game : tl("Choose game folder"); }
async function chooseGame() {
  const p = await pick({ title: "Game folder (where LINKDATA.IDX is)", mode: "dir", key: "game" });
  if (!p) return;
  const old = S.settings.game || "";
  await run(async () => {
    await remember({ game: p });
    try { const g = await call("game_info"); toast(`Dynasty Warriors 8 ${g.version} found`); } catch (e) { await remember({ game: old }); throw e; }
  });
  if (S.settings.costumes === GAME) { S.costumes = null; await remember({ costumes: "" }); }
  S.dlc = null; S.audit = null; showGame(); render();
}
$("#game").onclick = chooseGame;
const needGame = text => [h("p", {}, text), btn("Choose game folder", chooseGame, "main")];

const GAME = "@game", LONG = ["animal", "weapon type", "battle", "stage"];     // with a description
/* costumes ------------------------------------------------------------------------- */
function charList(chars, current, choose) {
  const all = h("button", { "aria-current": current === -1 ? "true" : null, onclick: () => choose(-1) }, h("span", { class: "dot all" }), "All characters");
  const list = chars.map((c, i) => h("button", { "aria-current": i === current ? "true" : null, onclick: () => choose(i) }, h("span", { class: "dot " + c.faction, title: c.faction }), c.name));
  const find = () => list.forEach((b, i) => b.hidden = !has(chars[i].name + " " + tl(chars[i].name), S.cf.who));
  const box = filterText("Find character", S.cf, "who", find); find();
  return h("div", { class: "who" }, box, h("div", { class: "chars", "aria-label": "Characters" }, all, list));
}
async function openCostumes(folder) {
  await run(async () => { const r = await call("costumes_open", { folder }); S.costumes = r.folder; S.settings.costumes = folder; S.chars = r.characters; });
  render();
}
async function costumesTab(root) {
  put(root, h("h2", {}, "Costumes by character"), h("p", { class: "dim" }, "This tab changes the lists inside the game (files 0, 8383 and 8384). To add a costume as a DLC, use the DLC tab."));
  const inGame = S.settings.costumes === GAME;
  if (!S.costumes && S.settings.game && !S.settings.costumes) try { const r = await call("costumes_open", { folder: GAME }); S.settings.costumes = GAME; S.costumes = r.folder; S.chars = r.characters; return costumesTab(root.replaceChildren() || root); } catch (e) { put(root, h("p", { class: "warn" }, "The costume lists of this game could not be opened: ", e.message)); }
  const open = btn(inGame ? "Use a folder" : S.costumes ? "Change folder" : "Open costume folder", async () => {
    const p = await pick({ title: "Costume folder (0.data, 8383.data, 8384.data)", mode: "dir", key: "costumes" }); if (p) openCostumes(p);
  }, S.costumes ? "small" : "main"), direct = S.settings.game ? btn("Open from the game", () => openCostumes(GAME), S.costumes ? "small" : "main") : btn("Choose game folder", chooseGame, "main");
  const apart = h("details", { class: "more", open: !!S.costumes && !inGame }, h("summary", {}, "Advanced"), h("p", { class: "dim" }, "Work on a copy of the lists instead of the game: a folder that holds 0.data, 8383.data and 8384.data. The game does not change until you put them back in it."), open);
  if (!S.costumes) { put(root, h("p", {}, "Open the lists straight from the game."), h("div", { class: "bar" }, direct), apart); return; }
  put(root, h("div", { class: "bar" }, h("span", { class: "dim" }, inGame ? "Straight from the game: each change is saved in it, and the original lists are in the backups. Close the game first." : raw(S.costumes)), inGame ? "" : direct), apart);
  const all = S.char === -1, data = await (all ? call("costumes_all") : call("costumes_list", { char: S.char })), f = S.cf;
  if (!all) { data.slots.forEach(x => x.char = S.char); data.library.forEach((x, i) => { x.char = S.char; x.index = i; }); }
  const done = async (args, msg) => { await call("costumes_do", args); if (msg) toast(msg); render(); };
  const shown = s => s.name || (s.custom ? "Added costume" : "Built in");
  const add = async (char, slot, lib) => {
    const v = await costumeDialog(`Add costume ${lib ? "to the library" : slot + 1} for ${S.chars[char].name}`);
    if (v) run(async () => { lib ? await call("costumes_do", { action: "lib_add", char, ...v }) : await call("costumes_add", { char, slot, ...v }); toast("Costume added"); render(); });
  };
  const choose = async (title, text, list) => dialog(c => { const s = h("select", {}, list.map(([v, t]) => h("option", { value: v }, t))); return [h("h2", {}, title), h("p", {}, text), field("Costume number", s), h("div", { class: "foot" }, btn("Cancel", () => c()), btn("Continue", () => c(+s.value), "main"))]; });
  const show = (ref, label, row) => { root.querySelectorAll("tr.on").forEach(x => x.classList.remove("on")); row.classList.add("on"); preview(ref, label); };
  const line = (ref, label, ...cells) => { const tr = h("tr", { tabindex: "0", onclick: e => { if (!e.target.closest("button,input")) show(ref, label, tr); }, onkeydown: e => { if (e.key === "Enter" && e.target === tr) show(ref, label, tr); } }, cells); return tr; };
  const row = s => {
    const char = s.char, who = S.chars[char].name, name = all ? h("td", {}, who) : null;
    const label = `${who}, costume ${s.number}${s.name ? ": " + s.name : ""}`;
    if (s.file == null) return h("tr", {}, h("td", { class: "num" }, s.number), name, h("td", { class: "dim", colSpan: 2 }, "Empty"), h("td", { class: "act" }, btn("Add", () => add(char, s.slot), "small")));
    const more = async () => {
      const others = data.slots.filter(x => x.char === char && x.slot !== s.slot).map(x => [x.slot, `${x.number}${x.name ? " " + x.name : ""}`]);
      const a = await dialog(c => [h("h2", {}, label), h("div", { class: "bar" }, btn("Exchange with…", () => c("swap")), btn("Move to position…", () => c("insert")),
        s.custom && [btn("Rename", () => c("rename")), btn(s.rigb ? "Turn RIGB off" : "Turn RIGB on", () => c("rigb")), btn("Move to library", () => c("store")), btn("Remove", () => c("remove"))]), h("div", { class: "foot" }, btn("Close", () => c()))]);
      if (a === "swap" || a === "insert") { const to = await choose(a === "swap" ? "Exchange costumes" : "Move costume", a === "swap" ? `Exchange costume ${s.number} with:` : `Put costume ${s.number} in this position. The others shift.`, others); if (to != null) run(() => done({ char, action: a, slot: s.slot, to }, "Costume list saved")); }
      else if (a === "rename") { const n = await dialog(c => { const i = h("input", { value: s.name }); return [h("h2", {}, "Rename"), field("Name in this tool", i), h("div", { class: "foot" }, btn("Cancel", () => c()), btn("Rename", () => c(i.value), "main"))]; }); if (n != null) run(() => done({ char, action: "rename", slot: s.slot, name: n })); }
      else if (a === "remove") { if (await ask("Remove costume", `Costume ${s.number} leaves the list. Its file is kept in the "removed" folder.`, "Remove")) run(() => done({ char, action: "remove", slot: s.slot }, "Costume removed")); }
      else if (a) run(() => done({ char, action: a, slot: s.slot, rigb: !s.rigb }, "Costume list saved"));
    };
    return line({ char, slot: s.slot }, label, h("td", { class: "num" }, s.number), name, h("td", {}, s.name ? raw(s.name) : shown(s)),
      h("td", {}, s.missing ? h("span", { class: "tag bad" }, "file missing") : h("span", { class: "dim" }, `${s.file}.data${s.rigb ? ", RIGB" : ""}${s.custom ? "" : ", built in"}`)), h("td", { class: "act" }, btn("Edit", more, "small")));
  };
  const lib = data.library.map(({ char, index, ...x }) => line({ char, index }, `${S.chars[char].name}, library: ${x.name}`, h("td", { class: "num" }, x.number), all ? h("td", {}, S.chars[char].name) : null, h("td", {}, raw(x.name)), h("td", { class: "dim" }, "In library"), h("td", { class: "act" },
    btn("Use in game", async () => {
      const to = await choose("Use in game", "Choose its number in the game. If that number holds an added costume, it goes to the library.", data.slots.filter(s => s.char === char && (s.file == null || s.custom)).map(s => [s.slot, s.file == null ? `${s.number} (empty)` : raw(`${s.number} ${s.name}`)]));
      if (to != null) run(() => done({ char, action: "activate", index, slot: to }, "Costume is now in the game"));
    }, "small"), btn("Delete", async () => { if (await ask("Delete from library", `"${x.name}" leaves the library. Its file is kept in the "removed" folder.`, "Delete")) run(() => done({ char, action: "lib_delete", index })); }, "small"))));
  const body = h("tbody"), note = h("p", { class: "dim", "aria-live": "polite" });
  const state = { "": () => true, empty: x => x.file == null, added: x => x.custom, used: x => x.file != null };
  const fill = () => {
    lib.forEach((tr, i) => { const x = data.library[i]; tr.hidden = !has(x.name, f.name) || (f.number && x.number !== +f.number) || f.show === "empty"; });
    const rows = data.slots.filter(x => (!f.number || x.number === +f.number) && state[f.show](x) && (!f.name.trim() || (x.file != null && has(shown(x), f.name))));
    fillRows(body, note, rows, row, r => { const e = r.filter(x => x.file == null).length; return r.length ? `${plural(r.length, "slot")}: ${r.length - e} in use, ${e} empty.` : "Nothing matches these filters."; });
  };
  const nameless = data.slots.filter(x => x.custom && !x.missing && /^(\d+|D\d{5}[TJE])?$/i.test(x.name)).length;
  const clear = btn("Clear", () => { Object.assign(f, { name: "", number: "", show: "" }); render(); }, "small");
  fill();
  put(root, h("div", { class: "cols" }, charList(S.chars, S.char, i => { S.char = i; render(); }), h("div", {},
    h("div", { class: "bar filter" }, filterText("Costume name", f, "name", fill), filterList("Costume number", f, "number", [["", "Any number"], ...Array.from({ length: 48 }, (_, i) => [i + 1, `Number ${i + 1}`])], fill),
      filterList("Show", f, "show", [["", "Used and empty"], ["empty", "Empty slots"], ["used", "Used slots"], ["added", "Added costumes"]], fill), clear), nameless && S.settings.game ? h("div", { class: "bar" }, h("span", { class: "dim" }, `${plural(nameless, "added costume")} without a name.`), btn("Take names from DLC control files", act(async () => { const r = await call("costumes_find_names"); toast(r.found ? `${plural(r.found, "name")} found` : "No DLC in RES has these costume files"); render(); }), "small")) : "", note,
    h("table", {}, h("thead", {}, h("tr", {}, h("th", {}, "No."), all ? h("th", {}, "Character") : null, h("th", {}, "Costume"), h("th", {}, "File"), h("th", {}))), body),
    h("h3", {}, "Costume library: 49 and up"), h("p", { class: "dim" }, "The game has room for 48 costumes per character. Keep the rest here and put them in the game when you want them."),
    lib.length ? h("table", {}, h("tbody", {}, lib)) : "", all ? h("p", { class: "dim" }, "Choose a character to add to its library.") : h("div", { class: "bar" }, btn("Add to library", () => add(S.char, 0, true))))));
}
function costumeDialog(title) {
  return dialog(c => {
    const [f, source] = pathField("Costume file (.data)", { title: "Costume file", exts: ".data .bin", key: "model" });
    const name = h("input"), rigb = h("input", { type: "checkbox" });
    return [h("h2", {}, title), f, field("Name in this tool", name), h("p", { class: "dim" }, "Leave the name empty for a DLC file (D#####E.bin): it is read from the control file in the same folder."), h("label", { class: "chk" }, rigb, "Use RIGB (cloth and hair movement)"),
      h("div", { class: "foot" }, btn("Cancel", () => c()), btn("Add costume", () => source.value ? c({ source: source.value, name: name.value, rigb: rigb.checked }) : source.focus(), "main"))];
  }).then(v => v || null);
}

/* DLC ----------------------------------------------------------------------------------- */
const LETTER = { T: "Chinese", J: "Japanese", E: "English" };
const issues = list => list.length ? list.map(i => h("div", { class: "issue" }, h("span", { class: "tag " + (i.level === "crash" ? "bad" : "warn") }, i.level === "crash" ? "can crash" : "warning"), h("p", {}, i.record != null ? `Record ${i.record + 1}. ` : "", i.text))) : [h("div", { class: "issue" }, h("span", { class: "tag good" }, "ok"), h("p", {}, "No problems found."))];
const toEnglish = () => S.dlcPart === "translate";
async function dlcTab(root) {
  const go = (part, text) => h("button", { type: "button", "aria-pressed": toEnglish() === (part === "translate"), onclick: () => tab(part) }, text);
  put(root, h("h2", {}, "DLC editor"), h("div", { class: "parts", role: "group", "aria-label": "DLC editor" }, go("dlc", "Edit DLCs"), go("translate", "Translate to English")));
  if (toEnglish()) return translateTab(root);
  if (!S.settings.game) return put(root, ...needGame("Choose the game folder. DLC control files are read from its RES folder."));
  let list;
  try { list = await call("dlc_files"); } catch (e) { return put(root, h("p", { class: "bad" }, e.message)); }
  /* only the files of one language; the one that is open always stays in the list */
  const lf = S.lf, count = l => list.files.filter(f => f.letter === l).length;
  if (lf.letter == null) lf.letter = S.settings.dlc_letter || "";
  if (lf.letter && !count(lf.letter)) lf.letter = "";
  const open = f => S.dlc && S.dlc.path === f.path, shown = list.files.filter(f => !lf.letter || f.letter === lf.letter || open(f));
  const byLang = filterList("Language", lf, "letter", [["", `All languages (${list.files.length})`], ...["E", "T", "J"].filter(count).map(l => [l, `${LETTER[l]} (${count(l)})`])], () => { remember({ dlc_letter: lf.letter }); render(); });
  const sel = h("select", { "aria-label": "Control file", onchange: () => run(async () => { S.dlc = sel.value ? await call("dlc_open", { path: sel.value }) : null; S.ref = null; Viewer.clear(); $("#viewinfo").replaceChildren(); stage("Select a costume to see it here."); render(); }) }, h("option", { value: "" }, list.files.length ? "Choose a control file" : "No control files yet"),
    shown.map(f => h("option", { value: f.path, selected: open(f) }, `${f.name}  (${tl(LETTER[f.letter])})`)));
  const create = async () => {
    const free = await call("dlc_free_id");
    const v = await dialog(c => {
      const lang = h("select", {}, ["E", "J", "T"].map(l => h("option", { value: l }, `${LETTER[l]} (${l})`))), id = h("input", { value: free.id, inputMode: "numeric", maxLength: 6, autocomplete: "off" });
      const say = h("p", { class: "idnote", "aria-live": "polite" }), go = btn("Create", () => c({ letter: lang.value, number: id.value.trim() }), "main");
      let asked = 0;
      const check = async () => {
        const me = ++asked; go.disabled = true;
        const r = await call("dlc_check_id", { number: id.value }).catch(e => ({ ok: false, text: e.message }));
        if (me !== asked) return;
        say.textContent = tl(r.text + (r.ok ? ` File: ${id.value.trim()}${lang.value}.bin` : "")); say.className = "idnote " + (r.ok ? r.warn ? "warn" : "good" : "bad"); go.disabled = !r.ok;
      };
      id.addEventListener("input", check); lang.addEventListener("change", check); id.addEventListener("keydown", e => { if (e.key === "Enter" && !go.disabled) go.click(); }); check();
      return [h("h2", {}, "New control file"), h("p", {}, "Choose the language that your game uses and the ID, the number in the file name. Each DLC needs its own ID."), field("Language", lang),
        field("ID", id, btn("Next free ID", async () => { id.value = (await call("dlc_free_id")).id; check(); })), say, h("div", { class: "foot" }, btn("Cancel", () => c()), go)];
    });
    if (v) run(async () => { S.dlc = await call("dlc_new", v); S.sf.on = false; toast("Control file created"); render(); });
  };
  if (!S.chars.length) S.chars = await call("characters");
  const refresh = path => call("dlc_open", { path });
  /* the dialog is shared by the open file and by the list of free slots */
  const addCostume = async (preset = {}) => {
    const letter = preset.letter || S.dlc.letter, names = (await call("dlc_slots", { letter })), taken = new Set([...names.used, ...names.loose].map(x => x.char + "/" + x.number)), kept = new Map(names.kept.map(x => [x.char + "/" + x.number, x]));
    const files = list.files.filter(x => x.letter === letter);
    if (!files.length) return toast(`There is no ${LETTER[letter]} control file yet. Create one first.`, true);
    const v = await dialog(c => {
      const file = h("select", {}, files.map(x => h("option", { value: x.path, selected: S.dlc && x.path === S.dlc.path }, x.name)));
      const who = h("select", {}, S.chars.map((x, i) => h("option", { value: i, selected: i === preset.char }, x.name))), no = h("select"), [name, count, fits] = nameInput("", letter);
      let auto = "";
      const suggest = () => { if (name.value === auto) { auto = names.names[no.value] || ""; name.value = auto; name.dispatchEvent(new Event("input")); } };
      const numbers = want => { const first = +who.value >= 77 ? 25 : 9, opts = Array.from({ length: 49 - first }, (_, i) => i + first), why = n => { const k = who.value + "/" + n, x = kept.get(k); return taken.has(k) ? "in use" : x && x.id !== file.value.split(/[\\/]/).pop().slice(0, -5) ? "reserved" : ""; }, ok = n => !why(n), sel = ok(want) && want >= first ? want : opts.find(ok);
        no.replaceChildren(...opts.map(n => h("option", { value: n, disabled: !ok(n), selected: n === sel }, `${n}${names.names[n] ? "  " + names.names[n] : ""}${ok(n) ? "" : `  (${tl(why(n))})`}`))); suggest(); };
      who.onchange = file.onchange = () => numbers(+no.value); no.onchange = suggest; numbers(preset.number || 0);
      const [f1, data] = pathField("Data file", { title: "Costume data file", exts: ".data .bin", key: "model" }), [f2, rigb] = pathField("RIGB file", { title: "RIGB file", exts: ".data .bin .rigb", key: "model" });
      return [h("h2", {}, "Add DLC costume"), field("Control file", file), field("Character", who), field("Costume number", no), field("Costume name", name, count), f1, f2, h("p", { class: "dim" }, noRigb),
        h("div", { class: "foot" }, btn("Cancel", () => c()), btn("Add costume", () => !fits() ? toast("The name is too long", true) : no.value && name.value.trim() && data.value ? c({ path: file.value, char: +who.value, number: +no.value, name: name.value, data: data.value, rigb: rigb.value }) : toast("Fill in the name and the data file", true), "main"))];
    });
    if (v) run(async () => { const { path, ...args } = v; await refresh(path); S.dlc = await call("dlc_add_costume", args); toast("Costume added to " + path.split(/[\\/]/).pop()); render(); });
  };
  const view = on => { S.sf.on = on; render(true); };
  put(root, h("div", { class: "bar seg" }, h("button", { class: "btn", "aria-pressed": String(!S.sf.on), onclick: () => view(false) }, "Control files"), h("button", { class: "btn", "aria-pressed": String(S.sf.on), onclick: () => view(true) }, "Costume slots")));
  if (S.sf.on) return slotsView(root, list.files, addCostume, create);
  const undo = act(async () => { S.dlc = await call("dlc_undo"); S.ref = null; Viewer.clear(); $("#viewinfo").replaceChildren(); stage("Select a costume to see it here."); toast(`Undone: ${tl(S.dlc.result)}`); render(); });
  put(root, h("div", { class: "bar" }, byLang, sel, btn("New control file", create), S.dlc && S.dlc.undo ? btn(`Undo: ${S.dlc.undo}`, undo, "", { title: "Takes back the last change of this DLC, with its files. It works until you close the program." }) : ""));
  const d = S.dlc;
  if (!d) return put(root, h("p", { class: "dim" }, "The last letter of the name is the language: T Chinese, J Japanese, E English, French and German."));
  const edit = (name, args, msg) => run(async () => { S.dlc = await call(name, args); toast(msg); render(); });
  const addMusic = act(async () => {
    const free = await call("dlc_free_music");
    if (!free.numbers.length) throw new Error("There are no free music numbers left");
    const v = await dialog(c => {
      const number = h("select", {}, free.numbers.map(n => h("option", { value: n }, n))), order = h("select", {}, free.orders.map(n => h("option", { value: n, selected: n === free.best }, n))), [name, c1, ok1] = nameInput("", d.letter), [name2, c2, ok2] = nameInput("", d.letter);
      const [f, data] = pathField("Music file", { title: "Music file", exts: ".bin .ogg .kvs .data", key: "audio" }), hear = h("div", { class: "bar" });
      const play = act(async () => { if (!data.value) throw new Error("Choose a music file first"); const buf = await call("listen", { ref: { path: data.value } }, true); hear.querySelectorAll("audio").forEach(a => { quiet(a); a.remove(); }); hear.append(audio(buf)); });
      hear.append(btn("Listen", play, "small"));
      return [h("h2", {}, "Add DLC music"), field("File number", number), field("Position in list", order), field("Name", name, c1), field("Second name", name2, c2), h("p", { class: "dim" }, nameNote), h("p", { class: "dim" }, "Only the numbers and positions that no other DLC uses are listed."), f, h("p", { class: "dim" }, "An OGG or KVS file is converted to BIN by itself."), hear, h("div", { class: "foot" }, btn("Cancel", () => c()), btn("Add music", () => !ok1() || !ok2() ? toast("The name is too long", true) : name.value.trim() && data.value ? c({ number: +number.value, order: +order.value, name: name.value, name2: name2.value, data: data.value }) : toast("Fill in the name and the file", true), "main"))];
    });
    if (v) edit("dlc_add_music", v, "Music added");
  });
  const addWallpaper = act(async () => {
    const has = await call("dlc_walls");
    const v = await dialog(c => {
      const free = S.chars.map((x, i) => [x, i]).filter(([, i]) => i < 77);
      const who = h("select", {}, free.map(([x, i]) => h("option", { value: i, disabled: !!has[i] }, has[i] ? [x.name, ": ", raw(tl(has[i]))] : x.name))), show = h("canvas", { width: 1280, height: 720, class: "shot", hidden: true });
      let made = null, seen = "";
      const [f, path] = pathField("Picture", { title: "Picture", exts: PICTURES, key: "dds" }), go = btn("Add wallpaper", () => c({ char: +who.value, ...made }), "main", { disabled: true });
      const load = () => run(async () => {
        if (path.value === seen && made) return;
        made = null; seen = path.value; go.disabled = true;
        const im = await loadPicture(path.value), w = Img.wallpaper(im);
        show.getContext("2d").putImageData(new ImageData(w.full.rgba, 1280, 768), 0, 0); show.hidden = false; made = { tiles: w.tiles, icon: w.icon }; go.disabled = false;
      });
      path.addEventListener("change", load);
      return [h("h2", {}, "Add wallpaper"), field("Character", who), f, h("p", { class: "dim" }, "Best with 1280 × 720. Any other size is scaled, and what is left over is cut."), show, h("div", { class: "foot" }, btn("Cancel", () => c()), go)];
    });
    if (v) run(async () => { S.dlc = await call("dlc_add_wallpaper", { char: v.char, tiles: await Img.base64(v.tiles), icon: await Img.base64(v.icon) }); toast("Wallpaper added"); render(); });
  });
  const share = async () => {
    const info = await dialog(c => {
      const name = h("input", { value: S.shareName || "", maxLength: 80 }), author = h("input", { value: S.settings.author || "", maxLength: 60 }), text = h("textarea", { rows: 4, maxLength: 1000 });
      return [h("h2", {}, "Export as ZIP"), h("p", {}, "This is shown to whoever installs your DLC with this tool. You can leave it empty."), field("Name of the DLC", name), field("Author", author), field("Description", text),
        h("div", { class: "foot" }, btn("Cancel", () => c()), btn("Continue", () => c({ name: name.value.trim(), author: author.value.trim(), description: text.value.trim() }), "main"))];
    });
    if (!info) return;
    S.shareName = info.name;
    if (info.author !== (S.settings.author || "")) remember({ author: info.author });
    const output = await pick({ title: "Save the DLC as ZIP", mode: "save", key: "zip", exts: ".zip", name: (info.name.replace(/[<>:"/\\|?*]/g, "_") || d.path.split(/[\\/]/).pop().replace(/\.bin$/i, "")) + ".zip" });
    if (output) run(async () => { toast("Making the ZIP…"); const r = await call("dlc_zip", { output, info }); toast(`ZIP saved: ${plural(r.files, "file")}, ${size(r.size)}`); });
  };
  /* every model of a folder, with what its files tell: the person checks it before anything is copied */
  const addMany = act(async () => {
    const folder = await pick({ title: "Folder with the costumes", mode: "dir", key: "many" });
    if (!folder) return;
    toast("Looking for costumes…");
    const r = await call("dlc_scan", { folder });
    if (!r.items.length) throw new Error("There are no costume models in that folder");
    const v = await dialog(c => {
      const free = r.free.map(x => new Set(x)), rows = r.items.map(x => ({ ...x, on: true })), note = h("p", { class: "idnote", "aria-live": "polite" }), go = btn("Add costumes", () => c(rows.filter(x => x.on).map(x => ({ char: x.char, number: x.number, name: x.name, data: x.data, rigb: x.rigb || "" }))), "main");
      const used = (me, n) => rows.some(x => x !== me && x.on && x.char === me.char && x.number === n);
      const nearest = x => { const all = [...free[x.char]].filter(n => !used(x, n)), low = n => n < 25, want = x.want || 9; return all.sort((a, b) => (low(a) !== low(want)) - (low(b) !== low(want)) || Math.abs(a - want) - Math.abs(b - want) || a - b)[0] ?? null; };
      const paint = () => {
        rows.forEach(x => { x.no.replaceChildren(...(x.char == null ? [] : [...free[x.char]].filter(n => n === x.number || !used(x, n)).map(n => h("option", { value: n, selected: n === x.number }, n)))); x.tr.classList.toggle("off", !x.on); [x.who, x.no, x.text].forEach(e => e.disabled = !x.on); });
        const on = rows.filter(x => x.on), lost = on.filter(x => x.char == null).length, full = on.filter(x => x.char != null && x.number == null).length, bad = on.filter(x => !x.name.trim() || bytes(x.name, d.letter) > NAME.limit || d.letter === "E" && /[\u0250-\u200f\u2030-\uffff]/.test(x.name)).length, bare = on.filter(x => !x.rigb).length;
        const say = lost ? `${plural(lost, "costume")} without a character. Choose it or untick the row.` : full ? `${plural(full, "costume")} without a free number. Choose another character.` : bad ? `${plural(bad, "name")} to correct: empty, too long or with letters that this file cannot hold.` : bare && !r.common ? "Some models have no RIGB file, and there are no costumes in RES to take it from." : on.length ? `${plural(on.length, "costume")} ready.` : "Choose at least one costume";
        go.disabled = !on.length || !!(lost || full || bad || bare && !r.common); note.textContent = tl(say); note.className = "idnote " + (go.disabled ? "warn" : "good");
      };
      rows.forEach(x => {
        x.want = x.number; x.number = null;
        x.who = h("select", { "aria-label": "Character", onchange: () => { x.char = x.who.value === "" ? null : +x.who.value; x.number = x.char == null ? null : nearest(x); paint(); } }, h("option", { value: "" }, "Choose…"), S.chars.map((p, i) => h("option", { value: i, selected: i === x.char }, p.name)));
        x.no = h("select", { "aria-label": "Costume number", onchange: () => { x.number = +x.no.value; paint(); } });
        x.text = h("input", { value: x.name, "aria-label": "Costume name", oninput: () => { x.name = x.text.value; paint(); } });
        x.tr = h("tr", {}, h("td", {}, h("input", { type: "checkbox", checked: true, "aria-label": "Add", onchange: e => { x.on = e.target.checked; if (x.on && x.char != null && (x.number == null || used(x, x.number))) x.number = nearest(x); paint(); } })), h("td", { class: "file" }, raw(x.file), h("div", { class: x.rigb ? "dim" : "warn" }, x.rigb ? "RIGB found" : r.common ? "no RIGB: the common one is used" : "no RIGB")), h("td", {}, x.who), h("td", {}, x.no), h("td", {}, x.text));
      });
      rows.forEach(x => { if (x.char != null) x.number = nearest(x); });
      paint();
      return h("div", { class: "many" }, h("h2", {}, "Add several costumes"), h("p", { class: "dim" }, "The character and the name come from the file names, and the numbers are free ones. Check them before you continue."),
        h("div", { class: "list" }, h("table", {}, h("thead", {}, h("tr", {}, ["", "File", "Character", "No.", "Costume name"].map(t => h("th", {}, t)))), h("tbody", {}, rows.map(x => x.tr)))), note, h("div", { class: "foot" }, btn("Cancel", () => c()), go));
    });
    if (v) edit("dlc_add_many", { items: v }, `${plural(v.length, "costume")} added`);
  });
  const merge = async () => {
    const path = await pick({ title: `Control file ending in ${d.letter} with the records to add`, exts: `${d.letter.toLowerCase()}.bin`, key: "res" });
    if (path) run(async () => { S.dlc = await call("dlc_merge", { path }); const r = S.dlc.result; toast(r.added ? `${plural(r.added, "record")} added` : r.out ? "Nothing was added" : "This DLC already has all of them"); if (r.moved) toast(`${plural(r.moved, "record")} with a new number, because another DLC uses theirs`); if (r.out) toast(`${plural(r.out, "record")} left out, because another DLC uses their number: ${r.by}`, true); render(); });
  };
  const addLike = async (path = "") => {
    const t = await call("dlc_templates", { path }), other = () => pick({ title: "Control file with a weapon or an animal", exts: ".bin", key: "res" }).then(p => p && addLike(p));
    if (!t.items.length) { if (await ask("Add weapon or animal", path ? "That file has no weapons or animals." : "A new weapon starts from one that already works, and your RES has none. Choose the control file of a DLC with weapons, next to its D files.", "Choose control file")) other(); return; }
    const v = await dialog(c => {
      const from = h("select", {}, t.items.map((x, i) => h("option", { value: i }, `${tl(x.kind)}: `, raw(x.name || x.control)))), no = h("select"), [name, c1, ok1] = nameInput("", d.letter), [text, c2, ok2] = nameInput("", d.letter, {}, 255);
      const [f1, model] = pathField("Model file", { title: "Model file", exts: ".data .bin", key: "model" }), [f2, icon] = pathField("Icon file", { title: "Icon file", exts: ".data .bin", key: "model" });
      const row = field("Number", no), about = field("Description", text, c2), one = h("p", { class: "dim" }), now = () => t.items[+from.value];
      const fit = () => { const w = now().kind === "weapon"; about.hidden = w; if (no.dataset.kind !== now().kind) { no.dataset.kind = now().kind; no.replaceChildren(...t.free[now().kind].map(n => h("option", { value: n }, n))); } one.textContent = tl(w ? "The type of weapon, its moves and its strength come from the one you start from." : "The speed and the abilities of the animal come from the one you start from.") + " " + tl("The numbers offered come after those of the official DLCs. They have not been tried in the game yet.") + " " + tl("To use it, claim it in Ambition Mode, in the option of the weapon shop to get DLC. Until then the gallery shows ???."); };
      from.onchange = fit; fit();
      return [h("h2", {}, "Add weapon or animal"), field("Start from", from, btn("From another file", () => { c(); other(); })), one, row, field("Name", name, c1), about, f1, f2, h("p", { class: "dim" }, "Leave the files empty to copy the ones you start from. Then change their textures with PNG files."),
        h("div", { class: "foot" }, btn("Cancel", () => c()), btn("Add", () => !ok1() || !ok2() ? toast("The name is too long", true) : name.value.trim() ? c({ source: now().path, n: now().n, number: +no.value || 0, name: name.value, text: text.value, model: model.value, icon: icon.value }) : toast("Enter the name", true), "main"))];
    });
    if (v) edit("dlc_add_like", v, "Added to the DLC. Claim it in the weapon shop of Ambition Mode");
  };
  const texts = async r => {
    const langs = d.texts === 3 && r.texts.length === 3 ? ["English", "French", "German"] : [LETTER[d.letter]];
    const v = await dialog(c => {
      const ins = r.texts.map((t, i) => t.map((s, k) => nameInput(s, d.letter, { "aria-label": langs[i] || "Text" }, LONG.includes(r.kind) && k ? 255 : NAME.limit)));
      return [h("h2", {}, "Edit names"), ins.map((t, i) => t.map(x => h("div", { class: "lang" }, h("span", { class: "dim" }, langs[i] || ""), x[0], x[1]))), h("p", { class: "dim" }, nameNote), h("div", { class: "foot" }, btn("Cancel", () => c()), btn("Save names", () => ins.flat().every(x => x[2]()) ? c(ins.map(t => t.map(x => x[0].value))) : toast("One name is too long", true), "main"))];
    });
    if (v) edit("dlc_text", { n: r.n, texts: v }, "Names saved");
  };
  put(root, h("p", { class: "dim" }, `${tl(d.language).replace(/^./, c => c.toUpperCase())}${/^(zh|ja)/.test(Lang.id) ? "。" : ". "}`, `${plural(d.rows.length, "record")}.`), issues(d.issues));
  const tools = h("div", { class: "bar" }, btn("Add costume", () => addCostume()), btn("Add several costumes", addMany), btn("Add music", addMusic), btn("Add wallpaper", addWallpaper), btn("Add weapon or animal", () => run(() => addLike())), btn("Add from another DLC", merge), d.rows.some(r => r.costume) && btn("Photos of the costumes", () => galleryDialog()), d.rows.length ? btn("Export as ZIP", share) : "");
  if (d.issues.some(i => /Correct sizes/.test(i.text))) tools.append(btn("Correct sizes", () => edit("dlc_fix_sizes", {}, "Sizes corrected")));
  if (d.rows.some(r => r.files.some(f => !f.exists)) && !d.issues.some(i => /exist with the letter/.test(i.text))) tools.append(btn("Remove records without files", async () => { if (await ask("Remove records without files", "Records whose D files are not in RES leave this DLC. If you have those files, copy them to RES instead.", "Remove")) run(async () => { S.dlc = await call("dlc_drop_missing"); toast(`${plural(S.dlc.result, "record")} removed`); render(); }); }));
  if (d.letter !== "E" || d.issues.some(i => i.text.includes("renamed"))) tools.append(btn(d.letter === "E" ? "Repair this English file" : "Convert to English", () => { S.compare = d.path; tab("translate"); }, "main"));
  put(root, tools);
  if (!d.rows.length) return;
  const f = S.df, title = r => r.texts.length ? (r.kind === "battle" ? r.texts[0].slice(1, 2) : LONG.includes(r.kind) ? r.texts[0].slice(0, 1) : [...new Set(r.texts[0].filter(Boolean))]).join(" / ") : r.problem || "", body = h("tbody"), note = h("p", { class: "dim", "aria-live": "polite" });
  const costumes = d.rows.filter(r => r.costume), people = d.rows.filter(r => r.character), whos = [...new Set(people.map(r => r.char))].sort((a, b) => a - b), nos = [...new Set(costumes.map(r => r.costume))].sort((a, b) => a - b);
  if (!whos.includes(+f.char)) f.char = ""; if (!nos.includes(+f.number)) f.number = "";
  const draw = r => {
    const name = title(r);
    const bad = r.files.filter(f => !f.exists), go = () => { root.querySelectorAll("tr.on").forEach(x => x.classList.remove("on")); tr.classList.add("on"); if (r.kind === "music") { listen({ dlc: r.n }, name); } else preview({ dlc: r.n, who: r.char }, `${r.character ? tl(r.character) + ": " : ""}${name || tl(r.kind)}`); };
    const tr = h("tr", { tabindex: "0", onclick: e => { if (!e.target.closest("button")) go(); }, onkeydown: e => { if (e.key === "Enter" && e.target === tr) go(); } }, h("td", { class: "num" }, r.n + 1), h("td", {}, r.kind), h("td", {}, raw(name)),
      h("td", {}, r.character ? tl(r.character) + (r.costume ? `, ${r.costume}` : "") : ""), h("td", {}, bad.length ? h("span", { class: "tag bad", title: bad.map(f => f.name).join(", ") }, plural(bad.length, "file") + " missing") : h("span", { class: "dim" }, r.files[0] ? r.files[0].name : "")),
      h("td", { class: "act" }, r.costume && !r.problem && !r.broken ? btn("Number", () => run(() => moveCostume(r)), "small") : "", r.texts.length && !r.problem && !r.broken ? btn("Names", () => texts(r), "small") : "", btn("Delete", async () => { if (await ask("Delete record", `"${name || r.kind}" leaves this DLC. Its files are kept in the "removed" folder inside RES.`, "Delete")) edit("dlc_delete", { n: r.n }, "Record deleted"); }, "small")));
    if (r.n === S.goto) { S.goto = null; setTimeout(() => { go(); tr.scrollIntoView({ block: "center" }); }); }
    return tr;
  };
  const fill = () => fillRows(body, note, d.rows.filter(r => has(r.texts.length ? r.texts.flat().join("\n") : title(r), f.name) && (f.char === "" || r.char === +f.char) && (f.number === "" || r.costume === +f.number)), draw, r => r.length ? `${r.length} of ${plural(d.rows.length, "record")}.` : "Nothing matches these filters.");
  const common = n => { const m = {}; costumes.filter(r => r.costume === n).forEach(r => { const t = title(r); m[t] = (m[t] || 0) + 1; }); return Object.entries(m).sort((a, b) => b[1] - a[1])[0][0]; };
  fill();
  put(root, h("div", { class: "bar filter" }, filterText("Name", f, "name", fill), people.length ? filterList("Character", f, "char", [["", "All characters"], ...whos.map(i => [i, S.chars[i].name])], fill) : "", costumes.length ? [filterList("Costume number", f, "number", [["", "Any number"], ...nos.map(n => [n, `${n}  ${common(n)}`])], fill)] : "", btn("Clear", () => { Object.assign(f, { name: "", char: "", number: "" }); render(); }, "small")), note,
  h("table", {}, h("thead", {}, h("tr", {}, ["No.", "Kind", "Name", "Character", "Files", ""].map(x => h("th", {}, x)))), body));
}
const noRigb = "Without a RIGB file, the most common one in your RES is used. Almost all costumes share it.";
/* the DLCs whose numbers are kept free: the built-in list and the ones that the person adds */
async function knownDialog() {
  let list = await call("known");
  for (;;) {
    const v = await dialog(c => [h("h2", {}, "Known DLCs"), h("p", {}, "The program never offers the numbers of these DLCs, even if they are not in your RES. Add the control file of any other DLC that you want to respect."),
      h("div", { class: "list" }, h("table", {}, h("thead", {}, h("tr", {}, ["ID", "Name", "Contents", ""].map(x => h("th", {}, x)))), h("tbody", {}, [...list].reverse().sort((a, b) => b.mine - a.mine).map(x => h("tr", {}, h("td", {}, x.number), h("td", {}, x.name ? raw(x.name) : x.official ? "official DLC" : ""), h("td", { class: "dim" }, contents(x.kinds)), h("td", { class: "act" }, x.mine ? btn("Remove", () => c({ key: x.key }), "small") : "")))))),
      h("div", { class: "foot" }, btn("Add a control file", () => c({ add: true })), btn("Close", () => c(), "main", { autofocus: true }))]);
    if (!v) return render();
    try {
      if (v.key) { list = await call("known_remove", { key: v.key }); toast("Removed from the list"); }
      else {
        const path = await pick({ title: "Control file of the DLC (316880E.bin)", exts: "e.bin j.bin t.bin", key: "known" });
        if (!path) continue;
        const name = await dialog(c => { const i = h("input", { maxLength: 60, onkeydown: e => { if (e.key === "Enter" && i.value.trim()) c(i.value); } }); return [h("h2", {}, "Name of the DLC"), h("p", { class: "dim" }, raw(path)), field("Name", i), h("div", { class: "foot" }, btn("Cancel", () => c()), btn("Add", () => i.value.trim() ? c(i.value) : i.focus(), "main"))]; });
        if (!name) continue;
        list = await call("known_add", { path, name }); toast("Its numbers are reserved now");
      }
    } catch (e) { toast(e.message, true); }
  }
}
/* give a costume of the open DLC another number or character */
async function moveCostume(r) {
  const first = await call("dlc_numbers", { n: r.n }), name = r.texts[0] ? r.texts[0][0] : "";
  const v = await dialog(c => {
    const who = h("select", {}, S.chars.map((x, i) => h("option", { value: i, selected: i === first.char }, x.name))), no = h("select"), warn = h("p", { class: "warn" }), go = btn("Change number", () => c({ char: +who.value, number: +no.value }), "main");
    const fill = q => { no.replaceChildren(...q.free.map(n => h("option", { value: n, selected: n === q.best }, n))); go.disabled = !q.free.length; warn.textContent = tl(q.char === first.char ? "" : "The model was made for another character: it can look wrong or move badly."); };
    let asked = 0;
    who.onchange = async () => { const me = ++asked; go.disabled = true; try { const q = await call("dlc_numbers", { n: r.n, char: +who.value }); if (me === asked) fill(q); } catch (e) { toast(e.message, true); } };
    fill(first);
    return [h("h2", {}, "Change the costume number"), h("p", {}, raw(`${tl(r.character)}, ${r.costume}: ${name}`)), field("Character", who), field("Costume number", no), h("p", { class: "dim" }, "Only free numbers are listed. Its files change their names too."), warn, h("div", { class: "foot" }, btn("Cancel", () => c()), go)];
  });
  if (!v) return;
  S.dlc = await call("dlc_move", { n: r.n, ...v }); toast(`Costume moved to number ${v.number}`);
  if (S.dlc.result.shared) toast("Another DLC used the same files, so both now show the same model. If it is the wrong one, install that DLC again.");
  render();
}
/* every DLC costume number of every character, used or free, across all the control files */
async function slotsView(root, files, addCostume, create) {
  const f = S.sf, letters = ["E", "J", "T"].filter(l => files.some(x => x.letter === l));
  if (!letters.length) return put(root, h("p", {}, "There are no control files in RES yet."), btn("New control file", create, "main"));
  if (!letters.includes(f.letter)) f.letter = S.dlc && letters.includes(S.dlc.letter) ? S.dlc.letter : letters[0];
  const data = await call("dlc_slots", { letter: f.letter }), at = {}, rows = [];
  data.used.forEach(u => (at[u.char + "/" + u.number] ||= []).push(u));
  const loose = Object.fromEntries(data.loose.map(x => [x.char + "/" + x.number, x.file])), kept = Object.fromEntries(data.kept.map(x => [x.char + "/" + x.number, x]));
  S.chars.forEach((_, char) => { for (let number = char >= 77 ? 25 : 9; number <= 48; number++) { const k = char + "/" + number, u = at[k]; if (u) u.forEach(x => rows.push({ ...x, twice: u.length > 1 })); else rows.push({ char, number, free: !loose[k] && !kept[k], loose: loose[k], kept: kept[k] }); } });
  const body = h("tbody"), note = h("p", { class: "dim", "aria-live": "polite" });
  const draw = r => {
    const who = S.chars[r.char].name, usual = data.names[r.number] || "", label = `${who}, costume ${r.number}: ${r.name}`;
    const cells = [h("td", { class: "num" }, r.number), h("td", {}, who)];
    if (r.loose) return h("tr", {}, cells, h("td", { colSpan: 2 }, h("span", { class: "tag warn" }, "file without DLC"), " ", h("span", { class: "dim" }, r.loose)), h("td"));
    if (r.kept) return h("tr", {}, cells, h("td", { class: "dim" }, h("span", { class: "tag" }, "reserved"), " ", raw(r.kept.name)), h("td", { class: "dim" }, r.kept.control), h("td"));
    if (r.free) return h("tr", {}, cells, h("td", { class: "dim" }, "Free", usual ? ` (usually ${usual})` : ""), h("td"), h("td", { class: "act" }, btn("Add", () => addCostume({ letter: f.letter, char: r.char, number: r.number }), "small")));
    const go = () => { root.querySelectorAll("tr.on").forEach(x => x.classList.remove("on")); tr.classList.add("on"); r.data ? preview({ path: r.data, who: r.char }, label) : toast("The data file of this costume is missing", true); };
    const tr = h("tr", { tabindex: "0", onclick: e => { if (!e.target.closest("button")) go(); }, onkeydown: e => { if (e.key === "Enter" && e.target === tr) go(); } }, cells, h("td", {}, raw(r.name)), h("td", {}, h("span", { class: "dim" }, r.control), r.twice ? [" ", h("span", { class: "tag bad", title: "Two control files use this number" }, "repeated")] : "", r.data ? "" : [" ", h("span", { class: "tag bad" }, "file missing")]),
      h("td", { class: "act" }, r.twice ? btn("Number", () => run(async () => { S.dlc = await call("dlc_open", { path: r.path }); const x = S.dlc.rows[r.record]; if (x.broken) throw new Error("Repair this file first: its texts are in another format"); await moveCostume(x); }), "small") : "", btn("Open", () => run(async () => { S.dlc = await call("dlc_open", { path: r.path }); S.goto = r.record; Object.assign(S.df, { name: "", char: "", number: "" }); f.on = false; render(true); }), "small")));
    return tr;
  };
  const show = { "": () => true, free: r => r.free, used: r => !r.free && !r.kept, kept: r => !!r.kept, twice: r => r.twice };
  const fill = () => fillRows(body, note, rows.filter(r => (f.char === "" || r.char === +f.char) && (f.number === "" || r.number === +f.number) && show[f.show](r) && (!f.name.trim() || (r.name != null && has(r.name, f.name)))), draw,
    r => { const n = r.filter(x => x.free).length, k = r.filter(x => x.kept).length; return r.length ? k ? `${plural(r.length, "slot")}: ${r.length - n - k} in use, ${k} reserved, ${n} free.` : `${plural(r.length, "slot")}: ${r.length - n} in use, ${n} free.` : "Nothing matches these filters."; });
  fill();
  put(root, data.errors.map(e => h("p", { class: "bad" }, e)), h("div", { class: "bar filter" },
    letters.length > 1 ? filterList("Language", f, "letter", letters.map(l => [l, `${LETTER[l]} (${l})`]), () => render()) : "",
    filterText("Costume name", f, "name", fill), filterList("Character", f, "char", [["", "All characters"], ...S.chars.map((x, i) => [i, x.name])], fill),
    filterList("Costume number", f, "number", [["", "Any number"], ...Array.from({ length: 40 }, (_, i) => [i + 9, `${i + 9}${data.names[i + 9] ? "  " + data.names[i + 9] : ""}`])], fill),
    filterList("Show", f, "show", [["", "Used and free"], ["free", "Free slots"], ["used", "Used slots"], ["kept", "Reserved slots"], ["twice", "Repeated"]], fill), btn("Clear", () => { Object.assign(f, { name: "", char: "", number: "", show: "" }); render(); }, "small"), btn("Known DLCs", act(knownDialog), "small")), note,
  data.kept.length ? h("p", { class: "dim" }, "Reserved: an official DLC or a known pack that is not in your RES uses that number. It is kept for it, so that your DLC never repeats or replaces its files.") : "",
  h("table", {}, h("thead", {}, h("tr", {}, ["No.", "Character", "Costume name", "Control file", ""].map(x => h("th", {}, x)))), body));
}

/* translate J -> E --------------------------------------------------------------------------- */
const STATUS = { existing: ["from your E file", "good"], paired: ["from your files", "good"], second: ["its English title", "good"], glossary: ["glossary", "good"], same: ["already Latin", "good"], partial: ["needs translation", "bad"] };
async function translateTab(root) {
  put(root, h("h3", {}, "Compare and convert to English"), h("p", {}, "Renaming a J or T file to E can crash the game and crashes the old DLC tool: English files hold three texts per item and use other data file names. This converts the file, fills in the names and copies its data files."));
  const load = async p => { S.compare = p; render(); };
  put(root, h("div", { class: "bar" }, btn(S.compare ? "Choose another file" : "Choose J or T file", async () => { const p = await pick({ title: "Control file ending in J or T, or an E file that was renamed", exts: "j.bin t.bin e.bin", key: "res" }); if (p) load(p); }, S.compare ? "" : "main"), S.compare && h("span", { class: "dim" }, S.compare)));
  if (!S.compare) return;
  let d;
  try { d = await call("compare", { path: S.compare }); } catch (e) { return put(root, h("p", { class: "bad" }, e.message)); }
  if (d.letter === "E") return put(root, issues((await call("dlc_check", { path: S.compare })).issues), h("p", {}, "This file already has the English layout. Edit its names in the DLC tab."));
  if (d.renamed) put(root, h("div", { class: "issue" }, h("span", { class: "tag bad" }, "can crash"), h("p", {}, `This is a ${LETTER[d.letter]} file that was renamed to E. Converting repairs it; the present file is kept as .bak.`)));
  if (d.skipped.length) put(root, h("div", { class: "issue" }, h("span", { class: "tag warn" }, "warning"), h("p", {}, `${plural(d.skipped.length, "record")} of a kind this tool does not know (${d.skipped.slice(0, 5).map(x => x + 1).join(", ")}). This file cannot be converted safely.`)));
  const cjk = /[\u3040-\u30ff\u3400-\u9fff]/, count = h("span", {});
  const update = () => { const n = d.rows.filter(r => cjk.test(r.text) || !r.text.trim()).length; count.textContent = tl(n ? `${plural(n, "name")} left to translate` : "Everything is translated"); count.className = n ? "warn" : "good"; go.disabled = !!n || !!d.skipped.length; };
  const go = btn(d.renamed ? "Repair file" : "Create English file", act(async () => {
    if (d.target_exists && !d.renamed && !await ask("Replace English file", `${d.target} exists. It is replaced, and the first version is kept as .bak.`, "Replace")) return;
    const r = await call("convert", { path: S.compare, rows: d.rows });
    toast(`English file saved: ${plural(r.records, "record")}, ${plural(r.copied, "data file")} copied`);
    put(root, h("h3", {}, "Result"), h("p", {}, r.target), issues(r.issues));
    S.dlc = null; root.lastElementChild.scrollIntoView();
  }), "main");
  put(root, h("div", { class: "bar" }, go, count));
  const twin = {};
  put(root, h("table", {}, h("thead", {}, h("tr", {}, ["No.", "Kind", LETTER[d.letter], "English", "Source"].map(x => h("th", {}, x)))), h("tbody", {}, d.rows.map(r => {
    const [t, c] = STATUS[r.status], tag = h("span", { class: "tag " + c }, t);
    const i = h("input", { value: r.text, maxLength: LONG.includes(r.kind) && r.part ? 255 : NAME.limit, "aria-label": "English for " + r.source, oninput: () => {
      r.text = i.value; const left = cjk.test(r.text) || !r.text.trim(); tag.textContent = tl(left ? "needs translation" : "edited"); tag.className = "tag " + (left ? "bad" : "good"); update();
    }, onchange: () => twin[r.source].forEach(o => { if (o.i !== i && (cjk.test(o.i.value) || !o.i.value)) { o.i.value = i.value; o.i.dispatchEvent(new Event("input")); } }) });
    (twin[r.source] ||= []).push({ i });
    return h("tr", {}, h("td", { class: "num" }, r.record + 1), h("td", {}, r.costume ? `${r.kind} ${r.costume[1]}` : r.kind), h("td", {}, raw(r.source)), h("td", {}, i), h("td", {}, tag));
  }))));
  update();
}

/* game data ------------------------------------------------------------------------------------- */
async function backupsView(root) {
  let b;
  put(root, h("h3", {}, "Backups of the game files"));
  try { b = await call("backups"); } catch (e) { return put(root, h("p", { class: "bad" }, e.message)); }
  if (!b.files.length) return put(root, h("p", { class: "dim" }, "Empty. Each time a file inside LINKDATA is replaced, a copy of it is kept here."));
  const back = (f, version) => run(async () => { const r = await call("restore", { number: f.number, version }); toast(r.how === "same" ? "That version is in the game already" : version ? `File ${f.number}: earlier version restored` : `File ${f.number}: original restored`); render(); });
  const versions = async f => {
    const v = await dialog(c => [h("h2", {}, `Versions of file ${f.number}`), h("p", {}, "Restoring one keeps the present version here too."), h("table", {}, h("tbody", {}, f.versions.map((x, i) => h("tr", {}, h("td", {}, i ? x.what : "Original"), h("td", { class: "dim" }, `${size(x.size)}, kept ${x.when}`),
      h("td", { class: "act" }, btn("Preview", () => c({ see: x }), "small", { disabled: x.missing }), btn("Restore", () => c({ version: i }), "small", { disabled: x.missing })))))), h("div", { class: "foot" }, btn("Close", () => c()))]);
    if (v && v.see) preview({ path: v.see.path }, `File ${f.number}, ${v.see === f.versions[0] ? "original" : v.see.what}`); else if (v) back(f, v.version);
  };
  put(root, h("p", { class: "dim" }, b.folder), h("table", {}, h("thead", {}, h("tr", {}, ["File", "In the game now", "Kept", ""].map(x => h("th", {}, x)))), h("tbody", {}, b.files.map(f => h("tr", {}, h("td", { class: "num" }, f.number), h("td", {}, f.changed ? f.last || "Changed" : h("span", { class: "good" }, "Original")), h("td", { class: "dim" }, plural(f.versions.length, "version")),
    h("td", { class: "act" }, btn("Versions", () => versions(f), "small"), btn("Restore original", () => back(f, 0), "small", { disabled: !f.changed })))))),
    h("div", { class: "bar" }, btn("Restore all originals", act(async () => { if (!await ask("Restore all originals", "Every file replaced inside LINKDATA goes back to its original. The replaced versions stay in the backups. Close the game first.", "Restore")) return; const r = await call("undo_import"); toast(`${plural(r.files, "file")} restored${r.freed ? `, ${size(r.freed)} freed` : ""}`); render(); }), "", { disabled: !b.files.some(f => f.changed) })));
}
const audioPart = () => S.part === "audio";
async function gameTab(root) {
  const go = (part, text) => h("button", { type: "button", "aria-pressed": audioPart() === (part === "audio"), onclick: () => { S.part = part; render(true); } }, text);
  put(root, h("h2", {}, "Game data"), h("div", { class: "parts", role: "group", "aria-label": "Game data" }, go("files", "Files of the game"), go("audio", "Audio and compression")));
  if (audioPart()) return audioTools(root);
  if (!S.settings.game) return put(root, ...needGame("Choose the game folder to extract and import files."));
  let g;
  try { g = await call("game_info"); } catch (e) { return put(root, h("p", { class: "bad" }, e.message)); }
  put(root, h("p", { class: "dim" }, `Dynasty Warriors 8 ${g.version}, files 0 to ${g.count - 1}.`));
  const num = v => h("input", { type: "number", min: 0, max: g.count - 1, value: v }), a = num(0), b = num(0), tex = h("input", { type: "checkbox" });
  const [fo, out] = pathField("Output folder", { title: "Output folder", mode: "dir", key: "extract" }, S.settings.last_extract || "");
  a.onchange = () => { if (+b.value < +a.value) b.value = a.value; };
  const extract = (first, last) => act(async () => {
    if (!out.value) throw new Error("Choose the output folder");
    const r = await call("extract", { first, last, output: out.value, textures: tex.checked });
    toast(`${plural(r.files, "file")} extracted${r.textures ? `, ${plural(r.textures, "texture")}` : ""}`);
    if (r.error_count) toast(`${plural(r.error_count, "file")} failed. First: ${r.errors[0]}`, true);
  });
  put(root, h("h3", {}, "Extract"), field("First file number", a), field("Last file number", b), fo, h("label", { class: "chk" }, tex, "Also extract the textures as DDS"),
    h("div", { class: "bar" }, h("button", { class: "btn main", onclick: e => extract(+a.value, +b.value)(e) }, "Extract"), btn("Preview first file", () => preview({ game: +a.value }, "File " + a.value))));
  put(root, h("h3", {}, "Replace many textures at once"), h("p", { class: "dim" }, "For DDS or PNG files with names like 0008-114.dds: game file 8, texture 114. Every file is checked before anything is changed, and the game file is copied to the backups first."), h("div", { class: "bar" }, btn("Choose DDS or PNG files", async () => {
    const files = await pick({ title: "Textures of one game file", mode: "files", exts: ".dds " + PICTURES, key: "dds" });
    if (!files) return;
    run(async () => {
      let args, r;
      const tryIt = async n => { args = await batchPictures(files, n); return args && call("dds_batch", args); };
      try { r = await tryIt(); } catch (e) {
        if (!await ask("They do not fit that file", [tl(e.message), ". ", tl("The pack may be for another version of the game, where the file has another number. The tool can look for the file where all of them fit. It takes a few minutes.")], "Look for it")) return;
        const n = await findTextures(files);
        if (n == null) return;
        r = await tryIt(n);
      }
      if (!args) return;
      let apply = "yes";
      if (r.ambiguous) apply = await firstNumber();
      else if (!await ask("Replace textures", `${plural(r.count, "texture")} of file ${r.number} of the game are replaced. All of them have the right size and format.`, "Replace")) return;
      if (!apply) return;
      await call("dds_batch", { ...args, apply }); toast(`${plural(r.count, "texture")} replaced in file ${r.number}. The old file is in the backups`); render();
    });
  })));
  const n = num(16133), [fi, src] = pathField("File to import", { title: "File to import", exts: ".data .bin", key: "extract" });
  put(root, h("h3", {}, "Import"), h("p", { class: "dim" }, "The new file can be larger than the original. The file that it replaces is copied to the backups first."), field("File number", n), fi,
    h("div", { class: "bar" }, btn("Import", act(async () => {
      if (!src.value) throw new Error("Choose the file to import");
      if (!await ask("Import into the game", `File ${n.value} of the game is replaced by ${src.value}.`, "Import")) return;
      const r = await call("import", { number: +n.value, source: src.value }); toast(r.changed ? `Imported ${size(r.size)} as file ${n.value}. The old one is in the backups` : "The game already has that same file"); render();
    }), "main")));
  await backupsView(root);
}

/* audio and compression ---------------------------------------------------------------------------- */
async function audioTools(root) {
  const kinds = { ogg: "Music to OGG", kvs: "Music to KVS", bin: "Music to BIN (for DLC)", decompress: "Decompress game files", compress: "Compress game files" };
  const what = h("select", {}, Object.entries(kinds).map(([k, v]) => h("option", { value: k }, v))), loop = h("input", { type: "number", min: 0, value: 0 });
  let files = [];
  const list = h("input", { readOnly: true, value: tl("No files chosen") });
  const [fo, out] = pathField("Output folder", { title: "Output folder", mode: "dir", key: "convert" }, S.settings.last_convert || "");
  put(root, h("p", {}, "OGG, KVS and BIN files can be converted in any direction, several at a time."), field("Conversion", what), field("Files", list, btn("Browse", async () => {
    const p = await pick({ title: "Files to convert", mode: "files", key: "audio", exts: what.value.endsWith("compress") ? "" : ".ogg .kvs .bin .data" }); if (p) { files = p; list.value = tl(plural(p.length, "file")) + ": " + p.map(x => x.split(/[\\/]/).pop()).join(", "); }
  })), fo, field("Loop start (sample)", loop), h("p", { class: "dim" }, "Loop start is used when converting from OGG. At 44100 Hz, one second is 44100 samples."), h("div", { class: "bar" }, btn("Convert", act(async () => {
    if (!files.length) throw new Error("Choose the files to convert");
    if (!out.value) throw new Error("Choose the output folder");
    const r = await call("convert_files", { files, output: out.value, action: what.value, loop: +loop.value || 0 });
    if (r.files) toast(`${plural(r.files, "file")} converted`);
    if (r.error_count) toast(`${plural(r.error_count, "file")} failed. First: ${r.errors[0]}`, true);
  }), "main")));
}

/* saves ------------------------------------------------------------------------------------------------ */
async function savesTab(root) {
  put(root, h("h2", {}, "Saves"), h("p", {}, "Choose a save.dat to edit it or to convert it for another version of the game."));
  const info = await call("save_info", { path: S.save || "" }).catch(e => { toast(e.message, true); S.save = ""; return call("save_info", {}); });
  put(root, h("div", { class: "bar" }, btn(S.save ? "Choose another save" : "Choose save.dat", async () => { const p = await pick({ title: "Save file", exts: ".dat .bak", key: "save" }); if (p) { S.save = p; render(); } }, S.save ? "" : "main"), S.save && h("span", { class: "dim" }, S.save)));
  const learn = async () => {
    const p = await pick({ title: "Any save.dat from the Japanese version", exts: ".dat .bak", key: "save" });
    if (p) run(async () => { await call("save_learn", { path: p }); toast("Japanese version learned"); render(); });
  };
  if (S.save) {
    put(root, h("div", { class: "issue" }, h("span", { class: "tag " + (info.version ? "good" : "warn") }, info.version ? "recognized" : "unknown"), h("p", {}, info.version ? info.name + ". The check in the file is correct." : "This save is damaged or comes from a version the tool has not learned.")));
    if (info.version) {
      const to = h("select", {}, info.versions.filter(v => v.id !== info.version).map(v => h("option", { value: v.id }, v.name)));
      put(root, h("h3", {}, "Convert to another version"), h("p", {}, "Writes a copy that the other version can load. Progress stays the same."), field("Convert to", to), h("div", { class: "bar" }, btn("Convert save", act(async () => {
        const output = await pick({ title: "Save the converted file as", mode: "save", key: "saveout", exts: ".dat", name: "save.dat" });
        if (!output) return;
        const r = await call("save_convert", { path: S.save, target: to.value, output }); toast(`Saved for ${r.to}`);
      }), "main")));
    }
  }
  if (S.save && info.version) await saveEditor(root);
  if (!info.versions.some(v => v.id === "japanese")) put(root, h("h3", {}, "Japanese version"), h("p", {}, "Each version encrypts its saves with its own key. The English and Chinese keys are known. For Japanese, give the tool any save.dat from that version once and it works out the key."), btn("Learn version from a Japanese save", learn));
}

/* tabs --------------------------------------------------------------------------------------------------- */
const STATS = [["level", "Level"], ["command", "Command"], ["life", "Life"], ["attack", "Attack"], ["defense", "Defense"], ["dash", "Dash"], ["dive", "Dive"], ["sprint", "Shadow Sprint"], ["whirlwind", "Whirlwind"]];
async function saveEditor(root) {
  let d;
  put(root, h("h3", {}, "Edit this save"));
  try { d = await call("save_chars", { path: S.save }); } catch (e) { return put(root, h("p", { class: "bad" }, e.message)); }
  const changes = {}, inputs = {}, note = h("span", { class: "dim", "aria-live": "polite" }), stages = h("input", { type: "checkbox", onchange: () => update() });
  const save = btn("Save changes", act(async () => {
    if (!await ask("Save changes", `${S.save} is changed. Close the game first. The first version is kept as .bak.`, "Save")) return;
    root.inert = true;                          // nothing can be typed until the new list is in place
    try { await call("save_edit", { path: S.save, changes, stages: stages.checked }); } catch (e) { root.inert = false; throw e; }
    toast("Save changed"); await render();
  }), "main", { disabled: true });
  const update = () => {
    let bad = 0, n = 0;
    for (const i in changes) { if (Object.keys(changes[i]).length) n++; else delete changes[i]; for (const k in changes[i]) { const v = changes[i][k], [a, b] = d.limits[k]; if (!Number.isInteger(v) || v < a || v > b) bad++; } }
    note.textContent = tl(bad ? "Some numbers are outside the limits" : n ? `${plural(n, "character")} changed` : ""); note.className = bad ? "bad" : "dim";
    save.disabled = bad || (!n && !stages.checked);
  };
  const set = (i, k, v) => { const c = changes[i] ||= {}; if (v === d.characters[i][k]) delete c[k]; else c[k] = v; const [a, b] = d.limits[k], e = inputs[i][k]; if (+e.value !== v) e.value = v; Number.isInteger(v) && v >= a && v <= b ? e.removeAttribute("aria-invalid") : e.setAttribute("aria-invalid", "true"); };
  const max = i => { STATS.forEach(([k]) => set(i, k, d.limits[k][1])); };
  const rows = d.characters.map((c, i) => { inputs[i] = {}; return h("tr", {}, h("td", {}, c.name), STATS.map(([k, t]) => h("td", {}, inputs[i][k] = h("input", { type: "number", min: d.limits[k][0], max: d.limits[k][1], value: c[k], "aria-label": `${tl(c.name)}: ${tl(t)}`, oninput: e => { set(i, k, e.target.value === "" ? NaN : +e.target.value); update(); } }))), h("td", { class: "act" }, btn("Max", () => { max(i); update(); }, "small", { title: "Highest values for " + c.name }))); });
  const find = { who: "" }, box = filterText("Find character", find, "who", () => rows.forEach((r, i) => r.hidden = !has(d.characters[i].name + " " + tl(d.characters[i].name), find.who)));
  put(root, h("p", { class: "dim" }, "Limits: " + STATS.map(([k, t]) => `${Lang.id === "en" ? t.toLowerCase() : tl(t)} ${d.limits[k][1]}`).join(", ") + "."),
    h("label", { class: "chk" }, stages, "Unlock all stages"), h("div", { class: "bar filter" }, box, btn("Max all characters", () => { rows.forEach((r, i) => max(i)); update(); }), save, note),
    h("div", { class: "wide" }, h("table", { class: "stats" }, h("thead", {}, h("tr", {}, ["Character", ...STATS.map(x => x[1]), ""].map(x => h("th", {}, x)))), h("tbody", {}, rows))));
}
/* mods: unofficial DLC folders ------------------------------------------------------------ */
const KIND = { crash: ["can fail", "bad"], clash: ["clash", "bad"], replace: ["replaces", "warn"], fix: ["to repair", "warn"], known: ["possible clash", "warn"], info: ["note", "dim"] };
const LANG = { T: "Chinese (T)", J: "Japanese (J)", E: "English (E)" };
const contents = k => Object.entries(Object.entries(k).reduce((o, [n, v]) => (n = n.startsWith("unknown") ? "unknown" : n, o[n] = (o[n] || 0) + v, o), {})).map(([n, v]) => n.startsWith("unknown") ? `${v} of another kind` : n === "music" ? `${v} music` : plural(v, n)).map(tl).join(", ") || "Empty";
async function modsTab(root) {
  put(root, h("h2", {}, "Mods"), h("p", {}, "Unofficial DLC: a RES folder with costumes, music or weapons. The tool looks inside first, tells you what clashes, and can take it out again."));
  if (!S.settings.game) return put(root, ...needGame("Choose the game folder. Mods are copied to its RES folder."));
  let list;
  try { list = await call("mods"); } catch (e) { return put(root, h("p", { class: "bad" }, e.message)); }
  const open = async (title, opts) => {
    const path = await pick({ title, key: "mod", ...opts });
    if (!path) return;
    run(async () => {
      toast("Looking inside the mod…");
      const r = await call("mod_open", { path }); if (r.map) return mapModInstall(r.map);
      const one = r.folders.length === 1 ? r.folders[0] : await dialog(c => [h("h2", {}, "Which folder?"), h("p", {}, "This mod has more than one folder with DLC files. Install one at a time."), h("div", { class: "files", style: "height:auto;max-height:40vh" }, r.folders.map(f => h("button", { onclick: () => c(f) }, f.short === "." ? f.name : f.short))), h("div", { class: "foot" }, btn("Cancel", () => c()))]);
      if (one) await modInstall(one); else await call("mod_cancel");
    });
  };
  put(root, h("div", { class: "bar" }, btn("Install from a folder", () => open("Folder of the mod", { mode: "dir" }), "main"), btn("Install from ZIP, 7Z or RAR", () => open("Mod file", { exts: ".zip .7z .rar" })), btn("Check my RES folder", act(async () => { S.audit = await call("audit"); render(); }))));
  put(root, h("h3", {}, "Installed with this tool"));
  if (!list.mods.length) put(root, h("p", { class: "dim" }, "None yet. For a mod that you copied by hand, install it again and mark its files as part of the mod: then you can uninstall it."));
  else put(root, h("table", {}, h("thead", {}, h("tr", {}, ["Mod", "Control files", "Files", ""].map(x => h("th", {}, x)))), h("tbody", {}, list.mods.slice().reverse().map(m => h("tr", {}, h("td", {}, raw(m.name), m.off ? [" ", h("span", { class: "tag warn" }, "off")] : "", m.info.author ? h("div", { class: "dim" }, `Made by ${m.info.author}`) : "", m.info.description ? h("div", { class: "dim said" }, raw(m.info.description)) : ""), h("td", { class: "dim" }, m.controls.join(", ")), h("td", {}, m.files),
    h("td", { class: "act" }, btn(m.off ? "Turn on" : "Turn off", act(() => modSwitch(m)), "small"), btn("Uninstall", async () => {
      if (!await ask("Uninstall mod", m.off ? `"${m.name}" is off. Its files are deleted from this tool.` : `"${m.name}" leaves the RES folder and the files that it replaced come back. Close the game first.`, "Uninstall")) return;
      run(async () => { const r = await call("mod_uninstall", { ident: m.id }); S.dlc = null; S.audit = null; toast(`${m.name} uninstalled`); if (r.kept) toast(`${plural(r.kept, "file")} changed after installing. Your version is kept in ${r.folder}`); render(); });
    }, "small")))))), h("p", { class: "dim" }, "A mod that is off leaves RES, but its files stay here. Turn mods off one by one to find which one fails."));
  mapModsView(root, list.maps || []);
  if (S.audit) auditView(root, S.audit);
  await copiesView(root);
}
/* maps with other textures ----------------------------------------------------------------- */
function mapModsView(root, maps) {
  if (!maps.length) return;
  put(root, h("h3", {}, "Maps with other textures"), h("table", {}, h("thead", {}, h("tr", {}, ["Mod", "Map", "Textures", ""].map(x => h("th", {}, x)))), h("tbody", {}, maps.slice().reverse().map(m => h("tr", {}, h("td", {}, raw(m.name), m.off ? [" ", h("span", { class: "tag warn" }, "off")] : "", m.info.author ? h("div", { class: "dim" }, `Made by ${m.info.author}`) : "", m.info.description ? h("div", { class: "dim said" }, raw(m.info.description)) : ""), h("td", {}, raw(m.place ? tl(m.place) : tl(`Map ${m.map + 1}`))), h("td", {}, m.count),
    h("td", { class: "act" }, btn(m.off ? "Turn on" : "Turn off", act(async () => { toast("Copying…"); const r = await call("map_mod_on", { ident: m.id, on: m.off }); mapGone(); toast(m.off ? `${m.name} is on` : `${m.name} is off`); keptOnes(r); render(); }), "small"), btn("Uninstall", async () => {
      if (!await ask("Uninstall mod", m.off ? `"${m.name}" is off. Its files are deleted from this tool.` : `"${m.name}" leaves the game and the textures that it replaced come back. Close the game first.`, "Uninstall")) return;
      run(async () => { toast("Copying…"); const r = await call("map_mod_uninstall", { ident: m.id }); mapGone(); toast(`${m.name} uninstalled`); keptOnes(r); render(); });
    }, "small")))))));
}
const keptOnes = r => { if (r.left) toast(`${plural(r.left, "texture")} changed afterwards: they were left as they are`); };
const mapGone = () => { if (typeof Scene !== "undefined") Scene.stale = true; };            // the Scene opens the map again
async function mapModInstall(m) {
  const place = m.place ? tl(m.place) : tl(`Map ${m.map + 1}`);
  const name = await dialog(c => { const i = h("input", { value: m.info.name || place, maxLength: 80 }); return [h("h2", {}, "Install a map mod"), field("Name in this tool", i), m.info.author && h("p", {}, `Made by ${m.info.author}`), m.info.description && h("p", { class: "said" }, raw(m.info.description)),
    h("p", {}, `New textures for ${place}: ${m.count}.`), m.names.length > 0 && h("p", { class: "dim" }, raw(m.names.map(n => tl(n)).join(", ") + (m.count > m.names.length ? "…" : ""))), m.clash.map(n => h("div", { class: "issue" }, h("span", { class: "tag warn" }, "warning"), h("p", {}, `It changes some of the textures of ${n}. The one that you install now is seen.`))),
    h("p", { class: "dim" }, "What it replaces is kept and comes back on uninstalling. Close the game first."), h("div", { class: "foot" }, btn("Cancel", () => c()), btn("Install", () => c(i.value.trim() || place), "main"))]; });
  if (!name) return;
  toast("Copying…"); const r = await call("map_mod_install", { path: m.path, name }); mapGone(); toast(`${name} installed: ${plural(r.count, "texture")}`); render();
}
async function modSwitch(m) {
  let free = false;
  if (m.off) {
    const p = await call("mod_clashes", { ident: m.id }), bad = p.notes.filter(n => n.level === "clash");
    if (bad.length) { const v = await clashAsk("Turn on", bad); if (!v) return; free = v === "free"; }
  }
  const r = await call("mod_on", { ident: m.id, on: m.off, free });
  S.dlc = null; S.audit = null; toast(m.off ? `${m.name} is on` : `${m.name} is off`); tellMoved(r); render();
}
const clashAsk = (yes, bad) => dialog(c => [h("h2", {}, "It clashes with your RES"), bad.map(n => h("div", { class: "issue" }, h("span", { class: "tag bad" }, "clash"), h("p", {}, n.text))), h("p", { class: "dim" }, "With free numbers, the costumes that clash move to numbers that nobody uses. Music, weapons and wallpapers do not move."),
  h("div", { class: "foot" }, btn("Cancel", () => c()), btn(yes, () => c("yes")), btn("Use free numbers", () => c("free"), "main"))]);
const tellMoved = r => { if (r.moved && r.moved.length) toast(`Numbers changed: ${r.moved.slice(0, 8).map(x => x.replace(/^[^:]+/, w => tl(w))).join("; ")}${r.moved.length > 8 ? "…" : ""}`); };
/* copies of the whole RES folder */
async function copiesView(root) {
  let r;
  put(root, h("h3", {}, "Copies of your RES folder"));
  try { r = await call("res_info"); } catch (e) { return put(root, h("p", { class: "bad" }, e.message)); }
  put(root, h("div", { class: "bar" }, btn("Copy RES now", act(async () => { toast("Copying…"); await call("res_copy"); toast("The copy is ready"); render(); })), h("span", { class: "dim" }, plural(r.files, "file"), raw(", " + size(r.size)))));
  if (!r.copies.length) return put(root, h("p", { class: "dim" }, "None yet. Make one before you try new mods."));
  put(root, h("table", {}, h("thead", {}, h("tr", {}, ["Copy", "Files", "Size", ""].map(x => h("th", {}, x)))), h("tbody", {}, r.copies.map(x => h("tr", {}, h("td", {}, raw(x.name.slice(4).replace(/ (\d\d)(\d\d)/, " $1:$2"))), h("td", {}, x.files), h("td", {}, size(x.size)), h("td", { class: "act" },
    btn("Restore", act(async () => {
      if (!await ask("Restore RES", `RES goes back to how it was in ${x.name}, with the mods it had. What you have now is copied first. Close the game first.`, "Restore")) return;
      toast("Copying…"); const o = await call("res_restore", { name: x.name }); S.dlc = null; S.audit = null; toast(`RES restored. What you had is in ${o.before}`); render();
    }), "small"), btn("Delete", act(async () => {
      if (!await ask("Delete copy", `${x.name} (${size(x.size)}) is deleted for good.`, "Delete")) return;
      await call("res_delete", { name: x.name }); toast("Copy deleted"); render();
    }), "small")))))));
}
async function modInstall(f, letters) {
  const p = await call("mod_look", { folder: f.path, letters: letters || null });
  const v = await dialog(c => {
    const name = h("input", { value: p.info.name || f.name, maxLength: 80 }), own = h("input", { type: "checkbox" });
    const bad = p.notes.some(n => n.level === "crash" || n.level === "clash"), clash = p.notes.some(n => n.level === "clash"), free = clash || p.notes.some(n => n.level === "known"), end = free => c({ go: name.value.trim() || f.name, own: own.checked, free });
    return [h("h2", {}, "Install mod"), field("Name in this tool", name), p.info.author && h("p", {}, `Made by ${p.info.author}`), p.info.description && h("p", { class: "said" }, raw(p.info.description)),
      p.available.length > 1 && h("div", { class: "bar" }, h("span", {}, "Install the files in"), p.available.map(l => h("label", { class: "chk" }, h("input", { type: "checkbox", checked: p.letters.includes(l), onchange: e => { const n = e.target.checked ? [...p.letters, l] : p.letters.filter(x => x !== l); n.length ? c({ letters: n }) : e.target.checked = true; } }), LANG[l] + (l === p.game ? ", your game" : "")))),
      p.controls.map(x => h("div", { class: "issue" }, h("span", { class: "tag" }, x.name), h("p", {}, contents(x.kinds)))),
      p.notes.map(n => h("div", { class: "issue" }, h("span", { class: "tag " + KIND[n.level][1] }, KIND[n.level][0]), h("p", {}, n.text))),
      !p.notes.length && h("div", { class: "issue" }, h("span", { class: "tag good" }, "ok"), h("p", {}, "No problems and no clashes with your RES.")),
      p.same > 0 && h("label", { class: "chk" }, own, `${plural(p.same, "file")} already in RES. Count as part of this mod, so that uninstalling removes them too`),
      free && h("p", { class: "dim" }, "With free numbers, the costumes that clash move to numbers that nobody uses. Music, weapons and wallpapers do not move."),
      h("p", { class: "dim" }, `${plural(p.files, "file")}, ${size(p.size)}. What gets replaced is kept and comes back on uninstalling.`),
      h("div", { class: "foot" }, btn("Cancel", () => c()), btn(bad ? "Install anyway" : "Install", () => end(false), clash ? "" : "main"), free ? btn("Install with free numbers", () => end(true), clash ? "main" : "") : "")];
  });
  if (v && v.letters) return modInstall(f, v.letters);
  if (!v) return call("mod_cancel");
  toast("Copying…");
  const r = await call("mod_install", { folder: f.path, name: v.go, letters: p.letters, own: v.own, free: v.free });
  S.dlc = null; S.audit = null; toast(`${v.go} installed: ${plural(r.files, "file")}`); tellMoved(r);
  if (r.next && await ask("Finish in English", `${r.next.split(/[\\/]/).pop()} still needs its English names. Do it now?`, "Translate names")) { S.compare = r.next; return tab("translate"); }
  render();
}
function auditView(root, a) {
  const show = c => run(async () => { S.dlc = await call("dlc_open", { path: c.path }); S.sf.on = false; tab("dlc"); });
  const total = a.controls.reduce((n, c) => n + c.issues.length, 0) + a.clashes.length + a.odd.length;
  put(root, h("h3", {}, "Your RES folder"), h("p", {}, `${plural(a.controls.length, "control file")}. `, total ? `${plural(total, "thing")} to look at.` : "No problems found."));
  put(root, a.clashes.map(x => h("div", { class: "issue" }, h("span", { class: "tag bad" }, "clash"), h("p", {}, `${x.a} and ${x.b} both use: ${x.items.slice(0, 8).join("; ")}${x.items.length > 8 ? `, and ${x.items.length - 8} more` : ""}. Two DLCs should not use the same number.`))));
  if (a.clashes.some(x => x.items.some(t => t.startsWith("costume")))) put(root, h("div", { class: "bar" }, btn("Change the repeated numbers", () => { Object.assign(S.sf, { on: true, letter: "", name: "", char: "", number: "", show: "twice" }); tab("dlc"); })));
  put(root, a.odd.length ? h("div", { class: "issue" }, h("span", { class: "tag warn" }, "wrong name"), h("p", {}, `The game does not read these files: ${a.odd.slice(0, 12).join(", ")}${a.odd.length > 12 ? "…" : ""}`)) : "");
  put(root, a.loose.length ? h("div", { class: "issue" }, h("span", { class: "tag dim" }, "not used"), h("p", {}, `${plural(a.loose.length, "data file")} (${size(a.loose_size)}) that no control file names: ${a.loose.slice(0, 12).join(", ")}${a.loose.length > 12 ? "…" : ""}`)) : "");
  put(root, h("table", {}, h("thead", {}, h("tr", {}, ["Control file", "Contents", "Problems", ""].map(x => h("th", {}, x)))), h("tbody", {}, a.controls.map(c => h("tr", {}, h("td", {}, c.name), h("td", {}, contents(c.kinds)), h("td", {}, c.issues.length ? c.issues.map(i => h("div", {}, h("span", { class: "tag " + (i.level === "crash" ? "bad" : "warn") }, i.level === "crash" ? "can crash" : "warning"), " ", i.text)) : h("span", { class: "good" }, "None")), h("td", { class: "act" }, btn("Open", () => show(c), "small")))))));
}
const TABS = { mods: ["Mods", modsTab], dlc: ["DLC", dlcTab, () => !toEnglish()], costumes: ["Costumes", costumesTab, 1], scene: ["Scene", root => sceneTab(root)], game: ["Game data", gameTab, () => !audioPart()], saves: ["Saves", savesTab] };
/* tutorial: four steps. It opens with the program until the box is ticked, and always from Help */
const ABOUT = { mods: "Installs DLCs made by others, turns them on and off, and copies and restores your RES folder.", dlc: "Makes and edits DLCs: costumes, music, wallpapers and weapons. Shows which numbers are free, and turns Japanese and Chinese DLCs into English ones.",
  costumes: "Changes the costume lists inside the game, with a library for number 49 and up.", scene: "Puts several characters together, each one with their costume, pose and weapon, and takes a photo.", game: "Takes files out of the game and replaces them, always keeping the original. It also converts music between OGG, KVS and BIN.", saves: "Edits levels and stats, and converts saves between versions." };
const list = (...x) => h("ol", { class: "steps" }, x.map(t => h("li", {}, h("span", {}, t))));
const TOUR = [
  ["Choose your game and make a copy", async close => {
    const game = S.settings.game, res = game && await call("res_info").catch(e => ({ error: e.message }));
    const copy = btn("Copy RES now", async () => {
      copy.disabled = true; copy.textContent = tl("Copying…");
      try { await call("res_copy"); toast("The copy is ready"); close("again"); } catch (e) { toast(e.message, true); copy.disabled = false; copy.textContent = tl("Copy RES now"); }
    }, res && res.last ? "small" : "main");
    return [h("ol", { class: "steps" },
      h("li", {}, h("div", {}, h("p", {}, "Choose the game folder. It is the one with LINKDATA.IDX."), h("div", { class: "bar" }, btn(game ? "Change folder" : "Choose game folder", () => close("game"), game ? "small" : "main"), game && h("span", { class: "dim path-text" }, raw(game))))),
      h("li", {}, h("div", {}, h("p", {}, "Close the game and make a copy before you start. DLCs live in the RES folder: with a copy of it you can go back from the Mods tab."),
        res && (res.error ? h("p", { class: "bad" }, res.error) : h("div", { class: "bar" }, copy, h("span", { class: "dim" }, res.last ? `Last copy: ${res.last}` : plural(res.files, "file"), !res.last && raw(", " + size(res.size))))))),
      h("li", {}, h("span", {}, "Files inside LINKDATA do not need a copy: the tool keeps the original of each one that it replaces.")))];
  }],
  ["Add a costume to a DLC", () => [list('In the DLC tab, choose a control file. If you have none, click "New control file" and choose the language of your game and a free ID.', 'Click "Add costume".', "Choose the character and the number. The numbers in use cannot be chosen.", "Choose the model: the data file and its RIGB file, which moves the cloth and the hair.", 'Write the name and click "Add costume". It is saved in RES right away: open the game to try it.')]],
  ["Put a Japanese or Chinese DLC in English", () => [h("p", {}, "Changing the last letter from J or T to E is not enough. An English file holds three names per item and the others hold one: that is why the game closes or shows empty names."),
    list('In the DLC tab, open Translate to English and click "Choose J or T file".', "Check the names. The ones in red have to be written by hand.", 'Click "Create English file". The data files are copied too.', 'If you had already renamed the file, choose it all the same and click "Repair file".')]],
  ["What each tab does", close => [h("div", { class: "topics" }, Object.entries(ABOUT).map(([k, t]) => h("button", { type: "button", onclick: () => close({ tab: k }) }, h("strong", {}, TABS[k][0]), h("span", { class: "dim" }, t)))), h("p", { class: "dim" }, "Click one to open it.")]],
];
async function tour() {
  let at = 0;
  while (at != null) {
    const [title, body] = TOUR[at], last = at === TOUR.length - 1;
    let close = null;
    const inside = await body(v => close(v));
    const go = await dialog(c => {
      close = c;
      const never = h("input", { type: "checkbox", checked: S.settings.tour === false, onchange: () => remember({ tour: !never.checked }) });
      const lang = h("select", { "aria-label": "Language", onchange: () => c({ lang: lang.value }) }, LANGUAGES.map(([v, t]) => h("option", { value: v, selected: v === Lang.id }, raw(t))));
      return h("div", { class: "tour" }, h("div", { class: "top" }, h("span", { class: "dim" }, `Tutorial: step ${at + 1} of ${TOUR.length}`), lang), h("h2", {}, title), inside,
        h("div", { class: "foot" }, h("label", { class: "chk" }, never, "Do not show this again"), !last && btn("Skip", () => c()), btn("Back", () => c("back"), "", { disabled: !at }), last ? btn("Finish", () => c(), "main", { autofocus: true }) : btn("Next", () => c("next"), "main", { autofocus: true })));
    });
    if (go === "next") at++; else if (go === "back") at--; else if (go === "game") await chooseGame();
    else if (go && go.lang) useLanguage(go.lang); else if (go && go.tab) { S.sf.on = false; tab(go.tab); at = null; } else if (go !== "again") at = null;
  }
}
function useLanguage(v) {
  setLanguage(v); $("#lang").value = v; remember({ lang: v }); fillPoses(); showGame(); render();
  if (S.ref) preview(S.ref, S.label); else { S.song = null; $("#viewinfo").replaceChildren(); Viewer.clear(); stage("Select a costume to see it here."); }
}
/* Help: tutorial, manual and About */
const menu = { button: $("#help"), box: $("#helpmenu"), show(on, back) { this.box.hidden = !on; this.button.setAttribute("aria-expanded", on); if (on) this.box.firstElementChild.focus(); else if (back) this.button.focus(); } };
menu.button.onclick = () => menu.show(menu.box.hidden);
menu.box.addEventListener("click", () => menu.show(false));
menu.box.parentElement.addEventListener("keydown", e => {
  if (menu.box.hidden) return;
  const items = [...menu.box.children], at = items.indexOf(document.activeElement), go = { ArrowDown: at + 1, ArrowUp: at - 1, Home: 0, End: -1 }[e.key];
  if (e.key === "Escape") { e.preventDefault(); menu.show(false, true); } else if (go != null) { e.preventDefault(); items.at(go % items.length).focus(); } else if (e.key === "Tab") menu.show(false);
});
document.addEventListener("pointerdown", e => { if (!e.target.closest(".menu")) menu.show(false); });
$("#tutorial").onclick = tour;
/* Asks GitHub when the person clicks, or when the program opens if they turned that on: the version published there, or the one of the code if there are no releases */
async function published(home) {
  const repo = home.replace("https://github.com/", ""), num = t => (/\d+(?:\.\d+)+/.exec(t) || [])[0];
  const get = async url => {
    try { return await fetch(url, { credentials: "omit", referrerPolicy: "no-referrer", cache: "no-store", signal: AbortSignal.timeout(15000) }); } catch { throw new Error("GitHub could not be reached. Check your internet connection."); }
  };
  let r = await get(`https://api.github.com/repos/${repo}/releases/latest`), found, page = home + "/releases/latest";
  if (r.ok) found = num((await r.json()).tag_name || "");
  else if (r.status === 404) {
    r = await get(`https://raw.githubusercontent.com/${repo}/HEAD/app/dlctool/__init__.py`); page = home;
    if (r.ok) found = num((/APP_VER = "([^"]*)"/.exec(await r.text()) || ["", ""])[1]);
    else if (r.status !== 404) r = null;
  } else r = null;
  if (!r) throw new Error("GitHub is not answering now. Try again later.");
  return found ? { version: found, page } : null;
}
const newer = (a, b) => { a = a.split("."); b = b.split("."); for (let i = 0; i < Math.max(a.length, b.length); i++) { const d = (+a[i] || 0) - (+b[i] || 0); if (d) return d > 0; } return false; };
/* one line under the name of the program, and it opens the page */
async function lookAtStart() {
  if (!S.settings.look_updates) return;
  try { const a = await call("about"), f = await published(a.url); if (f && newer(f.version, a.version.replace(/^v/i, ""))) { const e = $("#newver"); e.replaceChildren(h("a", { href: f.page, target: "_blank", rel: "noopener noreferrer" }, `Version ${f.version} is available.`)); e.hidden = false; } } catch { /* without internet it opens the same */ }
}
const CREDITS = [["真三国无双7辅助工具", "", "the original tool, where the format of the DLC comes from"], ["凉宫全功能修改器", "", "where the data of each character is in a save"], ["Project-G1M, Joschuka", "https://github.com/Joschuka/Project-G1M", "the reference for the format of the motions"], ["", "", "The authors of the Chinese list of costumes and of the packs used for testing"]];
$("#about").onclick = act(async () => {
  const a = await call("about"), day = new Date(a.date + "T12:00:00").toLocaleDateString(Lang.id, { year: "numeric", month: "long", day: "numeric" });
  const said = h("p", { class: "dim", role: "status" }), look = btn("Look for a new version", act(async () => {
    said.className = "dim"; said.textContent = tl("Looking…");
    let f;
    try { f = await published(a.url); } catch (e) { said.className = "warn"; said.textContent = tl(e.message); return; }
    said.replaceChildren(); said.className = f && newer(f.version, a.version.replace(/^v/i, "")) ? "good" : "dim";
    if (!f) put(said, "No version has been published yet."); else if (said.className === "dim") put(said, "You have the latest version."); else put(said, `Version ${f.version} is available.`, " ", h("a", { href: f.page, target: "_blank", rel: "noopener noreferrer" }, "Open the download page"));
  }));
  dialog(c => h("div", { class: "about" }, h("img", { src: "icon.ico", alt: "" }), h("h2", {}, raw(a.name)), h("p", {}, `Version ${a.version.replace(/^v/i, "")}`), h("p", { class: "dim" }, raw(day)), h("p", {}, `Made by ${a.author}`),
    h("p", {}, h("a", { href: a.url, target: "_blank", rel: "noopener noreferrer" }, raw(a.url))), h("h3", {}, "Credits"), h("ul", { class: "credits" }, CREDITS.map(([who, url, what]) => h("li", {}, who && (url ? h("a", { href: url, target: "_blank", rel: "noopener noreferrer" }, raw(who)) : h("strong", {}, raw(who))), who && raw(": "), h("span", {}, what)))),
    h("p", {}, h("label", { class: "chk" }, h("input", { type: "checkbox", id: "atstart", checked: !!S.settings.look_updates, onchange: e => remember({ look_updates: e.target.checked }) }), " ", "Look for a new version when the program opens")), said, h("div", { class: "foot" }, look, btn("Close", () => c(), "main", { autofocus: true }))));
});
function tab(name) { if (name === "files") { S.part = "audio"; name = "game"; } else if (name === "game") S.part = "files"; else if (name === "translate" || name === "dlc") { S.dlcPart = name; name = "dlc"; } S.tab = name; render(true); }
let turn = 0;
async function render(top) {
  const mine = ++turn, [, fill, side] = TABS[S.tab], root = document.createDocumentFragment(), box = h("div", {});
  $("#nav").replaceChildren(...Object.entries(TABS).map(([k, [t]]) => h("button", { "aria-current": k === S.tab ? "page" : null, onclick: () => tab(k) }, t)));
  $("#side").hidden = !(typeof side === "function" ? side() : side);
  $("#manual").href = `manual/manual.${Lang.id}.html#${S.tab === "game" && audioPart() ? "files" : S.tab === "dlc" && toEnglish() ? "translate" : S.tab}`;
  if (!side) document.querySelectorAll("#stage audio").forEach(a => a.pause());
  put(root, box);
  try { await fill(box); } catch (e) { box.append(h("p", { class: "bad" }, e.message)); }
  if (mine !== turn) return;
  const m = $("#main"), at = m.scrollTop, list = $(".chars"), cat = list ? list.scrollTop : 0;
  m.replaceChildren(box);
  m.scrollTop = top ? 0 : at;
  if ($(".chars")) $(".chars").scrollTop = cat;
}
addEventListener("error", e => (S.said ||= []).push(`${e.message}  ${(e.filename || "").split("/").pop()}:${e.lineno}`)); addEventListener("unhandledrejection", e => (S.said ||= []).push(`${e.reason && e.reason.stack || e.reason}`));
setInterval(() => call("ping").catch(() => {}), 60000);
(async () => {
  S.settings = await call("settings");
  const wish = S.settings.lang || (navigator.languages || []).map(l => /^es/i.test(l) ? "es" : /^ja/i.test(l) ? "ja" : /^zh.*(tw|hk|mo|hant)/i.test(l) ? "zh-TW" : /^zh/i.test(l) ? "zh-CN" : /^en/i.test(l) ? "en" : "").find(Boolean);
  const choose = (id, list, now, set) => { const e = $(id); e.replaceChildren(...list.map(([v, t]) => { const o = document.createElement("option"); o.value = v; o.selected = v === now; if (id === "#theme") o.dataset.en = t; o.textContent = t; return o; })); e.onchange = () => set(e.value); };
  const theme = t => document.documentElement.dataset.theme = t;
  choose("#theme", [["system", "System"], ["light", "Light"], ["dark", "Dark"]], S.settings.theme || "dark", v => { theme(v); remember({ theme: v }); Viewer.paint(); });
  choose("#lang", LANGUAGES, wish || "en", useLanguage);
  matchMedia("(prefers-color-scheme: light)").addEventListener("change", () => Viewer.paint());
  theme(S.settings.theme || "dark"); setLanguage(wish || "en"); if (Viewer.poses[S.settings.pose]) Viewer.pose(S.settings.pose); fillPoses(); readLights(); readLook(); readArm(); readFace(); askMotions(); Viewer.paint(); stage("Select a costume to see it here.");
  showGame();
  if (S.settings.costumes) try { const r = await call("costumes_open", { folder: S.settings.costumes }); S.costumes = r.folder; S.chars = r.characters; } catch { /* the folder moved: the tab asks again */ }
  await render();
  if (S.settings.tour !== false) tour();
  lookAtStart();
  const home = await call("home");
  if (!home.writable) toast(`Settings cannot be saved in ${home.folder}. Move the program to another folder, such as the desktop or Documents.`, true);
})().catch(e => toast(e.message, true));
