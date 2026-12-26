"""The weapons of the game, to put them in the hands of the characters. Nothing is written.

The models are in LINKDATA in the order of the weapon types, five for each type and then one more, the rare one. Some
types have two or three models: one for each hand, a shield and its sword, or a bow and its arrows. All of this was
found by looking at the models next to the table of weapons (file 0) and its names (file 1)."""
import struct

from . import formats as F
from .formats import ToolError

FIRST, RARE = 7024, 7605
NAMES, RARES = 2400, 3400               # where the names begin in the texts of file 1
LAST = 7749
TYPES = ("Podao", "Axe", "Horsehair Whip", "Twin Axes", "General's Sword", "Staff", "Swallow Swords", "Wheels", "Flail", "Nine Rings Blade",
         "Dragon Spear", "Crescent Blade", "Double Pike", "War Fan", "Twin Swords", "Chain Whip", "Halberd", "Club", "Bow & Rod", "Great Axe",
         "Claws", "Spiked Shield", "Dual Blade", "Twin Rods", "Pike", "Arm Blade", "Curved Sword", "Three Sectional Staff", "Tonfa", "Sword",
         "Spear", "Bow", "Double Voulge", "Great Sword", "Shadow Fan", "Bomb", "Extension Blade", "Shaman Rod", "Flute", "Iron Fan",
         "Dagger-axe", "Gloves", "Harp", "Pugil Stick", "Double-edge Trident", "Chain & Sickle", "Lightning Sword", "Striking Sword", "Lance",
         "Throwing Knives", "Flying Swords", "Short Rods", "Siege Spear", "Arm Cannon", "Circle Blade", "Rapier", "Sword & Shield", "Crossbow",
         "Brush", "Boomerang", "Nunchaku", "Spinner", "Mace", "Trishula", "Orb & Scepter", "Sword & Hook", "Talisman Cards", "Dual Hookblades",
         "Wheeled Halberd", "Rake", "Short Pike", "Wingblades", "Flail Sword", "Dual-headed Mace", "Throwing Axes", "Javelin", "Wired Gloves")
NEW = ("War Trident", "Flame Bow", "Woven Cloth", "Art of War Scroll", "Crossed Pike")           # of Xtreme Legends: six models each
NEW_FIRST, NEW_NAMES = 7702, 3477

# types with more than one model: how many, and which one goes in the right hand and which in the left. None: that hand is empty
PARTS = {3: (2, 0, 1), 6: (2, 0, 1), 14: (2, 0, 1), 18: (3, None, 0), 20: (2, 0, 1), 21: (3, 0, None), 22: (2, 0, None), 26: (3, 2, 1),
         31: (2, None, 0), 41: (2, 0, 1), 56: (2, 1, 0), 64: (2, 1, None), 65: (2, 1, None), 68: (2, 0, None), 76: (2, 0, 1)}
TWICE = (7, 28, 45, 63)                 # one model, that both hands hold
GAPS = {41: 1, 26: 1}                   # models that are not weapons before the ones of this type
RARE_GAPS = {13: 1, 74: 1}
NEW_PARTS = {1: (2, None, 0), 2: (2, 0, None), 4: (2, 1, None)}


def table():
    """[(type, number of the name, right, left)], with the files of the models or None"""
    out, at = [], FIRST
    for t in range(len(TYPES)):
        at += GAPS.get(t, 0)
        n, right, left = PARTS.get(t, (1, 0, 0 if t in TWICE else None))
        out += [(t, NAMES + t * 5 + k, *(None if x is None else at + x * 5 + k for x in (right, left))) for k in range(5)]
        at += n * 5
    at = RARE
    for t in range(len(TYPES)):
        at += RARE_GAPS.get(t, 0)
        n, right, left = PARTS.get(t, (1, 0, 0 if t in TWICE else None))
        out.append((t, RARES + t, *(None if x is None else at + x for x in (right, left))))
        at += n
    at = NEW_FIRST
    for i in range(len(NEW)):
        n, right, left = NEW_PARTS.get(i, (1, 0, None))
        out += [(len(TYPES) + i, NEW_NAMES + i * 6 + k, *(None if x is None else at + x * 6 + k for x in (right, left))) for k in range(6)]
        at += n * 6
    return out


def texts(d):
    """The texts of file 1 in its first language, or an empty list if this version keeps them in another way"""
    try:
        for _ in range(2):                          # the language, and its sixth list
            n, = struct.unpack_from("<I", d)
            if not 1 <= n < 64:
                return []
            o, s = struct.unpack_from("<2I", d, 4 + 8 * (5 if _ else 0))
            d = d[o:o + s]
        if d[:2] != b"XL":
            return []
        n, head = struct.unpack_from("<H", d, 8)[0], struct.unpack_from("<H", d, 12)[0]
        out = []
        for o in struct.unpack_from("<%dI" % n, d, head):
            p = head + o
            out.append(d[p:d.index(b"\0", p)].decode("cp1252", "replace"))
        return out
    except (struct.error, ValueError, IndexError):
        return []


def every(ld):
    """[{type, who, name, right, left}] of the weapons whose models are in this game. who: the character of that type, since both
    lists have the same order. name is empty if its texts were not found"""
    if not ld.multi or ld.count <= LAST:
        raise ToolError("The weapons were not found. They are only known for Dynasty Warriors 8 Xtreme Legends.")
    try:
        names = texts(F.unpacked(ld.get(1)))
    except ToolError:
        names = []
    if len(names) <= NEW_NAMES + 30 or names[NAMES:NAMES + 1] != ["Cutlass"]:
        names = []
    kinds, out = TYPES + NEW, []
    for t, n, right, left in table():
        if all(x is None or 0 < ld.entry(x)[1] < 8 << 20 for x in (right, left)):
            out.append({"type": kinds[t], "who": t, "name": names[n].strip() if names else "", "right": right, "left": left})
    return out
