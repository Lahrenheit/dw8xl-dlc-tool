"""The error report: a ZIP for whoever fixes the program. It leaves out the name of the person and the folders of their user."""
import json
import os
import platform
import re
import sys
import time
import zipfile

from . import APP_DATE, APP_NAME, APP_VER
from . import dlc as D
from . import formats as F
from .formats import ToolError
from .paths import ERRORS

LONGEST = 200_000                       # of the error log: the last part is the one that matters
PRIVATE = ("scene", "tour")


def clean(text):
    """Without the user folder, the name of the user and of the computer, or mail addresses"""
    text = re.sub(r"(?i)([a-z]:(?:\\\\|\\|/)(?:users|usuarios|documents and settings)(?:\\\\|\\|/))[^\\/\"'\r\n:*?<>|]+", r"\1(user)", text)
    text = re.sub(r"(/(?:home|Users)/)[^/\s\"']+", r"\1(user)", text)
    text = re.sub(r"[\w.+-]+@[\w-]+\.[\w.-]+", "(mail)", text)
    for key, new in (("COMPUTERNAME", "(computer)"), ("USERNAME", "(user)"), ("USER", "(user)")):        # the computer first: its name often has the other one
        name = os.environ.get(key, "").strip()
        if len(name) > 2:
            text = re.sub(r"(?i)(?<!\w)%s(?!\w)" % re.escape(name), new, text)
    return text


def log():
    try:
        with open(ERRORS, "rb") as f:
            size = f.seek(0, 2)
            f.seek(max(0, size - LONGEST))
            return clean(f.read().decode("utf-8", "replace"))
    except OSError:
        return ""


def game(tool):
    out = []
    try:
        ld = tool.game()
        out.append("Game: %s, %d files in LINKDATA, %d with something" % ("Xtreme Legends" if ld.multi else "one LINKDATA only", ld.count, sum(1 for i in range(ld.count) if ld.entry(i)[1])))
        for n in sorted(os.listdir(ld.folder)):
            if n.upper().startswith("LINKDATA") or n.lower().endswith((".exe", ".dll")):
                out.append("  %s  %d bytes" % (n, os.path.getsize(os.path.join(ld.folder, n))))
    except (ToolError, OSError) as e:
        out.append("Game: %s" % e)
    try:
        found = D.control_files(tool.res())
        out.append("RES: %d control files: %s" % (len(found), ", ".join(f["name"] for f in found)))
    except (ToolError, OSError) as e:
        out.append("RES: %s" % e)
    return out


def write(tool, note="", window=None):
    """The three texts of the report: {name: text}"""
    w = window or {}
    head = ["%s %s (%s), %s" % (APP_NAME, APP_VER, APP_DATE, "exe" if getattr(sys, "frozen", False) else "bat"), time.strftime("%Y-%m-%d %H:%M"),
            "System: %s" % platform.platform(), "Python: %s" % sys.version.split()[0]]
    head += ["%s: %s" % (k, str(w[k])[:300]) for k in ("Browser", "Graphics", "Window", "Tab") if w.get(k)]
    head += game(tool)
    head += ["", "What happened:", note.strip()[:4000] or "(nothing written)", "", "Last messages of the window:"]
    head += [str(x)[:600] for x in (w.get("messages") or [])[-40:]] or ["(none)"]
    kept = {k: v for k, v in tool.settings.items() if k not in PRIVATE and (not isinstance(v, str) or len(v) < 60 and not re.search(r"[\\/]", v))}
    return {"report.txt": clean("\n".join(head)) + "\n", "settings.txt": clean(json.dumps(kept, indent=1, ensure_ascii=False)) + "\n", "errors.txt": log() or "(no errors were written)\n"}


def save(tool, path, note="", window=None):
    parts = write(tool, note, window)
    if not path.lower().endswith(".zip"):
        path += ".zip"
    tmp = path + ".part"
    try:
        with zipfile.ZipFile(tmp, "w", zipfile.ZIP_DEFLATED) as z:
            for name, text in parts.items():
                z.writestr(name, text.replace("\n", "\r\n"))
        os.replace(tmp, path)
    finally:
        if os.path.exists(tmp):
            os.remove(tmp)
    return {"path": path, "size": os.path.getsize(path)}
