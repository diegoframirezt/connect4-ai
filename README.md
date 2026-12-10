# VictorIA: Conecta 4 contra seis generaciones de IA

**[Jugar en el navegador](https://victoria-connect4.vercel.app)**

![Partida contra Minimax con las pistas del Oráculo: solo una columna gana, y se ve dentro del tablero](docs/screenshot.jpg)

Empezó como un proyecto de clase de inteligencia artificial: un agente de Conecta 4 en Python que pasó por cinco versiones, de un Monte Carlo Tree Search básico a un sistema experto táctico. Este repositorio lo convierte en un sitio donde cualquiera puede:

- **jugar contra cada versión** y ver en vivo cómo evalúa cada columna: cuántas posiciones revisa, qué tan lejos ve y qué línea espera;
- **pedir pistas al Oráculo**, que marca qué columnas ganan, empatan o pierden y en cuántas jugadas;
- **revisar la partida al terminar**: el Oráculo señala cada jugada que empeoró el resultado, tuya o de la IA;
- **ponerlas a jugar entre ellas** en la Arena, en partidas sueltas o seguidas;
- **ver el torneo completo** en el Laboratorio.

Además, en el camino:

- **corrige dos bugs del código original** que no se notaban jugando a mano, y mide cuánto costaban;
- **termina la V5**, que el equipo diseñó y no alcanzó a hacer funcionar;
- **agrega dos motores nuevos**: Minimax con alfa-beta y un **solver exacto** que juega perfecto.

Todo corre en el navegador, en Web Workers, sin servidor. El sitio se despliega en Vercel con cada cambio en `main`, y GitHub Actions corre las pruebas.

## Los rivales

| Motor | Técnica | Origen | Elo | Precisión |
| --- | --- | --- | ---: | ---: |
| **Oráculo** | Solver exacto + libro de aperturas | Nuevo | 1385 | 96,2 % |
| **VictorIA V5** | MCTS-Solver con simulaciones tácticas | Diseñada en clase, terminada aquí | 1321 | 91,6 % |
| **Minimax** | Alfa-beta con profundización iterativa | Nuevo | 1219 | 85,7 % |
| **VictorIA V0** | Monte Carlo Tree Search | Clase, con el bug corregido | 1153 | 81,2 % |
| **VictorIA V4** | Sistema experto táctico a 4 jugadas | Clase (versión entregada), con el bug corregido | 817 | 63,7 % |
| **V4 original** | El policyV4.py tal cual | Clase | 647 | 55,6 % |
| **V0 original** | El policyV0.py tal cual | Clase | 551 | 52,0 % |
| **Azar** | Jugadas aleatorias | Línea base | 0 | 37,8 % |

El Elo sale de un torneo de todos contra todos (`npm run tournament`): 2744 partidas, 300 ms por jugada, cada pareja juega las 49 aperturas posibles de dos jugadas con cada color. Azar está anclado en 0.

**Precisión** es el porcentaje de partidas en que el motor no terminó peor que el resultado teórico de la apertura, que el solver conoce. Mide errores propios, sin importar el rival. Los fallos del Oráculo vienen de posiciones de esas aperturas que quedan fuera de su libro y no alcanza a resolver en 300 ms; desde el tablero vacío, que es como juega una persona, `npm run verify` comprueba que cuando empieza gana siempre.

## Qué se encontró al portar el código

**El MCTS creía que el rival le ayudaba.** En `policyV0.py` a `policyV3.py` el resultado de cada simulación se guardaba siempre desde el punto de vista del jugador raíz y UCB1 maximizaba en todos los niveles del árbol. En los turnos del rival, el árbol elegía las jugadas más convenientes para la IA. La corrección es la convención negamax: cada nodo se evalúa desde quien hizo la jugada. Con el mismo tiempo, la V0 corregida le saca el 100% de los puntos a la original (98 victorias, 0 tablas y 0 derrotas) y sube de 551 a 1153 de Elo.

**V4 revisaba los forks antes que las victorias del rival.** Como `get_winner` recorre todo el tablero, una columna donde el rival ya gana también cuenta como "fork"; si había otro fork más central, la IA lo bloqueaba y perdía en la jugada siguiente. La V4 corregida le saca el 56% de los puntos a la original (30 victorias, 49 tablas y 19 derrotas) y sube de 647 a 817 de Elo.

Las versiones originales siguen disponibles en la Arena y el Laboratorio para compararlas.

## Cómo funciona

| | |
| --- | --- |
| **Bitboards** | El tablero ocupa 49 bits (7 columnas de 6 filas más un bit centinela). JavaScript solo hace operaciones de bits de 32, así que se divide en dos enteros y los desplazamientos de 64 bits se emulan. Detectar cuatro en línea son unas pocas operaciones. |
| **MCTS (V0, V5)** | UCB1 sobre bitboards. La V5 usa simulaciones tácticas (gana si puede, bloquea si debe, nunca juega debajo de una amenaza rival) y MCTS-Solver, que propaga victorias y derrotas demostradas dentro del árbol. |
| **Reglas (V4)** | Port fiel del sistema experto original sobre una matriz, con la misma semántica que el Python para que la versión "original" reproduzca su bug exactamente. |
| **Minimax** | Negamax alfa-beta con profundización iterativa, tabla de transposición y ordenamiento por amenazas. La evaluación cuenta las amenazas según su paridad: al que empieza le sirven las filas impares y al otro las pares. |
| **Oráculo** | Solver exacto: negamax con ventana nula y búsqueda binaria del valor, tabla de transposición con cotas superior e inferior, y poda de jugadas que pierden de inmediato. Unos 7 millones de posiciones por segundo en el navegador. Las primeras jugadas salen de un libro de aperturas calculado con el mismo solver (`npm run book`). |

Las técnicas del solver siguen el tutorial de Pascal Pons, [Solving Connect 4](https://blog.gamesolver.org/solving-connect-four/01-introduction/), reimplementadas desde cero en TypeScript.

### Pruebas

`npm test` compara el bitboard y el solver contra una implementación de fuerza bruta en miles de posiciones aleatorias, verifica que cada motor gane y bloquee cuando debe, y reproduce los dos bugs originales.

## Estructura

```
web/                 sitio (Vite + React + TypeScript)
  src/engine/        motores, independientes de la interfaz
  src/ui/            interfaz
  src/data/          libro de aperturas y resultados del torneo
  scripts/           generador del libro, torneo y verificación del Oráculo
  scripts/qa/        revisión automática de la interfaz
docs/                bitácora del proyecto y reglas de la interfaz
research/            proyecto original en Python, informe y aportes del equipo
```

La [bitácora](docs/BITACORA.md) cuenta cómo llegó el proyecto hasta aquí, del notebook de clase al sitio, y qué falta. Las reglas de diseño de la interfaz y cómo revisarla antes de publicar están en [docs/INTERFAZ.md](docs/INTERFAZ.md).

## Ejecutar en local

```bash
cd web
npm install
npm run dev          # sitio en http://localhost:5173
npm test             # pruebas
npm run book         # regenerar el libro de aperturas (usa todos los núcleos)
npm run tournament   # regenerar el torneo
npm run qa:check     # revisión de interfaz en 11 tamaños con Chrome sin ventana (ver docs/INTERFAZ.md)
```

La interfaz original en Pygame sigue funcionando: ver [`research/`](research/).

## Créditos

Las versiones V0 a V5 en Python, el informe y la interfaz en Pygame son de un proyecto de clase hecho en equipo por Andrey Conejo ([@Andrey10co](https://github.com/Andrey10co)), Juan José Rodríguez ([@JuanJoseRodriguezF](https://github.com/JuanJoseRodriguezF)) y Diego Ramírez. El historial de commits del proyecto original se conserva en este repositorio.

La reescritura en TypeScript, Minimax, el Oráculo, el libro de aperturas, el torneo y el sitio son de Diego Ramírez.
