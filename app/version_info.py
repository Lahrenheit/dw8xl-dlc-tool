"""Details of the .exe (right click > Properties > Details). build_exe.bat runs:
python app\\version_info.py version_info.txt        and gives the file to PyInstaller."""
import os
import re
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from dlctool import APP_AUTHOR, APP_NAME, APP_VER, FILE_NAME, REPO_URL  # noqa: E402

TEXT = """VSVersionInfo(
  ffi=FixedFileInfo(filevers=%(n)r, prodvers=%(n)r, mask=0x3F, flags=0x0, OS=0x40004, fileType=0x1, subtype=0x0, date=(0, 0)),
  kids=[
    StringFileInfo([StringTable('040904B0', [
      StringStruct('CompanyName', %(a)r),
      StringStruct('FileDescription', 'DW8XL DLC Tool for Dynasty Warriors 8 (Xtreme Legends / Empires)'),
      StringStruct('FileVersion', %(v)r),
      StringStruct('InternalName', %(f)r),
      StringStruct('LegalCopyright', %(c)r),
      StringStruct('OriginalFilename', %(e)r),
      StringStruct('ProductName', %(p)r),
      StringStruct('ProductVersion', %(v)r),
      StringStruct('Comments', %(u)r)])]),
    VarFileInfo([VarStruct('Translation', [0x0409, 1200])])
  ]
)
"""


def text():
    parts = [int(x) for x in re.findall(r"\d+", APP_VER)][:4]
    name = FILE_NAME
    return TEXT % {"n": tuple(parts + [0] * (4 - len(parts))), "a": APP_AUTHOR, "v": APP_VER, "f": name,
                   "c": "%s - %s" % (APP_AUTHOR, REPO_URL), "e": name + ".exe", "p": "%s %s" % (APP_NAME, APP_VER), "u": REPO_URL}


if __name__ == "__main__":
    if sys.argv[1:] == ["--name"]:
        print(FILE_NAME)
    else:
        with open(sys.argv[1], "w", encoding="utf-8") as f:
            f.write(text())
