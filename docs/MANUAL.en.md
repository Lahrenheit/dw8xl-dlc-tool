# DW8XL DLC Tool manual

[Español](MANUAL.md) · **English** · [繁體中文](MANUAL.zh-TW.md) · [简体中文](MANUAL.zh-CN.md) · [日本語](MANUAL.ja.md)

For Dynasty Warriors 8: Xtreme Legends and Empires (PC) · Version 2.0.18

## Contents

- [What it is and how to open it](#start)
- [The window](#window)
- [First steps](#first)
- [Mods: installing DLC made by others](#mods)
- [DLC: making and editing](#dlc)
- [Translate to English](#translate)
- [Costumes: the lists of the game](#costumes)
- [3D view and textures](#viewer)
- [Scene: several characters in one photo](#scene)
- [Maps of the game as background](#map)
- [Game data](#game)
- [Game data: audio and compression](#files)
- [Saves](#saves)
- [Where everything is kept](#backups)
- [If something fails](#problems)

<a id="start"></a>

## What it is and how to open it

DW8XL DLC Tool makes, installs and repairs unofficial DLC: costumes, music, wallpapers, weapons and animals. It also turns Japanese or Chinese DLC into English, changes textures and edits saves. It does not include the game or its DLC.

1. Extract the whole ZIP to a folder of your own, such as Documents. Do not use "Program Files": Windows does not let the program save its settings there.
2. Open `DW8XL DLC Tool.bat`, or the `.exe` if you built it. It opens in an Edge or Chrome window. There is nothing to install and it works offline.
3. When you close the window, the program ends by itself after a few minutes.

> You need Windows 10 or 11. Close the game before you change its files.

### Updating to a new version

Close the program and extract the new ZIP in the same place, over the folder. Your settings stay. To see if there is a new version, open **About** and click **Look for a new version**. You can also tick **Look for a new version when the program opens** there; it comes turned off. Nothing else uses the internet.

<a id="window"></a>

## The window

![The DLC tab with a costume selected. The 3D view is on the right.](../manual/img/en/dlc.webp)

*The DLC tab with a costume selected. The 3D view is on the right.*

- **Tabs**: each one does one job. This manual has a section for each tab.
- **Language and theme**: at the top right. There are five languages, and a light, dark or system theme.
- **Help**: a menu with **Tutorial** (four steps), **Manual** (it opens at the section of your tab) and **About** (version, date and link of the project).
- **Game folder**: the button at the far right. It shows the folder in use and lets you change it.

### Choosing files and folders

The window for choosing files belongs to the program, not to Windows. You can paste a path at the top and click **Go**, or use **Drives** to see the disks. It remembers the last folder of each task.

<a id="first"></a>

## First steps

1. Choose the game folder: it is the one with the file `LINKDATA.IDX`.
2. In the **Mods** tab, click **Copy RES now**. With that copy you can go back if something goes wrong.
3. Find the task you want below.

### Words you will see often

| Word | What it is |
| --- | --- |
| `RES` folder | Where the game keeps its DLC. |
| Control file | The list of what a DLC holds, such as `316880E.bin`. The number is its ID. |
| `D` file | The data of each item: model, music or picture, such as `D12824E.bin`. |
| Last letter | The language: `E` English (also French and German), `J` Japanese, `T` Chinese. The game reads only its own. |
| `LINKDATA` | The big file with the data of the original game. |
| RIGB | The file that moves the cloth and hair of a costume. |

<a id="mods"></a>

## Mods: installing DLC made by others

![Installed mods. The last one is off.](../manual/img/en/mods.webp)

*Installed mods. The last one is off.*

### Installing

1. Click **Install from a folder** and choose the folder of the mod, or **Install from ZIP, 7Z or RAR**.
2. Read the summary: what it holds, what is missing and what it clashes with. Nothing has changed yet.
3. Click **Install**. If the mod is Japanese or Chinese, the program offers to put it in English.

![The summary before installing a mod that clashes with another one.](../manual/img/en/install.webp)

*The summary before installing a mod that clashes with another one.*

| Note | What it means |
| --- | --- |
| **clash** | Another DLC in your `RES` uses the same number. **Install with free numbers** moves the costumes that clash to free numbers. Music, weapons and wallpapers do not move. |
| **possible clash** | It uses numbers of a known DLC that is not in your `RES`. It works, but it would clash if you install that one later. |
| **replaces** | One of your files is replaced. The old one is kept and comes back when you uninstall. |
| **can fail** | Files are missing or one is damaged. |
| **to repair** | The file is in another language or was renamed. Fix it in **Translate to English**. |

> If Windows cannot open a 7Z or RAR, extract it with 7-Zip and choose the folder.

### Turning off and uninstalling

- **Turn off** takes the mod out of `RES` and keeps its files. **Turn on** puts it back. If the game fails, turn mods off one by one to find the cause.
- **Uninstall** takes it out and brings back the files it had replaced.
- If you copied a mod by hand, install it again and tick the box about the files that are already in `RES`. Then you can uninstall it later.

### Checking and copying RES

- **Check my RES folder** looks for clashes, missing files and names that the game does not read. It changes nothing.
- **Copy RES now** makes a full copy. In the list of copies, **Restore** brings one back (it copies what you have now first) and **Delete** erases it for good.

### Maps with other textures

Map mods are installed in the same way, from a ZIP. They change the textures inside the game and keep the ones that were there. If two change the same one, the last one is seen. **Uninstall** brings back what was there before.

<a id="dlc"></a>

## DLC: making and editing

### Opening a control file

Choose the language to shorten the list, then the file. Click a row to see the model or wallpaper, or to hear the music. The problems that the program found are at the top. It also shows battles, stages, equipment and other kinds, but it does not add new ones.

### Making a new DLC

![The ID is checked while you type.](../manual/img/en/newfile.webp)

*The ID is checked while you type.*

1. Click **New control file**.
2. Choose the language of your game. For the English version it is `E`.
3. Keep the ID it offers or type another one with six digits. **Next free ID** finds a free one.
4. Click **Create**.

### Adding a costume

![Numbers that are in use or reserved cannot be chosen.](../manual/img/en/costume.webp)

*Numbers that are in use or reserved cannot be chosen.*

1. With the DLC open, click **Add costume**.
2. Choose the character and the number, from 9 to 48. The five Xtreme Legends characters use 25 to 48.
3. Type the name. Up to 39 letters is safe and the limit is 63.
4. Choose the data file (the model) and its RIGB. Without a RIGB, the most common one is used.
5. Click **Add costume**. It is saved in `RES` right away.

### Adding several costumes

![The costumes of a folder, before adding them.](../manual/img/en/many.webp)

*The costumes of a folder, before adding them.*

1. Click **Add several costumes** and choose the folder. It looks in the subfolders too.
2. Check the list. The character and the name come from the file names, and the numbers are free ones. Untick what you do not want.
3. Click **Add costumes**. They are added together, and undone together.

If a model has no RIGB, the most common one in your `RES` is used: almost all costumes share it.

### Adding music

![The number and the position come from a list of the free ones.](../manual/img/en/music.webp)

*The number and the position come from a list of the free ones.*

Click **Add music**, choose the number and the position in the list, type the names and choose the file. BIN, OGG and KVS all work: the program converts them. **Listen** plays it before you add it.

### Adding a wallpaper

**Add wallpaper** makes the wallpaper from a PNG or JPG. A 1280 × 720 picture is best. There is one per character, for the first 77.

### Adding a weapon or an animal

1. Click **Add weapon or animal** and choose one that already works to start from. If your `RES` has none, choose the control file of another DLC.
2. Choose the number and the name. You can give it another model and icon, or leave them empty to copy the ones you started from.
3. In the game, claim it in Ambition Mode, in the option of the weapon shop to get DLC. Until then the gallery shows ???.

> The type, the moves and the strength are those of the weapon you chose. You can only start from weapons with one model. These new numbers have not been tried in the game yet.

### Changing what is there

- **Undo** takes back the last change of this DLC, with its files. You can go back up to 20 changes, until you close the program.
- **Names** edits the name. `E` files hold three: English, French and German.
- **Number** changes the character or the number of a costume, with its files.
- **Delete** takes it out of the DLC. Its files stay in the `removed` folder, inside `RES`.
- **Add from another DLC** brings what is missing from another file in the same language. Costumes and music that clash get a free number; anything else that clashes stays out.
- **Correct sizes** appears when the sizes written down do not match the files.
- **Export as ZIP** puts the DLC and its files together to share. You can give a name, an author and a description: they show when it is installed. It is installed from the **Mods** tab.

### Costume slots

![The slots of one character: free, in use and reserved.](../manual/img/en/slots.webp)

*The slots of one character: free, in use and reserved.*

**Costume slots** shows every number of every character. You can filter by name, character, number and state, and add a costume straight into a free slot.

- **Reserved**: an official DLC or a known pack uses it, even if it is not in your `RES`. The program does not offer it, so your DLC does not clash with anyone's.
- **Repeated**: two DLC use the same number. Fix it with **Number**.

**Known DLCs** shows the list of DLC that are respected. If one is missing, click **Add a control file** and choose its control file.

<a id="translate"></a>

## Translate to English

Changing the last letter of the name from `J` or `T` to `E` is not enough: an English file holds three names per item and the others hold one. That is why the game closes or shows empty names. It is in the **DLC** tab, in the part **Translate to English**, and it really converts the file.

![Each name with its translation and where it came from.](../manual/img/en/translate.webp)

*Each name with its translation and where it came from.*

1. Click **Choose J or T file**.
2. Check the names. Those marked **needs translation** have to be typed.
3. Click **Create English file**. The data files are copied too.

If you had already renamed the file, choose it all the same and click **Repair file**.

The translation uses a built-in list of names and the English DLC that you have in `RES`. It does not translate over the internet.

<a id="costumes"></a>

## Costumes: the lists of the game

This tab changes the lists inside the game, not a DLC. Each character has 48 slots. Files 0, 8383 and 8384 are those of Xtreme Legends. The limit of 48 comes from the game: the internal number of costume 49 is the same as that of costume 25 of the next character.

![The costumes of one character.](../manual/img/en/costumes.webp)

*The costumes of one character.*

1. Click **Open from the game**.
2. Choose a character, and click a costume to see it.
3. In an empty slot, click **Add** and choose the model.

- **Edit** lets you exchange, move, rename or remove a costume, and turn its RIGB on or off. The original costumes can only be exchanged or moved.
- **Library**: keeps the costumes from 49 up. **Use in game** puts one in a slot.
- **Take names from DLC control files** fills in the missing names.
- **Advanced** lets you work on a copy of the lists instead of the game: a folder with `0.data`, `8383.data` and `8384.data`.

> If you opened the lists from the game, each change is saved in the game. The original lists are in the backups.

<a id="viewer"></a>

## 3D view and textures

Drag to turn, use the wheel to zoom, and drag with the right button to move. **Center** centers the model. The **View** menu turns it by itself and shows or hides the textures and the lines.

![A costume in the "Guard" pose.](../manual/img/en/pose.webp)

*A costume in the "Guard" pose.*

**Poses**: the **Pose** selector changes how the character stands. The poses are of the game: stance, at ease, walking, running, blocking, jumping and others. "Standing" is of the program. The ones of the game appear when you choose the game folder. Loose clothes and long hair follow the body, but do not fall as in the game. Only the preview changes: the costume stays the same.

![A motion of the game, stopped at one moment.](../manual/img/en/motion.webp)

*A motion of the game, stopped at one moment.*

**Motions of the game**: they are read from your installed game, so choose its folder first. Nothing is changed. They work with Xtreme Legends.

- **Combat stance of the character**: the stance of the character of the costume, with their weapon.
- **Choose a motion…**: opens a bar below the model. Choose the character, the group and the motion, which have their names.
- **Play** starts it. The slider stops it at the moment you want, and **Photo** takes the photo of that moment.
- The body and the hands are shown, and the face in their own motions. The movement of the cloth is not.

![Two lights of different colors on a costume.](../manual/img/en/lights.webp)

*Two lights of different colors on a costume.*

**Lights**: **Lights** lights the model, to see how the textures and their relief respond.

- Each light is a circle with a number. Drag it to move it. The mouse wheel, or **Closer** and **Farther**, bring it closer or take it behind the model.
- **Add light** adds another one, up to six. Each one has its color and intensity.
- **Ready-made lights…** sets combinations: one light, studio, from behind or two colors.
- **Ambient light** brightens the shadows and **Shine** changes the reflection.
- **Relief of the textures** uses the relief map of the costume, if it has one.
- **Lights turn with the model**: when it is off, the lights stay still while you turn the model.
- Photos are taken with these lights. They are a preview: the lighting of the game is different.

**Picture quality**: **Quality** opens three options. They change the view and the photos, not the files.

- **Antialiasing**: smooths the edges. The highest option also draws at double size and needs a better graphics card.
- **Anisotropic**: keeps textures sharp when they are seen from the side.
- **Sharpness**: brings out the detail of the textures.

![The photo window, with a transparent background.](../manual/img/en/photo.webp)

*The photo window, with a transparent background.*

**Photos**: **Photo** saves a PNG picture of the model with the costume, the pose, the angle and the textures you are looking at.

- **Background**: **Transparent** or **One color**. There are six ready colors, and the box beside them lets you choose any other. The gray squares of the preview mark what is transparent and are not in the photo.
- **Framing**: the model cropped, the model in a square, or the same as the window shows.
- **Longest side**: 1024, 2048 or 4096 pixels.
- Drag the photo to turn the model.
- **Save PNG** saves it. If there is already one with that name, the new one gets a number. **Copy photo** copies it so you can paste it in another program; there, the transparent background depends on that program.

![Expressions of the game on a costume.](../manual/img/en/faces.webp)

*Expressions of the game on a costume.*

**Expressions**: **Face** shows the expressions that the game has for the character. The program looks for them in the own motions of each one and keeps the most different ones; it does not make up any. It needs Xtreme Legends and the game folder chosen.

- Click a thumbnail to use it. The first one takes it off.
- **Expressions of**: you can also use those of another character.
- **Strength**: softens it. At the maximum it looks the same as in the game.
- The own motions of each character already have their gestures. In the **Scene** tab, each character has its own expression.

![A costume with a weapon in the hand.](../manual/img/en/weapon.webp)

*A costume with a weapon in the hand.*

![The weapons of the game to choose from.](../manual/img/en/arms.webp)

*The weapons of the game to choose from.*

**Weapon**: **Weapon** puts a weapon in the hand of the character. **Choose…** shows a picture of each weapon of the game and of the DLC in your `RES` folder; look for them by name or by type, or use another file with **From a file…**. You also choose the hand, or both. Each weapon of the game is held as the character who uses it holds it, and the ones that are a pair go one in each hand.

![Two costumes with the same pose and the same lights.](../manual/img/en/compare.webp)

*Two costumes with the same pose and the same lights.*

**Compare**: **Compare** keeps the current model on the right. Open another costume, or change a texture, and it appears on the left. They turn together, with the same pose, lights and weapon. In the photo window, **The two models** takes a photo with both.

**Animations**: **Animation** saves the motion of the game that you chose, or a full turn of the model.

- GIF: works everywhere, with 256 colors.
- **PNG that moves**: every color and soft edges, but not every program plays it.
- Video: without a transparent background.

**Photos of a whole DLC**: in the DLC tab, **Photos of the costumes** takes a photo of each costume and makes one picture with all of them, with their names.

![A new texture on the model, before saving it.](../manual/img/en/texture.webp)

*A new texture on the model, before saving it.*

1. Click a texture, below the model.
2. **Export PNG** or **Export DDS** saves it so you can edit it.
3. **Replace** lets you choose the new one. A PNG or JPG is converted by itself. A DDS has to be in the format of the game already.
4. The change shows on the model and is not saved yet. Click **Save texture** or **Discard**.

**Export all as PNG** saves all the textures together.

- **Edit live** saves the texture as a PNG and follows it: each time you save that file in your editor, the model is updated. It is not saved in the costume until you click **Save texture**.

<a id="scene"></a>

## Scene: several characters in one photo

This tab puts up to 100 characters together, each one with their costume, pose, weapon and place.

![A scene with four characters.](../manual/img/en/scene.webp)

*A scene with four characters.*

1. Click **Add character** and choose the costume. The list has the ones of the DLC in your `RES` folder and the ones of the game. You can search by name, by character and by source, or use **From a file…**. They have a picture; **List** shows them in a list.
2. Choose each one in the list on the right, or by clicking it in the scene.
3. Change its pose, motion, weapon, turn, height and size. **Change costume** gives it another costume without moving it.
4. Drag it to its place. **Place them…** arranges them in a line, in a wedge, in two rows, in an arc or face to face.
5. Choose the background and the shape of the photo, and click **Save photo**.

- Drag the background to turn the view, use the right button to move it and the wheel to zoom. With Ctrl held it turns even over a character. **Center** shows everybody.
- The options are in three groups: **Background**, **Light and weather** and **Photo**. Click one to open or close it.
- The options of the chosen character are in four parts: **Pose**, **Weapon**, **Mount** and **Place**. A dot tells that it has a weapon or a mount.
- **Lights** opens the lights of the scene, which are separate from those of the 3D view.
- The background can be transparent, a color, a picture of yours or a map of the game. The shadow can be turned off.
- **Animal to ride** puts it on an animal of the game, of your DLC or of a file, with the riding pose of the game. **What the animal does** keeps it still, walking, running or jumping, with the motions that the game has for that kind of animal. The rider goes along with it.
- **Weather** adds rain, snow or petals, as much as you want.
- **Undo** and **Redo** go back and forward over each change. Ctrl+Z and Ctrl+Y do it too.
- **Saved scenes…** keeps the scene with a name. Scenes are opened, duplicated and deleted there.
- The photo is taken as you see it, without the numbers. The scene is saved by itself and comes back when you open the program.

![A rider in the rain, with the background out of focus.](../manual/img/en/weather.webp)

*A rider in the rain, with the background out of focus.*

**Animation**: **Play** starts everybody who has a motion of the game, and the weather too. **Animation…** saves it as a video, GIF or animated PNG. You choose the duration, the size and whether the camera goes round.

**Way of the camera**: in **Photo**, place the view and click **This is the first view**. Move it and click **This is the last view**. **Try the way** shows it, and in **Animation…** you choose to go from one to the other, or there and back.

> Each character uses memory of the graphics card. If it is slow, try with fewer.

### All the characters of a DLC

**From DLC…** puts together the characters that have a costume in one or more DLC.

![The characters of Shu from the DLC Strikeforce Costumes 1.](../manual/img/en/group.webp)

*The characters of Shu from the DLC Strikeforce Costumes 1.*

1. Tick the DLC. If a character is in several, the first one of the list is used. **Another control file…** adds one that is not in your `RES`.
2. Tick the factions. Next to each one is how many of its characters have a costume, and below are the ones that are missing. They can stay out or come with a costume of the game.
3. Choose **In rows, by faction** for a photo, or **Side by side, for a video** to film them one after the other.
4. Click **Put them in the scene**.

- **Full screen** leaves the scene alone, to capture the screen. Esc returns.
- **Names**, in **Photo**, shows or hides the names. They are in the photo and the video too.
- For a video of all of them, choose **Side by side, for a video** and then **Animation…**: the way of the camera is already marked, from one end to the other.

> Xtreme Legends has 82 characters. With all of them at once it takes a while to load, and so does the video.

<a id="map"></a>

## Maps of the game as background

The scene can take place on the battlefields of Dynasty Warriors 8 Xtreme Legends. They are read from your game, and nothing changes until you save new textures.

![Four characters on a map of the game.](../manual/img/en/stage.webp)

*Four characters on a map of the game.*

1. In **Scene**, open **Background** and choose **A map of the game…**.
2. Choose a map by its name. Each one is shown from above. The ones of the DLC in your `RES` folder have the DLC mark.
3. Click **Choose the place…** and then the point of the map where the characters will stand. **Another place** suggests other open places.
4. Arrange the view and the characters as in any scene, and save the photo.

- The characters stand on the ground, also on slopes. If they end up on top of something or inside it, correct them with **Height** or drag them.
- **Another floor** appears when there is more than one floor at that point, such as over and under a bridge.
- **Turn the map** turns the map around the group.
- **Time** changes the sky and the light. **Colors of the map** uses the colors that the game keeps for that place; there are also day, cloudy, sunset and night. **Mist** sets the mist in the distance.
- **Plants** and **Fire** show the grass, the torches, the campfires and the candles of the map, taken from the game and in the places where it puts them. At night, the fire lights what is near it. With **Play** they move.

![A torch of the game at night.](../manual/img/en/fire.webp)

*A torch of the game at night.*

- **Blur the background** keeps the characters sharp and blurs what is far.
- **The camera stops at the walls** brings the camera closer when there is a wall in between. Turn it off to look from farther away.
- **Light of the map on the characters** uses the sun of the map. Opening **Lights** turns it off, and your own lights are used.

**Textures of the map**: **Textures…** shows the ones of the ground and of the objects.

![The ground textures of a map.](../manual/img/en/skins.webp)

*The ground textures of a map.*

1. **Export** saves one as PNG, and **Export all these** saves them all.
2. Edit it and put it back with **Replace…**. The change is seen on the map at once.
3. When you like it, click **Save in the game** on the bar of the map. The original file is copied first.

- **Many at once**: export them with **Export all these**, edit the pictures without changing their names and click **Replace from a folder…**. The ones that you did not change stay as they are.
- The texture called **Ground seen from afar** is the one that the game uses for distant ground. When you change a ground texture, the program adapts it to the new colors. You can also use your own.
- **Original textures…** brings the map back to how it came with the game.

**Sharing a map**: **Share as a mod…** saves a ZIP with only the textures that you changed. Others install it in the **Mods** tab, with **Install from ZIP, 7Z or RAR**, and can turn it off or take it out there.

> The shape of the clouds, the water and the times of day are made by the program. The soldiers of the game do not appear.

> The maps need a graphics card with WebGL 2.

<a id="game"></a>

## Game data

For taking files out of `LINKDATA` and putting them in.

![Extracting, replacing textures and importing.](../manual/img/en/game.webp)

*Extracting, replacing textures and importing.*

- **Extract** saves the files from the first number to the last. It can also take out the textures as DDS.
- **Preview first file** shows the model or the textures of a file.
- **Many textures at once**: **Choose DDS or PNG files** takes names such as `0008-114.dds`: file 8, texture 114. All of them are checked before anything changes. If they do not fit that file, the program can look for the one where they all fit.
- **Import** replaces a file of the game with another one. It can be larger than the original.
- **Backups**: each replaced file is kept. **Restore original** brings one back, **Versions** shows the earlier ones and **Restore all originals** brings them all back.

<a id="files"></a>

## Game data: audio and compression

It is in the **Game data** tab, in the part **Audio and compression**.

![The conversion part.](../manual/img/en/files.webp)

*The conversion part.*

1. Choose the conversion: music to OGG, KVS or BIN, or decompressing and compressing game files.
2. Choose the files, several at a time if you want, and the output folder.
3. Click **Convert**.

The loop start is the point the music goes back to when it ends. It is counted in samples: at 44100 Hz, one second is 44100.

<a id="saves"></a>

## Saves

![An open save.](../manual/img/en/saves.webp)

*An open save.*

Click **Choose save.dat**. The program recognizes which version it is from.

- **Converting**: takes the save from the English version to the Chinese one or back. It writes a new copy and your progress stays the same.
- **Editing**: change the level, command, life, attack and the rest for each character. **Max** sets everything to the limit. **Unlock all stages** opens the stages. Finish with **Save changes**.
- **Japanese version**: each version uses its own key. Give the program any Japanese `save.dat` with **Learn version from a Japanese save** and it learns it.

> Close the game before saving. The first version of the file is kept as `.bak`.

<a id="backups"></a>

## Where everything is kept

| Where | What it keeps |
| --- | --- |
| `DLC Tool backups`, in the game folder | The `LINKDATA` files before each change, and the copies of `RES`. |
| `DLC Tool mods`, next to `RES` | What is needed to uninstall each mod. Do not delete it. |
| `removed`, inside `RES` or the costume folder | The files of what you deleted or removed. |
| `.bak` files | The first version of each edited file. |
| Next to the program | `settings.json` (settings), `save_keys.json` (key of the Japanese saves), `known_dlcs.json` (DLC that you added to the list), `scenes.json` (saved scenes), `thumbs` (the pictures of the costumes and weapons; it can be deleted) and `dlc_tool_error.txt` (errors). |

<a id="problems"></a>

## If something fails

| What happens | What to do |
| --- | --- |
| The game closes or shows empty names | The file was renamed from `J` or `T` to `E`. Repair it in **Translate to English**. |
| The game closes after installing a mod | Turn the mods off one by one. Also use **Check my RES folder**. |
| My DLC does not appear in the game | Check that the last letter is that of your version and that no `D` files are missing. |
| A weapon or an animal shows as ??? | Claim it in Ambition Mode, in the weapon shop. |
| It says a file cannot be changed | Close the game and try again. |
| The settings are not saved | Move the program to another folder, such as Documents. |
| The 3D view does not show | The browser has WebGL turned off. Turn on hardware acceleration. |
| An unexpected error | It is written in `dlc_tool_error.txt`, next to the program. **Error report…**, in **Help**, saves a ZIP with it and the data of your computer that are needed, without your name or your folders. It is not sent by itself: attach it on the GitHub page of the project. |
