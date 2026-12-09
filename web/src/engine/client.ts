import type { EngineId, ThinkInfo, ThinkResult } from './types'
import type { WorkerRequest, WorkerResponse } from './worker'

const CANCELLED = 'cancelled'

/** true si la búsqueda se canceló a propósito (no es un error que mostrar). */
export const isCancelled = (err: unknown) => err instanceof Error && err.message === CANCELLED

interface Pending {
  resolve: (r: ThinkResult) => void
  reject: (e: Error) => void
  onProgress?: (info: ThinkInfo) => void
}

/**
 * Cliente del worker. Cancelar = terminar el worker y crear uno nuevo
 * (los motores son síncronos dentro del worker).
 */
export class EngineClient {
  private _worker: Worker | null = null
  private nextId = 1
  private pending = new Map<number, Pending>()

  /** El worker se crea bajo demanda (y se recrea tras cancelar o liberar). */
  private get worker(): Worker {
    if (!this._worker) this._worker = this.spawn()
    return this._worker
  }

  private spawn(): Worker {
    const w = new Worker(new URL('./worker.ts', import.meta.url), { type: 'module' })
    w.onmessage = (ev: MessageEvent<WorkerResponse>) => {
      const msg = ev.data
      const p = this.pending.get(msg.reqId)
      if (!p) return
      if (msg.type === 'progress') p.onProgress?.(msg.info)
      else {
        this.pending.delete(msg.reqId)
        if (msg.type === 'result') p.resolve(msg.result)
        else p.reject(new Error(msg.message))
      }
    }
    // si el worker no carga o se cae, las búsquedas pendientes fallan en vez de quedar colgadas
    w.onerror = (ev) => {
      ev.preventDefault()
      this.failAll(new Error('El motor dejó de responder.'))
    }
    w.onmessageerror = () => this.failAll(new Error('El motor envió una respuesta ilegible.'))
    return w
  }

  private failAll(err: Error) {
    this._worker?.terminate()
    this._worker = null
    for (const p of this.pending.values()) p.reject(err)
    this.pending.clear()
  }

  think(engine: EngineId, moves: number[], timeMs: number, onProgress?: (info: ThinkInfo) => void, seed?: number): Promise<ThinkResult> {
    const reqId = this.nextId++
    return new Promise((resolve, reject) => {
      this.pending.set(reqId, { resolve, reject, onProgress })
      const msg: WorkerRequest = { type: 'think', reqId, engine, moves, timeMs, seed }
      this.worker.postMessage(msg)
    })
  }

  newGame() {
    if (!this._worker) return
    const msg: WorkerRequest = { type: 'newGame' }
    this.worker.postMessage(msg)
  }

  /** Aborta cualquier búsqueda en curso. */
  cancel() {
    if (this.pending.size === 0) return
    this._worker?.terminate()
    this._worker = null
    for (const p of this.pending.values()) p.reject(new Error(CANCELLED))
    this.pending.clear()
  }

  dispose() {
    this._worker?.terminate()
    this._worker = null
    for (const p of this.pending.values()) p.reject(new Error(CANCELLED))
    this.pending.clear()
  }
}
