import { Position } from './bitboard'
import type { Engine } from './types'

export interface GameRecord {
  moves: number[]
  /** 0 = ganó quien empezó, 1 = ganó el segundo, -1 = tablas. */
  winner: number
}

/** Juega una partida completa entre dos motores a partir de una apertura. */
export function playGame(first: Engine, second: Engine, opening: readonly number[], timeMs: number, seed = 1): GameRecord {
  const p = new Position()
  const moves: number[] = []
  for (const c of opening) {
    if (p.isWinningMove(c)) throw new Error('la apertura termina la partida')
    p.play(c)
    moves.push(c)
  }
  first.newGame?.()
  second.newGame?.()
  while (!p.isFull()) {
    const engine = p.moves % 2 === 0 ? first : second
    const { move } = engine.think({ moves, timeMs, seed: seed + moves.length * 7919 })
    if (!p.canPlay(move)) throw new Error(`${engine.id} jugó una columna ilegal: ${move}`)
    const wins = p.isWinningMove(move)
    p.play(move)
    moves.push(move)
    if (wins) return { moves, winner: (p.moves - 1) % 2 }
  }
  return { moves, winner: -1 }
}
