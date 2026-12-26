# Manual de DW8XL DLC Tool

**Español** · [English](MANUAL.en.md) · [繁體中文](MANUAL.zh-TW.md) · [简体中文](MANUAL.zh-CN.md) · [日本語](MANUAL.ja.md)

Para Dynasty Warriors 8: Xtreme Legends y Empires (PC) · Versión 2.0.18

## Contenido

- [Qué es y cómo se abre](#start)
- [La ventana](#window)
- [Primeros pasos](#first)
- [Mods: instalar DLC de otros](#mods)
- [DLC: hacer y editar](#dlc)
- [Traducir a inglés](#translate)
- [Trajes: las listas del juego](#costumes)
- [Vista 3D y texturas](#viewer)
- [Escena: varios personajes en una foto](#scene)
- [Escenarios del juego como fondo](#map)
- [Datos del juego](#game)
- [Datos del juego: audio y compresión](#files)
- [Partidas](#saves)
- [Dónde queda cada cosa](#backups)
- [Si algo falla](#problems)

<a id="start"></a>

## Qué es y cómo se abre

DW8XL DLC Tool sirve para hacer, instalar y corregir DLC no oficiales: trajes, música, fondos, armas y animales. También convierte DLC japoneses o chinos al inglés, cambia texturas y edita partidas. No incluye el juego ni sus DLC.

1. Extraé el ZIP completo en una carpeta tuya, por ejemplo Documentos. No uses "Archivos de programa": Windows no deja guardar la configuración ahí.
2. Abrí `DW8XL DLC Tool.bat`, o el `.exe` si lo compilaste. Se abre en una ventana de Edge o Chrome. No hay que instalar nada y funciona sin internet.
3. Al cerrar la ventana, el programa termina solo a los pocos minutos.

> Necesitás Windows 10 u 11. Cerrá el juego antes de cambiar sus archivos.

### Actualizar a una versión nueva

Cerrá el programa y extraé el ZIP nuevo en el mismo lugar, encima de la carpeta. Tu configuración queda. Para saber si hay una versión nueva, abrí **Acerca de** y apretá **Buscar versión nueva**. Ahí mismo podés marcar **Buscar una versión nueva al abrir el programa**; viene apagado. Es lo único que usa internet.

<a id="window"></a>

## La ventana

![La pestaña DLC con un traje elegido. A la derecha está la vista 3D.](../manual/img/es/dlc.webp)

*La pestaña DLC con un traje elegido. A la derecha está la vista 3D.*

- **Pestañas**: cada una hace una tarea. Este manual tiene una sección para cada pestaña.
- **Idioma y tema**: arriba a la derecha. Hay cinco idiomas, y tema claro, oscuro o el del sistema.
- **Ayuda**: un menú con **Tutorial** (cuatro pasos), **Manual** (se abre en la sección de tu pestaña) y **Acerca de** (versión, fecha y enlace del proyecto).
- **Carpeta del juego**: el botón de la punta derecha. Muestra la carpeta en uso y sirve para cambiarla.

### Elegir archivos y carpetas

La ventana para elegir archivos es del programa, no de Windows. Podés pegar una ruta arriba y apretar **Ir**, o usar **Unidades** para ver los discos. Recuerda la última carpeta de cada tarea.

<a id="first"></a>

## Primeros pasos

1. Elegí la carpeta del juego: es la que tiene el archivo `LINKDATA.IDX`.
2. En la pestaña **Mods**, apretá **Copiar RES ahora**. Con esa copia podés volver atrás si algo sale mal.
3. Buscá abajo la tarea que querés hacer.

### Palabras que aparecen seguido

| Palabra | Qué es |
| --- | --- |
| Carpeta `RES` | Donde el juego guarda los DLC. |
| Archivo de control | La lista de lo que trae un DLC. Por ejemplo `316880E.bin`. El número es su ID. |
| Archivo `D` | Los datos de cada cosa: modelo, música o imagen. Por ejemplo `D12824E.bin`. |
| Última letra | El idioma: `E` inglés (también francés y alemán), `J` japonés, `T` chino. El juego lee solo la suya. |
| `LINKDATA` | El archivo grande con los datos del juego original. |
| RIGB | El archivo que mueve la ropa y el pelo de un traje. |

<a id="mods"></a>

## Mods: instalar DLC de otros

![Mods instalados. El último está desactivado.](../manual/img/es/mods.webp)

*Mods instalados. El último está desactivado.*

### Instalar

1. Apretá **Instalar desde una carpeta** y elegí la carpeta del mod, o **Instalar desde ZIP, 7Z o RAR**.
2. Mirá el resumen: qué trae, qué falta y con qué choca. Hasta acá no se cambió nada.
3. Apretá **Instalar**. Si el mod es japonés o chino, el programa ofrece pasarlo a inglés.

![El resumen antes de instalar un mod que choca con otro.](../manual/img/es/install.webp)

*El resumen antes de instalar un mod que choca con otro.*

| Aviso | Qué significa |
| --- | --- |
| **choque** | Otro DLC de tu `RES` usa el mismo número. **Instalar con números libres** mueve los trajes que chocan a números libres. La música, las armas y los fondos no se mueven. |
| **posible choque** | Usa números de un DLC conocido que no está en tu `RES`. Funciona, pero chocaría si después lo instalás. |
| **reemplaza** | Un archivo tuyo se reemplaza. El anterior se guarda y vuelve al desinstalar. |
| **puede fallar** | Faltan archivos o uno está dañado. |
| **a reparar** | El archivo está en otro idioma o fue renombrado. Se arregla en **Traducir a inglés**. |

> Si Windows no puede abrir un 7Z o RAR, extraelo con 7-Zip y elegí la carpeta.

### Desactivar y desinstalar

- **Desactivar** saca el mod de `RES` y guarda sus archivos. **Activar** lo vuelve a poner. Si el juego falla, desactivá los mods de a uno para encontrar el culpable.
- **Desinstalar** lo saca y devuelve los archivos que había reemplazado.
- Si copiaste un mod a mano, instalalo de nuevo y marcá la casilla de los archivos que ya están en `RES`. Así después lo podés desinstalar.

### Revisar y copiar RES

- **Revisar mi carpeta RES** busca choques, archivos que faltan y nombres que el juego no lee. No cambia nada.
- **Copiar RES ahora** hace una copia completa. En la lista de copias, **Restaurar** la recupera (antes copia lo que tenés ahora) y **Borrar** la borra para siempre.

### Escenarios con otras texturas

Los mods de escenarios se instalan igual, desde un ZIP. Cambian las texturas dentro del juego y guardan las que había. Si dos cambian la misma, se ve la del último. **Desinstalar** devuelve lo que había antes.

<a id="dlc"></a>

## DLC: hacer y editar

### Abrir un archivo de control

Elegí el idioma para acortar la lista y después el archivo. Al tocar una fila se ve el modelo o el fondo, o se escucha la música. Arriba salen los problemas que encontró el programa. También muestra batallas, escenarios, equipo y otros tipos, pero no agrega nuevos.

### Crear un DLC nuevo

![El ID se revisa mientras lo escribís.](../manual/img/es/newfile.webp)

*El ID se revisa mientras lo escribís.*

1. Apretá **Nuevo archivo de control**.
2. Elegí el idioma de tu juego. Para la versión en inglés es `E`.
3. Dejá el ID propuesto o escribí otro de seis cifras. **Siguiente ID libre** busca uno libre.
4. Apretá **Crear**.

### Agregar un traje

![Los números en uso o reservados no se pueden elegir.](../manual/img/es/costume.webp)

*Los números en uso o reservados no se pueden elegir.*

1. Con el DLC abierto, apretá **Agregar traje**.
2. Elegí el personaje y el número. Van del 9 al 48. Los cinco personajes de Xtreme Legends usan del 25 al 48.
3. Escribí el nombre. Hasta 39 letras es seguro y el límite es 63.
4. Elegí el archivo de datos (el modelo) y su RIGB. Sin RIGB se usa el más común.
5. Apretá **Agregar traje**. Se guarda en `RES` en el momento.

### Agregar varios trajes

![Los trajes de una carpeta, antes de agregarlos.](../manual/img/es/many.webp)

*Los trajes de una carpeta, antes de agregarlos.*

1. Apretá **Agregar varios trajes** y elegí la carpeta. También busca en las subcarpetas.
2. Revisá la lista. El personaje y el nombre salen de los nombres de los archivos, y los números son libres. Destildá lo que no quieras.
3. Apretá **Agregar trajes**. Se agregan todos juntos, y se deshacen todos juntos.

Si un modelo no trae RIGB, se usa el más común de tu `RES`: casi todos los trajes comparten el mismo.

### Agregar música

![El número y la posición salen de una lista con los que están libres.](../manual/img/es/music.webp)

*El número y la posición salen de una lista con los que están libres.*

Apretá **Agregar música**, elegí el número y la posición en la lista, escribí los nombres y elegí el archivo. Sirven BIN, OGG y KVS: el programa lo convierte. **Escuchar** lo reproduce antes de agregarlo.

### Agregar un fondo

**Agregar fondo** arma el fondo desde un PNG o JPG. Lo mejor es una imagen de 1280 × 720. Va uno por personaje, para los primeros 77.

### Agregar un arma o un animal

1. Apretá **Agregar arma o animal** y elegí uno que ya funcione para empezar. Si tu `RES` no tiene ninguno, elegí el archivo de control de otro DLC.
2. Elegí el número y el nombre. Podés poner otro modelo y otro icono, o dejarlos vacíos para copiar los del original.
3. En el juego, reclamalo en el modo Ambición, en la opción de la tienda de armas para obtener DLC. Hasta entonces la galería muestra ???.

> El tipo, los movimientos y la fuerza son los del arma elegida. Solo se puede empezar de armas con un modelo. Estos números nuevos todavía no se probaron en el juego.

### Cambiar lo que ya está

- **Deshacer** deshace el último cambio de este DLC, con sus archivos. Podés volver hasta 20 cambios, mientras no cierres el programa.
- **Nombres** edita el nombre. Los archivos `E` llevan tres: inglés, francés y alemán.
- **Número** cambia el personaje o el número de un traje, con sus archivos.
- **Borrar** lo saca del DLC. Sus archivos quedan en la carpeta `removed`, dentro de `RES`.
- **Agregar desde otro DLC** trae lo que falta de otro archivo del mismo idioma. Los trajes y la música que chocan reciben un número libre; el resto que choca queda afuera.
- **Corregir tamaños** aparece cuando los tamaños anotados no coinciden con los archivos.
- **Exportar como ZIP** junta el DLC con sus archivos para compartirlo. Podés poner nombre, autor y descripción: se ven al instalarlo. Se instala desde la pestaña **Mods**.

### Casillas de trajes

![Las casillas de un personaje: libres, en uso y reservadas.](../manual/img/es/slots.webp)

*Las casillas de un personaje: libres, en uso y reservadas.*

**Casillas de trajes** muestra todos los números de todos los personajes. Podés filtrar por nombre, personaje, número y estado, y agregar un traje directo en una casilla libre.

- **Reservado**: lo usa un DLC oficial o un pack conocido, aunque no esté en tu `RES`. El programa no lo ofrece, así tu DLC no choca con el de nadie.
- **Repetido**: dos DLC usan el mismo número. Se arregla con **Número**.

**DLC conocidos** muestra la lista de DLC que se respetan. Si te falta alguno, apretá **Agregar un archivo de control** y elegí su archivo de control.

<a id="translate"></a>

## Traducir a inglés

Cambiar la última letra del nombre de `J` o `T` a `E` no alcanza: el archivo inglés lleva tres nombres por ítem y los otros uno solo. Por eso el juego se cierra o muestra nombres vacíos. Está en la pestaña **DLC**, en la parte **Traducir a inglés**, y convierte el archivo de verdad.

![Cada nombre con su traducción y de dónde salió.](../manual/img/es/translate.webp)

*Cada nombre con su traducción y de dónde salió.*

1. Apretá **Elegir archivo J o T**.
2. Revisá los nombres. Los que dicen **falta traducir** hay que escribirlos.
3. Apretá **Crear archivo inglés**. También se copian los archivos de datos.

Si ya habías renombrado el archivo, elegilo igual y apretá **Reparar archivo**.

La traducción usa una lista de nombres incluida y los DLC en inglés que ya tengas en `RES`. No traduce por internet.

<a id="costumes"></a>

## Trajes: las listas del juego

Esta pestaña cambia las listas que están dentro del juego, no un DLC. Cada personaje tiene 48 casillas. Los archivos 0, 8383 y 8384 son los de Xtreme Legends. El límite de 48 es del juego: el número interno del traje 49 es el mismo que el del 25 del personaje siguiente.

![Los trajes de un personaje.](../manual/img/es/costumes.webp)

*Los trajes de un personaje.*

1. Apretá **Abrir desde el juego**.
2. Elegí un personaje, y tocá un traje para verlo.
3. En una casilla vacía, apretá **Agregar** y elegí el modelo.

- **Editar** permite intercambiar, mover, renombrar o quitar un traje, y prender o apagar su RIGB. Los trajes originales solo se pueden intercambiar o mover.
- **Biblioteca**: guarda los trajes del 49 en adelante. **Usar en el juego** pone uno en una casilla.
- **Tomar los nombres de los archivos de control** completa los nombres que faltan.
- **Avanzado** permite trabajar con una copia de las listas en vez del juego: una carpeta que tenga `0.data`, `8383.data` y `8384.data`.

> Si abriste las listas desde el juego, cada cambio se guarda en el juego. Las listas originales quedan en las copias de seguridad.

<a id="viewer"></a>

## Vista 3D y texturas

Arrastrá para girar, usá la rueda para acercar, y arrastrá con el botón derecho para mover. **Centrar** centra el modelo. El menú **Vista** lo gira solo y muestra u oculta las texturas y las líneas.

![Un traje con la pose "En guardia".](../manual/img/es/pose.webp)

*Un traje con la pose "En guardia".*

**Poses**: el selector **Pose** cambia la postura del personaje. Las poses son del juego: guardia, de descanso, caminando, corriendo, defensa, salto y otras. "De pie" es del programa. Las del juego aparecen cuando elegís la carpeta del juego. La ropa suelta y el pelo largo acompañan al cuerpo, pero no caen como en el juego. Solo cambia la vista previa: el traje queda igual.

![Un movimiento del juego, detenido en un momento.](../manual/img/es/motion.webp)

*Un movimiento del juego, detenido en un momento.*

**Movimientos del juego**: se leen de tu juego instalado, así que primero tenés que elegir su carpeta. No se cambia nada. Funcionan con Xtreme Legends.

- **Guardia de combate del personaje**: la guardia del personaje del traje, con su arma.
- **Elegir un movimiento…**: abre una barra debajo del modelo. Elegí el personaje, el grupo y el movimiento, que aparecen con su nombre.
- **Reproducir** lo pone en marcha. La barra deslizante lo detiene en el momento que quieras, y **Foto** saca la foto de ese momento.
- Se ven el cuerpo y las manos, y la cara en los movimientos propios. El movimiento de las telas no se muestra.

![Dos focos de distinto color sobre un traje.](../manual/img/es/lights.webp)

*Dos focos de distinto color sobre un traje.*

**Luces**: **Luces** ilumina el modelo con focos, para ver cómo responden las texturas y su relieve.

- Cada foco es un círculo con número. Arrastralo para moverlo. La rueda del mouse, o **Acercar** y **Alejar**, lo acercan o lo llevan detrás del modelo.
- **Agregar foco** suma otro, hasta seis. Cada uno tiene su color e intensidad.
- **Luces preparadas…** pone combinaciones listas: un foco, estudio, desde atrás o dos colores.
- **Luz ambiente** aclara las sombras y **Brillo** cambia el reflejo.
- **Relieve de las texturas** usa el mapa de relieve del traje, si tiene uno.
- **Los focos giran con el modelo**: si está apagado, los focos quedan quietos mientras girás el modelo.
- Las fotos salen con estas luces. Son una vista previa: en el juego la iluminación es otra.

**Calidad de imagen**: **Calidad** abre tres opciones. Afectan a la vista y a las fotos, no a los archivos.

- **Antialiasing**: suaviza los bordes. La opción más alta además dibuja al doble de tamaño y necesita una placa de video mejor.
- **Anisotrópico**: mantiene nítidas las texturas que se ven de costado.
- **Nitidez**: marca más el detalle de las texturas.

![La ventana de fotos, con fondo transparente.](../manual/img/es/photo.webp)

*La ventana de fotos, con fondo transparente.*

**Fotos**: **Foto** guarda una imagen PNG del modelo con el traje, la pose, el ángulo y las texturas que estás viendo.

- **Fondo**: **Transparente** o **Un color**. Hay seis colores listos, y el cuadro de al lado permite elegir cualquier otro. Los cuadritos grises de la vista previa marcan lo transparente y no salen en la foto.
- **Encuadre**: el modelo recortado, el modelo en un cuadrado, o lo mismo que se ve en la ventana.
- **Lado más largo**: 1024, 2048 o 4096 píxeles.
- Arrastrá la foto para girar el modelo.
- **Guardar PNG** la guarda. Si ya hay una con ese nombre, la nueva lleva un número. **Copiar foto** la copia para pegarla en otro programa; ahí el fondo transparente depende de ese programa.

![Expresiones del juego en un traje.](../manual/img/es/faces.webp)

*Expresiones del juego en un traje.*

**Expresiones**: **Cara** muestra las expresiones que el juego tiene para el personaje. El programa las busca en las animaciones propias de cada uno y deja las más distintas; no inventa ninguna. Necesita Xtreme Legends y la carpeta del juego elegida.

- Tocá una miniatura para ponerla. La primera la quita.
- **Expresiones de**: también se pueden usar las de otro personaje.
- **Fuerza**: la suaviza. Al máximo se ve igual que en el juego.
- Los movimientos propios de cada personaje ya traen sus gestos. En la pestaña **Escena**, cada personaje tiene su expresión.

![Un traje con un arma en la mano.](../manual/img/es/weapon.webp)

*Un traje con un arma en la mano.*

![Las armas del juego para elegir.](../manual/img/es/arms.webp)

*Las armas del juego para elegir.*

**Arma**: **Arma** le pone un arma en la mano. **Elegir…** muestra con una imagen las armas del juego y las de los DLC de tu carpeta `RES`; se buscan por nombre o por tipo, y **Desde un archivo…** deja usar otro archivo. También se elige la mano, o las dos. Cada arma del juego se agarra como la agarra el personaje que la usa, y las que son un par ponen una en cada mano.

![Dos trajes con la misma pose y las mismas luces.](../manual/img/es/compare.webp)

*Dos trajes con la misma pose y las mismas luces.*

**Comparar**: **Comparar** deja el modelo actual a la derecha. Abrí otro traje, o cambiá una textura, y aparece a la izquierda. Giran juntos, con la misma pose, luces y arma. En la ventana de fotos, **Los dos modelos** saca una foto con ambos.

**Animaciones**: **Animación** guarda el movimiento del juego que elegiste, o un giro completo del modelo.

- GIF: anda en todos lados, con 256 colores.
- **PNG animado**: todos los colores y bordes suaves, pero no todos los programas lo reproducen.
- Video: sin fondo transparente.

**Fotos de un DLC entero**: en la pestaña DLC, **Fotos de los trajes** saca una foto de cada traje y arma una imagen con todos, con sus nombres.

![Una textura nueva puesta en el modelo, antes de guardarla.](../manual/img/es/texture.webp)

*Una textura nueva puesta en el modelo, antes de guardarla.*

1. Tocá una textura, debajo del modelo.
2. Con **Exportar PNG** o **Exportar DDS** la guardás para editarla.
3. Con **Reemplazar** elegís la nueva. Un PNG o JPG se convierte solo. Un DDS ya tiene que estar en el formato del juego.
4. El cambio se ve en el modelo y todavía no está guardado. Apretá **Guardar textura** o **Descartar**.

**Exportar todas como PNG** guarda todas las texturas juntas.

- **Editar en vivo** guarda la textura como PNG y la sigue: cada vez que guardás ese archivo en tu editor, el modelo se actualiza. No se guarda en el traje hasta que tocás **Guardar textura**.

<a id="scene"></a>

## Escena: varios personajes en una foto

Esta pestaña junta hasta 100 personajes, cada uno con su traje, pose, arma y lugar.

![Una escena con cuatro personajes.](../manual/img/es/scene.webp)

*Una escena con cuatro personajes.*

1. Apretá **Agregar personaje** y elegí el traje. La lista trae los de los DLC de tu carpeta `RES` y los del juego. Se puede buscar por nombre, por personaje y por origen, o usar **Desde un archivo…**. Se ven con una imagen; **Lista** los muestra en una lista.
2. Elegí a cada uno en la lista de la derecha, o tocándolo en la escena.
3. Cambiá su pose, su movimiento, su arma, el giro, la altura y el tamaño. **Cambiar traje** le pone otro traje sin moverlo de lugar.
4. Arrastralo para ubicarlo. **Ubicarlos…** los ordena en fila, en cuña, en dos filas, en arco o frente a frente.
5. Elegí el fondo y la forma de la foto, y apretá **Guardar foto**.

- La vista se gira arrastrando el fondo, se mueve con el botón derecho y se acerca con la rueda. Con Ctrl apretado se gira aunque haya un personaje debajo. **Centrar** muestra a todos.
- Las opciones están en tres grupos: **Fondo**, **Luz y clima** y **Foto**. Tocá uno para abrirlo o cerrarlo.
- Las opciones del personaje elegido están en cuatro partes: **Pose**, **Arma**, **Montura** y **Lugar**. Un punto marca que tiene un arma o una montura.
- **Luces** abre los focos de la escena, que son aparte de los de la vista 3D.
- El fondo puede ser transparente, de un color, una imagen tuya o un escenario del juego. La sombra se puede apagar.
- **Animal para montar** lo sube a un animal del juego, de tus DLC o de un archivo, con la pose de montar del juego. **Qué hace el animal** lo deja quieto, caminando, corriendo o saltando, con los movimientos que el juego tiene para esa clase de animal. El jinete lo acompaña.
- **Clima** agrega lluvia, nieve o pétalos, con la cantidad que quieras.
- **Deshacer** y **Rehacer** vuelven atrás y adelante cada cambio. También con Ctrl+Z y Ctrl+Y.
- **Escenas guardadas…** guarda la escena con un nombre. Ahí se abren, se duplican y se borran.
- La foto sale como se ve, sin los números. La escena se guarda sola y vuelve al abrir el programa.

![Un personaje montado, con lluvia y el fondo desenfocado.](../manual/img/es/weather.webp)

*Un personaje montado, con lluvia y el fondo desenfocado.*

**Animación**: **Reproducir** pone en marcha a todos los que tienen un movimiento del juego, y también el clima. **Animación…** lo guarda como video, GIF o PNG animado. Se elige la duración, el tamaño y si la cámara da una vuelta.

**Recorrido de la cámara**: en **Foto**, acomodá la vista y apretá **Esta es la vista inicial**. Movela y apretá **Esta es la vista final**. **Probar el recorrido** lo muestra, y en **Animación…** elegís ir de una a la otra, o ir y volver.

> Cada personaje usa memoria de la placa de video. Si va lento, probá con menos.

### Todos los personajes de un DLC

**Desde DLC…** pone juntos a los personajes que tienen traje en uno o más DLC.

![Los personajes de Shu del DLC Strikeforce Costumes 1.](../manual/img/es/group.webp)

*Los personajes de Shu del DLC Strikeforce Costumes 1.*

1. Marcá los DLC. Si un personaje está en varios, se usa el primero de la lista. **Otro archivo de control…** suma uno que no está en tu `RES`.
2. Marcá las facciones. Al lado de cada una dice cuántos de sus personajes tienen traje, y abajo están los que faltan. Podés dejarlos afuera o que vayan con un traje del juego.
3. Elegí **En filas, por facción** para una foto, o **Uno al lado del otro, para un video** para filmarlos uno por uno.
4. Apretá **Ponerlos en la escena**.

- **Pantalla completa** deja la escena sola, para capturar la pantalla. Con Esc se vuelve.
- **Nombres**, en **Foto**, pone o saca los nombres. También salen en la foto y en el video.
- Para el video de todos, elegí **Uno al lado del otro, para un video** y después **Animación…**: la cámara ya tiene el recorrido marcado, de una punta a la otra.

> Xtreme Legends tiene 82 personajes. Con todos a la vez tarda en cargar y el video también lleva su tiempo.

<a id="map"></a>

## Escenarios del juego como fondo

La escena puede transcurrir en los campos de batalla de Dynasty Warriors 8 Xtreme Legends. Se leen de tu juego, y nada cambia hasta que guardes texturas nuevas.

![Cuatro personajes en un escenario del juego.](../manual/img/es/stage.webp)

*Cuatro personajes en un escenario del juego.*

1. En **Escena**, abrí **Fondo** y elegí **Escenario…**.
2. Elegí un escenario por su nombre. Cada uno se muestra visto desde arriba. Los de los DLC de tu carpeta `RES` llevan la marca DLC.
3. Apretá **Elegir el lugar…** y hacé clic en el punto del mapa donde van a estar los personajes. **Otro lugar** propone otros lugares despejados.
4. Acomodá la vista y a los personajes como en cualquier escena, y guardá la foto.

- Los personajes pisan el suelo, también en las pendientes. Si quedan arriba o adentro de algo, corregilos con **Altura** o arrastralos.
- **Otro piso** aparece cuando hay más de un piso en ese punto, como arriba y abajo de un puente.
- **Girar el escenario** gira el escenario alrededor del grupo.
- **Momento** cambia el cielo y la luz. **Colores del escenario** usa los colores que el juego guarda para ese lugar; también hay día, nublado, atardecer y noche. **Niebla** regula la niebla a lo lejos.
- **Plantas** y **Fuego** muestran el pasto, las antorchas, las fogatas y las velas del escenario, sacados del juego y en el lugar donde él los pone. De noche, el fuego alumbra lo que tiene cerca. Con **Reproducir** se mueven.

![Una antorcha del juego, de noche.](../manual/img/es/fire.webp)

*Una antorcha del juego, de noche.*

- **Desenfocar el fondo** deja nítidos a los personajes y borroso lo que está lejos.
- **La cámara no atraviesa paredes** acerca la cámara cuando hay una pared en el medio. Apagalo para mirar desde más lejos.
- **Luz del escenario en los personajes** usa el sol del escenario. Al abrir **Luces** se apaga, y mandan tus focos.

**Texturas del escenario**: **Texturas…** muestra las del suelo y las de los objetos.

![Las texturas del suelo de un escenario.](../manual/img/es/skins.webp)

*Las texturas del suelo de un escenario.*

1. **Exportar** guarda una en PNG, y **Exportar todas estas** guarda todas.
2. Editala y volvé a ponerla con **Reemplazar…**. El cambio se ve al instante en el escenario.
3. Cuando te guste, apretá **Guardar en el juego** en la barra del escenario. Antes se copia el archivo original.

- **Muchas a la vez**: exportá con **Exportar todas estas**, editá las imágenes sin cambiarles el nombre y apretá **Reemplazar desde una carpeta…**. Las que no cambiaste quedan igual.
- La textura llamada **El suelo visto de lejos** es la que usa el juego para el suelo lejano. Cuando cambiás una del suelo, el programa la adapta a los colores nuevos. También podés poner la tuya.
- **Texturas originales…** devuelve el escenario a como vino con el juego.

**Compartir un escenario**: **Compartir como mod…** guarda en un ZIP solo las texturas que cambiaste. Los demás lo instalan en la pestaña **Mods**, con **Instalar desde ZIP, 7Z o RAR**, y ahí lo pueden desactivar o quitar.

> La forma de las nubes, el agua y los momentos del día los hace el programa. Los soldados del juego no aparecen.

> Los escenarios necesitan una placa de video con WebGL 2.

<a id="game"></a>

## Datos del juego

Para sacar y poner archivos de `LINKDATA`.

![Extraer, reemplazar texturas e importar.](../manual/img/es/game.webp)

*Extraer, reemplazar texturas e importar.*

- **Extraer** guarda los archivos del primer al último número. Puede sacar también las texturas en DDS.
- **Ver el primer archivo** muestra el modelo o las texturas de un archivo.
- **Muchas texturas a la vez**: **Elegir archivos DDS o PNG** acepta nombres como `0008-114.dds`: archivo 8, textura 114. Se revisan todas antes de cambiar nada. Si no entran en ese archivo, el programa puede buscar en cuál entran todas.
- **Importar** reemplaza un archivo del juego por otro. Puede ser más grande que el original.
- **Copias**: cada archivo reemplazado queda guardado. **Restaurar original** devuelve uno, **Versiones** muestra los anteriores y **Restaurar todos los originales** devuelve todos.

<a id="files"></a>

## Datos del juego: audio y compresión

Está en la pestaña **Datos del juego**, en la parte **Audio y compresión**.

![La parte de conversión.](../manual/img/es/files.webp)

*La parte de conversión.*

1. Elegí la conversión: música a OGG, KVS o BIN, o descomprimir y comprimir archivos del juego.
2. Elegí los archivos, varios a la vez si querés, y la carpeta de salida.
3. Apretá **Convertir**.

El inicio del bucle es el punto al que vuelve la música cuando termina. Se cuenta en muestras: a 44100 Hz, un segundo son 44100.

<a id="saves"></a>

## Partidas

![Una partida abierta.](../manual/img/es/saves.webp)

*Una partida abierta.*

Apretá **Elegir save.dat**. El programa reconoce de qué versión es.

- **Convertir**: pasa la partida de la versión inglesa a la china o al revés. Escribe una copia nueva y el progreso queda igual.
- **Editar**: cambiá nivel, mando, vida, ataque y el resto de cada personaje. **Máx.** pone todo al límite. **Abrir todos los escenarios** abre los escenarios. Terminá con **Guardar cambios**.
- **Versión japonesa**: cada versión usa su propia clave. Dale al programa cualquier `save.dat` japonés con **Aprender la versión con una partida japonesa** y la aprende.

> Cerrá el juego antes de guardar. La primera versión del archivo queda como `.bak`.

<a id="backups"></a>

## Dónde queda cada cosa

| Dónde | Qué guarda |
| --- | --- |
| `DLC Tool backups`, en la carpeta del juego | Los archivos de `LINKDATA` antes de cada cambio y las copias de `RES`. |
| `DLC Tool mods`, al lado de `RES` | Lo necesario para desinstalar cada mod. No la borres. |
| `removed`, dentro de `RES` o de la carpeta de trajes | Los archivos de lo que borraste o quitaste. |
| Archivos `.bak` | La primera versión de cada archivo editado. |
| Al lado del programa | `settings.json` (configuración), `save_keys.json` (clave de las partidas japonesas), `known_dlcs.json` (DLC que agregaste a la lista), `scenes.json` (escenas guardadas), `thumbs` (las imágenes de los trajes y las armas; se puede borrar) y `dlc_tool_error.txt` (errores). |

<a id="problems"></a>

## Si algo falla

| Qué pasa | Qué hacer |
| --- | --- |
| El juego se cierra o muestra nombres vacíos | El archivo fue renombrado de `J` o `T` a `E`. Reparalo en **Traducir a inglés**. |
| El juego se cierra después de instalar un mod | Desactivá los mods de a uno. También usá **Revisar mi carpeta RES**. |
| Mi DLC no aparece en el juego | Mirá que la última letra sea la de tu versión y que no falten archivos `D`. |
| Un arma o un animal sale como ??? | Reclamalo en el modo Ambición, en la tienda de armas. |
| Dice que un archivo no se puede cambiar | Cerrá el juego y probá de nuevo. |
| No guarda la configuración | Mové el programa a otra carpeta, como Documentos. |
| No se ve la vista 3D | El navegador tiene WebGL apagado. Activá la aceleración por hardware. |
| Un error inesperado | Queda anotado en `dlc_tool_error.txt`, al lado del programa. **Informe de error…**, en **Ayuda**, guarda un ZIP con eso y los datos de tu equipo que hacen falta, sin tu nombre ni tus carpetas. No se envía solo: adjuntalo en la página del proyecto en GitHub. |
