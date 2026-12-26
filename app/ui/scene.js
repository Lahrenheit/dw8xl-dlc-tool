"use strict";
/* The Scene tab: several characters in one picture. Each one has a costume, a pose, a weapon and a place on the floor. */
const Scene = { list: [], now: 0, view: null, ready: false, back: "none", color: "#1f4e9c", picture: null, picturePath: "", shape: "free", shadow: true, busy: "", ids: 0, undo: [], redo: [], last: "" };
const SCENE_MOST = 100;
const SHAPES = { free: ["As the window", 0], wide: ["16:9, screen", 16 / 9], photo: ["3:2, photo", 3 / 2], square: ["1:1, square", 1], tall: ["9:16, phone", 9 / 16], sheet: ["2:3, poster", 2 / 3] };

function sceneView() {
  if (Scene.view) return Scene.view;
  const c = Scene.canvas = h("canvas", { "aria-label": "Scene" }), v = Scene.view = makeViewer(c); v.actors.start();
  Object.assign(v.look, Viewer.look); v.lit.on = true; v.lit.list = lightSet("studio"); v.lit.ambient = .45;
  c.addEventListener("drawn", () => { sceneMarks(); liveNames(); if (Scene.lights) lamps(false, Scene.lights); });
  return v;
}

/* what is remembered between days, and what each step back returns to */
function sceneState() {
  const v = Scene.view, l = v.lit, n = v => +v.toFixed(3), w = v.actors.weather();
  return {
    list: Scene.list.map(a => ({ id: a.id, ref: a.ref, who: a.who, name: a.name, pose: a.pose, set: a.set, from: a.from, n: a.n, frame: a.frame, arm: a.arm, armName: a.armName, hand: a.hand, mount: a.mount || null, face: a.face ? [a.face.who, a.face.n, a.face.f] : null, facePower: a.facePower, spot: Object.fromEntries(["x", "y", "z", "turn", "size"].map(k => [k, n(a.v.spot[k])])) })),
    back: Scene.back, color: Scene.color, picture: Scene.picturePath, shape: Scene.shape, names: !!Scene.names, title: Scene.title || "", map: Scene.map == null ? null : { n: Scene.map, ...v.land.state }, shadow: Scene.shadow, weather: { kind: w.kind, power: w.power }, angle: v.angle().map(n), lens: n(v.actors.lens().lens), views: Scene.views || [null, null],
    lights: { on: l.on, held: l.held, relief: l.relief, ambient: l.ambient, shine: l.shine, list: l.list.map(x => ({ at: x.at.map(n), color: hex(x.color), power: x.power })) }
  };
}
const steady = t => { const o = JSON.parse(t); delete o.angle; delete o.lens; delete o.views; return JSON.stringify(o); };          // turning the view is not a step
function keepScene() {
  if (!Scene.ready || Scene.moving) return;
  const now = JSON.stringify(sceneState());
  if (Scene.last && steady(Scene.last) !== steady(now)) { Scene.undo.push(Scene.last); if (Scene.undo.length > 60) Scene.undo.shift(); Scene.redo = []; }
  Scene.last = now; remember({ scene: now }); sceneSteps();
}
function sceneSteps() { const u = $("#sceneundo"), r = $("#sceneredo"); if (u) { u.disabled = !Scene.undo.length; r.disabled = !Scene.redo.length; } }
const stepScene = back => run(async () => {
  const from = back ? Scene.undo : Scene.redo; if (!from.length || Scene.moving) return;
  (back ? Scene.redo : Scene.undo).push(Scene.last); await showScene(JSON.parse(from.pop()), true);
});
/* puts everything as it is written in o. Whatever is the same stays; step: the view does not turn. Returns how many characters are lost */
async function setScene(o, step) {
  const v = Scene.view, A = v.actors, n = (x, a, b, d) => typeof x === "number" && isFinite(x) ? Math.max(a, Math.min(b, x)) : d, same = (a, b) => JSON.stringify(a ?? null) === JSON.stringify(b ?? null); let lost = 0;
  Object.assign(Scene, { color: /^#[0-9a-f]{6}$/i.test(o.color) ? o.color : Scene.color, shape: SHAPES[o.shape] ? o.shape : "free", shadow: o.shadow !== false, names: o.names === true, title: typeof o.title === "string" ? o.title.slice(0, 120) : "" });
  let back = ["none", "color", "picture", "map"].includes(o.back) ? o.back : "none";
  if (o.picture && o.picture !== Scene.picturePath) await scenePicture(o.picture).catch(() => { if (back === "picture") back = "none"; });
  const L = o.lights || {};
  if (Array.isArray(L.list)) { v.lit.held = !!L.held; v.setLights({ on: L.on !== false, relief: L.relief !== false, ambient: n(L.ambient, 0, 1, .45), shine: n(L.shine, 0, 1, .3), list: L.list.slice(0, v.LIGHTS).map(l => ({ at: [0, 1, 2].map(i => n((l.at || [])[i], -3, 3, .5)), color: unhex(/^#[0-9a-f]{6}$/i.test(l.color) ? l.color : "#ffffff"), power: n(l.power, 0, 3, 1) })) }); }
  const w = o.weather || {}; A.weather({ kind: WEATHERS[w.kind] ? w.kind : "", power: n(w.power, 0, 1, .5) });
  if (back === "map") try {
    const m = o.map || {}, spot = (m.spot || []).map(x => n(x, -1e5, 1e5, 0));
    if (Scene.map !== m.n) { sceneSay("Opening the map…"); await openMap(m.n); }
    v.land.look({ sky: SKIES[m.sky] ? m.sky : "map", fog: n(m.fog, 0, 1, .5), own: m.own !== false, blur: n(m.blur, 0, 1, 0), solid: m.solid !== false, grass: m.grass !== false, fire: m.fire !== false }); v.land.turn(n(m.turn, -7, 7, 0)); if (spot.length === 3) v.land.stand(spot[0], spot[2], spot[1]);
  } catch { back = "none"; toast("The map could not be opened.", true); }
  if (back !== "map") leaveMap();
  Scene.back = back; A.shadow(Scene.shadow);
  const all = (o.list || []).slice(0, SCENE_MOST), old = Scene.list, next = [];
  for (const [i, x] of all.entries()) {
    let a = old.find(y => y.id === x.id && !next.includes(y));
    try {
      if (!a || !same(a.ref, x.ref)) { sceneSay(`Opening the scene: ${i + 1} of ${all.length}`); const g = A.add(await call("preview", { ref: x.ref, levels: true }, true), a && a.v); a = { v: g, id: a ? a.id : x.id > 0 && !old.concat(next).some(y => y.id === x.id) ? x.id : ++Scene.ids }; Scene.ids = Math.max(Scene.ids, a.id); }
      const was = { ...a }, fresh = !was.ref || !same(was.ref, x.ref);
      Object.assign(a, { ...x, v: a.v, id: a.id, mount: null, face: null });
      next.push(a);
      A.place(a.v, { x: n(x.spot.x, -8000, 8000, 0), y: n(x.spot.y, -300, 600, 0), z: n(x.spot.z, -8000, 8000, 0), turn: n(x.spot.turn, -7, 7, 0), size: n(x.spot.size, .3, 3, 1) });
      if (same(was.mount, x.mount) && !fresh) a.mount = x.mount; else await actorRide(a, x.mount, true);
      if (fresh || ["pose", "set", "from", "n", "frame"].some(k => !same(was[k], x[k]))) await actorPose(a, true); else a.motions = was.motions;
      if (fresh || !same([was.arm, was.hand], [x.arm, x.hand])) await actorArm(a, x.arm, x.armName, true);
      if (Array.isArray(x.face)) try { const [who, k, f] = x.face; if (was.face && same([was.face.who, was.face.n, was.face.f], x.face)) a.face = was.face; else { const r = await call("face", { who, n: k, f }); a.face = { who, n: k, f, size: r.size, d: new Float32Array(r.d) }; } } catch { /* another version of the game */ }
      if (a.face || was.face) actorFace(a);
    } catch { lost++; }
  }
  for (const a of old) if (!next.includes(a)) A.remove(a.v);
  Scene.list = next;
  if (!step) { v.angle(Array.isArray(o.angle) ? o.angle : [0, .06]); v.actors.center(null, n(o.lens, .08, .5, .36)); Scene.views = [0, 1].map(i => goodView((o.views || [])[i])); viewBar(); }
  return lost;
}
/* the same, and the window shows it */
async function showScene(o, step) {
  Scene.moving = true; let lost = 0; Scene.view.actors.run(false);
  try { lost = await setScene(o, step); } finally { Scene.moving = false; sceneSay(""); }
  Scene.last = JSON.stringify(sceneState()); remember({ scene: Scene.last });
  if (!step && Scene.list.length) Scene.view.actors.center();
  if ($("#scene")) render(); sceneSteps();
  if (lost) toast(`${plural(lost, "character")} could not be opened: the files are not there any more.`, true);
}
async function openScene() {
  if (Scene.ready || Scene.opening) return;
  Scene.opening = true; const v = sceneView(); let o = null, lost = 0;
  try { o = JSON.parse(S.settings.scene); } catch { /* the first time */ }
  Scene.moving = true;
  try { if (o) lost = await setScene(o); else v.angle([0, .06]); } finally { Scene.moving = false; Scene.ready = true; Scene.opening = false; sceneSay(""); }
  Scene.last = JSON.stringify(sceneState());
  if (lost) toast(`${plural(lost, "character")} could not be opened: the files are not there any more.`, true);
}

/* scenes with a name ------------------------------------------------------------ */
function scenePicture_(w = 240) { const im = scenePhoto(480), c = new OffscreenCanvas(im.w, im.h), h_ = Math.round(w * im.h / im.w), b = document.createElement("canvas"); c.getContext("2d").putImageData(new ImageData(im.rgba, im.w, im.h), 0, 0); b.width = w; b.height = Math.min(h_, w); const x = b.getContext("2d"); x.fillStyle = "#1b2124"; x.fillRect(0, 0, b.width, b.height); x.imageSmoothingQuality = "high"; const k = Math.max(b.width / im.w, b.height / im.h); x.drawImage(c, (b.width - im.w * k) / 2, (b.height - im.h * k) / 2, im.w * k, im.h * k); return b.toDataURL("image/jpeg", .8); }
const savedScenes = () => run(async () => {
  for (;;) {
    const all = await call("scenes"), some = Scene.list.length || Scene.back === "map";
    const go = await dialog(c => {
      const name = h("input", { type: "text", maxlength: 80, value: Scene.name || "", placeholder: tl("Name of the scene"), "aria-label": "Name of the scene", onkeydown: e => { if (e.key === "Enter") c({ save: name.value }); } });
      return h("div", { class: "wardrobe" }, h("h2", {}, "Saved scenes"), h("p", { class: "dim" }, "Each one keeps the characters, their poses, the background, the lights and the weather."),
        h("div", { class: "bar" }, name, btn("Save this scene", () => c({ save: name.value }), "main", { disabled: !some }), btn("New empty scene", () => c({ empty: true }))),
        all.length ? h("div", { class: "maps scenes" }, all.map(x => h("div", { class: "card" + (x.name === Scene.name ? " on" : "") }, h("button", { type: "button", class: "open", "aria-label": `Open ${x.name}`, onclick: () => c({ open: x }) }, x.picture.startsWith("data:image/jpeg;base64,") ? h("img", { src: x.picture, alt: "" }) : h("i", {}), h("strong", {}, raw(x.name))), h("div", { class: "bar" }, btn("Duplicate", () => c({ copy: x }), "small"), btn("Delete", () => c({ drop: x }), "small"))))) : h("p", {}, "There are none yet."),
        h("div", { class: "foot" }, btn("Close", () => c())));
    });
    if (!go) return;
    if (go.save != null) {
      const name = go.save.trim(); if (!name) { toast("Write a name for the scene.", true); continue; }
      if (all.some(x => x.name === name) && !await ask("Replace the scene", `There is a scene called ${name}. It is replaced by this one.`, "Replace")) continue;
      const r = await call("scene_save", { name, scene: JSON.stringify(sceneState()), picture: scenePicture_() }); Scene.name = r.name; toast("Scene saved"); return;
    }
    if (go.copy) { await call("scene_save", { name: go.copy.name, scene: go.copy.scene, picture: go.copy.picture, new: true }); continue; }
    if (go.drop) { if (await ask("Delete the scene", `${go.drop.name} is deleted. The scene that is open does not change.`, "Delete")) { await call("scene_delete", { name: go.drop.name }); if (Scene.name === go.drop.name) Scene.name = ""; } continue; }
    let o = { list: [], back: "none" }; if (go.open) try { o = JSON.parse(go.open.scene); } catch { toast("This scene is damaged.", true); continue; }
    Scene.name = go.open ? go.open.name : ""; Scene.undo.push(Scene.last); Scene.redo = []; Scene.now = 0; return showScene(o);
  }
});

/* poses and motions of one of them. from: whose motions, -1 for its own */
async function actorPose(a, quiet) {
  const v = Scene.view, mine = a.asked = {};
  if (!GAME_POSES[a.pose]) { v.actors.act(a.v, () => { v.play(null); v.pose(Viewer.poses[a.pose] ? a.pose : ""); }); a.motions = null; return; }
  const stance = a.pose !== "motion", kind = stance ? "weapon" : MOTION_SETS[a.set] ? a.set : "weapon", who = !stance && a.from >= 0 ? a.from : (kind === "weapon" ? armUser(a.arm) : null) ?? a.who ?? SPARE;
  try {
    const key = [S.settings.game, kind, kind === "shared" ? "" : who].join("|"), list = MOTIONS[key] ||= await call("motions", { kind, who }), n = findMotion(list, stance ? { n: 0, id: a.pose === "ride" && a.mount && RIDER[a.mount.move] || (QUICK[a.pose] ?? 0) } : { n: a.n || 0 }).n, buf = await call("motion", { kind, who, n }, true);
    if (a.asked !== mine) return;
    a.motions = list; if (!stance) a.n = n;
    v.actors.act(a.v, () => { v.play(buf, a.frame || 0); a.frames = v.motion.frames; a.frame = v.motion.frame; });
  } catch (e) { if (a.asked !== mine) return; a.motions = null; v.actors.act(a.v, () => { v.play(null); v.pose("stand"); }); if (!quiet) toast(e.message, true); }
}
async function actorArm(a, path, name, quiet) {
  const v = Scene.view;
  try {
    const two = path ? await armModels(path) : null, stance = path ? await armStance(path) : null, was = armUser(a.arm);
    v.actors.act(a.v, () => { v.arm(two, stance); v.setHands(HANDS[a.hand] ? a.hand : "right"); if (path && !v.armed) throw new Error("This file has no 3D model."); });
    a.arm = path || ""; a.armName = name || ""; if (armUser(a.arm) !== was && GAME_POSES[a.pose]) await actorPose(a, true);            // the stance is the one of the weapon
  } catch (e) { a.arm = a.armName = ""; v.actors.act(a.v, () => v.arm(null)); if (!quiet) toast(e.message, true); }
}

/* an animal to ride. x: { ref, name, move } or nothing. move: the number of its motion, or null as it is in its file */
const GAITS = { 0: "Standing", 6: "Walking", 5: "Running", 362: "Jumping", 363: "Long jump" }, GAIT_ORDER = [0, 6, 5, 362, 363], RIDER = { 5: 38, 362: 50, 363: 51 };       // what the rider does meanwhile
async function actorRide(a, x, quiet) {
  const v = Scene.view;
  try {
    if (!v.actors.ride(a.v, x ? await call("preview", { ref: x.ref }, true) : null) && x) throw new Error("This file has no 3D model.");
    a.mount = x ? { ...x } : null; a.gaits = null;
    if (x) await actorGait(a, x.move === undefined ? 0 : x.move, x.frame || 0);
  } catch (e) { a.mount = null; v.actors.ride(a.v, null); if (!quiet) toast(e.message, true); }
}
async function actorGait(a, move, frame = 0) {
  const v = Scene.view, B = a.v.mount && a.v.mount.info.beast; if (!B) { a.gaits = []; a.mount.move = null; return; }
  const q = { bones: B.ids.length, hip: B.at[B.ids[1] * 3 + 1] || 0 };
  if (!a.gaits) try { a.gaits = (await call("beast", q)).moves.map(m => m.id).filter(k => GAITS[k]); } catch { a.gaits = []; }
  a.mount.move = a.gaits.includes(move) ? move : null; a.mount.frame = a.mount.move == null ? 0 : frame;
  v.actors.gait(a.v, a.mount.move == null ? null : await call("beast_motion", { ...q, move: a.mount.move }, true), frame);
}
async function costumeFor(title, who) {
  const x = await chooseCostume(title, who); if (!x) return null;
  if (x !== "file") return { ref: x.ref, who: x.who, name: `${x.who == null ? tl("Animal") : tl(S.chars[x.who].name)}: ${x.name || tl(x.number ? `Costume ${x.number}` : "Costume")}` };
  const path = await pick({ title: "Model of the costume", key: "files", exts: ".bin .data" });
  return path ? { ref: { path }, who: null, name: path.split(/[\\/]/).pop() } : null;
}
const sceneAct = task => run(async () => { try { await task(); } finally { sceneSay(""); sceneSide(); keepScene(); } });
const addActor = () => sceneAct(async () => {
  if (Scene.list.length >= SCENE_MOST) throw new Error(`A scene has room for ${SCENE_MOST} characters.`);
  const x = await costumeFor("Add character", ""); if (!x) return;
  sceneSay("Loading…");
  const v = Scene.view, buf = await call("preview", { ref: x.ref, levels: true }, true), a = { ...x, pose: "stand", set: "weapon", from: -1, n: 0, frame: 0, arm: "", armName: "", hand: "right" };
  a.id = ++Scene.ids; a.v = v.actors.add(buf); Scene.list.push(a); Scene.now = Scene.list.length - 1;
  // beside the last ones, one on each side
  const k = Scene.list.length - 1; v.actors.place(a.v, k > 24 ? { x: Math.max(...Scene.list.slice(0, k).map(y => y.v.spot.x)) + 112, z: Scene.list[k - 1].v.spot.z } : { x: k ? (k % 2 ? 1 : -1) * Math.ceil(k / 2) * 95 : 0, z: -Math.ceil(k / 2) * 18 });
  await actorPose(a, true); v.actors.center();
});
const dressActor = a => sceneAct(async () => {
  const x = await costumeFor("Change costume", a.who ?? ""); if (!x) return;
  sceneSay("Loading…");
  Scene.view.actors.add(await call("preview", { ref: x.ref, levels: true }, true), a.v); Object.assign(a, x); a.frame = 0; await actorPose(a, true);
});
const copyActor = a => sceneAct(async () => {
  if (Scene.list.length >= SCENE_MOST) throw new Error(`A scene has room for ${SCENE_MOST} characters.`);
  const v = Scene.view, b = { ...a, id: ++Scene.ids, v: v.actors.add(await call("preview", { ref: a.ref, levels: true }, true)) }; Scene.list.push(b); Scene.now = Scene.list.length - 1;
  v.actors.place(b.v, { ...a.v.spot, x: a.v.spot.x + 70, z: a.v.spot.z + 25 }); if (a.mount) await actorRide(b, a.mount, true); await actorPose(b, true); if (a.face) actorFace(b); if (a.arm) await actorArm(b, a.arm, a.armName, true);
});
const FORMATIONS = {
  line: ["In a line", (i, n) => [(i - (n - 1) / 2) * 95, 0, 0]],
  wedge: ["In a wedge", (i, n) => { const s = i % 2 ? 1 : -1, k = Math.ceil(i / 2); return [s * k * 80, -k * 55, 0]; }],
  rows: ["In two rows", (i, n) => { const front = Math.floor(n / 2), back = n - front, f = i < front, m = f ? front : back, j = f ? i : i - front; return [(j - (m - 1) / 2) * 105, f ? 60 : -60, 0]; }],
  arc: ["In an arc", (i, n) => { const t = n < 2 ? 0 : (i / (n - 1) - .5) * Math.min(2.4, .45 * n), r = Math.max(120, n * 55); return [Math.sin(t) * r, (1 - Math.cos(t)) * r, -t]; }],
  duel: ["Face to face", (i, n) => { const s = i % 2 ? 1 : -1, k = Math.floor(i / 2); return [s * (75 + k * 30), -k * 70, -s * Math.PI / 2]; }]
};

/* background ------------------------------------------------------------------ */
async function scenePicture(path) { const im = await loadPicture(path), c = new OffscreenCanvas(im.w, im.h); c.getContext("2d").putImageData(new ImageData(im.rgba, im.w, im.h), 0, 0); const old = Scene.pictureUrl; Scene.picture = c; Scene.picturePath = path; Scene.pictureUrl = URL.createObjectURL(await c.convertToBlob({ type: "image/jpeg", quality: .9 })); if (old) URL.revokeObjectURL(old); }
function sceneBack() {
  const s = Scene.canvas.style; s.background = Scene.back === "color" ? Scene.color : Scene.back === "picture" && Scene.pictureUrl ? `center/cover url("${Scene.pictureUrl}")` : "";
}
/* a map of the game behind them ------------------------------------------------- */
async function openMap(n) {
  if (!Number.isInteger(n)) throw new Error("This map is not in the game.");
  const v = Scene.view, buf = await call("map", { n }, true); mapEdits().clear(); await mapList(); v.land.load(buf); Scene.map = n; Scene.back = "map";
}
function leaveMap() { if (Scene.map != null) Scene.view.land.drop(); Scene.map = null; mapEdits().clear(); }
const mapList = async () => Scene.maps && Scene.maps.of === S.settings.game ? Scene.maps : Object.assign(Scene.maps = await call("maps"), { of: S.settings.game });
const mapName = n => { const m = (Scene.maps || []).find(m => m.n === n); return m && m.name ? tl(m.name) : tl(`Map ${n + 1}`); };
const loseEdits = async () => !mapEdits().size || await ask("Textures without saving", "The textures that you changed on this map are not in the game yet. They are lost if you go on.", "Go on");
async function chooseMap() {
  const list = await mapList(), v = Scene.view; if (!v.land.ok) throw new Error("This graphics card cannot show the maps.");
  if (!list.length) throw new Error("The maps were not found. They are only known for Dynasty Warriors 8 Xtreme Legends.");
  let open = true; const small = Scene.sketches ||= {};
  const n = await dialog(c => {
    const find = h("input", { type: "search", placeholder: tl("Name of the place"), "aria-label": "Name of the place", oninput: () => { for (const b of box.children) b.hidden = !has(b.textContent, find.value); } });
    const box = h("div", { class: "maps" }, list.map(m => h("button", { type: "button", class: m.n === Scene.map ? "on" : "", onclick: () => c(m.n) }, h("canvas", { width: 180, height: 180, "data-map": m.n }), h("span", {}, raw(mapName(m.n))), m.dlc && h("span", { class: "tag" }, "DLC"))));
    (async () => {
      await new Promise(r => setTimeout(r));
      for (const m of list) {
        if (!open || !box.isConnected) return;
        try { const p = small[m.n] ||= v.land.sketch(await call("map_plan", { n: m.n }, true), 180), e = box.querySelector(`[data-map="${m.n}"]`); if (e) e.getContext("2d").drawImage(p, 0, 0); } catch { /* the name is still there */ }
        await new Promise(r => setTimeout(r));
      }
    })();
    return h("div", { class: "wardrobe" }, h("h2", {}, "Choose a map"), h("p", { class: "dim" }, "These are the battlefields of your game and of its DLC, seen from above."), h("div", { class: "bar" }, find), box, h("div", { class: "foot" }, btn("Cancel", () => c())));
  });
  open = false; return n;
}
/* the whole map from above: a click puts the characters there */
async function choosePlace() {
  const v = Scene.view, m = v.land.view.map, a = v.land.above(1600), zoom = { v: 1 };
  const p = await dialog(c => {
    const pic = h("canvas", { width: 1600, height: 1600, role: "img", "aria-label": "The map from above" }), box = h("div", { class: "atlas" }, h("div", {}, pic, h("i", { style: `left:${(m.spot[0] + a.left) / a.side * 100}%;top:${(m.spot[2] + a.top) / a.side * 100}%` }))), size = (e) => { const r = box.getBoundingClientRect(), x = e ? e.clientX - r.x : r.width / 2, y = e ? e.clientY - r.y : r.height / 2, was = box.firstChild.offsetWidth, X = (box.scrollLeft + x) / was, Y = (box.scrollTop + y) / was; box.firstChild.style.width = zoom.v * 100 + "%"; const now = box.firstChild.offsetWidth; box.scrollLeft = X * now - x; box.scrollTop = Y * now - y; };
    pic.getContext("2d").drawImage(a.picture, 0, 0);
    pic.addEventListener("click", e => { const r = pic.getBoundingClientRect(), x = (e.clientX - r.x) / r.width * a.side - a.left, z = (e.clientY - r.y) / r.height * a.side - a.top; if (v.land.view.floor(x, z) == null) return toast("There is no floor there.", true); c([x, z]); });
    box.addEventListener("wheel", e => { e.preventDefault(); zoom.v = Math.max(1, Math.min(6, zoom.v * Math.exp(-e.deltaY * .0015))); size(e); }, { passive: false });
    return h("div", { class: "wardrobe" }, h("h2", {}, "Choose the place"), h("p", { class: "dim" }, "Click where the characters will stand. The wheel of the mouse brings the map closer."), box, h("div", { class: "foot" }, btn("Closer", () => { zoom.v = Math.min(6, zoom.v * 1.5); size(); }), btn("Farther", () => { zoom.v = Math.max(1, zoom.v / 1.5); size(); }), btn("Cancel", () => c())));
  });
  if (p) { v.land.stand(...p); v.land.face(); if (Scene.list.length) v.actors.center(); keepScene(); mapBar(); }
}
/* the map as it is in the game now, in the same place */
const reopenMap = () => sceneAct(async () => { const st = JSON.parse(JSON.stringify(sceneState())); mapEdits().clear(); sceneSay("Opening the map…"); await openMap(st.map.n); await setScene(st, true); mapBar(); });
/* the controls of the map */
function mapBar() {
  const box = $("#mapbar"); if (!box) return; const on = Scene.back === "map" && Scene.map != null, v = Scene.view; box.hidden = !on; if (!on) return box.replaceChildren();
  const L = v.land, s = L.state, view = L.view, floors = view.floors(s.spot[0], s.spot[2]);
  const edits = mapEdits().size;
  box.replaceChildren(btn(`${mapName(Scene.map)}: change`, () => sceneAct(async () => { const n = await chooseMap(); if (n == null || !await loseEdits()) return; sceneSay("Opening the map…"); await openMap(n); if (Scene.list.length) v.actors.center(); mapBar(); })),
    btn("Choose the place…", () => run(choosePlace), "main"),
    btn("Another place", () => { const P = view.places(), i = Scene.tried = (Scene.tried ?? 0) + 1, p = P[i * 7 % P.length]; L.stand(p.x, p.z); L.face(); if (Scene.list.length) v.actors.center(); keepScene(); mapBar(); }),
    ...(floors.length > 1 ? [btn("Another floor", () => { const F = view.floors(s.spot[0], s.spot[2]), i = F.findIndex(y => Math.abs(y - view.map.spot[1]) < 5); L.stand(s.spot[0], s.spot[2], F[(i + 1) % F.length]); keepScene(); })] : []),
    slide("Turn the map", Math.round(s.turn * 180 / Math.PI), -180, 180, x => L.turn(x * Math.PI / 180), keepScene),
    h("label", {}, h("span", { class: "dim" }, "Time"), " ", h("select", { "aria-label": "Time of day", onchange: e => { L.look({ sky: e.target.value }); keepScene(); } }, Object.entries(SKIES).map(([k, x]) => h("option", { value: k, selected: k === s.sky }, x.name)))),
    slide("Mist", Math.round(s.fog * 100), 0, 100, x => L.look({ fog: x / 100 }), keepScene), slide("Blur the background", Math.round(s.blur * 100), 0, 100, x => L.look({ blur: x / 100 }), keepScene),
    h("label", { class: "chk" }, h("input", { type: "checkbox", checked: s.own, onchange: e => { L.look({ own: e.target.checked }); keepScene(); } }), " ", "Light of the map on the characters"),
    h("label", { class: "chk" }, h("input", { type: "checkbox", checked: s.solid, onchange: e => { L.look({ solid: e.target.checked }); keepScene(); } }), " ", "The camera stops at the walls"),
    ...(view.map.grass ? [h("label", { class: "chk" }, h("input", { type: "checkbox", checked: s.grass, onchange: e => { L.look({ grass: e.target.checked }); keepScene(); } }), " ", "Plants")] : []),
    ...(view.map.fires ? [h("label", { class: "chk" }, h("input", { type: "checkbox", checked: s.fire, onchange: e => { L.look({ fire: e.target.checked }); keepScene(); } }), " ", "Fire")] : []),
    btn("Textures…", () => run(mapTextures)), ...(edits ? [btn(`Save in the game (${edits})`, saveMapEdits, "main"), btn("Discard", reopenMap)] : []));
}
/* the picture as it is saved: the models over the background */
function scenePhoto(size) { return named(overBack(Scene.view.photo({ size, frame: "view", color: null, ratio: SHAPES[Scene.shape][1] }))); }
/* the same with the names, if they are shown */
function named(im) {
  if (!Scene.names || !Scene.list.length) return im;
  const c = new OffscreenCanvas(im.w, im.h), x = c.getContext("2d"); x.putImageData(new ImageData(im.rgba, im.w, im.h), 0, 0); drawNames(x, im.w, im.h, SHAPES[Scene.shape][1]); return { w: im.w, h: im.h, rgba: x.getImageData(0, 0, im.w, im.h).data };
}
/* the same for a video, without leaving the graphics card: im has a canvas */
function overBackFast(im) {
  const c = Scene.sheet && Scene.sheet.width === im.w && Scene.sheet.height === im.h ? Scene.sheet : Scene.sheet = new OffscreenCanvas(im.w, im.h), x = c.getContext("2d"); x.fillStyle = Scene.back === "color" ? Scene.color : Scene.back === "map" ? "#000" : "#fff"; x.fillRect(0, 0, im.w, im.h);
  if (Scene.back === "picture" && Scene.picture) backPicture(x, im.w, im.h); x.drawImage(im.canvas, 0, 0); if (Scene.names) drawNames(x, im.w, im.h, SHAPES[Scene.shape][1]); return { w: im.w, h: im.h, canvas: c };
}
function backPicture(x, w, h_) { const p = Scene.picture, k = Math.max(w / p.width, h_ / p.height), a = p.width * k, b = p.height * k; x.imageSmoothingQuality = "high"; x.drawImage(p, (w - a) / 2, (h_ - b) / 2, a, b); }
function overBack(im) {
  if (!im) throw new Error("Add a character first.");
  if (["none", "map"].includes(Scene.back) || Scene.back === "picture" && !Scene.picture) return im;
  const a = new OffscreenCanvas(im.w, im.h), x = a.getContext("2d"), top = new OffscreenCanvas(im.w, im.h); top.getContext("2d").putImageData(new ImageData(im.rgba, im.w, im.h), 0, 0);
  if (Scene.back === "color") { x.fillStyle = Scene.color; x.fillRect(0, 0, im.w, im.h); }
  else backPicture(x, im.w, im.h);
  x.drawImage(top, 0, 0);
  return { w: im.w, h: im.h, rgba: x.getImageData(0, 0, im.w, im.h).data };
}
const sceneName = () => Scene.list.length > 6 ? cleanName(Scene.title || "").slice(0, 80) || tl("Scene") : cleanName([...new Set(Scene.list.map(a => a.name.split(": ")[0]))].join(", ")).slice(0, 80) || tl("Scene");
const saveScene = () => run(async () => {
  if (!Scene.list.length && Scene.back !== "map") throw new Error("Add a character first.");
  const path = await pick({ title: "Save the photo as", mode: "save", exts: ".png", key: "photo", name: `${sceneName()}.png` }); if (!path) return;
  const r = await call("save_png", { path: /\.png$/i.test(path) ? path : path + ".png", data: await Img.base64(await Img.png(scenePhoto(S.settings.scene_size || 2048))), fresh: true });
  toast(`Photo saved: ${r.path.split(/[\\/]/).pop()}`);
});
const copyScene = () => run(async () => {
  const im = scenePhoto(S.settings.scene_size || 2048);
  try { await navigator.clipboard.write([new ClipboardItem({ "image/png": new Blob([await Img.png(im)], { type: "image/png" }) })]); } catch { throw new Error("The browser did not allow copying. Save the photo instead."); }
  toast("Photo copied. You can paste it in another program.");
});

/* the way of the camera in the animations: from one view to another --------------- */
const goodView = x => { const num = v => typeof v === "number" && isFinite(v), list = (v, n) => Array.isArray(v) && v.length === n && v.every(num); return x && ["yaw", "pitch", "dist", "size"].every(k => num(x[k])) && x.dist > 0 && x.size > 0 && list(x.pan, 2) && list(x.center, 3) ? x : null; };
function viewBar() {
  const box = $("#viewpath"); if (!box) return; const V = Scene.views ||= [null, null], A = Scene.view.actors, n = v => +v.toFixed(4), again = () => { viewBar(); keepScene(); };
  const one = (i, t) => [btn(t, () => { const l = A.lens(); V[i] = { yaw: n(l.yaw), pitch: n(l.pitch), dist: n(l.dist), size: n(l.size), lens: n(l.lens), pan: l.pan.map(n), center: l.center.map(n) }; again(); }, V[i] ? "small" : ""), V[i] && btn("See it", () => { Scene.way = 0; A.lens(V[i]); }, "small")];
  box.replaceChildren(...[h("span", { class: "dim" }, "Way of the camera"), ...one(0, V[0] ? "Change the first view" : "This is the first view"), ...one(1, V[1] ? "Change the last view" : "This is the last view"),
    V[0] && V[1] && btn("Try the way", tryWay, "small"), (V[0] || V[1]) && btn("Remove the way", () => { Scene.views = [null, null]; again(); }, "small"), !(V[0] && V[1]) && h("span", { class: "dim" }, "Place the camera and mark where the animation begins and where it ends.")].filter(Boolean));
}
function tryWay() {
  const A = Scene.view.actors, mine = Scene.way = performance.now(), [a, b] = Scene.views, long = Math.max(3000, Math.min(20000, Math.hypot(...a.center.map((v, i) => v - b.center[i])) * 2.5));
  const go = () => { if (Scene.way !== mine || S.tab !== "scene") return; const t = Math.min(1, (performance.now() - mine) / long); A.between(a, b, t); if (t < 1) requestAnimationFrame(go); }; go();
}

/* the scene in motion ----------------------------------------------------------- */
function playScene(on) {
  const A = Scene.view.actors, b = $("#sceneplay"); if (on && !A.moves) { toast("Choose first a motion of the game for a character, a weather or a map with fire or grass.", true); on = false; }
  const was = A.going; A.run(on); if (b) { b.textContent = tl(on ? "Pause" : "Play"); b.setAttribute("aria-pressed", !!on); }
  if (was && !on) { for (const a of Scene.list) if (a.mount && a.v.mount) a.mount.frame = a.v.mount.frame || 0; for (const a of Scene.list) if (a.motions) A.act(a.v, () => { const m = Scene.view.motion; if (m) a.frame = m.frame; }); sceneSide(); keepScene(); }
}
async function filmScene() {
  const s = S.settings, A = Scene.view.actors, kind = videoKind(), get = (k, d) => s[k] ?? d; playScene(false);
  if (!Scene.list.length && Scene.back !== "map") return toast("Add a character first.", true);
  const longest = Math.min(12, A.seconds), times = [...(longest ? [[0, `The longest motion: ${longest.toFixed(1)} seconds`]] : []), ...[2, 4, 6, 10, 20, 30, 60, 90].map(n => [n, `${n} seconds`])], usual = longest ? 0 : 4;
  const way = Scene.views && Scene.views[0] && Scene.views[1], ways = [["still", "Still"], ["circle", "Goes round once"], ...(way ? [["path", "From the first view to the last"], ["back", "To the last view and back"]] : [])], wish = get("scene_way", way ? "path" : get("scene_circle", false) ? "circle" : "still"), camera = () => ways.some(w => w[0] === get("scene_way", wish)) ? get("scene_way", wish) : "still";
  const v = await dialog(c => {
    const set = o => remember(o), sel = (label, key, now, all) => field(label, h("select", { onchange: e => set({ [key]: typeof now === "number" ? +e.target.value : e.target.value }) }, all.map(([x, t]) => h("option", { value: x, selected: x === now }, t))));
    return h("div", { class: "photo" }, h("h2", {}, "Animation of the scene"), !A.moves && h("p", { class: "dim" }, "Nobody moves: choose a motion of the game for a character, a weather, or let the camera go round."),
      sel("Duration", "scene_seconds", times.some(t => t[0] === get("scene_seconds", usual)) ? get("scene_seconds", usual) : usual, times),
      sel("Camera", "scene_way", camera(), ways), !way && h("p", { class: "dim" }, "To take the camera from one view to another, mark both in Photo, on the bar of the scene."),
      sel("Format", "scene_format", get("scene_format", kind ? "video" : "gif"), [...(kind ? [["video", kind.includes("mp4") ? "MP4 video" : "WEBM video"]] : []), ["gif", "GIF"], ["apng", "PNG that moves"]]),
      sel("Longest side", "scene_film", get("scene_film", 720), [[320, "320 pixels"], [480, "480 pixels"], [720, "720 pixels"], [1080, "1080 pixels"], [1920, "1920 pixels"]]),
      h("p", { class: "dim" }, "A map of the game, a big size, a long duration and many characters take more time. A video over a transparent background is white."),
      h("div", { class: "foot" }, btn("Cancel", () => c()), btn("Save", () => c(true), "main")));
  });
  if (!v) return;
  const format = get("scene_format", kind ? "video" : "gif") === "video" && !kind ? "gif" : get("scene_format", kind ? "video" : "gif"), ext = format === "gif" ? ".gif" : format === "apng" ? ".png" : kind.includes("mp4") ? ".mp4" : ".webm";
  const seconds = (times.some(t => t[0] === get("scene_seconds", usual)) ? get("scene_seconds", usual) : usual) || longest || 4, how = camera(), solid = Scene.back !== "none";
  Scene.moving = true;
  try { await saveFilm({ format, size: get("scene_film", 720), color: null }, ext, sceneName(), { seconds, direct: true, film: o => A.film({ direct: o.direct, size: o.size, count: o.count, color: solid ? null : o.color, ratio: SHAPES[Scene.shape][1], seconds, circle: how === "circle", path: how === "path" || how === "back" ? Scene.views : null, back: how === "back", each: (im, k) => o.each(im.canvas ? overBackFast(im) : named(solid ? overBack(im) : im), k) }) }); } finally { Scene.moving = false; }
}

/* the textures of the map ------------------------------------------------------- */
const mapEdits = () => Scene.edits ||= new Map();
const mapKey = t => `${t.part} ${t.file} ${t.index}`;
async function mapTextures() {
  const view = Scene.view.land.view, raw_ = view.map.raw, list = view.textures(), names = { ground: "Ground", things: "Objects" }, name = t => cleanName(`${mapName(Scene.map)} ${tl(t.use)}`), shown = t => mapEdits().get(mapKey(t))?.picture || view.pixels(raw_, t);
  let show = "ground", relief = false, at = 0, own = null; const ask_ = () => { own = null; return call("map_state", { n: Scene.map }).then(r => own = r.changed, () => own = 0); }; let state = ask_(); const rows = () => list.filter(t => t.part === show && (relief || !t.use.startsWith("Relief")));
  for (;;) {
    const go = await dialog(c => {
      const grid = h("div", { class: "maps skins" }), what = h("p", { class: "dim", role: "status" }), out = o => { at = grid.scrollTop; c(o); };
      const seen = new IntersectionObserver(all => { for (const e of all) if (e.isIntersecting) { seen.unobserve(e.target); try { e.target.paint(); } catch { /* a format that cannot be read */ } } }, { rootMargin: "200px" });
      const fill = () => {
        what.textContent = tl(plural(rows().length, "texture"));
        grid.replaceChildren(...rows().map(t => {
          const cv = h("canvas", { width: 128, height: 128 }), mine = mapEdits().get(mapKey(t));
          cv.paint = () => { let lv = 0; while (lv + 1 < t.levels && Math.max(t.w, t.h) >> lv > 256) lv++; const p = mine ? mine.picture : view.pixels(raw_, t, lv), o = new OffscreenCanvas(p.w, p.h), d = new Uint8ClampedArray(p.rgba); for (let i = 3; i < d.length; i += 4) d[i] = 255; o.getContext("2d").putImageData(new ImageData(d, p.w, p.h), 0, 0); const k = 128 / Math.max(p.w, p.h), x = cv.getContext("2d"); x.imageSmoothingQuality = "high"; x.drawImage(o, (128 - p.w * k) / 2, (128 - p.h * k) / 2, p.w * k, p.h * k); };
          seen.observe(cv);
          return h("div", { class: "card" }, cv, h("strong", {}, t.use), h("span", { class: "dim" }, `${t.w} x ${t.h}, ${t.dxt ? "DXT" + t.dxt : "RGBA"}`), mine && h("span", { class: "tag warn" }, mine.auto ? "by the program" : "changed"), h("div", { class: "bar" }, btn("Export", () => out({ save: t }), "small"), btn("Replace…", () => out({ swap: t }), "small")));
        }));
      };
      const said = h("span", { class: "dim", role: "status" }), first = btn("Original textures…", () => out({ first: true }), "small", { disabled: true }), give = btn("Share as a mod…", () => out({ give: true }), "small", { disabled: true });
      state.then(() => { said.textContent = tl(own ? `${plural(own, "texture")} of this map are not the original ones` : "This map has its original textures"); first.disabled = give.disabled = !own; });
      fill(); setTimeout(() => { grid.scrollTop = at; });
      return h("div", { class: "wardrobe" }, h("h2", {}, `Textures of ${mapName(Scene.map)}`), h("p", { class: "dim" }, "The changes are seen on the map at once. They go to the game when you click Save in the game, on the bar of the map."),
        h("div", { class: "bar" }, h("div", { class: "parts", role: "group" }, Object.entries(names).map(([k, n]) => h("button", { type: "button", "aria-pressed": k === show, onclick: e => { show = k; for (const b of e.target.parentElement.children) b.setAttribute("aria-pressed", b === e.target); fill(); grid.scrollTop = 0; } }, n))), h("label", { class: "chk" }, h("input", { type: "checkbox", checked: relief, onchange: e => { relief = e.target.checked; fill(); } }), " ", "Show the relief too"),
          btn("Export all these", () => out({ all: true }), "small"), btn("Replace from a folder…", () => out({ many: true }), "small", { title: "Puts the pictures of a folder on the textures that have the same name as when they are exported" }), what), h("div", { class: "bar" }, first, give, said), grid, h("div", { class: "foot" }, btn("Close", () => c(), mapEdits().size ? "" : "main"), mapEdits().size > 0 && btn(`Save in the game (${mapEdits().size})`, () => out({ keep: true }), "main")));
    });
    if (!go) return;
    if (go.keep) { saveMapEdits(); return; }
    if (go.first) {
      if (!await ask("Original textures", `${mapName(Scene.map)} goes back to how the game brought it, with all its textures. The mods of this map stay in the Mods tab, turned off. Close the game first.`, "Restore")) continue;
      sceneSay("Saving…"); try { await call("map_restore", { n: Scene.map }); } catch (e) { toast(e.message, true); continue; } finally { sceneSay(""); }
      toast("The map has its original textures again"); reopenMap(); return;
    }
    if (go.give) { await run(() => shareMap(list)); continue; }
    await run(async () => {
      if (go.save) { const path = await pick({ title: "Save the texture as", mode: "save", exts: ".png", key: "dds", name: name(go.save) + ".png" }); if (path) { await savePng(shown(go.save), path); toast("Texture exported"); } }
      if (go.all) {
        const dir = await pick({ title: "Folder for the textures", mode: "dir", key: "dds" }); if (!dir) return; const to = dir.replace(/[\\/]$/, "") + (dir.includes("\\") ? "\\" : "/");
        for (const t of rows()) await savePng(shown(t), `${to}${name(t)}.png`); toast(`${plural(rows().length, "texture")} exported`);
      }
      if (go.many) await manyTextures(list, shown);
      if (go.swap) {
        const t = go.swap, path = await pick({ title: "New picture", exts: PICTURES, key: "dds" }); if (!path) return;
        let im = await loadPicture(path); const other = im.w !== t.w || im.h !== t.h; if (other) im = Img.resize(im, t.w, t.h);
        mapEdits().set(mapKey(t), { t, picture: im, data: await Img.base64(Img.dds(im, t)) }); t.set(im); if (t.layer != null) await farGround(list); Scene.view.setLook({}); mapBar(); if (other) toast("The picture had another size: it was stretched to fit.");
      }
    });
  }
}
/* the pictures of a folder, each one on the texture whose name it has. The ones that did not change since they were exported are left alone */
async function manyTextures(list, shown) {
  const dir = await pick({ title: "Folder with the new textures", mode: "dir", key: "dds" }); if (!dir) return;
  const plain = s => s.toLowerCase().replace(/[_\s-]+/g, " ").trim(), files = (await call("browse", { path: dir, exts: PICTURES })).files, words = list.flatMap(t => [[plain(tl(t.use)), t], [plain(t.use), t]]).sort((a, b) => b[0].length - a[0].length), to = new Map(), lost = [];
  for (const f of files) { const name = plain(f.name.replace(/\.[^.]+$/, "")), hit = words.find(([w]) => name === w || name.endsWith(" " + w)); if (hit) to.set(hit[1], f); else lost.push(f.name); }
  if (!to.size) throw new Error("No picture of that folder has the name of a texture of this map. Export them first, and keep their names.");
  let stop = false, close = null, same = 0, done = 0, bad = []; const [bar, fill] = progress(), now = h("p", { class: "dim", role: "status" });
  const window_ = dialog(c => { close = c; return [h("h2", {}, "Reading the textures…"), bar, now, h("div", { class: "foot" }, btn("Cancel", () => c()))]; }).then(x => { if (!x) stop = true; });
  const alike = (a, b) => { if (a.w !== b.w || a.h !== b.h) return false; let d = 0; for (let i = 0; i < a.rgba.length; i += 4) { const k = b.rgba[i + 3] / 255; d += (Math.abs(a.rgba[i] - b.rgba[i]) + Math.abs(a.rgba[i + 1] - b.rgba[i + 1]) + Math.abs(a.rgba[i + 2] - b.rgba[i + 2])) * k + Math.abs(a.rgba[i + 3] - b.rgba[i + 3]); } return d / a.rgba.length < .25; };
  try {
    let k = 0;
    for (const [t, f] of to) {
      if (stop) break; now.textContent = `${k + 1}/${to.size}  ${f.name}`;
      try {
        let im = await loadPicture(f.path); if (stop) break;
        if (alike(im, shown(t))) same++;
        else { if (im.w !== t.w || im.h !== t.h) im = Img.resize(im, t.w, t.h); mapEdits().set(mapKey(t), { t, picture: im, data: await Img.base64(Img.dds(im, t)) }); t.set(im); done++; }
      } catch { bad.push(f.name); }
      fill(++k / to.size); await new Promise(r => setTimeout(r));
    }
    if (done) { await farGround(list); Scene.view.setLook({}); mapBar(); }
  } finally { close(true); await window_; }
  await dialog(c => [h("h2", {}, "Textures of the folder"), h("p", {}, `${plural(done, "texture")} replaced on the map.`), same > 0 && h("p", { class: "dim" }, `${plural(same, "picture")} without changes.`), lost.length > 0 && h("p", { class: "warn" }, `Without a texture with that name: ${lost.slice(0, 12).join(", ")}${lost.length > 12 ? "…" : ""}`), bad.length > 0 && h("p", { class: "bad" }, `These could not be read: ${bad.slice(0, 12).join(", ")}`),
    done > 0 && h("p", {}, "They go to the game when you click Save in the game."), h("div", { class: "foot" }, btn("Close", () => c(), "main", { autofocus: true }))]);
}
/* the ground that one sees from afar has its own texture: it takes the colors of the new ones. Unless the person changed it too */
async function farGround(list) {
  const view = Scene.view.land.view, E = mapEdits(), fresh = new Map([...E.values()].filter(e => e.t.layer != null).map(e => [e.t.layer, e.picture]));
  for (const t of list.filter(t => t.far)) {
    if (E.has(mapKey(t)) && !E.get(mapKey(t)).auto) continue;
    const im = view.afar(t, fresh); if (im) E.set(mapKey(t), { t, picture: im, auto: true, data: await Img.base64(Img.dds(im, t)) });
  }
}
/* the new textures of this map in a file, for others */
async function shareMap(list) {
  if (mapEdits().size) throw new Error("Save the textures in the game first: the mod takes the ones that are there.");
  const s = S.settings, info = await dialog(c => {
    const name = h("input", { type: "text", maxlength: 80, value: mapName(Scene.map) }), author = h("input", { type: "text", maxlength: 60, value: s.author || "" }), said = h("textarea", { rows: 3, maxlength: 1000 });
    return h("div", { class: "photo" }, h("h2", {}, "Share this map as a mod"), h("p", { class: "dim" }, "A ZIP with only the textures that you changed. Others install it in the Mods tab, and can take it out again."), field("Name", name), field("Author", author), field("Description", said),
      h("div", { class: "foot" }, btn("Cancel", () => c()), btn("Save", () => c({ name: name.value.trim() || mapName(Scene.map), author: author.value.trim(), description: said.value.trim() }), "main")));
  });
  if (!info) return; remember({ author: info.author });
  const path = await pick({ title: "Save the mod as", mode: "save", exts: ".zip", key: "mod", name: `${cleanName(info.name)}.zip` }); if (!path) return;
  toast("Copying…"); const r = await call("map_share", { n: Scene.map, path: /\.zip$/i.test(path) ? path : path + ".zip", info, names: Object.fromEntries(list.map(t => [mapKey(t), t.use])) });
  toast(`Mod saved with ${plural(r.count, "texture")}: ${r.path.split(/[\\/]/).pop()}`);
}
const saveMapEdits = () => run(async () => {
  const all = [...mapEdits().values()]; if (!all.length || !await ask("Save in the game", `${plural(all.length, "texture")} of ${mapName(Scene.map)} are replaced in the game. The old file is copied to the backups first.`, "Save")) return;
  sceneSay("Saving…"); try { 
    // big maps go in several parts, because each request has a limit
    for (let i = 0; i < all.length;) { const items = []; let n = 0; do { const e = all[i++]; n += e.data.length; items.push({ part: e.t.part, file: e.t.file, index: e.t.index, data: e.data }); } while (i < all.length && n + all[i].data.length < 12e7); await call("map_save", { n: Scene.map, items }); }
  } finally { sceneSay(""); }
  mapEdits().clear(); mapBar(); toast("The map has its new textures. Close the game before opening it again.");
});

/* the window -------------------------------------------------------------------- */
function sceneSay(text) { Scene.busy = text; const e = $("#scenesay"); if (e) { e.textContent = tl(text || (Scene.list.length || Scene.back === "map" ? "" : "Add a character to begin.")); } }
/* the numbers at the feet: they choose a character and move it */
function sceneMarks() {
  const box = $("#marks"); if (!box) return;
  if (box.children.length !== Scene.list.length) box.replaceChildren(...Scene.list.map((a, i) => h("button", { type: "button", "aria-label": `Character ${i + 1}`, title: "Drag to move the character. The arrow keys move it too.",
    onpointerdown: e => { e.stopPropagation(); holdActor(i, e); },
    onkeydown: e => { const d = { ArrowLeft: [-10, 0], ArrowRight: [10, 0], ArrowUp: [0, -10], ArrowDown: [0, 10] }[e.key]; if (d) { e.preventDefault(); selectActor(i); Scene.view.actors.push(Scene.list[i].v, ...d); keepScene(); } } }, String(i + 1))));
  const r = box.getBoundingClientRect(); if (!r.width) return;
  const many = Scene.list.length > 25 || Scene.names;             // with so many, or with names, only the one that is chosen has its number
  Scene.list.forEach((a, i) => { const b = box.children[i]; b.hidden = many && i !== Scene.now; if (b.hidden) return; const s = Scene.view.actors.screen(a.v); b.style.left = Math.max(14, Math.min(r.width - 14, s.x)) + "px"; b.style.top = Math.max(14, Math.min(r.height - 14, s.y + 14)) + "px"; b.classList.toggle("on", i === Scene.now); });
}
function selectActor(i) { if (Scene.now === i) return; Scene.now = i; sceneSide(); sceneMarks(); }
function holdActor(i, e) {
  const box = $("#stage3"), id = e.pointerId, a = Scene.list[i].v, on = Scene.view.actors, s0 = on.screen(a), x = e.clientX - s0.x, y = e.clientY - s0.y; let moved = false; selectActor(i);
  const move = m => { if (m.pointerId !== id) return; for (let k = 0; k < 3; k++) { const s = on.screen(a); on.push(a, m.clientX - x - s.x, (m.clientY - y - s.y) * .8); } moved = true; };       // the feet follow the pointer
  const end = m => { if (m.pointerId !== id) return; removeEventListener("pointermove", move); removeEventListener("pointerup", end); removeEventListener("pointercancel", end); box.style.cursor = ""; if (moved) keepScene(); };
  box.style.cursor = "move"; addEventListener("pointermove", move); addEventListener("pointerup", end); addEventListener("pointercancel", end);
}
async function sceneTab(root) {
  const v = sceneView(), size_ = S.settings.scene_size || 2048;
  if (!S.chars.length) S.chars = await call("characters");
  const stage3 = h("div", { id: "stage3" }, h("div", { id: "frame3" }, Scene.canvas, h("canvas", { id: "names3", "aria-hidden": "true" }), h("div", { id: "marks" }), h("div", { id: "lamps3", class: "lamps" })), h("p", { id: "scenesay", class: "dim" }));
  stage3.addEventListener("pointerdown", e => {
    if (e.button || e.shiftKey || e.ctrlKey || e.target !== Scene.canvas) return;           // Ctrl turns the view even over a character
    const r = Scene.canvas.getBoundingClientRect(), a = v.actors.pick(e.clientX - r.x, e.clientY - r.y), i = Scene.list.findIndex(x => x.v === a);
    if (i >= 0) { e.stopPropagation(); holdActor(i, e); }
  }, true);
  const pickColor = h("input", { type: "color", value: Scene.color, "aria-label": "Background color", hidden: Scene.back !== "color", oninput: e => { Scene.color = e.target.value; sceneBack(); }, onchange: keepScene });
  const back = h("select", { "aria-label": "Background", onchange: e => run(async () => {
    const want = e.target.value; if (Scene.map != null && !await loseEdits()) { e.target.value = Scene.back; return; }
    if (want === "picture") { const p = await pick({ title: "Background picture", key: "picture", exts: PICTURES }); if (!p) { e.target.value = Scene.back; return; } await scenePicture(p); }
    if (want === "map") { let n; try { n = await chooseMap(); if (n != null) { sceneSay("Opening the map…"); await openMap(n); if (Scene.list.length) v.actors.center(); } } finally { sceneSay(""); if (n == null || Scene.back !== "map") e.target.value = Scene.back; } if (n == null) return; }
    else leaveMap();
    Scene.back = want; sceneSay(""); mapBar(); pickColor.hidden = want !== "color"; sceneBack(); keepScene();
  }) }, [["none", "Transparent"], ["color", "One color"], ["picture", "A picture…"], ["map", "A map of the game…"]].map(([k, t]) => h("option", { value: k, selected: k === Scene.back }, t)));
  const shape = h("select", { "aria-label": "Shape of the photo", onchange: e => { Scene.shape = e.target.value; sceneShape(); keepScene(); } }, Object.entries(SHAPES).map(([k, [t]]) => h("option", { value: k, selected: k === Scene.shape }, t)));
  const parts = { back: "Background", light: "Light and weather", photo: "Photo" }, shown = () => parts[S.settings.scene_part] ? S.settings.scene_part : S.settings.scene_part === "" ? "" : "back";
  const choose = h("div", { class: "parts", id: "sceneparts", role: "group", "aria-label": "Options of the scene" }, Object.entries(parts).map(([k, t]) => h("button", { type: "button", "data-part": k, "aria-expanded": shown() === k, onclick: () => { S.settings.scene_part = shown() === k ? "" : k; remember({ scene_part: S.settings.scene_part }); open_(); } }, t)));
  const open_ = () => { for (const b of choose.children) { const on = b.dataset.part === shown(); b.setAttribute("aria-pressed", on); b.setAttribute("aria-expanded", on); } for (const k in parts) $(`#part-${k}`).hidden = k !== shown(); };
  const part = (k, ...x) => h("div", { class: "scenepart", id: `part-${k}`, hidden: k !== shown() }, x);
  put(root, h("div", { id: "scene" }, h("div", { id: "scenebars" },
    h("div", { class: "bar", id: "scenebar" }, btn("Add character", addActor, "main"), btn("From DLC…", addGroup, "", { title: "The characters of one or more DLC, by faction" }),
      h("select", { "aria-label": "Place them", onchange: e => { const to = e.target.value, f = FORMATIONS[to]; if (to === "frows" || to === "fline") { e.target.value = ""; arrangeCrowd(to === "fline" ? "line" : "rows"); viewBar(); sceneSide(); keepScene(); return; } e.target.value = ""; if (!f || !Scene.list.length) return; Scene.list.forEach((a, i) => { const [x, z, turn] = f[1](i, Scene.list.length); v.actors.place(a.v, { x, z, y: 0, turn }); }); v.actors.center(null, .36); sceneSide(); keepScene(); } }, h("option", { value: "" }, "Place them…"), Object.entries(FORMATIONS).map(([k, [t]]) => h("option", { value: k }, t)), h("option", { value: "frows" }, "In rows, by faction"), h("option", { value: "fline" }, "Side by side, by faction")),
      btn("Center", () => { v.actors.center([0, .06]); keepScene(); }),
      h("button", { class: "btn", id: "sceneplay", type: "button", "aria-pressed": v.actors.going, onclick: () => playScene(!v.actors.going) }, v.actors.going ? "Pause" : "Play"),
      btn(raw("↶"), () => stepScene(true), "", { id: "sceneundo", title: "Undo (Ctrl+Z)", "aria-label": "Undo" }), btn(raw("↷"), () => stepScene(false), "", { id: "sceneredo", title: "Redo (Ctrl+Y)", "aria-label": "Redo" }), btn("Saved scenes…", savedScenes), btn("Full screen", fullScene, "", { title: "The scene alone, to capture the screen. Esc returns" }), choose, btn("Save photo", saveScene, "main")),
    part("back", h("div", { class: "bar" }, h("label", {}, h("span", { class: "dim" }, "Background"), " ", back), pickColor), h("div", { class: "bar", id: "mapbar", hidden: true })),
    part("light", h("div", { class: "bar", id: "livebar" }, h("button", { class: "btn", id: "scenelights", "aria-pressed": !!Scene.showLights, onclick: () => { Scene.showLights = !Scene.showLights; sceneLights(); } }, "Lights"),
      h("label", { class: "chk" }, h("input", { type: "checkbox", checked: Scene.shadow, onchange: e => { Scene.shadow = e.target.checked; v.actors.shadow(Scene.shadow); keepScene(); } }), " ", "Shadow"),
      h("label", {}, h("span", { class: "dim" }, "Weather"), " ", h("select", { "aria-label": "Weather", onchange: e => { v.actors.weather({ kind: e.target.value }); $("#rain3").hidden = !e.target.value; keepScene(); } }, Object.entries(WEATHERS).map(([k, t]) => h("option", { value: k, selected: k === v.actors.weather().kind }, t)))),
      h("span", { id: "rain3", hidden: !v.actors.weather().kind }, slide("Amount", Math.round(v.actors.weather().power * 100), 5, 100, x => v.actors.weather({ power: x / 100 }), keepScene)))),
    part("photo", h("div", { class: "bar" }, h("label", {}, h("span", { class: "dim" }, "Shape"), " ", shape),
      h("label", {}, h("span", { class: "dim" }, "Longest side"), " ", h("select", { onchange: e => remember({ scene_size: +e.target.value }) }, [1280, 1920, 2048, 3840, 4096].map(n => h("option", { value: n, selected: n === size_ }, `${n} pixels`)))),
      h("label", { class: "chk" }, h("input", { type: "checkbox", id: "scenenames", checked: !!Scene.names, onchange: e => { Scene.names = e.target.checked; liveNames(); sceneMarks(); keepScene(); } }), " ", "Names"), btn("Copy photo", copyScene), btn("Animation…", () => run(filmScene))), h("div", { class: "bar", id: "viewpath" }))),
    stage3, h("div", { id: "cast" }), h("div", { id: "lights3", class: "strip", hidden: true })));
  setTimeout(async () => {
    if (!$("#stage3")) return;
    Scene.lights = { v, bar: $("#lights3"), box: $("#lamps3"), lamp: 0, keep: keepScene };
    new ResizeObserver(sceneShape).observe($("#stage3")); sceneShape(); sceneBack(); sceneSay(""); sceneSide(); sceneLights(); mapBar(); viewBar(); sceneSteps(); open_();
    if (!Scene.ready) { await openScene(); if (!$("#stage3")) return; if (Scene.list.length) v.actors.center(); render(); } else { v.actors.center(); if (Scene.stale && Scene.map != null) reopenMap(); } Scene.stale = false;
  });
}
function sceneShape() {
  const box = $("#stage3"), f = $("#frame3"); if (!f) return;
  const r = SHAPES[Scene.shape][1], W = box.clientWidth, H = box.clientHeight; if (!r) { f.style.width = f.style.height = "100%"; return; }
  const w = Math.min(W, H * r); f.style.width = Math.floor(w) + "px"; f.style.height = Math.floor(w / r) + "px";
}
function sceneLights() {
  const on = !!Scene.showLights; $("#lights3").hidden = !on; $("#lamps3").hidden = !on; $("#scenelights").setAttribute("aria-pressed", on);
  if (on) { if (Scene.map != null && Scene.view.land.state.own) { Scene.view.land.look({ own: false }); mapBar(); keepScene(); } if (!Scene.view.lit.on) { Scene.view.setLights({ on: true }); keepScene(); } drawLights(Scene.lights); }
}
/* the column of the one that is chosen */
function sceneSide() {
  const box = $("#cast"); if (!box) return;
  const v = Scene.view, n = Scene.now = Math.max(0, Math.min(Scene.list.length - 1, Scene.now)), a = Scene.list[n], again = () => { sceneSide(); keepScene(); };
  $("#marks").replaceChildren(); sceneMarks(); sceneSay(Scene.busy);
  if (!a) return box.replaceChildren(h("p", { class: "dim" }, "Choose costumes from your DLC, from the game or from a file. Then drag each character to its place."));
  const spot = o => v.actors.place(a.v, o), sel = (label, options, now, change) => field(label, h("select", { onchange: e => run(async () => { await change(e.target.value); again(); }) }, options.map(([k, t]) => h("option", { value: k, selected: String(k) === String(now) }, t))));
  const bar = (label, value, min, max, change) => slide(label, value, min, max, change, keepScene), deg = Math.round(a.v.spot.turn * 180 / Math.PI), motion = a.pose === "motion" && a.motions;
  const groups = [["pose", "Pose"], ...(a.v.info.poses ? [["arm", "Weapon", !!a.arm], ["ride", "Mount", !!a.mount]] : []), ["place", "Place"]], group = groups.some(g => g[0] === Scene.group) ? Scene.group : "pose", side = (k, ...x) => h("div", { class: "group3", id: "side-" + k, hidden: k !== group }, x);
  const poses = h("select", { onchange: e => run(async () => { a.pose = e.target.value; a.frame = 0; await actorPose(a); again(); }) }, h("option", { value: "", selected: !a.pose }, "Arms out, as in the file"), h("optgroup", { label: tl("Poses of this program") }, programPoses().map(k => h("option", { value: k, selected: k === a.pose }, POSE_NAMES[k] || k))), h("optgroup", { label: tl("Poses of the game") }, Object.entries(GAME_POSES).filter(([k]) => k !== "ride" || a.mount || a.pose === k).map(([k, t]) => h("option", { value: k, selected: k === a.pose }, t))));
  box.replaceChildren(...[
    h("div", { class: "who3" }, Scene.list.map((x, i) => h("button", { type: "button", "aria-pressed": i === n, onclick: () => selectActor(i) }, h("b", {}, String(i + 1)), " ", raw(x.name)))),
    h("div", { class: "bar" }, btn("Change costume", () => dressActor(a), "small"), btn("Duplicate", () => copyActor(a), "small"), btn("Look at", () => lookAt(a), "small"), btn("Take out", () => { v.actors.remove(a.v); Scene.list.splice(n, 1); again(); }, "small")),
    h("div", { class: "parts", id: "actorparts", role: "group", "aria-label": "What to change" }, groups.map(([k, t, on]) => h("button", { type: "button", "data-group": k, "aria-pressed": k === group, onclick: () => { Scene.group = k; sceneSide(); } }, t, on && h("i", { class: "has", title: "In use" })))),
    side("pose",
    a.v.info.poses ? field("Pose", poses) : h("p", { class: "dim" }, "This model has no poses."),
    motion && sel("Motions of", [[-1, "Their own"], ...S.chars.map((c, i) => [i, c.name])], a.from ?? -1, async k => { Object.assign(a, { from: +k, frame: 0 }); await actorPose(a); }),
    motion && sel("Group of motions", Object.entries(MOTION_SETS), a.set, async k => { Object.assign(a, { set: k, n: 0, frame: 0 }); await actorPose(a); }),
    motion && field("Motion", h("select", { onchange: e => run(async () => { Object.assign(a, { n: +e.target.value, frame: 0 }); await actorPose(a); again(); }) }, motionOptions(a.motions, a.n))),
    a.motions && h("div", { class: "strip flat" }, bar("Moment", a.frame || 0, 0, a.frames - 1, x => { a.frame = x; v.actors.act(a.v, () => v.seek(x)); })),
    a.v.info.poses && h("div", { class: "bar" }, h("span", { class: "dim" }, "Expression"), btn(a.face ? "Chosen: change it" : "Choose…", () => run(() => sceneFaces(a)), "small"), a.face && btn("Remove expression", () => { a.face = null; actorFace(a); again(); }, "small"))),
    a.v.info.poses && side("arm", h("div", { id: "arm3" })), a.v.info.poses && side("ride", h("div", { id: "ride3" })),
    side("place", h("div", { class: "strip flat" }, bar("Turn", deg, -180, 180, x => spot({ turn: x * Math.PI / 180 })), bar("Height", Math.round(a.v.spot.y), -100, 300, y => spot({ y })), bar("Size", Math.round(a.v.spot.size * 100), 50, 200, x => spot({ size: x / 100 })))),
    h("p", { class: "dim" }, "Drag a character to move it. Drag the background to turn the view, and with the right button to move it.")
  ].filter(Boolean));
  if (a.v.info.poses) { armFields(a, again); rideField(a, again); }
}
/* an animal of the DLC, or a file */
async function rideField(a, again) {
  let all = []; try { all = Scene.animals ||= (await call("wardrobe")).items.filter(x => x.who == null); } catch { /* there is still the choice of a file */ }
  const box = $("#ride3"); if (!box || Scene.list[Scene.now] !== a) return;
  const key = x => JSON.stringify(x.ref), list = a.mount && !all.some(x => key(x) === key(a.mount)) ? [a.mount, ...all] : all;
  box.replaceChildren(field("Animal to ride", h("select", { onchange: e => run(async () => {
    let x = list.find(y => key(y) === e.target.value); if (e.target.value === "?") { const p = await pick({ title: "Model of the animal", key: "files", exts: ".bin .data" }); if (!p) return again(); x = { ref: { path: p }, name: p.split(/[\\/]/).pop() }; }
    const had = !!a.mount, move = had ? a.mount.move : 0; await actorRide(a, x ? { ref: x.ref, name: x.name, move } : null);
    if (a.mount && !had) { a.pose = "ride"; a.frame = 0; await actorPose(a, true); } else if (!a.mount && a.pose === "ride") { a.pose = "stand"; await actorPose(a, true); }
    again();
  }) }, h("option", { value: "", selected: !a.mount }, "None"), list.map(x => h("option", { value: key(x), selected: a.mount && key(x) === key(a.mount) }, raw(x.name ? tl(x.name) : tl("Animal")))), h("option", { value: "?" }, "Choose a file…"))), ...(a.mount && a.gaits && a.gaits.length ? [field("What the animal does", h("select", { onchange: e => run(async () => { await actorGait(a, e.target.value === "" ? null : +e.target.value); if (a.pose === "ride") { a.frame = 0; await actorPose(a, true); } again(); }) },
      GAIT_ORDER.filter(k => a.gaits.includes(k)).map(k => h("option", { value: k, selected: k === a.mount.move }, GAITS[k])), h("option", { value: "", selected: a.mount.move == null }, "Still, as in its file")))] : []), ...(a.mount && a.gaits && !a.gaits.length ? [h("p", { class: "dim" }, "The game has no motions for this animal: it stays still.")] : []));
}
addEventListener("keydown", e => { if (S.tab !== "scene" || !(e.ctrlKey || e.metaKey) || e.altKey || $("dialog[open]") || e.target.closest?.("input:not([type=range]):not([type=checkbox]), textarea")) return; const k = e.key.toLowerCase(), back = k === "z" && !e.shiftKey; if (back || k === "y" || k === "z") { e.preventDefault(); stepScene(back); } });
function armFields(a, again) {
  const box = $("#arm3"); if (!box) return;
  const change = () => run(async () => { const w = await chooseArm(a.arm, a.who); if (!w) return; a.hand = w.hand; await actorArm(a, w.path, w.name); again(); });
  box.replaceChildren(a.arm ? h("p", {}, raw(a.armName || a.arm.split(/[\\/]/).pop())) : h("p", { class: "dim" }, "No weapon"), h("div", { class: "bar" }, btn(a.arm ? "Change it…" : "Choose…", change, "small"), a.arm && btn("Take it away", () => run(async () => { await actorArm(a, ""); again(); }), "small")),
    ...(a.arm ? [field("Hand", h("select", { onchange: e => { a.hand = e.target.value; Scene.view.actors.act(a.v, () => Scene.view.setHands(a.hand)); keepScene(); } }, Object.entries(HANDS).map(([k, t]) => h("option", { value: k, selected: k === (a.hand || "right") }, t))))] : []));
}
