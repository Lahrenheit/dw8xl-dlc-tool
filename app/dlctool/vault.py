"""Backups of the files inside LINKDATA. Before a file is replaced, its contents are copied to
"DLC Tool backups/00008/", next to LINKDATA.IDX, so that it can come back one by one.

log.json: {"bins": {BIN name: size before the first change}, "files": {number: {"entry": the first index
entry, "sha1": of the first contents, "versions": [{"file", "sha1", "size", "when", "what"}]}}}
versions[0] is always the original. The others are what each later change replaced.
"""
import hashlib
import json
import os
import shutil
import struct
import time

from .formats import ToolError, read, write

FOLDER, KEEP = "DLC Tool backups", 8


def _sha(d):
    return hashlib.sha1(d).hexdigest()


def _bins(ld):
    return ["LINKDATA%d.BIN" % n for n in range(len(ld.splits) + 1)]


class Vault:
    def __init__(self, ld):
        self.ld, self.folder = ld, os.path.join(ld.folder, FOLDER)
        self.log = {"bins": {}, "files": {}}
        path = os.path.join(self.folder, "log.json")
        if os.path.isfile(path):
            try:
                self.log = json.loads(read(path))
            except ValueError:
                raise ToolError('"%s" is damaged. Rename that folder to start a new one; the copies inside stay usable.' % self.folder)
        else:
            self._old_imports()

    def save(self):
        os.makedirs(self.folder, exist_ok=True)
        write(os.path.join(self.folder, "log.json"), json.dumps(self.log, indent=1, ensure_ascii=False).encode("utf-8"))

    def path(self, version):
        return os.path.join(self.folder, *version["file"].split("/"))

    def _put(self, number, d, what):
        """Copy these contents to the folder, unless they are there already."""
        f = self.log["files"][str(number)]
        sha = _sha(d)
        for v in f["versions"]:
            if v["sha1"] == sha and os.path.isfile(self.path(v)):
                return v
        if shutil.disk_usage(self.ld.folder).free < len(d) * 2 + (50 << 20):
            raise ToolError("There is not enough space on the disk for the backup, so nothing was changed")
        first = not f["versions"]
        n = 1 + max([int(v["file"].split("_")[-1].split(".")[0]) for v in f["versions"][1:]], default=0)
        name = "%05d/%05d_%s.data" % (number, number, "original" if first else n)
        v = {"file": name, "sha1": sha, "size": len(d), "when": time.strftime("%Y-%m-%d %H:%M"), "what": what}
        os.makedirs(os.path.dirname(self.path(v)), exist_ok=True)
        write(self.path(v), d)
        if _sha(read(self.path(v))) != sha:
            raise ToolError("The backup of file %d could not be checked, so nothing was changed" % number)
        f["versions"].append(v)
        while len(f["versions"]) > KEEP:        # the original always stays
            old = f["versions"].pop(1)
            if os.path.isfile(self.path(old)):
                os.remove(self.path(old))
        return v

    def _old_imports(self):
        """Imports made before these backups existed: the first index is still in LINKDATA.IDX.bak."""
        bak = self.ld.idx_path + ".bak"
        if not os.path.isfile(bak):
            return
        old = read(bak)
        if len(old) != len(self.ld.idx) or old == bytes(self.ld.idx):
            return
        changed = [i for i in range(self.ld.count) if old[i * 32:i * 32 + 32] != self.ld.idx[i * 32:i * 32 + 32]]
        if len(changed) > 300:                  # the game itself was updated: that index says nothing now
            return
        now = self.ld.idx
        try:
            for i in changed:
                entry = struct.unpack_from("<4Q", old, i * 32)
                self.ld.idx = bytearray(old)
                try:
                    d = self.ld.get(i)
                except (ToolError, ValueError, struct.error):
                    continue
                if len(d) != entry[1]:
                    continue
                self.log["files"][str(i)] = {"entry": list(entry), "sha1": _sha(d), "versions": []}
                self._put(i, d, "Original, found through LINKDATA.IDX.bak")
        finally:
            self.ld.idx = now
        if self.log["files"]:
            self.save()

    # changes ----------------------------------------------------------------
    def replace(self, number, data, what):
        """Back up file number, replace it and check the result."""
        entry, now = self.ld.entry(number), self.ld.get(number)
        if data == now:
            return False
        if not self.log["files"]:
            self.log["bins"] = {b: os.path.getsize(os.path.join(self.ld.folder, b)) for b in _bins(self.ld)
                                if os.path.isfile(os.path.join(self.ld.folder, b))}
        f = self.log["files"].setdefault(str(number), {"entry": list(entry), "sha1": _sha(now), "versions": []})
        self._put(number, now, "Original" if not f["versions"] else f.get("last", "Changed outside this tool"))
        f["last"] = what
        self.save()                             # the copy is safe before the game is touched
        self.ld.replace(number, data)
        self._check(number, data, entry)
        return True

    def _check(self, number, data, entry):
        try:
            good = self.ld.get(number) == data
        except (ToolError, ValueError):
            good = False
        if not good:
            self._point(number, entry)
            raise ToolError("File %d did not read back well, so the game was left as it was" % number)

    def _point(self, number, entry):
        struct.pack_into("<4Q", self.ld.idx, number * 32, *entry)
        write(self.ld.idx_path, self.ld.idx)

    def restore(self, number, version=0):
        """Bring back the original (0) or another version. What is in the game now is kept too."""
        f = self.log["files"].get(str(number))
        if not f or not 0 <= version < len(f["versions"]):
            raise ToolError("There is no backup of file %d" % number)
        v = f["versions"][version]
        now, entry = self.ld.get(number), self.ld.entry(number)
        if _sha(now) == v["sha1"]:
            if version == 0 and list(entry) != f["entry"]:  # equal contents, added later: use the first ones
                self._point(number, f["entry"])
                try:
                    good = _sha(self.ld.get(number)) == v["sha1"]
                except (ToolError, ValueError):
                    good = False
                if not good:
                    self._point(number, entry)
            return "same"
        d = read(self.path(v)) if os.path.isfile(self.path(v)) else b""     # before the oldest copy is dropped
        self._put(number, now, f.get("last", "Changed outside this tool"))
        f["last"] = "Restored: " + v["what"]
        self.save()
        if version == 0:
            self._point(number, f["entry"])     # the first data is still in the BIN, normally
            try:
                if _sha(self.ld.get(number)) == f["sha1"]:
                    return "original"
            except (ToolError, ValueError):
                pass
            self._point(number, entry)
        if _sha(d) != v["sha1"]:
            raise ToolError("The backup file %s is missing or was changed, so it was not used" % self.path(v))
        self.ld.replace(number, d)
        self._check(number, d, entry)
        return "copy"

    def restore_all(self):
        n = sum(self.restore(int(k)) != "same" for k in sorted(self.log["files"], key=int))
        return {"files": n, "freed": self._trim()}

    def _trim(self):
        """Cut what the imports added to the BIN files, when the index no longer uses it."""
        freed = 0
        for b, size in self.log["bins"].items():
            path = os.path.join(self.ld.folder, b)
            end = max((e[0] + e[2] for i in range(self.ld.count) for e in [self.ld.entry(i)]
                       if e[2] and os.path.basename(self.ld.bin_path(i)) == b), default=0)
            if os.path.isfile(path) and end <= size < os.path.getsize(path):
                freed += os.path.getsize(path) - size
                try:
                    with open(path, "r+b") as f:
                        f.truncate(size)
                except OSError as e:
                    raise ToolError("Cannot write %s: %s" % (path, e.strerror or e))
        return freed

    def list(self):
        out = []
        for k, f in sorted(self.log["files"].items(), key=lambda x: int(x[0])):
            n = int(k)
            entry = self.ld.entry(n)
            original = list(entry) == f["entry"] or entry[1] == f["versions"][0]["size"] and _sha(self.ld.get(n)) == f["sha1"]
            out.append({"number": n, "changed": not original, "last": None if original else f.get("last", ""),
                        "versions": [dict(v, path=self.path(v), missing=not os.path.isfile(self.path(v))) for v in f["versions"]]})
        return {"files": out, "folder": self.folder}
