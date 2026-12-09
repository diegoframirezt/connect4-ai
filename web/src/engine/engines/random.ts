import { Position } from '../bitboard'
import { makeRng, now } from '../rng'
import type { Engine, EngineId, ThinkRequest, ThinkResult } from '../types'
import { emptyColumns } from '../types'

/** Línea base: elige una columna legal al azar. */
export class RandomEngine implements Engine {
  readonly id: EngineId = 'random'

  think(req: ThinkRequest): ThinkResult {
    const start = now()
    const rand = makeRng(req.seed ?? (Math.random() * 2 ** 31) | 0)
    const legal = Position.fromMoves(req.moves).legalMoves()
    const move = legal[Math.floor(rand() * legal.length)]
    const columns = emptyColumns()
    for (const c of legal) columns[c] = { value: 0, share: 1 / legal.length }
    return { move, info: { columns, nodes: 1, elapsedMs: now() - start, bestMove: move, source: 'random' } }
  }
}
