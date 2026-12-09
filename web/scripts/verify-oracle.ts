/**
 * Verifica que el Oráculo, empezando desde el tablero vacío, nunca pierde ni
 * empata, contra cada motor y con aperturas del rival variadas.
 *
 *   npx tsx scripts/verify-oracle.ts [msPorJugada] [partidasPorRival]
 */
import { readFileSync } from 'node:fs'
import { OpeningBook } from '../src/engine/book'
import { OracleEngine } from '../src/engine/engines/oracle'
import { RandomEngine } from '../src/engine/engines/random'
import { playGame } from '../src/engine/match'
import { createEngine } from '../src/engine/registry'
import type { Engine, EngineId, ThinkRequest } from '../src/engine/types'

const TIME = Number(process.argv[2] ?? 300)
const N = Number(process.argv[3] ?? 14)
const book = new OpeningBook(JSON.parse(readFileSync(new URL('../src/data/opening-book.json', import.meta.url), 'utf8')))

/** Rival que juega sus primeras k jugadas al azar y luego como su motor (para variar las partidas). */
class Noisy implements Engine {
  readonly id: EngineId
  private inner: Engine
  private noise = new RandomEngine()
  private k: number
  constructor(inner: Engine, k: number) {
    this.inner = inner
    this.id = inner.id
    this.k = k
  }
  newGame() {
    this.inner.newGame?.()
  }
  think(req: ThinkRequest) {
    return req.moves.length < this.k * 2 ? this.noise.think(req) : this.inner.think(req)
  }
}

const opponents: EngineId[] = process.argv[4] ? (process.argv[4].split(',') as EngineId[]) : ['random', 'v0', 'v4', 'v5', 'minimax']
let failures = 0
for (const id of opponents) {
  let w = 0, d = 0, l = 0
  for (let i = 0; i < N; i++) {
    const oracle = new OracleEngine(22)
    oracle.setBook(book)
    const opp = new Noisy(createEngine(id), i % 4)
    const g = playGame(oracle, opp, [], TIME, 100 + i * 31)
    if (g.winner === 0) w++
    else if (g.winner === -1) d++
    else {
      l++
      console.log(`  derrota contra ${id}: ${g.moves.join('')}`)
    }
  }
  if (d + l) failures++
  console.log(`Oráculo (empieza) contra ${id}: ${w} victorias, ${d} tablas, ${l} derrotas`)
}
process.exit(failures ? 1 : 0)
