import { AnimatePresence, motion, useReducedMotion } from 'motion/react'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { isCancelled } from '../engine/client'
import { PLAYABLE } from '../engine/registry'
import type { ColumnEval, EngineId, ThinkInfo } from '../engine/types'
import { Reveal, Stagger } from './animated'
import { Board, type Tone } from './Board'
import { Button, Segmented, Toggle } from './controls'
import { ENGINE_META, evalTone, formatOutcome } from './engines'
import { EvalStrip } from './EvalStrip'
import { canPlay, replay } from './game'
import { sleep, useEngineClient } from './hooks'
import { IconRestart, IconSearch, IconUndo } from './icons'
import { BOARD_FIT, COARSE } from './layout'
import { MindPanel, Thinking } from './MindPanel'
import { motionTokens, springs, winSequence } from './motion'
import { ELO, MAX_ELO, byElo } from './ratings'
import { QUALITY_LABEL, QUALITY_TONE, reviewMove, type ReviewItem } from './review'

type Record3 = { w: number; l: number; d: number }
const RECORD_KEY = 'victoria.record.v1'
const LADDER = byElo(PLAYABLE)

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

/** Cada parte de la tarjeta de resultado, en secuencia. */
const resultItem = (reduce: boolean | null) => ({
  hidden: { opacity: 0, y: reduce ? 0 : motionTokens.distance.sm },
  shown: { opacity: 1, y: 0, transition: reduce ? { duration: motionTokens.duration.fast } : springs.gentle },
})

/** Un panel lateral que se cambia por otro (mente ↔ revisión). */
const panelSwap = (reduce: boolean | null) => ({
  initial: { opacity: 0, y: reduce ? 0 : motionTokens.distance.sm },
  animate: { opacity: 1, y: 0 },
  exit: { opacity: 0, y: reduce ? 0 : -motionTokens.distance.xs },
})

const tints = (cols: (ColumnEval | null)[] | undefined | null): (Tone | null)[] | null => (cols ? cols.map((ev) => (ev ? evalTone(ev) : null)) : null)

// ---------------------------------------------------------------- rivales

function RivalRail({ rival, record, onChoose }: { rival: EngineId; record: Partial<Record<EngineId, Record3>>; onChoose: (id: EngineId) => void }) {
  const reduce = useReducedMotion()
  return (
    <div>
      <div className="mb-2 flex items-baseline justify-between px-3 text-[13px] text-mist">
        <h2>Elige rival</h2>
        <span title="Elo medido en el torneo del Laboratorio">Elo</span>
      </div>
      <ol className="space-y-0.5">
        {LADDER.map((id, i) => {
          const m = ENGINE_META[id]
          const r = record[id]
          const active = id === rival
          return (
            <li key={id}>
              <button
                type="button"
                onClick={() => onChoose(id)}
                aria-pressed={active}
                aria-label={`${m.name}, ${m.technique}, Elo ${ELO[id]}${r ? `. Tu marca: ${r.w} ganadas, ${r.l} perdidas, ${r.d} tablas` : ''}`}
                className="group relative flex w-full items-center gap-3 rounded-[14px] px-3 py-2.5 text-left transition-[background-color] duration-150 hover:bg-ink-2"
              >
                {active && (
                  <motion.span
                    layoutId="rival-pill"
                    className="absolute inset-0 rounded-[14px] bg-ink-3 ring-1 ring-white/[0.06]"
                    transition={reduce ? { duration: 0 } : springs.snappy}
                  />
                )}
                <span
                  className={`tabular relative grid size-7 shrink-0 place-items-center rounded-full font-display text-xs transition-colors duration-150 ${active ? 'bg-amber text-ink' : 'bg-ink-3 text-mist group-hover:text-paper'}`}
                >
                  {i + 1}
                </span>
                <span className="relative min-w-0 flex-1">
                  <span className="flex items-center gap-2">
                    <span className="truncate text-sm font-medium">{m.name}</span>
                    {r && (
                      <span className="tabular shrink-0 rounded-md bg-white/[0.06] px-1.5 text-[11px] text-mist" title="Tus victorias, derrotas y tablas contra este rival">
                        {r.w}–{r.l}
                        {r.d ? `–${r.d}` : ''}
                      </span>
                    )}
                    <span className={`tabular ml-auto shrink-0 text-xs ${active ? 'text-amber' : 'text-mist'}`}>{ELO[id]}</span>
                  </span>
                  <span className="block truncate text-xs text-mist">{m.technique}</span>
                  {/* fuerza relativa: Elo del torneo */}
                  <span className="mt-1.5 block h-[3px] overflow-hidden rounded-full bg-white/[0.06]">
                    <span
                      className={`block h-full origin-left rounded-full transition-colors duration-200 ${active ? 'bg-amber' : 'bg-mist/45'}`}
                      style={{ transform: `scaleX(${Math.max(0.02, ELO[id] / MAX_ELO)})` }}
                    />
                  </span>
                </span>
              </button>
            </li>
          )
        })}
      </ol>
    </div>
  )
}

function RivalChips({ rival, onChoose }: { rival: EngineId; onChoose: (id: EngineId) => void }) {
  const reduce = useReducedMotion()
  return (
    <div
      className="no-scrollbar -mx-4 flex gap-2 overflow-x-auto px-4 pb-1 sm:-mx-6 sm:px-6 lg:mx-0 lg:flex-wrap lg:overflow-visible lg:px-0 short:mx-0 short:px-0"
      role="group"
      aria-label="Elige rival"
    >
      {LADDER.map((id) => {
        const active = id === rival
        return (
          <button
            key={id}
            type="button"
            onClick={(e) => {
              onChoose(id)
              e.currentTarget.scrollIntoView({ behavior: reduce ? 'auto' : 'smooth', inline: 'center', block: 'nearest' })
            }}
            aria-pressed={active}
            className={`relative flex shrink-0 items-center gap-2 rounded-full bg-ink-2 px-3.5 py-2 text-sm ring-1 ring-white/[0.06] transition-[color,transform] duration-150 active:scale-[0.96] ${
              active ? 'font-medium text-ink' : 'text-mist'
            }`}
          >
            {active && <motion.span layoutId="rival-chip" className="absolute inset-0 rounded-full bg-paper" transition={reduce ? { duration: 0 } : springs.snappy} />}
            <span className="relative">{ENGINE_META[id].name}</span>
            <span className={`tabular relative text-xs transition-colors duration-150 ${active ? 'text-ink/70' : 'text-mist'}`}>{ELO[id]}</span>
          </button>
        )
      })}
    </div>
  )
}

// ---------------------------------------------------------------- partida

function PlayerTag({ name, dot, active, align }: { name: string; dot: string; active: boolean; align: 'left' | 'right' }) {
  return (
    <span
      className={`flex min-w-0 items-center gap-2 rounded-full py-1 pr-3 pl-1.5 text-sm transition-[background-color,color] duration-200 ${
        active ? 'bg-ink-3 text-paper ring-1 ring-white/[0.08]' : 'text-mist'
      } ${align === 'right' ? 'flex-row-reverse pr-1.5 pl-3' : ''}`}
    >
      <span className={`size-5 shrink-0 rounded-full ${dot} ${active ? 'shadow-[0_0_0_3px_rgb(255_255_255/0.08)]' : 'opacity-70'}`} />
      <span className="truncate font-medium">{name}</span>
    </span>
  )
}

function MoveList({ moves, items, cursor, onSelect }: { moves: number[]; items: (ReviewItem | null)[] | null; cursor: number | null; onSelect?: (i: number) => void }) {
  const ref = useRef<HTMLOListElement>(null)
  const reduce = useReducedMotion()
  useEffect(() => {
    // desplaza solo la lista, nunca la página
    const list = ref.current
    const el = list?.querySelector<HTMLElement>('[data-current="true"]') ?? (list?.lastElementChild as HTMLElement | null)
    if (!list || !el) return
    const top = el.offsetTop - list.offsetTop
    if (top < list.scrollTop || top + el.offsetHeight > list.scrollTop + list.clientHeight) list.scrollTop = top - list.clientHeight / 2
  }, [moves.length, cursor])

  return (
    <ol ref={ref} className="no-scrollbar -mt-1 flex max-h-41 flex-wrap content-start gap-1.5 overflow-y-auto pt-1 pr-1" aria-label="Jugadas de la partida">
      <AnimatePresence mode="popLayout" initial={false}>
        {moves.map((c, i) => {
          const it = items?.[i]
          const current = cursor === i
          const tone = it ? QUALITY_TONE[it.quality] : null
          return (
            <motion.li
              key={`${i}-${c}`}
              data-current={current}
              initial={reduce ? { opacity: 0 } : { opacity: 0, scale: 0.8 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={reduce ? { opacity: 0 } : { opacity: 0, scale: 0.8 }}
              transition={reduce ? { duration: motionTokens.duration.fast } : springs.snappy}
            >
              <button
                type="button"
                disabled={!onSelect}
                onClick={() => onSelect?.(i)}
                title={it ? `Jugada ${i + 1}: ${QUALITY_LABEL[it.quality]}` : `Jugada ${i + 1}: columna ${c + 1}`}
                className={`tabular relative flex h-8 items-center gap-1.5 rounded-[10px] pr-2.5 pl-1.5 text-xs transition-[background-color,box-shadow] duration-150 ${
                  current ? 'bg-ink-4 ring-2 ring-paper/70' : 'bg-ink/70 ring-1 ring-white/[0.05] enabled:hover:bg-ink-3'
                }`}
              >
                <span className={`size-4 rounded-full ${i % 2 === 0 ? 'bg-red' : 'bg-amber'}`} />
                <span className="text-mist">{i + 1}.</span>
                <span className="font-semibold">{c + 1}</span>
                <AnimatePresence>
                  {tone === 'loss' && (
                    <motion.span
                      key="error"
                      className="absolute -top-1 -right-1 size-2.5 rounded-full bg-loss ring-2 ring-ink-2"
                      initial={reduce ? { opacity: 0 } : { opacity: 0, scale: 0 }}
                      animate={{ opacity: 1, scale: 1 }}
                      exit={{ opacity: 0 }}
                      transition={reduce ? { duration: motionTokens.duration.fast } : springs.snappy}
                    />
                  )}
                </AnimatePresence>
              </button>
            </motion.li>
          )
        })}
      </AnimatePresence>
    </ol>
  )
}

/**
 * Tarjeta de resultado. Junto al tablero, con espacio (contenedor de 27rem o más), ocupa el alto de las barras en una fila;
 * si no, apila título y botones. `className` decide dónde se muestra (display).
 */
function ResultCard({ title, tone, onRematch, onReview, className }: { title: string; tone: string; onRematch: () => void; onReview: () => void; className: string }) {
  const reduce = useReducedMotion()
  return (
    <motion.div
      variants={{
        hidden: reduce ? { opacity: 0 } : { opacity: 0, y: motionTokens.distance.md, scale: motionTokens.scale.subtle },
        shown: {
          opacity: 1,
          y: 0,
          scale: 1,
          transition: {
            ...(reduce ? { duration: motionTokens.duration.fast } : springs.gentle),
            delay: reduce ? 0 : winSequence.card,
            when: 'beforeChildren',
            staggerChildren: motionTokens.stagger.normal,
          },
        },
        gone: { opacity: 0, transition: { duration: motionTokens.duration.fast } },
      }}
      initial="hidden"
      animate="shown"
      exit="gone"
      className={`surface flex-col items-center gap-3 px-5 py-4 text-center @[27rem]:absolute @[27rem]:inset-0 @[27rem]:flex-row @[27rem]:justify-between @[27rem]:gap-4 @[27rem]:text-left ${className}`}
    >
      <motion.p variants={resultItem(reduce)} className={`min-w-0 font-display text-[22px] leading-7 font-semibold tracking-tight text-balance ${tone}`}>
        {title}
      </motion.p>
      <motion.div className="flex shrink-0 flex-wrap justify-center gap-2" variants={resultItem(reduce)}>
        <Button variant="primary" onClick={onRematch} icon={<IconRestart className="size-4" />}>
          Revancha
        </Button>
        <Button onClick={onReview} icon={<IconSearch className="size-4" />} label="Revisar la partida con el Oráculo">
          Revisar
        </Button>
      </motion.div>
    </motion.div>
  )
}

// ---------------------------------------------------------------- página

export function PlayPage() {
  const ai = useEngineClient()
  const helper = useEngineClient()
  const reduce = useReducedMotion()

  const [rival, setRival] = useState<EngineId>('v5')
  const [humanSide, setHumanSide] = useState<0 | 1>(0)
  const [timeMs, setTimeMs] = useState(1500)
  const [moves, setMoves] = useState<number[]>([])
  const [aiInfo, setAiInfo] = useState<ThinkInfo | null>(null)
  const [hints, setHints] = useState(false)
  /** pista del Oráculo junto con la posición para la que se calculó: si la posición cambia, deja de mostrarse */
  const [hint, setHint] = useState<{ key: string; info: ThinkInfo } | null>(null)
  const [record, setRecord] = useState(loadRecord)
  const [review, setReview] = useState<(ReviewItem | null)[] | null>(null)
  const [cursor, setCursor] = useState<number | null>(null)
  const [engineError, setEngineError] = useState<string | null>(null)
  const [retry, setRetry] = useState(0)
  /** número de partida: al cambiar, el tablero suelta las fichas viejas por abajo */
  const [epoch, setEpoch] = useState(0)
  const recorded = useRef(false)

  const game = useMemo(() => replay(moves), [moves])
  const over = game.winner !== null
  const reviewing = review !== null && cursor !== null
  const humanTurn = !over && game.toMove === humanSide
  /** la IA está pensando mientras sea su turno, salvo que el motor haya fallado */
  const thinking = !over && !humanTurn && !engineError
  const posKey = moves.join(',')
  const hintInfo = hints && humanTurn && hint?.key === posKey ? hint.info : null
  const meta = ENGINE_META[rival]

  const stopReview = useCallback(() => {
    helper.cancel()
    setReview(null)
    setCursor(null)
  }, [helper])

  const newGame = useCallback(() => {
    ai.cancel()
    helper.cancel()
    ai.newGame()
    recorded.current = false
    setMoves([])
    setEpoch((n) => n + 1)
    setAiInfo(null)
    setReview(null)
    setCursor(null)
    setEngineError(null)
  }, [ai, helper])

  // turno de la IA
  useEffect(() => {
    if (over || game.toMove === humanSide) return
    let alive = true
    const t0 = performance.now()
    ai.think(rival, moves, timeMs, (info) => alive && setAiInfo(info))
      .then(async (res) => {
        await sleep(Math.max(0, 450 - (performance.now() - t0)))
        if (!alive) return
        setAiInfo(res.info)
        setMoves((m) => [...m, res.move])
      })
      .catch((err) => {
        if (!alive || isCancelled(err)) return
        console.error(err)
        setEngineError(`${ENGINE_META[rival].name} no pudo calcular su jugada.`)
      })
    return () => {
      alive = false
      ai.cancel()
    }
  }, [ai, moves, humanSide, rival, timeMs, over, game.toMove, retry])

  // pistas del Oráculo para el humano
  useEffect(() => {
    if (!hints || !humanTurn) return
    let alive = true
    const key = moves.join(',')
    helper
      .think('oracle', moves, 1200, (info) => alive && setHint({ key, info }))
      .then((res) => alive && setHint({ key, info: res.info }))
      .catch(() => {})
    return () => {
      alive = false
      helper.cancel()
    }
  }, [helper, hints, humanTurn, moves])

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

  // revisión: flechas para moverse entre jugadas
  useEffect(() => {
    if (!reviewing) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'ArrowLeft') setCursor((c) => Math.max(0, (c ?? 0) - 1))
      if (e.key === 'ArrowRight') setCursor((c) => Math.min(moves.length - 1, (c ?? 0) + 1))
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [reviewing, moves.length])

  const startReview = async () => {
    const all = moves.slice()
    const items: (ReviewItem | null)[] = all.map(() => null)
    setReview(items.slice())
    setCursor(all.length - 1)
    try {
      for (let i = 0; i < all.length; i++) {
        items[i] = await reviewMove(helper, all, i, 700)
        setReview(items.slice())
      }
      // saltar al primer error tuyo, si lo hubo
      const firstError = items.findIndex((it, i) => i % 2 === humanSide && it?.quality === 'error')
      if (firstError >= 0) setCursor(firstError)
    } catch {
      /* revisión cancelada */
    }
  }

  const play = useCallback(
    (col: number) => {
      if (!humanTurn || !canPlay(game, col)) return
      setMoves((m) => [...m, col])
    },
    [humanTurn, game],
  )

  const undo = () => {
    ai.cancel()
    stopReview()
    recorded.current = false
    setMoves((m) => {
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

  // ---- lo que se muestra (partida en vivo o una jugada de la revisión)
  const shown = reviewing ? moves.slice(0, cursor + 1) : moves
  const view = reviewing ? replay(shown) : game
  const last = shown.length ? shown[shown.length - 1] : null
  const lastMove: [number, number] | null = last === null ? null : [view.heights[last] - 1, last]
  const item = reviewing ? review[cursor] : null

  const showHint = hints && humanTurn
  const showResult = over && !reviewing
  const stripInfo = reviewing ? item : showHint ? hintInfo : rival === 'random' ? null : aiInfo
  const tint = reviewing ? tints(item?.columns) : showHint ? tints(hintInfo?.columns) : null
  const mark = reviewing && item && lastMove ? { r: lastMove[0], c: lastMove[1], tone: QUALITY_TONE[item.quality] } : null

  const humanMoves = moves.filter((_, i) => i % 2 === humanSide).length
  const youDot = humanSide === 0 ? 'bg-red' : 'bg-amber'
  const aiDot = humanSide === 0 ? 'bg-amber' : 'bg-red'

  let status: string
  if (game.winner === -1) status = 'Tablas: nadie consiguió cuatro en línea.'
  else if (over) status = game.winner === humanSide ? `Ganaste. Le ganaste a ${meta.name}.` : `Ganó ${meta.name}.`
  else if (humanTurn) status = moves.length === 0 ? (COARSE ? 'Empiezas tú. Toca una columna.' : 'Empiezas tú. Elige una columna o usa las teclas 1 a 7.') : 'Tu turno.'
  else status = `${meta.name} está pensando…`

  let stripCaption = ''
  if (reviewing) stripCaption = 'Lo que veía el Oráculo antes de esta jugada'
  else if (showHint) stripCaption = 'Lo que ve el Oráculo para ti'
  else if (aiInfo && rival !== 'random') stripCaption = `Cómo evalúa ${meta.name} cada columna`

  // resumen de la revisión
  const done = review?.filter(Boolean).length ?? 0
  const yours = review?.filter((it, i) => it && i % 2 === humanSide) ?? []
  const yourErrors = yours.filter((it) => it?.quality === 'error').length
  const theirErrors = review?.filter((it, i) => it && i % 2 !== humanSide && it.quality === 'error').length ?? 0

  const reviewCaption = (() => {
    if (!reviewing) return null
    const who = cursor % 2 === humanSide ? 'Tú jugaste' : `${meta.name} jugó`
    const col = moves[cursor] + 1
    if (!item) return `Jugada ${cursor + 1}. ${who} la columna ${col}. Analizando…`
    const chosen = formatOutcome(item.chosen)
    const best = formatOutcome(item.best)
    if (item.quality === 'error' && item.bestMove !== undefined)
      return `Jugada ${cursor + 1}. ${who} la columna ${col}: ${chosen?.toLowerCase()}. La mejor era la ${item.bestMove + 1}: ${best?.toLowerCase()}.`
    if (item.quality === 'precisa') return `Jugada ${cursor + 1}. ${who} la columna ${col}: ${chosen?.toLowerCase()}. Jugada precisa.`
    return `Jugada ${cursor + 1}. ${who} la columna ${col}. El Oráculo no alcanzó a resolver esta posición.`
  })()

  const r = record[rival]
  const resultTitle = game.winner === -1 ? 'Tablas' : game.winner === humanSide ? 'Ganaste' : `Ganó ${meta.name}`
  const resultTone = game.winner === -1 ? 'text-draw' : game.winner === humanSide ? 'text-win' : 'text-loss'
  const resultLine = `En ${moves.length} jugadas${r ? `. Vas ${r.w}–${r.l}${r.d ? `–${r.d}` : ''} contra ${meta.name}` : ''}.`

  return (
    <Stagger className="mx-auto grid max-w-[1400px] gap-6 px-4 pt-5 pb-16 sm:px-6 lg:grid-cols-[minmax(0,1fr)_320px] lg:gap-x-8 lg:gap-y-5 lg:pt-6 xl:grid-cols-[280px_minmax(0,1fr)_330px] xl:gap-8 xl:pt-8 short:grid-cols-2 short:gap-x-6 short:gap-y-4 short:pt-3">
      {/* ---------- título y rivales (escritorio) ---------- */}
      <Reveal as="aside" className="hidden xl:block">
        <h1 className="font-display text-[1.45rem] leading-[1.15] font-semibold tracking-tight">Juega contra seis generaciones de IA</h1>
        <p className="mt-3 text-[15px] leading-relaxed text-mist">
          Desde un MCTS escrito en clase hasta un solver que resuelve el juego. Sobre el tablero ves cómo evalúa cada columna.
        </p>
        <div className="mt-7">
          <RivalRail rival={rival} record={record} onChoose={chooseRival} />
        </div>
        <AnimatePresence mode="wait" initial={false}>
          <motion.p
            key={rival}
            className="mt-4 px-3 text-sm leading-relaxed text-mist"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: motionTokens.duration.fast }}
          >
            {meta.blurb}
          </motion.p>
        </AnimatePresence>
      </Reveal>

      {/* ---------- título y rivales (teléfono, tableta y portátil pequeño) ---------- */}
      <Reveal className="min-w-0 lg:col-span-2 xl:hidden short:col-span-1 short:col-start-2 short:row-start-1">
        {/* en portátiles bajos el título cede su altura al tablero; la pestaña activa ya dice dónde estás */}
        <h1 className="font-display text-2xl leading-tight font-semibold tracking-tight lg:sr-only short:not-sr-only short:text-lg">Juega contra seis generaciones de IA</h1>
        <div className="mt-3 lg:mt-0 short:mt-2">
          <RivalChips rival={rival} onChoose={chooseRival} />
        </div>
      </Reveal>

      {/* ---------- tablero ---------- */}
      <Reveal as="section" aria-label="Partida" className="min-w-0 short:col-start-1 short:row-span-2 short:row-start-1">
        <div
          className="@container mx-auto w-full [--chrome:300px] sm:[--chrome:390px] lg:[--chrome:345px] xl:[--chrome:295px] short:[--chrome:150px]"
          style={{ maxWidth: BOARD_FIT }}
        >
          <div className="mb-3 flex items-center justify-between gap-3 short:mb-1.5">
            <PlayerTag name="Tú" dot={youDot} active={!reviewing && humanTurn} align="left" />
            <span className="hidden min-w-0 truncate text-center text-xs text-mist @lg:block">{stripCaption}</span>
            <PlayerTag name={meta.name} dot={aiDot} active={!reviewing && !over && !humanTurn} align="right" />
          </div>

          {/*
            Al terminar, la tarjeta de resultado ocupa el lugar de las barras: título a la izquierda y botones a la derecha,
            dentro del alto de la franja, así el tablero no se mueve. Las jugadas y el récord van en la línea de estado bajo el
            tablero, que al terminar queda libre. En un tablero angosto (teléfono) no cabe en una fila: reemplaza a las barras.
            Con el teléfono acostado no hay alto para eso: la tarjeta va arriba de la columna derecha y las barras quedan en su sitio.
          */}
          <div className="relative z-10 @container">
            {/* se desvanece y luego se oculta del todo (visibility): debajo de la tarjeta no debe quedar texto */}
            <div
              className={`transition-[opacity,visibility] duration-150 ${showResult ? 'invisible opacity-0 @max-[27rem]:hidden short:block!' : 'visible opacity-100'}`}
              aria-hidden={showResult || undefined}
            >
              <EvalStrip columns={stripInfo?.columns ?? null} best={stripInfo?.bestMove} dim={!reviewing && !showHint && !thinking && humanTurn} />
            </div>
            <AnimatePresence initial={false}>
              {showResult && <ResultCard key="result" className="flex short:hidden" title={resultTitle} tone={resultTone} onRematch={newGame} onReview={startReview} />}
            </AnimatePresence>
          </div>

          <div className="relative mt-1">
            <Board
              grid={view.grid}
              heights={view.heights}
              lastMove={lastMove}
              line={reviewing ? view.line : game.line}
              interactive={!reviewing && humanTurn ? (humanSide === 0 ? 1 : 2) : null}
              onPlay={play}
              tint={tint}
              mark={mark}
              epoch={epoch}
            />
          </div>

          <AnimatePresence>
            {engineError && (
              <motion.div
                key="error"
                role="alert"
                className="mt-3 flex flex-wrap items-center justify-center gap-3 rounded-[14px] bg-loss/10 px-4 py-3 text-sm text-loss ring-1 ring-loss/25"
                initial={reduce ? { opacity: 0 } : { opacity: 0, y: -motionTokens.distance.sm }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, transition: { duration: motionTokens.duration.fast } }}
                transition={reduce ? { duration: motionTokens.duration.fast } : springs.gentle}
              >
                <span>{engineError} La partida sigue guardada.</span>
                <Button
                  onClick={() => {
                    setEngineError(null)
                    setRetry((n) => n + 1)
                  }}
                  icon={<IconRestart className="size-4" />}
                >
                  Reintentar
                </Button>
              </motion.div>
            )}
          </AnimatePresence>
          {/* texto de estado: se reemplaza en su sitio; un fundido cruzado dejaba dos frases encimadas */}
          <div className="mt-3 min-h-12 text-center text-sm short:mt-1.5 short:min-h-10" role="status">
            <p className={reviewing ? 'text-paper/90' : 'text-mist'}>{reviewing ? reviewCaption : over ? resultLine : status}</p>
            {over && !reviewing && <span className="sr-only">{status}</span>}
          </div>
        </div>
      </Reveal>

      {/* ---------- mente de la IA, jugadas y ajustes ---------- */}
      <Reveal as="aside" className="min-w-0 space-y-4 tablet:grid tablet:grid-cols-2 tablet:items-start tablet:gap-4 tablet:space-y-0 short:col-start-2">
        <AnimatePresence initial={false}>
          {showResult && <ResultCard key="result-side" className="hidden short:flex" title={resultTitle} tone={resultTone} onRematch={newGame} onReview={startReview} />}
        </AnimatePresence>
        <AnimatePresence mode="wait" initial={false}>
          {reviewing ? (
            <motion.section
              key="review"
              className="surface p-5"
              aria-label="Revisión de la partida"
              initial={panelSwap(reduce).initial}
              animate={panelSwap(reduce).animate}
              exit={panelSwap(reduce).exit}
              transition={{ duration: motionTokens.duration.fast, ease: motionTokens.easing.smooth }}
            >
              <div className="flex items-center justify-between gap-3">
                <h2 className="font-display text-sm font-medium">Revisión del Oráculo</h2>
                <Thinking show={done < moves.length} />
              </div>
              <div className="mt-3 h-1 overflow-hidden rounded-full bg-white/[0.06]">
                <motion.div
                  className="h-full origin-left bg-win/80"
                  initial={false}
                  animate={{ scaleX: done / Math.max(1, moves.length) }}
                  transition={reduce ? { duration: 0 } : springs.bar}
                />
              </div>
              <dl className="mt-4 grid grid-cols-2 gap-3">
                <div className="rounded-[14px] bg-ink/70 px-3.5 py-3">
                  <dt className="text-[13px] text-mist">Tus errores</dt>
                  <dd className={`tabular font-display text-2xl font-semibold ${yourErrors ? 'text-loss' : 'text-win'}`}>{yourErrors}</dd>
                </div>
                <div className="rounded-[14px] bg-ink/70 px-3.5 py-3">
                  {/* el nombre puede ser largo: que baje de línea en vez de recortarse */}
                  <dt className="text-[13px] leading-snug text-mist">Errores de {meta.name}</dt>
                  <dd className={`tabular font-display text-2xl font-semibold ${theirErrors ? 'text-loss' : 'text-win'}`}>{theirErrors}</dd>
                </div>
              </dl>
              <p className="mt-3 text-[13px] leading-relaxed text-mist">
                Una jugada es un error si empeora el resultado que garantizaba la posición: de ganar a empatar o perder, o de empatar a perder. Usa las flechas del teclado para
                moverte.
              </p>
              <div className="mt-4 flex gap-2">
                <Button onClick={() => setCursor((c) => Math.max(0, (c ?? 0) - 1))} disabled={cursor === 0} className="flex-1">
                  Anterior
                </Button>
                <Button onClick={() => setCursor((c) => Math.min(moves.length - 1, (c ?? 0) + 1))} disabled={cursor === moves.length - 1} className="flex-1">
                  Siguiente
                </Button>
              </div>
              <Button variant="quiet" onClick={stopReview} className="mt-2 w-full">
                Volver al resultado
              </Button>
            </motion.section>
          ) : (
            <motion.div
              key="mind"
              initial={panelSwap(reduce).initial}
              animate={panelSwap(reduce).animate}
              exit={panelSwap(reduce).exit}
              transition={{ duration: motionTokens.duration.fast, ease: motionTokens.easing.smooth }}
            >
              <MindPanel
                title={`Mente de ${meta.name}`}
                dot={aiDot}
                info={aiInfo}
                thinking={thinking}
                budgetMs={timeMs}
                mover={1 - humanSide}
                emptyText={
                  humanSide === 0
                    ? 'Haz tu primera jugada y verás aquí cómo analiza el tablero: cuántas posiciones revisa, qué tan lejos ve y qué línea espera.'
                    : 'Preparando la primera jugada…'
                }
              />
            </motion.div>
          )}
        </AnimatePresence>

        <AnimatePresence initial={false}>
          {moves.length > 0 && (
            <motion.section
              key="moves"
              layout="position"
              className="surface p-5 tablet:order-2 tablet:col-span-2"
              aria-label="Jugadas"
              initial={panelSwap(reduce).initial}
              animate={panelSwap(reduce).animate}
              exit={{ opacity: 0, transition: { duration: motionTokens.duration.fast } }}
              transition={reduce ? { duration: motionTokens.duration.fast } : springs.gentle}
            >
              <h2 className="mb-3 font-display text-sm font-medium">Jugadas</h2>
              <MoveList moves={moves} items={review} cursor={reviewing ? cursor : null} onSelect={reviewing ? setCursor : undefined} />
            </motion.section>
          )}
        </AnimatePresence>

        {/* los ajustes se deslizan cuando cambia lo de arriba, en vez de saltar */}
        <motion.section
          layout="position"
          transition={reduce ? { duration: 0 } : springs.gentle}
          className="surface space-y-5 p-5 tablet:order-1"
          aria-label="Ajustes de la partida"
        >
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
          <Toggle label="Ver lo que ve el Oráculo" hint="Pistas exactas en tu turno" checked={hints} onChange={setHints} />
          <div className="flex gap-2">
            <Button onClick={undo} disabled={humanMoves === 0 || thinking} icon={<IconUndo className="size-4" />} className="flex-1">
              Deshacer
            </Button>
            <Button onClick={newGame} disabled={moves.length === 0} icon={<IconRestart className="size-4" />} className="flex-1">
              Nueva
            </Button>
          </div>
        </motion.section>
      </Reveal>
    </Stagger>
  )
}
