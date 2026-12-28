# <img src="https://raw.githubusercontent.com/Lahrenheit/dw8xl-dlc-tool/refs/heads/main/icon/icon.ico" width="50" height="50"/> DW8XL DLC Tool v2.0.18

![Stars](https://img.shields.io/github/stars/Lahrenheit/dw8xl-dlc-tool?style=flat&label=Stars&color=ff69b4) ![Forks](https://img.shields.io/github/forks/Lahrenheit/dw8xl-dlc-tool?style=flat&label=Forks&color=orange) ![Watchers](https://img.shields.io/github/watchers/Lahrenheit/dw8xl-dlc-tool?style=flat&label=Watchers&color=blue)
![Tamaño del repo](https://img.shields.io/github/repo-size/Lahrenheit/dw8xl-dlc-tool?style=flat) ![Última versión](https://img.shields.io/github/v/release/Lahrenheit/dw8xl-dlc-tool?style=flat&color=success)
![Descargas totales](https://img.shields.io/github/downloads/Lahrenheit/dw8xl-dlc-tool/total?style=flat&color=blue)
[![License](https://img.shields.io/github/license/Lahrenheit/dw8xl-dlc-tool?color=6b34db)](LICENSE)
[![Donate](https://tinyurl.com/2fjj49ru)](http://tinyurl.com/lahrenheit)

[Español](README.md) · [English](README.en.md) · [繁體中文](README.zh-TW.md) · [简体中文](README.zh-CN.md) · **日本語**

**真・三國無双７ 猛将伝**と**Empires**（PC版）の非公式DLCを作成・インストール・修正するツールです。中国語の旧DLCツールを、Pythonで一から作り直しました。

![DW8XL DLC Tool](manual/img/ja/dlc.webp)

**Lahrenheit** · [GitHub](https://github.com/Lahrenheit/dw8xl-dlc-tool) · [変更履歴](CHANGELOG.en.md) · 表示言語：スペイン語、英語、繁体字中国語、簡体字中国語、日本語 · テーマ：ライト、ダーク、システム

## できること

| タブ | 用途 |
| --- | --- |
| **MOD** | 非公式DLCをフォルダー、ZIP、7Z、RARからインストールします。足りないファイルや競合を知らせ、競合する衣装を空き番号に移せます。オン・オフの切り替えとアンインストールができ、元の状態に戻ります。`RES` フォルダーの点検、コピー、復元もできます。 |
| **DLC** | `RES` の制御ファイル（衣装、音楽、武器、動物、壁紙）を開きます。衣装、音楽（OGGも可、先に試聴できます）、画像から作る壁紙、既存の武器をもとにした武器を追加できます。名前、武将、番号の変更、エラーの修正、空き番号の確認、共有用のZIP書き出しもできます。 |
| **DLC：英語に翻訳** | 日本語（`J`）や中国語（`T`）のファイルを、名前とデータごと英語（`E`）に変換します。 |
| **衣装** | ゲーム内部のリストを、ゲームから直接読み込んで保存します。武将ごとの衣装を3Dで確認できます。枠は1～48、49以降はライブラリに保管します。衣装をDLCとして追加するにはDLCタブを使います。 |
| **3D表示** | 衣装、武器、動物をテクスチャ付きで表示します。武将はポーズやゲームのモーションを変えられ、動かせるライトを当てて、背景が透明または好きな色の写真をPNGで保存できます。 |
| **シーン** | 最大12人の武将を1枚の写真に。衣装、ポーズ、武器を1人ずつ選び、ライトと背景も決められます。背景にはゲームとDLCのステージも使えます。ゲームの草やたいまつ、天気、歩いたり走ったりする動物、アニメーションにも対応しています。ステージのテクスチャは変更でき、MODとして共有できます。 |
| **ゲームデータ** | `LINKDATA` のファイルの取り出しと取り込み、DDSやPNGによるテクスチャの置き換え（モデルは保存前に確認できます）ができます。置き換えるファイルは必ずバックアップします。音声をOGG、KVS、BINの間で変換することもできます。 |
| **セーブデータ** | `save.dat` を英語版と中国語版の間で変換し、レベル、能力値、ステージを編集できます。 |

DLCを作るとき、公式DLCと主なパックの番号は、`RES` にあるかどうかに関係なく避けます。重複や上書きは起きません。

## マニュアル

[マニュアル](docs/MANUAL.ja.md)で、すべての機能を画像つきで順に説明しています。プログラムの**ヘルプ > マニュアル**からも、画面の言語のままオフラインで開けます。

## スクリーンショット

| | |
| :---: | :---: |
| ![武将ごとの使用中・空きの衣装枠](manual/img/ja/slots.webp) | ![武将別の衣装と3D表示](manual/img/ja/costumes.webp) |
| 武将ごとの使用中・空きの衣装枠 | 武将別の衣装と3D表示 |
| ![MOD：導入、オン・オフ、削除](manual/img/ja/mods.webp) | ![日本語・中国語のDLCを英語に変換](manual/img/ja/translate.webp) |
| MOD：導入、オン・オフ、削除 | 日本語・中国語のDLCを英語に変換 |
| ![セーブデータの変換と編集](manual/img/ja/saves.webp) | ![ライトテーマ](manual/img/ja/light.webp) |
| セーブデータの変換と編集 | ライトテーマ |
| ![4人の武将のシーン](manual/img/ja/scene.webp) | ![ゲームのステージに立つ武将](manual/img/ja/stage.webp) |
| 4人の武将のシーン | ゲームのステージに立つ武将 |

## 使い方

1. ゲームフォルダーのコピーを取っておきます。
2. `DW8XL DLC Tool.exe` を開きます。ポータブル版やソースコードの場合は `DW8XL DLC Tool.bat` を開きます。
3. `LINKDATA.IDX` があるゲームフォルダーを選びます。
4. チュートリアルに沿って進めます。**次回から表示しない**にチェックを入れるまで起動時に表示され、**ヘルプ > チュートリアル**でいつでも開けます。

ウィンドウはEdgeかChromeで開きます。インターネットは不要で、プログラムは自分のPCの中だけで動きます。閉じると、数分後に自動で終了します。

**動作環境：** Windows 10または11。ソースコードから動かす場合はPython 3.10以降（ほかに必要なものはありません）。

## ファイル名をJからEに変えるとゲームが落ちる理由

`E` ファイルは項目ごとに3つの名前（英語、フランス語、ドイツ語）を持ちますが、`J` と `T` は1つだけです。文字だけ変えると、名前が空になったり、読み込んだプログラムが終了したりします。DLCタブの**英語に翻訳**はファイルを正しく変換し、すでに名前を変えたファイルも修復します。

## バックアップ

- `DLC Tool backups`（ゲームフォルダー内）：置き換える前の `LINKDATA` のファイルと、チュートリアルで作った `RES` のコピー。
- `DLC Tool mods`（`RES` の隣）：各MODのアンインストールに必要なデータ。
- `.bak`：編集したファイルの最初の版。
- プログラムの隣（`.exe`、ポータブル版では `.bat`）：`settings.json`、`save_keys.json`、`known_dlcs.json`、`scenes.json`、`thumbs`、エラーがあったときは `dlc_tool_error.txt`。

## .exeの作成

Python 3.10～3.13を入れて、`build_exe.bat` をダブルクリックします。`dist\DW8XL DLC Tool.exe` という1つのファイルができます。バージョンは `app\dlctool\__init__.py` の `APP_VER`、アイコンは `icon` フォルダーで変えられます。

## わかっている制限

- ゲームに入る衣装は武将ごとに48着までです。49以降はライブラリに残ります。
- 名前は半角63文字まで（全角は2文字分）。39文字までがいちばん安全です。
- 新しい武器は既存の武器をもとに作ります。種類、技、強さは変えられません。表示される番号（武器 5220～5227、動物 1482～1495 の空き）は公式の番号の後に続くもので、ゲームではまだ試していません。
- 日本語版セーブデータの鍵は入っていません。日本語版の `save.dat` を渡すとツールが学習します。
- Empiresの装備とマントの色は表示だけで、追加はまだできません。

## 言語の追加

テキストは `app\ui\lang.js` に1文1行で入っています。そこに列を追加し、`app\ui\app.js` の `LANGUAGES` に言語を加えます。

**中国語と日本語の確認にご協力ください**：プログラムとマニュアルの文章は、まだ母語話者の確認を受けていません。間違いを見つけたら、[Issues](https://github.com/Lahrenheit/dw8xl-dlc-tool/issues) でお知らせください。

## ライセンス

コードは [MIT](LICENSE) ライセンスです。`app/data/dat_8384.sz` と衣装名のリストは、コミュニティのツールとリストから使用しています。

## クレジット

- **Lahrenheit**
- 真三国无双7辅助工具：元のツール。DLCの形式はここからわかりました。
- 凉宫全功能修改器：セーブデータ内の武将データの位置。
- [Project-G1M](https://github.com/Joschuka/Project-G1M)（Joschuka）：モーションの形式の参考資料。
- 武将ごとの衣装リストと、テストに使ったMODの作者の皆さん。

ファンによるプロジェクトで、コーエーテクモとは関係ありません。ゲーム本体やDLCは含みません。真・三國無双およびDynasty Warriorsは株式会社コーエーテクモゲームスの商標です。
