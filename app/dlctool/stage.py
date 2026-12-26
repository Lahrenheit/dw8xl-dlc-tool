"""The maps of Dynasty Warriors 8 Xtreme Legends, to put the characters on them.

A map is in four files, one of each group:
  places   where each thing goes (OBJD)
  things   the models of the things, and their textures
  ground   the ground (KTFK), its textures and its light
  light    the light of each thing
They are in LINKDATA, or in the RES folder for the maps of the DLC. The number of a map is the one that the battles
of the game use. Nothing is drawn here: the window gets the files as they are, with a table that says what is where."""
import json
import math
import os
import struct

from . import formats as F
from . import g1
from .formats import ToolError

PARTS = ("places", "things", "ground", "light")
CELL = 500                  # how far apart the points of the ground are
DLC = tuple(range(60, 68)) + tuple(range(80, 85))           # 14 files each: 6338 + n - 60, and every 40 from there
EXTRA = tuple(range(100, 112))                              # the ones of Xtreme Legends
MOST = 112
FIRE = 8498                                                 # flames, embers and burning wood

# From the table of battles of the game (file 0) and its texts (file 1), and from the battles of the DLC. The maps where no
# battle takes place and the camps of the Ambition mode are named for what they are
NAMES = {0: "Luoyang", 1: "Hulao Gate", 2: "Yan Province", 3: "Xu Province", 4: "Yu Province", 5: "Wan Castle", 6: "Guandu", 7: "Mt. Bailang",
         8: "Xinye", 9: "Chibi", 10: "Puyang", 11: "Xiapi", 12: "Tong Gate", 13: "Hefei", 14: "Mt. Dingjun", 15: "Fan Castle", 16: "Jianye",
         17: "Xuchang", 18: "Nanjun", 19: "Baidi Castle", 20: "Xiangyang", 21: "Wujun", 22: "Ruxukou", 23: "Jing Province", 24: "Yiling",
         25: "New Hefei Castle", 26: "Guangling", 27: "Shouchun", 28: "Jiangxia", 29: "Runan", 30: "Ji Province", 31: "Changban", 32: "Chengdu",
         33: "Tianshui", 34: "Wuzhang Plains", 35: "Chencang", 36: "Chang'an", 37: "Nanzhong", 38: "Mt. Xingshi", 39: "Xiahou Ba's Journey",
         40: "Luoyang: Coup d'\u00e9tat", 41: "Xuchang: Rebellion", 42: "Chibi: Final Conflict", 43: "Chengdu: Capture", 44: "Tutorial",
         50: "Ambition camp 1", 51: "Ambition camp 2", 52: "Ambition camp 3",
         60: "Bowangpo", 61: "Guan Yu's Escape", 62: "Jiangdong", 63: "Mount Qi", 64: "Nanzhong: Invasion", 65: "Yangping Gate", 66: "Liang Province", 67: "Hanshui",
         80: "Camp: Amusement Park", 81: "Camp: Military", 82: "Camp: Sci Fi", 83: "Camp: Tropical", 84: "Camp: Retro",
         100: "Dingtao", 101: "Changshan", 102: "Xiaopei", 103: "Xiapi: Showdown", 104: "Chang'an: Recapture", 105: "Chief Commander Face-off",
         106: "Shangyong", 107: "Chengdu: Escape", 108: "Challenge: Rampage", 109: "Challenge: Bridge Melee", 110: "Challenge: Speed Run", 111: "Challenge: Arena"}


def number(part, n):
    """The file of LINKDATA, or None for the maps of the DLC and the numbers that no map has."""
    if n < 60:
        return {"places": 94, "things": 168, "ground": 316, "light": 477}[part] + n
    if n in EXTRA:
        return {"places": 154, "things": 228, "ground": 389, "light": 537}[part] + n - 100
    return None


def kind(d):
    """Which part a file is, by how it begins, or None"""
    try:
        n, at = struct.unpack_from("<2I", d)
        if d[32:36] == b"DJBO":
            return "places"
        if d[at:at + 4] == b"GT1G":
            return "ground" if n == 9 else "light" if n > 12 else None
        if (n, at) == (2, 0x14) and b"MDLK0001" in d[:4096]:
            return "things"
    except struct.error:
        pass
    return None


def beginning(path):
    """The first block of a file of RES"""
    with open(path, "rb") as f:
        d = f.read(2 << 20)
    if F.is_compressed(d):
        try:
            return F.first_block(d)
        except ToolError:
            return b""
    return d[:1 << 20]


SEEN = {}


def dlc_files(folder, n):
    """{part: path} for a map of the DLC. Its files are recognized by what they have inside."""
    if n not in DLC:
        return {}
    try:
        here = {x.upper(): x for x in os.listdir(folder)}
    except OSError:
        return {}
    for letter in "EJT":
        paths = [os.path.join(folder, here[x]) for x in ("D%05d%s.BIN" % (6278 + n + 40 * j, letter) for j in range(16)) if x in here]
        if len(paths) < 4:
            continue
        key = tuple((p, os.path.getsize(p), os.path.getmtime(p)) for p in paths)
        if SEEN.get(n, (0,))[0] != key:
            found = {}
            for p in paths:
                k = kind(beginning(p))
                if k:
                    found.setdefault(k, p)
            SEEN[n] = (key, found)
        if all(k in SEEN[n][1] for k in PARTS[:3]):
            return SEEN[n][1]
    return {}


def load(ld, folder, part, n):
    """A part of a map, ready to read, or nothing"""
    if n in DLC:
        p = dlc_files(folder, n).get(part)
        return F.unpacked(F.read(p)) if p else b""
    i = number(part, n)
    return F.unpacked(ld.get(i)) if i is not None and i < ld.count else b""


def pieces(d):
    n = struct.unpack_from("<I", d)[0]
    if not 1 < n < 64:
        raise ToolError("Damaged map")
    return [struct.unpack_from("<2I", d, 4 + 8 * i) for i in range(n)]


def exists(ld, folder, n):
    """Only the beginning of each file is read, to list the maps at once."""
    if n in DLC:
        return bool(dlc_files(folder, n))
    if not ld.multi or number("ground", n) is None or number("light", n) >= ld.count:
        return False
    for part in PARTS[:3]:
        i = number(part, n)
        if ld.entry(i)[2] == 0:
            return False
        if part == "things":
            continue
        try:
            d = ld.get(i, raw=True)
            if kind(F.first_block(d) if F.is_compressed(d) else d) != part:
                return False
        except (ToolError, OSError, struct.error, IndexError):
            return False
    return True


# the ground -----------------------------------------------------------------------
def texture(d, t, base, file=0, index=0):
    """file, index: which one it is in its file, as in g1.texture_list"""
    return {"w": t.w, "h": t.h, "dxt": t.dxt, "bgra": t.type == 1, "levels": t.levels, "at": base + t.data, "size": t.size, "file": file, "index": index}


def ground(d, base):
    """base: where this file will be in the answer"""
    P = pieces(d)
    k, size = P[1]
    if d[k:k + 4] != b"KFTK":
        raise ToolError("Damaged map")
    H = struct.unpack_from("<17I", d, k)
    layers, groups, records, vb, ib = H[9], H[13], H[14], H[15], H[16]
    if not 0 < layers <= 16 or not 0 < groups < 4096 or records > 1 << 20:
        raise ToolError("Damaged map")
    # the two buffers end where the masks begin, except for a few bytes of filling
    for gap in range(0, 64, 4):
        table = k + H[5] - gap - ib - vb - 8 * groups
        if groups == 1 or struct.unpack_from("<2I", d, table) == (0, 0) and struct.unpack_from("<2I", d, table + 8) != (0, 0):
            break
    else:
        raise ToolError("Damaged map")
    first = table - 24 * records
    nodes = first - 16 * groups
    V, I = table + 8 * groups, table + 8 * groups + vb
    patches, tells = [], []
    for g in range(groups):
        n, _, near, mid, _ = struct.unpack_from("<I4H", d, nodes + 16 * g)
        detail = d[nodes + 16 * g + 14]
        if detail < 2:
            continue                        # the same ground with less detail, to be seen from afar
        v, i = struct.unpack_from("<2I", d, table + 8 * g)
        a, count, start, many = struct.unpack_from("<4I", d, first + 24 * n + 8)
        patches.append([(v >> 4) + a, count, (i >> 1) + start, many])
        # the second lot of records says which layers each triangle has: with it, what each mask means is known
        for r in range(n + near, n + mid):
            q = first + 24 * r
            many = d[q + 4]
            start, count = struct.unpack_from("<2I", d, q + 16)
            if 0 < many < 4 and count:
                tells.append([v >> 4, (i >> 1) + start, count, list(d[q + 5:q + 5 + many])])
    m = k + H[7]
    wide, _, deep, _ = struct.unpack_from("<4B", d, m + 16)
    low, high = struct.unpack_from("<2f", d, m + 24)
    colors = g1.textures(d, *P[0])
    looks = []
    for i in range(layers):
        c, b = struct.unpack_from("<2h", d, k + 0xb0 + 32 * i)
        scale = struct.unpack_from("<f", d, k + 0xb8 + 32 * i)[0]
        good = lambda x: texture(d, colors[x], base, 0, x) if 0 <= x < len(colors) else None
        looks.append({"color": good(c), "bump": good(b), "scale": scale if 1e-6 < scale < 1 else .001})
    order = [o for o, _ in g1.find(d, b"GT1G")]
    tex = lambda o, s: [texture(d, t, base, order.index(o) if o in order else 0, i) for i, t in enumerate(g1.textures(d, o, s))]
    return {"cells": [wide, deep], "cell": CELL, "low": low, "high": high, "heights": base + m + 32, "points": base + V, "point_count": vb >> 4,
            "index": base + I, "index_count": ib >> 1, "patches": patches, "tells": tells, "layers": looks,
            "masks": tex(k + H[5], H[6] - H[5]), "far": tex(k + H[6], H[7] - H[6]), "light": tex(*P[4])}


def grass(d, base):
    """The plants of a map: which one grows in each square of the ground. None if it has none.

    SARG: how many squares, which cover the whole map, how far they are seen, their light; then the sizes of the plants, what
    each number of the squares means (how many plants, and the first one), the plants (a quarter of the picture and a
    size), and the squares. 255 is a square without plants."""
    parts_ = pieces(d)
    if len(parts_) < 9:
        return None
    o, _ = parts_[8]
    if struct.unpack_from("<I", d, o)[0] != 2:
        return None
    a, size = struct.unpack_from("<2I", d, o + 4)
    s = o + a
    if d[s:s + 4] != b"SARG":
        return None
    far, w, h = struct.unpack_from("<3I", d, s + 16)
    kinds, sets, plants = struct.unpack_from("<3I", d, s + 104)
    if not 0 < kinds <= 64 or not 0 < sets <= 64 or not 0 < plants <= 256 or not 0 < w * h <= 1 << 22:
        return None
    p = s + 128
    K = [struct.unpack_from("<5f", d, p + 32 * i) for i in range(kinds)]
    p += 32 * kinds
    S = [struct.unpack_from("<4I", d, p + 16 * i) for i in range(sets)]
    p += 16 * sets
    P = [struct.unpack_from("<4I", d, p + 16 * i) for i in range(plants)]
    p += 16 * plants
    files = g1.find(d, b"GT1G")
    tex = [t for b, z in files[-1:] if b > s for t in g1.textures(d, b, z)]
    if p + w * h > s + size or not tex or all(x == 255 for x in d[p:p + w * h]):
        return None
    out = []
    for cols, rows, count, first in S:
        mine = []
        for x, y, k, _ in P[first:first + count]:
            if k < kinds and cols and rows:
                mine.append([round(x / cols, 4), round(y / rows, 4), round(1 / cols, 4), round(1 / rows, 4)] + [round(v, 3) for v in K[k]])
        out.append(mine)
    return {"w": w, "h": h, "far": min(far, 40000), "tint": [round(v, 3) for v in struct.unpack_from("<3f", d, s + 32)], "sets": out, "at": base + p,
            "tex": texture(d, tex[0], base, len(files) - 1, 0)}


def horizon(d):
    """The colors of the sky of a map, from the small picture of its surroundings that shines on the metals: above and low.
    The picture was made for the light, so only its color counts. None if it does not say anything."""
    try:
        o, s = pieces(d)[2]
        t = g1.textures(d, o, s)[0]
        if t.dxt != 1 or t.w != t.h or t.w > 1024:
            return None
        lv = 0
        while lv + 1 < t.levels and t.w >> lv > 16:
            lv += 1
        n, p = t.w >> lv, t.data + sum(t.level_size(i) for i in range(lv))
        rows = []
        for y in range(n // 4):
            row = []
            for x in range(n // 4):
                a, b = struct.unpack_from("<2H", d, p + 8 * (y * (n // 4) + x))
                c = [((v >> 11 & 31) / 31, (v >> 5 & 63) / 63, (v & 31) / 31) for v in (a, b)]
                row.append([(c[0][i] + c[1][i]) / 2 for i in range(3)])
            rows.append(row)

        def mean(first, last, share):
            """of the brightest ones: the others are trees and roofs"""
            some = sorted((c for r in rows[first:last] for c in r), key=sum, reverse=True)
            some = some[:max(1, int(len(some) * share))]
            return [sum(c[i] for c in some) / len(some) for i in range(3)]
        k = len(rows)
        top, low = mean(0, max(1, k // 4), .5), mean(k // 4, max(1, k // 2), .25)
        return {"top": [round(v, 3) for v in top], "low": [round(v, 3) for v in low]}
    except (ToolError, struct.error, IndexError):
        return None


# the things -------------------------------------------------------------------------
def tables(d):
    """The parts of the file of places: 0 kinds of thing, 1 their parts, 2 each thing on the map, 3 their light"""
    at, size = struct.unpack_from("<2I", d, 4)
    o, p, out = d[at:at + size], 16, {}
    if o[:4] != b"DJBO":
        raise ToolError("Damaged map")
    while p + 16 <= len(o):
        magic, kind, length, _ = struct.unpack_from("<4I", o, p)
        if magic != 1234567890:
            break
        out[kind] = o[p + 16:p + 16 + length]
        p += 16 + length
    if not all(k in out for k in (0, 1, 2)):
        raise ToolError("Damaged map")
    return out


def matrix(d, p):
    """Three rows of four, from size, turn and place. The turn goes x, then y, then z."""
    sx, sy, sz, _, a, b, c, _, x, y, z = struct.unpack_from("<11f", d, p)
    ca, sa, cb, sb, cc, sc = math.cos(a), math.sin(a), math.cos(b), math.sin(b), math.cos(c), math.sin(c)
    return [cc * cb * sx, (cc * sb * sa - sc * ca) * sy, (cc * sb * ca + sc * sa) * sz, x,
            sc * cb * sx, (sc * sb * sa + cc * ca) * sy, (sc * sb * ca - cc * sa) * sz, y,
            -sb * sx, cb * sa * sy, cb * ca * sz, z]


def times(a, b):
    out = []
    for r in range(0, 12, 4):
        for c in range(4):
            out.append(a[r] * b[c] + a[r + 1] * b[4 + c] + a[r + 2] * b[8 + c] + (a[r + 3] if c == 3 else 0))
    return out


def model(d, at, size, base):
    """What the graphics card needs to draw it from the file itself"""
    m = g1.Model(d, at, size)
    s, out = m.s, []
    low = min((x[0] for x in s["lod"]), default=0)
    seen = {}
    for lod, kind, ext, idx, clear in s["lod"]:
        for i in idx:
            if lod == low:
                seen.setdefault(i, clear)
    for i in sorted(seen) if seen else range(len(s["sub"])):
        if i >= len(s["sub"]):
            continue
        head, parts = s["sub"][i]
        _, va, _, _, _, _, mat, ib, _ = head
        if va >= len(s["va"]) or ib >= len(s["ib"]):
            continue
        attrs = {}
        for buf, off, kind, sem, layer in s["va"][va]:
            name = {(g1.POS, 0): "p", (g1.NORMAL, 0): "n", (g1.UV, 0): "u", (g1.UV, 1): "v"}.get((sem, layer))
            if name and buf < len(s["vb"]) and kind in (1, 2, 3, 10, 11):
                attrs.setdefault(name, [buf, off, kind])
        if "p" not in attrs:
            continue
        entries = s["mat"][mat] if mat < len(s["mat"]) else []
        find = lambda *k: next((t[0] for t in entries if t[2] in k), None)
        start, total, width = s["ib"][ib]
        for prim, _, _, i0, n in parts:
            n = min(n, total - i0)
            if n > 2 and prim in (3, 4):
                out.append({"a": attrs, "strip": prim == 4, "ib": ib, "i": i0, "n": n, "tex": find(1), "bump": find(3), "clear": seen.get(i, False), "water": find(1) is None and find(128) is not None})
    return {"vb": [[base + o, stride, n] for o, stride, n in s["vb"]], "ib": [[base + o, n, w] for o, n, w in s["ib"]], "meshes": out}


def lists_of(d):
    """The models come in four lists: things, two special ones and water. A part names one of each, or none."""
    found, marks, p = g1.find(d, b"_M1G"), [], d.find(b"MDLK0001")
    while p >= 0:
        marks.append((p, struct.unpack_from("<I", d, p + 8)[0]))
        p = d.find(b"MDLK0001", p + 8)
    return [[x for x in found if x[0] > at][:n] for at, n in marks]


FIRES, CANDLE = {1: 130, 2: 95, 133: 75}, 3                 # effects of the game that are a fire, and how wide; and the one of a candle


def flames(parts, q, own):
    """[[x, y, z, width, candle]] of the fires of a thing. Each part has room for eight effects: turn, place and number.
    1 is a big brazier, but also the top of the ladders: there it only counts in the middle of the top of something slim."""
    out = []
    lo, hi = struct.unpack_from("<3f", parts, q + 48), struct.unpack_from("<3f", parts, q + 64)
    wide, high, deep = (hi[i] - lo[i] for i in range(3))
    for k in range(8):
        e = q + 80 + 48 * k
        what = struct.unpack_from("<h", parts, e + 34)[0]
        if what not in FIRES and what != CANDLE:
            continue
        p, size = struct.unpack_from("<3f", parts, e + 16), FIRES.get(what, 15)
        if what == 1:
            if not (0 < wide <= 400 and 0 < deep <= 400 and .5 < wide / deep < 2 and high > 60 and p[1] > lo[1] + high * .6
                    and abs(p[0] - (lo[0] + hi[0]) / 2) < wide * .25 and abs(p[2] - (lo[2] + hi[2]) / 2) < deep * .25):
                continue
            size = max(70, min(170, wide, deep))
        elif what == 2 and min(wide, deep) > 180 and high < 200:
            size = 190                      # a campfire on the ground
        m = times(own, matrix(parts, q))
        size *= math.sqrt(m[0] ** 2 + m[4] ** 2 + m[8] ** 2)
        out.append([round(m[r] * p[0] + m[r + 1] * p[1] + m[r + 2] * p[2] + m[r + 3], 1) for r in (0, 4, 8)] + [round(size, 1), int(what == CANDLE)])
    return out


def fire(ld):
    """The pictures of the fire of the game: [32 of a fire in one texture, the flame of a candle], or nothing"""
    if not ld.multi or FIRE >= ld.count:
        return []
    try:
        d, out = F.unpacked(ld.get(FIRE)), []
        for n, want in ((2, (1024, 512, 5)), (4, (64, 128, 5))):
            o, s = pieces(d)[n]
            t = g1.textures(d, o, s)[0]
            if (t.w, t.h, t.dxt) != want:
                return []
            out.append(d[o:o + s])
        return out
    except (ToolError, struct.error, IndexError):
        return []


def things(places, d, base):
    T, lists = tables(places), lists_of(d)
    models, number = [], {}

    def use(k, i):
        if not 0 <= k < len(lists) or not 0 <= i < len(lists[k]):
            return None
        if (k, i) not in number:
            try:
                x = model(d, *lists[k][i], base)
            except (ToolError, struct.error, IndexError, KeyError):
                x = None
            number[k, i] = len(models) if x and x["meshes"] else None
            if number[k, i] is not None:
                models.append(x)
        return number[k, i]

    kinds, parts, spots = T[0], T[1], T[2]
    light = {a: b for a, b in (struct.unpack_from("<2I", T.get(3, b""), o) for o in range(0, len(T.get(3, b"")) // 16 * 16, 16))}
    items, fires, n = [], [], 0
    for o in range(0, len(spots) // 64 * 64, 64):
        kind = struct.unpack_from("<h", spots, o + 52)[0]
        if not 0 <= kind < len(kinds) // 64:
            continue
        own = matrix(spots, o)
        first, count = struct.unpack_from("<2h", kinds, 64 * kind + 50)
        for j in range(first, first + count):
            if (j + 1) * 512 > len(parts):
                break
            q = 512 * j
            fires += flames(parts, q, own)
            for k, a in enumerate(struct.unpack_from("<4h", parts, q + 464)):
                i = use(k, a)
                if i is None:
                    continue
                m = times(own, matrix(parts, q))
                box = struct.unpack_from("<3f", parts, q + 48) + struct.unpack_from("<3f", parts, q + 64)
                items.append([i, light.get(n, -1), [round(v, 5) for v in m], [round(v, 1) for v in box]])
            n += 1
    tex = [texture(d, t, base, 0, i) for at, size in g1.find(d, b"GT1G")[:1] for i, t in enumerate(g1.textures(d, at, size))]
    return {"models": models, "items": items, "textures": tex, "fires": fires}


# the answers ------------------------------------------------------------------------
def answer(info, *files):
    head = json.dumps(info).encode()
    head += b" " * (-(4 + len(head)) % 16)
    out = [struct.pack("<I", len(head)), head]
    for f in files:
        out += [f, bytes(-len(f) % 16)]
    return b"".join(out)


def read(ld, folder, n):
    if not 0 <= n < MOST or not exists(ld, folder, n):
        raise ToolError("This map is not in the game.")
    return load(ld, folder, "ground", n)


def plan(ld, folder, n):
    """The ground alone, to see the map from above and choose a place"""
    d = read(ld, folder, n)
    try:
        return answer({"ground": ground(d, 0)}, d)
    except (struct.error, IndexError):
        raise ToolError("Damaged map")


def whole(ld, folder, n):
    a = read(ld, folder, n)
    b = load(ld, folder, "things", n)
    at = len(a) + -len(a) % 16
    try:
        info = {"ground": ground(a, 0), **things(load(ld, folder, "places", n), b, at)}
        c = load(ld, folder, "light", n)
        far = at + len(b) + -len(b) % 16
        info["lights"] = [texture(c, t, far) for o, s in g1.find(c, b"GT1G") for t in g1.textures(c, o, s)]
        info["grass"], info["horizon"] = grass(a, 0), horizon(a)
        f, end = fire(ld) if info["fires"] else [], far + len(c) + -len(c) % 16
        info["fire"] = []
        for x in f:
            info["fire"].append(texture(x, g1.textures(x, 0, len(x))[0], end))
            end += len(x) + -len(x) % 16
        return answer(info, a, b, c, *f)
    except (struct.error, IndexError):
        raise ToolError("Damaged map")
