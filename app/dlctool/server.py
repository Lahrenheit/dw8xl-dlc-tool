"""Local web server: the window talks to it through /api/<name> with JSON."""
import base64
import filecmp
import http.server
import json
import mimetypes
import os
import re
import secrets
import shutil
import string
import struct
import subprocess
import sys
import tempfile
import threading
import time
import traceback
import urllib.parse
import webbrowser

from . import APP_AUTHOR, APP_DATE, APP_NAME, APP_VER, REPO_URL
from . import costumes as C
from . import dlc as D
from . import formats as F
from . import arms, beast, g1, mods, report, saves, stage, thumbs
from . import motion as M
from .formats import ToolError
from .maps import Maps, peek
from .paths import APP, HOME, SCENES, SETTINGS, log_error, writable
from .undo import Undo
from .vault import FOLDER, Vault

UI = os.path.join(APP, "ui")
MANUAL = os.path.join(os.path.dirname(APP), "manual")
TOKEN = secrets.token_urlsafe(24)
LOCK = threading.RLock()


RES_COPY = re.compile(r"RES \d{4}-\d\d-\d\d \d{4}( \(\d+\))?")
IN_GAME, COSTUMES = "@game", "DLC Tool costumes"


class GameFiles:
    """The files inside LINKDATA, for the costume lists."""

    def __init__(self, tool):
        self.tool = tool

    @property
    def count(self):
        return self.tool.game().count

    def get(self, n):
        return self.tool.game().get(n)

    def has(self, n):
        ld = self.tool.game()
        return n < ld.count and ld.entry(n)[2] > 0

    def put(self, n, d, what):
        self.tool.replace(n, d, what)

    def drop(self, n):
        """An added file goes: the entry is again as it was, normally empty."""
        try:
            Vault(self.tool.game()).restore(n)
        except ToolError:
            pass                                # it was not added with this tool: nothing uses it, so it stays
        finally:
            self.tool.link = None


class Tool:
    def __init__(self):
        self.set = None             # open costume list
        self.dlc = None             # open control file
        self.link = self.moves = self.head = self.herd = self.stable = self.arms = None
        self.thumbs_made = 0
        self.undo = Undo()          # last changes of each control file
        try:
            self.settings = json.loads(F.read(SETTINGS))
        except (ToolError, ValueError):
            self.settings = {}

    def api_ping(self):
        return {}

    # settings and files ---------------------------------------------------
    def api_settings(self, **new):
        if new:
            self.settings.update({k: v for k, v in new.items() if isinstance(v, (str, int, bool))})
            try:
                F.write(SETTINGS, json.dumps(self.settings, indent=1).encode())
            except (ToolError, OSError):
                pass                            # a folder without permission: the window says so when it opens
        return self.settings

    def api_home(self):
        return {"folder": HOME, "writable": writable()}

    def api_about(self):
        return {"name": APP_NAME, "version": APP_VER, "date": APP_DATE, "author": APP_AUTHOR, "url": REPO_URL}

    def api_browse(self, path="", exts=""):
        """Folder contents for the file window."""
        if not path:
            home = os.path.expanduser("~")
            places = [{"name": n, "path": os.path.join(home, n)} for n in ("Desktop", "Documents", "Downloads")
                      if os.path.isdir(os.path.join(home, n))]
            if os.name == "nt":
                roots = [d + ":\\" for d in string.ascii_uppercase if os.path.exists(d + ":\\")]
            else:
                roots = ["/"]
            return {"path": "", "parent": None, "dirs": places + [{"name": r, "path": r} for r in roots], "files": []}
        path = os.path.abspath(path)
        if os.path.isfile(path):
            path = os.path.dirname(path)
        if not os.path.isdir(path):
            raise ToolError("Folder not found: %s" % path)
        want = tuple(x for x in exts.lower().split() if x)
        dirs, files = [], []
        try:
            with os.scandir(path) as it:
                for e in it:
                    try:
                        if e.is_dir():
                            dirs.append({"name": e.name, "path": e.path})
                        elif not want or e.name.lower().endswith(want):
                            files.append({"name": e.name, "path": e.path, "size": e.stat().st_size})
                    except OSError:
                        continue
        except OSError as e:
            raise ToolError("Cannot open the folder: %s" % (e.strerror or e))

        def key(x):
            return [int(t) if t.isdigit() else t.lower() for t in re.split(r"(\d+)", x["name"])]
        dirs.sort(key=lambda x: x["name"].lower())
        files.sort(key=lambda x: [(0, t, "") if isinstance(t, int) else (1, 0, t) for t in key(x)])
        parent = os.path.dirname(path)
        return {"path": path, "parent": parent if parent != path else "", "dirs": dirs, "files": files[:5000]}

    def game(self):
        folder = self.settings.get("game", "")
        if not folder:
            raise ToolError("Choose the game folder first")
        idx = os.path.join(folder, "LINKDATA.IDX")
        stamp = os.stat(idx).st_mtime_ns if os.path.isfile(idx) else 0
        if not self.link or self.link.folder != folder or self.stamp != stamp:     # also when Steam changed it
            self.link, self.stamp = F.LinkData(folder), stamp
        return self.link

    def replace(self, number, data, what):
        """Every change inside LINKDATA goes through here: first a copy, then the change."""
        try:
            return Vault(self.game()).replace(number, data, what)
        finally:
            self.link = None

    def res(self):
        folder = self.settings.get("game", "")
        if not folder:
            raise ToolError("Choose the game folder first")
        for name in ("RES", "Res", "res"):
            if os.path.isdir(os.path.join(folder, name)):
                return os.path.join(folder, name)
        raise ToolError("The game folder has no RES folder, where DLC files live")

    # costumes ---------------------------------------------------------------
    def costumes(self):
        if not self.set:
            raise ToolError("Open the costume folder first")
        return self.set

    def api_costumes_open(self, folder):
        if folder == IN_GAME:
            self.set = C.Costumes(os.path.join(self.game().folder, COSTUMES), GameFiles(self))
        else:
            self.set = C.Costumes(folder)
        self.api_settings(costumes=folder)
        return {"folder": folder, "characters": self.api_characters()}

    def api_characters(self):
        return [{"name": n, "faction": C.FACTION.get(n, "Other")} for n in C.CHARS]

    def api_costumes_list(self, char):
        s = self.costumes()
        return dict(s.list(char), dirty=s.dirty)

    def api_costumes_all(self):
        s = self.costumes()
        out = {"slots": [], "library": [], "dirty": s.dirty}
        for char in range(len(C.CHARS)):
            one = s.list(char)
            out["slots"] += [dict(x, char=char) for x in one["slots"]]
            out["library"] += [dict(x, char=char, index=i) for i, x in enumerate(one["library"])]
        return out

    @staticmethod
    def dlc_name(source):
        """Name of D#####E.bin in the control file next to it."""
        folder, file = os.path.split(os.path.abspath(source))
        if not re.fullmatch(r"D\d{5}[TJE]\.bin", file, re.I) or not os.path.isdir(folder):
            return ""
        return next((n for p, n in D.costume_names(folder) if os.path.basename(p).lower() == file.lower()), "")

    def api_costumes_find_names(self):
        """Name the added costumes that have none, when the same file is in a DLC of the RES folder."""
        s, sizes, found, left = self.costumes(), {}, 0, 0
        for p, name in D.costume_names(self.res()):
            sizes.setdefault(self.real_size(p) if s.game else os.path.getsize(p), []).append((p, name))
        for char in range(len(C.CHARS)):
            for x in s.list(char)["slots"]:
                if not x["custom"] or x["missing"] or not re.fullmatch(r"|\d+|D\d{5}[TJE]", x["name"], re.I):
                    continue
                own = s.get(x["file"])
                name = next((n for p, n in sizes.get(len(own), []) if F.read(p) == own), None)
                if name:
                    s.rename(char, x["slot"], name)
                    found += 1
                else:
                    left += 1
        return {"found": found, "left": left}

    @staticmethod
    def real_size(p):
        return len(F.unpacked(F.read(p)))

    def api_costumes_add(self, char, slot, source, name="", rigb=False):
        name = name.strip() or self.dlc_name(source)
        self.costumes().add(char, slot, source, name, rigb)
        self.set.save()

    def api_costumes_do(self, action, char, slot=0, to=0, index=0, source="", name="", rigb=False):
        s = self.costumes()
        if action == "remove":
            s.remove(char, slot)
        elif action in ("swap", "insert"):
            s.move(char, slot, to, action)
        elif action == "rigb":
            s.rigb_set(char, s.value(char, slot) + C.FIRST, rigb)
        elif action == "rename":
            return s.rename(char, slot, name)
        elif action == "store":
            return s.store(char, slot)
        elif action == "activate":
            return s.activate(char, index, slot)
        elif action == "lib_add":
            return s.lib_add(char, source, name.strip() or self.dlc_name(source), rigb)
        elif action == "lib_delete":
            return s.lib_delete(char, index)
        else:
            raise ToolError("Unknown action")
        s.save()

    # DLC ----------------------------------------------------------------------
    def dlc_ids(self):
        return (316870, "316") if self.game().multi else (348700, "34")

    def api_dlc_files(self):
        folder = self.res()
        return {"folder": folder, "files": D.control_files(folder), "limit": D.MAX_TEXT, "safe": D.SAFE_TEXT}

    def api_dlc_free_id(self):
        first, prefix = self.dlc_ids()
        return {"id": D.free_id(self.res(), first), "prefix": prefix}

    def api_dlc_check_id(self, number):
        return D.check_id(self.res(), number, self.dlc_ids()[1])

    def api_dlc_slots(self, letter):
        return D.slots(self.res(), letter)

    def control(self):
        if not self.dlc:
            raise ToolError("Open a DLC control file first")
        return self.dlc

    def api_dlc_open(self, path):
        self.dlc = D.ControlFile(path)
        return self.dlc_view()

    def dlc_view(self):
        cf = self.control()
        rows = []
        broken = os.path.exists(cf.path) and D.open_source(cf.path)      # readable names for renamed files
        shown = broken.records if broken and broken.renamed else cf.records
        for n, r in enumerate(shown):
            c, who = r.costume(), r.character()
            files = [{"number": f, "size": size, "name": os.path.basename(cf.file(f)),
                      "exists": not size or os.path.isfile(cf.file(f))} for f, size in r.files]
            rows.append({"n": n, "kind": r.kind, "id": r.id, "files": files, "texts": r.texts, "layout": r.layout,
                         "problem": r.problem, "broken": shown is not cf.records, "costume": c[1] if c else None, "char": who,
                         "character": C.CHARS[who] if who is not None and who < len(C.CHARS) else None})
        issues = D.check(cf.path) if os.path.exists(cf.path) else []
        used = D.in_use(cf.folder, cf.letter, cf)
        twice = [(n, used.who(r.kind, r.id)) for n, r in enumerate(cf.records) if r.id is not None and used.who(r.kind, r.id)]
        if twice:
            issues.append({"level": "warning", "record": twice[0][0], "text": "%d items have a number that other DLCs use: %s. "
                           "Give the costumes another one with Number." % (len(twice), ", ".join(sorted({w for _, w in twice})[:4]))})
        return {"path": cf.path, "letter": cf.letter, "language": D.LANGS[cf.letter]["name"], "rows": rows,
                "texts": D.LANGS[cf.letter]["texts"], "issues": issues, "undo": self.undo.last(cf.path)}

    def _dlc_edit(self, change, label, touch=()):
        """label: name of the change for Undo. touch: file numbers that it may replace, move or delete."""
        cf = self.control()
        step = self.undo.start(cf.path, label, [cf.file(n) for n in touch])
        try:
            result = change(cf)
            cf.save()
        except Exception:
            self.undo.fail(step)
            self.dlc = D.ControlFile(cf.path)       # forget half-made changes
            raise
        self.undo.keep(cf.path, step)
        return dict(self.dlc_view(), result=result)

    def api_dlc_undo(self):
        cf = self.control()
        label = self.undo.undo(cf.path)
        self.dlc = D.ControlFile(cf.path)
        return dict(self.dlc_view(), result=label)

    def api_dlc_text(self, n, texts):
        def change(cf):
            r = cf.records[n]
            r.touch()
            if len(texts) != len(r.texts) or any(len(a) != len(b) for a, b in zip(texts, r.texts)):
                raise ToolError("The number of texts does not match")
            r.texts = [[str(s) for s in t] for t in texts]
        return self._dlc_edit(change, "Names")

    def api_dlc_delete(self, n):
        def change(cf):
            r = cf.records.pop(n)
            folder = os.path.join(cf.folder, "removed")
            still = {f[0] for x in cf.records for f in x.files}
            for number, _ in r.files:
                p = cf.file(number)
                if number not in still and os.path.isfile(p):
                    os.makedirs(folder, exist_ok=True)
                    os.replace(p, C.Costumes._unique(os.path.join(folder, os.path.basename(p))))
        return self._dlc_edit(change, "Delete", [f[0] for f in self.control().records[n].files])

    def api_dlc_add_costume(self, char, number, name, data, rigb):
        rigb = rigb or self.common_rigb()
        return self._dlc_edit(lambda cf: D.add_costume(cf, char, number, name, data, rigb), "Add costume", D.costume_numbers(char, number)[1])

    def common_rigb(self):
        cf = self.control()
        p = D.common_rigb(cf.folder, cf.letter)
        if not p:
            raise ToolError("Choose the RIGB file: there are no costumes in RES to take it from")
        return p

    def api_dlc_scan(self, folder):
        """Costume models of a folder, to add them together."""
        cf = self.control()
        if not os.path.isdir(folder):
            raise ToolError("Cannot open %s" % folder)
        if os.path.abspath(folder) == cf.folder:
            raise ToolError("Choose a folder other than RES")
        taken = D.taken_numbers(cf.folder, cf.letter) | D.reserved_numbers(cf.folder, cf.letter, cf)
        return {"items": D.scan_costumes(folder, cf, C.CHARS, {k: v for k, v in D.Translator().terms.items() if len(k) > 1}), "common": bool(D.common_rigb(cf.folder, cf.letter)),
                "free": [[n for n in range(25 if c >= 77 else 9, 49) if (c, n) not in taken] for c in range(len(C.CHARS))]}

    def api_dlc_add_many(self, items):
        common = None
        for x in items:
            if not x["rigb"]:
                common = common or self.common_rigb()
                x["rigb"] = common
        touch = [f for x in items for f in D.costume_numbers(x["char"], x["number"])[1]]
        return self._dlc_edit(lambda cf: D.add_costumes(cf, items), "Add several costumes", touch)

    # DLCs whose numbers are kept free ----------------------------------------
    def api_known(self):
        out = []
        for key, e in D.known().items():
            kinds = {}
            for kind, _ in e["records"]:
                kinds[kind] = kinds.get(kind, 0) + 1
            out.append({"key": key, "number": e["number"], "name": e["name"], "official": e["official"], "mine": e["mine"], "kinds": kinds})
        return out

    def api_known_add(self, path, name):
        D.known_add(path, name)
        return self.api_known()

    def api_known_remove(self, key):
        D.known_remove(key)
        return self.api_known()

    # the same costume with another number -----------------------------------
    def api_dlc_numbers(self, n, char=None):
        """Numbers of a character that are free for record n, and the one to propose."""
        cf = self.control()
        c = cf.records[n].costume()
        if not c:
            raise ToolError("Only costumes can change their number")
        char = c[0] if char is None else char
        taken = D.taken_numbers(cf.folder, cf.letter) | D.reserved_numbers(cf.folder, cf.letter, cf)
        first = 25 if char >= 77 else 9
        return {"char": char, "now": list(c), "free": [k for k in range(first, 49) if (char, k) not in taken],
                "best": D.free_number(char, c[1], taken)}

    def api_dlc_move(self, n, char, number):
        cf = self.control()
        if D.open_source(cf.path).renamed:
            raise ToolError("Repair this file first: its texts are in another format")
        base = mods.store(cf.folder)
        jsons = [os.path.join(base, m["id"], "mod.json") for m in mods.installed(cf.folder)]
        step = self.undo.start(cf.path, "Number", [cf.file(f[0]) for f in cf.records[n].files] + jsons)
        try:
            r = D.move_costume(cf, n, char, number)
            cf.save()
        except Exception:
            self.undo.fail(step)
            self.dlc = D.ControlFile(cf.path)
            raise
        for p in r["gone"]:                     # only now: the control file names the new ones
            try:
                os.remove(p)
            except OSError:
                pass
        try:
            mods.adopt(cf.folder, cf.path, r["made"])
        except (ToolError, OSError):
            pass
        self.undo.keep(cf.path, step)
        return dict(self.dlc_view(), result={"shared": r["shared"]})

    # weapons and animals ----------------------------------------------------
    def api_dlc_templates(self, path=""):
        cf = self.control()
        return {"items": D.templates(self.res(), path), "free": D.free_like(cf.folder, cf.letter)}

    def api_dlc_add_like(self, source, n, number, name, text="", model="", icon=""):
        return self._dlc_edit(lambda cf: D.add_like(cf, source, n, number, name, text, model, icon), "Add weapon or animal")

    def api_dlc_free_music(self):
        return D.free_music(self.control(), not self.game().multi)

    def api_dlc_walls(self):
        """Characters whose wallpaper is taken, and by which DLC."""
        cf = self.control()
        used = D.in_use(cf.folder, cf.letter, cf)
        out = {r.character(): os.path.basename(cf.path) for r in cf.records if r.kind == "wallpaper" and r.character() is not None}
        for char in range(D.WALL_CHARS):
            who = used.who("wallpaper", 1746 + char)
            if who:
                out.setdefault(char, who)
        return out

    def api_dlc_add_music(self, number, order, name, name2, data, category=0):
        empires = not self.game().multi
        d = F.read(data)
        if d[:4] in (b"OggS", b"KOVS"):         # the game wants a BIN: make it here
            tmp = tempfile.NamedTemporaryFile(suffix=".bin", delete=False)
            with tmp:
                tmp.write(F.convert_audio(d, "bin")[0][0])
            try:
                return self._dlc_edit(lambda cf: D.add_music(cf, number, order, name, name2, tmp.name, category, empires), "Add music")
            finally:
                os.remove(tmp.name)
        return self._dlc_edit(lambda cf: D.add_music(cf, number, order, name, name2, data, category, empires), "Add music")

    def api_dlc_add_wallpaper(self, char, tiles, icon):
        a, b = base64.b64decode(tiles), base64.b64decode(icon)
        return self._dlc_edit(lambda cf: D.add_wallpaper(cf, char, a, b), "Add wallpaper")

    def api_dlc_zip(self, output, info=None):
        return D.pack_zip(self.control(), output if output.lower().endswith(".zip") else output + ".zip", info)

    def api_listen(self, ref):
        """The music as OGG, for the player of the window."""
        d, _ = self.source(ref)
        return F.convert_audio(d, "ogg")[0][0]

    # pictures: the window reads, converts and draws them -----------------------
    def api_image(self, path):
        if not path.lower().endswith((".png", ".jpg", ".jpeg", ".webp", ".bmp")):
            raise ToolError("Choose a PNG, JPG, WEBP or BMP picture")
        return F.read(path)

    def api_stamp(self, path):
        """When a picture was saved last, to show it again as soon as it changes. Empty: it does not exist."""
        try:
            s = os.stat(path)
        except OSError:
            return {"saved": ""}
        return {"saved": "%d-%d" % (s.st_mtime_ns, s.st_size)}

    def api_save_film(self, path, data):
        """A GIF, a PNG that moves or a video. It never replaces a file: the new one gets a number."""
        d = base64.b64decode(data)
        kind = {b"GIF8": ".gif", b"\x89PNG": ".png", b"\x1aE\xdf\xa3": ".webm"}.get(d[:4], ".mp4" if d[4:8] == b"ftyp" else "")
        if not kind or not path.lower().endswith(kind):
            raise ToolError("Only GIF, PNG and video files can be written here")
        stem, n = path[:-len(kind)], 1
        while os.path.exists(path):
            n += 1
            path = "%s (%d)%s" % (stem, n, kind)
        F.write(path, d)
        return {"path": path, "size": len(d)}

    def api_wardrobe(self):
        """Every costume that a scene can use: [{name, who, number, ref, control}] of the DLC in RES and of the game."""
        out, notes, best = [], [], {}
        try:
            for f in D.control_files(self.res()):                   # the same DLC may be there in several languages
                if f["number"] not in best or "EJT".index(f["letter"]) < "EJT".index(best[f["number"]]["letter"]):
                    best[f["number"]] = f
        except ToolError as e:
            notes.append(str(e))
        for f in best.values():
            try:
                cf = D.open_source(f["path"])
            except (ToolError, struct.error, IndexError):
                continue
            for r in cf.records:
                if r.kind not in ("costume", "animal") or not r.files or r.problem:
                    continue
                path = D.data_path(os.path.dirname(f["path"]), r.files[0][0], f["letter"])
                if os.path.isfile(path):
                    c = r.costume()
                    out.append({"name": next((t for t in (r.texts[0] if r.texts else []) if t), ""), "who": c[0] if c else None,
                                "number": c[1] if c else None, "ref": {"path": path}, "control": f["name"]})
        try:
            ld = self.game()
            s = self.set if self.set and self.set.game else C.Costumes(os.path.join(ld.folder, COSTUMES), GameFiles(self))
            for char in range(len(C.CHARS)):
                for x in s.list(char)["slots"]:
                    if x["file"] is None or x["missing"]:
                        continue
                    n = self.costume_file(s, {"char": char, "slot": x["slot"]})
                    if n < ld.count and ld.entry(n)[2]:
                        out.append({"name": x["name"], "who": char, "number": x["number"], "ref": {"game": n}, "control": ""})
            out += [{"name": name, "who": None, "number": None, "ref": {"game": n}, "control": ""} for n, name in self.mounts()]
        except (ToolError, OSError, struct.error) as e:
            notes.append(str(e))
        return {"items": out, "notes": notes if not out else []}

    def api_packs(self, more=()):
        """The DLC whose costumes can go to a scene together: [{id, control, title, names, items}], one language of each.
        more: control files outside RES. An item is as in api_wardrobe, for characters only."""
        out, best, named = [], {}, D.known()
        try:
            for f in D.control_files(self.res()):
                if f["number"] not in best or "EJT".index(f["letter"]) < "EJT".index(best[f["number"]]["letter"]):
                    best[f["number"]] = f
            owner = {n: m["name"] for m in mods.installed(self.res()) for n in m["files"]}
        except ToolError:
            owner = {}
        found = [(f["path"], f["letter"], f["number"], f["name"]) for f in best.values()]
        for p in more:
            m = mods.CONTROL.fullmatch(os.path.basename(p))
            if m and os.path.isfile(p):
                name = os.path.basename(p)
                found.append((p, os.path.splitext(name)[0][-1].upper(), os.path.splitext(name)[0][:-1], name))
        for path, letter, number, name in found:
            try:
                cf = D.open_source(path)
            except (ToolError, struct.error, IndexError):
                continue
            items, seen = [], {}
            for r in cf.records:
                c = r.costume() if r.kind == "costume" and r.files and not r.problem else None
                data = D.data_path(os.path.dirname(path), r.files[0][0], letter) if c else ""
                if c and os.path.isfile(data):
                    text = next((t for t in (r.texts[0] if r.texts else []) if t), "")
                    seen[text] = seen.get(text, 0) + 1
                    items.append({"name": text, "who": c[0], "number": c[1], "ref": {"path": data}, "control": name})
            if items:
                names = sorted(seen, key=lambda t: -seen[t])
                items.sort(key=lambda x: (x["who"], -seen[x["name"]], x["number"]))         # first the costume that most of them have
                out.append({"id": path, "control": name, "title": (named.get(number) or {}).get("name") or owner.get(name) or "", "names": [t for t in names if t][:3], "items": items})
        return out

    def api_weapons(self):
        """The weapons of the DLC in RES whose model is there: [{name, path, file}]."""
        out, seen = [], set()
        for f in D.control_files(self.res()):
            try:
                cf = D.ControlFile(f["path"])
            except (ToolError, struct.error, IndexError):
                continue
            for r in cf.records:
                if r.kind != "weapon" or not r.files or r.problem:
                    continue
                path = cf.file(r.files[0][0])
                if path in seen or not os.path.isfile(path):
                    continue
                seen.add(path)
                name = next((t for t in (r.texts[0] if r.texts else []) if t), "")
                out.append({"name": name or os.path.basename(path), "path": path, "file": f["name"]})
        return sorted(out, key=lambda x: x["name"].lower())

    def api_game_arms(self):
        """The weapons of the game: [{type, name, right, left}], with the numbers of their models"""
        ld = self.game()
        key = (ld.folder, self.stamp)
        if not self.arms or self.arms[0] != key:
            self.arms = (key, arms.every(ld))
        return self.arms[1]

    def thumb_of(self, ref):
        """What tells one model from another without reading it: the picture is made again when the file changes"""
        if "path" in ref:
            st = os.stat(ref["path"])
            return "%s|%d|%d" % (os.path.normcase(os.path.abspath(ref["path"])), st.st_size, st.st_mtime_ns)
        ld = self.game()
        n = ref["game"]
        if not 0 <= n < ld.count:
            raise ToolError("File %d is empty in the game data" % n)
        return "%s|%d|%s" % (os.path.normcase(ld.folder), n, ld.entry(n))

    def api_thumb(self, ref):
        """The small picture of a model, or nothing if it was never made"""
        return thumbs.get(self.thumb_of(ref))

    def api_thumb_keep(self, ref, data):
        thumbs.put(self.thumb_of(ref), base64.b64decode(data))
        self.thumbs_made += 1
        if self.thumbs_made % 200 == 1:
            thumbs.prune()

    def api_report(self, note="", window=None, path=""):
        """The error report: its texts to look at, or a ZIP if there is a path"""
        return report.save(self, path, note, window) if path else report.write(self, note, window)

    def api_save_png(self, path, data, fresh=False):
        """fresh: never replace a picture that is there; the new one gets a number."""
        d = base64.b64decode(data)
        if not path.lower().endswith(".png") or d[:8] != b"\x89PNG\r\n\x1a\n":
            raise ToolError("Only PNG files can be written here")
        stem, n = path[:-4], 1
        while fresh and os.path.exists(path):
            n += 1
            path = "%s (%d).png" % (stem, n)
        F.write(path, d)
        return {"path": path}

    # copy of the RES folder ----------------------------------------------------
    def res_files(self):
        res = self.res()
        return res, [n for n in os.listdir(res) if os.path.isfile(os.path.join(res, n))]

    def res_base(self):
        return os.path.join(os.path.dirname(self.res()), FOLDER)

    def api_res_info(self):
        res, names = self.res_files()
        base, copies = self.res_base(), []
        for n in sorted(os.listdir(base), reverse=True) if os.path.isdir(base) else []:
            p = os.path.join(base, n)
            if RES_COPY.fullmatch(n) and os.path.isdir(p):
                sizes = [os.path.getsize(os.path.join(d, f)) for d, _, fs in os.walk(p) for f in fs]
                copies.append({"name": n, "size": sum(sizes), "files": sum(e.is_file() for e in os.scandir(p))})
        return {"files": len(names), "size": sum(os.path.getsize(os.path.join(res, n)) for n in names),
                "last": copies[0]["name"] if copies else None, "copies": copies, "folder": base}

    def api_res_copy(self, again=False):
        """Copy RES, and what is needed to uninstall its mods, to "DLC Tool backups".
        A half-made copy never keeps the final name."""
        res, names = self.res_files()
        store = mods.store(res)
        size = sum(os.path.getsize(os.path.join(res, n)) for n in names) \
            + sum(os.path.getsize(os.path.join(d, f)) for d, _, fs in os.walk(store) for f in fs)
        if shutil.disk_usage(res).free < size + (200 << 20):
            raise ToolError("There is not enough space on the disk: the copy takes %d MB" % (size >> 20))
        out = base = os.path.join(self.res_base(), "RES " + time.strftime("%Y-%m-%d %H%M"))
        n = 2
        while os.path.exists(out):
            if not again:
                raise ToolError("There is a copy from this same minute already")
            out, n = "%s (%d)" % (base, n), n + 1
        part = out + " (copying)"
        try:
            shutil.rmtree(part, ignore_errors=True)
            os.makedirs(part)
            for n in names:
                shutil.copyfile(os.path.join(res, n), os.path.join(part, n))
                if os.path.getsize(os.path.join(part, n)) != os.path.getsize(os.path.join(res, n)):
                    raise OSError(0, "size")
            if os.path.isdir(store):
                shutil.copytree(store, os.path.join(part, mods.STORE))
            else:
                os.makedirs(os.path.join(part, mods.STORE))
            os.rename(part, out)
        except (OSError, shutil.Error) as e:
            shutil.rmtree(part, ignore_errors=True)
            raise ToolError("The copy could not be made (%s)" % (getattr(e, "strerror", None) or e))
        return {"files": len(names), "size": size, "folder": out, "last": os.path.basename(out)}

    def _res_folder(self, name):
        p = os.path.join(self.res_base(), name)
        if not RES_COPY.fullmatch(name) or not os.path.isdir(p):
            raise ToolError("That copy does not exist")
        return p

    def api_res_restore(self, name):
        """RES goes back to a copy. The present RES is copied first, so this can be undone too."""
        source = self._res_folder(name)
        now = self.api_res_copy(again=True)
        res, names = self.res_files()
        want = [n for n in os.listdir(source) if os.path.isfile(os.path.join(source, n))]
        keep = {n.lower() for n in want}
        self.dlc = None
        try:
            for n in names:
                if n.lower() not in keep:
                    os.remove(os.path.join(res, n))
            for n in want:
                a, b = os.path.join(source, n), os.path.join(res, n)
                if not os.path.isfile(b) or not filecmp.cmp(a, b, False):
                    shutil.copyfile(a, b)
            store, old = mods.store(res), os.path.join(source, mods.STORE)
            if os.path.isdir(old):
                shutil.rmtree(store, ignore_errors=True)
                shutil.copytree(old, store, dirs_exist_ok=True)
            else:                               # a copy without the list of mods: forget those that are not there now
                for m in mods.installed(res):
                    if not m.get("off") and not any(os.path.isfile(os.path.join(res, f)) for f in m["files"]):
                        shutil.rmtree(os.path.join(store, m["id"]), ignore_errors=True)
        except (OSError, shutil.Error) as e:
            raise ToolError("RES could not be restored completely (%s). Close the game and restore again. What you had is in %s"
                            % (getattr(e, "strerror", None) or e, now["last"]))
        return {"files": len(want), "before": now["last"]}

    def api_res_delete(self, name):
        try:
            shutil.rmtree(self._res_folder(name))
        except OSError as e:
            raise ToolError("Cannot delete %s: %s" % (name, e.strerror or e))

    def api_dlc_drop_missing(self):
        return self._dlc_edit(D.drop_missing, "Remove records without files")

    def api_dlc_merge(self, path):
        return self._dlc_edit(lambda cf: D.merge(cf, path), "Add from another DLC")

    def api_dlc_new(self, letter, number=""):
        folder = self.res()
        if letter not in D.LANGS:
            raise ToolError("Choose T, J or E")
        first, prefix = self.dlc_ids()
        number = str(number).strip() or D.free_id(folder, first)
        answer = D.check_id(folder, number, prefix)
        if not answer["ok"]:
            raise ToolError(answer["text"])
        path = os.path.join(folder, "%s%s.bin" % (number, letter))
        F.write(path, struct.pack("<I", 0))
        return self.api_dlc_open(path)

    def api_dlc_fix_sizes(self):
        return self._dlc_edit(D.fix_sizes, "Correct sizes")

    def api_dlc_check(self, path):
        return {"issues": D.check(path)}

    def api_compare(self, path):
        return D.compare(path)

    def api_convert(self, path, rows):
        out = D.convert(path, {(r["record"], r["part"]): r["text"] for r in rows})
        out["issues"] = D.check(out["target"])
        try:
            mods.adopt(os.path.dirname(os.path.abspath(path)), path, out.pop("files"))
        except (ToolError, OSError):
            pass                                # the conversion itself is done
        return out

    # mods ---------------------------------------------------------------------
    def clean_unpacked(self):
        if getattr(self, "unpacked", None):
            shutil.rmtree(self.unpacked, ignore_errors=True)
        self.unpacked = None

    def api_mods(self):
        res = self.res()
        try:
            maps = Maps(self).list()
        except (ToolError, OSError, struct.error):
            maps = []
        return {"res": res, "maps": maps, "mods": [{"id": m["id"], "name": m["name"], "info": D.clean_info(m.get("info")), "off": bool(m.get("off")), "files": len(m.get("off") or m["files"]),
                                      "controls": sorted(f for f in m.get("off") or m["files"] if mods.CONTROL.fullmatch(f))} for m in mods.installed(res)]}

    def api_mod_open(self, path):
        """Find the DLC folders of a mod: a folder, or a ZIP, 7Z or RAR file."""
        self.clean_unpacked()
        if peek(path):
            return {"map": Maps(self).look(path), "folders": []}
        source = path
        if os.path.isfile(path):
            source = self.unpacked = mods.unpack(path)
        try:
            found = mods.find(source)
        except ToolError:
            self.clean_unpacked()
            raise
        return {"folders": [{"path": f, "short": os.path.relpath(f, source), "name": mods.mod_name(f, path)} for f in found]}

    def api_mod_look(self, folder, letters=None):
        out = mods.look(folder, self.res(), letters)
        del out["names"], out["fill"]
        return out

    def api_mod_on(self, ident, on, free=False):
        self.dlc = None
        return mods.enable(self.res(), ident, free) if on else mods.disable(self.res(), ident)

    def api_mod_clashes(self, ident):
        """What a mod that is off would clash with."""
        m = next((m for m in mods.installed(self.res()) if m["id"] == ident and m.get("off")), None)
        if not m:
            raise ToolError("This mod is not turned off")
        have = sorted({n[-5].upper() for n in m["off"] if mods.CONTROL.fullmatch(n)})
        return self.api_mod_look(os.path.join(mods.store(self.res()), ident, "off"), have)

    def api_mod_install(self, folder, name, letters=None, own=False, free=False):
        out = mods.install(folder, self.res(), name, letters, own, free)
        self.clean_unpacked()
        self.dlc = None
        return out

    def api_mod_cancel(self):
        self.clean_unpacked()

    def api_mod_uninstall(self, ident):
        self.dlc = None
        return mods.uninstall(self.res(), ident)

    def api_audit(self):
        return mods.audit(self.res())

    # game data ------------------------------------------------------------------
    def api_game_info(self):
        ld = self.game()
        res = os.path.isdir(os.path.join(ld.folder, "RES"))
        return {"folder": ld.folder, "count": ld.count, "version": "Xtreme Legends" if ld.multi else "Empires", "res": res}

    def api_extract(self, first, last, output, textures=False):
        ld = self.game()
        if last < first:
            raise ToolError("The last number must not be lower than the first")
        done, dds, bad = 0, 0, []
        for i in range(first, min(last, ld.count - 1) + 1):
            try:
                d = ld.get(i)
            except ToolError as e:
                bad.append("%d: %s" % (i, e))
                continue
            if not d:
                continue
            F.write(os.path.join(output, "%d.data" % i), d)
            done += 1
            if textures:
                try:
                    for n, k, t in g1.texture_list(d):
                        if t.known:
                            F.write(os.path.join(output, "textures", str(i), "%d_%d.dds" % (n, k)), g1.dds_make(d, t))
                            dds += 1
                except (ToolError, struct.error, IndexError):
                    bad.append("%d: the textures could not be read" % i)
        if not done and not bad:
            raise ToolError("Those numbers are empty in the game data")
        return {"files": done, "textures": dds, "errors": bad[:20], "error_count": len(bad), "output": output}

    def api_import(self, number, source):
        ld = self.game()
        d = F.read(source)
        if F.is_compressed(d) and ld.entry(number)[3] == 1:
            d = F.decompress(d)
        done = self.replace(number, d, "Imported " + os.path.basename(source))
        return {"size": len(d), "changed": done}

    def api_texture_slots(self, number):
        d = self.game().get(number)
        slots = [t for _, _, t in g1.texture_list(d)] if d else []
        if not slots:
            raise ToolError("File %d of the game has no textures" % number)
        return [{"w": t.w, "h": t.h, "dxt": t.dxt, "bgra": t.type == 1, "levels": t.levels} for t in slots]

    def api_texture_file(self, number, most):
        """The file that a texture pack means: some tools count the files of the game from 1."""
        ld = self.game()
        for n in (number, number - 1):
            if 0 <= n < ld.count:
                try:
                    if len(g1.texture_list(ld.get(n))) >= most:
                        return {"number": n}
                except (ToolError, ValueError, IndexError):
                    continue
        return {"number": number}

    def api_texture_find(self, files, sizes=None):
        """Files of the game where every picture fits by size. Packs made for another version of the game
        have another file number. sizes: {path: [w, h]} of the pictures that are not DDS."""
        want = []
        for f in files:
            m = re.match(r"\d+[-_](\d+)", os.path.basename(f))
            if not m:
                raise ToolError("%s: the name must start with the file and texture numbers, as 0008-114" % os.path.basename(f))
            if sizes and f in sizes:
                want.append((int(m.group(1)), *sizes[f]))
            else:
                d = F.read(f)
                if d[:4] != b"DDS " or len(d) < 128:
                    raise ToolError("%s is not a DDS file" % os.path.basename(f))
                h, w = struct.unpack_from("<2I", d, 12)
                want.append((int(m.group(1)), w, h))
        most, ld, out = max(n for n, _, _ in want), self.game(), []
        least = sum(w * h // 2 for _, w, h in want)         # no format takes less than half a byte per point
        for n in range(ld.count):
            _, real, stored, _ = ld.entry(n)
            if not stored or real < least:
                continue
            try:
                raw = ld.get(n, raw=True)
                if b"GT1G" not in F.first_block(raw):
                    continue
                slots = [t for _, _, t in g1.texture_list(F.unpacked(raw))]
            except (ToolError, ValueError, IndexError, struct.error):
                continue
            first = [b for b in (0, 1) if most - b < len(slots) and all(k >= b and (slots[k - b].w, slots[k - b].h) == (w, h) for k, w, h in want)]
            if first:
                out.append({"number": n, "textures": len(slots), "first": first})
        return out[:50]

    def api_dds_batch(self, files, number=None, apply=False, data=None, base=None):
        """Replace many textures of one game file from DDS files named <file>-<texture>..., as 0008-114.dds."""
        names = {}
        for f in files:
            m = re.match(r"(\d+)[-_](\d+)", os.path.basename(f))
            if not m:
                raise ToolError("%s: the name must start with the file and texture numbers, as 0008-114" % os.path.basename(f))
            names.setdefault(int(m.group(1)), []).append((int(m.group(2)), f))
        if number is None:
            if len(names) != 1:
                raise ToolError("Choose DDS files of one game file at a time")
            number = next(iter(names))
            number = self.api_texture_file(number, max(n for n, _ in names[number]))["number"]
        items = sorted(x for v in names.values() for x in v)
        if len({n for n, _ in items}) != len(items):
            raise ToolError("Two DDS files are for the same texture")
        ld = self.game()
        d = ld.get(number)
        slots = [t for _, _, t in g1.texture_list(d)] if d else []
        if not slots:
            raise ToolError("File %d of the game has no textures" % number)
        best = []
        for first in (0, 1) if base is None else (base,):   # some tools count from 0 and others from 1
            new, bad = d, []
            for n, f in items:
                if not 0 <= n - first < len(slots):
                    bad.append("%s: the file has %d textures" % (os.path.basename(f), len(slots)))
                    continue
                try:
                    new = g1.dds_put(new, slots[n - first], base64.b64decode(data[f]) if data and f in data else F.read(f))
                except ToolError as e:
                    bad.append("%s: %s" % (os.path.basename(f), e))
            best.append((len(bad), first, bad, new))
        fits = [b for b in best if not b[0]]
        if not fits:
            _, first, bad, _ = min(best, key=lambda b: b[:2])
            raise ToolError("%d of %d files do not fit file %d, so nothing was changed. First: %s"
                            % (len(bad), len(items), number, bad[0]))
        if len(fits) == 2 and apply not in ("0", "1"):
            return {"number": number, "count": len(items), "ambiguous": True}
        _, first, _, new = fits[int(apply)] if len(fits) == 2 else fits[0]
        if apply:
            self.replace(number, new, "%d textures replaced" % len(items))
        return {"number": number, "count": len(items), "first": first, "done": bool(apply)}

    def api_backups(self):
        return Vault(self.game()).list()

    def api_restore(self, number, version=0):
        try:
            return {"how": Vault(self.game()).restore(number, version)}
        finally:
            self.link = None

    def api_undo_import(self):
        v = Vault(self.game())
        if not v.log["files"]:
            raise ToolError("There is no backup: nothing was imported yet")
        try:
            return v.restore_all()
        finally:
            self.link = None

    @staticmethod
    def padded(d):
        """Politan's model file lacks its last byte: fill up to 16 so that its textures are found."""
        d = F.unpacked(d)
        return d + bytes(-len(d) % 16)

    def source(self, ref):
        """Bytes for a preview: {'game': n}, {'path': p}, {'dlc': n}, {'char', 'slot'} or {'char', 'index'}."""
        if "path" in ref:
            return F.read(ref["path"]), os.path.basename(ref["path"])
        if "dlc" in ref:
            cf = self.control()
            r = cf.records[ref["dlc"]]
            if not r.files:
                raise ToolError("This record has no files")
            p = cf.file(r.files[0][0])
            if not os.path.isfile(p):           # a renamed file still points at the other letter
                p = next((q for q in (D.data_path(cf.folder, r.files[0][0], x) for x in D.LANGS) if os.path.isfile(q)), p)
            d = F.read(p)
            if r.kind in D.TWO_FILES:  # model and textures are in two files
                q = D.data_path(cf.folder, r.files[-1][0], p[-5])
                if os.path.isfile(q):
                    d = self.padded(d) + F.unpacked(F.read(q))
            return d, os.path.basename(p)
        if "index" in ref:
            p = self.costumes().lib_path(ref["char"], ref["index"])
            return F.read(p), os.path.basename(p)
        if "char" in ref:
            s = self.costumes()
            s._check(ref["char"], ref["slot"])
            n = self.costume_file(s, ref)
        else:
            n = ref["game"]
        if self.set and not self.set.game and os.path.isfile(self.set.p("%d.data" % n)):
            return F.read(self.set.p("%d.data" % n)), "%d.data" % n
        d = self.game().get(n)
        if not d:
            raise ToolError("File %d is empty in the game data" % n)
        return d, "%d.data" % n

    def costume_file(self, s, ref):
        """The number of the file of a costume: in the folder, or in the game, where original ones have another."""
        n = s.value(ref["char"], ref["slot"]) + C.FIRST
        if not s.game and os.path.isfile(s.p("%d.data" % n)):
            return n
        ld, real = self.game(), C.game_file(n)
        return real if real < ld.count and ld.entry(real)[2] else n

    def api_preview(self, ref, levels=False):
        d, title = self.source(ref)
        return g1.preview(d, title, levels)

    # scenes kept with a name -------------------------------------------------------
    def saved_scenes(self):
        if not os.path.isfile(SCENES):
            return {}
        try:
            found = json.loads(F.read(SCENES))
            return {k: v for k, v in found.items() if isinstance(v, dict) and isinstance(v.get("scene"), str)}
        except (ValueError, AttributeError):
            raise ToolError("The file scenes.json is damaged. Rename it to begin again.")

    def api_scenes(self):
        """[{name, scene, picture, when}], the newest first"""
        return sorted(({"name": k, "scene": v["scene"], "picture": v.get("picture", ""), "when": v.get("when", 0)} for k, v in self.saved_scenes().items()), key=lambda x: -x["when"])

    def api_scene_save(self, name, scene, picture="", new=False):
        """new: it does not replace the one that has the same name"""
        name, found = name.strip()[:80], self.saved_scenes()
        if not name:
            raise ToolError("Write a name for the scene.")
        if new:
            n, first = 2, name
            while name in found:
                name, n = "%s (%d)" % (first, n), n + 1
        found[name] = {"scene": scene, "picture": picture, "when": round(time.time(), 1)}
        F.write(SCENES, json.dumps(found, indent=1).encode())
        return {"name": name}

    def api_scene_delete(self, name):
        found = self.saved_scenes()
        found.pop(name, None)
        F.write(SCENES, json.dumps(found, indent=1).encode())

    # the maps of the game, behind the scene ----------------------------------------
    def map_folder(self):
        try:
            return self.res()
        except ToolError:
            return ""

    def api_maps(self):
        """The maps of the game and of its DLC: [{n, name, dlc}]. Not every name is known."""
        ld, res = self.game(), self.map_folder()
        return [{"n": n, "name": stage.NAMES.get(n, ""), "dlc": n in stage.DLC} for n in range(stage.MOST) if stage.exists(ld, res, n)]

    def api_map_plan(self, n):
        return stage.plan(self.game(), self.map_folder(), n)

    def api_map(self, n):
        return stage.whole(self.game(), self.map_folder(), n)

    def api_map_save(self, n, items):
        """Put pictures on the textures of a map, all of them in one go. items: [{part, file, index, data}], data is a DDS."""
        return {"count": Maps(self).save(n, [dict(x, data=base64.b64decode(x["data"])) for x in items])}

    def api_map_state(self, n):
        """How many textures of a map are not the original ones"""
        return Maps(self).state(n)

    def api_map_restore(self, n):
        return {"files": Maps(self).restore(n)}

    def api_map_share(self, n, path, info, names):
        return Maps(self).share(n, path, info, names)

    def api_map_mod_install(self, path, name):
        return Maps(self).install(path, name)

    def api_map_mod_on(self, ident, on):
        return {"left": Maps(self).turn(ident, on)}

    def api_map_mod_uninstall(self, ident):
        return Maps(self).uninstall(ident)

    # the animals to ride ----------------------------------------------------------
    def mounts(self):
        """[(file, name)] of the animals of the game that somebody can ride"""
        ld = self.game()
        key = (ld.folder, self.stamp)
        if not self.stable or self.stable[0] != key:
            found, herd = [], self.beasts()
            for n, (name, moves) in beast.MODELS.items():
                if ld.multi and n < ld.count and 0 < ld.entry(n)[1] < 8 << 20:
                    try:
                        d = F.unpacked(ld.get(n))
                        m = g1.Model(d, *g1.find(d, b"_M1G")[0])
                        if not m.person() and g1.seat(m) is not None:
                            sure = beast.choose(herd, len(m.bone_ids), m.bones[m.bone_ids[1]][1][1]) == moves
                            found.append((n, name if sure else "Animal of the game, file %d" % n))
                    except (ToolError, struct.error, IndexError, KeyError, ValueError):
                        continue
            self.stable = (key, found)
        return self.stable[1]

    def beasts(self):
        """{number: (motions, height of the hips)} of the animals of the game"""
        ld = self.game()
        key = (ld.folder, self.stamp)
        if not self.herd or self.herd[0] != key:
            found = {}
            for n in beast.FILES:
                if ld.multi and n < ld.count and ld.entry(n)[2]:
                    try:
                        found[n] = beast.every(F.unpacked(ld.get(n)))
                    except (ToolError, struct.error, ValueError):
                        continue
            self.herd = (key, found)
        return self.herd[1]

    def api_beast(self, bones, hip):
        """The motions of an animal with these bones: {file, moves: [{id, seconds}]}. file is None if the game has none for it."""
        found = self.beasts()
        n = beast.choose(found, bones, hip)
        return {"file": n, "moves": [{"id": k, "seconds": round(m.length / (m.fps or 60), 2)} for k, m in sorted(found[n][0].items())] if n else []}

    def api_beast_motion(self, bones, hip, move):
        found = self.beasts()
        n = beast.choose(found, bones, hip)
        if n is None or move not in found[n][0]:
            raise ToolError("Motion not found")
        return beast.pack(found[n][0][move], bones, hip / found[n][1])

    # motions of the game, to pose the costumes -----------------------------------
    def motions(self, kind, who):
        ld, n = self.game(), M.file_of(kind, who)
        key = (ld.folder, self.stamp, n)
        if not self.moves or self.moves[0] != key:
            found = {}
            if ld.multi and n < ld.count:
                found = M.every(F.unpacked(ld.get(n)))
            if not found:
                raise ToolError("The motions could not be read. They are only known for Dynasty Warriors 8 Xtreme Legends.")
            self.moves = (key, found)
        return self.moves[1]

    def api_motions(self, kind, who):
        return [{"n": n, "id": m.action, "seconds": round(m.length / (m.fps or 60), 1)} for n, m in self.motions(kind, who).items()]

    def api_has_motions(self):
        """Are the motions of the game where this program knows them? Then the poses made by hand are not needed."""
        try:
            return {"ok": all(M.actions(F.unpacked(self.game().get(M.file_of(k, 0)))) for k in M.SETS)}
        except (ToolError, OSError):
            return {"ok": False}

    def api_motion(self, kind, who, n):
        found = self.motions(kind, who)
        if n not in found:
            raise ToolError("Motion not found")
        return M.pack(found[n], self.face(who) if kind == "own" else None, n)

    def face(self, who):
        found = self.motions("own", who)
        if self.head is None or self.head[0] != self.moves[0]:
            self.head = (self.moves[0], M.Face(found))
        return self.head[1]

    def api_faces(self, who):
        """The expressions that the game has for a character, looked for in the character's own motions."""
        f = self.face(who)
        if not f.size:
            raise ToolError("This character has no expressions in the game.")
        return {"size": f.size, "faces": f.search()}

    def api_face(self, who, n, f):
        face = self.face(who)
        if n not in face.motions:
            raise ToolError("Motion not found")
        return {"size": face.size, "d": face.one(n, f)}

    def api_dds_export(self, ref, file, index, output):
        d = F.unpacked(self.source(ref)[0])
        t = next((t for n, i, t in g1.texture_list(d) if (n, i) == (file, index)), None)
        if not t:
            raise ToolError("Texture not found")
        F.write(output, g1.dds_make(d, t))

    def api_dds_try(self, ref, file, index, source="", data=None):
        """The pixels that a replacement would leave in the file, to see them first. Nothing is written."""
        d = F.unpacked(self.source(ref)[0])
        t = next((t for n, i, t in g1.texture_list(d) if (n, i) == (file, index)), None)
        if not t:
            raise ToolError("Texture not found")
        new = g1.dds_put(d, t, base64.b64decode(data) if data else F.read(source))
        return bytes(new[t.data:t.data + (t.w * t.h * 4 if not t.dxt else max(1, (t.w + 3) // 4) * max(1, (t.h + 3) // 4) * (8 if t.dxt == 1 else 16))])

    def api_dds_import(self, ref, file, index, source="", data=None):
        raw, _ = self.source(ref)
        packed = F.is_compressed(raw)
        d = F.unpacked(raw)
        t = next((t for n, i, t in g1.texture_list(d) if (n, i) == (file, index)), None)
        if not t:
            raise ToolError("Texture not found")
        new = g1.dds_put(d, t, base64.b64decode(data) if data else F.read(source))
        if packed:
            new = F.compress(new)
        path = None
        if "path" in ref:
            path = ref["path"]
        elif "dlc" in ref:
            cf = self.control()
            r = cf.records[ref["dlc"]]
            path = cf.file(r.files[0][0])
            if r.kind in D.TWO_FILES:  # put the texture in its own file
                ends = (r.files[0][0], r.files[-1][0])       # a weapon may have more models between
                old = [F.read(cf.file(f)) for f in ends]
                cut = len(self.padded(old[0]))
                one = t.data >= cut             # which of the two files holds it
                path, new = cf.file(ends[one]), new[cut:] if one else new[:len(F.unpacked(old[0]))]
                if F.is_compressed(old[one]):
                    new = F.compress(new)
        elif "index" in ref:
            path = self.set.lib_path(ref["char"], ref["index"])
        else:
            n = ref["game"] if "game" in ref else self.costume_file(self.set, ref)
            if self.set and not self.set.game and os.path.isfile(self.set.p("%d.data" % n)):
                path = self.set.p("%d.data" % n)
            else:
                self.replace(n, F.unpacked(new), "Texture %d replaced" % (index + 1))
        if path and "dlc" in ref:
            cf = self.control()
            step = self.undo.start(cf.path, "Replace texture", [path])
            try:
                F.backup(path)
                F.write(path, new)
                if D.fix_sizes(cf):
                    cf.save()
            except Exception:
                self.undo.fail(step)
                raise
            self.undo.keep(cf.path, step)
            return {"undo": self.undo.last(cf.path)}
        if path:
            F.backup(path)
            F.write(path, new)

    def api_convert_files(self, files, output, action, loop=0):
        """action: ogg, kvs, bin, compress or decompress."""
        done, bad = 0, []
        for p in files:
            base = os.path.splitext(os.path.basename(p))[0]
            try:
                d = F.read(p)
                if action == "compress":
                    F.write(os.path.join(output, os.path.basename(p)), F.compress(d))
                elif action == "decompress":
                    F.write(os.path.join(output, os.path.basename(p)), F.decompress(d))
                elif action in ("ogg", "kvs", "bin"):
                    tracks = F.convert_audio(d, action, loop)
                    for i, (t, _) in enumerate(tracks):
                        F.write(os.path.join(output, base + ("_%d" % i if len(tracks) > 1 else "") + "." + action), t)
                else:
                    raise ToolError("Unknown action")
                done += 1
            except (ToolError, struct.error) as e:
                bad.append("%s: %s" % (os.path.basename(p), e))
        return {"files": done, "errors": bad[:20], "error_count": len(bad), "output": output}

    # saves ------------------------------------------------------------------------
    def api_save_info(self, path=""):
        out = {"versions": [{"id": k, "name": v["name"]} for k, v in saves.keys().items()]}
        if path:
            v = saves.identify(F.read(path))
            out.update(path=path, version=v, name=saves.keys()[v]["name"] if v else None)
        return out

    def api_save_convert(self, path, target, output):
        src = saves.convert_file(path, target, output)
        return {"from": saves.keys()[src]["name"], "to": saves.keys()[target]["name"], "output": output}

    def api_save_chars(self, path):
        return {"characters": [dict(x, name=n) for n, x in zip(C.CHARS, saves.characters(F.read(path)))],
                "limits": {f[0]: [f[4], f[5]] for f in saves.FIELDS}}

    def api_save_edit(self, path, changes, stages=False):
        out = saves.edit(F.read(path), changes, stages)
        F.backup(path)
        F.write(path, out)

    def api_save_learn(self, path, name="Japanese (Shin Sangokumusou 7)", version="japanese"):
        saves.learn(F.read(path), re.sub(r"\W", "", version) or "japanese", name)
        return self.api_save_info(path)


TOOL = Tool()
LAST = [0]                      # minutes without a sign of life from the window


def watch(server):
    """Close the program five minutes after its window is closed."""
    while LAST[0] < 5:
        time.sleep(60)
        LAST[0] += 1
    server.shutdown()



class Handler(http.server.BaseHTTPRequestHandler):
    protocol_version = "HTTP/1.1"

    def log_message(self, *a):
        pass

    def reply(self, code, body, kind="application/json"):
        self.send_response(code)
        self.send_header("Content-Type", kind)
        self.send_header("Content-Length", str(len(body)))
        self.send_header("Cache-Control", "no-store")
        self.end_headers()
        self.wfile.write(body)

    def local(self):
        host = self.headers.get("Host", "")
        return host.split(":")[0] in ("127.0.0.1", "localhost")

    def do_GET(self):
        if not self.local():
            return self.reply(403, b"")
        url = urllib.parse.urlsplit(self.path)
        name = url.path.lstrip("/") or "index.html"
        if name == "index.html":
            if urllib.parse.parse_qs(url.query).get("t", [""])[0] != TOKEN:
                return self.reply(403, b"Open DW8XL DLC Tool from its launcher.", "text/plain")
        folder = UI
        if name.startswith("manual/"):
            folder, name = MANUAL, name[7:]
        if not re.fullmatch(r"(img/[\w\-]+/)?[\w\-][\w.\-]*", name) or not os.path.isfile(os.path.join(folder, name)):
            return self.reply(404, b"")
        kind = {".js": "text/javascript", ".css": "text/css", ".html": "text/html", ".webp": "image/webp"}.get(
            os.path.splitext(name)[1]) or mimetypes.guess_type(name)[0] or "application/octet-stream"
        page = F.read(os.path.join(folder, name))
        if name == "index.html" and folder == UI:                # the right colors from the first moment
            page = page.replace(b"{ver}", APP_VER.encode()).replace(b"{repo}", REPO_URL.encode())
            theme = TOOL.settings.get("theme")
            if theme in ("light", "system"):
                page = page.replace(b'data-theme="dark"', b'data-theme="%s"' % theme.encode(), 1)
        self.reply(200, page, kind + "; charset=utf-8")

    def do_POST(self):
        size = int(self.headers.get("Content-Length") or 0)
        body = self.rfile.read(min(size, 200_000_000))
        if not self.local() or self.headers.get("X-Token") != TOKEN:
            return self.reply(403, b'{"error": "Not allowed"}')
        LAST[0] = 0
        name = self.path.replace("/api/", "", 1)
        fn = getattr(TOOL, "api_" + name, None) if re.fullmatch(r"\w+", name) else None
        if name == "quit":
            self.reply(200, b"{}")
            return threading.Thread(target=self.server.shutdown).start()
        if not fn:
            return self.reply(404, b'{"error": "Unknown command"}')
        try:
            args = json.loads(body or b"{}")
            with LOCK:
                out = fn(**args)
            if isinstance(out, bytes):
                return self.reply(200, out, "application/octet-stream")
            return self.reply(200, json.dumps(out if out is not None else {}).encode())
        except ToolError as e:
            msg = str(e)
        except OSError as e:
            msg = "%s: %s" % (e.strerror or "File error", e.filename or "")
        except Exception as e:
            traceback.print_exc()
            # to send with a report: the window shows only one line
            log_error("%s %s  %s" % (APP_NAME, APP_VER, name), traceback.format_exc())
            msg = "Unexpected problem (%s: %s). Nothing else was changed." % (type(e).__name__, e)
        self.reply(400, json.dumps({"error": msg}).encode())


def open_window(url):
    """Edge or Chrome without the browser frame; otherwise the normal browser."""
    if os.name == "nt":
        roots = [os.environ.get(k, "") for k in ("ProgramFiles(x86)", "ProgramFiles", "LocalAppData")]
        for sub in (r"Microsoft\Edge\Application\msedge.exe", r"Google\Chrome\Application\chrome.exe"):
            for r in roots:
                exe = os.path.join(r, sub)
                if r and os.path.isfile(exe):
                    subprocess.Popen([exe, "--app=" + url, "--window-size=1360,860"])
                    return
    webbrowser.open(url)


def main():
    try:
        start()
    except Exception:                           # before the window opens there is no other way to see it
        log_error("%s %s  start" % (APP_NAME, APP_VER), traceback.format_exc())
        raise


def start():
    port = int(sys.argv[1]) if len(sys.argv) > 1 else 0
    srv = http.server.ThreadingHTTPServer(("127.0.0.1", port), Handler)
    srv.daemon_threads = True
    url = "http://127.0.0.1:%d/?t=%s" % (srv.server_address[1], TOKEN)
    print("%s %s is running. It closes by itself when you finish.\n%s" % (APP_NAME, APP_VER, url), flush=True)
    threading.Thread(target=watch, args=(srv,), daemon=True).start()
    if "--no-window" not in sys.argv:
        open_window(url)
    try:
        srv.serve_forever()
    except KeyboardInterrupt:
        pass
