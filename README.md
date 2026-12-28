# <img src="https://raw.githubusercontent.com/Lahrenheit/dw8xl-dlc-tool/refs/heads/main/icon/icon.ico" width="50" height="50"/> DW8XL DLC Tool v2.0.18

![Stars](https://img.shields.io/github/stars/Lahrenheit/dw8xl-dlc-tool?style=flat&label=Stars&color=ff69b4) ![Forks](https://img.shields.io/github/forks/Lahrenheit/dw8xl-dlc-tool?style=flat&label=Forks&color=orange) ![Watchers](https://img.shields.io/github/watchers/Lahrenheit/dw8xl-dlc-tool?style=flat&label=Watchers&color=blue)
![Tamaño del repo](https://img.shields.io/github/repo-size/Lahrenheit/dw8xl-dlc-tool?style=flat) ![Última versión](https://img.shields.io/github/v/release/Lahrenheit/dw8xl-dlc-tool?style=flat&color=success)
![Descargas totales](https://img.shields.io/github/downloads/Lahrenheit/dw8xl-dlc-tool/total?style=flat&color=blue)
[![License](https://img.shields.io/github/license/Lahrenheit/dw8xl-dlc-tool?color=6b34db)](LICENSE)
[![Donate](https://tinyurl.com/2fjj49ru)](http://tinyurl.com/lahrenheit)

**Español** · [English](README.en.md) · [繁體中文](README.zh-TW.md) · [简体中文](README.zh-CN.md) · [日本語](README.ja.md)

Herramienta para hacer, instalar y corregir DLC no oficiales de **Dynasty Warriors 8: Xtreme Legends** y **Empires** (PC). Es una versión nueva, hecha desde cero en Python, de la vieja herramienta china de DLC.

![DW8XL DLC Tool](manual/img/es/dlc.webp)

**Lahrenheit** · [GitHub](https://github.com/Lahrenheit/dw8xl-dlc-tool) · [Cambios](CHANGELOG.md) · Interfaz en español, inglés, chino tradicional, chino simplificado y japonés · Tema claro, oscuro o del sistema

## Qué hace

| Pestaña | Para qué sirve |
| --- | --- |
| **Mods** | Instala un DLC no oficial desde su carpeta o desde un ZIP, 7Z o RAR. Avisa qué falta y con qué choca, y puede pasar los trajes que chocan a números libres. Activa, desactiva y desinstala, y deja todo como estaba. También revisa la carpeta `RES`, la copia y la restaura. |
| **DLC** | Abre los archivos de control de `RES`: trajes, música, armas, animales y fondos. Agrega trajes, música (también OGG, y se puede escuchar antes), fondos desde una imagen y armas a partir de otra. Cambia nombres, personajes y números, corrige errores, muestra qué números están libres y exporta el DLC como ZIP para compartirlo. |
| **DLC: traducir a inglés** | Convierte archivos japoneses (`J`) o chinos (`T`) a inglés (`E`), con sus nombres y datos. |
| **Trajes** | Las listas internas del juego, leídas y guardadas directo en él: trajes por personaje con vista 3D, casillas 1 a 48 y biblioteca del 49 en adelante. Para agregar un traje como DLC se usa la pestaña DLC. |
| **Vista 3D** | Cada traje, arma o animal con sus texturas, poses y movimientos del juego para los personajes, focos de luz que se mueven y fotos en PNG con fondo transparente o del color que elijas. |
| **Escena** | Hasta 12 personajes en una misma foto, cada uno con el traje, la pose y el arma que elijas, con luces propias y fondo a elección, incluidos los escenarios del juego y de sus DLC. Con el pasto y las antorchas del juego, clima, animales que caminan y corren, y animaciones. Las texturas de los escenarios se pueden cambiar y compartir como mod. |
| **Datos del juego** | Extrae e importa archivos de `LINKDATA`, reemplaza texturas con DDS o PNG (en los modelos se ven antes de guardar) y guarda una copia de cada archivo reemplazado. También convierte audio entre OGG, KVS y BIN. |
| **Partidas** | Convierte `save.dat` entre la versión inglesa y la china, y edita nivel, atributos y escenarios. |

Al crear un DLC, el programa evita los números de los DLC oficiales y de los packs más conocidos, estén o no en tu `RES`: así no hay repetidos ni archivos reemplazados.

## Manual

El [manual completo](docs/MANUAL.md) explica cada función paso a paso, con capturas. También se abre desde el programa desde **Ayuda > Manual**, en el idioma de la interfaz y sin conexión.

## Capturas

| | |
| :---: | :---: |
| ![Casillas libres y usadas de cada personaje](manual/img/es/slots.webp) | ![Trajes por personaje, con vista 3D](manual/img/es/costumes.webp) |
| Casillas libres y usadas de cada personaje | Trajes por personaje, con vista 3D |
| ![Mods: instalar, activar y desinstalar](manual/img/es/mods.webp) | ![Pasar un DLC japonés o chino a inglés](manual/img/es/translate.webp) |
| Mods: instalar, activar y desinstalar | Pasar un DLC japonés o chino a inglés |
| ![Partidas: convertir y editar](manual/img/es/saves.webp) | ![Tema claro](manual/img/es/light.webp) |
| Partidas: convertir y editar | Tema claro |
| ![Una escena con cuatro personajes](manual/img/es/scene.webp) | ![Personajes en un escenario del juego](manual/img/es/stage.webp) |
| Una escena con cuatro personajes | Personajes en un escenario del juego |

## Cómo usarla

1. Hacé una copia de la carpeta del juego.
2. Abrí `DW8XL DLC Tool.exe`, o `DW8XL DLC Tool.bat` si usás la versión portable o el código.
3. Elegí la carpeta del juego, donde está `LINKDATA.IDX`.
4. Seguí el tutorial. Sale al abrir hasta que marques **No volver a mostrar**, y vuelve desde **Ayuda > Tutorial**.

La ventana se abre con Edge o Chrome, sin conexión a internet: el programa solo escucha en tu propia PC. Al cerrarla, termina solo a los pocos minutos.

**Requisitos:** Windows 10 u 11. Para usar el código, Python 3.10 o más nuevo, sin otras dependencias.

## Por qué se cierra el juego al renombrar un archivo de J a E

Un archivo `E` lleva tres nombres por ítem (inglés, francés y alemán) y los `J` y `T` llevan uno solo. Si solo se cambia la letra, los nombres salen vacíos o el programa que lo lee se cierra. La parte **Traducir a inglés** de la pestaña DLC convierte el archivo de verdad y también repara los que ya fueron renombrados.

## Copias de seguridad

- `DLC Tool backups`, en la carpeta del juego: cada archivo de `LINKDATA` antes de ser reemplazado, y las copias de `RES` que hagas desde el tutorial.
- `DLC Tool mods`, al lado de `RES`: lo que hace falta para desinstalar cada mod.
- `.bak`: la primera versión de cada archivo editado.
- Al lado del programa (el `.exe`, o el `.bat` en la versión portable): `settings.json`, `save_keys.json`, `known_dlcs.json`, `scenes.json`, `thumbs` y, si hubo errores, `dlc_tool_error.txt`.

## Compilar el .exe

Con Python 3.10 a 3.13 instalado, doble clic en `build_exe.bat`. El resultado es un solo archivo, `dist\DW8XL DLC Tool.exe`. La versión se cambia en `APP_VER`, dentro de `app\dlctool\__init__.py`, y el icono en la carpeta `icon`.

## Límites conocidos

- El juego admite 48 trajes por personaje. Del 49 en adelante quedan en la biblioteca.
- Los nombres admiten hasta 63 letras; hasta 39 es lo más seguro.
- Las armas nuevas parten de una que ya existe: el tipo, los movimientos y la fuerza no se pueden cambiar. Los números ofrecidos (armas 5220 a 5227, animales libres entre 1482 y 1495) siguen a los oficiales y todavía no están probados en el juego.
- La clave de las partidas japonesas no viene incluida: la herramienta la aprende con cualquier `save.dat` japonés.
- En Empires todavía no se pueden agregar equipos ni colores de capa, solo verlos.

## Agregar un idioma

Los textos están en `app\ui\lang.js`, una línea por frase. Se agrega una columna ahí y el idioma en `LANGUAGES`, en `app\ui\app.js`.

**Se busca ayuda con el chino y el japonés:** los textos del programa y del manual no los revisó ninguna persona que hable esos idiomas. Si encontrás un error, contalo en [Issues](https://github.com/Lahrenheit/dw8xl-dlc-tool/issues).

## Licencia

El código tiene licencia [MIT](LICENSE). `app/data/dat_8384.sz` y la lista de nombres de trajes vienen de herramientas y listas hechas por la comunidad.

## Créditos

- **Lahrenheit**
- 真三国无双7辅助工具: la herramienta original, de donde sale el formato de los DLC.
- 凉宫全功能修改器: ubicación de los datos de personajes en la partida.
- [Project-G1M](https://github.com/Joschuka/Project-G1M), de Joschuka: la referencia del formato de los movimientos.
- Los autores de la lista china de trajes por personaje y de los packs usados para probar.

Proyecto de fans, sin relación con KOEI TECMO. No incluye el juego ni sus DLC. Dynasty Warriors es una marca de KOEI TECMO GAMES.
