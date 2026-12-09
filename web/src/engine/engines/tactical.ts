/**
 * VictorIA V4: motor de reglas tácticas (port fiel de policyV4.py / policy.py).
 *
 * Trabaja sobre una matriz igual que el original (fila 0 = arriba, rojo = -1
 * empieza, amarillo = 1) para conservar exactamente su semántica, incluido que
 * `getWinner` recorre todo el tablero.
 *
 *  - v4-original: orden de reglas original. Revisa "forks" del rival ANTES que
 *    las victorias inmediatas del rival; como una columna donde el rival ya gana
 *    también cuenta como "fork", si hay un fork más central lo bloquea primero y
 *    pierde en una jugada.
 *  - v4: mismo motor con el orden corregido (bloqueo obligatorio primero) y
 *    bloqueos de fork que no regalan la victoria.
 */
import { now } from '../rng'
import type { ColumnEval, Engine, EngineId, TacticTag, ThinkRequest, ThinkResult } from '../types'
import { emptyColumns } from '../types'

const ROWS = 6
const COLS = 7
type Board = Int8Array
const CENTER = (COLS - 1) / 2
const centrality = (c: number) => Math.abs(c - CENTER)

function getWinner(b: Board): number {
  for (let r = 0; r < ROWS; r++) {
    for (let c = 0; c < COLS; c++) {
      const p = b[r * COLS + c]
      if (p === 0) continue
      if (c + 3 < COLS && b[r * COLS + c + 1] === p && b[r * COLS + c + 2] === p && b[r * COLS + c + 3] === p) return p
      if (r + 3 < ROWS && b[(r + 1) * COLS + c] === p && b[(r + 2) * COLS + c] === p && b[(r + 3) * COLS + c] === p) return p
      if (r + 3 < ROWS && c + 3 < COLS && b[(r + 1) * COLS + c + 1] === p && b[(r + 2) * COLS + c + 2] === p && b[(r + 3) * COLS + c + 3] === p) return p
      if (r + 3 < ROWS && c - 3 >= 0 && b[(r + 1) * COLS + c - 1] === p && b[(r + 2) * COLS + c - 2] === p && b[(r + 3) * COLS + c - 3] === p) return p
    }
  }
  return 0
}

const isColFree = (b: Board, c: number) => b[c] === 0
const validMoves = (b: Board) => {
  const out: number[] = []
  for (let c = 0; c < COLS; c++) if (isColFree(b, c)) out.push(c)
  return out
}

function applyMove(b: Board, col: number, player: number): Board {
  const nb = b.slice()
  for (let r = ROWS - 1; r >= 0; r--) {
    if (nb[r * COLS + col] === 0) {
      nb[r * COLS + col] = player
      return nb
    }
  }
  throw new Error('invalid move')
}

function immediateWinningMoves(b: Board, player: number): number[] {
  return validMoves(b).filter((mv) => getWinner(applyMove(b, mv, player)) === player)
}
const countImmediateWins = (b: Board, player: number) => immediateWinningMoves(b, player).length
const createsDoubleThreat = (b: Board, mv: number, player: number) => countImmediateWins(applyMove(b, mv, player), player) >= 2
const givesOpponentDouble = (b: Board, mv: number, player: number) => countImmediateWins(applyMove(b, mv, player), -player) >= 2
const givesOpponentAnyImmediate = (b: Board, mv: number, player: number) =>
  immediateWinningMoves(applyMove(b, mv, player), -player).length > 0
const requiredBlocks = (b: Board, player: number) => new Set(immediateWinningMoves(b, -player))

function opponentForkColumns(b: Board, opp: number): Set<number> {
  const forks = new Set<number>()
  for (let c = 0; c < COLS; c++) {
    if (!isColFree(b, c)) continue
    if (countImmediateWins(applyMove(b, c, opp), opp) >= 2) forks.add(c)
  }
  return forks
}

function canForceResponseWithMyDouble(b: Board, player: number): number | null {
  for (const mv of validMoves(b)) {
    const nb = applyMove(b, mv, player)
    if (getWinner(nb) === player) return mv
    if (countImmediateWins(nb, player) >= 2) return mv
  }
  return null
}

function movePriority(b: Board, player: number, mv: number, required: Set<number>): number {
  const nb = applyMove(b, mv, player)
  const opp = -player
  if (getWinner(nb) === player) return 100000
  if (required.has(mv)) return 90000
  if (givesOpponentAnyImmediate(b, mv, player)) return -1000000
  if (givesOpponentDouble(b, mv, player)) return -900000
  let score = 0
  if (createsDoubleThreat(b, mv, player)) score += 8000
  score += 10 - centrality(mv)
  let height = ROWS - 1
  for (let r = 0; r < ROWS; r++) {
    if (b[r * COLS + mv] !== 0) {
      height = r - 1
      break
    }
  }
  score += (ROWS - 1 - height) * 0.5
  score -= countImmediateWins(nb, opp) * 50
  return score
}

function isSafeDepth4Selective(b: Board, mv: number, player: number): boolean {
  const nb = applyMove(b, mv, player)
  const opp = -player
  if (immediateWinningMoves(nb, opp).length > 0) return false
  for (const oppMv of validMoves(nb)) {
    const nb2 = applyMove(nb, oppMv, opp)
    if (getWinner(nb2) === opp) return false
    if (countImmediateWins(nb2, opp) >= 2) {
      let canReply = false
      for (const myMv of validMoves(nb2)) {
        const nb3 = applyMove(nb2, myMv, player)
        if (getWinner(nb3) === player || countImmediateWins(nb3, opp) === 0) {
          canReply = true
          break
        }
      }
      if (!canReply) return false
    }
    if (opponentForkColumns(nb2, opp).size) {
      let canReply = false
      for (const myMv of validMoves(nb2)) {
        if (!opponentForkColumns(applyMove(nb2, myMv, player), opp).size) {
          canReply = true
          break
        }
      }
      if (!canReply) return false
    }
  }
  return true
}

function worstOpponentWinsAfterResponse(b: Board, mv: number, player: number): [boolean, number] {
  const nb = applyMove(b, mv, player)
  const opp = -player
  let maxWins = 0
  for (const oppMv of validMoves(nb)) {
    const nb2 = applyMove(nb, oppMv, opp)
    if (getWinner(nb2) === opp) return [true, 999]
    maxWins = Math.max(maxWins, countImmediateWins(nb2, opp))
  }
  return [false, maxWins]
}

/** Convierte la secuencia de columnas al formato del original. */
function boardFromMoves(moves: readonly number[]): Board {
  let b: Board = new Int8Array(ROWS * COLS)
  moves.forEach((c, i) => {
    b = applyMove(b, c, i % 2 === 0 ? -1 : 1)
  })
  return b
}

const sortBy = <T,>(arr: T[], key: (x: T) => number[]) =>
  arr.sort((a, b) => {
    const ka = key(a)
    const kb = key(b)
    for (let i = 0; i < ka.length; i++) if (ka[i] !== kb[i]) return ka[i] - kb[i]
    return 0
  })

interface Decision {
  move: number
  rule: string
}

function decide(b: Board, player: number, fixedOrder: boolean): Decision {
  const opp = -player
  const valid = validMoves(b)
  const required = requiredBlocks(b, player)

  // 1. victoria inmediata
  for (const mv of valid) if (getWinner(applyMove(b, mv, player)) === player) return { move: mv, rule: 'win' }

  const blockRequired = (): Decision | null => {
    const possible = valid.filter((mv) => required.has(mv))
    if (!possible.length) return null
    const safeBlocks = possible.filter((mv) => countImmediateWins(applyMove(b, mv, player), opp) === 0)
    if (safeBlocks.length) return { move: sortBy(safeBlocks, (m) => [centrality(m)])[0], rule: 'block' }
    sortBy(possible, (m) => [countImmediateWins(applyMove(b, m, player), opp), centrality(m)])
    return { move: possible[0], rule: 'block' }
  }

  // (corrección) el bloqueo obligatorio va antes que cualquier otra cosa
  if (fixedOrder) {
    const d = blockRequired()
    if (d) return d
  }

  // 2. forks del oponente
  const oppForks = opponentForkColumns(b, opp)
  if (oppForks.size) {
    let blocks = valid.filter((c) => oppForks.has(c))
    if (fixedOrder) {
      const safe = blocks.filter((c) => !givesOpponentAnyImmediate(b, c, player))
      if (safe.length) blocks = safe
    }
    if (blocks.length) return { move: sortBy(blocks, (c) => [centrality(c)])[0], rule: 'block-fork' }
    const forcing = canForceResponseWithMyDouble(b, player)
    if (forcing !== null) return { move: forcing, rule: 'force' }
    const worst = valid.map((mv) => {
      const nb = applyMove(b, mv, player)
      let maxFuture = 0
      for (const oppMv of validMoves(nb)) maxFuture = Math.max(maxFuture, opponentForkColumns(applyMove(nb, oppMv, opp), opp).size)
      return { mv, k: [maxFuture, centrality(mv)] }
    })
    sortBy(worst, (w) => w.k)
    return { move: worst[0].mv, rule: 'min-forks' }
  }

  // 3. bloqueos requeridos (orden original)
  if (!fixedOrder) {
    const d = blockRequired()
    if (d) return d
  }

  // 4. filtrar jugadas que regalan victoria o fork
  const safe = valid.filter((mv) => !givesOpponentAnyImmediate(b, mv, player) && !givesOpponentDouble(b, mv, player))

  // 5. análisis selectivo de profundidad 4
  const candidates = safe.length ? safe : valid
  const depth4 = candidates.filter((mv) => isSafeDepth4Selective(b, mv, player))
  if (depth4.length) {
    const doubles = depth4.filter((mv) => createsDoubleThreat(b, mv, player))
    if (doubles.length) return { move: sortBy(doubles, (m) => [-movePriority(b, player, m, required)])[0], rule: 'fork' }
    return { move: sortBy(depth4, (m) => [-movePriority(b, player, m, required)])[0], rule: 'priority' }
  }

  // 6. el menos riesgoso entre los seguros
  if (safe.length) {
    const ranked = safe.map((mv) => {
      const [loss, maxWins] = worstOpponentWinsAfterResponse(b, mv, player)
      return { mv, k: [loss ? 1 : 0, maxWins, centrality(mv)] }
    })
    sortBy(ranked, (r) => r.k)
    return { move: ranked[0].mv, rule: 'least-risk' }
  }

  // 7. último recurso
  const scored = valid.map((mv) => ({ mv, k: [-movePriority(b, player, mv, required), centrality(mv)] }))
  sortBy(scored, (s) => s.k)
  return { move: scored[0].mv, rule: 'fallback' }
}

/** Clasificación táctica de cada columna, para mostrar el razonamiento. */
function classify(b: Board, player: number): (ColumnEval | null)[] {
  const columns = emptyColumns()
  const required = requiredBlocks(b, player)
  const oppForks = opponentForkColumns(b, -player)
  for (const mv of validMoves(b)) {
    let tag: TacticTag
    let value: number
    if (getWinner(applyMove(b, mv, player)) === player) [tag, value] = ['win', 1]
    else if (required.has(mv)) [tag, value] = ['block', 0.8]
    else if (givesOpponentAnyImmediate(b, mv, player)) [tag, value] = ['gives-win', -1]
    else if (givesOpponentDouble(b, mv, player)) [tag, value] = ['gives-fork', -0.8]
    else if (oppForks.has(mv)) [tag, value] = ['block-fork', 0.6]
    else if (createsDoubleThreat(b, mv, player)) [tag, value] = ['fork', 0.7]
    else if (isSafeDepth4Selective(b, mv, player)) [tag, value] = ['safe', 0.15 + 0.05 * (3 - centrality(mv))]
    else [tag, value] = ['risky', -0.4]
    columns[mv] = { value, tag, raw: movePriority(b, player, mv, required) }
  }
  return columns
}

export class TacticalEngine implements Engine {
  readonly id: EngineId
  private fixedOrder: boolean

  constructor(id: EngineId, fixedOrder: boolean) {
    this.id = id
    this.fixedOrder = fixedOrder
  }

  think(req: ThinkRequest): ThinkResult {
    const start = now()
    const b = boardFromMoves(req.moves)
    const player = req.moves.length % 2 === 0 ? -1 : 1
    const d = decide(b, player, this.fixedOrder)
    const columns = classify(b, player)
    return {
      move: d.move,
      info: { columns, nodes: 0, elapsedMs: now() - start, source: `rule:${d.rule}`, bestMove: d.move, depth: 4 },
    }
  }
}

export const createV4Original = () => new TacticalEngine('v4-original', false)
export const createV4 = () => new TacticalEngine('v4', true)
