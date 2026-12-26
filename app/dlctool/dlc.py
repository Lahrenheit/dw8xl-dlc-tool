"""DLC control files (RES\\316*.bin and RES\\34*.bin) and their language variants.

A control file is a container of records. A record is a container of three parts:
  0  id, count, (file number, file size) * count
  1  texts: a container whose first entry is
       T / J file: one text table
       E file:     a container with THREE text tables (English, French, German)
  2  extra values. Its size tells the kind of record.
Files are D<number><letter>.bin in the same folder, so the letter matters there too.
"""
import filecmp
import json
import os
import re
import shutil
import struct
import unicodedata
import zipfile
from collections import Counter

from .formats import (ToolError, XL_MAGIC, backup, container_join, container_split, read, unpacked, write)
from .paths import APP, HOME, MY_DLCS

LANGS = {
    "T": {"name": "Traditional Chinese", "codec": "cp950", "term": 4, "texts": 1},
    "J": {"name": "Japanese", "codec": "cp932", "term": 1, "texts": 1},
    "E": {"name": "English / French / German", "codec": "latin-1", "term": 1, "texts": 3},
}
KINDS = {0x18: "costume", 0x28: "music", 0x40: "equipment", 0xC0: "coat color", 0x174: "weapon", 0xB8: "animal", 0x30: "wallpaper"}
TWO_FILES = ("weapon", "animal", "wallpaper")       # picture or model, and its icon
MULTI = ("costume", "music", "weapon", "animal", "weapon type", "battle", "stage", "troop costume")     # kinds that carry three texts in an E file
LONG = ("animal", "weapon type", "battle", "stage")       # with a description after the name
MAX_TEXT = 63                       # the original reader mixes up names from 66 bytes and crashes from 128
LONG_TEXT = 255                     # descriptions of animals
SAFE_TEXT = 39                      # longest name found in real DLC packs
MAX_RECORDS = 200


def kind_of(rid, files, body, tail):
    """What a record is. Its last part tells; weapons have several sizes, one for each number of models."""
    if tail[:8] == struct.pack("<2I", 0x13, 0x9C):
        return "weapon"
    try:                                        # an official text block: five parts, the last four empty
        n = struct.unpack_from("<I", body)[0]
        texts = n == 5 and not any(struct.unpack_from("<I", body, 4 + 8 * i + 4)[0] for i in range(1, 5))
    except struct.error:
        texts = False
    if texts and len(files) == 4 and tail[:4] in (b"\3\0\0\0", b"\4\0\0\0") and len(tail) <= 0x64:
        return "weapon type"
    if texts and len(tail) in (0x90, 0x70, 0x19C, 0xE8):
        return {0x90: "battle", 0x70: "stage", 0x19C: "troop costume", 0xE8: "animal"}[len(tail)]
    return KINDS.get(len(tail), "unknown (0x%X)" % len(tail))


def letter_of(path):
    m = re.fullmatch(r"(\d+)([A-Z])\.bin", os.path.basename(path), re.I)
    if not m or m.group(2).upper() not in LANGS:
        raise ToolError("%s: the name must be digits followed by T, J or E, for example 316548E.bin"
                        % os.path.basename(path))
    return m.group(2).upper()


def with_letter(path, letter):
    return re.sub(r"[A-Za-z](\.bin)$", letter + r"\1", path)


def data_path(folder, number, letter):
    return os.path.join(folder, "D%05d%s.bin" % (number, letter))


# ------------------------------------------------------------- text tables
def text_tables(body):
    """Return (tables, sizes ok) of the text part. After editing a name the old DLC
    tool leaves the previous sizes, so each block is read up to where the next starts."""
    def blocks(d):
        count = struct.unpack_from("<I", d)[0]
        if not 0 < count <= 16 or 4 + 8 * count > len(d):
            raise ToolError("no texts")
        table = [struct.unpack_from("<2I", d, 4 + 8 * i) for i in range(count)]
        ends = [o for o, _ in table[1:]] + [len(d)]
        if any(o < 4 + 8 * count or o > e for (o, _), e in zip(table, ends)):
            raise ToolError("the text positions are wrong")
        return [(d[o:e], size, e - o) for (o, size), e in zip(table, ends)]

    first, size, room = blocks(body)[0]
    ok = size <= room < size + 4
    if first[:4] == XL_MAGIC:
        items = [(first, size, room)]
    else:
        items = blocks(first)
    for t, size, room in items:
        stated = struct.unpack_from("<H", t, 4)[0] if t[:4] == XL_MAGIC else 0
        ok = ok and size <= room and size <= stated < size + 4 and stated <= room
    return [t for t, _, _ in items], ok


def text_read(d):
    """Return the raw strings of a one-row text table."""
    if d[:4] != XL_MAGIC or len(d) < 16:
        raise ToolError("not a text table")
    size, cols, rows, width, head = struct.unpack_from("<4HI", d, 4)
    if rows != 1 or cols == 0 or cols > 8 or width != 4 * cols or any(d[16:16 + cols]):
        raise ToolError("unsupported text table")
    size = min(size, len(d))
    out = []
    for off in struct.unpack_from("<%dI" % cols, d, head):
        end = d.find(b"\0", head + off, size)
        if off < width or end < 0:
            raise ToolError("text table points outside itself")
        out.append(d[head + off:end])
    return out


def text_build(strings, term, fixed=0):
    cols = len(strings)
    types = bytes(cols) + b"\xff" * (-cols % 4)
    head = 16 + len(types)
    offs, body = [], b""
    for s in strings:
        offs.append(4 * cols + len(body))
        cell = s + bytes(term)
        if fixed:
            if len(s) >= fixed:
                raise ToolError("Text is too long: %d bytes, the limit is %d" % (len(s), fixed - 1))
            cell = s + bytes(fixed - len(s))
        body += cell
    size = head + 4 * cols + len(body)
    return XL_MAGIC + struct.pack("<4HI", size, cols, 1, 4 * cols, head) + types \
        + struct.pack("<%dI" % cols, *offs) + body


def encode(text, letter, limit=MAX_TEXT):
    codec = LANGS[letter]["codec"]
    if letter == "E":
        text = latin(text)
    if any(ord(c) < 32 and c != "\n" for c in text):
        raise ToolError("%r has line breaks or control characters" % text)
    try:
        out = text.encode(codec)
        if len(out) > limit:
            raise ToolError("This name is too long: \"%s\". It takes %d bytes and the limit is %d. Longer names "
                            "damage the names next to them or close the game." % (text, len(out), limit))
        return out
    except UnicodeEncodeError as e:
        bad = "".join(sorted(set(c for c in text if not _can(c, codec))))
        raise ToolError("%r has characters that do not exist in a %s file: %s" % (text, letter, bad)) from e


def _can(c, codec):
    try:
        c.encode(codec)
        return True
    except UnicodeEncodeError:
        return False


PUNCT = {"\u2019": "'", "\u2018": "'", "\u201c": '"', "\u201d": '"', "\u2013": "-", "\u2014": "-",
         "\u2015": "-", "\u2026": "...", "\u3000": " ", "\u30fb": " ", "\u301c": "~", "\uff5e": "~",
         "\u2022": "\u00b7", "\u0153": "oe", "\u300c": '"', "\u300d": '"', "\u300e": '"', "\u300f": '"'}


def latin(text):
    text = "".join(PUNCT.get(c, c) for c in text)
    text = "".join(c if _can(c, "latin-1") else unicodedata.normalize("NFKC", c) for c in text)
    # stars, notes and other symbols do not exist in the English files
    return "".join(c for c in text if _can(c, "latin-1") or unicodedata.category(c)[0] not in "SPC")


# ----------------------------------------------------------------- records
class Record:
    """kind, id, files [[number, size]], texts [per language [strings]], tail (bytes)"""

    def __init__(self, kind, rid, files, texts, tail, raw=None, problem="", layout=1):
        self.kind, self.id, self.files, self.texts = kind, rid, files, texts
        self.tail, self.raw, self.problem, self.layout = tail, raw, problem, layout
        self.sizes_ok = True
        self.changed = raw is None

    @classmethod
    def parse(cls, raw, letter):
        try:
            head, body, tail = container_split(raw)
            rid, n = struct.unpack_from("<2I", head)
            files = [list(struct.unpack_from("<2I", head, 8 + 8 * i)) for i in range(n)]
        except (ToolError, ValueError, struct.error):
            return cls("unknown", None, [], [], b"", raw, "The record structure is not recognized")
        kind = kind_of(rid, files, body, tail)
        if kind.startswith("unknown"):
            return cls(kind, rid, files, [], tail, raw, "Unknown kind of record, it is kept as it is")
        if kind == "wallpaper":                 # it has no texts: the same in every language
            return cls(kind, rid, files, [], tail, raw)
        texts, problem, layout, sizes_ok = [], "", 1, True
        try:
            tables, sizes_ok = text_tables(body)
            layout = len(tables)
            codec = LANGS[letter]["codec"]
            for t in tables:
                texts.append([s.decode(codec, "replace") for s in text_read(t)])
        except (ToolError, IndexError, struct.error) as e:
            problem = "The texts cannot be read: %s" % e
        r = cls(kind, rid, files, texts, tail, raw, problem, layout)
        r.sizes_ok = sizes_ok
        return r

    def raw_texts(self):
        """The undecoded strings, to find text saved with the wrong code page."""
        return [text_read(t) for t in text_tables(container_split(self.raw)[1])[0]]

    def build(self, letter):
        if not self.changed:
            return self.raw
        head = struct.pack("<2I", self.id, len(self.files)) \
            + b"".join(struct.pack("<2I", *f) for f in self.files)
        if self.kind == "wallpaper":
            return container_join([head, container_split(self.raw)[1], self.tail])
        lang = LANGS[letter]
        fixed = 0x1C if self.kind in ("equipment", "coat color") else 0
        want = lang["texts"] if self.kind in MULTI else 1
        texts = (self.texts + [self.texts[0]] * want)[:want]
        tables = [text_build([encode(s, letter, self.limit(k)) for k, s in enumerate(t)], lang["term"], fixed) for t in texts]
        first = tables[0] if want == 1 else container_join(tables)
        entries = [first] + ([b""] * 4 if self.kind in MULTI else [])
        body = bytearray(container_join(entries))
        for i in range(1, len(entries)):        # empty entries point at the end
            struct.pack_into("<I", body, 4 + 8 * i, len(body))
        return container_join([head, bytes(body), self.tail])

    def limit(self, part):
        return LONG_TEXT if self.kind in LONG and part else MAX_TEXT

    def english(self, texts):
        """The strings of an E record from those of a J or T one, as in the official files: the Japanese reading of
        a weapon is replaced by its name, and that of an animal or weapon type is left empty."""
        if self.kind == "weapon":
            return [texts[0], texts[0]]
        if self.kind in ("animal", "weapon type") and len(texts) == 3:
            return [texts[0], "", texts[2]]
        return texts

    def unused(self, part):
        """Parts of a J or T record that English does not have."""
        return part == 1 and self.kind in ("weapon", "animal", "weapon type")

    def touch(self):
        if self.problem and self.raw is not None:
            raise ToolError("This record cannot be edited: %s" % self.problem)
        self.changed = True

    def character(self):
        """Index of the character of a costume or wallpaper."""
        if self.kind == "wallpaper" and 1746 <= self.id < 1746 + 82:
            return self.id - 1746
        c = self.costume()
        return c[0] if c else None

    # costume numbers -----------------------------------------------------
    def costume(self):
        """(character index, costume number from 1) taken from the record id."""
        return costume_of(self.id) if self.kind == "costume" else None


class ControlFile:
    def __init__(self, path):
        self.path = path
        self.letter = letter_of(path)
        self.folder = os.path.dirname(os.path.abspath(path))
        self.records = []
        if os.path.exists(path):
            d = read(path)
            # a new, empty control file is just a zero count
            for raw in container_split(d):
                self.records.append(Record.parse(raw, self.letter))

    def build(self):
        if len(self.records) > MAX_RECORDS:
            raise ToolError("A control file can hold %d records" % MAX_RECORDS)
        return container_join([r.build(self.letter) for r in self.records])

    def save(self):
        data = self.build()
        backup(self.path)
        write(self.path, data)
        self.records = [Record.parse(raw, self.letter) for raw in container_split(data)]

    def file(self, number):
        return data_path(self.folder, number, self.letter)

    def install(self, number, source):
        """Copy a file in as D<number><letter>.bin and return its size."""
        target = self.file(number)
        if os.path.abspath(source) != os.path.abspath(target):
            backup(target)
            try:
                shutil.copyfile(source, target)
            except OSError as e:
                raise ToolError("Cannot copy %s: %s" % (source, e.strerror or e))
        return os.path.getsize(target)


# ------------------------------------------------- numbers that other DLCs use
KNOWN = {}                              # data/known.json: every number of the official DLCs and of the known packs
SEEN = {}                               # what each control file uses, until the file changes


def known():
    """{key: {number, name, official, mine, records {(kind, id): name}, files, places}}. A new DLC keeps away from all
    of them, also from those that this person does not have: whoever installs it may have them. The key is the control
    number, or "number name" for the ones that the person added."""
    if not KNOWN:
        mine = my_known()
        for source in (json.loads(read(os.path.join(APP, "data", "known.json"))), mine):
            for key, e in source.items():
                KNOWN[key] = {
                    "number": e.get("number", key), "name": e["name"], "official": e.get("official", False), "mine": source is mine,
                    "records": {(kind, i): names[k] for kind, (names, ids) in e["records"].items() for i, k in ids},
                    "files": {n for a, b in e["files"] for n in range(a, b + 1)},
                    "places": {n for a, b in e["places"] for n in range(a, b + 1)}}
    return KNOWN


def my_known():
    try:
        data = json.loads(read(MY_DLCS))
        for e in data.values():                 # a damaged file must not stop the program
            e["name"], e["files"], e["places"], [(names, ids) for names, ids in e["records"].values()]
        return data
    except (ToolError, ValueError, KeyError, TypeError, AttributeError):
        return {}


def _ranges(numbers):
    out = []
    for n in sorted(numbers):
        if out and n == out[-1][1] + 1:
            out[-1][1] = n
        else:
            out.append([n, n])
    return out


def known_add(path, name):
    """Reserve the numbers of another DLC: its control file is enough."""
    letter_of(path)
    rows = [r for r in open_source(path).records if r.id is not None and not r.problem]
    if not rows:
        raise ToolError("This DLC is empty")
    number, name = number_of(path), re.sub(r"\s+", " ", name).strip()[:60]
    if not name:
        raise ToolError("Enter the name")
    ids = {(r.kind, r.id) for r in rows}
    if any(ids <= set(e["records"]) for e in known().values()):
        raise ToolError("The numbers of this DLC are in the list already")
    data, key = my_known(), "%s %s" % (number, name)
    records = {}
    for kind, rid in sorted(ids | {k for k in known().get(key, {"records": {}})["records"]}):
        text = next((r.texts[0][0].strip() for r in rows if (r.kind, r.id) == (kind, rid) and r.texts and r.texts[0]), "") \
            or known().get(key, {"records": {}})["records"].get((kind, rid), "")
        names, list_ = records.setdefault(kind, [[], []])
        if text not in names:
            names.append(text)
        list_.append([rid, names.index(text)])
    old = known().get(key, {"files": set(), "places": set()})
    data[key] = {"number": number, "name": name, "records": records,
                 "files": _ranges(old["files"] | {f[0] for r in rows for f in r.files}),
                 "places": _ranges(old["places"] | {music_place(r) for r in rows if music_place(r) is not None})}
    write(MY_DLCS, json.dumps(data, ensure_ascii=False, separators=(",", ":")).encode("utf-8"))
    KNOWN.clear()
    return key


def known_remove(key):
    data = my_known()
    if key not in data:
        raise ToolError("Only the DLCs that you added can be removed")
    del data[key]
    write(MY_DLCS, json.dumps(data, ensure_ascii=False, separators=(",", ":")).encode("utf-8"))
    KNOWN.clear()


def known_label(key):
    e = known()[key]
    return e["number"] + (" (official DLC)" if e["official"] else " (%s)" % e["name"] if e["name"] else "")


def music_place(r):
    """Position in the music list, from 0."""
    return struct.unpack_from("<H", r.tail, len(r.tail) - 4)[0] if r.kind == "music" and len(r.tail) >= 8 else None


def uses(path):
    """[(kind, id, name, files, place in the music list)] of a control file."""
    try:
        s = os.stat(path)
        key = (s.st_mtime_ns, s.st_size)
    except OSError:
        return []
    if SEEN.get(path, (None,))[0] != key:
        try:
            rows = [(r.kind, r.id, r.texts[0][0] if r.texts and r.texts[0] else "", [f[0] for f in r.files], music_place(r))
                    for r in open_source(path).records]
        except ToolError:
            rows = []
        SEEN[path] = (key, rows)
    return SEEN[path][1]


class Used:
    """The numbers that are taken, and by whom: {number: control file}."""
    def __init__(self):
        self.records, self.files, self.places, self.names = {}, {}, {}, {}

    def add(self, label, kind, rid, name, files, place):
        if rid is not None:
            self.records.setdefault((kind, rid), label)
            self.names.setdefault((kind, rid), name)
        for n in files:
            self.files.setdefault(n, label)
        if place is not None:
            self.places.setdefault(place, label)

    def who(self, kind, rid, files=()):
        return self.records.get((kind, rid)) or next((self.files[n] for n in files if n in self.files), None)

    def refuse(self, kind, rid, files=(), place=None):
        who = self.who(kind, rid, files)
        if who:
            raise ToolError("That number is already used by %s. Choose another one." % who)
        if place in self.places:
            raise ToolError("Position %d in the list is already used by %s. Choose another one." % (place + 1, self.places[place]))


def off_folders(folder):
    """Mods that are turned off: their numbers are still theirs."""
    base = os.path.join(os.path.dirname(os.path.abspath(folder)), "DLC Tool mods")
    try:
        return [p for n in sorted(os.listdir(base)) for p in [os.path.join(base, n, "off")] if os.path.isdir(p)]
    except OSError:
        return []


def in_use(folder, letter, cf=None):
    """Everything that a new record has to keep away from: the DLCs of RES, the mods that are off and the known DLCs.
    cf: the control file being edited, whose own numbers do not count."""
    out, own = Used(), number_of(cf.path) if cf else None
    for place in [folder] + off_folders(folder):
        for f in control_files(place):
            if f["letter"] == letter and f["number"] != own:
                for row in uses(f["path"]):
                    out.add(f["name"], *row)
    for key, e in known().items():
        if e["number"] == own and any((r.kind, r.id) in e["records"] for r in cf.records):
            continue                    # it is that very DLC
        label = known_label(key)
        for (kind, rid), name in e["records"].items():
            out.add(label, kind, rid, name, (), None)
        for n in e["files"]:
            out.files.setdefault(n, label)
        for n in e["places"]:
            out.places.setdefault(n, label)
    return out


def known_clashes(cf, here):
    """[(label of the DLC, records)] of the known DLCs that use a number of cf. here: control numbers that are in RES,
    where the real files are compared instead."""
    out, own = [], number_of(cf.path)
    for key, e in known().items():
        same = [r for r in cf.records if r.id is not None and (r.kind, r.id) in e["records"]]
        if same and e["number"] != own and e["number"] not in here:
            out.append((known_label(key), same))
    return out


def number_of(path):
    return re.match(r"\d*", os.path.basename(path)).group()


# ---------------------------------------------------------- new records
def costume_of(rid):
    """(character index, costume number from 1) of a record id."""
    if rid is None or rid < 250:
        return None
    if rid < 2661:
        return (rid - 250) // 16, (rid - 250) % 16 + 9
    return (rid - 2661) // 24, (rid - 2661) % 24 + 25


def costume_numbers(char, number):
    """Id, file numbers and name number that the game expects for a costume."""
    if not 9 <= number <= 48:
        raise ToolError("DLC costumes go from number 9 to 48. The id of costume 49 is the id of "
                        "costume 25 of the next character, so the game cannot tell them apart. "
                        "Use the costume library for more.")
    if number <= 24:
        if char >= 77:
            raise ToolError("The five Xtreme Legends characters can only use costumes 25 to 48")
        rid = 250 + char * 16 + number - 9
        return rid, (rid, rid + 0x4D0, rid + 0x9A0), rid + 0x19F2
    rid = 2661 + char * 24 + number - 25
    k = 0 if char < 77 else 0x50
    return rid, (rid + 0x230A + k, rid + 0x2B0A + k, rid + 0x330A + k), rid + 0x1D11 + k


def add_costume(cf, char, number, name, data, rigb):
    if not name.strip():
        raise ToolError("Enter the costume name")
    rid, (f_data, f_rigb, f_none), name_id = costume_numbers(char, number)
    for r in cf.records:
        if r.id == rid and r.kind == "costume":
            raise ToolError("This file already has costume %d for that character" % number)
    in_use(cf.folder, cf.letter, cf).refuse("costume", rid, (f_data, f_rigb, f_none))
    if os.path.exists(cf.file(f_data)):
        raise ToolError("%s already exists: another DLC uses this costume number"
                        % os.path.basename(cf.file(f_data)))
    encode(name, cf.letter)
    files = [[f_data, cf.install(f_data, data)], [f_rigb, cf.install(f_rigb, rigb)], [f_none, 0]]
    write(cf.file(f_none), b"")
    tail = struct.pack("<6I", 2, 0x14, 0, 0x14, 4, name_id)
    cf.records.append(Record("costume", rid, files, [[name]], tail))


def common_rigb(folder, letter):
    """The RIGB that most DLC costumes of RES use, for a model that comes without its own."""
    n, where = Counter(), {}
    for f in control_files(folder):
        if f["letter"] == letter:
            for kind, _, _, files, _ in uses(f["path"]):
                p = data_path(folder, files[1], letter) if kind == "costume" and len(files) == 3 else None
                if p and os.path.isfile(p) and 0 < os.path.getsize(p) < 1 << 20:
                    d = read(p)
                    if d[:4] == b"BGIR":
                        h = hash(d)
                        n[h] += 1
                        where.setdefault(h, p)
    return where[n.most_common(1)[0][0]] if n else None


def _plain(text):
    return "".join(c for c in unicodedata.normalize("NFKD", text).lower() if c.isalnum())


def scan_costumes(folder, cf, chars, names):
    """Costume models of a folder, each with the character, name and RIGB that its files tell.
    chars: character names. names: {name in any language: character name}."""
    found, rigbs, known_files = [], {}, {}
    who = sorted([(_plain(n), i) for i, n in enumerate(chars)] + [(k, chars.index(v)) for k, v in names.items() if v in chars],
                 key=lambda x: -len(x[0]))
    for here, dirs, files in os.walk(folder):
        dirs[:] = sorted(d for d in dirs if d != "removed") if here[len(folder):].count(os.sep) < 3 else []
        for f in control_files(here):
            tr = None
            for r in open_source(f["path"]).records if not f["name"].lower().endswith(".bak") else []:
                if r.costume() and len(r.files) == 3 and not r.problem:
                    text = r.texts[0][0] if r.texts and r.texts[0] else ""
                    if text and cf.letter == "E" and f["letter"] != "E":
                        tr = tr or Translator(learn(cf.folder))
                        text = tr.translate(text)[0]
                    known_files[data_path(here, r.files[0][0], f["letter"]).lower()] = (*r.costume(), text, data_path(here, r.files[1][0], f["letter"]))
        for n in sorted(files):
            p = os.path.join(here, n)
            if not n.lower().endswith((".data", ".bin", ".rigb", ".g1m", ".dat")) or re.fullmatch(r"(3\d+|\d{6})[TJE]\.bin", n, re.I):
                continue
            size = os.path.getsize(p)
            with open(p, "rb") as fp:
                head = fp.read(4)
            if head == b"BGIR":
                rigbs.setdefault(here, []).append(p)
            elif 20000 < size < 200 << 20:
                try:
                    d = unpacked(read(p))
                except (ToolError, ValueError, struct.error):
                    continue
                if b"_M1G" in d[:4096]:
                    found.append(p)
            if len(found) > 400:
                raise ToolError("That folder has too many models. Choose a smaller one.")
    out, seen, listed = [], set(), {os.path.dirname(k) for k in known_files}
    own = {costume_numbers(c, n)[1][0]: (c, n) for c in range(82) for n in range(25 if c >= 77 else 9, 49)}
    for p in sorted(found, key=lambda p: (p[-5].upper() != cf.letter, p)):
        here, name = os.path.split(p)
        m = re.fullmatch(r"D(\d{5})([TJE])\.bin", name, re.I)
        info = known_files.get(p.lower())
        if m:
            if not info and here.lower() in listed or (here, m.group(1)) in seen:
                continue                        # a weapon, a wallpaper, or the same costume in another language
            seen.add((here, m.group(1)))
        char, number, text, rigb = info or (None, None, "", None)
        if not info and m and int(m.group(1)) in own:
            char, number = own[int(m.group(1))]
            rigb = data_path(here, costume_numbers(char, number)[1][1], m.group(2))
        stem = os.path.splitext(name)[0]
        if char is None:
            for text_ in (stem, os.path.basename(here)):
                hit = next(((k, i) for k, i in who if k and k in (_plain(text_) if k.isascii() else text_)), None)
                if hit:
                    char = hit[1]
                    if not text:
                        text = re.sub(re.escape(chars[char]).replace("\\ ", r"[\W_]*") + "|" + re.escape(hit[0]), "", re.sub(r"_+", " ", text_), flags=re.I)
                    break
        text = re.sub(r"\s+", " ", re.sub(r"_+", " ", text or ("" if m else stem))).strip(" -_.")
        if cf.letter == "E" and any(is_cjk(c) for c in text):
            text = Translator(learn(cf.folder)).translate(text)[0]
        try:
            encode(text, cf.letter)
        except ToolError:                       # letters that the file cannot hold, or a name too long
            text = ""
        if not rigb or not os.path.isfile(rigb):
            near = rigbs.get(here, [])
            key = _plain(stem)
            rigb = next((q for q in near if _plain(re.sub("rigb", "", os.path.splitext(os.path.basename(q))[0], flags=re.I)) == key), None)
            if not rigb and len(near) == 1 and sum(os.path.dirname(q) == here for q in found) == 1:
                rigb = near[0]
        out.append({"data": p, "file": os.path.relpath(p, folder), "rigb": rigb, "char": char, "number": number, "name": text or "Costume"})
    return out


def add_costumes(cf, items):
    """Several at once: all of them or none."""
    seen = set()
    for x in items:
        if (x["char"], x["number"]) in seen:
            raise ToolError("Two costumes have the same character and number")
        seen.add((x["char"], x["number"]))
        for p in (x["data"], x["rigb"]):
            if not os.path.isfile(p):
                raise ToolError("Cannot open %s" % p)
    if not items:
        raise ToolError("Choose at least one costume")
    if len(cf.records) + len(items) > MAX_RECORDS:
        raise ToolError("A control file can hold %d records" % MAX_RECORDS)
    for x in items:
        add_costume(cf, x["char"], x["number"], x["name"], x["data"], x["rigb"])
    return {"added": len(items)}


def free_number(char, number, taken):
    """The nearest free costume number: first in the same half (9 to 24, 25 to 48), then in the other."""
    low = [n for n in range(9, 25)] if char < 77 else []
    high = list(range(25, 49))
    for group in (low, high) if number < 25 else (high, low):
        for n in sorted(group, key=lambda n: (abs(n - number), n)):
            if (char, n) not in taken:
                return n
    return None


def taken_numbers(folder, letter, skip=()):
    """(character, number) of every costume in RES, and of the D files that no control file names."""
    s = slots(folder, letter, skip)
    return {(x["char"], x["number"]) for x in s["used"] + s["loose"]}


def reserved_numbers(folder, letter, cf=None):
    """(character, number) of the costumes that a new one has to keep away from."""
    return {costume_of(rid) for kind, rid in in_use(folder, letter, cf).records if kind == "costume"}


def renumber(r, char, number):
    """Give a costume record another character and number. Returns [(old file, new file)]."""
    if not r.costume() or len(r.files) != 3 or len(r.tail) != 0x18:
        raise ToolError("Only costumes can change their number")
    r.touch()
    rid, files, name_id = costume_numbers(char, number)
    pairs = [(old[0], new) for old, new in zip(r.files, files)]
    r.id, r.tail = rid, r.tail[:20] + struct.pack("<I", name_id)
    for f, new in zip(r.files, files):
        f[0] = new
    return pairs


def move_costume(cf, n, char, number):
    """Move a costume of this DLC to a free number, with its files."""
    r = cf.records[n]
    if r.costume() == (char, number):
        raise ToolError("The costume has that number already")
    if not 0 <= char < 82:
        raise ToolError("Choose a character")
    new_id = costume_numbers(char, number)[0]
    if any(x.kind == "costume" and x.id == new_id for x in cf.records):
        raise ToolError("This file already has costume %d for that character" % number)
    in_use(cf.folder, cf.letter, cf).refuse("costume", new_id, costume_numbers(char, number)[1])
    others = {f[0] for x in cf.records if x is not r for f in x.files}
    shared = False
    for f in control_files(cf.folder):
        if f["letter"] == cf.letter and os.path.abspath(f["path"]) != os.path.abspath(cf.path):
            try:
                more = {x[0] for y in open_source(f["path"]).records for x in y.files}
            except ToolError:
                continue
            shared = shared or r.files[0][0] in more
            others |= more
    for number_ in costume_numbers(char, number)[1]:
        if os.path.exists(cf.file(number_)) or number_ in others:
            raise ToolError("%s already exists: another DLC uses this costume number" % os.path.basename(cf.file(number_)))
    if not os.path.isfile(cf.file(r.files[0][0])):
        raise ToolError("The data file of this costume is missing")
    pairs = renumber(r, char, number)
    made, gone = [], []
    try:
        for old, new in pairs:
            a, b = cf.file(old), cf.file(new)
            if os.path.isfile(a):
                shutil.copyfile(a, b)
                made.append(b)
                if old not in others:
                    gone.append(a)
    except OSError as e:
        for p in made:
            os.remove(p)
        raise ToolError("Cannot copy %s: %s" % (a, e.strerror or e))
    return {"made": made, "gone": gone, "shared": shared}


# weapons and animals. The rules come from the 237 official weapons and 9 animals: every number that
# depends on the id was found by comparing them. The other values are copied from the one to start from.
WEAPON_IDS = range(5220, 5228)          # official ones end at 5219, and the list of the game has 1160 places (number + 4068)
WEAPON_MODELS = 20440                   # model file of the first one; official ones end at 20429
ANIMAL_IDS = range(1482, 1496)          # places 20 to 33 of the list of the game; official ones use 24 to 31
CLAIM_WEAPON, CLAIM_ANIMAL = 0xF3, 0x67         # 1: it can be claimed in the shop. 0: only won in a battle of its DLC


def like_files(kind, rid):
    return (WEAPON_MODELS + rid - WEAPON_IDS[0], rid + 16382) if kind == "weapon" else (rid + 2464, rid + 2494)


def can_copy(r):
    """Weapons with one model only: the others keep more file numbers inside."""
    return not r.problem and (r.kind == "animal" and r.id in ANIMAL_IDS and len(r.files) == 2
                              or r.kind == "weapon" and len(r.tail) == 0x174 and len(r.files) == 2)


def free_like(folder, letter):
    used = in_use(folder, letter)
    try:
        names = {n.upper() for n in os.listdir(folder)}
    except OSError:
        names = set()
    return {k: [n for n in (WEAPON_IDS if k == "weapon" else ANIMAL_IDS) if not used.who(k, n, like_files(k, n))
                and not any(os.path.basename(data_path(folder, x, letter)).upper() in names for x in like_files(k, n))] for k in ("weapon", "animal")}


def like_tail(old, rid, files):
    """The values of a weapon or animal, for another id."""
    tail = bytearray(old.tail)

    def put(kind, at, was, new):
        if struct.unpack_from(kind, tail, at)[0] != was:
            raise ToolError("That one has values this tool does not know. Start from another one.")
        struct.pack_into(kind, tail, at, new)
    if old.kind == "weapon":
        put("<H", 0xD8, old.id - (4068 if old.id > 5000 else 1370), rid - 4068)
        tail[CLAIM_WEAPON] = 1
        put("<I", len(tail) - 4, old.files[0][0] - (8231 if old.id > 5000 else -4148), files[0] - 8231)
    else:
        put("<H", 0x46, old.id - 432, rid - 432)
        put("<H", 0x5E, old.id - 1462, rid - 1462)
        tail[CLAIM_ANIMAL] = 1
        for at in range(0x86, 0xA6, 2):
            put("<H", at, old.id + 6642, rid + 6642)
    return bytes(tail)


def add_like(cf, source, n, rid, name, text="", model="", icon=""):
    """A new weapon or animal with the values of record n of another control file (or this one)."""
    src = open_source(source)
    if not 0 <= n < len(src.records) or not can_copy(src.records[n]):
        raise ToolError("Choose a weapon or an animal to start from")
    old = src.records[n]
    if not name.strip():
        raise ToolError("Enter the name")
    ids = WEAPON_IDS if old.kind == "weapon" else ANIMAL_IDS
    if rid not in ids:
        raise ToolError("That number is not valid. They go from %d to %d" % (ids[0], ids[-1]))
    files = like_files(old.kind, rid)
    if any(r.id == rid and r.kind == old.kind for r in cf.records) or any(os.path.exists(cf.file(x)) for x in files):
        raise ToolError("That number is in use by another DLC")
    in_use(cf.folder, cf.letter, cf).refuse(old.kind, rid, files)
    if old.kind == "weapon":
        texts = [name, name if cf.letter == "E" else text]
    else:
        texts = [name, "", text]
    new = Record(old.kind, rid, [[x, 0] for x in files], [texts], like_tail(old, rid, files))
    for k, s in enumerate(texts):
        encode(s, cf.letter, new.limit(k))
    parts = []
    for own, (number, _) in zip((model, icon), old.files):
        p = own or data_path(src.folder, number, letter_of(source))
        if not os.path.isfile(p):
            p = next((q for q in (data_path(src.folder, number, x) for x in LANGS) if os.path.isfile(q)), p)
        if not os.path.isfile(p):
            raise ToolError("%s is missing next to %s" % (os.path.basename(p), os.path.basename(source)))
        parts.append(p)
    new.files = [[x, cf.install(x, p)] for x, p in zip(files, parts)]
    cf.records.append(new)


def templates(folder, extra=""):
    """Weapons and animals of the control files of RES, or of one other file, to start from."""
    out, seen = [], set()
    paths = [extra] if extra else [f["path"] for f in sorted(control_files(folder), key=lambda f: "EJT".index(f["letter"]))]
    for p in paths:
        try:
            cf = open_source(p)
        except ToolError:
            if extra:
                raise
            continue
        for n, r in enumerate(cf.records):
            if can_copy(r) and (r.kind, r.id) not in seen:
                seen.add((r.kind, r.id))
                out.append({"path": p, "control": os.path.basename(p), "n": n, "kind": r.kind,
                            "name": r.texts[0][0] if r.texts and r.texts[0] else ""})
    return out


MUSIC_FIRST = 100                       # the DLC music starts at this position, after that of the game


def music_ids(number, empires=False):
    """Is the file number valid, record id, first value of its row, places in the list."""
    if empires:
        ok, rid, start, top = 0x9ED2 <= number < 0x9F62, number - 0x8651, number + 0x63EA, 850
    elif number < 250:
        ok, rid, start, top = number > 0, number, number + 0x96, 600
    else:
        ok, rid, start, top = 0x4EF2 < number < 0x4F89, number - 0x4524, number + 0xB2CF, 600
    return ok, rid, start & 0xFFFF, top


def free_music(cf, empires=False):
    """File numbers and positions of the list that no DLC uses, and the ones to propose."""
    used, top = in_use(cf.folder, cf.letter, cf), music_ids(40658 if empires else 1, empires)[3]
    mine = {r.id for r in cf.records if r.kind == "music"}
    places = {music_place(r) for r in cf.records if r.kind == "music"} | set(used.places)
    numbers = [n for n in ([*range(40658, 40802)] if empires else [*range(20211, 20361), *range(1, 250)])
               if music_ids(n, empires)[1] not in mine and not used.who("music", music_ids(n, empires)[1], (n,))
               and not os.path.exists(cf.file(n))]
    free = [p + 1 for p in range(top) if p not in places]
    return {"numbers": numbers, "orders": free, "best": next((p for p in free if p > MUSIC_FIRST), None)}


def add_music(cf, number, order, name, name2, data, category=0, empires=False):
    if not name.strip():
        raise ToolError("Enter the music name")
    ok, rid, start, top = music_ids(number, empires)
    if not ok:
        raise ToolError("That music file number is not valid. Use %s"
                        % ("40658 to 40801" if empires else "1 to 249, or 20211 to 20360"))
    if not 1 <= order <= top:
        raise ToolError("The list position goes from 1 to %d" % top)
    if any(r.id == rid and r.kind == "music" for r in cf.records) or os.path.exists(cf.file(number)):
        raise ToolError("Music number %05d is already used" % number)
    if any(music_place(r) == order - 1 for r in cf.records):
        raise ToolError("Position %d in the list is already used by %s. Choose another one." % (order, os.path.basename(cf.path)))
    in_use(cf.folder, cf.letter, cf).refuse("music", rid, (number,), order - 1)
    encode(name, cf.letter), encode(name2, cf.letter)
    row = struct.pack("<3H2B", start, 0xFFFF, order - 1, 1, category)
    table = XL_MAGIC + struct.pack("<4HI", 0x1B, 4, 1, 7, 0x14) + b"\x02\x02\x02\x06" + row
    tail = struct.pack("<3I", 1, 12, 0x1B) + table
    size = cf.install(number, data)
    cf.records.append(Record("music", rid, [[number, size]], [[name, name2 or name]], tail))


def g1t(head, pixels):
    """A texture file of equal pictures. head: the 20 bytes that go before each one."""
    n = len(pixels)
    body = b"".join(head + p for p in pixels)
    offs = [4 * n + i * (len(head) + len(pixels[0])) for i in range(n)]
    table = 0x1C + 4 * n
    return b"GT1G0600" + struct.pack("<5I", table + 4 * n + len(body), table, n, 0, 0) + bytes(4 * n) \
        + struct.pack("<%dI" % n, *offs) + body


WALL_TILE, WALL_TILES = 256 * 256 // 2, 15      # 5 x 3 tiles, DXT1
WALL_ICON = 512 * 256                           # DXT5
WALL_CHARS = 77                                 # the numbers of the five Xtreme Legends characters are not known


def add_wallpaper(cf, char, tiles, icon):
    """tiles: the 15 DXT1 pictures of 256x256 one after another. icon: one DXT5 picture of 512x256."""
    if not 0 <= char < WALL_CHARS:
        raise ToolError("Wallpapers can be added for the first 77 characters, not for the five of Xtreme Legends")
    if len(tiles) != WALL_TILE * WALL_TILES or len(icon) != WALL_ICON:
        raise ToolError("The wallpaper picture has the wrong size")
    rid = 1746 + char
    files = [(rid + 0x151E, g1t(bytes.fromhex("10068800111121100c0000000000000000000001"),
                                [tiles[i:i + WALL_TILE] for i in range(0, len(tiles), WALL_TILE)])),
             (rid + 0x166F, g1t(bytes.fromhex("10088900001021100c0000000000000000000001"), [icon]))]
    if any(r.id == rid and r.kind == "wallpaper" for r in cf.records):
        raise ToolError("This file already has a wallpaper for that character")
    in_use(cf.folder, cf.letter, cf).refuse("wallpaper", rid, [n for n, _ in files])
    for number, _ in files:
        if os.path.exists(cf.file(number)):
            raise ToolError("%s already exists: another DLC has a wallpaper for that character" % os.path.basename(cf.file(number)))
    table = XL_MAGIC + struct.pack("<4HI", 0x22, 5, 1, 10, 0x18) + b"\x02" * 5 + b"\xff" * 3 \
        + struct.pack("<5H", char, 3, 5, 1, 0xFFFF) + bytes(2)
    head = struct.pack("<2I", rid, 2) + b"".join(struct.pack("<2I", n, len(d)) for n, d in files)
    raw = container_join([head, struct.pack("<I", 5) + struct.pack("<2I", 0x2C, 0) * 5, struct.pack("<3I", 1, 12, 0x22) + table])
    record = Record.parse(raw, cf.letter)
    if record.kind != "wallpaper" or record.problem:
        raise ToolError("The wallpaper record could not be made")
    for number, d in files:
        write(cf.file(number), d)
    cf.records.append(record)


INFO = "dlc_info.json"                  # who made a DLC and what it is, next to its RES folder


def clean_info(info):
    """Only short, plain texts: the file can come from anyone."""
    out = {}
    for k, most in (("name", 80), ("author", 60), ("description", 1000)):
        v = info.get(k) if isinstance(info, dict) else None
        if isinstance(v, str) and v.strip():
            out[k] = "".join(c for c in v if c == "\n" or c.isprintable()).strip()[:most]
    return out


def read_info(folder):
    """What the author wrote about a mod, or {}."""
    for d in (folder, os.path.dirname(os.path.abspath(folder))):
        p = os.path.join(d, INFO)
        if os.path.isfile(p) and os.path.getsize(p) < 100000:
            try:
                return clean_info(json.loads(read(p).decode("utf-8-sig")))
            except (ToolError, ValueError):
                return {}
    return {}


def pack_zip(cf, output, info=None):
    """A ZIP with a RES folder: the control file and its data files, ready to share or to install."""
    names, lost = [os.path.basename(cf.path)], []
    for r in cf.records:
        for i, (number, size) in enumerate(r.files):
            p = cf.file(number)
            if os.path.isfile(p):
                names.append(os.path.basename(p))
            elif size or not i:
                lost.append(os.path.basename(p))
    names = list(dict.fromkeys(names))
    if lost:
        raise ToolError("Missing data files: %d. The first is %s. Without them the DLC does not work for anyone else."
                        % (len(lost), lost[0]))
    if not cf.records:
        raise ToolError("This DLC is empty")
    total = sum(os.path.getsize(os.path.join(cf.folder, n)) for n in names)
    if shutil.disk_usage(os.path.dirname(os.path.abspath(output))).free < total:
        raise ToolError("There is not enough space on the disk")
    tmp = output + ".tmp"
    try:
        with zipfile.ZipFile(tmp, "w", zipfile.ZIP_DEFLATED, compresslevel=5) as z:
            for n in names:
                z.write(os.path.join(cf.folder, n), "RES/" + n)
            info = clean_info(info or {})
            if info:
                z.writestr(INFO, json.dumps(info, ensure_ascii=False, indent=1))
        os.replace(tmp, output)
    except OSError as e:
        if os.path.exists(tmp):
            os.remove(tmp)
        raise ToolError("Cannot write %s: %s" % (output, e.strerror or e))
    return {"files": len(names), "size": os.path.getsize(output)}


# ------------------------------------------------------ files of the RES folder
def control_files(folder):
    """Every DLC control file in the folder."""
    out = []
    for n in sorted(os.listdir(folder)):
        m = re.fullmatch(r"(3\d+|\d{6})([TJE])\.bin", n, re.I)
        if m:
            out.append({"name": n, "path": os.path.join(folder, n), "number": m.group(1), "letter": m.group(2).upper()})
    return out


def check_id(folder, number, prefix):
    """Can a new control file use this id? Says which file has it already."""
    number = str(number).strip()
    if not re.fullmatch(r"\d{6}", number):
        return {"ok": False, "text": "Write 6 digits, for example %s." % (prefix + "870"[:6 - len(prefix)].ljust(6 - len(prefix), "0"))}
    same = [f["name"] for f in control_files(folder) if f["number"] == number]
    if same:
        return {"ok": False, "used": same, "text": "%s is in use by %s. Choose another ID." % (number, ", ".join(same))}
    if any(f["number"] == number for p in off_folders(folder) for f in control_files(p)):
        return {"ok": False, "text": "%s is in use by a mod that is off. Choose another ID." % number}
    key = next((k for k, e in known().items() if e["number"] == number), None)
    if key:
        return {"ok": False, "text": "%s is the ID of a known DLC, although it is not in your RES: %s. Choose another ID." % (number, known_label(key))}
    if not number.startswith((prefix, "316")):
        return {"ok": True, "warn": True, "text": "%s is free, but all known DLC files of this game start with %s. "
                "The game may ignore it." % (number, prefix)}
    return {"ok": True, "text": "%s is free." % number}


def free_id(folder, first):
    used = {f["number"] for p in [folder] + off_folders(folder) for f in control_files(p)} | {e["number"] for e in known().values()}
    while str(first) in used:
        first += 1
    return str(first)


def slots(folder, letter, skip=()):
    """DLC costumes of every control file of one language, to see which numbers are free."""
    used, errors = [], []
    for f in control_files(folder):
        if f["letter"] != letter or f["name"].upper() in skip:
            continue
        try:
            cf = open_source(f["path"])
        except ToolError as e:
            errors.append("%s: %s" % (f["name"], e))
            continue
        for n, r in enumerate(cf.records):
            c = r.costume()
            if c:
                name = r.texts[0][0] if r.texts and r.texts[0] else ""
                p = data_path(folder, r.files[0][0], letter) if r.files else ""
                used.append({"char": c[0], "number": c[1], "name": name, "control": f["name"], "path": f["path"],
                             "record": n, "data": p if os.path.isfile(p) else None})
    names = {}
    for u in used:
        if u["name"].strip():
            names.setdefault(u["number"], Counter())[u["name"]] += 1
    taken = {(u["char"], u["number"]) for u in used}
    loose = []                          # D files that no control file names: the number is not really free
    for char in range(82):
        for number in range(25 if char >= 77 else 9, 49):
            if (char, number) not in taken:
                p = data_path(folder, costume_numbers(char, number)[1][0], letter)
                if os.path.exists(p):
                    loose.append({"char": char, "number": number, "file": os.path.basename(p)})
    taken |= {(x["char"], x["number"]) for x in loose}
    others, kept = in_use(folder, letter), []        # costumes of DLCs that are not in RES now: a new one must not take their number
    for (kind, rid), who in others.records.items():
        c = costume_of(rid) if kind == "costume" else None
        if c and c not in taken and c[0] < 82:
            kept.append({"char": c[0], "number": c[1], "name": others.names[kind, rid], "control": who, "id": number_of(who)})
    return {"letter": letter, "used": used, "loose": loose, "kept": kept, "errors": errors,
            "names": {k: v.most_common(1)[0][0] for k, v in names.items()}}


def costume_names(folder):
    """[(data file, English name)] of every DLC costume in a folder, read from its control files."""
    tr, out, seen = Translator(learn(folder)), [], set()
    for f in sorted(control_files(folder), key=lambda f: "EJT".index(f["letter"])):
        try:
            cf = open_source(f["path"])
        except ToolError:
            continue
        for r in cf.records:
            if not r.costume() or not r.files or not r.texts or not r.texts[0] or not r.texts[0][0].strip():
                continue
            name = tr.translate(r.texts[0][0])[0]
            for letter in dict.fromkeys(f["letter"] + "EJT"):   # a renamed file may still use other letters
                p = data_path(folder, r.files[0][0], letter)
                if p not in seen and os.path.isfile(p):
                    seen.add(p)
                    out.append((p, name))
    return out


# ------------------------------------------------------------------- check
def check(path):
    """List what is wrong with a control file. Each item: level, record, text."""
    out = []

    def say(level, n, text):
        out.append({"level": level, "record": n, "text": text})

    letter = letter_of(path)
    try:
        cf = ControlFile(path)
    except ToolError as e:
        return [{"level": "crash", "record": None, "text": "The file is not a control file: %s" % e}]
    want = LANGS[letter]["texts"]
    seen, wrong_layout, foreign, missing, sizes = {}, [], [], [], []
    for n, r in enumerate(cf.records):
        if r.problem and not r.kind.startswith("unknown"):      # other kinds are kept as they are: nothing is wrong
            say("crash", n, r.problem + ".")
        if r.kind in MULTI and not r.problem:
            if r.layout != want:
                wrong_layout.append(n)
            elif letter == "E" and _looks_japanese([s for t in r.raw_texts() for s in t]):
                foreign.append(n)
        elif r.texts and letter == "E" and not r.problem \
                and _looks_japanese([s for t in r.raw_texts() for s in t]):
            foreign.append(n)
        if r.texts and not r.problem:
            longest = max((s for t in r.raw_texts() for k, s in enumerate(t) if r.limit(k) == MAX_TEXT), key=len, default=b"")
            if len(longest) > MAX_TEXT:
                say("crash", n, "A name takes %d bytes and the limit is %d. Shorten it with Names." % (len(longest), MAX_TEXT))
            if r.kind in MULTI and any(not "".join(t[:2]).strip() for t in r.texts if t):
                say("warning", n, "The name is empty, so the game shows no label.")
        if r.id is not None and not r.kind.startswith("unknown"):
            if (r.kind, r.id) in seen:
                say("crash", n, "Same id (%d) as record %d." % (r.id, seen[r.kind, r.id] + 1))
            seen[r.kind, r.id] = n
        c = r.costume()
        if c and c[0] > 81:
            say("warning", n, "The id points to character %d, which does not exist." % (c[0] + 1))
        for number, size in r.files:
            p = cf.file(number)
            if not os.path.isfile(p):
                if size or number == r.files[0][0]:         # the empty third file of a costume is optional
                    missing.append((n, number, p))
            elif os.path.getsize(p) != size and number == r.files[0][0]:
                sizes.append((n, os.path.basename(p), size, os.path.getsize(p)))
    if wrong_layout:
        say("crash", wrong_layout[0], "%d of %d records hold %s, but a file ending in %s needs %s. This happens "
            "when a file is renamed instead of converted. The old DLC tool reads the text as if it were positions "
            "and closes without a message, and the game can fail the same way." % (
                len(wrong_layout), len(cf.records),
                "one text" if want == 3 else "three texts", letter,
                "three (English, French, German)" if want == 3 else "one"))
    wrong = [n + 1 for n, r in enumerate(cf.records) if not r.sizes_ok]
    if wrong:
        say("warning", None, "%d records state a wrong text size (%s). The old DLC tool leaves them like that after "
            "editing a name. Correct sizes repairs them." % (len(wrong), ", ".join(map(str, wrong[:15]))))
    if foreign:
        say("crash", foreign[0], "%d records still have Japanese or Chinese text in an English file. "
            "It must be translated." % len(foreign))
    if missing:
        other = sorted({x for x in LANGS if x != letter
                        for _, num, _ in missing if os.path.isfile(data_path(cf.folder, num, x))})
        say("crash", missing[0][0], "Missing data files: %d. The first is %s.%s" % (
            len(missing), os.path.basename(missing[0][2]),
            " They exist with the letter %s: the D files must be copied too." % "/".join(other) if other else ""))
    if sizes:
        n, name, stated, real = sizes[0]
        say("warning", None, "The control file states another size for %d data files. First: %s is %d bytes, "
            "stated as %d. Correct sizes updates them." % (len(sizes), name, real, stated))
    return out


def drop_missing(cf):
    """Take out the records whose data files are not in the folder."""
    keep = [r for r in cf.records if all(os.path.isfile(cf.file(n)) or not size and n != r.files[0][0] for n, size in r.files)]
    gone = len(cf.records) - len(keep)
    cf.records = keep
    return gone


def merge(cf, path):
    """Bring the records of another control file that this one lacks, with their data files. What has a number of
    another DLC gets a free one, so nothing is repeated or replaced: costumes and music. The rest stays out."""
    src = open_source(path)
    have = {(r.kind, r.id) for r in cf.records}
    new = [r for r in src.records if (r.kind, r.id) not in have and not r.problem]
    if src.letter_text != cf.letter:
        raise ToolError("Convert that file to %s first" % LANGS[cf.letter]["name"])
    used = in_use(cf.folder, cf.letter, cf)
    places = {music_place(r) for r in cf.records} | set(used.places)
    costumes = {r.costume() for r in cf.records + new} | taken_numbers(cf.folder, cf.letter) | \
        {costume_of(rid) for kind, rid in used.records if kind == "costume"}
    done, copies, moved, out = [], [], 0, []
    for r in new:
        old = [f[0] for f in r.files]
        busy = used.who(r.kind, r.id, old) or next((os.path.basename(cf.file(n)) for n in old if _other(cf, src, n)), None)
        if busy and r.costume():
            char, number = r.costume()
            number = free_number(char, number, costumes)
            if number is None:
                out.append(busy)
                continue
            renumber(r, char, number)
            costumes.add((char, number))
            moved += 1
        elif r.kind == "music" and (busy or music_place(r) in places):
            empires = old[0] >= 40658
            free = free_music(cf, empires)
            taken = {f[0] for x in done for f in x.files}
            number = old[0] if not busy else next((n for n in free["numbers"] if n not in taken), None)
            place = next((p - 1 for p in free["orders"] if p > MUSIC_FIRST and p - 1 not in places), None)
            if number is None or place is None:
                out.append(busy or used.places.get(music_place(r), ""))
                continue
            r.touch()
            _, r.id, start, _ = music_ids(number, empires)
            r.files[0][0] = number
            r.tail = r.tail[:-8] + struct.pack("<3H", start, 0xFFFF, place) + r.tail[-2:]
            moved += 1
        elif busy:
            out.append(busy)
            continue
        if r.kind == "music":
            places.add(music_place(r))
        for was, (number, size) in zip(old, r.files):
            here, there = cf.file(number), data_path(src.folder, was, src.letter)
            if os.path.exists(here):
                continue                # the same file: checked above
            if os.path.isfile(there):
                copies.append((there, here))
            elif size:
                raise ToolError("%s is missing next to %s" % (os.path.basename(there), os.path.basename(path)))
        done.append(r)
    if len(cf.records) + len(done) > MAX_RECORDS:
        raise ToolError("A control file can hold %d records" % MAX_RECORDS)
    for a, b in copies:
        shutil.copyfile(a, b)
    cf.records += done
    return {"added": len(done), "copied": len(copies), "same": len(src.records) - len(new), "moved": moved,
            "out": len(out), "by": ", ".join(sorted(set(out))[:4])}


def _other(cf, src, number):
    """Is there a file with this number in RES that is not the one to bring?"""
    here, there = cf.file(number), data_path(src.folder, number, src.letter)
    return os.path.exists(here) and not (os.path.isfile(there) and filecmp.cmp(here, there, False))


def fix_sizes(cf):
    n = 0
    for r in cf.records:
        if r.problem:
            continue
        if not r.sizes_ok:
            r.changed = True
            n += 1
        for f in r.files[:1]:
            p = cf.file(f[0])
            if os.path.isfile(p) and os.path.getsize(p) != f[1]:
                f[1] = os.path.getsize(p)
                r.changed = True
                n += 1
    return n


def _looks_japanese(raws):
    """Raw bytes that only make sense as Shift-JIS or Big5."""
    for raw in raws:
        if not any(b >= 0x80 for b in raw):
            continue
        # French and German: accented letters, one at a time, among plain ones
        if not re.search(rb"[\x80-\xa0\xa2-\xa6\xac\xad\xb1-\xb6\xb8\xb9]|[\xc0-\xff]{2}", raw) and sum(b >= 0x80 for b in raw) * 2 < len(raw):
            continue
        for codec in ("cp932", "cp950"):
            try:
                s = raw.decode(codec)
            except UnicodeDecodeError:
                continue
            wide = sum("\u3040" <= c <= "\u30ff" or "\u4e00" <= c <= "\u9fff" for c in s)
            if wide >= 2 or (wide and wide * 2 >= len(s)):
                return True
    return False


# ------------------------------------------------------------- translation
GLOSSARY = os.path.join(HOME, "glossary.json")               # the user's own, if there is one
if not os.path.isfile(GLOSSARY):
    GLOSSARY = os.path.join(APP, "dlctool", "glossary.json")
KANA = dict(zip("アイウエオカキクケコサシスセソタチツテトナニヌネノハヒフヘホマミムメモヤユヨラリルレロワヲンガギグゲゴザジズゼゾダヂヅデドバビブベボパピプペポヴァィゥェォ",
                "a i u e o ka ki ku ke ko sa shi su se so ta chi tsu te to na ni nu ne no ha hi fu he ho ma mi mu me mo "
                "ya yu yo ra ri ru re ro wa o n ga gi gu ge go za ji zu ze zo da ji zu de do ba bi bu be bo pa pi pu pe po "
                "vu a i u e o".split()))
SMALL = {"ャ": "a", "ュ": "u", "ョ": "o"}


def romaji(s):
    out = ""
    i = 0
    s = "".join(chr(ord(c) + 0x60) if "\u3041" <= c <= "\u3096" else c for c in s)
    while i < len(s):
        c = s[i]
        if c == "ッ" and i + 1 < len(s) and s[i + 1] in KANA:
            out += KANA[s[i + 1]][0]
        elif c == "ー":
            pass
        elif c in SMALL:
            if out.endswith(("shi", "chi", "ji")):
                out = out[:-1] + SMALL[c]
            elif out.endswith("i"):
                out = out[:-1] + "y" + SMALL[c]
            else:
                out += "y" + SMALL[c]
        else:
            out += KANA.get(c, c)
        i += 1
    return out[:1].upper() + out[1:]


def is_cjk(c):
    return "\u3040" <= c <= "\u30ff" or "\u3400" <= c <= "\u9fff" or c in "々〆ヶ"


class Translator:
    def __init__(self, memory=None):
        with open(GLOSSARY, encoding="utf-8") as f:
            g = json.load(f)
        self.terms = {unicodedata.normalize("NFKC", k): v for part in ("characters", "terms") for k, v in g[part].items()}
        self.longest = max(map(len, self.terms))
        self.memory = {**g["official"], **(memory or {})}       # the names of the official DLCs, then those of this folder

    def _term_at(self, s, i):
        return any(s[i:i + n] in self.terms for n in range(2, self.longest + 1))

    def translate(self, text):
        """Return (translation, status): paired, glossary, partial or same."""
        if not any(is_cjk(c) for c in text):
            return latin(text), "same"
        if text in self.memory:
            return self.memory[text], "paired"
        s = unicodedata.normalize("NFKC", text)
        # Japanese numbering is one behind: 真・三國無双7 is Dynasty Warriors 8
        s = re.sub(r"真[・·]?\s*三[國国]無[双雙]\s*(\d)", lambda m: "Dynasty Warriors %d " % (int(m.group(1)) + 1), s)
        words, status, i, run = [], "glossary", 0, ""

        def flush():
            nonlocal run, status
            if run:
                if all("\u3040" <= c <= "\u30ff" for c in run):
                    words.append(romaji(run))
                else:
                    words.append(run)
                status = "partial"
                run = ""
        while i < len(s):
            for n in range(min(self.longest, len(s) - i), 0, -1):
                if s[i:i + n] in self.terms and (n > 1 or s[i] == "の" or not (
                        i and is_cjk(s[i - 1]) and words and words[-1][:1] == "\0" or run
                        or i + 1 < len(s) and is_cjk(s[i + 1]) and not self._term_at(s, i + 1))):
                    flush()
                    words.append(self.terms[s[i:i + n]])
                    i += n
                    break
            else:
                if is_cjk(s[i]):
                    run += s[i]
                else:
                    flush()
                    words.append("\0" + s[i])       # keep as is, no extra spaces
                i += 1
        flush()
        out = ""
        after_term = False
        for w in words:
            if w[:1] == "\0":
                out += (" " if after_term and w[1].isalnum() else "") + PUNCT.get(w[1], w[1])
            elif w:
                out += (" " if out and out[-1] not in " (\"'[" else "") + w
            after_term = w[:1] != "\0"
        out = re.sub(r"\s+", " ", out).replace(" )", ")").strip()
        return out, status


def learn(folder):
    """Translations taken from J or T and E files of the folder that share record ids."""
    memory = {}
    if not folder or not os.path.isdir(folder):
        return memory
    english = {}
    names = [n for n in os.listdir(folder) if re.fullmatch(r"\d+[TJE]\.bin", n, re.I) and n[0] == "3"]
    files = {}
    for n in names:
        try:
            files[n.upper()] = ControlFile(os.path.join(folder, n))
        except ToolError:
            continue
    for cf in files.values():
        if cf.letter == "E":
            for r in cf.records:
                if r.layout == 3 and r.texts and not any(is_cjk(c) for c in "".join(r.texts[0])):
                    if not _looks_japanese([s for t in r.raw_texts() for s in t]):
                        english[r.kind, r.id] = r.texts[0]
    for cf in files.values():
        if cf.letter != "E":
            for r in cf.records:
                e = english.get((r.kind, r.id))
                if e and r.texts and (len(e) == len(r.texts[0]) or r.kind == "weapon"):
                    memory.update({j: x for k, (j, x) in enumerate(zip(r.texts[0], e)) if j and x and not r.unused(k)})
    return memory


def open_source(path):
    """Open a J or T file, also when it was already renamed to E by hand."""
    cf = ControlFile(path)
    renamed = cf.letter == "E" and any(r.kind in MULTI and r.layout == 1 for r in cf.records)
    if renamed:
        raws = [s for r in cf.records if r.kind in MULTI and not r.problem for t in r.raw_texts() for s in t]
        score = {}
        for letter in "JT":             # the wrong code page gives half-width kana and symbols
            text = "".join(raw.decode(LANGS[letter]["codec"], "replace") for raw in raws)
            wide = [c for c in text if ord(c) > 0x7F]
            odd = sum("\uff61" <= c <= "\uff9f" or "\ue000" <= c <= "\uf8ff" or c == "\ufffd" for c in wide)
            score[letter] = odd / max(1, len(wide))
        true = "J" if score["J"] <= score["T"] else "T"
        cf.letter_text = true
        cf.records = [Record.parse(r.raw, true) for r in cf.records]
    else:
        cf.letter_text = cf.letter
    cf.renamed = renamed
    return cf


def compare(path):
    """Rows for the J - E table: every text with a suggestion."""
    src = open_source(path)
    target = with_letter(path, "E")
    tr = Translator(learn(src.folder))
    old = {}
    if not src.renamed and os.path.isfile(target) and src.letter != "E":
        for r in ControlFile(target).records:
            if r.layout == 3 and r.texts:
                old[r.kind, r.id] = r.texts
    rows = []
    seconds = Counter(r.texts[0][1] for r in src.records if r.kind == "music" and r.texts and len(r.texts[0]) > 1)
    for n, r in enumerate(src.records):
        for k, s in enumerate(r.texts[0] if r.texts else []):
            if r.unused(k) or not s.strip() and (k or r.kind == "battle"):
                continue
            text, status = tr.translate(s)
            now = old.get((r.kind, r.id))
            now = now[0][k] if now and k < len(now[0]) else None
            if now is not None and not any(is_cjk(c) for c in now) and now.strip():
                text, status = now, "existing"
            if status in ("partial", "glossary") and r.kind == "music" and k == 0 and len(r.texts[0]) > 1:
                other = r.texts[0][1]   # official music has its English title there; a repeated one is a game or band
                if other.strip() and seconds[other] == 1 and not any(is_cjk(c) for c in other):
                    text, status = latin(other), "second"
            rows.append({"record": n, "part": k, "id": r.id, "kind": r.kind, "source": s,
                         "text": text, "status": status, "costume": r.costume()})
    files = [f[0] for r in src.records for f in r.files]
    skipped = [n for n, r in enumerate(src.records) if r.problem]
    return {"path": path, "letter": src.letter_text, "renamed": src.renamed, "target": target,
            "target_exists": os.path.isfile(target), "rows": rows, "files": len(set(files)),
            "files_missing": sum(not os.path.isfile(data_path(src.folder, f, "E")) for f in set(files)),
            "skipped": skipped}


def convert(path, texts, target=None):
    """Write the E file. texts: {(record, part): english}. Copies the D files."""
    src = open_source(path)
    if src.letter == "E" and not src.renamed:
        raise ToolError("This file is already in English format")
    target = target or with_letter(path, "E")
    bad = [r for r in src.records if r.problem]
    if bad:
        raise ToolError("%d records are of a kind this tool does not know, so the file cannot be converted "
                        "safely. The file was not changed." % len(bad))
    lost, copies = [], []
    for n, r in enumerate(src.records):
        r.changed = True
        r.texts = [r.english([texts.get((n, k), "" if r.unused(k) else s) for k, s in enumerate(r.texts[0])])] if r.texts else []
        for s in r.texts[0] if r.texts else []:
            if any(is_cjk(c) for c in latin(s)):
                raise ToolError("Record %d is not translated yet: %s" % (n + 1, s))
            encode(s, "E", LONG_TEXT if r.kind in LONG else MAX_TEXT)
        for number, size in r.files:
            here = data_path(src.folder, number, "E")
            if os.path.isfile(here):
                continue
            there = [p for p in (data_path(src.folder, number, x) for x in (src.letter_text, "J", "T"))
                     if os.path.isfile(p)]
            if there:
                copies.append((there[0], here))
            else:
                lost.append(os.path.basename(here))
    out = ControlFile.__new__(ControlFile)
    out.path, out.letter, out.folder, out.records = target, "E", src.folder, src.records
    data = out.build()
    for a, b in copies:
        try:
            shutil.copyfile(a, b)
        except OSError as e:
            raise ToolError("Cannot copy %s: %s" % (a, e.strerror or e))
    backup(target)
    write(target, data)
    return {"target": target, "records": len(src.records), "copied": len(copies), "lost": lost,
            "files": [target] + [b for _, b in copies]}
