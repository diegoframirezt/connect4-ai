/**
 * Genera el libro de aperturas del Oráculo con el solver exacto, en paralelo.
 *
 * Incluye las posiciones donde le toca mover al Oráculo habiendo seguido el
 * propio libro, contra cualquier respuesta rival, partiendo del tablero vacío
 * y de cualquier apertura de dos jugadas (las que usa el torneo).
 * Se aprovecha la simetría de espejo y se guarda tras cada resultado (reanudable).
 *
 *   npx tsx scripts/build-book.ts [maxPly] [workers]
 */
import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import { cpus } from 'node:os'
import { Worker } from 'node:worker_threads'
import { Position } from '../src/engine/bitboard'
import { type BookEntry, canonicalKey as canonical, decodeEntry, encodeEntry, mirrorEntry } from '../src/engine/book'
import type { BookResult, BookTask } from './book-worker'

const MAX_PLY = Number(process.argv[2] ?? 7)
const WORKERS = Number(process.argv[3] ?? Math.max(1, cpus().length - 1))
const OUT = new URL('../src/data/opening-book.json', import.meta.url)

/** Valor teórico (Allis 1988): el primer jugador gana solo con la columna central. */
const FIRST_MOVE_VALUE = [-1, -1, 0, 1, 0, -1, -1]

interface BookFile {
  description: string
  entries: Record<string, string>
}

const book: BookFile = existsSync(OUT)
  ? JSON.parse(readFileSync(OUT, 'utf8'))
  : { description: 'Libro de aperturas del Oráculo.', entries: {} }

// posición inicial: resultado teórico conocido
book.entries[Position.fromMoves([]).key().toString(36)] = encodeEntry([3, 1, FIRST_MOVE_VALUE])

function lookup(moves: number[]): BookEntry | undefined {
  const { key, mirrored } = canonical(moves)
  const raw = book.entries[key]
  if (!raw) return undefined
  const e = decodeEntry(raw)
  return mirrored ? mirrorEntry(e) : e
}

function store(r: BookResult) {
  const { key, mirrored } = canonical(r.moves)
  const e: BookEntry = [r.move, r.value, r.columns]
  book.entries[key] = encodeEntry(mirrored ? mirrorEntry(e) : e)
}

function save() {
  writeFileSync(OUT, JSON.stringify(book))
}

const budgetFor = (ply: number) => ({ 1: Infinity, 2: 120e3, 3: 90e3, 4: 60e3, 5: 30e3, 6: 20e3 } as Record<number, number>)[ply] ?? 15e3

/** Todas las secuencias legales de `n` jugadas sin ganador. */
function allOpenings(n: number): number[][] {
  let out: number[][] = [[]]
  for (let i = 0; i < n; i++) {
    const next: number[][] = []
    for (const seq of out) {
      const p = Position.fromMoves(seq)
      for (const c of p.legalMoves()) if (!p.isWinningMove(c)) next.push([...seq, c])
    }
    out = next
  }
  return out
}

/** Posiciones (con el Oráculo al turno) que derivan de las del nivel ply-2. */
/** Las aperturas de dos jugadas del torneo se expanden solo hasta esta jugada (para no multiplicar el libro). */
const OPENINGS_MAX_PLY = 7

function positionsAtPly(ply: number, withOpenings = ply <= OPENINGS_MAX_PLY): { moves: number[]; target: number | null }[] {
  if (ply === 1) return [0, 1, 2, 3, 4, 5, 6].map((c) => ({ moves: [c], target: -FIRST_MOVE_VALUE[c] }))
  const out: { moves: number[]; target: number | null }[] = []
  const seen = new Set<string>()
  // aperturas de dos jugadas (torneo): el Oráculo puede tener que mover en la jugada 2 o 3
  if (withOpenings && (ply === 2 || ply === 3)) {
    for (const moves of allOpenings(ply)) {
      const { key } = canonical(moves)
      if (seen.has(key)) continue
      seen.add(key)
      out.push({ moves, target: null })
    }
  }
  const parents = ply === 2 ? [{ moves: [] as number[] }] : positionsAtPly(ply - 2, withOpenings)
  for (const parent of parents) {
    const e = lookup(parent.moves)
    if (!e) continue
    const p = Position.fromMoves(parent.moves)
    if (p.isWinningMove(e[0])) continue
    const afterMine = [...parent.moves, e[0]]
    const q = Position.fromMoves(afterMine)
    for (const y of q.legalMoves()) {
      if (q.isWinningMove(y)) continue
      const moves = [...afterMine, y]
      const { key } = canonical(moves)
      if (seen.has(key)) continue
      seen.add(key)
      out.push({ moves, target: e[1] === 1 ? 1 : null })
    }
  }
  return out
}

class Pool {
  private idle: Worker[] = []
  private queue: { task: BookTask; resolve: (r: BookResult) => void }[] = []
  private pending = new Map<Worker, (r: BookResult) => void>()
  private nextId = 0

  constructor(size: number) {
    for (let i = 0; i < size; i++) {
      const w = new Worker(new URL('./book-worker.ts', import.meta.url), { execArgv: ['--import', 'tsx'] })
      w.on('message', (r: BookResult) => {
        const done = this.pending.get(w)!
        this.pending.delete(w)
        this.idle.push(w)
        done(r)
        this.pump()
      })
      w.on('error', (e) => console.error('worker error', e))
      this.idle.push(w)
    }
  }

  run(t: Omit<BookTask, 'id'>): Promise<BookResult> {
    return new Promise((resolve) => {
      this.queue.push({ task: { ...t, id: this.nextId++ }, resolve })
      this.pump()
    })
  }

  private pump() {
    while (this.idle.length && this.queue.length) {
      const w = this.idle.pop()!
      const { task, resolve } = this.queue.shift()!
      this.pending.set(w, resolve)
      w.postMessage(task)
    }
  }

  close() {
    for (const w of [...this.idle, ...this.pending.keys()]) w.terminate()
  }
}

const pool = new Pool(WORKERS)
const t0 = Date.now()

async function runLevel(ply: number) {
  const all = positionsAtPly(ply)
  const tasks = all.filter((t) => !book.entries[canonical(t.moves).key])
  console.log(`[ply ${ply}] ${all.length} posiciones, ${tasks.length} pendientes`)
  let done = 0
  await Promise.all(
    tasks.map(async (t) => {
      const r = await pool.run({ moves: t.moves, target: t.target, budgetMs: budgetFor(ply) })
      store(r)
      save()
      done++
      console.log(
        `[ply ${ply}] ${done}/${tasks.length} ${r.moves.join('')} -> ${r.move} (v=${r.value}) ${(r.ms / 1000).toFixed(1)}s  [${((Date.now() - t0) / 60000).toFixed(1)} min]`,
      )
    }),
  )
}

async function chain(first: number) {
  for (let ply = first; ply <= MAX_PLY; ply += 2) await runLevel(ply)
}

await Promise.all([chain(1), chain(2)])
pool.close()
save()
console.log(`Listo: ${Object.keys(book.entries).length} entradas`)
