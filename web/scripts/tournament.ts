/**
 * Torneo todos contra todos entre los motores.
 * Cada pareja juega las 49 aperturas de dos jugadas, con ambos colores.
 * Resultado: src/data/tournament.json (lo lee la página Laboratorio).
 *
 *   npx tsx scripts/tournament.ts [msPorJugada] [workers]
 */
import { readFileSync, writeFileSync } from 'node:fs'
import { cpus } from 'node:os'
import { Worker } from 'node:worker_threads'
import { OpeningBook } from '../src/engine/book'
import { ALL_ENGINES } from '../src/engine/registry'
import type { EngineId } from '../src/engine/types'
import type { GameDone, GameTask } from './tournament-worker'

const TIME_MS = Number(process.argv[2] ?? 150)
const WORKERS = Number(process.argv[3] ?? Math.max(1, cpus().length - 2))
const OUT = new URL('../src/data/tournament.json', import.meta.url)

const openings: number[][] = []
for (let a = 0; a < 7; a++) for (let b = 0; b < 7; b++) openings.push([a, b])

const tasks: GameTask[] = []
let id = 0
for (let i = 0; i < ALL_ENGINES.length; i++) {
  for (let j = i + 1; j < ALL_ENGINES.length; j++) {
    for (const op of openings) {
      for (const swap of [false, true]) {
        const [first, second] = swap ? [ALL_ENGINES[j], ALL_ENGINES[i]] : [ALL_ENGINES[i], ALL_ENGINES[j]]
        tasks.push({ id: id++, first, second, opening: op, timeMs: TIME_MS, seed: 1000 + id })
      }
    }
  }
}

// los juegos más lentos primero (los que incluyen motores que usan todo su tiempo)
const slow = new Set<EngineId>(['v0', 'v0-original', 'v5', 'minimax', 'oracle'])
tasks.sort((a, b) => Number(slow.has(b.first)) + Number(slow.has(b.second)) - Number(slow.has(a.first)) - Number(slow.has(a.second)))

console.log(`${tasks.length} partidas, ${TIME_MS} ms por jugada, ${WORKERS} workers`)
const results: GameDone[] = []
const t0 = Date.now()

await new Promise<void>((resolve) => {
  let next = 0
  let alive = WORKERS
  for (let w = 0; w < WORKERS; w++) {
    const worker = new Worker(new URL('./tournament-worker.ts', import.meta.url), { execArgv: ['--import', 'tsx'] })
    const feed = () => {
      if (next >= tasks.length) {
        worker.terminate()
        if (--alive === 0) resolve()
        return
      }
      worker.postMessage(tasks[next++])
    }
    worker.on('message', (d: GameDone) => {
      results.push(d)
      if (results.length % 100 === 0) console.log(`${results.length}/${tasks.length}  ${((Date.now() - t0) / 60000).toFixed(1)} min`)
      feed()
    })
    worker.on('error', (e) => {
      console.error(e)
      process.exit(1)
    })
    feed()
  }
})

// ---------- agregación ----------
type WDL = { w: number; d: number; l: number }
const pair: Record<string, WDL> = {}
const asFirst: Record<string, WDL> = {}
const key = (a: EngineId, b: EngineId) => `${a}|${b}`
for (const a of ALL_ENGINES) for (const b of ALL_ENGINES) if (a !== b) pair[key(a, b)] = { w: 0, d: 0, l: 0 }
for (const a of ALL_ENGINES) asFirst[a] = { w: 0, d: 0, l: 0 }
let totalMoves = 0
for (const r of results) {
  totalMoves += r.moves.length
  const fw = pair[key(r.first, r.second)]
  const sw = pair[key(r.second, r.first)]
  if (r.winner === -1) {
    fw.d++
    sw.d++
    asFirst[r.first].d++
  } else if (r.winner === 0) {
    fw.w++
    sw.l++
    asFirst[r.first].w++
  } else {
    fw.l++
    sw.w++
    asFirst[r.first].l++
  }
}

// ---------- auditoría contra el valor teórico ----------
// Valor exacto de cada apertura (para quien mueve en la jugada 2) según el libro del solver.
// Si un motor termina peor que ese valor, cometió al menos un error en la partida.
const book = new OpeningBook(JSON.parse(readFileSync(new URL('../src/data/opening-book.json', import.meta.url), 'utf8')))
const theory = { win: 0, draw: 0, loss: 0 }
for (const op of openings) {
  const v = book.lookup(op)?.[1]
  if (v === 1) theory.win++
  else if (v === 0) theory.draw++
  else if (v === -1) theory.loss++
}
const accuracy: Record<string, { games: number; drops: number }> = Object.fromEntries(ALL_ENGINES.map((e) => [e, { games: 0, drops: 0 }]))
for (const r of results) {
  const v = book.lookup(r.opening)?.[1]
  if (v === null || v === undefined) continue
  const result = r.winner === -1 ? 0 : r.winner === 0 ? 1 : -1 // para quien mueve en la jugada 2
  for (const [engine, sign] of [[r.first, 1], [r.second, -1]] as const) {
    accuracy[engine].games++
    if (result * sign < v * sign) accuracy[engine].drops++
  }
}

// Elo por máxima verosimilitud (Bradley-Terry), con una tabla virtual por pareja
// para que los 100% no diverjan. Anclado: Azar = 0.
const elo: Record<string, number> = Object.fromEntries(ALL_ENGINES.map((e) => [e, 0]))
for (let it = 0; it < 20000; it++) {
  for (const a of ALL_ENGINES) {
    let grad = 0
    for (const b of ALL_ENGINES) {
      if (a === b) continue
      const r = pair[key(a, b)]
      const n = r.w + r.d + r.l + 1
      const score = r.w + 0.5 * r.d + 0.5
      const exp = n / (1 + 10 ** ((elo[b] - elo[a]) / 400))
      grad += score - exp
    }
    elo[a] += grad * 0.5
  }
  const shift = elo.random
  for (const e of ALL_ENGINES) elo[e] -= shift
}

const out = {
  generatedAt: new Date().toISOString().slice(0, 10),
  timeMs: TIME_MS,
  openings: openings.length,
  gamesPerPair: openings.length * 2,
  totalGames: results.length,
  avgGameLength: totalMoves / results.length,
  engines: ALL_ENGINES,
  elo: Object.fromEntries(Object.entries(elo).map(([k, v]) => [k, Math.round(v)])),
  pairs: pair,
  asFirst,
  theory,
  accuracy,
}
writeFileSync(OUT, JSON.stringify(out, null, 1))
console.log(`Listo en ${((Date.now() - t0) / 60000).toFixed(1)} min`)
console.table(Object.fromEntries(ALL_ENGINES.map((e) => [e, { elo: out.elo[e], errores: accuracy[e].drops, partidas: accuracy[e].games }])))
console.log('aperturas (para quien mueve en la jugada 2):', theory)
