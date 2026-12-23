"""Unofficial DLC packs: look inside, install into RES, uninstall, and check the whole RES folder.

A mod is a folder with control files (316880E.bin) and data files (D12825E.bin). What was installed is
written in "DLC Tool mods/<name>/mod.json", next to RES, with a copy of every file that was replaced.
"""
import filecmp
import hashlib
import json
import os
import re
import shutil
import subprocess
import tempfile
import zipfile

from . import costumes as C
from . import dlc as D
from .formats import ToolError, read, write

CONTROL = re.compile(r"(3\d+|\d{6})([TJE])\.bin", re.I)
DATA = re.compile(r"D(\d{5})([TJE])\.bin", re.I)
STORE = "DLC Tool mods"


def store(res):
    return os.path.join(os.path.dirname(os.path.abspath(res)), STORE)


def _digest(path):
    h = hashlib.sha1()
    with open(path, "rb") as f:
        for block in iter(lambda: f.read(1 << 20), b""):
            h.update(block)
    return h.hexdigest()


def _files(folder):
    """{upper case name: real name} of a folder."""
    try:
        return {n.upper(): n for n in os.listdir(folder) if os.path.isfile(os.path.join(folder, n))}
    except OSError as e:
        raise ToolError("Cannot open %s: %s" % (folder, e.strerror or e))


# --------------------------------------------------------------- archives
def unpack(path):
    """Unpack a ZIP, 7Z or RAR into a temporary folder."""
    out = tempfile.mkdtemp(prefix="dlctool_")
    try:
        if zipfile.is_zipfile(path):
            with zipfile.ZipFile(path) as z:
                if any(i.flag_bits & 1 for i in z.infolist()):
                    raise ToolError("This ZIP has a password. Extract it yourself and choose the folder.")
                z.extractall(out)               # removes ".." and drive letters by itself
            return out
        tar = os.path.join(os.environ.get("SystemRoot", r"C:\Windows"), "System32", "tar.exe") if os.name == "nt" \
            else shutil.which("bsdtar")
        if not tar or not os.path.exists(tar):
            raise ToolError("Extract this file first (for example with 7-Zip) and choose its folder")
        p = subprocess.run([tar, "-xf", os.path.abspath(path), "-C", out], stdin=subprocess.DEVNULL,
                           capture_output=True, timeout=1800, creationflags=getattr(subprocess, "CREATE_NO_WINDOW", 0))
        if p.returncode:
            raise ToolError("Windows could not open this file. Extract it first (for example with 7-Zip) and choose "
                            "its folder. If it is in parts, extract part 1.")
        return out
    except ToolError:
        shutil.rmtree(out, ignore_errors=True)
        raise
    except (OSError, zipfile.BadZipFile, RuntimeError, subprocess.SubprocessError) as e:
        shutil.rmtree(out, ignore_errors=True)
        raise ToolError("The file could not be unpacked: %s" % e)


def find(source):
    """Folders inside source that hold DLC files."""
    found = []
    for folder, dirs, files in os.walk(source):
        if folder[len(source):].count(os.sep) > 5:
            dirs[:] = []
        dirs[:] = sorted(d for d in dirs if d != STORE and not os.path.islink(os.path.join(folder, d)))
        if any(CONTROL.fullmatch(n) or DATA.fullmatch(n) for n in files):
            found.append(folder)
    if not found:
        raise ToolError("There are no DLC files here. A mod has files such as 316880E.bin and D12825E.bin, "
                        "normally in a folder named RES.")
    return found


def mod_name(folder, source):
    parts = [p for p in os.path.abspath(folder).split(os.sep) if p]
    name = next((p for p in reversed(parts) if p.lower() != "res" and not p.startswith("dlctool_")), "")
    if name == os.path.basename(os.path.abspath(tempfile.gettempdir())):    # an archive with files at the top
        name = ""
    return name or os.path.splitext(os.path.basename(source))[0] or "Mod"


# ------------------------------------------------------------------ contents
def label(r):
    if r.texts and r.texts[0]:
        name = r.texts[0][0].strip()
    else:
        name = ""
    c = r.costume()
    who = r.character()
    out = r.kind
    if who is not None and who < len(C.CHARS):
        out += " " + C.CHARS[who] + (", %d" % c[1] if c else "")
    return out + (" (%s)" % name if name else "")


def owners(res, letter, skip=()):
    """{(kind, id): control file} for every record of one language in RES."""
    out = {}
    for f in D.control_files(res):
        if f["letter"] == letter and f["name"].upper() not in skip:
            try:
                for r in D.open_source(f["path"]).records:
                    if r.id is not None and not r.problem:
                        out.setdefault((r.kind, r.id), f["name"])
            except ToolError:
                continue
    return out


def language(res):
    """The language that most control files of RES use: the one of the game."""
    n = {}
    for f in D.control_files(res):
        n[f["letter"]] = n.get(f["letter"], 0) + 1
    return max(n, key=lambda k: (n[k], k == "E")) if n else "E"


def look(folder, res, letters=None):
    """What a mod holds and what would happen on installing it. Nothing is changed."""
    here, there = _files(folder), _files(res)
    if os.path.abspath(folder) == os.path.abspath(res):
        raise ToolError("That is the RES folder of the game. Choose the folder of the mod.")
    have = sorted({m.group(2).upper() for n in here for m in [CONTROL.fullmatch(n)] if m})
    if not have:
        raise ToolError("This folder has data files (D#####) but no control file, such as 316880E.bin")
    game = language(res)
    letters = [x for x in (letters or ([game] if game in have else have)) if x in have]
    names = {k: v for k, v in here.items() for m in [CONTROL.fullmatch(k) or DATA.fullmatch(k)] if m and m.group(2).upper() in letters}
    ignored = sorted(v for k, v in here.items() if not CONTROL.fullmatch(k) and not DATA.fullmatch(k)
                     and not k.endswith((".BAK", ".TXT", ".JPG", ".PNG")) and k != D.INFO.upper())
    controls, notes, fill = [], [], {}

    def say(level, text):
        notes.append({"level": level, "text": text})

    skip = {k for k in names if CONTROL.fullmatch(k)}
    used = set()
    for k in sorted(skip):
        letter = k[-5]
        path = os.path.join(folder, names[k])
        try:
            cf = D.open_source(path)
        except ToolError as e:
            say("crash", "%s cannot be read: %s" % (names[k], e))
            continue
        kinds = {}
        for r in cf.records:
            kinds[r.kind] = kinds.get(r.kind, 0) + 1
        controls.append({"name": names[k], "letter": letter, "records": len(cf.records), "kinds": kinds,
                         "renamed": bool(cf.renamed)})
        if cf.renamed:
            say("fix", "%s is a %s file renamed to E. The game can crash or show empty names. Repair it after installing: "
                "the tool takes you there." % (names[k], D.LANGS[cf.letter_text]["name"]))
        elif letter != game and game not in have:
            say("fix", "%s is for the %s version and your RES uses %s. Convert it after installing."
                % (names[k], D.LANGS[letter]["name"], D.LANGS[game]["name"]))
        lost = []
        for r in cf.records:
            for number, size in r.files:
                d = "D%05d%s.BIN" % (number, letter)
                used.add(d)
                if d in here or d in there or not size and number != r.files[0][0]:
                    continue
                other = next((here[o] for x in D.LANGS for o in ["D%05d%s.BIN" % (number, x)] if o in here), None)
                if other:
                    fill[d] = other             # the same data in every language
                else:
                    lost.append((r, d))
        if lost:
            say("crash", "%s needs %d files that are not in the mod nor in your RES, for: %s" % (
                names[k], len(lost), "; ".join(dict.fromkeys(label(r) for r, _ in lost[:8])) + ("…" if len(lost) > 8 else "")))
        mine = owners(res, letter, skip)
        clash = [(label(r), mine[r.kind, r.id]) for r in cf.records if (r.kind, r.id) in mine]
        for other in sorted({o for _, o in clash}):
            these = [a for a, o in clash if o == other]
            say("clash", "%s already uses %d of the numbers of %s: %s" % (other, len(these), names[k],
                                                                       "; ".join(these[:6]) + ("…" if len(these) > 6 else "")))
        far = D.known_clashes(cf, {f["number"] for f in D.control_files(res) if f["letter"] == letter})
        if far:
            say("known", "Numbers of %s that belong to DLCs that are not in your RES: %d (%s). It works now, but it would clash with them."
                % (names[k], len({(r.kind, r.id) for _, rs in far for r in rs}), ", ".join(a for a, _ in far)))
        if k in there and not filecmp.cmp(path, os.path.join(res, there[k]), False):
            say("replace", "%s already exists in your RES with other contents. Installing replaces it." % names[k])
    if fill:
        say("info", "%d data files are only in another language (%s). They are copied with the right letter."
            % (len(fill), ", ".join(sorted(set(fill.values()))[:4])))
    changed = [k for k in names if DATA.fullmatch(k) and k in there
               and not filecmp.cmp(os.path.join(folder, names[k]), os.path.join(res, there[k]), False)]
    if changed:
        say("replace", "%d data files already exist in your RES with other contents and would be replaced: %s"
            % (len(changed), ", ".join(sorted(changed)[:6]) + ("…" if len(changed) > 6 else "")))
    if ignored:
        say("info", "Files with names that the game does not read are left out: %s"
            % (", ".join(ignored[:6]) + ("…" if len(ignored) > 6 else "")))
    extra = [k for k in names if DATA.fullmatch(k) and k not in used]
    if extra:
        say("info", "%d data files are not used by any control file of the mod." % len(extra))
    same = sum(k in there and k not in changed for k in names)
    size = sum(os.path.getsize(os.path.join(folder, n)) for n in list(names.values()) + list(fill.values()))
    return {"folder": folder, "controls": controls, "notes": notes, "letters": letters, "available": have, "game": game,
            "info": D.read_info(folder), "files": len(names) + len(fill), "same": same, "size": size, "names": names, "fill": fill}


# --------------------------------------------------------- install, uninstall
def installed(res):
    out, base = [], store(res)
    for n in sorted(os.listdir(base)) if os.path.isdir(base) else []:
        try:
            m = json.loads(read(os.path.join(base, n, "mod.json")))
            m["id"] = n
            out.append(m)
        except (ToolError, ValueError):
            continue
    return sorted(out, key=lambda m: m["order"])


def _save(res, m):
    write(os.path.join(store(res), m["id"], "mod.json"),
          json.dumps({k: v for k, v in m.items() if k != "id"}, indent=1, ensure_ascii=False).encode("utf-8"))


def free_copy(folder, res, letters=None):
    """A copy of the mod where the costumes that clash with RES have free numbers.
    Returns (folder, [what moved]); the same number is used in every language."""
    plan = look(folder, res, letters)
    out, moved, map_ = tempfile.mkdtemp(prefix="dlctool_"), [], {}
    try:
        for k, v in list(plan["names"].items()) + list(plan["fill"].items()):
            shutil.copyfile(os.path.join(folder, v), os.path.join(out, k[:-4] + ".bin"))
        controls = [k for k in plan["names"] if CONTROL.fullmatch(k)]
        files = {k: D.ControlFile(os.path.join(out, k[:-4] + ".bin")) for k in controls}
        busy, inside, kept = set(), set(), set()
        for x in {k[-5] for k in controls}:
            skip = {k for k in controls if k[-5] == x}
            busy |= D.taken_numbers(res, x, skip)
            kept |= D.reserved_numbers(res, x)
            here = {f["number"] for f in D.control_files(res) if f["letter"] == x}
            busy |= {r.costume() for k in skip for _, rs in D.known_clashes(files[k], here) for r in rs if r.costume()}
            inside |= {r.costume() for k in skip for r in files[k].records if r.costume()}
        for k, cf in files.items():
            jobs = []
            for r in cf.records:
                c = r.costume()
                if not c or c not in busy or r.problem:
                    continue
                if c not in map_:
                    n = D.free_number(c[0], c[1], busy | inside | kept | set((c[0], v) for v in map_.values()))
                    if n is None:
                        raise ToolError("%s has no free costume number left" % C.CHARS[c[0]])
                    map_[c] = n
                    inside.add((c[0], n))
                    moved.append("%s: %d → %d" % (C.CHARS[c[0]], c[1], n))
                jobs += [(cf.file(a), cf.file(b)) for a, b in D.renumber(r, c[0], map_[c])]
            for a, b in jobs:
                if os.path.isfile(a):
                    os.replace(a, b)
            if jobs:
                write(cf.path, cf.build())
        return out, moved
    except (ToolError, OSError) as e:
        shutil.rmtree(out, ignore_errors=True)
        raise e if isinstance(e, ToolError) else ToolError("The mod could not be copied (%s). Everything was put back as it was. Is the game open?" % (e.strerror or e))


def install(folder, res, name, letters=None, own=False, free=False, info=None):
    """free: give free numbers to the costumes that clash. info: author and description, for a mod that was off."""
    if not free:
        return _install(folder, res, name, letters, own, info)
    info = info or D.read_info(folder)
    folder, moved = free_copy(folder, res, letters)
    try:
        return dict(_install(folder, res, name, letters, own, info), moved=moved)
    finally:
        shutil.rmtree(folder, ignore_errors=True)


def _install(folder, res, name, letters=None, own=False, info=None):
    """own: files that are in RES already, the same, count as part of the mod (it was copied by hand before)."""
    plan = look(folder, res, letters)
    if any(n["level"] == "crash" and "cannot be read" in n["text"] for n in plan["notes"]):
        raise ToolError("A control file of this mod is damaged, so it was not installed")
    name = re.sub(r'[<>:"/\\|?*\x00-\x1f]', "_", name).strip(" .")[:80] or "Mod"
    before = installed(res)
    n, ident = 2, name
    while os.path.exists(os.path.join(store(res), ident)):
        ident = "%s (%d)" % (name, n)
        n += 1
    free = shutil.disk_usage(res).free
    if free < plan["size"] + (50 << 20):
        raise ToolError("There is not enough space on the disk: the mod takes %d MB" % (plan["size"] >> 20))
    base, there = os.path.join(store(res), ident), _files(res)
    os.makedirs(os.path.join(base, "replaced"))
    m = {"id": ident, "name": name, "order": max([x["order"] for x in before], default=0) + 1, "files": {},
         "info": info or plan["info"]}
    jobs = [(k, v) for k, v in plan["names"].items()] + list(plan["fill"].items())
    # control files last: until then the game does not see the new data
    jobs.sort(key=lambda j: bool(CONTROL.fullmatch(j[0])))
    try:
        for k, source in jobs:
            source, real = os.path.join(folder, source), there.get(k, k[:-4] + ".bin")
            target = os.path.join(res, real)
            replaced = os.path.exists(target)
            info = m["files"][real] = {"replaced": replaced, "sha1": None, "bak": os.path.exists(target + ".bak")}
            if replaced and filecmp.cmp(source, target, False) and (DATA.fullmatch(k) or own):
                info["sha1"] = _digest(target)
                if own and not any(real in x["files"] for x in before):
                    info["replaced"] = False
                else:
                    info["keep"] = True         # not ours: uninstalling leaves it
                continue
            if replaced:
                shutil.copyfile(target, os.path.join(base, "replaced", real))
            _save(res, m)
            shutil.copyfile(source, target)
            info["sha1"] = _digest(target)
        _save(res, m)
    except OSError as e:
        uninstall(res, ident, force=True)
        raise ToolError("The mod could not be copied (%s). Everything was put back as it was. Is the game open?" % (e.strerror or e))
    return {"id": ident, "files": len(jobs), "controls": [os.path.join(res, there.get(k, k[:-4] + ".bin")) for k, _ in jobs if CONTROL.fullmatch(k)],
            "next": next((os.path.join(res, there.get(c["name"].upper(), c["name"])) for c in plan["controls"]
                          if c["renamed"] or c["letter"] != plan["game"] and plan["game"] not in plan["available"]), None)}


def uninstall(res, ident, force=False):
    """Take a mod out. Replaced files come back; files changed later are kept in "changed"."""
    mods = installed(res)
    m = next((x for x in mods if x["id"] == ident), None)
    if not m:
        raise ToolError("This mod is not installed")
    if m.get("off"):
        shutil.rmtree(os.path.join(store(res), ident))
        return {"files": len(m["off"]), "kept": 0, "left": 0, "folder": None}
    base, kept, left = os.path.join(store(res), ident), 0, 0
    for name, info in m["files"].items():
        target, old = os.path.join(res, name), os.path.join(base, "replaced", name)
        later = next((x for x in mods if x["order"] > m["order"] and name in x["files"]), None)
        if later:                               # a newer mod owns it now: give it our original
            copy = os.path.join(store(res), later["id"], "replaced", name)
            if info["replaced"] and not info.get("keep"):
                os.makedirs(os.path.dirname(copy), exist_ok=True)
                shutil.copyfile(old, copy)
            theirs = later["files"][name]
            theirs["replaced"], theirs["bak"] = info["replaced"], info.get("bak", True)
            theirs.pop("keep", None)
            if info.get("keep"):
                theirs["keep"] = True
            if not info["replaced"] and os.path.exists(copy):
                os.remove(copy)
            _save(res, later)
            left += 1
            continue
        if info.get("keep"):
            left += 1
            continue
        try:
            if os.path.exists(target) and not force and info["sha1"] and _digest(target) != info["sha1"]:
                os.makedirs(os.path.join(base, "changed"), exist_ok=True)
                shutil.copyfile(target, os.path.join(base, "changed", name))
                kept += 1
            if info["replaced"]:
                shutil.copyfile(old, target)
            elif os.path.exists(target):
                os.remove(target)
            if not info.get("bak", True) and os.path.exists(target + ".bak"):
                os.remove(target + ".bak")
        except OSError as e:
            raise ToolError("Cannot change %s (%s). Close the game and uninstall again." % (name, e.strerror or e))
    os.remove(os.path.join(base, "mod.json"))
    shutil.rmtree(os.path.join(base, "replaced"), ignore_errors=True)
    if not kept:
        shutil.rmtree(base, ignore_errors=True)
    return {"files": len(m["files"]) - left, "kept": kept, "left": left, "folder": os.path.join(base, "changed") if kept else None}


def disable(res, ident):
    """Take a mod out of RES but keep its files here, to turn it on again."""
    mods = installed(res)
    m = next((x for x in mods if x["id"] == ident), None)
    if not m or m.get("off"):
        raise ToolError("This mod is not installed")
    base = os.path.join(store(res), ident)
    aside = base + " (off)"
    shutil.rmtree(aside, ignore_errors=True)
    try:
        os.makedirs(aside)
        for name in m["files"]:
            later = next((x for x in mods if x["order"] > m["order"] and name in x["files"] and not x["files"][name].get("keep")), None)
            source = os.path.join(store(res), later["id"], "replaced", name) if later else os.path.join(res, name)
            if os.path.isfile(source):
                shutil.copyfile(source, os.path.join(aside, name))
    except OSError as e:
        shutil.rmtree(aside, ignore_errors=True)
        raise ToolError("The copy could not be made (%s)" % (e.strerror or e))
    uninstall(res, ident, force=True)
    shutil.rmtree(base, ignore_errors=True)
    os.makedirs(base)
    os.rename(aside, os.path.join(base, "off"))
    _save(res, {"id": ident, "name": m["name"], "order": m["order"], "files": {}, "info": m.get("info", {}), "off": sorted(os.listdir(os.path.join(base, "off")))})
    return {"files": len(m["files"])}


def enable(res, ident, free=False):
    """Turn a mod on again. It goes on top of the others, as when it was installed."""
    m = next((x for x in installed(res) if x["id"] == ident and x.get("off")), None)
    if not m:
        raise ToolError("This mod is not turned off")
    base = os.path.join(store(res), ident)
    aside = base + " (off)"
    shutil.rmtree(aside, ignore_errors=True)
    os.rename(base, aside)
    try:
        have = sorted({n[-5].upper() for n in m["off"] if CONTROL.fullmatch(n)})
        out = install(os.path.join(aside, "off"), res, m["name"], have, False, free, m.get("info"))
    except BaseException:
        shutil.rmtree(base, ignore_errors=True)
        os.rename(aside, base)
        raise
    shutil.rmtree(aside, ignore_errors=True)
    return out


def adopt(res, control, new):
    """Files that the tool made later for a mod (its E files) leave with it."""
    name = os.path.basename(control).upper()
    stem = re.match(r"\d+", name)
    for m in reversed(installed(res)):
        if stem and any(re.match(r"\d+", f) and re.match(r"\d+", f).group() == stem.group() for f in m["files"]):
            for p in new:
                real = os.path.basename(p)
                if os.path.exists(p):
                    m["files"].setdefault(real, {"replaced": False, "bak": False})["sha1"] = _digest(p)
            _save(res, m)
            return m["id"]
    return None


# ------------------------------------------------------------- the whole RES
def audit(res):
    """Problems of every control file and between them."""
    controls, clashes, seen, used, letters = [], {}, {}, set(), set()
    for f in D.control_files(res):
        letters.add(f["letter"])
        row = dict(f, issues=D.check(f["path"]), records=0, kinds={})
        try:
            cf = D.open_source(f["path"])
        except ToolError:
            controls.append(row)
            continue
        row["records"] = len(cf.records)
        for r in cf.records:
            row["kinds"][r.kind] = row["kinds"].get(r.kind, 0) + 1
            used.update("D%05d%s.BIN" % (n, f["letter"]) for n, _ in r.files)
            if r.id is None or r.problem:
                continue
            first = seen.setdefault((f["letter"], r.kind, r.id), f["name"])
            if first != f["name"]:
                clashes.setdefault((first, f["name"]), []).append(label(r))
        controls.append(row)
    loose = sorted(n for k, n in _files(res).items() for m in [DATA.fullmatch(k)] if m and m.group(2).upper() in letters and k not in used)
    odd = sorted(n for k, n in _files(res).items() if re.match(r"D\d{5}|3\d{5}", k) and k.endswith(".BIN")
                 and not DATA.fullmatch(k) and not CONTROL.fullmatch(k))
    size = sum(os.path.getsize(os.path.join(res, n)) for n in loose)
    return {"controls": controls, "clashes": [{"a": a, "b": b, "items": v} for (a, b), v in clashes.items()],
            "loose": loose, "loose_size": size, "odd": odd}
