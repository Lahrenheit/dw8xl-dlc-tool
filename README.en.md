# <img src="https://raw.githubusercontent.com/Lahrenheit/dw8xl-dlc-tool/refs/heads/main/icon/icon.ico" width="50" height="50"/> DW8XL DLC Tool v2.0.18

![Stars](https://img.shields.io/github/stars/Lahrenheit/dw8xl-dlc-tool?style=flat&label=Stars&color=ff69b4) ![Forks](https://img.shields.io/github/forks/Lahrenheit/dw8xl-dlc-tool?style=flat&label=Forks&color=orange) ![Watchers](https://img.shields.io/github/watchers/Lahrenheit/dw8xl-dlc-tool?style=flat&label=Watchers&color=blue)
![Tamaño del repo](https://img.shields.io/github/repo-size/Lahrenheit/dw8xl-dlc-tool?style=flat) ![Última versión](https://img.shields.io/github/v/release/Lahrenheit/dw8xl-dlc-tool?style=flat&color=success)
![Descargas totales](https://img.shields.io/github/downloads/Lahrenheit/dw8xl-dlc-tool/total?style=flat&color=blue)
[![License](https://img.shields.io/github/license/Lahrenheit/dw8xl-dlc-tool?color=6b34db)](LICENSE)
[![Donate](https://tinyurl.com/2fjj49ru)](http://tinyurl.com/lahrenheit)

[Español](README.md) · **English** · [繁體中文](README.zh-TW.md) · [简体中文](README.zh-CN.md) · [日本語](README.ja.md)

A tool to make, install and fix unofficial DLC for **Dynasty Warriors 8: Xtreme Legends** and **Empires** (PC). It is a new version, written from scratch in Python, of the old Chinese DLC tool.

![DW8XL DLC Tool](manual/img/en/dlc.webp)

**Lahrenheit** · [GitHub](https://github.com/Lahrenheit/dw8xl-dlc-tool) · [Changes](CHANGELOG.en.md) · Interface in Spanish, English, Traditional Chinese, Simplified Chinese and Japanese · Light, dark or system theme

## What it does

| Tab | What it is for |
| --- | --- |
| **Mods** | Installs an unofficial DLC from its folder or from a ZIP, 7Z or RAR. It tells you what is missing and what clashes, and can move the costumes that clash to free numbers. Turns mods on and off and uninstalls them, leaving everything as it was. It also checks, copies and restores the `RES` folder. |
| **DLC** | Opens the control files in `RES`: costumes, music, weapons, animals and wallpapers. Adds costumes, music (OGG too, and you can listen first), wallpapers made from a picture, and weapons that start from another one. Edits names, characters and numbers, fixes errors, shows which numbers are free and exports the DLC as a ZIP to share. |
| **DLC: translate to English** | Converts Japanese (`J`) or Chinese (`T`) files to English (`E`), with their names and data. |
| **Costumes** | The lists inside the game, read and saved straight in it: costumes by character with a 3D view, slots 1 to 48, and a library for 49 and up. To add a costume as a DLC, use the DLC tab. |
| **3D view** | Each costume, weapon or animal with its textures, poses and motions of the game for the characters, movable lights and PNG photos with a transparent background or the color you choose. |
| **Scene** | Up to 12 characters in the same photo, each one with the costume, pose and weapon you choose, with its own lights and the background you choose, including the maps of the game and its DLC. With the grass and torches of the game, weather, animals that walk and run, and animations. The textures of the maps can be changed and shared as a mod. |
| **Game data** | Extracts and imports `LINKDATA` files, replaces textures with DDS or PNG files (on models you see them before saving), and keeps a copy of every file it replaces. It also converts audio between OGG, KVS and BIN. |
| **Saves** | Converts `save.dat` between the English and Chinese versions, and edits level, stats and stages. |

When you make a DLC, the program keeps away from the numbers of the official DLCs and the best known packs, whether or not they are in your `RES`, so nothing is repeated or replaced.

## Manual

The [full manual](docs/MANUAL.en.md) explains every feature step by step, with pictures. It also opens from the program from **Help > Manual**, in the language of the interface and offline.

## Screenshots

| | |
| :---: | :---: |
| ![Free and used costume slots](manual/img/en/slots.webp) | ![Costumes by character, with a 3D view](manual/img/en/costumes.webp) |
| Free and used costume slots | Costumes by character, with a 3D view |
| ![Mods: install, turn on and uninstall](manual/img/en/mods.webp) | ![Turning a Japanese or Chinese DLC into English](manual/img/en/translate.webp) |
| Mods: install, turn on and uninstall | Turning a Japanese or Chinese DLC into English |
| ![Saves: convert and edit](manual/img/en/saves.webp) | ![Light theme](manual/img/en/light.webp) |
| Saves: convert and edit | Light theme |
| ![A scene with four characters](manual/img/en/scene.webp) | ![Characters on a map of the game](manual/img/en/stage.webp) |
| A scene with four characters | Characters on a map of the game |

## How to use it

1. Make a copy of the game folder.
2. Open `DW8XL DLC Tool.exe`, or `DW8XL DLC Tool.bat` if you use the portable version or the source code.
3. Choose the game folder, where `LINKDATA.IDX` is.
4. Follow the tutorial. It opens with the program until you tick **Do not show this again**, and **Help > Tutorial** brings it back.

The window opens with Edge or Chrome and needs no internet: the program only listens on your own PC. After you close it, it ends by itself in a few minutes.

**Requirements:** Windows 10 or 11. To run the source code, Python 3.10 or newer, with no other dependencies.

## Why the game closes after renaming a file from J to E

An `E` file holds three names per item (English, French and German), while `J` and `T` files hold one. If only the letter is changed, the names come out empty or the program that reads the file closes. The **Translate to English** part of the DLC tab really converts the file, and it also repairs files that were already renamed.

## Backups

- `DLC Tool backups`, in the game folder: every `LINKDATA` file before it is replaced, and the copies of `RES` that you make from the tutorial.
- `DLC Tool mods`, next to `RES`: what is needed to uninstall each mod.
- `.bak`: the first version of every edited file.
- Next to the program (the `.exe`, or the `.bat` in the portable version): `settings.json`, `save_keys.json`, `known_dlcs.json`, `scenes.json`, `thumbs` and, if there were errors, `dlc_tool_error.txt`.

## Building the .exe

With Python 3.10 to 3.13 installed, double-click `build_exe.bat`. The result is a single file, `dist\DW8XL DLC Tool.exe`. Change the version in `APP_VER`, inside `app\dlctool\__init__.py`, and the icon in the `icon` folder.

## Known limits

- The game has room for 48 costumes per character. From 49 on they stay in the library.
- Names can have up to 63 letters; up to 39 is the safest.
- New weapons start from one that already exists: the type, moves and strength cannot be changed. The numbers offered (weapons 5220 to 5227, free animals between 1482 and 1495) come after the official ones and have not been tried in the game yet.
- The key for Japanese saves is not included: the tool learns it from any Japanese `save.dat`.
- For Empires, equipment and coat colors can be viewed but not added yet.

## Adding a language

The texts are in `app\ui\lang.js`, one line per sentence. Add a column there and the language to `LANGUAGES` in `app\ui\app.js`.

**Help wanted with Chinese and Japanese:** nobody who speaks those languages has checked the texts of the program and the manual. If you find a mistake, please report it in [Issues](https://github.com/Lahrenheit/dw8xl-dlc-tool/issues).

## License

The code is under the [MIT](LICENSE) license. `app/data/dat_8384.sz` and the list of costume names come from tools and lists made by the community.

## Credits

- **Lahrenheit**
- 真三国无双7辅助工具: the original tool, the source of the DLC format.
- 凉宫全功能修改器: where the character data is in the save file.
- [Project-G1M](https://github.com/Joschuka/Project-G1M), by Joschuka: the reference for the format of the motions.
- The authors of the Chinese list of costumes by character and of the packs used for testing.

A fan project, not related to KOEI TECMO. It does not include the game or its DLC. Dynasty Warriors is a trademark of KOEI TECMO GAMES.
