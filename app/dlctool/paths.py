"""Where things are. Everything the tool writes for itself (settings, learned save keys, error log) goes
next to the program: the .exe when it is compiled, "DW8XL DLC Tool.bat" when it is not."""
import os
import sys
import tempfile
import time

if getattr(sys, "frozen", False):               # the program files are unpacked to a temporary folder
    APP = os.path.join(sys._MEIPASS, "app")
    HOME = os.path.dirname(os.path.abspath(sys.executable))
else:
    APP = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
    HOME = os.path.dirname(APP)
SETTINGS, KEY_FILE, ERRORS, MY_DLCS, SCENES = (os.path.join(HOME, n) for n in (
    "settings.json", "save_keys.json", "dlc_tool_error.txt", "known_dlcs.json", "scenes.json"))


def bring_old():
    """Earlier versions wrote these files in the app folder."""
    for new in (SETTINGS, KEY_FILE, ERRORS):
        old = os.path.join(APP, os.path.basename(new))
        if old != new and os.path.isfile(old) and not os.path.exists(new):
            try:
                os.replace(old, new)
            except OSError:
                pass


def writable():
    try:
        with tempfile.TemporaryFile(dir=HOME):
            return True
    except OSError:
        return False


def log_error(where, text):
    try:
        with open(ERRORS, "a", encoding="utf-8") as f:
            f.write("%s  %s\n%s\n" % (time.strftime("%Y-%m-%d %H:%M"), where, text))
    except OSError:
        pass
