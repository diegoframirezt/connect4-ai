import { Position } from '../src/engine/bitboard'
import { Solver } from '../src/engine/solver'
const s = new Solver(23)
const cases: [string, number[]][] = [
  ['12 jugadas', [3,3,3,3,2,4,2,4,4,2,1,5]],
  ['10 jugadas', [3,3,3,3,2,4,2,4,4,2]],
  ['8 jugadas', [3,3,3,3,2,4,2,4]],
  ['6 jugadas', [3,3,3,3,2,4]],
]
for (const [name, seq] of cases) {
  for (const weak of [true, false]) {
    s.reset(); s.nodes = 0
    const t = performance.now()
    const r = s.solve(Position.fromMoves(seq), { weak, deadline: performance.now() + 60000 })
    const dt = performance.now() - t
    console.log(`${name} ${weak ? 'weak  ' : 'strong'} score=${r} nodes=${s.nodes} t=${dt.toFixed(0)}ms ${(s.nodes / dt / 1000).toFixed(2)}M nps`)
  }
}
