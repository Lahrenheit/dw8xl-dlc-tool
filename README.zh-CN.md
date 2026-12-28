# <img src="https://raw.githubusercontent.com/Lahrenheit/dw8xl-dlc-tool/refs/heads/main/icon/icon.ico" width="50" height="50"/> DW8XL DLC Tool v2.0.18

![Stars](https://img.shields.io/github/stars/Lahrenheit/dw8xl-dlc-tool?style=flat&label=Stars&color=ff69b4) ![Forks](https://img.shields.io/github/forks/Lahrenheit/dw8xl-dlc-tool?style=flat&label=Forks&color=orange) ![Watchers](https://img.shields.io/github/watchers/Lahrenheit/dw8xl-dlc-tool?style=flat&label=Watchers&color=blue)
![Tamaño del repo](https://img.shields.io/github/repo-size/Lahrenheit/dw8xl-dlc-tool?style=flat) ![Última versión](https://img.shields.io/github/v/release/Lahrenheit/dw8xl-dlc-tool?style=flat&color=success)
![Descargas totales](https://img.shields.io/github/downloads/Lahrenheit/dw8xl-dlc-tool/total?style=flat&color=blue)
[![License](https://img.shields.io/github/license/Lahrenheit/dw8xl-dlc-tool?color=6b34db)](LICENSE)
[![Donate](https://tinyurl.com/2fjj49ru)](http://tinyurl.com/lahrenheit)

[Español](README.md) · [English](README.en.md) · [繁體中文](README.zh-TW.md) · **简体中文** · [日本語](README.ja.md)

用于制作、安装和修正**真・三国无双７ 猛将传**与**帝王传**（PC）非官方 DLC 的工具。这是旧版中文 DLC 工具的全新版本，以 Python 从头编写。

![DW8XL DLC Tool](manual/img/zh-CN/dlc.webp)

**Lahrenheit** · [GitHub](https://github.com/Lahrenheit/dw8xl-dlc-tool) · [更新记录](CHANGELOG.en.md) · 界面语言：西班牙文、英文、繁体中文、简体中文、日文 · 浅色、深色或跟随系统主题

## 功能

| 标签页 | 用途 |
| --- | --- |
| **模组** | 从文件夹或 ZIP、7Z、RAR 安装非官方 DLC。会告知缺少的文件与冲突，并可将冲突的服装移至可用的编号。可启用、停用与卸载，并恢复原状。也可检查、复制与还原 `RES` 文件夹。 |
| **DLC** | 打开 `RES` 中的控制文件：服装、音乐、武器、动物和壁纸。可添加服装、音乐（支持 OGG，可先试听）、由图片制作的壁纸，以及以现有武器为基础的新武器。可变更名称、武将与编号、修正错误、显示可用的编号，并将 DLC 导出为 ZIP 分享。 |
| **DLC：翻译为英文** | 将日文（`J`）或中文（`T`）文件转换为英文（`E`），包含名称与数据。 |
| **服装** | 游戏内部的清单，直接从游戏读取并保存：依武将查看服装，附 3D 预览，1 到 48 号栏位，49 号以后存放于收藏库。若要以 DLC 形式添加服装，请使用 DLC 标签页。 |
| **3D 查看** | 查看每套服装、武器或动物及其贴图，武将可切换姿势与游戏动作，可移动灯光，并可拍成 PNG 照片，背景可为透明或自选颜色。 |
| **场景** | 最多 12 位武将同框拍照，可分别选择服装、姿势与武器，并设置灯光与背景，也可使用游戏与 DLC 中的场景。包含游戏中的草与火把、天气、会行走与奔跑的动物，以及动画。场景贴图可以更换，并作为模组分享。 |
| **游戏数据** | 提取和导入 `LINKDATA` 文件、以 DDS 或 PNG 替换贴图（模型可在保存前预览），并为每个被替换的文件保留备份。也能在 OGG、KVS 和 BIN 之间转换音频。 |
| **存档** | 在英文版与中文版之间转换 `save.dat`，并可编辑等级、能力值和关卡。 |

制作 DLC 时，程序会避开官方 DLC 与常见模组包的编号（无论是否在你的 `RES` 中），不会重复或替换文件。

## 手册

[完整手册](docs/MANUAL.zh-CN.md)以图文逐步说明每项功能。也可在程序中从**说明 > 手册**，以界面语言离线打开。

## 界面截图

| | |
| :---: | :---: |
| ![每位武将的已用与空闲服装栏位](manual/img/zh-CN/slots.webp) | ![按武将查看服装，附 3D 预览](manual/img/zh-CN/costumes.webp) |
| 每位武将的已用与空闲服装栏位 | 按武将查看服装，附 3D 预览 |
| ![模组：安装、启用与卸载](manual/img/zh-CN/mods.webp) | ![将日文或中文 DLC 转为英文](manual/img/zh-CN/translate.webp) |
| 模组：安装、启用与卸载 | 将日文或中文 DLC 转为英文 |
| ![存档：转换与编辑](manual/img/zh-CN/saves.webp) | ![浅色主题](manual/img/zh-CN/light.webp) |
| 存档：转换与编辑 | 浅色主题 |
| ![四位武将的场景](manual/img/zh-CN/scene.webp) | ![站在游戏场景中的武将](manual/img/zh-CN/stage.webp) |
| 四位武将的场景 | 站在游戏场景中的武将 |

## 使用方式

1. 先备份游戏文件夹。
2. 打开 `DW8XL DLC Tool.exe`；若使用免安装版或源代码，请打开 `DW8XL DLC Tool.bat`。
3. 选择 `LINKDATA.IDX` 所在的游戏文件夹。
4. 按照教程操作。勾选**不再显示**之前，每次打开都会出现；从**说明 > 教学**可再次查看。

窗口以 Edge 或 Chrome 打开，不需要网络：程序只在你自己的电脑上运行。关闭窗口后，程序会在几分钟内自动结束。

**系统要求：** Windows 10 或 11。运行源代码需要 Python 3.10 以上，无需其他依赖。

## 为什么将文件从 J 改名为 E 后游戏会关闭

`E` 文件每个项目有三个名称（英文、法文、德文），而 `J` 和 `T` 只有一个。只改字母的话，名称会变成空白，或读取它的程序会关闭。DLC 标签页的**翻译为英文**会真正转换文件，也能修复已改名的文件。

## 备份

- `DLC Tool backups`（游戏文件夹内）：每个 `LINKDATA` 文件被替换前的副本，以及你在教学中创建的 `RES` 副本。
- `DLC Tool mods`（`RES` 旁）：卸载各模组所需的数据。
- `.bak`：每个编辑过的文件的最初版本。
- 程序旁（`.exe`，或便携版的 `.bat`）：`settings.json`、`save_keys.json`、`known_dlcs.json`、`scenes.json`、`thumbs`，出错时还有 `dlc_tool_error.txt`。

## 编译 .exe

安装 Python 3.10 到 3.13 后，双击 `build_exe.bat`。结果是单一文件 `dist\DW8XL DLC Tool.exe`。版本在 `app\dlctool\__init__.py` 的 `APP_VER` 变更，图标则在 `icon` 文件夹。

## 已知限制

- 游戏中每位武将最多 48 套服装，49 号以后保留在收藏库。
- 英文名称最多 63 个字符，39 个以内最安全。中文每个字算 2 个。
- 新武器须以现有武器为基础，无法变更类型、招式与威力。所列编号（武器 5220 至 5227，动物 1482 至 1495 中的空号）接在官方编号之后，尚未在游戏中测试。
- 未附日文版存档的密钥：提供任一日文版 `save.dat`，工具即可学会。
- 帝王传的装备与披风颜色目前只能查看，无法添加。

## 添加语言

文本位于 `app\ui\lang.js`，每句一行。在该处添加一列，并在 `app\ui\app.js` 的 `LANGUAGES` 加入语言即可。

**征求中文与日文校对**：程序与手册的文字尚未经母语人士检查。若发现错误，欢迎在 [Issues](https://github.com/Lahrenheit/dw8xl-dlc-tool/issues) 反馈。

## 授权

代码采用 [MIT](LICENSE) 授权。`app/data/dat_8384.sz` 与服装名称清单来自社群制作的工具与清单。

## 致谢

- **Lahrenheit**
- 真三国无双7辅助工具：原始工具，DLC 格式的来源。
- 凉宫全功能修改器：存档中武将数据的位置。
- [Project-G1M](https://github.com/Joschuka/Project-G1M)（Joschuka）：动作文件格式的参考资料。
- 各武将服装清单以及测试用模组的作者。

这是爱好者项目，与 KOEI TECMO 无关，不含游戏本体及其 DLC。Dynasty Warriors 是 KOEI TECMO GAMES 的商标。
