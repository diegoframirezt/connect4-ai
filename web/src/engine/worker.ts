/// <reference lib="webworker" />
/**
 * Web Worker: ejecuta los motores fuera del hilo principal para que la interfaz
 * nunca se congele. Mantiene una instancia por motor (el Oráculo conserva su
 * tabla de transposición entre jugadas).
 */
import bookData from '../data/opening-book.json'
import { OpeningBook } from './book'
import { OracleEngine } from './engines/oracle'
import { createEngine } from './registry'
import type { Engine, EngineId, ThinkInfo, ThinkResult } from './types'

export type WorkerRequest =
  | { type: 'think'; reqId: number; engine: EngineId; moves: number[]; timeMs: number; seed?: number }
  | { type: 'newGame' }

export type WorkerResponse =
  | { type: 'progress'; reqId: number; info: ThinkInfo }
  | { type: 'result'; reqId: number; result: ThinkResult }
  | { type: 'error'; reqId: number; message: string }

const book = new OpeningBook(bookData as never)
const engines = new Map<EngineId, Engine>()

function getEngine(id: EngineId): Engine {
  let e = engines.get(id)
  if (!e) {
    e = createEngine(id)
    if (e instanceof OracleEngine) e.setBook(book)
    engines.set(id, e)
  }
  return e
}

const post = (msg: WorkerResponse) => (self as unknown as DedicatedWorkerGlobalScope).postMessage(msg)

self.onmessage = (ev: MessageEvent<WorkerRequest>) => {
  const msg = ev.data
  if (msg.type === 'newGame') {
    engines.forEach((e) => e.newGame?.())
    return
  }
  try {
    const engine = getEngine(msg.engine)
    const result = engine.think({ moves: msg.moves, timeMs: msg.timeMs, seed: msg.seed }, (info) =>
      post({ type: 'progress', reqId: msg.reqId, info }),
    )
    post({ type: 'result', reqId: msg.reqId, result })
  } catch (err) {
    post({ type: 'error', reqId: msg.reqId, message: err instanceof Error ? err.message : String(err) })
  }
}
