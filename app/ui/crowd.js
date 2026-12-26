"use strict";
/* Many characters at once in the Scene: the costumes of one or more DLC by faction, in rows or side by side, with their names */

const FACTIONS = ["Wei", "Wu", "Shu", "Jin", "Other"];
const inOrder = (a, b) => FACTIONS.indexOf(a.faction) - FACTIONS.indexOf(b.faction) || a.who - b.who;

/* places: by faction, each one begins a row. The rows are as long as it takes for the group to be seen as big as it can on a screen */
function factionRows(list) {
  const split = n => [...FACTIONS, null].flatMap(f => { const all = list.filter(a => (a.faction || null) === f), rows = [], each = Math.ceil(all.length / Math.ceil(all.length / n)); for (let i = 0; i < all.length; i += each) rows.push(all.slice(i, i + each)); return rows; });
  let rows = null, best = 0;
  for (let n = 4; n <= 24; n++) { const r = split(n), k = Math.min(16 / (Math.max(...r.map(x => x.length)) * 118), 9 / (r.length * 240)); if (k > best) { best = k; rows = r; } }
  return rows.flatMap((row, r) => row.map((a, i) => ({ a, x: (i - (row.length - 1) / 2) * 118, z: (r - (rows.length - 1) / 2) * 500 })));
}
function factionLine(list) {
  let x = 0, last; const out = [...list].sort((a, b) => (a.faction ? 0 : 1) - (b.faction ? 0 : 1) || inOrder(a, b)).map(a => { if (last !== undefined) x += a.faction === last ? 112 : 230; last = a.faction; return { a, x, z: 0 }; });
  return out.map(p => ({ ...p, x: p.x - x / 2 }));
}
/* kind: rows or line. In a line, the way of the camera goes along all of them */
function arrangeCrowd(kind) {
  const A = Scene.view.actors, list = Scene.list; if (!list.length) return;
  for (const a of list) a.faction = a.who == null ? null : S.chars[a.who].faction;
  const P = (kind === "line" ? factionLine : factionRows)(list); for (const { a, x, z } of P) A.place(a.v, { x, z, y: 0, turn: 0 });
  Scene.list = P.map(p => p.a);
  if (kind !== "line") { A.center([0, .5], Scene.map == null ? .13 : .36); return; }
  if (list.length < 7) { A.center([0, .05], .36); return; }
  const at = x => ({ yaw: 0, pitch: .05, dist: 1.72, size: 200, pan: [0, 0], center: [x, 84, 0] }), end = P[P.length - 1].x;
  Scene.views = [at(P[0].x + 150), at(end - 150)]; remember({ scene_way: "path", scene_seconds: [10, 20, 30, 60, 90].find(s => s >= list.length * .7) || 90, scene_format: "video" }); A.lens(Scene.views[0]);
}

/* the window to choose them ---------------------------------------------------- */
const addGroup = () => sceneAct(async () => {
  let kept = {}; try { kept = JSON.parse(S.settings.scene_group || "{}"); } catch { /* the first time */ }
  const get = (k, d) => kept[k] ?? d, set = o => { kept = { ...kept, ...o }; remember({ scene_group: JSON.stringify(kept) }); };
  const more = Scene.packs ||= [], total = {}; for (const c of S.chars) total[c.faction] = (total[c.faction] || 0) + 1;
  let packs = await call("packs", { more }), game = null;
  const titled = p => p.title || p.names.map(t => tl(t)).join(", ") || p.control;
  /* who comes: one or all of the costumes of each character, first the DLC that is higher in the list */
  const chosen = () => {
    const on = packs.filter(p => get("dlc", []).includes(p.id)), F = get("factions", FACTIONS), one = get("each", "one") === "one", out = [], none = [];
    S.chars.map((c, who) => ({ who, faction: c.faction })).filter(c => F.includes(c.faction)).sort(inOrder).forEach(c => {
      let L = on.flatMap(p => p.items.filter(x => x.who === c.who)); if (!L.length) { none.push(c.who); if (get("missing", "out") === "game" && game) L = game.filter(x => x.who === c.who).slice(0, 1); }
      out.push(...(one ? L.slice(0, 1) : L).map(x => ({ ...x, faction: c.faction })));
    });
    return { list: out, none, on };
  };
  for (;;) {
    if (!packs.length) throw new Error("No DLC with costumes was found in your RES folder.");
    if (!packs.some(p => get("dlc", []).includes(p.id))) set({ dlc: [[...packs].sort((a, b) => new Set(b.items.map(x => x.who)).size - new Set(a.items.map(x => x.who)).size)[0].id] });
    if (get("missing", "out") === "game" && !game) game = (await call("wardrobe")).items.filter(x => !x.control && x.who != null);
    const go = await dialog(c => {
      const said = h("div", { role: "status" }), ok = btn("Put them in the scene", () => c({ go: true }), "main");
      const note = () => {
        const { list, none, on } = chosen(), names = none.map(w => tl(S.chars[w].name)), room = SCENE_MOST - (get("replace", true) ? 0 : Scene.list.length); ok.disabled = !list.length || list.length > room;
        said.replaceChildren(h("p", {}, h("strong", {}, plural(list.length, get("each", "one") === "one" ? "character" : "costume"))), ...(on.length && none.length ? [h("p", { class: "dim" }, get("missing", "out") === "game" ? `Not in these DLC, they come with a costume of the game: ${names.join(", ")}` : `Not in these DLC: ${names.join(", ")}`)] : on.length ? [h("p", { class: "good" }, "Nobody is missing.")] : []), ...(list.length > room ? [h("p", { class: "warn" }, `A scene has room for ${SCENE_MOST} characters.`)] : []));
        for (const b of facts.querySelectorAll("label")) { const f = b.dataset.f, n = new Set(on.flatMap(p => p.items).filter(x => S.chars[x.who].faction === f).map(x => x.who)).size; b.lastChild.textContent = ` ${tl(f)} ${n}/${total[f]}`; }
      };
      const tick = (key, d, value) => h("input", { type: "checkbox", checked: get(key, d).includes(value), onchange: e => { const now = get(key, d).filter(x => x !== value); if (e.target.checked) now.push(value); set({ [key]: now }); note(); } });
      const facts = h("div", { class: "bar" }, FACTIONS.map(f => h("label", { class: "chk", "data-f": f }, tick("factions", FACTIONS, f), h("span", {}))));
      const sel = (label, key, d, all, then = note) => field(label, h("select", { onchange: e => { set({ [key]: e.target.value }); then(e.target.value); } }, all.map(([k, t]) => h("option", { value: k, selected: k === get(key, d) }, t))));
      const poses = h("select", { onchange: e => set({ pose: e.target.value }) }, h("optgroup", { label: tl("Poses of this program") }, programPoses().map(k => h("option", { value: k, selected: k === get("pose", "stand") }, POSE_NAMES[k] || k))), h("optgroup", { label: tl("Poses of the game") }, Object.entries(GAME_POSES).filter(([k]) => k !== "ride" && k !== "motion").map(([k, t]) => h("option", { value: k, selected: k === get("pose", "stand") }, t))));
      const chk = (key, d, t) => h("label", { class: "chk" }, h("input", { type: "checkbox", checked: get(key, d), onchange: e => { set({ [key]: e.target.checked }); note(); } }), " ", t);
      note();
      return h("div", { class: "wardrobe group" }, h("h2", {}, "Characters of one or more DLC"),
        h("div", { class: "packs" }, packs.map(p => h("label", { class: "chk" }, tick("dlc", [], p.id), h("span", {}, h("strong", {}, raw(titled(p))), " ", h("span", { class: "dim" }, raw(p.control), ", ", plural(new Set(p.items.map(x => x.who)).size, "character")))))),
        h("div", { class: "bar" }, btn("Another control file…", () => c({ file: true }), "small"), h("span", { class: "dim" }, "If a character is in several, the first one of the list is used.")),
        h("h3", {}, "Factions"), facts,
        h("div", { class: "two" }, sel("Costumes", "each", "one", [["one", "One of each character"], ["all", "All the ones they have"]]), sel("Who has none", "missing", "out", [["out", "Stays out"], ["game", "Comes with a costume of the game"]], v => v === "game" && !game ? c({ again: true }) : note()),
          sel("Place them", "layout", "rows", [["rows", "In rows, by faction"], ["line", "Side by side, for a video"]]), field("Pose", poses)),
        h("div", { class: "bar" }, chk("names", true, "Names under the characters"), Scene.list.length > 0 && chk("replace", true, "Take out the ones that are there now")), said,
        h("div", { class: "foot" }, btn("Cancel", () => c()), ok));
    });
    if (!go) return;
    if (go.file) { const p = await pick({ title: "Control file", key: "files", exts: ".bin" }); if (p) { const was = new Set(packs.map(x => x.id)); more.push(p); packs = await call("packs", { more }); const got = packs.find(x => !was.has(x.id)); if (got) set({ dlc: [...get("dlc", []), got.id] }); else { more.pop(); toast("This file has no costumes that can be used.", true); } } continue; }
    if (go.again) continue;
    return putCrowd(chosen(), { titled, get });
  }
});
async function putCrowd({ list, on }, { titled, get }) {
  const A = Scene.view.actors, [bar, fill] = progress(), now = h("p", { class: "dim", role: "status" }); let stop = false, close = null, lost = [];
  playScene(false); const window_ = dialog(c => { close = c; return [h("h2", {}, "Loading the characters…"), bar, now, h("div", { class: "foot" }, btn("Cancel", () => c()))]; }).then(x => { if (!x) stop = true; }), fresh = [];
  Scene.moving = true;
  try {
    for (const [i, x] of list.entries()) {
      if (stop) break; const name = `${tl(S.chars[x.who].name)}: ${x.name || tl(x.number ? `Costume ${x.number}` : "Costume")}`; now.textContent = `${i + 1}/${list.length}  ${name}`;
      const a = { ref: x.ref, who: x.who, name, faction: x.faction, pose: get("pose", "stand"), set: "weapon", from: -1, n: 0, frame: 0, arm: "", armName: "", hand: "right" };
      try { a.v = A.add(await call("preview", { ref: x.ref, levels: true }, true)); a.id = ++Scene.ids; fresh.push(a); await actorPose(a, true); } catch { lost.push(name); }
      fill((i + 1) / list.length); await new Promise(r => setTimeout(r));
    }
    if (stop) { for (const a of fresh) A.remove(a.v); return; }
    if (get("replace", true)) { for (const a of Scene.list) A.remove(a.v); Scene.list = []; }
    Scene.list.push(...fresh); Scene.now = 0; Scene.names = get("names", true); Scene.title = `${[...new Set(fresh.map(a => a.faction))].map(f => tl(f)).join(", ")} - ${on.map(titled).join(", ")}`;
    arrangeCrowd(get("layout", "rows"));
  } finally { Scene.moving = false; close(true); await window_; const e = $("#scenenames"); if (e) e.checked = !!Scene.names; viewBar(); }
  if (lost.length) toast(`These could not be read: ${lost.slice(0, 12).join(", ")}`, true);
  else if (!stop && get("layout", "rows") === "line" && fresh.length > 6) toast("To film them one after the other, open Photo and click Animation.");
}

/* names under the feet --------------------------------------------------------- */
const shortName = a => a.who == null ? a.name.split(": ")[0] : tl(S.chars[a.who].name);
function drawNames(x, w, h_, ratio) {
  const at = new Map(Scene.view.actors.feet(ratio).map(f => [f.a, f])); x.textAlign = "center"; x.textBaseline = "top"; x.lineJoin = "round";
  for (const a of Scene.list) {
    const f = at.get(a.v); if (!f || !f.shown || f.x < -.1 || f.x > 1.1 || f.y < 0 || f.y > 1.05) continue;
    const unit = f.k * h_; let px = Math.min(h_ * .045, unit * 17); if (px < 5) continue; const text = shortName(a); x.font = `600 ${px}px system-ui, "Segoe UI", "Microsoft YaHei", "Yu Gothic", sans-serif`;
    const long = x.measureText(text).width; if (long > unit * 112) { px *= unit * 112 / long; x.font = `600 ${px}px system-ui, "Segoe UI", "Microsoft YaHei", "Yu Gothic", sans-serif`; }
    const y = Math.min(h_ - px * 1.2, f.y * h_ + unit * 9); x.lineWidth = px * .28; x.strokeStyle = "rgba(0,0,0,.8)"; x.strokeText(text, f.x * w, y); x.fillStyle = "#fff"; x.fillText(text, f.x * w, y);
  }
}
/* over the scene in the window */
function liveNames() {
  const c = $("#names3"); if (!c) return; const r = c.getBoundingClientRect(), k = Math.min(devicePixelRatio || 1, 2), w = Math.round(r.width * k), h_ = Math.round(r.height * k);
  if (!Scene.names || !w) { c.hidden = !Scene.names; return; }
  c.hidden = false; if (c.width !== w || c.height !== h_) { c.width = w; c.height = h_; } const x = c.getContext("2d"); x.clearRect(0, 0, w, h_); drawNames(x, w, h_);
}

/* the scene alone on the whole screen */
function fullScene() {
  const f = $("#frame3"); if (!f.requestFullscreen) return toast("This browser has no full screen.", true);
  f.requestFullscreen().catch(() => toast("This browser has no full screen.", true));
}
function lookAt(a) { const s = a.v.spot, l = Scene.view.actors.lens(); Scene.way = 0; Scene.view.actors.lens({ yaw: l.yaw, pitch: Math.min(.25, l.pitch), dist: 1.6, lens: .36, size: 200 * s.size, pan: [0, 0], center: [s.x, s.y + (s.ground || 0) + 88 * s.size, s.z] }); }
