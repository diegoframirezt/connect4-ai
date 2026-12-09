/**
 * Minimax con poda alfa-beta de profundidad limitada.
 *
 *  - Profundización iterativa con límite de tiempo.
 *  - Tabla de transposición (profundidad, cota, mejor jugada).
 *  - Poda táctica: bloqueos forzados y nunca jugar debajo de una amenaza rival.
 *  - Ordenamiento: mejor jugada de la TT, luego jugadas que crean más amenazas.
 *  - Evaluación por amenazas con paridad (regla de Allis): al primer jugador le
 *    sirven las amenazas en filas impares (1, 3, 5) y al segundo en las pares.
 *
 * Valores: ±(1000 + puntaje exacto) para victorias/derrotas demostradas,
 * |v| < 1000 para evaluaciones heurísticas.
 */
import {
  BOARD_HI,
  BOARD_LO,
  BOTTOM_HI,
  BOTTOM_LO,
  CELLS,
  CENTER_ORDER,
  COL_HI,
  M28,
  Position,
  WIDTH,
  WIN,
  colMask,
  popcount,
  winningCells,
} from '../bitboard'
import { now } from '../rng'
import { movesToEnd } from '../solver'
import type { ColumnEval, Engine, EngineId, Outcome, ThinkInfo, ThinkRequest, ThinkResult } from '../types'
import { emptyColumns } from '../types'

export const WIN_BASE = 1000
const INF = 1 << 20

// filas 1, 3, 5 (contando desde 1) = índices 0, 2, 4
const ODD_LO = BOTTOM_LO * 0b010101
const ODD_HI = BOTTOM_HI * 0b010101
const EVEN_LO = BOTTOM_LO * 0b101010
const EVEN_HI = BOTTOM_HI * 0b101010
const CENTER_LO = 63 << 21

class Abort extends Error {}
const ABORT = new Abort('timeout')

const EXACT = 1
const LOWER = 2
const UPPER = 3

class MinimaxTT {
  readonly size = 1 << 20
  keys = new Float64Array(this.size)
  vals = new Int16Array(this.size)
  depth = new Int8Array(this.size)
  flag = new Int8Array(this.size)
  best = new Int8Array(this.size)
  clear() {
    this.keys.fill(0)
    this.flag.fill(0)
  }
}

const SORT_L = new Int32Array((CELLS + 1) * WIDTH)
const SORT_H = new Int32Array((CELLS + 1) * WIDTH)
const SORT_S = new Int32Array((CELLS + 1) * WIDTH)
const SORT_C = new Int8Array((CELLS + 1) * WIDTH)

/** Evaluación heurística desde el jugador al turno. */
export function evaluate(cH: number, cL: number, mH: number, mL: number, moves: number): number {
  const oH = cH ^ mH
  const oL = cL ^ mL
  winningCells(cH, cL, mH, mL)
  const myL = WIN.lo
  const myH = WIN.hi
  winningCells(oH, oL, mH, mL)
  const opL = WIN.lo
  const opH = WIN.hi
  const first = (moves & 1) === 0
  const myGoodL = first ? ODD_LO : EVEN_LO
  const myGoodH = first ? ODD_HI : EVEN_HI
  const opGoodL = first ? EVEN_LO : ODD_LO
  const opGoodH = first ? EVEN_HI : ODD_HI
  let s = 0
  s += 9 * (popcount(myL & myGoodL) + popcount(myH & myGoodH)) + 4 * (popcount(myL & ~myGoodL) + popcount(myH & ~myGoodH))
  s -= 9 * (popcount(opL & opGoodL) + popcount(opH & opGoodH)) + 4 * (popcount(opL & ~opGoodL) + popcount(opH & ~opGoodH))
  s += 3 * (popcount(cL & CENTER_LO) - popcount(oL & CENTER_LO))
  return Math.max(-WIN_BASE + 1, Math.min(WIN_BASE - 1, s))
}

export interface RootSearchResult {
  /** Valor de cada columna (desde el jugador al turno), null = ilegal. */
  values: (number | null)[]
  best: number
  depth: number
  nodes: number
  pv: number[]
  /** Todas las columnas tienen valor exacto (victoria/derrota/tablas). */
  solved: boolean
}

export class MinimaxSearch {
  nodes = 0
  private tt = new MinimaxTT()
  private deadline = Infinity

  clear() {
    this.tt.clear()
  }

  private negamax(cH: number, cL: number, mH: number, mL: number, moves: number, depth: number, alpha: number, beta: number): number {
    this.nodes++
    if ((this.nodes & 4095) === 0 && now() > this.deadline) throw ABORT

    let posL = (mL + BOTTOM_LO) & BOARD_LO
    let posH = (mH + BOTTOM_HI) & BOARD_HI
    winningCells(cH ^ mH, cL ^ mL, mH, mL)
    const oL = WIN.lo
    const oH = WIN.hi
    const fL = posL & oL
    const fH = posH & oH
    const lossScore = -(WIN_BASE + ((CELLS - moves) >> 1))
    if (fL | fH) {
      if ((fL & (fL - 1)) | (fH & (fH - 1)) || (fL && fH)) return lossScore
      posL = fL
      posH = fH
    }
    const nL = posL & ~((oL >>> 1) | ((oH << 27) & M28))
    const nH = posH & ~(oH >>> 1)
    if ((nL | nH) === 0) return lossScore
    if (moves >= CELLS - 2) return 0
    if (depth <= 0) return evaluate(cH, cL, mH, mL, moves)

    const key = (cH + mH) * 268435456 + (cL + mL)
    const idx = key % this.tt.size
    let ttMove = -1
    if (this.tt.keys[idx] === key && this.tt.flag[idx]) {
      ttMove = this.tt.best[idx]
      if (this.tt.depth[idx] >= depth) {
        const v = this.tt.vals[idx]
        const f = this.tt.flag[idx]
        if (f === EXACT) return v
        if (f === LOWER && v >= beta) return v
        if (f === UPPER && v <= alpha) return v
      }
    }

    const base = moves * WIDTH
    let n = 0
    for (let i = 0; i < WIDTH; i++) {
      const col = CENTER_ORDER[i]
      let mvL = 0
      let mvH = 0
      if (COL_HI[col]) {
        mvH = nH & colMask(col)
        if (!mvH) continue
      } else {
        mvL = nL & colMask(col)
        if (!mvL) continue
      }
      winningCells(cH | mvH, cL | mvL, mH, mL)
      const score = col === ttMove ? 1000 : popcount(WIN.lo) + popcount(WIN.hi)
      let j = n++
      while (j > 0 && SORT_S[base + j - 1] < score) {
        SORT_S[base + j] = SORT_S[base + j - 1]
        SORT_L[base + j] = SORT_L[base + j - 1]
        SORT_H[base + j] = SORT_H[base + j - 1]
        SORT_C[base + j] = SORT_C[base + j - 1]
        j--
      }
      SORT_S[base + j] = score
      SORT_L[base + j] = mvL
      SORT_H[base + j] = mvH
      SORT_C[base + j] = col
    }

    const alpha0 = alpha
    let best = -INF
    let bestCol = SORT_C[base]
    for (let i = 0; i < n; i++) {
      const score = -this.negamax(cH ^ mH, cL ^ mL, mH | SORT_H[base + i], mL | SORT_L[base + i], moves + 1, depth - 1, -beta, -alpha)
      if (score > best) {
        best = score
        bestCol = SORT_C[base + i]
      }
      if (score > alpha) alpha = score
      if (alpha >= beta) break
    }
    this.tt.keys[idx] = key
    this.tt.vals[idx] = best
    this.tt.depth[idx] = depth
    this.tt.best[idx] = bestCol
    this.tt.flag[idx] = best <= alpha0 ? UPPER : best >= beta ? LOWER : EXACT
    return best
  }

  /** Valor de una columna jugada desde `p` (desde el jugador al turno en `p`). */
  private childValue(p: Position, col: number, depth: number): number {
    if (p.isWinningMove(col)) return WIN_BASE + ((CELLS + 1 - p.moves) >> 1)
    const q = p.clone()
    q.play(col)
    if (q.moves === CELLS) return 0
    // si el rival puede ganar de inmediato, la jugada pierde
    if (q.canWinNext()) return -(WIN_BASE + ((CELLS + 1 - q.moves) >> 1))
    return -this.negamax(q.cH, q.cL, q.mH, q.mL, q.moves, depth - 1, -INF, INF)
  }

  private principalVariation(p: Position, first: number): number[] {
    const pv = [first]
    const q = p.clone()
    q.play(first)
    for (let i = 0; i < 12 && q.moves < CELLS; i++) {
      const key = q.key()
      const idx = key % this.tt.size
      if (this.tt.keys[idx] !== key || !this.tt.flag[idx]) break
      const col = this.tt.best[idx]
      if (!q.canPlay(col)) break
      const wins = q.isWinningMove(col)
      pv.push(col)
      q.play(col)
      if (wins) break
    }
    return pv
  }

  /**
   * Profundización iterativa con evaluación completa de cada columna en la raíz
   * (para poder mostrar el valor de todas las jugadas).
   */
  searchRoot(
    p: Position,
    opts: { deadline: number; maxDepth?: number; columns?: readonly number[]; onIteration?: (r: RootSearchResult) => void },
  ): RootSearchResult {
    const startNodes = this.nodes
    const legal = (opts.columns ?? p.legalMoves()).filter((c) => p.canPlay(c))
    const maxDepth = Math.min(opts.maxDepth ?? CELLS, CELLS - p.moves)
    let result: RootSearchResult = { values: Array(WIDTH).fill(null), best: legal[0], depth: 0, nodes: 0, pv: [legal[0]], solved: false }
    let order = legal.slice().sort((a, b) => CENTER_ORDER.indexOf(a) - CENTER_ORDER.indexOf(b))
    this.deadline = opts.deadline
    try {
      for (let depth = 1; depth <= maxDepth; depth++) {
        const values: (number | null)[] = Array(WIDTH).fill(null)
        for (const col of order) values[col] = this.childValue(p, col, depth)
        // la mejor: mayor valor; desempate hacia el centro (order ya está así)
        let best = order[0]
        for (const col of order) if ((values[col] as number) > (values[best] as number)) best = col
        // exacto si todas son victoria/derrota demostradas o se llegó al final del tablero
        const solved = order.every((c) => Math.abs(values[c] as number) >= WIN_BASE) || depth >= CELLS - p.moves
        result = { values, best, depth, nodes: this.nodes - startNodes, pv: this.principalVariation(p, best), solved }
        opts.onIteration?.(result)
        if (result.solved) break
        if (Math.abs(values[best] as number) >= WIN_BASE && (values[best] as number) > 0) break
        order = order.slice().sort((a, b) => (values[b] as number) - (values[a] as number))
      }
    } catch (e) {
      if (e !== ABORT) throw e
    } finally {
      this.deadline = Infinity
    }
    result.nodes = this.nodes - startNodes
    return result
  }
}

/** Traduce un valor minimax a una evaluación de columna para la interfaz. */
export function valueToColumn(v: number, ply: number): ColumnEval {
  if (v >= WIN_BASE) {
    const s = v - WIN_BASE
    return { value: 1, raw: v, outcome: { type: 'win', moves: movesToEnd(s, ply) } }
  }
  if (v <= -WIN_BASE) {
    const s = v + WIN_BASE
    return { value: -1, raw: v, outcome: { type: 'loss', moves: movesToEnd(s, ply) } }
  }
  return { value: Math.tanh(v / 60), raw: v }
}

export function verdictFromValue(v: number, ply: number): Outcome | undefined {
  if (v >= WIN_BASE) return { type: 'win', moves: movesToEnd(v - WIN_BASE, ply) }
  if (v <= -WIN_BASE) return { type: 'loss', moves: movesToEnd(v + WIN_BASE, ply) }
  return undefined
}

export class MinimaxEngine implements Engine {
  readonly id: EngineId = 'minimax'
  private search = new MinimaxSearch()

  newGame() {
    this.search.clear()
  }

  think(req: ThinkRequest, onProgress?: (info: ThinkInfo) => void): ThinkResult {
    const start = now()
    const p = Position.fromMoves(req.moves)
    const toInfo = (r: RootSearchResult): ThinkInfo => {
      const columns = emptyColumns()
      r.values.forEach((v, c) => {
        if (v !== null) columns[c] = valueToColumn(v, p.moves)
      })
      return {
        columns,
        nodes: r.nodes,
        elapsedMs: now() - start,
        depth: r.depth,
        pv: r.pv,
        bestMove: r.best,
        verdict: verdictFromValue(r.values[r.best] ?? 0, p.moves),
        source: 'alphabeta',
      }
    }
    const r = this.search.searchRoot(p, { deadline: start + req.timeMs, onIteration: (it) => onProgress?.(toInfo(it)) })
    return { move: r.best, info: toInfo(r) }
  }
}

export const createMinimax = () => new MinimaxEngine()
