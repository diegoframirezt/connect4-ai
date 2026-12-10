import { AnimatePresence, motion, useReducedMotion } from 'motion/react'
import { useCallback, useEffect, useMemo, useState } from 'react'
import { isCancelled } from '../engine/client'
import { ALL_ENGINES } from '../engine/registry'
import type { EngineId, ThinkInfo } from '../engine/types'
import { Reveal, Stagger } from './animated'
import { Board } from './Board'
import { Button, Segmented, Toggle } from './controls'
import { ENGINE_META } from './engines'
import { EvalStrip } from './EvalStrip'
import { replay } from './game'
import { sleep, useEngineClient } from './hooks'
import { IconPause, IconPlay, IconRestart, IconStep, IconSwap } from './icons'
import { BOARD_FIT } from './layout'
import { MindPanel } from './MindPanel'
import { motionTokens, springs } from './motion'
import { PageHeader } from './PageHeader'
import { ELO, byElo } from './ratings'

const PICK_ORDER = byElo(ALL_ENGINES).reverse()
const TITLE = 'Ponlas a jugar entre ellas'
const SUB = 'Elige dos motores y mira la partida jugada a jugada, con lo que piensa cada uno en su turno.'

function EnginePicker({ label, value, onChange, dot }: { label: string; value: EngineId; onChange: (id: EngineId) => void; dot: string }) {
  return (
    <label className="block min-w-0">
      <span className="mb-2 flex items-center gap-2 text-[13px] text-mist">
        <span className={`size-3 rounded-full ${dot}`} />
        {label}
      </span>
      <span className="relative block">
        <select
          value={value}
          onChange={(e) => onChange(e.target.value as EngineId)}
          className="min-h-11 w-full cursor-pointer appearance-none rounded-[12px] bg-ink/80 py-2 pr-9 pl-3 font-display text-[15px] font-medium text-paper ring-1 ring-white/[0.08] transition-[box-shadow] duration-150 hover:ring-white/20"
        >
          {PICK_ORDER.map((id) => (
            <option key={id} value={id}>
              {ENGINE_META[id].name} ({ELO[id]})
            </option>
          ))}
        </select>
        <svg
          className="pointer-events-none absolute top-1/2 right-3 size-4 -translate-y-1/2 text-mist"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth={2}
          aria-hidden
        >
          <path d="m6 9 6 6 6-6" />
        </svg>
      </span>
      <span className="mt-2 block text-[13px] leading-snug text-mist">{ENGINE_META[value].blurb}</span>
    </label>
  )
}

/** Un número del marcador: cuando cambia, el nuevo entra desde arriba y el viejo sale hacia abajo. */
function Score({ value, className }: { value: number; className: string }) {
  const reduce = useReducedMotion()
  const d = reduce ? 0 : motionTokens.distance.md
  return (
    <span className={`relative inline-grid overflow-hidden ${className}`}>
      <AnimatePresence mode="popLayout" initial={false}>
        <motion.span
          key={value}
          className="[grid-area:1/1]"
          initial={{ y: -d, opacity: 0 }}
          animate={{ y: 0, opacity: 1 }}
          exit={{ y: d, opacity: 0 }}
          transition={reduce ? { duration: motionTokens.duration.fast } : springs.snappy}
        >
          {value}
        </motion.span>
      </AnimatePresence>
    </span>
  )
}

function randomOpening(): number[] {
  return [Math.floor(Math.random() * 7), Math.floor(Math.random() * 7)]
}

export function ArenaPage() {
  const client = useEngineClient()
  const [red, setRed] = useState<EngineId>('v4')
  const [amber, setAmber] = useState<EngineId>('minimax')
  const [timeMs, setTimeMs] = useState(400)
  const [randomStart, setRandomStart] = useState(true)
  const [series, setSeries] = useState(false)
  const [moves, setMoves] = useState<number[]>([])
  const [running, setRunning] = useState(false)
  const [infos, setInfos] = useState<[ThinkInfo | null, ThinkInfo | null]>([null, null])
  const [tally, setTally] = useState({ red: 0, amber: 0, draw: 0 })
  const [stepOnce, setStepOnce] = useState(false)
  const [engineError, setEngineError] = useState<string | null>(null)
  /** número de partida: al cambiar, el tablero suelta las fichas por abajo */
  const [epoch, setEpoch] = useState(0)
  const reduce = useReducedMotion()

  const game = useMemo(() => replay(moves), [moves])
  const over = game.winner !== null
  const mover = game.toMove
  const active = running || stepOnce

  const reset = useCallback(
    (keepRunning = false) => {
      client.cancel()
      client.newGame()
      setRunning(keepRunning)
      setStepOnce(false)
      setInfos([null, null])
      setEngineError(null)
      setEpoch((n) => n + 1)
      setMoves(randomStart ? randomOpening() : [])
    },
    [client, randomStart],
  )

  useEffect(() => {
    if (!active || over) return
    let alive = true
    const engine = mover === 0 ? red : amber
    const t0 = performance.now()
    client
      .think(engine, moves, timeMs, (info) => {
        if (alive) setInfos((prev) => (mover === 0 ? [info, prev[1]] : [prev[0], info]))
      })
      .then(async (res) => {
        await sleep(Math.max(0, 300 - (performance.now() - t0)))
        if (!alive) return
        setInfos((prev) => (mover === 0 ? [res.info, prev[1]] : [prev[0], res.info]))
        setStepOnce(false)
        setMoves((m) => [...m, res.move])
      })
      .catch((err) => {
        if (!alive || isCancelled(err)) return
        setRunning(false)
        setStepOnce(false)
        console.error(err)
        setEngineError(`${ENGINE_META[engine].name} no pudo calcular su jugada.`)
      })
    return () => {
      alive = false
      client.cancel()
    }
  }, [active, over, mover, red, amber, moves, timeMs, client])

  // Al terminar una partida se cuenta una sola vez (se recuerda qué partida ya se contó) y, si no es una serie, se pausa.
  // Se ajusta durante el render, no en un efecto: así el marcador cambia en el mismo cuadro en que aparece el resultado.
  const [counted, setCounted] = useState<number[] | null>(null)
  if (over && counted !== moves) {
    setCounted(moves)
    const w = game.winner
    setTally((t) => (w === -1 ? { ...t, draw: t.draw + 1 } : w === 0 ? { ...t, red: t.red + 1 } : { ...t, amber: t.amber + 1 }))
  }
  if (over && !series && running) setRunning(false)

  // en modo serie, otra partida tras una pausa breve
  useEffect(() => {
    if (!over || !series || !running) return
    const id = setTimeout(() => reset(true), 1600)
    return () => clearTimeout(id)
  }, [over, series, running, reset])

  const last = moves.length ? moves[moves.length - 1] : null
  const lastMove: [number, number] | null = last === null ? null : [game.heights[last] - 1, last]
  const current = infos[mover]
  const names = [ENGINE_META[red].name, ENGINE_META[amber].name]
  const played = tally.red + tally.amber + tally.draw

  let status = ''
  if (game.winner === -1) status = 'Tablas.'
  else if (game.winner !== null) status = `Gana ${names[game.winner]}.`
  else if (active) status = `Piensa ${names[mover]}…`
  else status = moves.length > (randomStart ? 2 : 0) ? 'En pausa.' : 'Lista para empezar.'

  const swap = () => {
    setRed(amber)
    setAmber(red)
    setTally((t) => ({ red: t.amber, amber: t.red, draw: t.draw }))
    reset()
  }

  return (
    <>
      {/* en pantallas anchas o acostadas el título va en la columna izquierda: así el tablero cabe entero */}
      <div className="lg:hidden short:hidden">
        <PageHeader compact title={TITLE} sub={SUB} />
      </div>

      <Stagger className="mx-auto grid max-w-[1400px] gap-6 px-4 pb-16 sm:px-6 tablet:grid-cols-2 lg:grid-cols-[270px_minmax(0,1fr)_270px] lg:gap-8 lg:pt-8 xl:grid-cols-[300px_minmax(0,1fr)_300px] short:grid-cols-2 short:gap-x-6 short:gap-y-4 short:pt-3">
        <Reveal className="order-2 min-w-0 space-y-4 lg:order-1 short:col-start-2">
          <div className="hidden lg:block short:block">
            <h1 className="font-display text-[1.45rem] leading-[1.15] font-semibold tracking-tight short:text-lg">{TITLE}</h1>
            <p className="mt-2 text-[15px] leading-relaxed text-mist short:text-sm">{SUB}</p>
          </div>
          <section className="surface p-5" aria-label="Motor coral">
            <EnginePicker
              label="Coral, empieza"
              value={red}
              onChange={(id) => {
                setRed(id)
                setTally({ red: 0, amber: 0, draw: 0 })
                reset()
              }}
              dot="bg-red"
            />
          </section>
          <MindPanel title={names[0]} dot="bg-red" info={infos[0]} thinking={active && mover === 0 && !over} budgetMs={timeMs} mover={0} emptyText="Aún no ha jugado." />
        </Reveal>

        <Reveal as="section" className="order-1 min-w-0 tablet:col-span-2 lg:order-2 short:col-start-1 short:row-span-3 short:row-start-1" aria-label="Partida entre motores">
          <div className="mx-auto w-full [--chrome:330px] sm:[--chrome:430px] lg:[--chrome:330px] short:[--chrome:190px]" style={{ maxWidth: BOARD_FIT }}>
            {/*
              marcador: nombre, puntaje, nombre en una fila. Si el tablero es angosto (menos de 20rem, p. ej. un teléfono
              acostado) los nombres no caben junto al puntaje: van en una fila y el puntaje debajo, sin recortar nombres.
            */}
            <div className="@container mb-3 short:mb-1.5">
              <div
                className="grid grid-cols-2 items-center gap-x-3 gap-y-1 @[20rem]:grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)]"
                aria-label={`Marcador: ${names[0]} ${tally.red}, tablas ${tally.draw}, ${names[1]} ${tally.amber}`}
              >
                <span className="flex min-w-0 items-center gap-2 text-sm">
                  <span className="size-4 shrink-0 rounded-full bg-red" />
                  <span className="leading-tight font-medium text-balance">{names[0]}</span>
                </span>
                <span className="tabular order-3 col-span-2 flex items-baseline justify-self-center gap-2.5 font-display text-2xl font-semibold @[20rem]:order-none @[20rem]:col-span-1">
                  <Score value={tally.red} className="text-red" />
                  <span title="Tablas">
                    <Score value={tally.draw} className="text-base text-mist" />
                  </span>
                  <Score value={tally.amber} className="text-amber" />
                </span>
                <span className="flex min-w-0 items-center justify-end gap-2 text-right text-sm">
                  <span className="leading-tight font-medium text-balance">{names[1]}</span>
                  <span className="size-4 shrink-0 rounded-full bg-amber" />
                </span>
              </div>
            </div>

            <EvalStrip columns={current?.columns ?? null} best={current?.bestMove} />
            <div className="mt-1">
              <Board grid={game.grid} heights={game.heights} lastMove={lastMove} line={game.line} interactive={null} epoch={epoch} />
            </div>
            <p className="mt-3 text-center font-display text-base short:mt-1.5 short:text-sm" role="status">
              {status} <span className="font-sans text-sm text-mist">{played > 0 ? `${played} ${played === 1 ? 'partida jugada' : 'partidas jugadas'}.` : ''}</span>
            </p>

            <AnimatePresence>
              {engineError && (
                <motion.p
                  key="error"
                  role="alert"
                  className="mt-3 rounded-[14px] bg-loss/10 px-4 py-3 text-center text-sm text-loss ring-1 ring-loss/25"
                  initial={reduce ? { opacity: 0 } : { opacity: 0, y: -motionTokens.distance.sm }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, transition: { duration: motionTokens.duration.fast } }}
                  transition={reduce ? { duration: motionTokens.duration.fast } : springs.gentle}
                >
                  {engineError} Pulsa Seguir para reintentar.
                </motion.p>
              )}
            </AnimatePresence>
            <div className="mt-4 flex flex-wrap items-center justify-center gap-2 short:mt-2">
              {over ? (
                <Button variant="primary" onClick={() => reset(true)} icon={<IconRestart className="size-4" />}>
                  Otra partida
                </Button>
              ) : (
                <Button
                  variant="primary"
                  onClick={() => {
                    setEngineError(null)
                    setRunning((r) => !r)
                  }}
                  icon={running ? <IconPause className="size-4" /> : <IconPlay className="size-4" />}
                  className="min-w-32"
                >
                  {running ? 'Pausar' : moves.length > (randomStart ? 2 : 0) ? 'Seguir' : 'Empezar'}
                </Button>
              )}
              <Button onClick={() => setStepOnce(true)} disabled={running || over || stepOnce} icon={<IconStep className="size-4" />}>
                Una jugada
              </Button>
              <Button onClick={swap} icon={<IconSwap className="size-4" />}>
                Invertir colores
              </Button>
            </div>
          </div>
        </Reveal>

        <Reveal className="order-3 min-w-0 space-y-4 short:col-start-2">
          <section className="surface p-5" aria-label="Motor ámbar">
            <EnginePicker
              label="Ámbar"
              value={amber}
              onChange={(id) => {
                setAmber(id)
                setTally({ red: 0, amber: 0, draw: 0 })
                reset()
              }}
              dot="bg-amber"
            />
          </section>
          <MindPanel title={names[1]} dot="bg-amber" info={infos[1]} thinking={active && mover === 1 && !over} budgetMs={timeMs} mover={1} emptyText="Aún no ha jugado." />
          <section className="surface space-y-5 p-5" aria-label="Ajustes de la arena">
            <Segmented
              label="Tiempo por jugada"
              value={timeMs}
              onChange={setTimeMs}
              options={[
                { value: 150, label: '0,15 s' },
                { value: 400, label: '0,4 s' },
                { value: 1500, label: '1,5 s' },
              ]}
            />
            <Toggle label="Apertura al azar" hint="Las dos primeras jugadas" checked={randomStart} onChange={setRandomStart} />
            <Toggle label="Partidas seguidas" hint="Al terminar, empieza otra" checked={series} onChange={setSeries} />
          </section>
        </Reveal>
      </Stagger>
    </>
  )
}
