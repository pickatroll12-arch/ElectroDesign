# ElectroDesign

Plataforma de diseño eléctrico para Chile. Dibuja diagramas unilineales, arma el interior de
un tablero en 3D y, más adelante, dibujará multifilares, siguiendo los pliegos técnicos RIC de
la SEC (Decreto Supremo N°8/2019). Es solo de diseño: no simula circuitos ni hace cálculos.

Software libre con licencia GPL-3.0. Funciona sin conexión y no envía datos a ningún servidor.

## Estado: versión 0.2.0

| Modo | Estado |
| --- | --- |
| Unifilar | Disponible |
| Simulador 3D (interior del tablero) | Disponible |
| Multifilar | Previsto para la versión 0.5 |

Un proyecto puede mezclar hojas de los dos modos: el botón `+` junto a las pestañas de las hojas
agrega una hoja unifilar o un tablero 3D, y el PDF del proyecto las trae todas.

El trabajo sin guardar se respalda solo, en el almacenamiento del propio navegador, cada pocos
segundos y cuando la página pasa a segundo plano. Si la página se cierra o el teléfono la descarta,
la pantalla de inicio ofrece recuperarlo. El respaldo se borra al guardar el proyecto en un archivo.
La app de escritorio, además, pregunta antes de cerrar la ventana con cambios sin guardar.

### Unifilar

- Pantalla de inicio con los tres modos.
- Lienzo unifilar con grilla de 5 mm, zoom, desplazamiento, selección, mover, rotar, duplicar,
  deshacer y rehacer. Funciona con ratón, lápiz y dedos.
- 37 símbolos de baja y media tensión, fotovoltaica y respaldo, cada uno con su ficha de datos, más texto libre.
  El buscador entiende siglas y nombres de uso común: VDF, inverter, ATS, fusilera, breaker.
- Herramienta Caja: se arrastra sobre el plano para dibujar el contorno de un tablero (trazo y punto,
  segmentado o continuo) y se ajusta desde las esquinas. La caja de equipo sirve para componentes
  que no tienen símbolo normalizado.
- Conductores ortogonales que siguen unidos a los bornes al mover los símbolos, con cinco tipos:
  fase, neutro (segmentado), tierra de protección (verde, trazo y punto), positivo CC (rojo) y negativo CC (azul).
- Disyuntores con una marca por polo y bobina de disparo opcional para la parada de emergencia.
- Formatos de lámina A4 a 4A0 con los márgenes de la tabla N°18.1.1 del RIC N°18.
- Rotulado según la figura 18.2.2 del RIC N°18.
- Proyectos en un solo archivo `.edz`.
- Exportación a PDF (tamaño real) y SVG.

En `ejemplos/tablero-enchufes.edz` hay un tablero de enchufes industriales dibujado con la app.

### Simulador 3D

Arma el interior de un tablero con sus medidas reales, en milímetros.

- Gabinete mural o autosoportado, con 14 medidas habituales o a medida (de 200 a 2400 mm). Al elegir
  las medidas la app propone los rieles DIN y las canaletas; todo se puede mover, alargar, cortar o quitar.
- Catálogo de 56 equipos genéricos, con modelo 3D propio y medidas que cambian con sus datos
  (polos, corriente, tamaño): protecciones de riel y de caja moldeada, fusibles, contactores, relés,
  variadores, partidores suaves, PLC, fuentes, transformadores, bornes, barras, instrumentos, luces
  piloto, pulsadores, parada de emergencia, enchufes industriales de panel, prensaestopas, ATS, UPS,
  baterías, reguladores de carga, protecciones de corriente continua, conectores MC4 y XT60 y equipos
  a medida.
- Tres caras de montaje: la placa, la puerta (luces, pulsadores, instrumentos, enchufes) y la pared
  inferior (entradas de cables, enchufes).
- Los equipos de riel se enganchan solos al riel más cercano y se pegan al equipo vecino. Lo que va
  sobre la placa se ajusta a una grilla de 5 mm. El botón «Hacer lugar» corta los rieles y canaletas
  que quedan debajo de un equipo.
- Vista 3D que se gira, se acerca y se desplaza con ratón o con los dedos, con vistas de frente, en
  perspectiva y de las entradas, y la puerta oculta, abierta o cerrada. La vista plana muestra las
  tres caras de frente y es la que queda si el equipo no puede dibujar en 3D. La app de escritorio
  dibuja el 3D por software cuando el equipo no tiene aceleración gráfica, como pasa en una máquina virtual.
- Designaciones automáticas (Q1, KM1, H1...) y lista de materiales que agrupa los equipos iguales y
  suma los metros de riel, canaleta y barra.
- Exporta el plano de disposición a escala (PDF o SVG, con marco y rotulado del RIC N°18, cotas,
  datos del tablero y lista de materiales), la imagen de la vista 3D (PNG) y la lista de materiales (CSV).

En `ejemplos/tablero-enchufes-3d.edz` está el tablero de enchufes del ejemplo anterior armado en 3D,
en el mismo proyecto que su unifilar.

#### Avisos

La pestaña Avisos revisa el tablero mientras se arma. Son ayudas para el proyectista: nunca impiden
guardar ni exportar.

De montaje: equipos fuera de su cara, equipos de riel sin riel, equipos encimados, equipos sobre un
riel o una canaleta, equipos que no caben en el fondo del gabinete y equipos de la puerta que chocan
con los de la placa al cerrar.

Del pliego RIC N°02 «Tableros eléctricos»:

| Punto | Qué revisa |
| --- | --- |
| 5.3.5 | Datos de la placa de características |
| 6.1.3 | Cubierta cubre equipos |
| 6.1.15, 6.4.1 | Barra de tierra de protección y puesta a tierra de un gabinete metálico |
| 6.1.16.1 | Canaletas, con su capacidad al 50 % de la sección |
| 6.1.16.3 | 25 % de espacio libre en los rieles para ampliaciones |
| 6.1.20, tabla N°2.2 | Distancias entre barras desnudas y contra las partes metálicas |
| 6.1.21 | Grado IP según el lugar de instalación |
| 6.1.22 | Altura de los dispositivos de comando, entre 0,45 y 2,0 m |
| 6.2.3, 6.2.9 | Barrera en barras desnudas y secuencia R-S-T con sus colores |
| 6.2.12 | Regletas de bornes |
| 6.2.13 | Instrumentos de tensión y corriente desde 100 A |
| 6.2.14, 6.2.15 | Luces piloto por fase y circuito auxiliar con protección de 10 A como máximo |
| 6.6.1, 6.6.2 | Protección general de corte omnipolar y máximo de 25 circuitos por cada una |

Los avisos se apoyan en lo que la app conoce del tablero. No reemplazan la revisión del proyecto
contra el pliego vigente.

#### Lo que todavía no hace

No dibuja el cableado entre equipos, no calcula temperaturas ni corrientes de cortocircuito y no
incluye catálogos de marcas: los equipos son genéricos y la marca y el modelo se escriben en sus datos.

## Origen de los símbolos

1. Ejemplo de diagrama unilineal del anexo 18.5 del RIC N°18: empalme, disyuntor, diferencial, barra.
2. Tabla de simbología del anexo 18.3 del RIC N°18: medidor, motor, generador, batería, tierras.
3. ANSI/IEEE 315 para lo que el RIC no trae, como permite el punto 6.3.10 del RIC N°18.
4. IEC 60617 y el diagrama fotovoltaico de referencia de la SEC para los equipos fotovoltaicos.

Todos los dibujos son propios de este proyecto.

## Descargas

Cada versión publica sus paquetes en la página de
[Releases](https://github.com/pickatroll12-arch/ElectroDesign/releases).

En Linux:

```sh
chmod +x ElectroDesign-*.AppImage
./ElectroDesign-*.AppImage
```

Sin instalar nada: `ElectroDesign.html` es la app completa en un solo archivo, con el simulador 3D
incluido. Se descarga y se abre con doble clic en cualquier navegador, también en el teléfono y sin
conexión. Sirve en equipos donde no se pueden ejecutar programas.

## Desarrollo

Requiere Node.js 22 o superior.

```sh
npm install
npm run dev          # WebApp en modo desarrollo
npm test             # pruebas
npm run typecheck    # revisión de tipos
npm run electron     # compila y abre la app de escritorio
npm run build:html   # genera dist-html/ElectroDesign.html, la app en un solo archivo
npm run dist:linux   # genera AppImage y tar.gz en release/
npm run dist:win     # genera .exe portable y .zip en release/
```

### Estructura

| Carpeta | Contenido |
| --- | --- |
| `src/model` | Modelo del proyecto, formatos de lámina, geometría, historial y archivo `.edz` |
| `src/symbols` | Biblioteca de símbolos |
| `src/editor` | Lienzo, paleta, propiedades y dibujo de la hoja |
| `src/tablero` | Simulador 3D: catálogo de equipos, geometría, avisos, materiales, escena y pantallas |
| `src/io` | Abrir, guardar y exportar |
| `electron` | Ventana de escritorio y acceso a archivos |

### Atajos

| Tecla | Unifilar | Simulador 3D |
| --- | --- | --- |
| V | Seleccionar | Seleccionar |
| H, C | Mover vista, conductor | |
| T | Conductor de tierra de protección | |
| B | Caja de tablero | |
| R | Rotar 90° | Girar 90° |
| Supr | Eliminar | Eliminar |
| Ctrl+Z, Ctrl+Y | Deshacer, rehacer | Deshacer, rehacer |
| Ctrl+D | Duplicar | Duplicar |
| Ctrl+A | Seleccionar todo | Seleccionar todo |
| Ctrl+S, Ctrl+O | Guardar, abrir | Guardar, abrir |
| Ctrl+Mayús+S | Guardar con otro nombre (app de escritorio) | Guardar con otro nombre (app de escritorio) |
| Flechas | Mover la selección 5 mm | Mover 1 mm; con Mayús, 10 mm. Arriba y abajo cambian de riel |
| Rueda | Zoom | Acercar y alejar |
| Arrastrar | Mover lo seleccionado | Girar la vista; sobre un equipo, moverlo |
| Botón derecho o dos dedos | | Desplazar la vista |
| Esc | Cancelar | Terminar de colocar, quitar la selección |
