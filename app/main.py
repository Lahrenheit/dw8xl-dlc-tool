import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from dlctool.paths import bring_old  # noqa: E402

bring_old()                                     # before the settings are read
from dlctool.server import main  # noqa: E402

main()
