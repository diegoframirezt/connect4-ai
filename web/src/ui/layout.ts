import { WIDTH } from '../engine/bitboard'

/** Geometría del tablero en unidades del SVG (compartida con las barras de evaluación). */
export const CELL = 100
export const BOARD_PAD = 14
export const BOARD_PAD_PCT = (BOARD_PAD / (WIDTH * CELL + BOARD_PAD * 2)) * 100
