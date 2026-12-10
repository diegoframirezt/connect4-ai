import { HEIGHT, WIDTH } from '../engine/bitboard'

/** Pantalla táctil sin puntero fino: no hay cursor que siga a la ficha ni teclas que anunciar. */
export const COARSE = typeof window !== 'undefined' && window.matchMedia('(hover: none), (pointer: coarse)').matches

/** Geometría del tablero en unidades del SVG (compartida con las barras de evaluación). */
export const CELL = 100
export const BOARD_PAD = 16
/** Zona sobre el tablero donde aparece la ficha que vas a soltar; en pantallas táctiles no hay cursor, así que no se reserva. */
export const BOARD_TOP = COARSE ? 0 : 64
export const BOARD_PAD_PCT = (BOARD_PAD / (WIDTH * CELL + BOARD_PAD * 2)) * 100
/** Ancho / alto del SVG completo, para dimensionar el tablero según el alto de la pantalla. */
export const BOARD_RATIO = (WIDTH * CELL + BOARD_PAD * 2) / (HEIGHT * CELL + BOARD_PAD * 2 + BOARD_TOP)

/**
 * Ancho máximo del tablero para que quepa entero en pantalla junto a lo que lo rodea.
 * Cada página fija en `--chrome` (por tamaño de pantalla) todo lo que ocupa alto en la misma vista: encabezado, barras, estado.
 */
export const BOARD_FIT = `max(240px, calc((100dvh - var(--chrome)) * ${BOARD_RATIO.toFixed(3)}))`
