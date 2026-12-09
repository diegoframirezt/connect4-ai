import { describe, expect, it } from 'vitest'
import { CELLS, HEIGHT, Position, WIDTH } from './bitboard'
import { Solver } from './solver'

/** Implementación de referencia, deliberadamente ingenua, sobre una matriz. */
class Naive {
  g: number[][] = Array.from({ length: HEIGHT }, () => Array(WIDTH).fill(0))
  h = Array(WIDTH).fill(0)
  moves = 0
  canPlay(c: number) {
    return this.h[c] < HEIGHT
  }
  play(c: number) {
    this.g[this.h[c]++][c] = (this.moves++ % 2) + 1
  }
  undo(c: number) {
    this.g[--this.h[c]][c] = 0
    this.moves--
  }
  wins(c: number) {
    const p = (this.moves % 2) + 1
    const r = this.h[c]
    for (const [dr, dc] of [[1, 0], [0, 1], [1, 1], [1, -1]]) {
      let n = 1
      for (const s of [1, -1]) {
        let rr = r + dr * s
        let cc = c + dc * s
        while (rr >= 0 && rr < HEIGHT && cc >= 0 && cc < WIDTH && this.g[rr][cc] === p) {
          n++
          rr += dr * s
          cc += dc * s
        }
      }
      if (n >= 4) return true
    }
    return false
  }
  /** Puntaje exacto (misma convención que el solver) por fuerza bruta. */
  score(): number {
    if (this.moves === CELLS) return 0
    for (let c = 0; c < WIDTH; c++) if (this.canPlay(c) && this.wins(c)) return (CELLS + 1 - this.moves) >> 1
    let best = -Infinity
    for (let c = 0; c < WIDTH; c++) {
      if (!this.canPlay(c)) continue
      this.play(c)
      best = Math.max(best, -this.score())
      this.undo(c)
    }
    return best
  }
}

function rng(seed: number) {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

/** Partida aleatoria sin ganador de `len` jugadas (o null si alguien gana antes). */
function randomGame(rand: () => number, len: number): number[] | null {
  const n = new Naive()
  const seq: number[] = []
  while (seq.length < len) {
    const legal = [...Array(WIDTH).keys()].filter((c) => n.canPlay(c))
    if (!legal.length) return null
    const c = legal[Math.floor(rand() * legal.length)]
    if (n.wins(c)) return null
    n.play(c)
    seq.push(c)
  }
  return seq
}

describe('bitboard', () => {
  it('detecta jugadas ganadoras igual que la referencia', () => {
    const rand = rng(1)
    let checked = 0
    for (let t = 0; t < 3000; t++) {
      const seq = randomGame(rand, Math.floor(rand() * 40))
      if (!seq) continue
      const p = Position.fromMoves(seq)
      const n = new Naive()
      seq.forEach((c) => n.play(c))
      for (let c = 0; c < WIDTH; c++) {
        expect(p.canPlay(c)).toBe(n.canPlay(c))
        if (n.canPlay(c)) {
          expect(p.isWinningMove(c)).toBe(n.wins(c))
          checked++
        }
      }
    }
    expect(checked).toBeGreaterThan(10000)
  })

  it('detecta alineaciones tras jugar', () => {
    const rand = rng(2)
    for (let t = 0; t < 2000; t++) {
      const seq = randomGame(rand, Math.floor(rand() * 40))
      if (!seq) continue
      const p = Position.fromMoves(seq)
      expect(p.lastMoverWon()).toBe(false)
      for (const c of p.legalMoves()) {
        const q = p.clone()
        const w = q.isWinningMove(c)
        q.play(c)
        expect(q.lastMoverWon()).toBe(w)
      }
    }
  })

  it('toGrid reconstruye el tablero', () => {
    const p = Position.fromMoves([3, 3, 4, 0])
    const g = p.toGrid()
    expect(g[0][3]).toBe(1)
    expect(g[1][3]).toBe(2)
    expect(g[0][4]).toBe(1)
    expect(g[0][0]).toBe(2)
  })
})

describe('solver', () => {
  it('coincide con fuerza bruta en finales', () => {
    const rand = rng(3)
    const solver = new Solver(16)
    let checked = 0
    for (let t = 0; t < 6000 && checked < 150; t++) {
      const seq = randomGame(rand, 30 + Math.floor(rand() * 6))
      if (!seq) continue
      const n = new Naive()
      seq.forEach((c) => n.play(c))
      const expected = n.score() + 0
      expect(solver.solve(Position.fromMoves(seq))).toBe(expected)
      checked++
    }
    expect(checked).toBeGreaterThan(50)
  })

  it('analiza columnas de forma consistente con solve', () => {
    const solver = new Solver(18)
    const p = Position.fromMoves([3, 3, 3, 3, 2, 4, 2, 4, 1])
    const a = solver.analyze(p)
    expect(a.solved).toBe(true)
    const best = Math.max(...a.scores.filter((s): s is number => s !== null))
    expect(solver.solve(p)).toBe(best)
  })
})
