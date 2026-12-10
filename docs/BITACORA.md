# Bitácora

Cómo llegó el proyecto a su estado actual, en orden. Lo técnico de los motores está en el [README](../README.md); las reglas de la interfaz y cómo revisarla, en [INTERFAZ.md](INTERFAZ.md).

## Noviembre de 2025: proyecto de clase

Entre el 23 y el 24 de noviembre de 2025, para un curso de inteligencia artificial, el equipo (Andrey Conejo, Juan José Rodríguez y Diego Ramírez) escribió un agente de Conecta 4 en Python que pasó por seis versiones:

| Versión | Qué agregó |
| --- | --- |
| V0 | Monte Carlo Tree Search con UCB1 |
| V1 a V3 | Ajustes al MCTS; la V2 corrige una redundancia en las simulaciones |
| V4 | Sistema experto táctico: gana, bloquea, detecta dobles amenazas y mira 4 jugadas adelante. Es la versión entregada |
| V5 | MCTS con simulaciones tácticas. Quedó diseñada pero no alcanzó a funcionar |

La entrega incluyó un informe en notebook (`research/entrega.ipynb`), una interfaz en Pygame y una guía de uso. Todo sigue en [`research/`](../research/), sin cambios.

## 9 de diciembre de 2026: del notebook al sitio

### Motores en TypeScript (`f30365f`)

El código de Python se movió a `research/` (`904c240`) y los motores se reescribieron en TypeScript sobre bitboards: 49 bits repartidos en dos enteros de 32, con los desplazamientos de 64 bits emulados.

- **V0** en dos variantes: la original, con su bug, y la corregida.
- **V4** portada fielmente, también original y corregida.
- **V5** terminada: simulaciones tácticas y MCTS-Solver.
- Dos motores nuevos: **Minimax** alfa-beta con profundización iterativa y el **Oráculo**, un solver exacto con libro de aperturas.

Las pruebas comparan el bitboard y el solver contra fuerza bruta y reproducen los dos bugs originales.

Al portar aparecieron esos dos bugs:

- **V0 a V3:** el MCTS evaluaba todo desde el punto de vista de la IA, así que en los turnos del rival elegía las jugadas que más le convenían a la IA.
- **V4:** revisaba las dobles amenazas antes que las victorias del rival.

El README explica los dos con cifras.

### El sitio (`81e2196`)

Vite, React y TypeScript, con los motores en Web Workers y sin servidor. Tiene cuatro páginas:

- **Jugar:** contra cualquier motor, viendo cómo evalúa cada columna.
- **Arena:** dos motores juegan entre sí.
- **Laboratorio:** ranking Elo, matriz de enfrentamientos y precisión frente a la teoría.
- **Cómo funciona.**

### Libro, torneo y verificación (`446c3dd`)

- **Libro de aperturas:** 10 687 posiciones resueltas por el solver (`npm run book`).
- **Torneo de todos contra todos:** 2 744 partidas a 300 ms por jugada, de donde salen el Elo y la precisión (`npm run tournament`).
- **Verificación:** el Oráculo gana las 150 partidas en que empieza desde el tablero vacío (`npm run verify`).

### Despliegue (`52e8910`, `6cdc2b9`)

- **Vercel:** publica https://victoria-connect4.vercel.app con cada push a `main`.
- **GitHub Actions:** solo corre linter, pruebas y build.

## La interfaz, en cinco pasadas

Todas son del mismo 9 de diciembre de 2026. Las dos últimas salieron de defectos que señaló el usuario y que la revisión anterior no había visto.

### 1. Rediseño (`caedbce`, `aacc3d8`)

- **Identidad propia:** azul tinta, tablero azul con relieve, Unbounded para títulos y Figtree para texto.
- **Jugar:**
  - Rivales ordenados por Elo.
  - Panel con lo que piensa la IA: tiempo usado, veredicto, métricas y línea esperada.
  - Pistas del Oráculo dentro de las columnas.
  - Historial de jugadas y revisión al terminar.
- **Navegación:** rutas reales (`/jugar`, `/arena`…) y pestañas inferiores en el teléfono.
- **Para compartir:** imagen y metadatos (`aacc3d8`).

### 2. Movimiento (`60968d2`)

- **Tokens:** todas las duraciones, curvas y resortes salen de `web/src/ui/motion.ts`.
- **Las fichas:** caen con gravedad y rebotan una vez. Al deshacer se levantan, y al empezar otra partida el tablero se vacía por abajo.
- **La victoria:** está orquestada. Laten las fichas ganadoras, luego se dibuja la línea y al final entra la tarjeta.
- **Movimiento reducido:** cada animación tiene su versión.

### 3. Diseño adaptable (`be39ef5`)

Pedido: «Siguen habiendo bastantes problemas tanto en desktop como en movil».

- **Tamaño del tablero:** depende del alto de la pantalla (`BOARD_FIT`), reservando por página lo que lo rodea (`--chrome`).
- **Escritorio:** dos columnas de 1024 a 1279 px y tres desde 1280.
- **Teléfono acostado:** tablero a la izquierda y panel a la derecha.
- **Tableta:** paneles en dos columnas.
- **Pantallas táctiles:** sin la franja de la ficha fantasma.

### 4. Textos encimados (`0b83fae`)

Pedido: «en desktop los textos se siguen saliendo en varias partes, no hay margenes … Te estas saltando muchas partes basicas».

**Causa:** etiquetas y titulares que cambian varias veces por segundo (la Arena juega a 0,15 s por jugada) usaban fundidos cruzados. Cuando el texto cambiaba antes de que terminara el fundido, quedaban dos textos a medio desvanecer, uno encima del otro.

La revisión anterior no lo vio por dos motivos:

- solo medía el desborde de la página y el tamaño del tablero;
- solo miraba pantallas quietas.

**Corrección:** esos textos ahora se reemplazan en su sitio y solo cambia el color. Además:

- Se quitó la píldora «Pensando», que recortaba el título del panel.
- La línea esperada muestra 12 jugadas y resume el resto en «+N».
- La línea de tiempo de Cómo funciona quedó dentro del margen.

Se midió con un muestreo de textos a medio desvanecer durante la Arena: antes 12 a 17 casos por muestreo, después ninguno.

### 5. Margen real (`74f6fe9`)

Pedido: el texto de la tarjeta de resultado («Ganó VictorIA V5 / En 18 jugadas. Vas 0–2 contra VictorIA V5.») tocaba el borde, «noo quiero que esto se repita en ningun otro sitio de la pagina».

**Causa:** la tarjeta tenía una altura fija de 100 px que se comía su relleno.

**Corrección:**
- **Tarjeta de resultado:** relleno de 20 px a los lados y 16 px arriba y abajo. Cubre las barras sin mover el tablero.
- **Barras de evaluación:** se dimensionan por el ancho real de la franja (container queries) y la etiqueta ocupa la columna entera. Antes usaban el 68% de la columna y un tamaño según la pantalla, y en un teléfono acostado las palabras se pisaban.
- **Arena:** con un tablero angosto, los nombres van en una fila y el marcador debajo, en vez de recortarse en «Victorl…».

Para que no se repita, el detector ahora exige margen mínimo en cada tarjeta y botón, y marca cualquier texto recortado. Las reglas quedaron escritas en [INTERFAZ.md](INTERFAZ.md), y la revisión pasó al repositorio (`web/scripts/qa/`, `npm run qa`).

## Lo aprendido

- **Una pantalla quieta no basta.** Los defectos aparecían con los motores jugando rápido, al terminar una partida, en la revisión o en una derrota con el nombre largo. La revisión recorre esos estados.
- **Se mira donde lo ve el usuario:** su Chrome de escritorio (1707×825 px a 150%), además de los tamaños de referencia.
- **Un texto que cambia rápido no se anima con fundidos.**
- **Lo que vive dentro del tablero se dimensiona por el tablero, no por la pantalla.** Un `sm:` o `lg:` mide la ventana, no el espacio que tiene el texto.
- **Truncar con «…» esconde el problema en vez de resolverlo.**

## Estado al 9 de diciembre de 2026

- **Publicado:** https://victoria-connect4.vercel.app desde `74f6fe9`.
- **Calidad:** 31 pruebas en verde; el linter solo da 4 avisos `set-state-in-effect`, que ya estaban.
- **Revisión de interfaz limpia en 11 tamaños:**
  - escritorio: 1707×825, 1568×758, 1280×720, 1366×768, 1440×900, 1920×1080 y 1024×768;
  - teléfono: 390×844, 360×740 y 844×390 acostado;
  - tableta: 820×1180.

## Pendiente

- Los 4 avisos `set-state-in-effect` del linter en `ArenaPage.tsx` y `PlayPage.tsx`.
- En escritorio queda una franja vacía entre las barras y el tablero: es la zona donde aparece la ficha que vas a soltar. Funciona, pero se ve como espacio sin usar.
- La revisión de interfaz se corre a mano. Llevarla a GitHub Actions con un navegador sin ventana la haría correr en cada push.
