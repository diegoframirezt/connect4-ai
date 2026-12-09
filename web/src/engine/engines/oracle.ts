/**
 * Oráculo: juego perfecto.
 *  1. Libro de aperturas precalculado con el solver (primeras jugadas).
 *  2. Solver exacto de cada columna (gana / tablas / pierde y en cuántas jugadas).
 *  3. Si el tiempo no alcanza para resolverlo todo, alfa-beta profundo entre
 *     las columnas que no se sabe que pierden.
 */
import { CELLS, Position } from '../bitboard'
import type { OpeningBook } from '../book'
import { now } from '../rng'
import { Solver, movesToEnd } from '../solver'
import type { ColumnEval, Engine, EngineId, Outcome, ThinkInfo, ThinkRequest, ThinkResult } from '../types'
import { emptyColumns } from '../types'
import { MinimaxSearch, WIN_BASE, valueToColumn } from './minimax'

export function scoreToOutcome(score: number, ply: number): Outcome {
  if (score > 0) return { type: 'win', moves: movesToEnd(score, ply) }
  if (score < 0) return { type: 'loss', moves: movesToEnd(score, ply) }
  return { type: 'draw' }
}

function scoreToColumn(score: number, ply: number): ColumnEval {
  const outcome = scoreToOutcome(score, ply)
  // victorias más rápidas => barra más llena
  const value = score === 0 ? 0 : Math.sign(score) * (0.55 + (0.45 * Math.abs(score)) / 21)
  return { value, outcome, raw: score }
}

const centerDist = (c: number) => Math.abs(c - 3)

export class OracleEngine implements Engine {
  readonly id: EngineId = 'oracle'
  private solver: Solver
  private search = new MinimaxSearch()
  private book: OpeningBook | null = null

  constructor(log2TableSize = 22) {
    this.solver = new Solver(log2TableSize)
  }

  setBook(book: OpeningBook) {
    this.book = book
  }

  newGame() {
    this.search.clear()
  }

  think(req: ThinkRequest, onProgress?: (info: ThinkInfo) => void): ThinkResult {
    const start = now()
    const p = Position.fromMoves(req.moves)
    const ply = p.moves
    const nodes0 = this.solver.nodes

    // 1. victoria inmediata
    for (const c of p.legalMoves()) {
      if (p.isWinningMove(c)) {
        const columns = emptyColumns()
        columns[c] = scoreToColumn((CELLS + 1 - ply) >> 1, ply)
        return { move: c, info: { columns, nodes: 0, elapsedMs: now() - start, source: 'rule:win', bestMove: c, verdict: { type: 'win', moves: 1 } } }
      }
    }

    // 2. libro de aperturas
    const entry = this.book?.lookup(req.moves)
    if (entry) {
      const [move, value, cols] = entry
      const columns = emptyColumns()
      cols.forEach((v, c) => {
        if (v === null || !p.canPlay(c)) return
        columns[c] = { value: v * 0.8, outcome: { type: v > 0 ? 'win' : v < 0 ? 'loss' : 'draw' } }
      })
      if (!columns[move]) columns[move] = { value: (value ?? 0) * 0.8 }
      const verdict: Outcome | undefined = value === null ? undefined : { type: value > 0 ? 'win' : value < 0 ? 'loss' : 'draw' }
      return { move, info: { columns, nodes: 0, elapsedMs: now() - start, source: 'book', bestMove: move, verdict } }
    }

    // 3. solver exacto por columna, con poco tiempo: en finales resuelve al instante
    //    y da "gana en N"; en el medio juego se pasa a la verificación débil, más barata
    const T = req.timeMs
    const analysis = this.solver.analyze(p, start + T * 0.25)
    const columns = emptyColumns()
    analysis.scores.forEach((s, c) => {
      if (s !== null) columns[c] = scoreToColumn(s, ply)
    })
    const solvedCols = analysis.scores.map((s, c) => (s === null ? -1 : c)).filter((c) => c >= 0)
    const bestKnown = solvedCols.reduce(
      (b, c) => (b < 0 || (analysis.scores[c] as number) > (analysis.scores[b] as number) || ((analysis.scores[c] as number) === (analysis.scores[b] as number) && centerDist(c) < centerDist(b)) ? c : b),
      -1,
    )

    if (analysis.solved) {
      const score = analysis.scores[bestKnown] as number
      return {
        move: bestKnown,
        info: {
          columns,
          nodes: this.solver.nodes - nodes0,
          elapsedMs: now() - start,
          source: 'solver',
          bestMove: bestKnown,
          verdict: scoreToOutcome(score, ply),
          pv: [bestKnown],
        },
      }
    }

    // 4. no alcanzó: si ya hay una victoria demostrada, jugarla
    if (bestKnown >= 0 && (analysis.scores[bestKnown] as number) > 0) {
      return {
        move: bestKnown,
        info: {
          columns,
          nodes: this.solver.nodes - nodes0,
          elapsedMs: now() - start,
          source: 'solver',
          bestMove: bestKnown,
          verdict: scoreToOutcome(analysis.scores[bestKnown] as number, ply),
        },
      }
    }

    // 5. alfa-beta corto entre las columnas que no pierden con seguridad, para ordenar candidatas
    const candidates = p.legalMoves().filter((c) => analysis.scores[c] === null || (analysis.scores[c] as number) >= 0)
    const pool = candidates.length ? candidates : p.legalMoves()
    const r = this.search.searchRoot(p, {
      deadline: Math.max(start + T * 0.35, now() + 10),
      columns: pool,
      onIteration: (it) => {
        if (!onProgress) return
        const cols = columns.slice()
        it.values.forEach((v, c) => {
          if (v !== null && analysis.scores[c] === null) cols[c] = valueToColumn(v, ply)
        })
        onProgress({ columns: cols, nodes: this.solver.nodes - nodes0 + it.nodes, elapsedMs: now() - start, depth: it.depth, source: 'alphabeta' })
      },
    })
    r.values.forEach((v, c) => {
      if (v !== null && analysis.scores[c] === null) columns[c] = valueToColumn(v, ply)
    })
    let move = r.best
    let source = 'solver+alphabeta'
    let verdict: Outcome | undefined

    // 6. verificación débil (gana / tablas / pierde) con el tiempo restante:
    //    se resuelve la raíz y se busca, en el orden de alfa-beta, una columna que conserve ese valor
    if ((r.values[move] ?? 0) < WIN_BASE) {
      const rootV = this.solver.solve(p, { weak: true, deadline: start + T * 0.8 })
      if (rootV !== null) {
        const target = Math.sign(rootV)
        verdict = { type: target > 0 ? 'win' : target < 0 ? 'loss' : 'draw' }
        const order = pool.slice().sort((a, b) => (r.values[b] ?? -1e9) - (r.values[a] ?? -1e9))
        for (const c of order) {
          let v: number | null
          if (analysis.scores[c] !== null) v = Math.sign(analysis.scores[c] as number)
          else if (p.isWinningMove(c)) v = 1
          else {
            const q = p.clone()
            q.play(c)
            const cv = this.solver.solve(q, { weak: true, deadline: start + T * 1.1 })
            v = cv === null ? null : -Math.sign(cv)
          }
          if (v === null) break
          if (analysis.scores[c] === null) columns[c] = { ...(columns[c] ?? { value: 0 }), outcome: { type: v > 0 ? 'win' : v < 0 ? 'loss' : 'draw' } }
          if (v === target) {
            move = c
            source = 'solver'
            break
          }
        }
      }
    }
    // unas tablas demostradas valen más que una heurística que no ve ventaja
    if (source !== 'solver' && analysis.scores[move] === null && bestKnown >= 0 && (analysis.scores[bestKnown] as number) === 0 && (r.values[move] ?? 0) <= 0) {
      move = bestKnown
    }
    return {
      move,
      info: {
        columns,
        nodes: this.solver.nodes - nodes0 + r.nodes,
        elapsedMs: now() - start,
        depth: r.depth,
        pv: r.pv,
        source,
        bestMove: move,
        verdict,
      },
    }
  }
}
