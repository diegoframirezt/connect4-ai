# Interfaz

Las reglas de diseño del sitio y cómo revisarlas antes de publicar. Cada regla de texto viene de un defecto real; la historia está en la [bitácora](BITACORA.md).

## Identidad

Los tokens están en `web/src/index.css` (`@theme`).

| Token | Valor | Uso |
| --- | --- | --- |
| `ink` | `#0c1130` | Fondo |
| `ink-2` a `ink-4` | `#131a40`, `#1d2656`, `#283372` | Superficies, controles y estados activos |
| `board` / `board-edge` | `#1f33b0` / `#2f47d6` | El tablero |
| `paper` | `#eef0fa` | Texto principal |
| `mist` / `haze` | `#959ec8` / `#5a6394` | Texto secundario y terciario |
| `red` / `amber` | `#f2493d` / `#f7b928` | Las dos fichas, siempre del mismo lado |
| `win` / `draw` / `loss` | `#45e0a8` / `#a3abd6` / `#ff6b8b` | Evaluación: gana, tablas, pierde |

- **Tipografía:** Unbounded (`font-display`) para títulos, cifras y marcador; Figtree (`font-sans`) para todo lo demás. Las cifras usan `.tabular`.
- **Superficies:** un solo nivel de tarjeta (`.surface`, radio de 20 px), sin tarjetas dentro de tarjetas.
- **Foco:** contorno ámbar de 2 px.

## El tablero manda

El tablero tiene que caber entero en la primera pantalla, con todo lo que lo rodea.

- **`BOARD_FIT`** (`web/src/ui/layout.ts`) fija su ancho máximo: el alto de la pantalla, menos lo que ocupa el resto de la vista, multiplicado por la proporción del tablero, con un mínimo de 240 px.
- **«Lo que ocupa el resto»** es `--chrome`: una clase en el contenedor del tablero, con un valor por tamaño de pantalla.

| Página | Base | `sm` 640 | `lg` 1024 | `xl` 1280 | `short` |
| --- | ---: | ---: | ---: | ---: | ---: |
| Jugar | 300 px | 390 px | 345 px | 295 px | 150 px |
| Arena | 330 px | 430 px | 330 px | — | 190 px |

Si se agrega algo encima o debajo del tablero, hay que subir el `--chrome` de esa página en lo que mida.

- **Variantes propias** (`index.css`):
  - `short`: teléfono acostado, hasta 540 px de alto. Tablero a la izquierda y panel a la derecha.
  - `tablet`: de 768 a 1023 px de ancho, con altura de sobra.
- **Columnas en Jugar:** una columna en el teléfono, dos desde 1024 px (los rivales pasan a una fila arriba) y tres desde 1280.
- **Sin franja sobre el tablero.** Con cursor, la ficha que vas a soltar se ve translúcida en la celda donde caería. Las fichas entran desde detrás del borde superior.
- **`COARSE`:** pantalla táctil sin cursor. No hay previsualización y la matriz del Laboratorio se toca en vez de recorrerse con el cursor.
- **Tarjeta de resultado:** ocupa el lugar de las barras, con el título a la izquierda y los botones a la derecha, dentro del alto de la franja. El tablero no se mueve al terminar.
  - Las jugadas y el récord van en la línea de estado bajo el tablero.
  - En un tablero de menos de 27rem (teléfono) la tarjeta no cabe en una fila: apila título y botones y reemplaza a las barras.
  - Con el teléfono acostado no hay alto para eso: la tarjeta va arriba de la columna derecha y las barras quedan en su sitio, invisibles.

## Movimiento

Todo valor de movimiento sale de `web/src/ui/motion.ts`: duraciones, curvas, distancias, escalas, resortes, la física de la ficha (`discPhysics`) y la secuencia de la victoria (`winSequence`). Los componentes no escriben números sueltos.

- **Movimiento reducido:** cada animación tiene una versión que solo cambia la opacidad, y rápido.
- **Los tirones** se juzgan con el build de producción (`npm run preview`), no con el servidor de desarrollo.

## Reglas de texto

Estas cinco reglas se rompieron alguna vez. No se negocian.

1. **Margen mínimo.** El texto de una tarjeta queda al menos a 12 px de cada borde; en la práctica, `px-5 py-4`. En botones, chips y etiquetas: 6 px a los lados y 2 px arriba y abajo.
   - Una tarjeta no lleva altura fija si eso le come el relleno.
2. **Un texto que cambia varias veces por segundo no se anima con fundidos cruzados.** Se reemplaza en su sitio y, como mucho, cambia el color.
   - Aplica a las etiquetas de las barras, los titulares de los paneles de la IA, el estado bajo el tablero y la línea esperada.
   - Con `AnimatePresence` en `mode="wait"` o `popLayout`, la Arena (0,15 s por jugada) deja textos a medio desvanecer, encimados.
3. **Lo que vive dentro del tablero se dimensiona por el tablero, con container queries (`@container`, `@[20rem]:`), no por la pantalla.** Las barras y el marcador de la Arena hacen esto.
   - Un `sm:` o `lg:` mide la ventana. En un teléfono acostado la ventana es ancha, pero el tablero mide 240 px.
4. **No se trunca con «…» un texto que puede bajar de línea.** Nombres, etiquetas y títulos se acomodan con `text-balance` y `leading-tight`.
   - Si de verdad no cabe, se reorganiza el bloque (el marcador pasa a dos filas) o se oculta lo que repite información que ya está en otra parte (las etiquetas de las barras en una franja de menos de 20rem).
   - Los `truncate` que quedan son una red de seguridad: la revisión falla si alguno llega a cortar.
5. **Lo que queda debajo de otra cosa se oculta del todo** (`invisible`, `visibility: hidden`), no solo con opacidad 0.
   - Por ejemplo, las barras bajo la tarjeta de resultado.

## Revisión antes de publicar

La revisión revisa cada texto en cada estado de cada página. Mirar una captura de pantalla quieta no es revisar.

```bash
cd web
npm run qa:check                        # compila y revisa los 11 tamaños sin ventana (unos 10 minutos)
npm run qa:check -- 1707x825 390x844    # solo esos tamaños
```

`web/scripts/qa/run.mjs` usa el Chrome instalado (o el de `CHROME_PATH`) por el protocolo de DevTools, sin dependencias nuevas. Sirve el build en el puerto 5199 y activa la emulación táctil en teléfono y tableta; si la emulación no toma, se detiene. Termina con código 0 si está limpio y 1 si hay hallazgos, que imprime por página y estado. Corre solo en local: no forma parte de GitHub Actions.

Para mirar un caso a mano:

```bash
npm run qa      # compila, copia web/scripts/qa/*.js a dist/ y sirve en http://localhost:5198
```

En Chrome, con DevTools en `http://localhost:5198/jugar`:

```js
eval(await fetch('/harness.js').then(r => r.text()))
document.body.innerHTML = ''
await __qa([[1707, 825], [1280, 720]])   // {} es limpio
```

- **`detect.js`** marca texto que:
  - se sale de la pantalla o de su tarjeta;
  - queda sin margen;
  - está recortado;
  - está encima de otro.

  Ignora lo que no se ve: texto transparente, `.sr-only` y lo que queda fuera de un carrusel. También el encabezado y las pestañas fijas, que tapan el contenido al desplazar.
- **Geometría:** además del texto, comprueba dos cosas.
  - El tablero cabe entero en la primera vista, por encima de las pestañas inferiores en el teléfono.
  - La tarjeta de resultado no tapa el tablero y nada se sale de ella.
- **`harness.js`** abre cada página en un iframe del tamaño pedido y recorre sus estados:
  - **Jugar:** inicio, con pistas, victoria, derrota contra VictorIA V5 (el texto de resultado más largo) y revisión.
  - **Arena:** muestreo cada 250 ms durante una partida a 0,15 s, incluidos textos a medio desvanecer, y al terminar.
  - **Laboratorio y Cómo funciona:** después de bajar hasta el final.

Cada tamaño tarda unos 50 s; conviene pasar dos o tres por llamada.

### Tamaños

| Grupo | Tamaños | Emulación |
| --- | --- | --- |
| Escritorio | 1707×825, 1568×758, 1280×720, 1366×768, 1440×900, 1920×1080, 1024×768 | Sin táctil |
| Teléfono | 390×844, 360×740, 844×390 (acostado) | Táctil: en DevTools, «mobile, touch» |
| Tableta | 820×1180 | Táctil |

El 1707×825 es el Chrome del usuario: una pantalla de 2560 px a 150%.

La emulación táctil importa porque la página cambia con `pointer: coarse`: sin la franja de la ficha fantasma, con matriz tocable. Por eso los tamaños de teléfono se revisan con ella activa.

### Lista final

- [ ] `npm run qa:check` termina sin hallazgos.
- [ ] Vistazo en el Chrome real, a 1707×825: Jugar con pistas, tarjeta de resultado, Arena jugando a 0,15 s.
- [ ] `npm run lint`, `npm test` y `npm run build` limpios.
- [ ] Después del push: el despliegue de Vercel en *Ready* y GitHub Actions en verde.
