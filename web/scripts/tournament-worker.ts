import { readFileSync } from 'node:fs'
import { parentPort } from 'node:worker_threads'
import { OpeningBook } from '../src/engine/book'
import { OracleEngine } from '../src/engine/engines/oracle'
import { playGame } from '../src/engine/match'
import { createEngine } from '../src/engine/registry'
import type { Engine, EngineId } from '../src/engine/types'

const book = new OpeningBook(JSON.parse(readFileSync(new URL('../src/data/opening-book.json', import.meta.url), 'utf8')))
const cache = new Map<string, Engine>()

/** Una instancia por motor y lado (para que dos copias del mismo motor no compartan estado). */
function engine(id: EngineId, slot: number): Engine {
  const k = `${id}#${slot}`
  let e = cache.get(k)
  if (!e) {
    e = createEngine(id)
    if (e instanceof OracleEngine) e.setBook(book)
    cache.set(k, e)
  }
  return e
}

export interface GameTask {
  id: number
  first: EngineId
  second: EngineId
  opening: number[]
  timeMs: number
  seed: number
}
export interface GameDone extends GameTask {
  winner: number
  moves: number[]
  ms: number
}

parentPort!.on('message', (t: GameTask) => {
  const t0 = performance.now()
  const g = playGame(engine(t.first, 0), engine(t.second, 1), t.opening, t.timeMs, t.seed)
  const done: GameDone = { ...t, winner: g.winner, moves: g.moves, ms: performance.now() - t0 }
  parentPort!.postMessage(done)
})
