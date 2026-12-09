export type EngineId =
  | 'random'
  | 'v0-original'
  | 'v0'
  | 'v4-original'
  | 'v4'
  | 'v5'
  | 'minimax'
  | 'oracle'

/** Resultado teórico de una jugada o posición. `moves` = jugadas propias hasta el final. */
export interface Outcome {
  type: 'win' | 'draw' | 'loss'
  moves?: number
}

/** Razones tácticas del motor V4 (motor de reglas). */
export type TacticTag = 'win' | 'block' | 'fork' | 'block-fork' | 'safe' | 'risky' | 'gives-fork' | 'gives-win'

export interface ColumnEval {
  /** Valor normalizado en [-1, 1] para las barras de evaluación (null = sin dato). */
  value: number | null
  outcome?: Outcome
  tag?: TacticTag
  /** Fracción de simulaciones (MCTS). */
  share?: number
  /** Valor crudo del motor (puntaje minimax, tasa de victoria...). */
  raw?: number
}

export interface ThinkInfo {
  columns: (ColumnEval | null)[]
  nodes: number
  elapsedMs: number
  depth?: number
  pv?: number[]
  /** Valoración global de la posición para el jugador al turno. */
  verdict?: Outcome
  /** De dónde salió la jugada (regla táctica, libro, solver...). */
  source?: string
  bestMove?: number
}

export interface ThinkRequest {
  moves: readonly number[]
  timeMs: number
  seed?: number
}

export interface ThinkResult {
  move: number
  info: ThinkInfo
}

export interface Engine {
  readonly id: EngineId
  think(req: ThinkRequest, onProgress?: (info: ThinkInfo) => void): ThinkResult
  newGame?(): void
}

export const emptyColumns = (): (ColumnEval | null)[] => Array(7).fill(null)
