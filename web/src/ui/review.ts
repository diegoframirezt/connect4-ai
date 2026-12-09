import type { EngineClient } from '../engine/client'
import type { ColumnEval, Outcome } from '../engine/types'
import { replay } from './game'

export type Quality = 'precisa' | 'error' | 'desconocida'

export interface ReviewItem {
  /** Lo que el Oráculo veía en cada columna antes de la jugada. */
  columns: (ColumnEval | null)[]
  bestMove?: number
  best?: Outcome
  chosen?: Outcome
  quality: Quality
}

const RANK = { loss: 0, draw: 1, win: 2 } as const
const flip = (o: Outcome): Outcome => (o.type === 'draw' ? { type: 'draw' } : { type: o.type === 'win' ? 'loss' : 'win', moves: o.moves })

/**
 * Juzga una jugada con el Oráculo: es precisa si conserva el mejor resultado
 * teórico que tenía la posición, y error si lo empeora (de ganar a empatar, etc.).
 */
export async function reviewMove(client: EngineClient, moves: number[], i: number, timeMs: number): Promise<ReviewItem> {
  const before = moves.slice(0, i)
  const col = moves[i]
  const res = await client.think('oracle', before, timeMs)
  const info = res.info
  let chosen = info.columns[col]?.outcome

  if (!chosen) {
    // la columna jugada no quedó evaluada: se mira la posición siguiente desde el rival
    const after = replay(moves.slice(0, i + 1))
    if (after.winner !== null) chosen = after.winner === -1 ? { type: 'draw' } : { type: 'win', moves: 1 }
    else {
      const next = await client.think('oracle', moves.slice(0, i + 1), timeMs)
      if (next.info.verdict) chosen = flip(next.info.verdict)
    }
  }

  let best = info.verdict
  if (!best) {
    for (const ev of info.columns) if (ev?.outcome && (!best || RANK[ev.outcome.type] > RANK[best.type])) best = ev.outcome
  }
  if (best && chosen && RANK[chosen.type] > RANK[best.type]) best = chosen

  const quality: Quality = !best || !chosen ? 'desconocida' : RANK[chosen.type] >= RANK[best.type] ? 'precisa' : 'error'
  return { columns: info.columns, bestMove: info.bestMove, best, chosen, quality }
}

export const QUALITY_LABEL: Record<Quality, string> = { precisa: 'Precisa', error: 'Error', desconocida: 'Sin veredicto' }
export const QUALITY_TONE: Record<Quality, 'win' | 'loss' | 'draw'> = { precisa: 'win', error: 'loss', desconocida: 'draw' }
