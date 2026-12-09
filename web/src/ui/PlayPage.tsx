import { AnimatePresence, motion } from 'motion/react'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { PLAYABLE } from '../engine/registry'
import type { EngineId, ThinkInfo } from '../engine/types'
import { Board } from './Board'
import { Button, Segmented, Toggle } from './controls'
import { sleep, useEngineClient } from './hooks'
import { ENGINE_META } from './engines'
import { EvalStrip } from './EvalStrip'
import { canPlay, replay } from './game'
import { MindPanel } from './MindPanel'

type Record3 = { w: number; l: number; d: number }
const RECORD_KEY = 'victoria.record.v1'

function loadRecord(): Partial<Record<EngineId, Record3>> {
  try {
    return JSON.parse(localStorage.getItem(RECORD_KEY) ?? '{}')
  } catch {
    return {}
  }
}

const TIME_OPTIONS = [
  { value: 500, label: '0,5 s' },
  { value: 1500, label: '1,5 s' },
  { value: 4000, label: '4 s' },
]

export function PlayPage() {
  const ai = useEngineClient()
  const hintClient = useEngineClient()

  const [rival, setRival] = useState<EngineId>('v5')
  const [humanSide, setHumanSide] = useState<0 | 1>(0)
  const [timeMs, setTimeMs] = useState(1500)
  const [moves, setMoves] = useState<number[]>([])
  const [aiInfo, setAiInfo] = useState<ThinkInfo | null>(null)
  const [thinking, setThinking] = useState(false)
  const [hints, setHints] = useState(false)
  const [hintInfo, setHintInfo] = useState<ThinkInfo | null>(null)
  const [record, setRecord] = useState(loadRecord)
  const recorded = useRef(false)

  const game = useMemo(() => replay(moves), [moves])
  const humanTurn = game.winner === null && game.toMove === humanSide
  const meta = ENGINE_META[rival]

  const newGame = useCallback(() => {
    ai.cancel()
    hintClient.cancel()
    ai.newGame()
    recorded.current = false
    setMoves([])
    setAiInfo(null)
    setHintInfo(null)
    setThinking(false)
  }, [ai, hintClient])

  // turno de la IA
  useEffect(() => {
    if (game.winner !== null || game.toMove === humanSide) return
    let alive = true
    setThinking(true)
    const t0 = performance.now()
    ai.think(rival, moves, timeMs, (info) => alive && setAiInfo(info))
      .then(async (res) => {
        await sleep(Math.max(0, 450 - (performance.now() - t0)))
        if (!alive) return
        setAiInfo(res.info)
        setThinking(false)
        setMoves((m) => [...m, res.move])
      })
      .catch(() => {})
    return () => {
      alive = false
      ai.cancel()
      setThinking(false)
    }
  }, [ai, moves, humanSide, rival, timeMs, game.winner, game.toMove])

  // pistas del Oráculo para el humano
  useEffect(() => {
    setHintInfo(null)
    if (!hints || !humanTurn) return
    let alive = true
    hintClient
      .think('oracle', moves, 1200, (info) => alive && setHintInfo(info))
      .then((res) => alive && setHintInfo(res.info))
      .catch(() => {})
    return () => {
      alive = false
      hintClient.cancel()
    }
  }, [hintClient, hints, humanTurn, moves])

  // registrar el resultado
  useEffect(() => {
    if (game.winner === null || recorded.current) return
    recorded.current = true
    setRecord((prev) => {
      const r = { ...(prev[rival] ?? { w: 0, l: 0, d: 0 }) }
      if (game.winner === -1) r.d++
      else if (game.winner === humanSide) r.w++
      else r.l++
      const next = { ...prev, [rival]: r }
      localStorage.setItem(RECORD_KEY, JSON.stringify(next))
      return next
    })
  }, [game.winner, humanSide, rival])

  const play = useCallback(
    (col: number) => {
      if (!humanTurn || !canPlay(game, col)) return
      setMoves((m) => [...m, col])
    },
    [humanTurn, game],
  )

  const undo = () => {
    ai.cancel()
    recorded.current = false
    setMoves((m) => {
      // volver al último turno del humano
      let k = m.length
      do k--
      while (k >= 0 && k % 2 !== humanSide)
      return k >= 0 ? m.slice(0, k) : m
    })
    setAiInfo(null)
  }

  const chooseRival = (id: EngineId) => {
    setRival(id)
    newGame()
  }
  const chooseSide = (s: 0 | 1) => {
    setHumanSide(s)
    newGame()
  }

  const last = moves.length ? moves[moves.length - 1] : null
  const lastMove: [number, number] | null = last === null ? null : [game.heights[last] - 1, last]
  const humanMoves = moves.filter((_, i) => i % 2 === humanSide).length

  const showHint = hints && humanTurn
  const strip = showHint ? hintInfo : aiInfo
  const stripBest = strip?.bestMove

  let status: string
  if (game.winner === -1) status = 'Tablas. Nadie consiguió cuatro en línea.'
  else if (game.winner !== null) status = game.winner === humanSide ? `Ganaste. Le ganaste a ${meta.name}.` : `Ganó ${meta.name}.`
  else if (humanTurn) status = moves.length === 0 ? 'Empiezas tú. Haz clic en una columna o usa las teclas 1 a 7.' : 'Tu turno.'
  else status = `${meta.name} está pensando…`

  const youColor = humanSide === 0 ? 'bg-red' : 'bg-amber'
  const aiColor = humanSide === 0 ? 'bg-amber' : 'bg-red'

  return (
    <div className="mx-auto grid max-w-[1320px] gap-6 px-4 pb-16 sm:px-6 lg:grid-cols-[260px_minmax(0,1fr)_300px] lg:gap-8">
      {/* ---------- rivales ---------- */}
      <aside className="order-2 lg:order-1">
        <h2 className="mb-3 font-display text-sm font-medium">Elige rival</h2>
        <ol className="space-y-1">
          {PLAYABLE.map((id, i) => {
            const m = ENGINE_META[id]
            const r = record[id]
            const active = id === rival
            return (
              <li key={id}>
                <button
                  type="button"
                  onClick={() => chooseRival(id)}
                  aria-current={active}
                  className={`group flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left transition-colors ${
                    active ? 'bg-ink-3' : 'hover:bg-ink-2'
                  }`}
                >
                  <span className={`tabular grid size-7 shrink-0 place-items-center rounded-full font-display text-xs ${active ? 'bg-amber text-ink' : 'bg-ink-3 text-mist group-hover:text-paper'}`}>
                    {i + 1}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-medium">{m.name}</span>
                    <span className="block truncate text-xs text-mist">{m.technique}</span>
                  </span>
                  {r && (
                    <span className="tabular shrink-0 text-xs text-mist" title="Tus victorias, derrotas y tablas">
                      {r.w}–{r.l}
                      {r.d ? `–${r.d}` : ''}
                    </span>
                  )}
                </button>
              </li>
            )
          })}
        </ol>
        <p className="mt-4 text-sm leading-relaxed text-mist">{meta.blurb}</p>
      </aside>

      {/* ---------- tablero ---------- */}
      <section className="order-1 lg:order-2" aria-label="Partida">
        <div className="mb-3 flex items-center justify-between gap-4 text-sm">
          <span className="flex items-center gap-2">
            <span className={`size-3 rounded-full ${youColor}`} /> Tú
          </span>
          <span className="text-xs text-mist">
            {showHint ? 'Lo que ve el Oráculo para ti' : aiInfo ? `Cómo evalúa ${meta.name} cada columna` : ''}
          </span>
          <span className="flex items-center gap-2">
            {meta.name} <span className={`size-3 rounded-full ${aiColor}`} />
          </span>
        </div>

        <EvalStrip columns={strip?.columns ?? Array(7).fill(null)} best={stripBest} dim={!showHint && !thinking && humanTurn} />

        <div className="relative -mt-2">
          <Board
            grid={game.grid}
            heights={game.heights}
            lastMove={lastMove}
            line={game.line}
            interactive={humanTurn ? (humanSide === 0 ? 1 : 2) : null}
            onPlay={play}
          />
          <AnimatePresence>
            {game.winner !== null && (
              <motion.div
                initial={{ opacity: 0, y: 12 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0 }}
                transition={{ delay: 0.9, duration: 0.3 }}
                className="absolute inset-x-0 bottom-6 mx-auto flex w-fit flex-wrap items-center justify-center gap-3 rounded-2xl bg-ink/90 px-5 py-3 shadow-2xl backdrop-blur"
              >
                <span className="font-display text-base">{status}</span>
                <Button variant="primary" onClick={newGame}>
                  Jugar otra vez
                </Button>
              </motion.div>
            )}
          </AnimatePresence>
        </div>

        <p className="mt-3 min-h-6 text-center text-sm text-mist" role="status">
          {game.winner === null ? status : ''}
        </p>
      </section>

      {/* ---------- mente de la IA + controles ---------- */}
      <aside className="order-3 space-y-4">
        <MindPanel
          title={`Mente de ${meta.name}`}
          info={aiInfo}
          thinking={thinking}
          mover={1 - humanSide}
          emptyText={humanSide === 0 ? 'Haz tu primera jugada y verás cómo analiza el tablero.' : 'Analizando la apertura…'}
        />
        <div className="space-y-4 rounded-2xl border border-white/8 p-5">
          <Segmented<0 | 1>
            label="¿Quién empieza?"
            value={humanSide}
            onChange={chooseSide}
            options={[
              { value: 0, label: 'Yo' },
              { value: 1, label: 'La IA' },
            ]}
          />
          <Segmented label="Tiempo para pensar" value={timeMs} onChange={setTimeMs} options={TIME_OPTIONS} />
          <Toggle label="Ver lo que ve el Oráculo" checked={hints} onChange={setHints} />
          <div className="flex gap-2 pt-1">
            <Button onClick={undo} disabled={humanMoves === 0}>
              Deshacer
            </Button>
            <Button onClick={newGame} disabled={moves.length === 0}>
              Nueva partida
            </Button>
          </div>
        </div>
      </aside>
    </div>
  )
}
