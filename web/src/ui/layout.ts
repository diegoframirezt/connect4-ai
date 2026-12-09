import { WIDTH } from '../engine/bitboard'

/** Geometría del tablero en unidades del SVG (compartida con las barras de evaluación). */
export const CELL = 100
export const BOARD_PAD = 16
/** Zona sobre el tablero donde aparece la ficha que vas a soltar. */
export const BOARD_TOP = 64
export const BOARD_PAD_PCT = (BOARD_PAD / (WIDTH * CELL + BOARD_PAD * 2)) * 100
