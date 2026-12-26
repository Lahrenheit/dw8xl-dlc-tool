"use strict";
/* Expressions of the game. They come from the own motions of each character, and fit the face of any other. */
const FACES = {};                                 // the ones already looked for, by character
async function facesOf(who) {
  const key = S.settings.game + "|" + who;
  return FACES[key] ||= call("faces", { who }).then(r => r.faces.map(x => ({ who, n: x.n, f: x.f, size: r.size, d: new Float32Array(x.d) })), e => { delete FACES[key]; throw e; });
}
const sameFace = (a, b) => !!a === !!b && (!a || a.who === b.who && a.n === b.n && a.f === b.f);
/* who: whose expressions; now: the chosen one; shots(list) draws them; pick(face or null); power(0..100): never more than in the game */
function faceChoice({ who, now, strength, shots, pick, power, again }) {
  const grid = h("div", { class: "faces" }, h("p", { class: "dim" }, "Looking for the expressions…"));
  (async () => {
    try {
      const list = [null, ...await facesOf(who)]; await new Promise(r => setTimeout(r)); if (!grid.isConnected) return;
      const ims = shots(list);
      grid.replaceChildren(...list.map((f, i) => {
        const im = ims[i], c = h("canvas", im ? { width: im.w, height: im.h } : {}); if (im) c.getContext("2d").putImageData(new ImageData(im.rgba, im.w, im.h), 0, 0);
        const text = f ? `Expression ${i}` : "Without expression, or the one of the motion";
        return h("button", { type: "button", "aria-pressed": sameFace(f, now), title: text, "aria-label": text, onclick: e => { grid.querySelectorAll("[aria-pressed=true]").forEach(x => x.setAttribute("aria-pressed", "false")); e.currentTarget.setAttribute("aria-pressed", "true"); now = f; pick(f); } }, c);
      }));
    } catch (e) { grid.replaceChildren(h("p", { class: "warn" }, e.message)); }
  })();
  return [h("div", { class: "bar wide" }, h("label", {}, h("span", {}, "Expressions of"), h("select", { onchange: e => again(+e.target.value) }, S.chars.map((c, i) => h("option", { value: i, selected: i === who }, c.name)))),
    h("div", { style: "flex:1;min-width:150px;display:flex" }, slide("Strength", Math.min(100, strength), 0, 100, power[0], power[1]))), grid];
}

/* in the 3D view ------------------------------------------------------------- */
const faceWho = () => S.faceFrom ?? (S.ref && (S.ref.who ?? S.ref.char)) ?? SPARE;
function setFace(f) { S.face = f; Viewer.setFace(f, (S.settings.face_power ?? 100) / 100); remember({ face: f ? [f.who, f.n, f.f].join() : "" }); }
async function drawFaces() {
  const bar = $("#facebar"); if (!S.chars.length) S.chars = await call("characters"); if (bar.hidden) return;
  const back = getComputedStyle($("#side")).backgroundColor.match(/[\d.]+/g).slice(0, 3).map(x => x / 255);
  bar.replaceChildren(...faceChoice({ who: faceWho(), now: S.face, strength: S.settings.face_power ?? 100, shots: list => Viewer.portraits(list, 112, back), pick: setFace,
    power: [v => { S.settings.face_power = v; Viewer.setFace(S.face || null, v / 100); }, () => remember({ face_power: S.settings.face_power })], again: who => { S.faceFrom = who; drawFaces(); } }));
}
async function readFace() {
  const [who, n, f] = String(S.settings.face || "").split(",").map(Number); if (!(who >= 0 && f >= 0)) return;
  try { const r = await call("face", { who, n, f }); S.face = { who, n, f, size: r.size, d: new Float32Array(r.d) }; Viewer.setFace(S.face, (S.settings.face_power ?? 100) / 100); } catch { /* without the game there are none */ }
}

/* for one character of the scene */
const actorFace = a => Scene.view.actors.act(a.v, () => Scene.view.setFace(a.face || null, (a.facePower ?? 100) / 100));
async function sceneFaces(a) {
  const who = { now: a.face && a.face.who >= 0 ? a.face.who : a.who ?? SPARE };
  await dialog(c => {
    const box = h("div", { class: "strip flat facepick" }), fill = () => box.replaceChildren(...faceChoice({ who: who.now, now: a.face, strength: a.facePower ?? 100, shots: list => Scene.view.actors.act(a.v, () => Scene.view.portraits(list, 128, [.16, .19, .2])),
      pick: f => { a.face = f; actorFace(a); }, power: [v => { a.facePower = v; actorFace(a); }, () => {}], again: x => { who.now = x; fill(); } }));
    fill();
    return h("div", { class: "wardrobe" }, h("h2", {}, `Expression of ${a.name}`), box, h("div", { class: "foot" }, btn("Ready", () => c(true), "main")));
  });
  sceneSide(); keepScene();
}
