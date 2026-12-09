/**
 * Solver exacto de Conecta 4: negamax con poda alfa-beta, ventana nula
 * (búsqueda binaria del valor), tabla de transposición con cotas superior e
 * inferior, poda de jugadas perdedoras y ordenamiento por amenazas.
 *
 * Técnicas basadas en el tutorial de Pascal Pons ("Solving Connect 4: how to
 * build a perfect AI"), reimplementadas en TypeScript sobre bitboards de 2x32 bits.
 *
 * Puntaje (desde el jugador al turno):
 *   > 0  gana; cuanto más alto, más rápido (22 - fichas propias al ganar)
 *   = 0  tablas con juego perfecto
 *   < 0  pierde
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
} from './bitboard'

export const MIN_SCORE = -(CELLS / 2) + 3 // -18
export const MAX_SCORE = ((CELLS + 1) >> 1) - 3 // 18

class Abort extends Error {}
const ABORT = new Abort('timeout')

function largestPrimeBelow(n: number): number {
  const isPrime = (k: number) => {
    if (k < 2) return false
    for (let d = 2; d * d <= k; d++) if (k % d === 0) return false
    return true
  }
  for (let k = n; k > 2; k--) if (isPrime(k)) return k
  return 2
}

/** Tabla de transposición: clave parcial (key / size) + valor codificado en 1 byte. */
class TranspositionTable {
  readonly size: number
  private keys: Uint32Array
  private vals: Int8Array

  constructor(log2Size: number) {
    this.size = largestPrimeBelow(1 << log2Size)
    this.keys = new Uint32Array(this.size)
    this.vals = new Int8Array(this.size)
  }

  put(key: number, val: number): void {
    const i = key % this.size
    this.keys[i] = (key - i) / this.size
    this.vals[i] = val
  }

  get(key: number): number {
    const i = key % this.size
    return this.keys[i] === (key - i) / this.size ? this.vals[i] : 0
  }

  clear(): void {
    this.keys.fill(0)
    this.vals.fill(0)
  }
}

// Buffers por profundidad para el ordenamiento de jugadas (sin asignaciones).
const SORT_L = new Int32Array((CELLS + 1) * WIDTH)
const SORT_H = new Int32Array((CELLS + 1) * WIDTH)
const SORT_S = new Int32Array((CELLS + 1) * WIDTH)

export interface ColumnAnalysis {
  /** Puntaje exacto por columna (null = ilegal o sin resolver por tiempo). */
  scores: (number | null)[]
  solved: boolean
}

export class Solver {
  nodes = 0
  private tt: TranspositionTable
  private deadline = Infinity

  constructor(log2TableSize = 22) {
    this.tt = new TranspositionTable(log2TableSize)
  }

  reset(): void {
    this.tt.clear()
  }

  private negamax(cH: number, cL: number, mH: number, mL: number, moves: number, alpha: number, beta: number): number {
    this.nodes++
    if ((this.nodes & 8191) === 0 && performance.now() > this.deadline) throw ABORT

    // jugadas posibles
    let posL = (mL + BOTTOM_LO) & BOARD_LO
    let posH = (mH + BOTTOM_HI) & BOARD_HI
    // casillas ganadoras del rival
    winningCells(cH ^ mH, cL ^ mL, mH, mL)
    const oL = WIN.lo
    const oH = WIN.hi
    const fL = posL & oL
    const fH = posH & oH
    if (fL | fH) {
      // dos amenazas jugables del rival: no se pueden bloquear ambas
      if ((fL & (fL - 1)) | (fH & (fH - 1)) || (fL && fH)) return -((CELLS - moves) >> 1)
      posL = fL
      posH = fH
    }
    // nunca jugar justo debajo de una casilla ganadora del rival
    const nL = posL & ~((oL >>> 1) | ((oH << 27) & M28))
    const nH = posH & ~(oH >>> 1)
    if ((nL | nH) === 0) return -((CELLS - moves) >> 1)

    if (moves >= CELLS - 2) return 0

    let min = -((CELLS - 2 - moves) >> 1)
    if (alpha < min) {
      alpha = min
      if (alpha >= beta) return alpha
    }
    let max = (CELLS - 1 - moves) >> 1
    if (beta > max) {
      beta = max
      if (alpha >= beta) return beta
    }

    const key = (cH + mH) * 268435456 + (cL + mL)
    const val = this.tt.get(key)
    if (val) {
      if (val > MAX_SCORE - MIN_SCORE + 1) {
        min = val + 2 * MIN_SCORE - MAX_SCORE - 2
        if (alpha < min) {
          alpha = min
          if (alpha >= beta) return alpha
        }
      } else {
        max = val + MIN_SCORE - 1
        if (beta > max) {
          beta = max
          if (alpha >= beta) return beta
        }
      }
    }

    // ordenar jugadas: más amenazas propias creadas primero, desempate al centro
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
      const score = popcount(WIN.lo) + popcount(WIN.hi)
      let j = n++
      while (j > 0 && SORT_S[base + j - 1] < score) {
        SORT_S[base + j] = SORT_S[base + j - 1]
        SORT_L[base + j] = SORT_L[base + j - 1]
        SORT_H[base + j] = SORT_H[base + j - 1]
        j--
      }
      SORT_S[base + j] = score
      SORT_L[base + j] = mvL
      SORT_H[base + j] = mvH
    }

    for (let i = 0; i < n; i++) {
      const mvL = SORT_L[base + i]
      const mvH = SORT_H[base + i]
      // jugar: current ^= mask; mask |= move
      const score = -this.negamax(cH ^ mH, cL ^ mL, mH | mvH, mL | mvL, moves + 1, -beta, -alpha)
      if (score >= beta) {
        this.tt.put(key, score + MAX_SCORE - 2 * MIN_SCORE + 2)
        return score
      }
      if (score > alpha) alpha = score
    }
    this.tt.put(key, alpha - MIN_SCORE + 1)
    return alpha
  }

  /**
   * Valor exacto de la posición, o null si se acaba el tiempo.
   * `weak` solo distingue victoria / tablas / derrota (mucho más rápido).
   */
  solve(p: Position, opts: { deadline?: number; weak?: boolean } = {}): number | null {
    if (p.canWinNext()) return (CELLS + 1 - p.moves) >> 1
    let min = -((CELLS - p.moves) >> 1)
    let max = (CELLS + 1 - p.moves) >> 1
    if (opts.weak) {
      min = -1
      max = 1
    }
    this.deadline = opts.deadline ?? Infinity
    try {
      while (min < max) {
        let med = min + ((max - min) >> 1)
        if (med <= 0 && Math.trunc(min / 2) < med) med = Math.trunc(min / 2)
        else if (med >= 0 && Math.trunc(max / 2) > med) med = Math.trunc(max / 2)
        const r = this.negamax(p.cH, p.cL, p.mH, p.mL, p.moves, med, med + 1)
        if (r <= med) max = r
        else min = r
      }
    } catch (e) {
      if (e === ABORT) return null
      throw e
    } finally {
      this.deadline = Infinity
    }
    return min
  }

  /** Puntaje exacto de cada columna (desde el jugador al turno). */
  analyze(p: Position, deadline = Infinity, order: readonly number[] = CENTER_ORDER): ColumnAnalysis {
    const scores: (number | null)[] = Array(WIDTH).fill(null)
    let solved = true
    for (const col of order) {
      if (!p.canPlay(col)) continue
      if (p.isWinningMove(col)) {
        scores[col] = (CELLS + 1 - p.moves) >> 1
        continue
      }
      const q = p.clone()
      q.play(col)
      const s = this.solve(q, { deadline })
      if (s === null) {
        solved = false
        continue
      }
      scores[col] = -s
    }
    return { scores, solved }
  }
}

/** Número de jugadas propias hasta el final (ganar o perder) para un puntaje. */
export function movesToEnd(score: number, plyCount: number): number {
  // fichas del ganador al ganar = 22 - |score|; fichas del jugador al turno ahora = floor(ply/2)
  if (score > 0) return 22 - score - Math.floor(plyCount / 2)
  if (score < 0) {
    // gana el rival: sus fichas al ganar = 22 + score; las suyas ahora = ceil(ply/2)
    return 22 + score - Math.ceil(plyCount / 2)
  }
  return 0
}
