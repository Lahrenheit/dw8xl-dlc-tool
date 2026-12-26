@echo off
setlocal EnableDelayedExpansion
rem ==========================================================================
rem  build_exe.bat - crea DW8XL DLC Tool.exe con PyInstaller
rem  Resultado: dist\DW8XL DLC Tool.exe   (un solo archivo)
rem  Version:   APP_VER en app\dlctool\__init__.py (sale en las propiedades del .exe, no en el nombre)
rem  Icono:     el primer .ico de la carpeta "icon"
rem ==========================================================================
cd /d "%~dp0"

rem --- buscar un Python 3.10 - 3.13 (en ese orden de preferencia)
set PY=
for %%V in (3.13 3.12 3.11 3.10) do (
    if not defined PY (
        py -%%V -c "import sys" >nul 2>&1 && set "PY=py -%%V"
    )
)
if not defined PY (
    for %%C in (python3 python) do (
        if not defined PY (
            %%C -c "import sys; sys.exit(0 if (3,10) <= sys.version_info[:2] <= (3,13) else 1)" >nul 2>&1 && set "PY=%%C"
        )
    )
)
if not defined PY (
    echo.
    echo No se encontro Python 3.10 a 3.13.
    echo Instala Python 3.12 desde https://www.python.org/downloads/ ^(marca "Add python.exe to PATH"^)
    echo La carpeta runtime no sirve para compilar: es un Python recortado.
    if not defined CI pause
    exit /b 1
)
echo Usando Python: %PY%
%PY% --version

rem --- nombre y version
set NAME=
for /f "usebackq delims=" %%A in (`%PY% app\version_info.py --name`) do set "NAME=%%A"
if not defined NAME (
    echo No pude leer la version de app\dlctool\__init__.py
    if not defined CI pause
    exit /b 1
)
%PY% app\version_info.py version_info.txt
echo Nombre: %NAME%.exe

rem --- dependencias de compilacion (el programa no necesita ninguna)
%PY% -m pip install --upgrade pyinstaller
if errorlevel 1 (
    echo.
    echo pip fallo ^(ver el mensaje de arriba^). Hace falta pyinstaller para crear el .exe.
    if not defined CI pause
    exit /b 1
)

rem --- icono
set ICON_ARG=
for %%F in (icon\*.ico) do (
    if not defined ICON_ARG (
        set "ICON_ARG=--icon "%%~fF""
        echo Icono: %%~nxF
    )
)
if not defined ICON_ARG echo Sin icono: pone un .ico en la carpeta icon para usarlo.

rem --- compilar
if exist build rmdir /s /q build
%PY% -m PyInstaller --noconfirm --clean --onefile --windowed --name "%NAME%" ^
    !ICON_ARG! --version-file version_info.txt --paths app ^
    --add-data "app\ui;app\ui" --add-data "app\data;app\data" --add-data "manual;manual" ^
    --add-data "app\dlctool\glossary.json;app\dlctool" ^
    --exclude-module tkinter --exclude-module unittest --exclude-module pydoc ^
    app\main.py
if errorlevel 1 (
    echo.
    echo PyInstaller fallo ^(ver el mensaje de arriba^).
    if not defined CI pause
    exit /b 1
)
if exist build rmdir /s /q build
if exist "%NAME%.spec" del /q "%NAME%.spec"
if exist version_info.txt del /q version_info.txt

echo.
echo ==========================================================
echo  Listo: dist\%NAME%.exe
echo  Copialo a la carpeta que quieras: settings.json se guarda al lado.
echo ==========================================================
if not defined CI pause
