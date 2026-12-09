import { HEIGHT, WIDTH } from '../engine/bitboard'

/** grid[fila][col], fila 0 = abajo. 0 vacío, 1 primer jugador, 2 segundo. */
export type Grid = number[][]

export interface GameState {
  grid: Grid
  heights: number[]
  /** 0 = gana quien empezó, 1 = el segundo, -1 = tablas, null = en juego. */
  winner: number | null
  line: [number, number][] | null
  toMove: number
}

export function replay(moves: readonly number[]): GameState {
  const grid: Grid = Array.from({ length: HEIGHT }, () => Array(WIDTH).fill(0))
  const heights = Array(WIDTH).fill(0)
  let winner: number | null = null
  let line: [number, number][] | null = null
  moves.forEach((c, i) => {
    const r = heights[c]++
    grid[r][c] = (i % 2) + 1
    if (winner === null) {
      const l = lineThrough(grid, r, c)
      if (l) {
        winner = i % 2
        line = l
      }
    }
  })
  if (winner === null && moves.length === WIDTH * HEIGHT) winner = -1
  return { grid, heights, winner, line, toMove: moves.length % 2 }
}

function lineThrough(grid: Grid, r: number, c: number): [number, number][] | null {
  const p = grid[r][c]
  for (const [dr, dc] of [
    [0, 1],
    [1, 0],
    [1, 1],
    [1, -1],
  ]) {
    const cells: [number, number][] = [[r, c]]
    for (const s of [1, -1]) {
      let rr = r + dr * s
      let cc = c + dc * s
      while (rr >= 0 && rr < HEIGHT && cc >= 0 && cc < WIDTH && grid[rr][cc] === p) {
        cells.push([rr, cc])
        rr += dr * s
        cc += dc * s
      }
    }
    if (cells.length >= 4) return cells
  }
  return null
}

export const canPlay = (s: GameState, col: number) => s.winner === null && s.heights[col] < HEIGHT
