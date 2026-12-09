import { describe, expect, it } from 'vitest'
import { Position } from './bitboard'
import { OpeningBook, canonicalKey, encodeEntry } from './book'
import { OracleEngine } from './engines/oracle'
import { playGame } from './match'
import { ALL_ENGINES, createEngine } from './registry'
import { Solver } from './solver'

const fast = 60

describe('todos los motores', () => {
  for (const id of ALL_ENGINES) {
    it(`${id}: juega columnas legales y termina partidas`, () => {
      const e = createEngine(id)
      const r = createEngine('random')
      const g = playGame(e, r, [], fast, 11)
      expect(g.moves.length).toBeGreaterThan(0)
      // revalidar la partida completa
      const p = Position.fromMoves(g.moves)
      expect(p.moves).toBe(g.moves.length)
    })
  }

  // jugador 1 tiene tres en horizontal abajo (cols 0,1,2); le toca al jugador 1 de nuevo
  const winNow = [0, 0, 1, 1, 2, 6]
  for (const id of ALL_ENGINES.filter((x) => x !== 'random')) {
    it(`${id}: gana cuando puede`, () => {
      const { move } = createEngine(id).think({ moves: winNow, timeMs: fast, seed: 1 })
      expect(move).toBe(3)
    })
  }

  // el rival (jugador 1) amenaza con la columna 3; le toca al jugador 2
  const blockNow = [0, 6, 1, 6, 2]
  for (const id of ALL_ENGINES.filter((x) => x !== 'random')) {
    it(`${id}: bloquea una victoria inmediata`, () => {
      const { move } = createEngine(id).think({ moves: blockNow, timeMs: fast, seed: 1 })
      expect(move).toBe(3)
    })
  }
})

describe('bugs del código original', () => {
  it('v4-original prioriza un fork sobre una victoria inmediata del rival; v4 no', () => {
    // Buscar por fuerza bruta una posición donde ambos difieran porque el original no bloquea.
    const solverless = { orig: createEngine('v4-original'), fixed: createEngine('v4') }
    let found = false
    let seed = 5
    const rand = () => ((seed = (seed * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff)
    for (let t = 0; t < 4000 && !found; t++) {
      const p = new Position()
      const moves: number[] = []
      const len = 6 + Math.floor(rand() * 20)
      while (moves.length < len) {
        const c = Math.floor(rand() * 7)
        if (!p.canPlay(c) || p.isWinningMove(c)) continue
        p.play(c)
        moves.push(c)
      }
      const opp = p.clone()
      opp.cH ^= opp.mH
      opp.cL ^= opp.mL
      const threats = p.legalMoves().filter((c) => opp.isWinningMove(c))
      if (threats.length !== 1 || p.legalMoves().some((c) => p.isWinningMove(c))) continue
      const o = solverless.orig.think({ moves, timeMs: 0 }).move
      const f = solverless.fixed.think({ moves, timeMs: 0 }).move
      if (o !== threats[0]) {
        expect(f).toBe(threats[0])
        found = true
      }
    }
    expect(found).toBe(true)
  })

  it('v0 corregido le gana a v0-original con la misma cantidad de tiempo', () => {
    let fixedWins = 0
    let origWins = 0
    const openings = [[3], [2], [4], [1], [5], [0], [6]]
    for (const op of openings) {
      for (const fixedFirst of [true, false]) {
        const fixed = createEngine('v0')
        const orig = createEngine('v0-original')
        const g = playGame(fixedFirst ? fixed : orig, fixedFirst ? orig : fixed, op, 40, 3)
        if (g.winner === -1) continue
        const fixedWon = (g.winner === 0) === fixedFirst
        if (fixedWon) fixedWins++
        else origWins++
      }
    }
    expect(fixedWins).toBeGreaterThan(origWins)
  }, 30000)
})

describe('oráculo', () => {
  it('juega perfecto en un medio juego resoluble', () => {
    const moves = [3, 3, 3, 3, 2, 4, 2, 4, 4, 2, 1, 5]
    const p = Position.fromMoves(moves)
    const solver = new Solver(20)
    const best = solver.solve(p)!
    const oracle = new OracleEngine(18)
    const { move, info } = oracle.think({ moves, timeMs: 2000 })
    const q = p.clone()
    const winsNow = q.isWinningMove(move)
    q.play(move)
    const after = winsNow ? best : -solver.solve(q)!
    expect(after).toBe(best)
    expect(['solver', 'rule:win']).toContain(info.source)
  })

  it('usa el libro con simetría de espejo', () => {
    const k0 = canonicalKey([0])
    const book = new OpeningBook({ entries: { [k0.key]: encodeEntry([3, 1, [null, null, null, 1, null, null, null]]) } })
    expect(book.lookup([0])?.[0]).toBe(3)
    expect(book.lookup([6])?.[0]).toBe(3)
    const k1 = canonicalKey([1])
    const b2 = new OpeningBook({ entries: { [k1.key]: encodeEntry([2, 1, [null, null, 1, null, null, null, null]]) } })
    expect(b2.lookup([1])?.[0]).toBe(2)
    expect(b2.lookup([5])?.[0]).toBe(4)
    expect(b2.lookup([5])?.[2][4]).toBe(1)
  })
})
