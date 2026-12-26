"""G1M models and G1T textures: reading for the 3D preview, and DDS import/export."""
import json
import struct

from .formats import ToolError, unpacked

BLOCK = {6: 8, 7: 16, 8: 16, 0x10: 8, 0x12: 16, 0x59: 8, 0x5A: 16, 0x5B: 16}
DXT = {6: 1, 0x10: 1, 0x59: 1, 7: 3, 0x5A: 3, 8: 5, 0x12: 5, 0x5B: 5}


def find(d, magic):
    """Offsets and sizes of every embedded file with that magic."""
    out, p = [], d.find(magic)
    while p >= 0:
        if p + 12 <= len(d):
            size = struct.unpack_from("<I", d, p + 8)[0]
            if 24 <= size <= len(d) - p:
                out.append((p, size))
                p = d.find(magic, p + size)
                continue
        p = d.find(magic, p + 4)
    return out


# ---------------------------------------------------------------- textures
class Texture:
    def __init__(self, d, base, off):
        b0, self.type, dims = d[off], d[off + 1], d[off + 2]
        self.levels = max(1, b0 >> 4)
        self.w, self.h = 1 << (dims & 15), 1 << (dims >> 4)
        head = 8
        if d[off + 7]:
            extra = struct.unpack_from("<I", d, off + 8)[0]
            head += extra
            if extra >= 0x14:
                w, h = struct.unpack_from("<2I", d, off + 8 + 0xC)
                if 0 < w <= 16384 and 0 < h <= 16384:
                    self.w, self.h = w, h
        self.data = off + head              # absolute position of the pixels

    @property
    def dxt(self):
        return DXT.get(self.type, 0)

    @property
    def known(self):
        return self.dxt or self.type in (0, 1)

    def level_size(self, n):
        w, h = max(1, self.w >> n), max(1, self.h >> n)
        if self.dxt:
            return ((w + 3) // 4) * ((h + 3) // 4) * BLOCK[self.type]
        return w * h * 4

    @property
    def size(self):
        return sum(self.level_size(n) for n in range(self.levels))

    def label(self):
        return {1: "DXT1", 3: "DXT3", 5: "DXT5"}.get(self.dxt) or \
            {0: "RGBA8", 1: "BGRA8"}.get(self.type, "type 0x%X" % self.type)


def textures(d, base, size):
    """Textures of the G1T that starts at base."""
    table, count = struct.unpack_from("<2I", d, base + 12)
    out = []
    if count > 4096 or table + 4 * count > size:
        raise ToolError("Damaged texture file")
    for i in range(count):
        off = base + table + struct.unpack_from("<I", d, base + table + 4 * i)[0]
        if off + 8 > base + size:
            raise ToolError("Damaged texture file")
        out.append(Texture(d, base, off))
    return out


def dds_make(d, t):
    if not t.known:
        raise ToolError("Texture format %s is not supported" % t.label())
    pixels = d[t.data:t.data + t.size]
    mips = t.levels > 1
    flags = 0x1007 | (0x20000 if mips else 0) | (0x80000 if t.dxt else 8)
    pitch = t.level_size(0) if t.dxt else t.w * 4
    if t.dxt:
        fmt = struct.pack("<2I4s5I", 32, 4, b"DXT%d" % t.dxt, 0, 0, 0, 0, 0)
    else:
        r, b = (0xFF, 0xFF0000) if t.type == 0 else (0xFF0000, 0xFF)
        fmt = struct.pack("<8I", 32, 0x41, 0, 32, r, 0xFF00, b, 0xFF000000)
    return b"DDS " + struct.pack("<7I", 124, flags, t.h, t.w, pitch, 0, t.levels) + bytes(44) + fmt \
        + struct.pack("<5I", 0x401008 if mips else 0x1000, 0, 0, 0, 0) + pixels


def dds_put(d, t, dds):
    """Return d with the texture replaced. Size and format must match."""
    if dds[:4] != b"DDS " or len(dds) < 128:
        raise ToolError("Not a DDS file")
    h, w = struct.unpack_from("<2I", dds, 12)
    levels = max(1, struct.unpack_from("<I", dds, 28)[0])
    pflags, four, _, r = struct.unpack_from("<I4s2I", dds, 80)
    start, kind = 128, None
    if pflags & 4:
        kind = {b"DXT1": 1, b"DXT3": 3, b"DXT5": 5}.get(four)
        if four == b"DX10":
            start = 148
            kind = {71: 1, 72: 1, 74: 3, 75: 3, 77: 5, 78: 5}.get(struct.unpack_from("<I", dds, 128)[0])
        if kind is None:
            raise ToolError("The DDS must be DXT1, DXT3, DXT5 or 32 bit")
    elif struct.unpack_from("<I", dds, 88)[0] != 32:
        raise ToolError("Uncompressed DDS files must be 32 bit")
    if (w, h) != (t.w, t.h):
        raise ToolError("The DDS is %dx%d but the game texture is %dx%d" % (w, h, t.w, t.h))
    if (kind or 0) != t.dxt:
        raise ToolError("The DDS must be saved as %s" % t.label())
    if levels < t.levels:
        raise ToolError("Save the DDS with mipmaps: the game texture has %d levels, the DDS has %d"
                        % (t.levels, levels))
    pixels = dds[start:start + t.size]
    if len(pixels) != t.size:
        raise ToolError("The DDS file is cut off")
    if not t.dxt:
        source_bgra = struct.unpack_from("<I", dds, 92)[0] == 0xFF0000
        if source_bgra != (t.type == 1):
            px = bytearray(pixels)
            px[0::4], px[2::4] = px[2::4], px[0::4]
            pixels = bytes(px)
    return d[:t.data] + pixels + d[t.data + t.size:]


def texture_list(d):
    """[(texture file number, index, Texture)] for a whole game file."""
    out = []
    for n, (base, size) in enumerate(find(d, b"GT1G")):
        for i, t in enumerate(textures(d, base, size)):
            out.append((n, i, t))
    return out


# ------------------------------------------------------------------ models
ATTR = {0: ("<f", 1), 1: ("<2f", 2), 2: ("<3f", 3), 3: ("<4f", 4), 5: ("<4B", 4), 7: ("<4H", 4),
        9: ("<4I", 4), 10: ("<2e", 2), 11: ("<4e", 4), 13: ("<4B", 4)}
POS, WEIGHT, BONES, NORMAL, PSIZE, UV, TANGENT, BINORMAL, COLOR, FOG = 0, 1, 2, 3, 4, 5, 6, 7, 10, 11


def qmul(a, b):
    ax, ay, az, aw = a
    bx, by, bz, bw = b
    return (aw * bx + ax * bw + ay * bz - az * by, aw * by - ax * bz + ay * bw + az * bx,
            aw * bz + ax * by - ay * bx + az * bw, aw * bw - ax * bx - ay * by - az * bz)


def qrot(q, v):
    x, y, z, w = q
    vx, vy, vz = v
    tx, ty, tz = 2 * (y * vz - z * vy), 2 * (z * vx - x * vz), 2 * (x * vy - y * vx)
    return (vx + w * tx + y * tz - z * ty, vy + w * ty + z * tx - x * tz, vz + w * tz + x * ty - y * tx)


# parents of the first bones of a character: hips, legs, spine, head and arms
PERSON = [-1, 0, 1, 2, 2, 3, 4, 5, 6, 1, 9, 10, 11, 10, 10, 13, 14, 15, 16, 17, 18]


class Reader:
    def __init__(self, d, p):
        self.d, self.p = d, p

    def u(self, n=1):
        v = struct.unpack_from("<%dI" % n, self.d, self.p)
        self.p += 4 * n
        return v[0] if n == 1 else v


class Model:
    def __init__(self, d, base, size):
        self.d = d
        self.version = d[base + 4:base + 8][::-1].decode("latin-1")
        first, _, count = struct.unpack_from("<3I", d, base + 12)
        self.bones, self.bone_ids, self.parents, self.cloth = [], [], [], {"NUNO1": [], "NUNO3": [], "NUNV": []}
        self.s = {}
        self.skipped = 0
        chunks, p = [], base + first
        for _ in range(count):
            if p + 12 > base + size:
                break
            magic, ver, length = struct.unpack_from("<4s2I", d, p)
            if length < 12:
                break
            chunks.append((magic[::-1], ver, p))
            p += length
        for name, ver, p in chunks:
            if name == b"G1MS" and not self.bones:
                self.skeleton(p, ver)
        for name, ver, p in chunks:
            try:
                if name == b"NUNO":
                    self.read_cloth(p, ver, False)
                elif name == b"NUNV":
                    self.read_cloth(p, ver, True)
            except (struct.error, IndexError, KeyError):
                pass            # capes are optional, the rest of the model still shows
        for name, ver, p in chunks:
            if name == b"G1MG":
                self.geometry(p, ver)

    # skeleton ------------------------------------------------------------
    def skeleton(self, p, ver):
        d = self.d
        offset = struct.unpack_from("<I", d, p + 12)[0]
        count, ids = struct.unpack_from("<2H", d, p + 20)
        self.bone_ids = list(struct.unpack_from("<%dH" % ids, d, p + 28)) if ver >= 0x30303332 else list(range(count))
        local, self.parents = [], []
        for i in range(count):
            v = struct.unpack_from("<3fi8f", d, p + offset + 48 * i)
            local.append((v[3], v[4:8], v[8:11]))
            self.parents.append(v[3])
        done = [None] * count

        def world(i, depth=0):
            if done[i] is None:
                parent, q, t = local[i]
                if 0 <= parent < count and parent != i and depth < 200:
                    pq, pt = world(parent, depth + 1)
                    r = qrot(pq, t)
                    done[i] = (qmul(pq, q), (r[0] + pt[0], r[1] + pt[1], r[2] + pt[2]))
                else:
                    done[i] = (q, t)
            return done[i]
        self.bones = [world(i) for i in range(count)]

    def read_cloth(self, p, ver, nunv):
        r = Reader(self.d, p + 12)
        for _ in range(r.u()):
            start = r.p
            kind, length, count = r.u(3)
            if (nunv and kind & 0xFFFF == 1) or (not nunv and kind in (0x00030001, 0x00030003)):
                for _ in range(count):
                    parent = r.u() & 0xFFFF
                    points, unknown, skip1 = r.u(3)
                    if nunv:
                        r.p += 0x54 + (0x10 if ver >= 0x30303131 else 0)
                    elif kind == 0x00030001:
                        skip2, skip3 = r.u(2)
                        r.p += 0x3C + (0x10 if ver > 0x30303233 else 0) + (0x10 if ver >= 0x30303235 else 0)
                    else:
                        r.p += 4
                        skip2, skip3 = r.u(2)
                        skip4 = 0
                        if ver < 0x30303330:
                            r.p += 0xBC
                        else:
                            skip4 = r.u()
                            r.p += 8
                            r.p += struct.unpack_from("<I", self.d, r.p)[0]
                    bone = self.bone_ids[parent] if parent < len(self.bone_ids) else 0
                    q, t = self.bones[bone] if bone < len(self.bones) else ((0, 0, 0, 1), (0, 0, 0))
                    cps = []
                    for i in range(points):
                        v = qrot(q, struct.unpack_from("<3f", self.d, r.p + 16 * i))
                        cps.append((v[0] + t[0], v[1] + t[1], v[2] + t[2]))
                    r.p += 40 * points + 48 * unknown + 4 * skip1
                    if not nunv:
                        if kind == 0x00030001:
                            r.p += 4 * skip2 + 4 * skip3
                        else:
                            r.p += 8 * skip2 + 12 * skip3 + 8 * skip4
                    key = "NUNV" if nunv else "NUNO1" if kind == 0x00030001 else "NUNO3"
                    self.cloth[key].append((q, t, cps, bone))
            r.p = start + length

    # geometry ------------------------------------------------------------
    def geometry(self, p, ver):
        d = self.d
        sections = struct.unpack_from("<I", d, p + 44)[0]
        q = p + 48
        s = self.s = {"mat": [], "vb": [], "va": [], "pal": [], "ib": [], "sub": [], "lod": []}
        for _ in range(sections):
            magic, size, count = struct.unpack_from("<3I", d, q)
            r = Reader(d, q + 12)
            if magic == 0x00010002:
                for _ in range(count):
                    n = r.u(4)[1]
                    s["mat"].append([struct.unpack_from("<6H", d, r.p + 12 * k) for k in range(n)])
                    r.p += 12 * n
            elif magic == 0x00010004:
                shared = 0
                while len(s["vb"]) < count:
                    flag, stride, n = r.u(3)
                    if ver > 0x30303430:
                        r.p += 4
                    if flag == 0x80000000 and shared:
                        s["vb"].append((shared, stride, n))
                        shared += stride * n
                        continue
                    if stride == 1:
                        shared = r.p
                    s["vb"].append((r.p, stride, n))
                    r.p += stride * n
            elif magic == 0x00010005:
                for _ in range(count):
                    n = r.u()
                    refs = [r.u() for _ in range(n)]
                    attrs = []
                    for _ in range(r.u()):
                        b, off, kind, _, sem, layer = struct.unpack_from("<2H4B", d, r.p)
                        r.p += 8
                        attrs.append((refs[b] if b < n else b, off, kind, sem, layer))
                    s["va"].append(attrs)
            elif magic == 0x00010006:
                for _ in range(count):
                    n = r.u()
                    s["pal"].append([struct.unpack_from("<3I", d, r.p + 12 * k) for k in range(n)])
                    r.p += 12 * n
            elif magic == 0x00010007:
                for _ in range(count):
                    n, bits = r.u(2)
                    if ver > 0x30303430:
                        r.p += 4
                    s["ib"].append((r.p, n, bits // 8))
                    r.p += (n * bits // 8 + 3) & ~3
            elif magic == 0x00010008:
                for _ in range(count):
                    head = r.u(9)
                    s["sub"].append((head, [r.u(5) for _ in range(head[8])]))
            elif magic == 0x00010009:
                for _ in range(count):
                    if ver > 0x30303330:
                        lod, _, _, a, b = r.u(5)
                        if ver > 0x30303430:
                            r.p += 16
                    else:
                        lod, a, b = r.u(3)
                    for k in range(a + b):          # the second group is the see-through one
                        r.p += 16
                        kind = struct.unpack_from("<H", d, r.p)[0]
                        _, ext, n = r.u(3)
                        idx = [r.u() for _ in range(n)] if n else r.u() and []
                        s["lod"].append((lod, kind, ext, idx or [], k >= a))
            if size < 12:
                raise ToolError("Damaged model file")
            q += size

    def attribute(self, attrs, sem, start, count, layer=None):
        for buf, off, kind, s, lay in attrs:
            if s != sem or kind not in ATTR or buf >= len(self.s["vb"]):
                continue
            if layer is not None and not layer(lay):
                continue
            base, stride, total = self.s["vb"][buf]
            fmt, _ = ATTR[kind]
            un = struct.Struct(fmt).unpack_from
            p = base + off          # short buffers repeat
            out = [un(self.d, p + stride * (i % total)) for i in range(start, start + count)]
            if kind == 13:
                out = [tuple(x / 255 for x in v) for v in out]
            return out
        return None

    def meshes(self):
        lods = [m for m in self.s["lod"]]
        low = min((m[0] for m in lods), default=0)
        kinds = {}
        for lod, kind, ext, idx, clear in lods:
            for i in idx:
                if lod == low:
                    kinds.setdefault(i, (kind, ext, clear))
        order = sorted(kinds) if kinds else range(len(self.s["sub"]))
        for i in order:
            if i >= len(self.s["sub"]):
                continue
            kind, ext, clear = kinds.get(i, (0, 0, False))
            head, parts = self.s["sub"][i]
            for part in parts:
                try:
                    mesh = self.mesh(head, part, kind, ext)
                except (struct.error, IndexError, KeyError, ZeroDivisionError):
                    mesh = None
                if mesh:
                    mesh["clear"] = clear
                    yield mesh
                else:
                    self.skipped += 1

    def mesh(self, head, part, kind, ext):
        _, va, pal, _, _, _, mat, ib, _ = head
        prim, _, _, i0, i_n = part
        attrs = self.s["va"][va]
        base, total, width = self.s["ib"][ib]
        i_n = min(i_n, total - i0)
        if i_n < 3:
            return None
        idx = struct.unpack_from("<%d%s" % (i_n, {1: "B", 2: "H", 4: "I"}[width]), self.d, base + i0 * width)
        if prim == 4:
            stop, tris, flip = (1 << 8 * width) - 1, [], 0
            for k in range(len(idx) - 2):
                a, b, c = idx[k:k + 3]
                if stop in (a, b, c):
                    if a == stop:
                        flip = k + 1
                    continue
                if a != b and b != c and a != c:
                    tris += (a, c, b) if (k - flip) & 1 else (a, b, c)
        else:
            tris = idx[:len(idx) // 3 * 3]
        if not tris:
            return None
        v0 = min(tris)
        vn = max(tris) - v0 + 1
        tris = [t - v0 for t in tris]
        pos = self.attribute(attrs, POS, v0, vn)
        if not pos:
            return None
        nrm = self.attribute(attrs, NORMAL, v0, vn)
        uv = self.attribute(attrs, UV, v0, vn, lambda x: x == 0) or [(0, 0)] * len(pos)
        if kind == 1:
            pos, nrm = self.drape(attrs, ext, v0, vn, pos, nrm)
        elif kind == 2:
            pos, nrm = self.attach(attrs, pal, v0, vn, pos, nrm)
        tex = bump = None
        if mat < len(self.s["mat"]) and self.s["mat"][mat]:
            entries = self.s["mat"][mat]
            tex = next((t[0] for t in entries if t[2] == 1), entries[0][0])
            bump = next((t[0] for t in entries if t[2] == 3), None)         # the relief
        if not nrm:
            nrm = normals(pos, tris)
        joints, weights = self.joints(attrs, pal, v0, vn, kind, ext) if self.person() or seat(self) is not None else (None, None)
        return {"joints": joints, "weights": weights,
                "pos": [c for v in pos for c in v[:3]], "nrm": [c for v in nrm for c in v[:3]],
                "uv": [c for v in uv for c in v[:2]], "idx": tris, "tex": tex, "bump": bump}

    def person(self):
        """Does it have the skeleton that all the characters share? Poses only fit that one."""
        return self.parents[:len(PERSON)] == PERSON and len(self.parents) >= 110

    def joints(self, attrs, pal, v0, vn, kind, ext):
        """Four bones and four weights per vertex, for the poses. Capes and loose pieces follow one bone."""
        palette = self.s["pal"][pal] if pal < len(self.s["pal"]) else []
        top = len(self.bones) - 1
        if kind == 1:
            n = ext & 0x7FFF
            bone = self.cloth["NUNO3" if n >= 20000 else "NUNV" if n >= 10000 else "NUNO1"][n % 10000][3]
            return [min(bone, top), 0, 0, 0] * vn, [1, 0, 0, 0] * vn
        # loose pieces and skin name their bones in different columns of the palette
        ids = [min(e[1 if kind == 2 else 2] & 0xFFFF, top) for e in palette] or [0]
        bones = self.attribute(attrs, BONES, v0, vn, lambda x: x == 0) or [(0,)] * vn
        weights = None if kind == 2 else self.attribute(attrs, WEIGHT, v0, vn, lambda x: x == 0)
        joints, out = [], []
        for i in range(vn):
            b = [ids[k] if k < len(ids) else 0 for k in (int(x) // 3 for x in bones[i][:4])]
            w = [max(0.0, x) for x in weights[i][:4]] if weights else [1.0]
            if len(w) < 4:
                w.append(max(0.0, 1 - sum(w)))          # the last weight is what is left
            w = (w + [0.0] * 4)[:len(b)]
            total = sum(w)
            w = [x / total for x in w] if total > 0 else [1.0] + [0.0] * (len(b) - 1)
            joints += (b + [0] * 4)[:4]
            out += (w + [0.0] * 4)[:4]
        return joints, out

    def attach(self, attrs, pal, v0, vn, pos, nrm):
        """Rigid pieces stored relative to one bone."""
        bones = self.attribute(attrs, BONES, v0, vn) or [(0,)] * len(pos)
        palette = [e[1] & 0xFFFF for e in self.s["pal"][pal]] if pal < len(self.s["pal"]) else []
        op, on = [], []
        for i, v in enumerate(pos):
            k = int(bones[i][0]) // 3
            b = palette[k] if k < len(palette) else -1
            n = nrm[i] if nrm else (0, 1, 0)
            if 0 <= b < len(self.bones):
                q, t = self.bones[b]
                r = qrot(q, v[:3])
                op.append((r[0] + t[0], r[1] + t[1], r[2] + t[2]))
                on.append(qrot(q, n[:3]))
            else:
                op.append(v)
                on.append(n)
        return op, on if nrm else None

    def drape(self, attrs, ext, v0, vn, pos, nrm):
        """Capes: every vertex is a blend of cloth control points."""
        n = ext & 0x7FFF
        group = self.cloth["NUNO3" if n >= 20000 else "NUNV" if n >= 10000 else "NUNO1"]
        q, t, cps, _ = group[n % 10000]
        get = lambda sem, layer=None: self.attribute(attrs, sem, v0, vn, layer)
        w1, w2, w3 = get(WEIGHT), get(COLOR, lambda x: x != 0), get(BINORMAL)
        sets = [get(BONES), get(PSIZE), get(FOG), get(UV, lambda x: x > 2)]
        if not (w1 and w2 and w3 and all(sets) and nrm):
            raise KeyError("cloth")
        op, on = [], []
        for i, p in enumerate(pos):
            if not any(w3[i]):
                r = qrot(q, p[:3])
                op.append((r[0] + t[0], r[1] + t[1], r[2] + t[2]))
                on.append(qrot(q, nrm[i][:3]))
                continue
            centers, sides = [], []
            for s in sets:
                a, b = [0.0] * 3, [0.0] * 3
                for k in range(4):
                    if s[i][k] >= len(cps):
                        continue
                    c = cps[s[i][k]]
                    for x in range(3):
                        a[x] += c[x] * p[k]
                        b[x] += c[x] * w3[i][k]
                centers.append(a)
                sides.append(b)
            a = [sum(centers[k][x] * w1[i][k] for k in range(4)) for x in range(3)]
            b = [sum(centers[k][x] * w2[i][k] for k in range(4)) for x in range(3)]
            c = [sum(sides[k][x] * w1[i][k] for k in range(4)) for x in range(3)]
            d = (b[1] * c[2] - b[2] * c[1], b[2] * c[0] - b[0] * c[2], b[0] * c[1] - b[1] * c[0])
            m = nrm[i]
            op.append(tuple(a[x] + d[x] * m[3] for x in range(3)))
            v = [b[x] * m[1] + c[x] * m[0] + d[x] * m[2] for x in range(3)]
            size = sum(x * x for x in v) ** 0.5 or 1.0
            on.append(tuple(x / size for x in v))
        return op, on


def normals(pos, tris):
    out = [[0.0, 0.0, 0.0] for _ in pos]
    for k in range(0, len(tris) - 2, 3):
        a, b, c = tris[k], tris[k + 1], tris[k + 2]
        u = [pos[b][x] - pos[a][x] for x in range(3)]
        v = [pos[c][x] - pos[a][x] for x in range(3)]
        n = (u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0])
        for i in (a, b, c):
            for x in range(3):
                out[i][x] += n[x]
    return out


# ----------------------------------------------------------------- preview
def seat(model):
    """Where the rider goes on an animal: the number of a bone on the middle of its back that holds no other, or None. The hips
    are the first bone; the saddle is higher, and the first one in front of them. Ribbons, reins and birds have others."""
    if not 8 < len(model.bones) < 110 or len(model.bone_ids) < 2 or model.bone_ids[1] >= len(model.bones):
        return None
    _, hip = model.bones[model.bone_ids[1]]
    if hip[1] < 50:
        return None
    ends = [(t[2], i) for i, (_, t) in enumerate(model.bones) if i not in model.parents and abs(t[0]) < 1 and t[1] > hip[1] * 1.12 and t[2] > hip[2] - 1]
    return min(ends)[1] if ends else None


def skeleton(model):
    return {"at": [round(x, 4) for _, t in model.bones for x in t], "turn": [round(x, 5) for q, _ in model.bones for x in q], "parents": model.parents}


def preview(d, title="", levels=False):
    """levels: the textures go with all their smaller sizes, for graphics cards that read them as they are.
    One binary for the viewer: u32 json size, json, raw buffers."""
    d = unpacked(d)
    models, tex_files = find(d, b"_M1G"), find(d, b"GT1G")
    if not models and not tex_files:
        raise ToolError("This file has no 3D model and no textures")
    info = {"title": title, "meshes": [], "textures": [], "models": len(models), "skipped": 0, "notes": [], "skeletons": []}
    blob = bytearray()

    def put(fmt, values):
        while len(blob) % 4:
            blob.append(0)
        at = len(blob)
        blob.extend(struct.pack("<%d%s" % (len(values), fmt), *values))
        return [at, len(values)]

    texs, group = [], {}
    for n, (base, size) in enumerate(tex_files):
        group[n] = len(texs)
        try:
            texs += [(n, i, t) for i, t in enumerate(textures(d, base, size))]
        except (ToolError, struct.error, IndexError):
            info["notes"].append("One texture file could not be read")
    for n, i, t in texs:
        while len(blob) % 4:
            blob.append(0)
        ok = bool(t.known) and t.data + t.level_size(0) <= len(d)
        whole = ok and levels and t.dxt and t.levels > 1 and t.data + t.size <= len(d)
        info["textures"].append({"file": n, "index": i, "w": t.w, "h": t.h, "dxt": t.dxt, "bgra": t.type == 1,
                                 "format": t.label(), "levels": t.levels,
                                 "data": [len(blob), t.size if whole else t.level_size(0)] if ok else None, "whole": whole})
        if ok:
            blob.extend(d[t.data:t.data + (t.size if whole else t.level_size(0))])
    versions = set()
    for m, (base, size) in enumerate(models):
        try:
            model = Model(d, base, size)
        except (struct.error, IndexError, KeyError, ToolError) as e:
            info["notes"].append("Model %d could not be read (%s)" % (m + 1, type(e).__name__))
            continue
        versions.add(model.version)
        # a model uses the texture file that follows it, or the last one before it
        after = [n for n, (b, _) in enumerate(tex_files) if b > base]
        own = after[0] if after else len(tex_files) - 1
        first = group.get(own, 0)
        size_own = sum(1 for n, _, _ in texs if n == own)
        for mesh in model.meshes():
            tex, bump = mesh["tex"], mesh["bump"]
            skin = {"joints": put("H", mesh["joints"]), "weights": put("f", mesh["weights"])} if mesh["joints"] else {}
            info["meshes"].append({"model": m, **skin, "clear": mesh["clear"], "tex": first + tex if tex is not None and tex < size_own else None,
                                   "bump": first + bump if bump is not None and bump < size_own else None,
                                   "pos": put("f", mesh["pos"]), "nrm": put("f", mesh["nrm"]),
                                   "uv": put("f", mesh["uv"]), "idx": put("I", mesh["idx"])})
        info["skipped"] += model.skipped
        if m == 0 and not model.person():
            k = seat(model)
            info["seat"] = None if k is None else [round(x, 2) for x in model.bones[k][1]]
            if k is not None:
                info["beast"] = {"seat": k, "ids": model.bone_ids, **skeleton(model)}
        info["skeletons"].append({"model": m, **skeleton(model)} if model.person() else None)
    info["version"] = ", ".join(sorted(versions))
    head = json.dumps(info).encode()
    head += b" " * (-len(head) % 4)
    return struct.pack("<I", len(head)) + head + bytes(blob)
