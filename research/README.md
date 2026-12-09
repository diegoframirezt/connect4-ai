# Proyecto original (Python)

Este directorio conserva, sin cambios, el trabajo entregado en el curso: las versiones V0 a V5 del agente VictorIA, la interfaz en Pygame, el informe y los aportes de cada integrante.

| Archivo | Qué es |
| --- | --- |
| `python/policyV0.py` | MCTS con UCB1, 400 simulaciones aleatorias, reglas de ganar y bloquear |
| `python/policyV1.py` | V0 documentada (misma lógica) |
| `python/policyV2.py` | Ordenamiento táctico de jugadas y simulaciones guiadas |
| `python/policyV3.py` | Filtro de seguridad a 3 jugadas y MCTS como respaldo |
| `python/policyV4.py` | Sistema experto táctico con análisis selectivo a 4 jugadas (la versión entregada) |
| `python/policy.py` | Copia de V4 que usa la interfaz |
| `python/policyV5.py` | Diseño de un MCTS mejorado que no alcanzó a terminarse |
| `python/play_vs_policy.py` | Interfaz gráfica en Pygame |
| `entrega.ipynb` | Informe del proyecto |
| `highlights/` | Aportes principales de cada integrante |

## Ejecutar la interfaz original

```bash
pip install pygame numpy
cd research/python
python play_vs_policy.py
```

## Qué se encontró al portarlo

Los motores se reescribieron en TypeScript en [`web/src/engine`](../web/src/engine). Al hacerlo aparecieron detalles que no se notaban jugando a mano:

- **MCTS (V0 a V3 y V5):** el resultado de cada simulación se guarda siempre desde el punto de vista del jugador raíz y UCB1 maximiza en todos los niveles, así que en los turnos del rival el árbol elige las jugadas que más le convienen a la IA. Se corrigió con la convención negamax.
- **V4:** revisa los "forks" del rival antes que sus victorias inmediatas. Como `get_winner` recorre todo el tablero, una columna donde el rival ya gana también cuenta como fork, y si hay otro fork más central la IA lo bloquea y pierde en la jugada siguiente.
- **V5:** `mount()` usa una variable `timeout` que no existe, así que el agente no llega a ejecutarse.
- El README original decía que la versión final usaba MCTS; en realidad `policy.py` (V4) es un motor de reglas sin simulaciones.

Las versiones originales con sus bugs siguen disponibles en el sitio (Laboratorio y Arena) para medir cuánto costaban.
