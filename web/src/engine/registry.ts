import { createMinimax } from './engines/minimax'
import { createV0, createV0Original, createV5 } from './engines/mcts'
import { OracleEngine } from './engines/oracle'
import { RandomEngine } from './engines/random'
import { createV4, createV4Original } from './engines/tactical'
import type { Engine, EngineId } from './types'

/** Rivales que se ofrecen para jugar (de más débil a más fuerte). */
export const PLAYABLE: EngineId[] = ['random', 'v0', 'v4', 'v5', 'minimax', 'oracle']
/** Todos, incluidas las versiones originales con sus bugs (para el laboratorio). */
export const ALL_ENGINES: EngineId[] = ['random', 'v0-original', 'v0', 'v4-original', 'v4', 'v5', 'minimax', 'oracle']

export function createEngine(id: EngineId): Engine {
  switch (id) {
    case 'random':
      return new RandomEngine()
    case 'v0-original':
      return createV0Original()
    case 'v0':
      return createV0()
    case 'v4-original':
      return createV4Original()
    case 'v4':
      return createV4()
    case 'v5':
      return createV5()
    case 'minimax':
      return createMinimax()
    case 'oracle':
      return new OracleEngine()
  }
}
