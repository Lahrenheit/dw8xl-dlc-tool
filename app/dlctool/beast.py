"""The motions of the animals to ride, read from the game. Nothing is written.

Each kind of animal has its own file, as the characters do, and its own bones. The model does not say which file is its
own: it is the one whose bones it has, with the hips at the same height."""
import math
import struct

from . import g1
from .formats import ToolError
from .motion import Motion, actions, quat

FILES = range(7928, 7934)               # horse, elephant, tiger, wolf, deer and bear, as far as their bones tell
MODELS = tuple(range(954, 970)) + (19661, 19662, 19663)      # the models that have the size of an animal
IDS = (0, 6, 7, 8, 9, 5, 22, 25, 362, 363, 364, 365, 464)


def every(d):
    """{action: Motion}, and how high the hips are at rest"""
    ids, out = actions(d), {}
    for p, size in g1.find(d, b"_A2G"):
        try:
            m = Motion(d[p:p + size])
            if ids.get(p) in IDS and m.length > 1 and 1 in m.bones and m.track(1, 1):
                out.setdefault(ids[p], m)
        except (struct.error, IndexError):
            continue
    if 0 not in out:
        raise ToolError("Motion not found")
    return out, out[0].sample(1, 1)[1]


def choose(files, bones, hip):
    """files: {number: every(…)}. The file of an animal with these bones, or None"""
    best = None
    for n, (moves, high) in files.items():
        last = max(max(m.bones) for m in moves.values())
        if last >= bones or not .6 < hip / max(1, high) < 1.6:
            continue
        # every bone that the motions do not know, and every part of difference in height, makes it less likely
        far = abs(math.log(hip / high)) * 10 + (bones - 1 - last) * .15
        if best is None or far < best[0]:
            best = (far, n)
    return best and best[1]


def pack(m, bones, scale):
    """Frames, bones, frames per second; the height of the hips in each frame; which bones turn; their turns"""
    known = [b for b in range(1, bones) if b in m.bones and m.track(b, 0)]
    turns = []
    for b in known:
        v = m.sample(b, 0)
        for i in range(0, len(v), 3):
            turns += quat(v[i:i + 3])
    hips = [y * scale for y in m.sample(1, 1)[1::3]]
    return struct.pack("<2If", m.frames(), len(known), m.fps) + struct.pack("<%df%dI%df" % (len(hips), len(known), len(turns)), *hips, *known, *turns)
