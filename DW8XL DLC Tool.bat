@echo off
cd /d "%~dp0"
rem Portable: usa el Python de la carpeta runtime. Desde el codigo de GitHub: usa el Python instalado.
if exist runtime\python.exe (
  start "DLC Tool" /min runtime\python.exe -B app\main.py
  exit /b
)
if not exist app\main.py (
  echo Extract the whole ZIP to a folder first, then open this file again.
  pause
  exit /b
)
for %%C in ("py -3" python3 python) do (
  %%~C -c "import sys; sys.exit(sys.version_info[:2] < (3,10))" >nul 2>&1 && (
    start "DLC Tool" /min %%~C -B app\main.py
    exit /b
  )
)
echo Python 3.10 or newer was not found. Get it from https://www.python.org/downloads/
pause
