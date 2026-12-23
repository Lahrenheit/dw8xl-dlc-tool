"""Take back the last changes of a control file, with the D files that each change made, moved or replaced.
It lasts until the program closes: the copies are in a temporary folder."""
import atexit
import os
import shutil
import tempfile

from .formats import ToolError

LEVELS = 20


def _sign(path):
    try:
        s = os.stat(path)
        return s.st_mtime_ns, s.st_size
    except OSError:
        return None


def _list(folder):
    out = {}
    for d in (folder, os.path.join(folder, "removed")):
        try:
            with os.scandir(d) as it:
                out.update({e.path: (e.stat().st_mtime_ns, e.stat().st_size) for e in it if e.is_file()})
        except OSError:
            continue
    return out


class Change:
    """One change: what was there before and what is there after."""
    def __init__(self, base, folder, label, paths):
        self.dir = tempfile.mkdtemp(dir=base)
        self.folder, self.label, self.saved, self.after = folder, label, {}, {}
        for p in paths:                         # what the change may replace, move or delete
            if os.path.isfile(p):
                self.saved[p] = os.path.join(self.dir, "%d" % len(self.saved))
                shutil.copy2(p, self.saved[p])
        self.before = _list(folder)
        self.before.update({p: _sign(p) for p in self.saved})

    def close(self):
        now = _list(self.folder)
        now.update({p: _sign(p) for p in self.saved})
        self.after = {p: now.get(p) for p in {*now, *self.before} if now.get(p) != self.before.get(p)}
        self.saved = {p: c for p, c in self.saved.items() if p in self.after}

    def back(self):
        for p in self.after:
            if p in self.saved:
                shutil.copy2(self.saved[p], p)
            elif os.path.exists(p):
                os.remove(p)

    def forget(self):
        shutil.rmtree(self.dir, ignore_errors=True)


class Undo:
    def __init__(self):
        self.base, self.stacks = None, {}

    def start(self, control, label, paths=()):
        if not self.base:
            self.base = tempfile.mkdtemp(prefix="dlctool_undo_")
            atexit.register(shutil.rmtree, self.base, True)
        return Change(self.base, os.path.dirname(os.path.abspath(control)), label, [control, *paths])

    def keep(self, control, change):
        change.close()
        # a file that changed without a copy cannot come back, so neither can the ones before it
        if any(change.before.get(p) and p not in change.saved for p in change.after if not p.endswith(".bak")):
            change.forget()
            return self.clear(control)
        if not change.after:
            return change.forget()
        stack = self.stacks.setdefault(control, [])
        stack.append(change)
        if len(stack) > LEVELS:
            stack.pop(0).forget()

    def fail(self, change):
        """The change did not finish: leave everything as it was."""
        change.close()
        try:
            change.back()
        finally:
            change.forget()

    def clear(self, control):
        for c in self.stacks.pop(control, []):
            c.forget()

    def last(self, control):
        stack = self.stacks.get(control)
        return stack[-1].label if stack else None

    def undo(self, control):
        if not self.last(control):
            raise ToolError("There is nothing to undo")
        change = self.stacks[control][-1]
        if any(_sign(p) != s for p, s in change.after.items() if not p.endswith(".bak")):
            self.clear(control)
            raise ToolError("Some of those files changed later, so that change cannot be undone")
        try:
            change.back()
        except OSError as e:
            raise ToolError("Cannot undo (%s). Close the game and try again." % (e.strerror or e))
        self.stacks[control].pop().forget()
        return change.label
