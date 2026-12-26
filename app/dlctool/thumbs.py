"""The small pictures of the costumes and weapons, kept in the folder "thumbs" next to the program so that each one is made once."""
import hashlib
import os

from . import formats as F
from .formats import ToolError
from .paths import HOME

FOLDER = os.path.join(HOME, "thumbs")
MOST, BIGGEST = 4000, 200_000


def key(text):
    return os.path.join(FOLDER, hashlib.sha1(("2|" + text).encode("utf-8", "replace")).hexdigest() + ".webp")


def get(text):
    p = key(text)
    return F.read(p) if os.path.isfile(p) else b""


def put(text, data):
    if data[:4] not in (b"RIFF", b"\x89PNG") or len(data) > BIGGEST:
        raise ToolError("This is not a picture that the tool can read")
    try:
        os.makedirs(FOLDER, exist_ok=True)
        F.write(key(text), data)
    except OSError:                     # a folder without permission: it is made again next time
        pass


def prune():
    """Leaves the newest ones"""
    try:
        all_ = sorted((e.stat().st_mtime, e.path) for e in os.scandir(FOLDER) if e.name.endswith(".webp"))
        for _, p in all_[:-MOST]:
            os.remove(p)
    except OSError:
        pass
