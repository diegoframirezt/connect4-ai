/**
 * Bitboard de Conecta 4 (7 columnas x 6 filas).
 *
 * Disposición clásica de 49 bits: el bit (col * 7 + fila) representa la casilla
 * (fila 0 = abajo). Cada columna tiene un bit centinela extra arriba.
 *
 * JavaScript solo ofrece operaciones de bits de 32 bits, así que el tablero se
 * guarda en dos mitades:
 *   - lo: columnas 0..3 -> bits 0..27
 *   - hi: columnas 4..6 -> bits 0..20  (bit global 28 + i)
 * Los desplazamientos de 64 bits se emulan con shl/shr sobre (hi, lo).
 *
 * Convenciones (estilo Pascal Pons):
 *   current = fichas del jugador al que le toca mover
 *   mask    = todas las fichas
 */

export const WIDTH = 7
export const HEIGHT = 6
export const CELLS = WIDTH * HEIGHT
export const M28 = 0x0fffffff

export const BOTTOM_LO = (1 << 0) | (1 << 7) | (1 << 14) | (1 << 21)
export const BOTTOM_HI = (1 << 0) | (1 << 7) | (1 << 14)
export const BOARD_LO = BOTTOM_LO * 63
export const BOARD_HI = BOTTOM_HI * 63

/** ¿La columna vive en la mitad alta? */
export const COL_HI = [0, 0, 0, 0, 1, 1, 1]
/** Desplazamiento de la columna dentro de su mitad. */
export const COL_SHIFT = [0, 7, 14, 21, 0, 7, 14]
/** Orden de exploración: centro hacia afuera. */
export const CENTER_ORDER = [3, 2, 4, 1, 5, 0, 6]

export function colMask(col: number): number {
  return 63 << COL_SHIFT[col]
}
export function topMask(col: number): number {
  return 1 << (COL_SHIFT[col] + HEIGHT - 1)
}
export function bottomMask(col: number): number {
  return 1 << COL_SHIFT[col]
}

export function popcount(x: number): number {
  x = x - ((x >>> 1) & 0x55555555)
  x = (x & 0x33333333) + ((x >>> 2) & 0x33333333)
  x = (x + (x >>> 4)) & 0x0f0f0f0f
  return Math.imul(x, 0x01010101) >>> 24
}

/** Resultado de compute_winning_position (evita asignar objetos en el camino caliente). */
export const WIN = { hi: 0, lo: 0 }

/**
 * Casillas vacías que completarían un 4 en línea para `pos` dado `mask`.
 * Escribe el resultado en WIN.
 */
export function winningCells(pH: number, pL: number, mH: number, mL: number): void {
  // vertical: (P << 1) & (P << 2) & (P << 3)
  let rL = (pL << 1) & (pL << 2) & (pL << 3)
  let rH = ((pH << 1) | (pL >>> 27)) & ((pH << 2) | (pL >>> 26)) & ((pH << 3) | (pL >>> 25))

  // horizontal (7), diagonal / (8) y diagonal \ (6)
  for (let k = 0; k < 3; k++) {
    const s = k === 0 ? 7 : k === 1 ? 6 : 8
    const s2 = s * 2
    const s3 = s * 3
    // P << s, P << 2s, P << 3s
    const l1L = pL << s, l1H = (pH << s) | (pL >>> (28 - s))
    const l2L = pL << s2, l2H = (pH << s2) | (pL >>> (28 - s2))
    const l3L = pL << s3, l3H = (pH << s3) | (pL >>> (28 - s3))
    // P >> s, P >> 2s, P >> 3s
    const r1L = (pL >>> s) | (pH << (28 - s)), r1H = pH >>> s
    const r2L = (pL >>> s2) | (pH << (28 - s2)), r2H = pH >>> s2
    const r3L = (pL >>> s3) | (pH << (28 - s3)), r3H = pH >>> s3

    let qL = l1L & l2L
    let qH = l1H & l2H
    rL |= (qL & l3L) | (qL & r1L)
    rH |= (qH & l3H) | (qH & r1H)
    qL = r1L & r2L
    qH = r1H & r2H
    rL |= (qL & l1L) | (qL & r3L)
    rH |= (qH & l1H) | (qH & r3H)
  }
  WIN.lo = rL & (BOARD_LO ^ mL)
  WIN.hi = rH & (BOARD_HI ^ mH)
}

/** ¿Hay 4 en línea en `pos`? */
export function hasAlignment(pH: number, pL: number): boolean {
  // vertical (dentro de una columna, no cruza mitades)
  let mL = pL & (pL >>> 1)
  if (mL & (mL >>> 2)) return true
  let mH = pH & (pH >>> 1)
  if (mH & (mH >>> 2)) return true
  for (let k = 0; k < 3; k++) {
    const s = k === 0 ? 7 : k === 1 ? 6 : 8
    // m = P & (P >> s)
    mL = pL & ((pL >>> s) | ((pH << (28 - s)) & M28))
    mH = pH & (pH >>> s)
    // m & (m >> 2s)
    const s2 = s * 2
    if ((mL & ((mL >>> s2) | ((mH << (28 - s2)) & M28))) | (mH & (mH >>> s2))) return true
  }
  return false
}

/**
 * Posición mutable. Pensada para código que no es el camino más caliente del
 * solver (el solver trabaja con variables locales).
 */
export class Position {
  cH = 0
  cL = 0
  mH = 0
  mL = 0
  moves = 0

  static fromMoves(seq: readonly number[]): Position {
    const p = new Position()
    for (const c of seq) {
      if (!p.canPlay(c)) throw new Error(`Jugada inválida: columna ${c}`)
      p.play(c)
    }
    return p
  }

  clone(): Position {
    const p = new Position()
    p.cH = this.cH
    p.cL = this.cL
    p.mH = this.mH
    p.mL = this.mL
    p.moves = this.moves
    return p
  }

  canPlay(col: number): boolean {
    const m = COL_HI[col] ? this.mH : this.mL
    return (m & topMask(col)) === 0
  }

  /** Juega en la columna (debe ser legal). */
  play(col: number): void {
    this.cH ^= this.mH
    this.cL ^= this.mL
    if (COL_HI[col]) this.mH |= this.mH + bottomMask(col)
    else this.mL |= this.mL + bottomMask(col)
    this.moves++
  }

  /** ¿Jugar en `col` gana inmediatamente para el jugador al turno? */
  isWinningMove(col: number): boolean {
    winningCells(this.cH, this.cL, this.mH, this.mL)
    if (COL_HI[col]) {
      const pos = (this.mH + bottomMask(col)) & colMask(col)
      return (WIN.hi & pos) !== 0
    }
    const pos = (this.mL + bottomMask(col)) & colMask(col)
    return (WIN.lo & pos) !== 0
  }

  canWinNext(): boolean {
    winningCells(this.cH, this.cL, this.mH, this.mL)
    return ((WIN.lo & this.possibleLo()) | (WIN.hi & this.possibleHi())) !== 0
  }

  possibleLo(): number {
    return (this.mL + BOTTOM_LO) & BOARD_LO
  }
  possibleHi(): number {
    return (this.mH + BOTTOM_HI) & BOARD_HI
  }

  /** ¿El jugador que acaba de mover tiene 4 en línea? */
  lastMoverWon(): boolean {
    return hasAlignment(this.cH ^ this.mH, this.cL ^ this.mL)
  }

  isFull(): boolean {
    return this.moves >= CELLS
  }

  legalMoves(): number[] {
    const out: number[] = []
    for (let c = 0; c < WIDTH; c++) if (this.canPlay(c)) out.push(c)
    return out
  }

  /** Clave única de 49 bits (current + mask). */
  key(): number {
    return (this.cH + this.mH) * 268435456 + (this.cL + this.mL)
  }

  /**
   * Columnas que no pierden de inmediato (filtro táctico de Pons):
   * si el rival tiene una amenaza jugable hay que bloquearla, y nunca se juega
   * justo debajo de una casilla ganadora del rival. Bitmask de columnas.
   */
  nonLosingColumns(): number {
    winningCells(this.cH ^ this.mH, this.cL ^ this.mL, this.mH, this.mL)
    const oL = WIN.lo
    const oH = WIN.hi
    let posL = this.possibleLo()
    let posH = this.possibleHi()
    const fL = posL & oL
    const fH = posH & oH
    if (fL | fH) {
      if ((fL & (fL - 1)) | (fH & (fH - 1)) || (fL && fH)) return 0
      posL = fL
      posH = fH
    }
    const belowL = (oL >>> 1) | ((oH << 27) & M28)
    const belowH = oH >>> 1
    posL &= ~belowL
    posH &= ~belowH
    let cols = 0
    for (let c = 0; c < WIDTH; c++) {
      const half = COL_HI[c] ? posH : posL
      if (half & colMask(c)) cols |= 1 << c
    }
    return cols
  }

  /** Fichas del jugador 0 (el que empieza) y del jugador 1 como celdas [fila][col]. */
  toGrid(): number[][] {
    const grid: number[][] = Array.from({ length: HEIGHT }, () => Array(WIDTH).fill(0))
    // jugador al turno: moves % 2 (0 = primero)
    const toMove = this.moves % 2
    for (let c = 0; c < WIDTH; c++) {
      const sh = COL_SHIFT[c]
      const m = COL_HI[c] ? this.mH : this.mL
      const cur = COL_HI[c] ? this.cH : this.cL
      for (let r = 0; r < HEIGHT; r++) {
        const bit = 1 << (sh + r)
        if (m & bit) grid[r][c] = (cur & bit ? toMove : 1 - toMove) + 1
      }
    }
    return grid
  }
}
