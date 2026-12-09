/**
 * Worker del generador del libro de aperturas.
 * Recibe una secuencia de jugadas y devuelve la mejor columna con su resultado
 * teórico (victoria / tablas / derrota) usando el solver exacto en modo débil.
 */
import { parentPort } from 'node:worker_threads'
import { CENTER_ORDER, Position } from '../src/engine/bitboard'
import { MinimaxSearch } from '../src/engine/engines/minimax'
import { Solver } from '../src/engine/solver'

const solver = new Solver(24)
const search = new MinimaxSearch()

export interface BookTask {
  id: number
  moves: number[]
  /** Valor teórico conocido de la posición (si se conoce): se detiene al alcanzarlo. */
  target: number | null
  /** Presupuesto por columna en ms (Infinity = sin límite). */
  budgetMs: number
}
export interface BookResult {
  id: number
  moves: number[]
  move: number
  /** -1 / 0 / 1 desde el jugador al turno (null = no demostrado). */
  value: number | null
  /** Valor conocido por columna (null = no evaluada o sin resolver). */
  columns: (number | null)[]
  ms: number
}

function bestMove(task: BookTask): Omit<BookResult, 'id' | 'moves' | 'ms'> {
  const p = Position.fromMoves(task.moves)
  const columns: (number | null)[] = Array(7).fill(null)
  for (const c of CENTER_ORDER) {
    if (p.canPlay(c) && p.isWinningMove(c)) {
      columns[c] = 1
      return { move: c, value: 1, columns }
    }
  }
  const safeMask = p.nonLosingColumns()
  const legal = p.legalMoves()
  const safe = legal.filter((c) => safeMask & (1 << c))
  for (const c of legal) if (!(safeMask & (1 << c))) columns[c] = -1
  if (safe.length === 0) return { move: legal[0], value: -1, columns }

  // ordenar candidatas con una búsqueda heurística corta
  const heur = search.searchRoot(p, { deadline: performance.now() + 400, columns: safe })
  const order = safe.slice().sort((a, b) => (heur.values[b] ?? -1e9) - (heur.values[a] ?? -1e9))

  // posición perdida por teoría: no vale la pena resolver, se elige la mejor heurística
  if (task.target === -1) return { move: order[0], value: -1, columns }

  for (const c of order) {
    const q = p.clone()
    q.play(c)
    const deadline = Number.isFinite(task.budgetMs) ? performance.now() + task.budgetMs : Infinity
    const r = solver.solve(q, { weak: true, deadline })
    columns[c] = r === null ? null : -Math.sign(r)
    if (columns[c] === 1 || (task.target !== null && columns[c] === task.target)) break
  }
  // mejor valor demostrado; si nada supera una derrota, preferir una columna sin resolver
  let best = order[0]
  let bestVal = -2
  for (const c of order) {
    const v = columns[c] ?? -0.5
    if (v > bestVal) {
      bestVal = v
      best = c
    }
  }
  return { move: best, value: Number.isInteger(bestVal) ? bestVal : null, columns }
}

parentPort!.on('message', (task: BookTask) => {
  const t = performance.now()
  const r = bestMove(task)
  const res: BookResult = { id: task.id, moves: task.moves, ...r, ms: performance.now() - t }
  parentPort!.postMessage(res)
})
