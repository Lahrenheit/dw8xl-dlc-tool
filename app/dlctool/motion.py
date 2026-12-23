"""Motions of the characters (G2A files), read from the game to show costumes with them. Nothing is written.

A motion keeps, for each bone, a few stretches of time. Each stretch has a curve of third degree for the turn
(an axis multiplied by its angle) or the place of the bone, measured from its parent. Each number takes 20 bits,
and the numbers of a coefficient share an exponent."""
import math
import struct

from . import g1
from .formats import ToolError

BASE = 77                       # characters of the first game; the five of Xtreme Legends are in another place
SETS = {"weapon": (7828, 8266), "own": (7935, 8271), "shared": None}
SHARED = 8012
GRIPS = (21, 22)                # the bones that hold the weapon, left and right
FACE = range(59, 81)            # eyelids, brows, jaw and lips. Only the own motions of each character move them
BODY = 58                       # bones 1 to 58 are the body: the face and the helper bones are not used


def file_of(kind, who):
    if kind not in SETS or not 0 <= who < BASE + 5:
        raise ToolError("Motion not found")
    if kind == "shared":
        return SHARED
    first, extra = SETS[kind]
    return first + who if who < BASE else extra + who - BASE


class Motion:
    def __init__(self, d):
        self.d = d
        self.fps, info, times, _ = struct.unpack_from("<f3I", d, 12)
        self.length, size = info & 0x3FFF, info >> 18 & 0x3FFC
        self.at = 28 + size
        self.values = self.at + times
        self.bones, high, last = {}, 0, 0
        for (p,) in struct.iter_unpack("<I", d[28:self.at]):
            bone = p >> 4 & 0x3FF
            high += 1024 * (bone < last)            # the numbers go up; when one goes down, the next thousand starts
            last = bone
            self.bones[high + bone] = (p >> 14 & ~3, p & 15)

    def person(self):
        return all(b in self.bones for b in range(1, BODY + 1))

    def track(self, bone, kind):
        """[(first frame, last frame, coefficients)] of the turn (0) or the place (1) of a bone."""
        p, count = self.bones[bone]
        p += self.at
        for _ in range(count):
            what, n, first = struct.unpack_from("<2HI", self.d, p)
            if what == kind:
                t = struct.unpack_from("<%dH" % n, self.d, p + 8) + (self.length,)
                return [(t[i], max(t[i + 1], t[i] + 1), self.curve(first + i)) for i in range(n)]
            p += 8 + n * 2
            p += -p & 3
        return []

    def curve(self, n):
        out = []
        for v in struct.unpack_from("<4Q", self.d, self.values + 32 * n):
            unit = 2.0 ** ((v >> 60) - 15)
            for shift in (40, 20, 0):
                x = v >> shift & 0xFFFFF
                out.append((x - (x >> 19 << 20)) * unit)
        return out

    def rest(self):
        """The arms open and the legs straight: it fills the places of motions that do not exist."""
        for b in (3, 4, 5, 6, 15, 16, 17, 18):
            t = self.track(b, 0)
            if len(t) != 1 or any(abs(x) > .01 for x in t[0][2]):
                return False
        return True

    def frames(self):
        return max(1, self.length)

    def sample(self, bone, kind, step=1):
        """x, y, z of every frame, or of one in several, one after another."""
        out, track, k = [], self.track(bone, kind), 0
        for f in range(0, self.frames(), step):
            while k + 1 < len(track) and track[k + 1][0] <= f:
                k += 1
            a, b, c = track[k]
            u = min(1.0, (f - a) / (b - a))
            out += [c[i] + u * (c[3 + i] + u * (c[6 + i] + u * c[9 + i])) for i in range(3)]
        return out


def parts(d, at, size):
    """[place, size] of what a container holds."""
    n = struct.unpack_from("<I", d, at)[0]
    if not 0 < n < 4000 or 4 + 8 * n > size:
        raise ValueError("not a container")
    out = [(at + o, s) for o, s in struct.iter_unpack("<2I", d[at + 4:at + 4 + 8 * n])]
    if any(o + s > at + size for o, s in out):
        raise ValueError("not a container")
    return out


def actions(d):
    """{place of a motion in the file: number of its action}. The numbers are the same for every character: 0 is the
    combat stance, 5 running... Part 1 has the number of each state, part 6 the motion of each state, part 7 the motions."""
    out = {}
    try:
        top = parts(d, 0, len(d))
        moves = parts(d, *top[7])
        for i in range(top[6][1] // 12):
            state, = struct.unpack_from("<h", d, top[1][0] + 32 * i + 12)
            n, = struct.unpack_from("<i", d, top[6][0] + 12 * i)
            if 0 <= n < len(moves) and i < top[1][1] // 32:
                out[moves[n][0]] = min(state, out.get(moves[n][0], state))
    except (ValueError, IndexError, struct.error):
        return {}
    return out


def every(d):
    """{number: Motion} of the characters in a file of the game. The number is its place in the file."""
    out, ids = {}, actions(d)
    for n, (p, size) in enumerate(g1.find(d, b"_A2G")):
        try:
            m = Motion(d[p:p + size])
            m.action = ids.get(p)
            if m.length and m.person() and not m.rest():
                out[n] = m
        except (struct.error, IndexError):
            continue
    return out


def quat(v):
    a = math.sqrt(v[0] * v[0] + v[1] * v[1] + v[2] * v[2])
    s = math.sin(a / 2) / a if a > 1e-6 else .5
    return v[0] * s, v[1] * s, v[2] * s, math.cos(a / 2)


class Face:
    """The face of a character at rest, and what each frame of a motion moves away from it."""

    def __init__(self, motions, step=5):
        """motions: {number: Motion} of the own file of the character."""
        self.motions = {n: m for n, m in motions.items() if all(b in m.bones and m.track(b, 1) for b in FACE)}
        self.step, self.looks, best = step, [], None
        for n, m in self.motions.items():
            pos, rot = self.tracks(m, step)
            for k in range(len(rot[60]) // 3):
                calm = sum(abs(x) for b in range(60, 80) for x in rot[b][k * 3:k * 3 + 3])
                self.looks.append((n, k * step, pos, rot, k))
                if best is None or calm < best[0]:
                    best = (calm, pos, rot, k)
        self.size = 0
        if best:
            _, pos, rot, k = best
            self.rest = {b: (pos[b][k * 3:k * 3 + 3], quat(rot[b][k * 3:k * 3 + 3])) for b in FACE}
            self.size = sum(math.dist((0, 0, 0), self.rest[b][0]) for b in range(61, 79)) / 18

    @staticmethod
    def tracks(m, step):
        return {b: m.sample(b, 1, step) for b in FACE}, {b: m.sample(b, 0, step) for b in FACE}

    def away(self, pos, rot, k):
        """[x, y, z, qx, qy, qz, qw] of every bone, away from its rest. The first bone is the whole face: it stays on the head."""
        out = [0.0] * 6 + [1.0]
        for b in FACE[1:]:
            p, q = self.rest[b]
            out += [pos[b][k * 3 + i] - p[i] for i in range(3)]
            out += g1.qmul((-q[0], -q[1], -q[2], q[3]), quat(rot[b][k * 3:k * 3 + 3]))
        return out

    def one(self, n, f):
        pos, rot = self.tracks(self.motions[n], 1)
        return self.away(pos, rot, min(f, self.motions[n].frames() - 1))

    def every(self, n):
        pos, rot = self.tracks(self.motions[n], 1)
        return [x for k in range(self.motions[n].frames()) for x in self.away(pos, rot, k)]

    def search(self, most=15):
        """The expressions that differ most from one another: [{n, f, d}]. First the strongest, then always the one that is
        furthest from those already taken."""
        found = []
        for n, f, pos, rot, k in self.looks:
            d = self.away(pos, rot, k)
            # a turn of 30 degrees counts as much as moving one centimeter
            found.append((n, f, d, [x * (4 if i % 7 > 2 else 1) for i, x in enumerate(d) if i % 7 != 6]))
        if not found:
            return []
        gap = [math.sqrt(sum(x * x for x in v)) for _, _, _, v in found]
        least, out = max(.45, max(gap) * .22), []
        while len(out) < most:
            i = max(range(len(gap)), key=gap.__getitem__)
            if gap[i] < least:
                break
            n, f, d, v = found[i]
            out.append({"n": n, "f": f, "d": [round(x, 4) for x in d]})
            gap = [min(g, math.dist(v, w[3])) for g, w in zip(gap, found)]
        return sorted(out, key=lambda x: (self.closed(x["d"]), self.open(x["d"])))

    @staticmethod
    def angle(d, b):
        return 2 * math.acos(min(1.0, abs(d[(b - 59) * 7 + 6])))

    def closed(self, d):
        return (self.angle(d, 62) + self.angle(d, 71)) / 2 > .15

    def open(self, d):
        return self.angle(d, 60)


def pack(m, face=None, n=None):
    """For the window: frames, bones, frames per second; the height of the hips in each frame; the place of the
    grip of the left hand and of the right one; the turns. Then, if this motion moves the face: the size of the head
    and the face in each frame."""
    frames, turns = m.frames(), []
    for b in range(1, BODY + 1):
        v, q = m.sample(b, 0), []
        for i in range(0, len(v), 3):
            x, y, z = v[i:i + 3]
            a = math.sqrt(x * x + y * y + z * z)
            s = math.sin(a / 2) / a if a > 1e-6 else .5
            q += (x * s, y * s, z * s, math.cos(a / 2))
        turns += q
    hips = m.sample(1, 1)[1::3] or [0.0] * frames
    grips = [x for b in GRIPS for x in m.sample(b, 1) or [0.0] * 3 * frames]
    more = [face.size] + face.every(n) if face and n in face.motions else []
    return struct.pack("<2If", frames, BODY, m.fps) + struct.pack("<%df" % (frames * 7), *hips, *grips) + struct.pack("<%df" % (len(turns) + len(more)), *turns, *more)
