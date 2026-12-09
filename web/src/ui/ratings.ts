import data from '../data/tournament.json'
import type { EngineId } from '../engine/types'

export type WDL = { w: number; d: number; l: number }

export const TOURNAMENT = data as unknown as {
  generatedAt: string
  timeMs: number
  openings: number
  gamesPerPair: number
  totalGames: number
  avgGameLength: number
  engines: EngineId[]
  elo: Record<EngineId, number>
  pairs: Record<string, WDL>
  theory: { win: number; draw: number; loss: number }
  accuracy: Record<EngineId, { games: number; drops: number }>
}

export const ELO = TOURNAMENT.elo
export const MAX_ELO = Math.max(...Object.values(ELO))
export const byElo = (ids: readonly EngineId[]) => [...ids].sort((a, b) => ELO[a] - ELO[b])
