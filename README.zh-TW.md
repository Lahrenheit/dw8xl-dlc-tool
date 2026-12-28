## <img src="https://raw.githubusercontent.com/Lahrenheit/dw8xl-dlc-tool/refs/heads/main/icon/icon.ico" width="50" height="50"/> DW8XL DLC Tool v2.0.18

![Stars](https://img.shields.io/github/stars/Lahrenheit/dw8xl-dlc-tool?style=flat&label=Stars&color=ff69b4) ![Forks](https://img.shields.io/github/forks/Lahrenheit/dw8xl-dlc-tool?style=flat&label=Forks&color=orange) ![Watchers](https://img.shields.io/github/watchers/Lahrenheit/dw8xl-dlc-tool?style=flat&label=Watchers&color=blue)
![Tamaño del repo](https://img.shields.io/github/repo-size/Lahrenheit/dw8xl-dlc-tool?style=flat) ![Última versión](https://img.shields.io/github/v/release/Lahrenheit/dw8xl-dlc-tool?style=flat&color=success)
![Descargas totales](https://img.shields.io/github/downloads/Lahrenheit/dw8xl-dlc-tool/total?style=flat&color=blue)
[![License](https://img.shields.io/github/license/Lahrenheit/dw8xl-dlc-tool?color=6b34db)](LICENSE)
[![Donate](https://tinyurl.com/2fjj49ru)](http://tinyurl.com/lahrenheit)

[Español](README.md) · [English](README.en.md) · **繁體中文** · [简体中文](README.zh-CN.md) · [日本語](README.ja.md)

用於製作、安裝和修正**真・三國無雙７ 猛將傳**與**帝王傳**（PC）非官方 DLC 的工具。這是舊版中文 DLC 工具的全新版本，以 Python 從頭編寫。

![DW8XL DLC Tool](manual/img/zh-TW/dlc.webp)

**Lahrenheit** · [GitHub](https://github.com/Lahrenheit/dw8xl-dlc-tool) · [更新紀錄](CHANGELOG.en.md) · 介面語言：西班牙文、英文、繁體中文、簡體中文、日文 · 淺色、深色或跟隨系統主題

## 功能

| 分頁 | 用途 |
| --- | --- |
| **模組** | 從資料夾或 ZIP、7Z、RAR 安裝非官方 DLC。會告知缺少的檔案與衝突，並可將衝突的服裝移至可用的編號。可啟用、停用與解除安裝，並恢復原狀。也可檢查、複製與還原 `RES` 資料夾。 |
| **DLC** | 開啟 `RES` 中的控制檔：服裝、音樂、武器、動物和桌布。可新增服裝、音樂（支援 OGG，可先試聽）、由圖片製作的桌布，以及以現有武器為基礎的新武器。可變更名稱、武將與編號、修正錯誤、顯示可用的編號，並將 DLC 匯出為 ZIP 分享。 |
| **DLC：翻譯為英文** | 將日文（`J`）或中文（`T`）檔案轉換為英文（`E`），包含名稱與資料。 |
| **服裝** | 遊戲內部的清單，直接從遊戲讀取並儲存：依武將檢視服裝，附 3D 預覽，1 到 48 號欄位，49 號以後存放於收藏庫。若要以 DLC 形式新增服裝，請使用 DLC 分頁。 |
| **3D 檢視** | 檢視每套服裝、武器或動物及其貼圖，武將可切換姿勢與遊戲動作，可移動燈光，並可拍成 PNG 照片，背景可為透明或自選顏色。 |
| **場景** | 最多 12 位武將同框拍照，可分別選擇服裝、姿勢與武器，並設定燈光與背景，也可使用遊戲與 DLC 中的場景。包含遊戲中的草與火把、天氣、會行走與奔跑的動物，以及動畫。場景貼圖可以更換，並作為模組分享。 |
| **遊戲資料** | 擷取和匯入 `LINKDATA` 檔案、以 DDS 或 PNG 取代貼圖（模型可在儲存前預覽），並為每個被取代的檔案保留備份。也能在 OGG、KVS 和 BIN 之間轉換音訊。 |
| **存檔** | 在英文版與中文版之間轉換 `save.dat`，並可編輯等級、能力值和關卡。 |

製作 DLC 時，程式會避開官方 DLC 與常見模組包的編號（無論是否在您的 `RES` 中），不會重複或取代檔案。

## 手冊

[完整手冊](docs/MANUAL.zh-TW.md)以圖文逐步說明每項功能。也可在程式中從**說明 > 手冊**，以介面語言離線開啟。

## 畫面截圖

| | |
| :---: | :---: |
| ![每位武將的已用與空閒服裝欄位](manual/img/zh-TW/slots.webp) | ![依武將檢視服裝，附 3D 預覽](manual/img/zh-TW/costumes.webp) |
| 每位武將的已用與空閒服裝欄位 | 依武將檢視服裝，附 3D 預覽 |
| ![模組：安裝、啟用與解除安裝](manual/img/zh-TW/mods.webp) | ![將日文或中文 DLC 轉為英文](manual/img/zh-TW/translate.webp) |
| 模組：安裝、啟用與解除安裝 | 將日文或中文 DLC 轉為英文 |
| ![存檔：轉換與編輯](manual/img/zh-TW/saves.webp) | ![淺色主題](manual/img/zh-TW/light.webp) |
| 存檔：轉換與編輯 | 淺色主題 |
| ![四位武將的場景](manual/img/zh-TW/scene.webp) | ![站在遊戲場景中的武將](manual/img/zh-TW/stage.webp) |
| 四位武將的場景 | 站在遊戲場景中的武將 |

## 使用方式

1. 先備份遊戲資料夾。
2. 開啟 `DW8XL DLC Tool.exe`；若使用免安裝版或原始碼，請開啟 `DW8XL DLC Tool.bat`。
3. 選擇 `LINKDATA.IDX` 所在的遊戲資料夾。
4. 依照教學操作。勾選**不再顯示**之前，每次開啟都會出現；從**說明 > 教學**可再次查看。

視窗以 Edge 或 Chrome 開啟，不需要網路：程式只在您自己的電腦上運作。關閉視窗後，程式會在幾分鐘內自動結束。

**系統需求：** Windows 10 或 11。執行原始碼需要 Python 3.10 以上，無其他相依套件。

## 為什麼將檔案從 J 改名為 E 後遊戲會關閉

`E` 檔案每個項目有三個名稱（英文、法文、德文），而 `J` 和 `T` 只有一個。只改字母的話，名稱會變成空白，或讀取它的程式會關閉。DLC 分頁的**翻譯為英文**會真正轉換檔案，也能修復已改名的檔案。

## 備份

- `DLC Tool backups`（遊戲資料夾內）：每個 `LINKDATA` 檔案被取代前的副本，以及您在教學中建立的 `RES` 副本。
- `DLC Tool mods`（`RES` 旁）：解除安裝各模組所需的資料。
- `.bak`：每個編輯過的檔案的最初版本。
- 程式旁（`.exe`，或免安裝版的 `.bat`）：`settings.json`、`save_keys.json`、`known_dlcs.json`、`scenes.json`、`thumbs`，發生錯誤時還有 `dlc_tool_error.txt`。

## 編譯 .exe

安裝 Python 3.10 到 3.13 後，按兩下 `build_exe.bat`。結果是單一檔案 `dist\DW8XL DLC Tool.exe`。版本在 `app\dlctool\__init__.py` 的 `APP_VER` 變更，圖示則在 `icon` 資料夾。

## 已知限制

- 遊戲中每位武將最多 48 套服裝，49 號以後保留在收藏庫。
- 英文名稱最多 63 個字元，39 個以內最安全。中文每個字算 2 個。
- 新武器須以現有武器為基礎，無法變更類型、招式與威力。所列編號（武器 5220 至 5227，動物 1482 至 1495 中的空號）接在官方編號之後，尚未在遊戲中測試。
- 未附日文版存檔的金鑰：提供任一日文版 `save.dat`，工具即可學會。
- 帝王傳的裝備與披風顏色目前只能檢視，無法新增。

## 新增語言

文字位於 `app\ui\lang.js`，每句一行。在該處新增一欄，並在 `app\ui\app.js` 的 `LANGUAGES` 加入語言即可。

**徵求中文與日文校對**：程式與手冊的文字尚未經母語人士檢查。若發現錯誤，歡迎在 [Issues](https://github.com/Lahrenheit/dw8xl-dlc-tool/issues) 回報。

## 授權

程式碼採用 [MIT](LICENSE) 授權。`app/data/dat_8384.sz` 與服裝名稱清單來自社群製作的工具與清單。

## 致謝

- **Lahrenheit**
- 真三国无双7辅助工具：原始工具，DLC 格式的來源。
- 凉宫全功能修改器：存檔中武將資料的位置。
- [Project-G1M](https://github.com/Joschuka/Project-G1M)（Joschuka）：動作檔案格式的參考資料。
- 各武將服裝清單以及測試用模組的作者。

這是愛好者專案，與 KOEI TECMO 無關，不含遊戲本體及其 DLC。Dynasty Warriors 是 KOEI TECMO GAMES 的商標。
