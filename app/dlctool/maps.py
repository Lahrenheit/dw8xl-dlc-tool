"""Maps with other textures: bring the original back, and share them as a mod that can be taken out again.

A map mod is a ZIP with map.json, which says of which map each texture is, and the textures as the game keeps them:
{"dw8xl_map": 1, "map": 38, "info": {name, author, description}, "textures": [{part, file, index, w, h, dxt, name}]}
What each one replaced is kept in "DLC Tool mods/<name>/", next to the game, as with the mods of RES."""
import io
import json
import os
import re
import shutil
import struct
import time
import zipfile

from . import dlc as D
from . import formats as F
from . import g1, stage
from .formats import ToolError
from .mods import STORE
from .vault import Vault

MARK, LIST = "dw8xl_map", "map.json"
PARTS = ("ground", "things")
BIGGEST = 64 << 20                      # of one texture, so that a damaged ZIP cannot fill the memory


def slots(d):
    return {(f, k): t for f, k, t in g1.texture_list(d)}


class Maps:
    """tool: the server, which knows the game, its RES folder and how to replace a file with its backup"""

    def __init__(self, tool):
        self.tool, self.ld, self.res = tool, tool.game(), tool.map_folder()
        self.store = os.path.join(self.ld.folder, STORE)

    def check(self, n):
        if not isinstance(n, int) or not 0 <= n < stage.MOST or not stage.exists(self.ld, self.res, n):
            raise ToolError("This map is not in your game: %s. It may come with a DLC." % (stage.NAMES.get(n) or "map %s" % n))

    def path(self, part, n):
        """The file of RES of a DLC map; the others are in LINKDATA"""
        if n not in stage.DLC:
            return None
        p = stage.dlc_files(self.res, n).get(part)
        if not p:
            raise ToolError("This map is not in the game.")
        return p

    def raw(self, part, n):
        p = self.path(part, n)
        return F.read(p) if p else self.ld.get(stage.number(part, n))

    def read(self, part, n):
        return F.unpacked(self.raw(part, n))

    def original(self, part, n):
        """The file as the game brought it, or None if it was never replaced"""
        p = self.path(part, n)
        if p:
            return F.unpacked(F.read(p + ".bak")) if os.path.isfile(p + ".bak") else None
        f = Vault(self.ld).log["files"].get(str(stage.number(part, n)))
        if not f:
            return None
        v = Vault(self.ld).path(f["versions"][0])
        return F.unpacked(F.read(v)) if os.path.isfile(v) else None

    def write(self, part, n, d, what):
        p = self.path(part, n)
        if not p:
            self.tool.replace(stage.number(part, n), d, what)
            self.ld = self.tool.game()
            return
        old = F.read(p)
        F.backup(p)
        F.write(p, F.compress(d, struct.unpack_from("<I", old)[0]) if F.is_compressed(old) else d)

    def save(self, n, items):
        """Put pictures on the textures of a map, all of them in one go. items: [{part, file, index, data}], data is a DDS."""
        done = 0
        for part in PARTS:
            mine = [x for x in items if x["part"] == part]
            if not mine:
                continue
            d = self.read(part, n)
            have = slots(d)
            for x in mine:
                t = have.get((x["file"], x["index"]))
                if not t:
                    raise ToolError("Texture not found")
                d = g1.dds_put(d, t, x["data"])
                done += 1
            self.write(part, n, d, "Textures of map %d" % (n + 1))
        return done

    # back to the original -------------------------------------------------------------
    def changed(self, n):
        """[{part, file, index, t, now}] of every texture that is not the original one"""
        self.check(n)
        out = []
        for part in PARTS:
            old = self.original(part, n)
            now = self.read(part, n) if old is not None else None
            if old is None or old == now:
                continue
            was = slots(old)
            for k, t in slots(now).items():
                o = was.get(k)
                a = now[t.data:t.data + t.size]
                if o is None or (o.w, o.h, o.type, o.size) != (t.w, t.h, t.type, t.size) or old[o.data:o.data + o.size] != a:
                    out.append({"part": part, "file": k[0], "index": k[1], "t": t, "now": a})
        return out

    def state(self, n):
        return {"changed": len(self.changed(n))}

    def restore(self, n):
        """The map as the game brought it. The mods of this map stay in the list, turned off."""
        self.check(n)
        done = 0
        for part in PARTS:
            old = self.original(part, n)
            if old is None or old == self.read(part, n):
                continue
            p = self.path(part, n)
            if p:
                shutil.copyfile(p + ".bak", p)
            else:
                Vault(self.ld).restore(stage.number(part, n))
                self.tool.link = None
                self.ld = self.tool.game()
            done += 1
        for m in self.installed():
            if m["map"] == n and m["on"]:
                m["on"] = False
                self.note(m)
        return done

    # share -------------------------------------------------------------------------------
    def share(self, n, path, info, names):
        """names: {"part file index": what this texture is}"""
        found = self.changed(n)
        if not found:
            raise ToolError("This map has no new textures to share. Save them in the game first.")
        info = D.clean_info(info)
        head = {MARK: 1, "map": n, "place": stage.NAMES.get(n, ""), "info": info, "textures": []}
        out = io.BytesIO()
        with zipfile.ZipFile(out, "w", zipfile.ZIP_DEFLATED, compresslevel=6) as z:
            for k, x in enumerate(found):
                t, name = x["t"], "textures/%03d.bin" % k
                said = names.get("%s %d %d" % (x["part"], x["file"], x["index"]), "")
                head["textures"].append({"part": x["part"], "file": x["file"], "index": x["index"], "w": t.w, "h": t.h, "type": t.type, "data": name, "name": str(said)[:80]})
                z.writestr(name, x["now"])
            z.writestr(LIST, json.dumps(head, ensure_ascii=False, indent=1))
        F.write(path, out.getvalue())
        return {"path": path, "count": len(found), "size": len(out.getvalue())}

    # install and take out --------------------------------------------------------------------
    def installed(self):
        out = []
        for n in sorted(os.listdir(self.store)) if os.path.isdir(self.store) else []:
            p = os.path.join(self.store, n, LIST)
            if not os.path.isfile(p):
                continue
            try:
                m = json.loads(F.read(p))
                m["id"] = n
                if m.get(MARK) == 1 and isinstance(m["map"], int) and isinstance(m["textures"], list):
                    out.append(m)
            except (ToolError, ValueError, KeyError, TypeError):
                continue
        return sorted(out, key=lambda m: m.get("order", 0))

    def note(self, m):
        F.write(os.path.join(self.store, m["id"], LIST), json.dumps({k: v for k, v in m.items() if k != "id"}, ensure_ascii=False, indent=1).encode("utf-8"))

    def list(self):
        return [{"id": m["id"], "name": m["name"], "info": D.clean_info(m.get("info")), "map": m["map"], "place": stage.NAMES.get(m["map"], ""), "off": not m["on"], "count": len(m["textures"])} for m in self.installed()]

    def one(self, ident):
        m = next((m for m in self.installed() if m["id"] == ident), None)
        if not m:
            raise ToolError("This mod is not in the list any more")
        return m

    def file(self, m, k, kind):
        return os.path.join(self.store, m["id"], kind, "%03d.bin" % k)

    def look(self, path):
        """What a map mod has, or None if this ZIP is something else"""
        head = peek(path)
        if head is None:
            return None
        n = head["map"]
        self.check(n)
        clash = sorted({m["name"] for m in self.installed() if m["map"] == n and m["on"] and
                        {(t["part"], t["file"], t["index"]) for t in m["textures"]} & {(t["part"], t["file"], t["index"]) for t in head["textures"]}})
        return {"path": path, "map": n, "place": stage.NAMES.get(n, ""), "info": D.clean_info(head.get("info")), "count": len(head["textures"]), "names": [t["name"] for t in head["textures"] if t.get("name")][:40], "clash": clash}

    def install(self, path, name):
        head = peek(path)
        if head is None:
            raise ToolError("This file is not a map mod")
        n, name = head["map"], (name or "").strip()[:80] or "Map"
        self.check(n)
        files, have = {}, {}
        with zipfile.ZipFile(path) as z:
            for k, t in enumerate(head["textures"]):
                if t["part"] not in have:
                    d = self.read(t["part"], n)
                    have[t["part"]] = (d, slots(d))
                d, S = have[t["part"]]
                mine = S.get((t["file"], t["index"]))
                if not mine or (mine.w, mine.h, mine.type) != (t["w"], t["h"], t["type"]) or z.getinfo(t["data"]).file_size != mine.size:
                    raise ToolError("This mod does not fit the map of your game, so nothing was changed")
                files[k] = (z.read(t["data"]), d[mine.data:mine.data + mine.size])
        ident = base = re.sub(r'[<>:"/\\|?*\x00-\x1f]', "_", name).strip(" .")[:60] or "Map"
        while os.path.exists(os.path.join(self.store, ident)):
            ident = "%s (%d)" % (base, int((re.search(r" \((\d+)\)$", ident) or [0, 1])[1]) + 1)
        all_ = self.installed()
        m = {MARK: 1, "id": ident, "name": name, "map": n, "info": D.clean_info(head.get("info")), "on": False, "order": max([x.get("order", 0) for x in all_], default=0) + 1,
             "when": time.strftime("%Y-%m-%d %H:%M"), "textures": [{k: t[k] for k in ("part", "file", "index", "w", "h", "type")} for t in head["textures"]]}
        try:
            for k, (new, old) in files.items():
                F.write(self.file(m, k, "new"), new)
                F.write(self.file(m, k, "old"), self.under(all_, m, k) or old)
            self.note(m)
            self.turn(ident, True)
        except (ToolError, OSError):
            shutil.rmtree(os.path.join(self.store, ident), ignore_errors=True)
            raise
        return {"id": ident, "count": len(files)}

    def under(self, all_, m, k):
        """What the game had before the first mod that covers this texture, if one that is on covers it"""
        t = m["textures"][k]
        for x in all_:
            if x["map"] != m["map"] or not x["on"] or x["id"] == m["id"]:
                continue
            for j, u in enumerate(x["textures"]):
                if (u["part"], u["file"], u["index"]) == (t["part"], t["file"], t["index"]):
                    return F.read(self.file(x, j, "old"))
        return None

    def turn(self, ident, on):
        """Put the textures of a mod, or take them out: then the last of the other mods that has them stays, or what was before.
        A texture that somebody changed afterwards is left alone. Returns how many were left."""
        m, all_, left = self.one(ident), self.installed(), 0
        self.check(m["map"])
        for part in PARTS:
            mine = [(k, t) for k, t in enumerate(m["textures"]) if t["part"] == part]
            if not mine:
                continue
            d = bytearray(self.read(part, m["map"]))
            have, new = slots(bytes(d)), False
            for k, t in mine:
                s = have.get((t["file"], t["index"]))
                put = F.read(self.file(m, k, "new"))
                if not s or s.size != len(put):
                    raise ToolError("This mod does not fit the map of your game, so nothing was changed")
                if not on:
                    if bytes(d[s.data:s.data + s.size]) != put:
                        over = any(x["on"] and x["map"] == m["map"] and x["id"] != ident and any((u["part"], u["file"], u["index"]) == (part, t["file"], t["index"]) for u in x["textures"]) for x in all_)
                        left += not over
                        continue
                    put = F.read(self.file(m, k, "old"))
                    for x in reversed(all_):
                        j = next((j for j, u in enumerate(x["textures"]) if (u["part"], u["file"], u["index"]) == (part, t["file"], t["index"])), None)
                        if x["on"] and x["map"] == m["map"] and x["id"] != ident and j is not None:
                            put = F.read(self.file(x, j, "new"))
                            break
                d[s.data:s.data + s.size] = put
                new = True
            if new:
                self.write(part, m["map"], bytes(d), ("Map mod: " if on else "Map mod taken out: ") + m["name"])
        m["on"] = on
        self.note(m)
        return left

    def uninstall(self, ident):
        m = self.one(ident)
        left = self.turn(ident, False) if m["on"] else 0
        shutil.rmtree(os.path.join(self.store, m["id"]), ignore_errors=True)
        return {"left": left}


def peek(path):
    """The list of a map mod, checked, or None if this file is something else"""
    if not os.path.isfile(path) or not zipfile.is_zipfile(path):
        return None
    try:
        with zipfile.ZipFile(path) as z:
            names = {i.filename: i for i in z.infolist()}
            if LIST not in names or names[LIST].file_size > 1 << 20:
                return None
            head = json.loads(z.read(LIST))
            if not isinstance(head, dict) or MARK not in head:
                return None
            if head[MARK] != 1:
                raise ToolError("This map mod was made with a newer version of the program")
            ok = isinstance(head["map"], int) and head["textures"] and len(head["textures"]) < 5000
            seen = set()
            for t in head["textures"]:
                key = (t["part"], t["file"], t["index"])
                ok = ok and t["part"] in PARTS and all(isinstance(t[k], int) for k in ("file", "index", "w", "h", "type")) and key not in seen
                ok = ok and t["data"] in names and names[t["data"]].file_size <= BIGGEST and not names[t["data"]].flag_bits & 1
                seen.add(key)
            if not ok:
                raise ToolError("This map mod is damaged")
            return head
    except (KeyError, TypeError, ValueError, OSError, zipfile.BadZipFile, RuntimeError):
        raise ToolError("This map mod is damaged")
