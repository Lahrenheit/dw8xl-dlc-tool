"""Costume lists: 0.data, 8383.data and 8384.data, plus the library for number 49 and up."""
import json
import os
import re
import shutil
import struct

from .formats import ToolError, backup, container_split, read, unpacked, write
from .paths import APP

SLOTS, REC, FIRST = 48, 0x66, 18658
LISTS = (0, 8383, 8384)


def game_file(n):
    """The entry of LINKDATA with the model that the lists call n. The original costumes are in two groups of
    their own; added ones, from 32000, are where their number says."""
    v = n - FIRST
    return 703 + v if 0 <= v < 250 else 7595 + v - 9946 if 9946 <= v < 9956 else n
NEW_FIRST, NEW_LAST = 32000, 39999
EMPTY = 0xFF
TEMPLATE = os.path.join(APP, "data", "dat_8384.sz")
NAMES = json.loads(read(os.path.join(os.path.dirname(TEMPLATE), "costume_names.json")))
CHARS = ("Xiahou Dun|Dian Wei|Sima Yi|Zhang Liao|Cao Cao|Zhou Yu|Lu Xun|Sun Shangxiang|Gan Ning|Sun Jian|Zhao Yun|"
         "Guan Yu|Zhang Fei|Zhuge Liang|Liu Bei|Diaochan|Lu Bu|Xu Zhu|Xiahou Yuan|Xu Huang|Zhang He|Cao Ren|Cao Pi|"
         "Taishi Ci|Lu Meng|Huang Gai|Zhou Tai|Ling Tong|Sun Ce|Sun Quan|Ma Chao|Huang Zhong|Wei Yan|Guan Ping|"
         "Pang Tong|Dong Zhuo|Yuan Shao|Zhang Jiao|Zhenji|Xiaoqiao|Yueying|Meng Huo|Cai Wenji|Daqiao|Jiang Wei|"
         "Jia Xu|Sima Shi|Sima Zhao|Deng Ai|Wang Yuanji|Zhong Hui|Zhuge Dan|Xiahou Ba|Guo Huai|Ding Feng|Liu Shan|"
         "Xingcai|Lianshi|Ma Dai|Zhurong|Guan Suo|Bao Sanniang|Pang De|Wang Yi|Guo Jia|Xu Shu|Zuo Ci|Yue Jin|"
         "Li Dian|Lu Su|Han Dang|Guan Xing|Zhang Bao|Guan Yinping|Jia Chong|Wen Yang|Zhang Chunhua|Yu Jin|Zhu Ran|"
         "Fa Zheng|Chen Gong|Lu Lingqi").split("|")
# 8383.data entry that each character's added costumes copy when they use a RIGB
RIGB_SOURCE = (
    5, 8, 11, 15, 18, 21, 24, 28, 31, 34, 37, 41, 44, 47, 50, 53, 56, 59, 62, 65, 69, 72, 75, 79, 82, 85,
    88, 91, 94, 97, 100, 103, 106, 109, 112, 115, 118, 121, 125, 128, 131, 134, 137, 140, 144, 148, 154,
    157, 160, 163, 167, 171, 179, 182, 185, 188, 191, 194, 197, 200, 203, 206, 209, 212, 215, 219, 221, 223,
    225, 227, 229, 231, 233, 235, 237, 241, 243, 9947, 9949, 9951, 9953, 9955)
FACTIONS = {
    "Wei": "Xiahou Dun|Dian Wei|Zhang Liao|Cao Cao|Xu Zhu|Xiahou Yuan|Xu Huang|Zhang He|Cao Ren|Cao Pi|Zhenji|"
           "Cai Wenji|Jia Xu|Pang De|Wang Yi|Guo Jia|Yue Jin|Li Dian|Yu Jin",
    "Wu": "Zhou Yu|Lu Xun|Sun Shangxiang|Gan Ning|Sun Jian|Taishi Ci|Lu Meng|Huang Gai|Zhou Tai|Ling Tong|Sun Ce|"
          "Sun Quan|Xiaoqiao|Daqiao|Ding Feng|Lianshi|Lu Su|Han Dang|Zhu Ran",
    "Shu": "Zhao Yun|Guan Yu|Zhang Fei|Zhuge Liang|Liu Bei|Ma Chao|Huang Zhong|Wei Yan|Guan Ping|Pang Tong|Yueying|"
           "Jiang Wei|Liu Shan|Xingcai|Ma Dai|Guan Suo|Bao Sanniang|Xu Shu|Guan Xing|Zhang Bao|Guan Yinping|Fa Zheng",
    "Jin": "Sima Yi|Sima Shi|Sima Zhao|Deng Ai|Wang Yuanji|Zhong Hui|Zhuge Dan|Xiahou Ba|Guo Huai|Jia Chong|"
           "Wen Yang|Zhang Chunhua",
}
FACTION = {n: f for f, names in FACTIONS.items() for n in names.split("|")}


class Costumes:
    def __init__(self, folder, game=None):
        """game: work on the files inside LINKDATA (get, put, drop, count). The folder then only holds
        the names, the library and what is taken out."""
        self.folder, self.game = folder, game
        need = [n for n in ("0.data", "8383.data", "8384.data") if not game and not os.path.isfile(self.p(n))]
        if need:
            raise ToolError("This folder has no %s. Extract files 0, 8383 and 8384 from the game first (Game data tab)."
                            % ", ".join(need))
        self.flags, self.rigb, self.table = (bytearray(self.get(n)) for n in LISTS)
        parts = container_split(self.flags)
        off = struct.unpack_from("<I", self.flags, 4 + 8 * 2)[0] if len(parts) > 2 else 0
        x = parts[2] if len(parts) > 2 else b""
        if x[:4] != b"XL\x13\x00" or struct.unpack_from("<H", x, 10)[0] != SLOTS + 1:
            raise ToolError("0.data does not have the costume list this tool expects")
        if len(self.table) < REC * len(CHARS):
            raise ToolError("8384.data is too small")
        self.base = off + struct.unpack_from("<I", x, 12)[0]
        self.default = read(TEMPLATE)
        try:
            self.notes = json.loads(read(self.p("dlctool.json")))
        except (ToolError, ValueError):
            self.notes = {}
        self.notes.setdefault("names", {})
        self.notes.setdefault("library", [])
        self.dirty = False

    def p(self, name):
        return os.path.join(self.folder, name)

    # where the numbered files are: the folder, or the game itself -------------
    def get(self, n):
        return self.game.get(n) if self.game else read(self.p("%d.data" % n))

    def has(self, n):
        return self.game.has(n) if self.game else os.path.isfile(self.p("%d.data" % n))

    def put(self, n, source, move=False):
        try:
            if self.game:
                self.game.put(n, unpacked(read(source)), "Costume: " + os.path.basename(source))
                if move:
                    os.remove(source)
            else:
                (shutil.move if move else shutil.copyfile)(source, self.p("%d.data" % n))
        except OSError as e:
            raise ToolError("Cannot copy %s: %s" % (source, e.strerror or e))

    def out(self, n, target):
        """Take a numbered file out of the list folder or of the game."""
        os.makedirs(os.path.dirname(target), exist_ok=True)
        if self.game:
            write(target, self.game.get(n))
            self.game.drop(n)
        else:
            os.replace(self.p("%d.data" % n), target)

    @staticmethod
    def _check(char, slot):
        if not 0 <= char < len(CHARS) or not 0 <= slot < SLOTS:
            raise ToolError("The game has room for 48 costumes per character")

    def value(self, char, slot):
        return struct.unpack_from("<H", self.table, char * REC + 6 + 2 * slot)[0]

    def set_value(self, char, slot, v):
        struct.pack_into("<H", self.table, char * REC + 6 + 2 * slot, v)
        self.dirty = True

    def flag(self, char, slot):
        return self.flags[self.base + char * (SLOTS + 1) + slot]

    def set_flag(self, char, slot, v):
        self.flags[self.base + char * (SLOTS + 1) + slot] = v
        self.dirty = True

    def rigb_get(self, number):
        at = (number - FIRST) * 4
        return 0 <= at <= len(self.rigb) - 4 and any(self.rigb[at:at + 4])

    def rigb_set(self, char, number, on):
        at = (number - FIRST) * 4
        if at < 0:
            raise ToolError("8383.data has no room for file %d" % number)
        if len(self.rigb) < at + 4:             # the game's own list ends just before the first added costume
            self.rigb += bytes(at + 4 - len(self.rigb))
        src = RIGB_SOURCE[char] * 4
        self.rigb[at:at + 4] = self.rigb[src:src + 4] if on else bytes(4)
        self.dirty = True

    def list(self, char):
        out = []
        for s in range(SLOTS):
            v = self.value(char, s)
            number = v + FIRST
            on = self.flag(char, s) != EMPTY
            custom = NEW_FIRST <= number <= NEW_LAST
            out.append({"slot": s, "number": s + 1, "file": number if on else None, "custom": on and custom,
                        "missing": bool(on and custom and not self.has(number)),
                        "rigb": bool(on and custom and self.rigb_get(number)),
                        "name": self.name(char, s, number) if on else ""})
        lib = [dict(x, number=SLOTS + 1 + i) for i, x in
               enumerate(x for x in self.notes["library"] if x["char"] == char)]
        return {"slots": out, "library": lib}

    def name(self, char, slot, number):
        """Own name first, then the community list: by file for the game's costumes, by exact place for added ones."""
        own = self.notes["names"].get(str(number), "")
        if own or number < NEW_FIRST:
            return own or NAMES["built_in"].get(str(number), "")
        listed = NAMES["list"].get("%d,%d" % (char, slot))
        return listed[1] if listed and listed[0] == number else ""

    def _free(self):
        used = {self.value(c, s) + FIRST for c in range(len(CHARS)) for s in range(SLOTS)}
        for n in range(NEW_FIRST, min(self.game.count if self.game else NEW_LAST + 1, NEW_LAST + 1)):
            if n not in used and not self.has(n):
                return n
        raise ToolError("There are no free file numbers left")

    def add(self, char, slot, source, name="", rigb=False, move=False):
        self._check(char, slot)
        if self.flag(char, slot) != EMPTY and self.value(char, slot) + FIRST >= NEW_FIRST:
            raise ToolError("Costume %d is in use. Remove it or move it to the library first." % (slot + 1))
        n = self._free()
        self.put(n, source, move)
        self.set_value(char, slot, n - FIRST)
        self.set_flag(char, slot, 0)
        self.rigb_set(char, n, rigb)
        self.notes["names"][str(n)] = name or os.path.splitext(os.path.basename(source))[0]
        return n

    def _clear(self, char, slot):
        """Empty a slot and return (file number, rigb, name)."""
        self._check(char, slot)
        n = self.value(char, slot) + FIRST
        if self.flag(char, slot) == EMPTY or not NEW_FIRST <= n <= NEW_LAST:
            raise ToolError("Only added costumes can be removed. Built-in ones stay in the game.")
        rigb = self.rigb_get(n)
        name = self.notes["names"].pop(str(n), "")
        self.set_value(char, slot, struct.unpack_from("<H", self.default, char * REC + 6 + 2 * slot)[0])
        self.set_flag(char, slot, EMPTY)
        self.rigb_set(char, n, False)
        return n, rigb, name

    def _used(self, n):
        return any(self.value(c, s) + FIRST == n and self.flag(c, s) != EMPTY
                   for c in range(len(CHARS)) for s in range(SLOTS))

    def remove(self, char, slot):
        n, _, _ = self._clear(char, slot)
        if self.has(n) and not self._used(n):
            self.save()                         # the list stops naming it before it goes
            self.out(n, self._unique(self.p(os.path.join("removed", "%d.data" % n))))

    @staticmethod
    def _unique(path):
        base, ext = os.path.splitext(path)
        i = 1
        while os.path.exists(path):
            path, i = "%s_%d%s" % (base, i, ext), i + 1
        return path

    def move(self, char, a, b, mode):
        """swap: exchange a and b. insert: put a in position b and shift the rest."""
        self._check(char, a)
        self._check(char, b)
        row = [(self.value(char, s), self.flag(char, s)) for s in range(SLOTS)]
        if mode == "swap":
            row[a], row[b] = row[b], row[a]
        else:
            row.insert(b, row.pop(a))
        for s, (v, f) in enumerate(row):
            self.set_value(char, s, v)
            self.set_flag(char, s, f)

    def rename(self, char, slot, name):
        self._check(char, slot)
        self.notes["names"][str(self.value(char, slot) + FIRST)] = name
        self.save_notes()

    # library: costumes 49 and up ------------------------------------------
    def lib_add(self, char, source, name="", rigb=False, move=False):
        folder = self.p(os.path.join("library", CHARS[char]))
        os.makedirs(folder, exist_ok=True)
        name = name or os.path.splitext(os.path.basename(source))[0]
        target = self._unique(os.path.join(folder, re.sub(r'[^\w \-.]', "_", name)[:60].strip() + ".data"))
        try:
            (shutil.move if move else shutil.copyfile)(source, target)
        except OSError as e:
            raise ToolError("Cannot copy %s: %s" % (source, e.strerror or e))
        self.notes["library"].append({"char": char, "file": os.path.relpath(target, self.folder).replace("\\", "/"),
                                      "name": name, "rigb": bool(rigb)})
        self.save_notes()

    def _lib(self, char, index):
        items = [x for x in self.notes["library"] if x["char"] == char]
        if not 0 <= index < len(items):
            raise ToolError("That library costume does not exist")
        return items[index]

    def lib_path(self, char, index):
        return self.p(self._lib(char, index)["file"])

    def store(self, char, slot):
        """Slot to library."""
        n = self.value(char, slot) + FIRST
        if NEW_FIRST <= n and not self.has(n):
            raise ToolError("The file of this costume is missing")
        n, rigb, name = self._clear(char, slot)
        if self.game:
            source = self.p("%d.data" % n)
            os.makedirs(self.folder, exist_ok=True)
            write(source, self.get(n))
            self.lib_add(char, source, name or str(n), rigb, move=True)
            self.save()
            if not self._used(n):
                self.game.drop(n)
            return
        self.lib_add(char, self.p("%d.data" % n), name or str(n), rigb, move=not self._used(n))
        self.save()

    def activate(self, char, index, slot):
        """Library to slot. What was in the slot goes to the library."""
        item = self._lib(char, index)
        if not os.path.isfile(self.p(item["file"])):
            raise ToolError("The library file %s is missing" % item["file"])
        self._check(char, slot)
        if self.flag(char, slot) != EMPTY:
            if self.value(char, slot) + FIRST < NEW_FIRST:
                raise ToolError("Costume %d is built in. Choose another number." % (slot + 1))
            self.store(char, slot)
        self.notes["library"].remove(item)
        self.add(char, slot, self.p(item["file"]), item["name"], item["rigb"], move=True)
        self.save()

    def lib_delete(self, char, index):
        item = self._lib(char, index)
        src = self.p(item["file"])
        if os.path.isfile(src):
            os.makedirs(self.p("removed"), exist_ok=True)
            os.replace(src, self._unique(self.p(os.path.join("removed", os.path.basename(src)))))
        self.notes["library"].remove(item)
        self.save_notes()

    def save_notes(self):
        os.makedirs(self.folder, exist_ok=True)
        write(self.p("dlctool.json"), json.dumps(self.notes, indent=1).encode())

    def save(self):
        for n, d in zip(LISTS[::-1], (self.table, self.rigb, self.flags)) if self.game else ():
            self.game.put(n, bytes(d), "Costume lists")
        for name, d in () if self.game else (("0.data", self.flags), ("8383.data", self.rigb), ("8384.data", self.table)):
            backup(self.p(name))
            write(self.p(name), bytes(d))
        self.save_notes()
        self.dirty = False
