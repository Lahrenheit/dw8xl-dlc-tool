"""Save files (save.dat): identify the game version and move a save to another one.

save.dat = u16 check, u16 seed, encrypted body. "check" is the sum of the 16 bit
words of the body once layer 2 is removed. The body has two XOR layers:
  1  a byte stream from the generator x*0x41C64E6D + 0x3039, the same in every version
  2  a word stream seeded with the seed above, with constants that differ per version
The contents are the same in all versions, so converting is replacing layer 2.
The last byte of the file is outside the words and outside the check; it is kept.
"""
import json
import os
import struct
from collections import Counter
from functools import lru_cache

from .formats import ToolError, backup, read, write
from .paths import KEY_FILE

M = 0xFFFFFFFF
START = 0x100200
KEYS = {
    "english": {"name": "English / European (Dynasty Warriors 8)", "a": 0x28E083F1, "c": 0x48A5220A},
    "chinese": {"name": "Traditional Chinese (Shin Sangokumusou 7 TC)", "a": 0x3F0009A1, "c": 0x0EE2A4FC},
}


def keys():
    out = {k: dict(v) for k, v in KEYS.items()}
    try:
        with open(KEY_FILE, encoding="utf-8") as f:
            for k, v in json.load(f).items():
                out.setdefault(k, {"name": str(v["name"]), "a": int(v["a"]) & M, "c": int(v["c"]) & M})
    except (OSError, ValueError, KeyError, TypeError):
        pass
    return out


def _xor(a, b):
    return (int.from_bytes(a, "little") ^ int.from_bytes(b, "little")).to_bytes(len(a), "little")


@lru_cache(maxsize=4)                    # the same for every save of that size
def _layer1(n):
    out, x = bytearray(n), START
    for i in range(n):
        x = (x * 0x41C64E6D + 0x3039) & M
        out[i] = x >> 16 & 255
    return bytes(out)


def _layer2(seed, key, n):
    a, c, x, out = key["a"], key["c"], seed, []
    for _ in range((n + 3) // 4):
        x = (x * a + c) & M
        out.append(x)
    return struct.pack("<%dI" % len(out), *out)[:n]


def _seed(d):
    if len(d) < 0x1000:
        raise ToolError("The file is too small to be a save")
    return struct.unpack_from("<H", d, 2)[0]


def _zeros(body):
    return body.count(0) / len(body)


def _matches(d, key):
    """True when the check in the header fits this key."""
    n = (len(d) - 4) // 4 * 4
    inner = _xor(d[4:4 + n], _layer2(_seed(d), key, n))
    rest = len(d) - 4 - n
    total = sum(struct.unpack("<%dH" % (n // 2), inner))
    if rest >= 2:
        return True if _zeros(_xor(inner, _layer1(n))) > 0.3 else False
    return total & 0xFFFF == struct.unpack_from("<H", d)[0]


def identify(d):
    """Version id of a save, or None when its key is not known."""
    _seed(d)
    for k, key in keys().items():
        if _matches(d, key) is not False:
            return k
    return None


def decrypt(d, version):
    body = d[4:]
    return _xor(_xor(body, _layer1(len(body))), _layer2(_seed(d), keys()[version], len(body)))


def encrypt(plain, version, seed):
    """The opposite of decrypt, with the header check worked out again."""
    n = len(plain)
    inner = _xor(plain, _layer1(n))
    check = sum(struct.unpack_from("<%dH" % (n // 4 * 2), inner)) & 0xFFFF
    return struct.pack("<2H", check, seed) + _xor(inner, _layer2(seed, keys()[version], n))


# characters: 82 records of 72 bytes. Offsets are from the start of the file.
CHARS_AT, CHAR_SIZE = 32729, 72
FIELDS = (              # id, offset, size, stored as value-1, least, most
    ("level", 11, 1, 1, 1, 150), ("command", 12, 1, 1, 1, 99), ("life", 4, 2, 0, 1, 1000),
    ("attack", 0, 2, 0, 1, 1500), ("defense", 2, 2, 0, 1, 1500),
    ("dash", 6, 1, 0, 0, 100), ("dive", 7, 1, 0, 0, 100), ("sprint", 8, 1, 0, 0, 100), ("whirlwind", 9, 1, 0, 0, 100))
STAGES = ((1057, b"\xff" * 11), (1102, b"\xff" * 6 + b"\x0f"))


def _open(d):
    version = identify(d)
    if version is None:
        raise ToolError("This save is damaged, or it comes from a version whose key is not known yet")
    plain = bytearray(d[:4] + decrypt(d, version))
    if len(plain) < CHARS_AT + CHAR_SIZE * 82:
        raise ToolError("This save does not have the character list this tool expects")
    out = []
    for c in range(82):
        at = CHARS_AT + CHAR_SIZE * c
        out.append({k: int.from_bytes(plain[at + o:at + o + size], "little") + plus for k, o, size, plus, _, _ in FIELDS})
    if any(not (1 <= x["level"] <= 256 and x["life"] <= 3000 and x["attack"] <= 5000 and x["defense"] <= 5000) for x in out):
        raise ToolError("The characters of this save do not look right, so it cannot be edited safely")
    return version, plain, out


def characters(d):
    return _open(d)[2]


def edit(d, changes, stages=False):
    """changes: {character index: {field: value}}. Returns the new file."""
    version, plain, _ = _open(d)
    for c, values in changes.items():
        c = int(c)
        if not 0 <= c < 82:
            raise ToolError("Unknown character")
        for k, o, size, plus, low, high in FIELDS:
            if k in values:
                v = values[k]
                if not isinstance(v, int) or not low <= v <= high:
                    raise ToolError("%s goes from %d to %d" % (k.capitalize(), low, high))
                at = CHARS_AT + CHAR_SIZE * c + o
                plain[at:at + size] = (v - plus).to_bytes(size, "little")
    if stages:
        for at, bits in STAGES:                 # only turns on, never off
            for i, b in enumerate(bits):
                plain[at + i] |= b
    out = encrypt(bytes(plain[4:]), version, _seed(d))
    if identify(out) != version or decrypt(out, version) != bytes(plain[4:]):
        raise ToolError("The edited save did not pass its own check, so it was not written")
    return out


def convert(d, target):
    source = identify(d)
    if source is None:
        raise ToolError("This save is damaged, or it comes from a version whose key is not known yet. "
                        "For a new version, use Learn version first.")
    if source == target:
        raise ToolError("This save already is for that version")
    table, body, seed = keys(), d[4:], _seed(d)
    if target not in table:
        raise ToolError("The key of the target version is not known yet. Learn it from one save of that version.")
    n = len(body) // 4 * 4
    out = _xor(_xor(body[:n], _layer2(seed, table[source], n)), _layer2(seed, table[target], n))
    out = d[:4] + out + body[n:]
    if _matches(out, table[target]) is False:
        raise ToolError("The converted save did not pass its own check, so it was not written")
    return source, out


def learn(d, version, name):
    """Work out the constants of a new version from one save. Most of a save is
    zeros, and there the encrypted words are the bare generator."""
    seed, body = _seed(d), d[4:]
    n = len(body) // 4
    w = struct.unpack("<%dI" % n, _xor(body, _layer1(len(body)))[:n * 4])
    votes = Counter()
    for i in range(1, n - 2, 3):
        d1, d2 = (w[i] - w[i - 1]) & M, (w[i + 1] - w[i]) & M
        if not d1:
            continue
        shift = (d1 & -d1).bit_length() - 1
        if shift > 4 or d2 & ((1 << shift) - 1):
            continue
        a = (d2 >> shift) * pow(d1 >> shift, -1, 1 << (32 - shift)) & ((1 << (32 - shift)) - 1)
        votes[a, (w[i] - w[i - 1] * a) & ((1 << (32 - shift)) - 1), shift] += 1
    for (a0, c0, shift), count in votes.most_common(5):
        if count < 20:
            break
        for hi in range(1 << shift):            # the top bits are ambiguous, try them all
            for hc in range(1 << shift):
                key = {"name": name, "a": a0 | hi << (32 - shift), "c": c0 | hc << (32 - shift)}
                if _zeros(_xor(struct.pack("<%dI" % n, *w)[:0x4000], _layer2(seed, key, 0x4000))) > 0.3 \
                        and _matches(d, key) is not False:
                    known = keys()
                    if any(_layer2(seed, k, 0x400) == _layer2(seed, key, 0x400) for k in known.values()):
                        raise ToolError("This save is from a version that is already known")
                    try:
                        with open(KEY_FILE, encoding="utf-8") as f:
                            stored = json.load(f)
                    except (OSError, ValueError):
                        stored = {}
                    stored[version] = key
                    write(KEY_FILE, json.dumps(stored, indent=1).encode())
                    return key
    raise ToolError("The key could not be worked out from this file. Is it a save of this game?")


def convert_file(path, target, output):
    source, data = convert(read(path), target)
    backup(output)
    write(output, data)
    return source
