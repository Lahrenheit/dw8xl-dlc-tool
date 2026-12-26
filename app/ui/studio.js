"use strict";
/* What is done with the model on the view: compare two, a weapon in the hand, textures edited live, animations and the pictures of a whole DLC. */

/* small menu of the view -------------------------------------------------- */
function viewMenu(on) { $("#viewmenu").hidden = !on; $('#viewbar [data-v="menu"]').setAttribute("aria-expanded", !!on); }
document.addEventListener("pointerdown", e => { if (!e.target.closest("#viewbar .menu")) viewMenu(false); });
$("#viewbar").addEventListener("keydown", e => { if (e.key === "Escape" && !$("#viewmenu").hidden) { viewMenu(false); $('#viewbar [data-v="menu"]').focus(); } });

/* two models side by side ------------------------------------------------- */
let Twin = null;
function nameTwins() {
  $("#stage").classList.toggle("two", !!S.twin); $("#twin").hidden = !S.twin; $('#viewbar [data-v="twin"]').setAttribute("aria-pressed", !!S.twin);
  if (S.twin) { $("#twinname").textContent = tl(S.twin.label || ""); $("#mainname").textContent = tl(S.label || ""); }
}
function toggleTwin() {
  if (S.twin) { S.twin = null; if (Twin) Twin.clear(); return nameTwins(); }
  if (!S.buf) return;
  S.twin = { label: S.label }; nameTwins();
  Twin ||= makeViewer($("#gl2"), Viewer);
  Twin.load(S.buf); if (S.arm) Twin.arm(S.arm, S.armStance); Twin.mirror(Viewer.state());
  toast("This model stays on the right. Open another one, or change a texture, to compare them.");
}
$("#gl").addEventListener("drawn", () => { if (S.twin && Twin) Twin.mirror(Viewer.state()); });
/* a photo of the model, or of the two at the same height */
function takePhoto(o) {
  const one = Viewer.photo(o);
  if (!S.twin || !S.settings.photo_both || !one) return one;
  Twin.mirror(Viewer.state());
  let two = Twin.photo(o); if (!two) return one;
  const h_ = Math.max(one.h, two.h), fix = im => im.h === h_ ? im : Img.resize(im, Math.round(im.w * h_ / im.h), h_), a = fix(one), b = fix(two), w = a.w + b.w, rgba = new Uint8ClampedArray(w * h_ * 4);
  for (let y = 0; y < h_; y++) { rgba.set(a.rgba.subarray(y * a.w * 4, (y + 1) * a.w * 4), y * w * 4); rgba.set(b.rgba.subarray(y * b.w * 4, (y + 1) * b.w * 4), (y * w + a.w) * 4); }
  return { w, h: h_, ratio: w / h_, rgba };
}

/* the weapon --------------------------------------------------------------- */
const HANDS = { right: "Right hand", left: "Left hand", both: "Both hands" };
async function setArm(path, name, hand) {
  try {
    const was = armUser(S.settings.arm_path); S.arm = path ? await armModels(path) : null; S.armStance = path ? await armStance(path) : null; if (hand) { remember({ arm_hand: hand }); Viewer.setHands(hand); if (Twin) Twin.setHands(hand); }
    Viewer.arm(S.arm, S.armStance); if (S.twin && Twin) Twin.arm(S.arm, S.armStance);
    if (path && !Viewer.armed) throw new Error("This file has no 3D model.");
    remember({ arm_path: path || "", arm_name: name || "" }); if (armUser(path) !== was && Viewer.has && gamePose()) await loadMotion(0, true);
  } catch (e) { S.arm = null; Viewer.arm(null); if (Twin) Twin.arm(null); remember({ arm_path: "", arm_name: "" }); toast(e.message, true); }
  if (!$("#armbar").hidden) drawArm();
}
async function readArm() {
  const s = S.settings;
  Viewer.setHands(HANDS[s.arm_hand] ? s.arm_hand : "right");
  if (s.arm_path) try { S.arm = await armModels(s.arm_path); S.armStance = await armStance(s.arm_path); Viewer.arm(S.arm, S.armStance); } catch { remember({ arm_path: "", arm_name: "" }); }      // the file is not there any more
}
function drawArm() {
  const s = S.settings;
  $("#armbar").replaceChildren(h("div", { class: "bar wide" }, h("span", {}, "Weapon"), s.arm_path ? h("strong", {}, raw(s.arm_name || s.arm_path.split(/[\\/]/).pop())) : h("span", { class: "dim" }, "No weapon"),
      btn(s.arm_path ? "Change it…" : "Choose…", () => run(async () => { const w = await chooseArm(s.arm_path, S.ref && (S.ref.who ?? S.ref.char)); if (w) await setArm(w.path, w.name, w.hand); }), "small"), s.arm_path && btn("Take it away", () => setArm(""), "small")),
    h("label", {}, h("span", {}, "Hand"), h("select", { onchange: e => { remember({ arm_hand: e.target.value }); Viewer.setHands(e.target.value); if (Twin) Twin.setHands(e.target.value); } }, Object.entries(HANDS).map(([k, t]) => h("option", { value: k, selected: k === (HANDS[s.arm_hand] ? s.arm_hand : "right") }, t)))));
}

/* a texture edited in another program -------------------------------------- */
function stopLive() { clearTimeout((S.live || {}).timer); S.live = null; }
const savedAt = async path => (await call("stamp", { path })).saved;
/* looks at the picture file twice a second and puts it on the model when it changes */
async function watch(ref, label, t, i, source, seen) {
  stopLive(); const mine = S.live = { timer: 0 }, note = text => { const e = $("#live"); if (e) e.textContent = tl(text); };
  let last = seen ?? await savedAt(source).catch(() => ""), wrong = 0;
  note("Live: save the picture in your editor and it changes here.");
  const look = async () => {
    if (S.live !== mine || S.ref !== ref) return;
    try {
      const now = await savedAt(source);
      if (now && now !== last) {
        let im = await loadPicture(source), other = im.w !== t.w || im.h !== t.h; if (other) im = Img.resize(im, t.w, t.h);
        const args = { ref, file: t.file, index: t.index, source, data: await Img.base64(Img.dds(im, t)) }, bytes = await call("dds_try", args, true);
        if (S.live !== mine || S.ref !== ref) return;
        last = now; wrong = 0; const top = $("#viewinfo").scrollTop; showTry(ref, label, i, Viewer.put(i, bytes), args); $("#viewinfo").scrollTop = top;
        note(`Live: updated at ${new Date().toLocaleTimeString()}.` + (other ? " The picture has another size: it is stretched." : ""));
      }
    } catch { if (++wrong === 6) note("Live: the picture cannot be read. Save it again as PNG, JPG, WEBP or BMP."); }      // often it is still being written
    if (S.live === mine) mine.timer = setTimeout(look, 500);
  };
  mine.timer = setTimeout(look, 500);
}
async function liveEdit(ref, label, t, i) {
  const path0 = await pick({ title: "Picture to edit", mode: "save", key: "dds", exts: ".png", name: `${cleanName(tl(label || "") || "texture")} ${i + 1}.png` });
  if (!path0) return;
  await run(async () => {
    const path = /\.png$/i.test(path0) ? path0 : path0 + ".png", there = await savedAt(path);
    if (there && !await ask("The picture is there", "It is not replaced: the model shows that picture and follows its changes.", "Continue")) return;
    if (!there) await savePng(t, path);
    if (S.ref !== ref) return;
    $("#try")?.remove();
    $("#viewinfo").prepend(h("div", { id: "try", class: "issue" }, h("p", {}, `Open ${path.split(/[\\/]/).pop()} in your image editor.`), h("span", { id: "live", class: "dim", role: "status" }), btn("Stop", () => { stopLive(); $("#try").remove(); }, "small")));
    $("#viewinfo").scrollTop = 0;
    watch(ref, label, t, i, path, there ? "" : undefined);
  });
}

/* animations ---------------------------------------------------------------- */
let packs = false; Mp4.able(1280, 720, 30, 6e6).then(o => packs = !!o);
const videoKind = () => packs ? "video/mp4" : ["video/mp4;codecs=avc1.42E01E", "video/mp4", "video/webm;codecs=vp9", "video/webm"].find(k => window.MediaRecorder && MediaRecorder.isTypeSupported(k));
/* films the model and returns the bytes. said(0..1) tells how much is done; it stops when that returns false */
/* scene: { seconds, film } films something else, with the same options */
async function makeFilm({ what, format, size, frame, color }, said, scene) {
  const m = scene ? null : Viewer.motion, shoot = scene ? scene.film : Viewer.film, move = what === "motion" && m, seconds = scene ? scene.seconds : move ? m.frames / m.fps : 4, video = format === "video", fps = video ? 30 : 25;
  /* a video is packed picture by picture if the browser can; otherwise it is recorded, and then all of them have to fit in memory */
  if (video && packs) {
    let pack = null, no = false, n = 0; const all = Math.max(2, Math.min(3600, Math.round(seconds * fps))), again = Math.max(1, Math.ceil(3 / seconds)), kept = [], still = im => im.canvas || (() => { const c = new OffscreenCanvas(im.w, im.h); c.getContext("2d").putImageData(new ImageData(im.rgba, im.w, im.h), 0, 0); return c; })();
    const done = await shoot({ size, color: color || [1, 1, 1], frame, what: move ? "motion" : "turn", count: all, direct: !!(scene && scene.direct), each: async im => {
      if (!pack) { const o = await Mp4.able(im.w, im.h, fps, Math.round(Math.min(16e6, Math.max(3e6, im.w * im.h * 6), 8 * 110e6 / seconds))); if (!o) { no = true; return false; } pack = Mp4.make(o, fps); }
      const c = still(im); await pack.add(c); if (again > 1) kept.push(await createImageBitmap(c));                 // short motions repeat, to last three seconds
      const go = said(++n / all * .98); if (n % 4 === 0) await new Promise(r => setTimeout(r)); return go;
    } });
    if (done) { for (let i = 1; i < again; i++) for (const c of kept) await pack.add(c); kept.forEach(c => c.close()); return pack.end(); }
    kept.forEach(c => c.close()); if (pack) pack.stop(); if (!no) return null;
  }
  const count = Math.max(2, Math.min(600, Math.round(seconds * fps))), ms = seconds * 1000 / count, o = { size, color: video ? color || [1, 1, 1] : color, frame, what: move ? "motion" : "turn", count };
  let out = null; const frames = [], samples = [];
  if (format === "gif") await shoot({ ...o, size: Math.min(size, 200), count: 10, each: im => { samples.push(im); } });
  const done = await shoot({ ...o, each: async (im, k) => {
    if (video) frames.push(await createImageBitmap(new ImageData(im.rgba, im.w, im.h)));
    else { out ||= format === "gif" ? Anim.gif({ w: im.w, h: im.h, ms, samples }) : Img.apng({ w: im.w, h: im.h, ms, count }); await out.add(im); }
    const go = said((k + 1) / count * (video ? .5 : 1)); await new Promise(r => setTimeout(r)); return go;
  } });
  if (!done) { frames.forEach(f => f.close()); return null; }
  if (!video) return out.end();
  const c = h("canvas", { width: frames[0].width, height: frames[0].height }), x = c.getContext("2d"), kind = videoKind(), parts = [];
  x.drawImage(frames[0], 0, 0);
  const rec = new MediaRecorder(c.captureStream(fps), { mimeType: kind, videoBitsPerSecond: 12e6 }), end = new Promise((ok, no) => { rec.onstop = ok; rec.onerror = () => no(new Error("The video could not be made. Try GIF.")); });
  rec.ondataavailable = e => parts.push(e.data); rec.start();
  const start = performance.now(), total = Math.max(1, Math.ceil(3 / seconds)) * seconds * 1000; let ok = true;      // short motions repeat, to last three seconds
  await new Promise(r => { const draw = () => { const t = performance.now() - start; if (t >= total || !(ok = said(.5 + t / total / 2) !== false)) return r(); x.drawImage(frames[Math.floor(t / ms) % count], 0, 0); setTimeout(draw, 8); }; draw(); });
  rec.stop(); await end; frames.forEach(f => f.close());
  return ok ? new Uint8Array(await new Blob(parts).arrayBuffer()) : null;
}
const progress = () => { const i = h("i"), e = h("div", { class: "progress", role: "progressbar", "aria-valuemin": 0, "aria-valuemax": 100 }, i); return [e, v => { i.style.width = v * 100 + "%"; e.setAttribute("aria-valuenow", Math.round(v * 100)); }]; };
async function filmDialog() {
  const s = S.settings, m = Viewer.motion, kind = videoKind(), what = m && s.film_what !== "turn" ? "motion" : "turn", get = (k, d) => s[k] || d;
  Viewer.run(false); showFrame();
  const v = await dialog(c => {
    const set = o => { remember(o); note(); }, list = (label, key, now, all) => field(label, h("select", { onchange: e => set({ [key]: typeof now === "number" ? +e.target.value : e.target.value }) }, all.map(([x, t]) => h("option", { value: x, selected: x === now }, t))));
    const said = h("p", { class: "dim", role: "status" });
    const backs = backChoice(() => note()), note = () => { const f = get("film_format", "gif"); said.textContent = tl(f === "gif" ? "GIF works everywhere. It has 256 colors and its edges are cut." : f === "apng" ? "A PNG that moves keeps every color and soft edges. Not every program plays it." : "A video has no transparent background: without a color it is white."); };
    note();
    return h("div", { class: "photo" }, h("h2", {}, "Animation of the model"),
      list("What moves", "film_what", what, [...(m ? [["motion", "The motion of the game"]] : []), ["turn", "The model turns once"]]),
      !m && h("p", { class: "dim" }, "To save a motion, choose first one of the game in the list of poses."),
      list("Format", "film_format", get("film_format", "gif"), [["gif", "GIF"], ["apng", "PNG that moves"], ...(kind ? [["video", kind.includes("mp4") ? "MP4 video" : "WEBM video"]] : [])]),
      backs, list("Framing", "film_frame", get("film_frame", "whole"), [["whole", "The model, cropped"], ["square", "The model, square"], ["view", "As in the window"]]),
      list("Longest side", "film_size", get("film_size", 480), [[320, "320 pixels"], [480, "480 pixels"], [720, "720 pixels"], [1080, "1080 pixels"]]), said,
      h("div", { class: "foot" }, btn("Cancel", () => c()), btn("Save", () => c(true), "main")));
  });
  if (!v) return;
  const format = get("film_format", "gif") === "video" && !kind ? "gif" : get("film_format", "gif"), ext = format === "gif" ? ".gif" : format === "apng" ? ".png" : kind.includes("mp4") ? ".mp4" : ".webm";
  await saveFilm({ what: m && get("film_what", "motion") === "motion" ? "motion" : "turn", format, size: get("film_size", 480), frame: get("film_frame", "whole"), color: backColor() }, ext, modelName("Animation"));
}
async function saveFilm(o, ext, name, scene) {
  const path = await pick({ title: "Save the animation as", mode: "save", exts: ext, key: "photo", name: name + ext });
  if (!path) return;
  let stop = false; const [bar, fill] = progress();
  const window_ = dialog(c => { S.closeFilm = c; return [h("h2", {}, "Saving the animation…"), bar, h("p", { class: "dim" }, "Leave this window in sight until it ends."), h("div", { class: "foot" }, btn("Cancel", () => c()))]; }).then(x => { if (!x) stop = true; });
  try {
    const bytes = await makeFilm(o, x => { fill(x); return !stop; }, scene);
    if (bytes) { const r = await call("save_film", { path: path.toLowerCase().endsWith(ext) ? path : path + ext, data: await Img.base64(bytes) }); toast(`Animation saved: ${r.path.split(/[\\/]/).pop()} (${size(r.size)})`); }
  } catch (e) { toast(e.message, true); }
  S.closeFilm(true); await window_;
}

/* a photo of each costume of the DLC, and one sheet with all of them ---------- */
async function galleryDialog() {
  const s = S.settings, rows = S.dlc.rows.filter(r => r.costume && r.files.length && r.files[0].exists), get = (k, d) => s[k] ?? d;
  if (!rows.length) return toast("This DLC has no costumes with their files.", true);
  const v = await dialog(c => {
    const pose = h("select", { onchange: async e => { remember({ pose: e.target.value }); fillPoses(); } }); fillPoses(pose); pose.querySelector('[value="motion"]')?.remove();
    const go = btn("Continue", () => c(true), "main"), chk = (key, d, label) => h("label", { class: "chk" }, h("input", { type: "checkbox", checked: get(key, d), onchange: e => { remember({ [key]: e.target.checked }); go.disabled = !get("sheet_each", true) && !get("sheet_all", true); } }), " ", label);
    return h("div", { class: "photo" }, h("h2", {}, "Photos of the costumes"), h("p", {}, `${plural(rows.length, "costume")} with the same pose, lights and angle as the view.`),
      field("Pose", pose), backChoice(() => {}),
      h("div", {}, chk("sheet_each", true, "One picture for each costume")), h("div", {}, chk("sheet_all", true, "One sheet with all of them")), h("div", {}, chk("sheet_names", true, "Write the names on the sheet")),
      field("Size of each picture", h("select", { onchange: e => remember({ sheet_size: +e.target.value }) }, [512, 1024, 2048].map(n => h("option", { value: n, selected: n === get("sheet_size", 1024) }, `${n} pixels`)))),
      h("div", { class: "foot" }, btn("Cancel", () => c()), go));
  });
  if (!v) return;
  const dir = await pick({ title: "Folder for the photos", mode: "dir", key: "photo" });
  if (!dir) return;
  const at = dir.replace(/[\\/]$/, "") + (dir.includes("\\") ? "\\" : "/"), before = [S.ref, S.label], angle = Viewer.angle(), [bar, fill] = progress(), now = h("p", { class: "dim", role: "status" }), color = backColor(), cells = [], bad = [];
  let stop = false, saved = 0, close = null;
  const window_ = dialog(c => { close = c; return [h("h2", {}, "Taking the photos…"), bar, now, h("div", { class: "foot" }, btn("Cancel", () => c()))]; }).then(x => { if (!x) stop = true; });
  const size_ = get("sheet_size", 1024), each = get("sheet_each", true), sheet = get("sheet_all", true), cell = Math.min(400, Math.floor(8000 / Math.ceil(Math.sqrt(rows.length))));
  try {
    stage("");
    for (const [k, r] of rows.entries()) {
      if (stop) break;
      const title = (r.texts[0] || []).find(Boolean) || "", label = [tl(r.character || ""), title].filter(Boolean).join(": "); now.textContent = `${k + 1}/${rows.length}  ${label}`;
      try {
        S.ref = { dlc: r.n, who: r.char }; S.label = label; Viewer.load(await call("preview", { ref: S.ref }, true)); Viewer.angle(angle);
        if (!Viewer.has) Viewer.pose(""); else if (gamePose()) await loadMotion(0, true);
        const im = Viewer.photo({ size: each ? size_ : cell, color, frame: "square" }); if (!im) throw new Error("empty");
        if (each) { await call("save_png", { path: `${at}${String(r.n + 1).padStart(3, "0")} ${cleanName(label)}, ${r.costume}.png`, data: await Img.base64(await Img.png(im)), fresh: true }); saved++; }
        if (sheet) cells.push([Img.resize(im, cell, cell), tl(r.character || ""), title]);
      } catch (e) { bad.push(label); }
      fill((k + 1) / rows.length);
    }
    if (sheet && cells.length && !stop) { await call("save_png", { path: `${at}${cleanName(S.dlc.path.split(/[\\/]/).pop().replace(/\.bin$/i, ""))} ${tl("costumes")}.png`, data: await Img.base64(await Img.png(drawSheet(cells, cell, color, get("sheet_names", true)))), fresh: true }); saved++; }
    if (!stop) toast(bad.length ? `${plural(saved, "photo")} saved. These costumes could not be read: ${bad.join(", ")}` : `${plural(saved, "photo")} saved`, !!bad.length);
  } catch (e) { toast(e.message, true); }
  close(true); await window_;
  if (before[0]) preview(...before); else { S.ref = null; Viewer.clear(); stage("Select a costume to see it here."); }
}
function drawSheet(cells, cell, color, names) {
  const cols = Math.min(cells.length, Math.max(1, Math.ceil(Math.sqrt(cells.length * 1.4)))), text = names ? Math.round(cell * .16) : 0, w = cols * cell, h_ = Math.ceil(cells.length / cols) * (cell + text), c = new OffscreenCanvas(w, h_), x = c.getContext("2d");
  if (color) { x.fillStyle = hex(color); x.fillRect(0, 0, w, h_); }
  const dark = color && color[0] * .3 + color[1] * .59 + color[2] * .11 > .5, big = Math.round(cell * .052);
  const say = (t, cx, y, px, bold) => {
    let f = px; do x.font = `${bold ? "700 " : ""}${f}px "Segoe UI", "Microsoft YaHei", "Yu Gothic UI", system-ui, sans-serif`; while (x.measureText(t).width > cell * .94 && --f > 8);
    x.textAlign = "center"; x.fillStyle = dark ? "#111" : "#fff"; if (!color) { x.lineJoin = "round"; x.lineWidth = f / 4; x.strokeStyle = "#000"; x.strokeText(t, cx, y); } x.fillText(t, cx, y);
  };
  cells.forEach(([im, who, title], i) => {
    const X = i % cols * cell, Y = Math.floor(i / cols) * (cell + text);
    x.putImageData(new ImageData(im.rgba, im.w, im.h), X, Y);
    if (names) { say(who, X + cell / 2, Y + cell + big * 1.1, big, true); say(title, X + cell / 2, Y + cell + big * 2.4, big * .9); }
  });
  return { w, h: h_, rgba: x.getImageData(0, 0, w, h_).data };
}
