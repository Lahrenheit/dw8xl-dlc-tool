"""Game file formats: compression, LINKDATA, containers, XL tables, audio."""
import os
import shutil
import struct
import zlib

CHUNK = 0x10000
CHUNKS = (0x10000, 0x20000, 0x80000, 0x100000)          # the size of the blocks: big textures and stages use larger ones
ALIGN = 0x80
# Xtreme Legends splits the IDX entries over four BIN files at these entries.
XL_SPLITS = ((540, 14936, 15685), (541, 15232, 15675))    # the Steam version of 2014, and the one of the old Chinese tool


class ToolError(Exception):
    """An error with a message meant for the user."""


def read(path):
    try:
        with open(path, "rb") as f:
            return f.read()
    except OSError as e:
        raise ToolError("Cannot read %s: %s" % (path, e.strerror or e))


def write(path, data):
    """Write through a temporary file, so a crash never leaves half a file."""
    os.makedirs(os.path.dirname(os.path.abspath(path)), exist_ok=True)
    tmp = path + ".tmp"
    try:
        with open(tmp, "wb") as f:
            f.write(data)
        os.replace(tmp, path)
    except OSError as e:
        raise ToolError("Cannot write %s: %s" % (path, e.strerror or e))


def backup(path):
    """Keep the very first version of a file as <name>.bak."""
    if os.path.isfile(path) and not os.path.exists(path + ".bak"):
        shutil.copyfile(path, path + ".bak")


def pad(n, a=ALIGN):
    return (n + a - 1) // a * a


# ------------------------------------------------------------- compression
def is_compressed(d):
    if len(d) < 0x80:
        return False
    chunk, count, raw = struct.unpack_from("<3I", d)
    return chunk in CHUNKS and count > 0 and count == -(-raw // chunk)


def first_block(d):
    """The start of a file (64 KB at most) without decompressing it all."""
    if not is_compressed(d):
        return d[:CHUNK]
    count = struct.unpack_from("<I", d, 4)[0]
    size, pos = struct.unpack_from("<I", d, 12)[0], pad(12 + 4 * count)
    block = d[pos:pos + size]
    if size > 6 and block[4] == 0x78 and struct.unpack_from("<I", block)[0] == size - 4:
        try:
            return zlib.decompress(block[4:])
        except zlib.error:
            return b""
    return block


def decompress(d):
    if not is_compressed(d):
        raise ToolError("This is not a compressed game file")
    _, count, raw = struct.unpack_from("<3I", d)
    sizes = struct.unpack_from("<%dI" % count, d, 12)
    pos, out = pad(12 + 4 * count), bytearray()
    for size in sizes:
        block = d[pos:pos + size]
        if len(block) != size:
            raise ToolError("Compressed file is truncated")
        if size > 6 and block[4] == 0x78 and struct.unpack_from("<I", block)[0] == size - 4:
            try:
                out += zlib.decompress(block[4:])
            except zlib.error as e:
                raise ToolError("Compressed file is damaged: %s" % e)
        else:
            out += block
        pos = pad(pos + size)
    if len(out) != raw:
        raise ToolError("Unexpected size after decompression: %d, expected %d" % (len(out), raw))
    return bytes(out)


def compress(d, chunk=CHUNK):
    blocks = [zlib.compress(d[i:i + chunk], 9) for i in range(0, len(d), chunk)]
    out = bytearray(struct.pack("<3I", chunk, len(blocks), len(d)))
    for b in blocks:
        out += struct.pack("<I", len(b) + 4)
    out += bytes(pad(len(out)) - len(out))
    for b in blocks:
        out += struct.pack("<I", len(b)) + b
        out += bytes(pad(len(out)) - len(out))
    return bytes(out)


def unpacked(d):
    return decompress(d) if is_compressed(d) else d


# ---------------------------------------------------------------- LINKDATA
class LinkData:
    """LINKDATA.IDX entry = four u64: offset, real size, stored size, compressed."""

    def __init__(self, folder):
        self.idx_path = os.path.join(folder, "LINKDATA.IDX")
        self.folder = folder
        if not os.path.isfile(self.idx_path):
            raise ToolError("LINKDATA.IDX not found in %s" % folder)
        self.idx = bytearray(read(self.idx_path))
        self.count = len(self.idx) // 0x20
        self.multi = os.path.isfile(os.path.join(folder, "LINKDATA1.BIN"))
        self.splits = self.find_splits() if self.multi else ()

    def find_splits(self):
        """The first entry of each BIN. Versions of the game differ, so the index itself tells: the files of a BIN
        go one after another from position 0. Replaced files are out of order, but they are few."""
        at = [struct.unpack_from("<Q", self.idx, i * 0x20)[0] for i in range(self.count)]
        used = [struct.unpack_from("<Q", self.idx, i * 0x20 + 16)[0] > 0 for i in range(self.count)]
        bins = 1
        while os.path.isfile(os.path.join(self.folder, "LINKDATA%d.BIN" % bins)):
            bins += 1
        found = tuple(i for i in range(1, self.count) if at[i] == 0 and used[i] and at[i - 1] > 0)
        ways = ([found] if len(found) == bins - 1 else []) + [s for s in XL_SPLITS if len(s) == bins - 1 and s[-1] < self.count]
        if not ways:
            raise ToolError("The game files of this version could not be recognized. Nothing was changed.")

        def wrong(way):
            edges = set(way)
            return sum(at[i] < at[i - 1] and i not in edges for i in range(1, self.count))
        return min(ways, key=wrong)

    def entry(self, i):
        if not 0 <= i < self.count:
            raise ToolError("File number %d is out of range (0-%d)" % (i, self.count - 1))
        return struct.unpack_from("<4Q", self.idx, i * 0x20)

    def bin_path(self, i):
        n = sum(i >= s for s in self.splits)
        return os.path.join(self.folder, "LINKDATA%d.BIN" % n)

    def get(self, i, raw=False):
        off, _, stored, comp = self.entry(i)
        if stored == 0:
            return b""
        try:
            with open(self.bin_path(i), "rb") as f:
                f.seek(off)
                d = f.read(stored)
        except OSError as e:
            raise ToolError("Cannot read %s: %s" % (self.bin_path(i), e.strerror or e))
        if len(d) != stored:
            raise ToolError("File %d is outside %s" % (i, os.path.basename(self.bin_path(i))))
        return decompress(d) if comp == 1 and not raw else d

    def chunk(self, i):
        """The size of the blocks that a file has now: the new one keeps it."""
        off, _, stored, _ = self.entry(i)
        if stored >= 12:
            with open(self.bin_path(i), "rb") as f:
                f.seek(off)
                n = struct.unpack("<I", f.read(4))[0]
            if n in CHUNKS:
                return n
        return CHUNK

    def replace(self, i, data):
        """Append the new data to the BIN and point the index at it. Original
        data is never overwritten and there is no size limit."""
        comp = self.entry(i)[3]
        stored = compress(data, self.chunk(i)) if comp == 1 else data
        backup(self.idx_path)
        path = self.bin_path(i)
        try:
            with open(path, "r+b") as f:
                f.seek(0, 2)
                end = f.tell()
                off = pad(end, 0x800)
                f.write(bytes(off - end) + stored)
        except OSError as e:
            raise ToolError("Cannot write %s: %s" % (path, e.strerror or e))
        struct.pack_into("<4Q", self.idx, i * 0x20, off, len(data), len(stored), comp)
        write(self.idx_path, self.idx)


# ------------------------------------------------------------------- audio
def kvs_xor(ogg):
    return bytes(b ^ i for i, b in enumerate(ogg[:0x100])) + ogg[0x100:]


def ogg_to_kvs(ogg, loop=0):
    if ogg[:4] != b"OggS":
        raise ToolError("Not an .ogg file")
    return b"KOVS" + struct.pack("<2I", len(ogg), loop) + bytes(0x14) + kvs_xor(ogg)


def kvs_to_ogg(kvs):
    if kvs[:4] != b"KOVS" or len(kvs) < 0x20:
        raise ToolError("Not a .kvs file")
    size, loop = struct.unpack_from("<2I", kvs, 4)
    ogg = kvs_xor(kvs[0x20:0x20 + size])
    if ogg[:4] != b"OggS":
        raise ToolError("The .kvs file does not contain valid Ogg audio")
    return ogg, loop


def kvs_to_bin(kvs):
    if kvs[:4] != b"KOVS":
        raise ToolError("Not a .kvs file")
    return b"_L1G0000" + struct.pack("<5I", len(kvs) + 0x1C, 0x1C, 0, 1, 0x1C) + kvs


def bin_to_kvs(d):
    if d[:8] != b"_L1G0000":
        raise ToolError("Not a music .bin file")
    count = struct.unpack_from("<I", d, 0x14)[0]
    if 0x18 + 4 * count > len(d):
        raise ToolError("Damaged music .bin file")
    offs = struct.unpack_from("<%dI" % count, d, 0x18)
    return [d[o:o + 0x20 + struct.unpack_from("<I", d, o + 4)[0]] for o in offs if 0 < o < len(d) - 8]


def convert_audio(d, target, loop=0):
    """Return a list of (data, loop start) in the target format: ogg, kvs or bin."""
    if d[:4] == b"OggS":
        tracks = [ogg_to_kvs(d, loop)]
    elif d[:4] == b"KOVS":
        tracks = [d]
    else:
        tracks = bin_to_kvs(unpacked(d))
    out = []
    for kvs in tracks:
        ogg, start = kvs_to_ogg(kvs)
        out.append(({"ogg": lambda: ogg, "kvs": lambda: kvs, "bin": lambda: kvs_to_bin(kvs)}[target](), start))
    return out


# ------------------------------------------ container: count, (offset, size)*
def container_split(d):
    if len(d) < 4:
        raise ToolError("Not a container")
    n = struct.unpack_from("<I", d)[0]
    if n > 0x10000 or 4 + 8 * n > len(d):
        raise ToolError("Not a container")
    table = [struct.unpack_from("<2I", d, 4 + 8 * i) for i in range(n)]
    if any(o + s > len(d) or (s and o < 4 + 8 * n) for o, s in table):
        raise ToolError("Not a container")
    return [d[o:o + s] for o, s in table]


def container_join(parts):
    pos = 4 + 8 * len(parts)
    table, body = struct.pack("<I", len(parts)), b""
    for p in parts:
        table += struct.pack("<2I", pos + len(body), len(p))
        body += p + bytes(-len(p) % 4)
    return table + body


# --------------------------------------------------------------- XL tables
XL_TYPES = {1: "i", 2: "h", 3: "b", 4: "I", 5: "H", 6: "B"}
XL_MAGIC = b"XL\x13\x00"


def xl_header(d):
    if d[:4] != XL_MAGIC or len(d) < 16:
        raise ToolError("Not an XL table")
    _, cols, rows, size, head = struct.unpack_from("<4HI", d, 4)
    types = d[16:16 + cols]
    if any(t not in XL_TYPES for t in types):
        raise ToolError("XL table with an unknown column type")
    fmt = "<" + "".join(XL_TYPES[t] for t in types)
    if struct.calcsize(fmt) != size or head + rows * size > len(d):
        raise ToolError("Damaged XL table")
    return types, rows, size, head, fmt


def xl_read(d):
    types, rows, size, head, fmt = xl_header(d)
    return types, [struct.unpack_from(fmt, d, head + i * size) for i in range(rows)]


def xl_write(original, table):
    _, _, _, head, fmt = xl_header(original)
    body = b""
    for n, row in enumerate(table):
        try:
            body += struct.pack(fmt, *row)
        except struct.error as e:
            raise ToolError("Row %d: %s" % (n + 1, e))
    out = bytearray(original[:head]) + body
    struct.pack_into("<H", out, 4, len(out) & 0xFFFF)
    struct.pack_into("<H", out, 8, len(table))
    return bytes(out)
