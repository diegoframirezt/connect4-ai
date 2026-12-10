import { AnimatePresence, motion, useAnimate, useReducedMotion, type Variants } from 'motion/react'
import { useEffect, useRef, useState } from 'react'
import { HEIGHT, WIDTH } from '../engine/bitboard'
import type { Grid } from './game'
import { BOARD_PAD, BOARD_PAD_PCT, BOARD_TOP, CELL, COARSE } from './layout'
import { discPhysics, fallTime, motionTokens, springs, winSequence } from './motion'

const S = CELL
const PAD = BOARD_PAD
const TOP = BOARD_TOP
const HOLE = 40
const DISC = 38.5
const R = 26 // radio de las esquinas del tablero

const cx = (c: number) => c * S + S / 2
const cy = (r: number) => (HEIGHT - 1 - r) * S + S / 2
/** Recorrido de una ficha desde la ranura de arriba hasta su fila. Sin ranura visible (táctil), entra desde detrás del borde superior. */
const dropDistance = (r: number) => cy(r) + (TOP ? TOP - 10 : DISC + 12)

export type Tone = 'win' | 'draw' | 'loss'
const TONE_FILL: Record<Tone, string> = { win: '#45e0a8', draw: '#a3abd6', loss: '#ff6b8b' }

/** Por qué sale una ficha: deshacer o revisar hacia atrás la levanta; una partida nueva vacía el tablero por abajo. */
type ExitCause = { epoch: number; reduce: boolean }

function discVariants(r: number, c: number, epoch: number, delay: number): Variants {
  const dist = dropDistance(r)
  const tFall = fallTime(dist)
  const tBounce = tFall * discPhysics.bounceTime
  const total = tFall + tBounce
  const hop = Math.min(discPhysics.maxBounce, dist * discPhysics.bounce)
  return {
    above: { y: -dist, opacity: 1 },
    settled: {
      y: [-dist, 0, -hop, 0],
      opacity: 1,
      transition: {
        y: { duration: total, delay, times: [0, tFall / total, (tFall + tBounce / 2) / total, 1], ease: [motionTokens.easing.fall, 'easeOut', 'easeIn'] },
      },
    },
    still: { y: 0, opacity: 1 },
    gone: ({ epoch: now, reduce }: ExitCause) => {
      if (reduce) return { opacity: 0, transition: { duration: motionTokens.duration.fast } }
      if (now !== epoch) {
        // la palanca: todo cae por la parte de abajo, columna por columna
        const out = (r + 1) * S + PAD + DISC * 2
        return { y: out, transition: { duration: fallTime(out), ease: motionTokens.easing.fall, delay: c * motionTokens.stagger.tight } }
      }
      return { y: -dist, opacity: 0, transition: { duration: motionTokens.duration.normal, ease: motionTokens.easing.sharp } }
    },
  }
}

interface DiscProps {
  player: number
  r: number
  c: number
  epoch: number
  delay: number
  last: boolean
  dim: boolean
  /** posición en la línea ganadora, o -1 */
  winIndex: number
}

function Disc({ player, r, c, epoch, delay, last, dim, winIndex }: DiscProps) {
  const reduce = useReducedMotion()
  const red = player === 1
  const variants = discVariants(r, c, epoch, delay)
  const pulse =
    winIndex >= 0 && !reduce
      ? {
          scale: [1, motionTokens.scale.pop, 1],
          transition: { scale: { duration: motionTokens.duration.slow, ease: motionTokens.easing.smooth, delay: winSequence.pulse + winIndex * motionTokens.stagger.normal } },
        }
      : {}
  return (
    <motion.g variants={variants} initial={reduce ? 'still' : 'above'} animate={reduce ? 'still' : 'settled'} exit="gone">
      <motion.g
        style={{ transformBox: 'fill-box', transformOrigin: 'center' }}
        initial={false}
        animate={{ opacity: dim ? 0.38 : 1, ...pulse }}
        transition={{ opacity: { duration: motionTokens.duration.slow, delay: dim ? winSequence.pulse : 0 } }}
      >
        <circle cx={cx(c)} cy={cy(r)} r={DISC} fill={red ? 'url(#disc-red)' : 'url(#disc-amber)'} />
        <circle cx={cx(c)} cy={cy(r)} r={DISC - 8.5} fill="none" stroke={red ? '#b72a20' : '#c98a0c'} strokeWidth={3} opacity={0.5} />
        <circle cx={cx(c)} cy={cy(r)} r={DISC - 10} fill="none" stroke="#fff" strokeWidth={1.5} opacity={0.18} strokeDasharray="0 4 60 200" />
        <AnimatePresence>
          {last && (
            <motion.circle
              key="last"
              cx={cx(c)}
              cy={cy(r)}
              r={5.5}
              fill="#0c1130"
              initial={{ opacity: 0 }}
              animate={{ opacity: 0.5 }}
              exit={{ opacity: 0 }}
              transition={{ duration: motionTokens.duration.fast }}
            />
          )}
        </AnimatePresence>
      </motion.g>
    </motion.g>
  )
}

export interface BoardProps {
  grid: Grid
  heights: number[]
  lastMove: [number, number] | null
  line: [number, number][] | null
  /** Jugador (1 o 2) cuya ficha se previsualiza; null = sin interacción. */
  interactive: 1 | 2 | null
  onPlay?: (col: number) => void
  /** Tinte por columna: la evaluación proyectada dentro de los agujeros vacíos. */
  tint?: (Tone | null)[] | null
  /** Celda resaltada (revisión de la partida). */
  mark?: { r: number; c: number; tone: Tone } | null
  /** Número de partida: cuando cambia, las fichas viejas se vacían por abajo. */
  epoch?: number
}

export function Board({ grid, heights, lastMove, line, interactive, onPlay, tint, mark, epoch = 0 }: BoardProps) {
  const [hover, setHover] = useState<number | null>(null)
  const reduce = useReducedMotion()
  const [scope, animate] = useAnimate<HTMLDivElement>()

  // teclas 1-7 para jugar
  useEffect(() => {
    if (!interactive || !onPlay) return
    const onKey = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLSelectElement || e.metaKey || e.ctrlKey || e.altKey) return
      const n = Number(e.key)
      if (n >= 1 && n <= WIDTH && heights[n - 1] < HEIGHT) onPlay(n - 1)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [interactive, onPlay, heights])

  const discs = grid.flatMap((row, r) => row.flatMap((p, c) => (p ? [{ p, r, c, key: `${epoch}-${r}-${c}` }] : [])))

  // Si llegan varias fichas a la vez (apertura al azar, saltar en la revisión), caen una tras otra desde abajo.
  const sig = discs.map((d) => d.key).join('|')
  const [arrivals, setArrivals] = useState(() => ({ sig, keys: new Set(discs.map((d) => d.key)), delays: new Map<string, number>() }))
  if (arrivals.sig !== sig) {
    const fresh = discs.filter((d) => !arrivals.keys.has(d.key)).sort((a, b) => a.r - b.r || a.c - b.c)
    setArrivals({
      sig,
      keys: new Set(discs.map((d) => d.key)),
      delays: new Map(fresh.length > 1 ? fresh.map((d, i) => [d.key, i * motionTokens.stagger.normal] as const) : []),
    })
  }

  // el tablero acusa el golpe cuando la ficha llega abajo
  const count = useRef(discs.length)
  const landRow = lastMove?.[0] ?? -1
  useEffect(() => {
    const added = discs.length > count.current
    count.current = discs.length
    if (!added || landRow < 0 || reduce || !scope.current) return
    const controls = animate(scope.current, { y: [0, 2, 0] }, { duration: motionTokens.duration.fast, ease: motionTokens.easing.smooth, delay: fallTime(dropDistance(landRow)) })
    return () => controls.stop()
  }, [discs.length, landRow, reduce, animate, scope])

  const winOrder = line
    ? new Map(
        line
          .slice()
          .sort((a, b) => a[1] - b[1] || a[0] - b[0])
          .map(([r, c], i) => [`${r}-${c}`, i]),
      )
    : null
  const sortedLine = line?.slice().sort((a, b) => a[1] - b[1] || a[0] - b[0])
  const W = WIDTH * S + PAD * 2
  const H = HEIGHT * S + PAD * 2
  const canHover = !COARSE && !!interactive && hover !== null && heights[hover] < HEIGHT
  const exitCause: ExitCause = { epoch, reduce: !!reduce }

  return (
    <div ref={scope} className="relative w-full select-none">
      <svg viewBox={`${-PAD} ${-PAD - TOP} ${W} ${H + TOP}`} className="block w-full overflow-visible" role="img" aria-label="Tablero de Conecta 4">
        <defs>
          <radialGradient id="disc-red" cx="36%" cy="30%" r="78%">
            <stop offset="0%" stopColor="#ff9a8c" />
            <stop offset="42%" stopColor="#f2493d" />
            <stop offset="100%" stopColor="#a8221a" />
          </radialGradient>
          <radialGradient id="disc-amber" cx="36%" cy="30%" r="78%">
            <stop offset="0%" stopColor="#ffe7a1" />
            <stop offset="42%" stopColor="#f7b928" />
            <stop offset="100%" stopColor="#b97c08" />
          </radialGradient>
          <linearGradient id="board-face" x1="0" y1="0" x2="0.35" y2="1">
            <stop offset="0%" stopColor="#3550e0" />
            <stop offset="55%" stopColor="#2238bb" />
            <stop offset="100%" stopColor="#18288f" />
          </linearGradient>
          <radialGradient id="hole" cx="50%" cy="30%" r="70%">
            <stop offset="0%" stopColor="#0a0f2c" />
            <stop offset="100%" stopColor="#141c48" />
          </radialGradient>
          <linearGradient id="hole-rim" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#060a2a" stopOpacity="0.85" />
            <stop offset="100%" stopColor="#7d93ff" stopOpacity="0.55" />
          </linearGradient>
          <linearGradient id="edge" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#8fa2ff" stopOpacity="0.7" />
            <stop offset="40%" stopColor="#8fa2ff" stopOpacity="0" />
          </linearGradient>
          <mask id="holes">
            <rect x={-PAD} y={-PAD} width={W} height={H} rx={R} fill="white" />
            {Array.from({ length: WIDTH * HEIGHT }, (_, i) => (
              <circle key={i} cx={cx(i % WIDTH)} cy={cy(Math.floor(i / WIDTH))} r={HOLE} fill="black" />
            ))}
          </mask>
          <clipPath id="board-clip">
            <rect x={-PAD} y={-PAD - TOP} width={W} height={H + TOP} />
          </clipPath>
        </defs>

        {/* fondo de los agujeros */}
        {Array.from({ length: WIDTH * HEIGHT }, (_, i) => (
          <circle key={i} cx={cx(i % WIDTH)} cy={cy(Math.floor(i / WIDTH))} r={HOLE + 1} fill="url(#hole)" />
        ))}

        {/* evaluación proyectada en cada columna */}
        <AnimatePresence>
          {tint?.map((t, c) =>
            t ? (
              <motion.rect
                key={c}
                x={c * S}
                y={0}
                width={S}
                height={HEIGHT * S}
                initial={{ opacity: 0, fill: TONE_FILL[t] }}
                animate={{ opacity: 0.2, fill: TONE_FILL[t] }}
                exit={{ opacity: 0 }}
                transition={{ duration: motionTokens.duration.normal, ease: motionTokens.easing.smooth }}
              />
            ) : null,
          )}
        </AnimatePresence>

        {/* columna bajo el cursor: se desliza de una a otra */}
        <AnimatePresence>
          {canHover && (
            <motion.rect
              key="hover-col"
              x={6}
              y={0}
              width={S - 12}
              height={HEIGHT * S}
              rx={44}
              fill="#fff"
              initial={{ opacity: 0, x: hover * S }}
              animate={{ opacity: 0.06, x: hover * S }}
              exit={{ opacity: 0 }}
              transition={{ x: reduce ? { duration: 0 } : springs.snappy, opacity: { duration: motionTokens.duration.fast } }}
            />
          )}
        </AnimatePresence>

        {/* fichas, detrás del panel */}
        <g clipPath="url(#board-clip)">
          <AnimatePresence initial={false} custom={exitCause}>
            {discs.map((d) => (
              <Disc
                key={d.key}
                player={d.p}
                r={d.r}
                c={d.c}
                epoch={epoch}
                delay={arrivals.delays.get(d.key) ?? 0}
                last={lastMove?.[0] === d.r && lastMove?.[1] === d.c && !winOrder}
                dim={!!winOrder && !winOrder.has(`${d.r}-${d.c}`)}
                winIndex={winOrder?.get(`${d.r}-${d.c}`) ?? -1}
              />
            ))}
          </AnimatePresence>
        </g>

        {/* panel del tablero */}
        <rect x={-PAD} y={-PAD} width={W} height={H} rx={R} fill="url(#board-face)" mask="url(#holes)" />
        <rect x={-PAD + 1} y={-PAD + 1} width={W - 2} height={H - 2} rx={R - 1} fill="none" stroke="url(#edge)" strokeWidth={2} />
        {Array.from({ length: WIDTH * HEIGHT }, (_, i) => (
          <circle key={i} cx={cx(i % WIDTH)} cy={cy(Math.floor(i / WIDTH))} r={HOLE} fill="none" stroke="url(#hole-rim)" strokeWidth={2.5} />
        ))}

        {/* ficha fantasma: sigue al cursor de columna en columna */}
        <AnimatePresence>
          {canHover && (
            <motion.circle
              key="ghost"
              cx={cx(0)}
              cy={-TOP / 2 - 2}
              r={DISC}
              fill={interactive === 1 ? 'url(#disc-red)' : 'url(#disc-amber)'}
              initial={{ opacity: 0, x: hover * S, y: reduce ? 0 : -motionTokens.distance.sm }}
              animate={{ opacity: 0.92, x: hover * S, y: 0 }}
              exit={{ opacity: 0, transition: { duration: motionTokens.duration.instant } }}
              transition={{ x: reduce ? { duration: 0 } : springs.snappy, default: { duration: motionTokens.duration.fast } }}
            />
          )}
        </AnimatePresence>

        {/* celda marcada en la revisión */}
        <AnimatePresence>
          {mark && (
            <motion.circle
              key={`${mark.r}-${mark.c}`}
              cx={cx(mark.c)}
              cy={cy(mark.r)}
              r={DISC + 4}
              fill="none"
              stroke={TONE_FILL[mark.tone]}
              strokeWidth={6}
              style={{ transformBox: 'fill-box', transformOrigin: 'center' }}
              initial={reduce ? { opacity: 0 } : { opacity: 0, scale: 1.25 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, transition: { duration: motionTokens.duration.instant } }}
              transition={reduce ? { duration: motionTokens.duration.fast } : springs.gentle}
            />
          )}
        </AnimatePresence>

        {/* línea ganadora: llega después de que laten las fichas */}
        <AnimatePresence>
          {sortedLine && (
            <motion.g
              key="line"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0, transition: { duration: motionTokens.duration.fast } }}
              transition={{ delay: reduce ? 0 : winSequence.line, duration: motionTokens.duration.fast }}
            >
              {sortedLine.map(([r, c]) => (
                <circle key={`${r}-${c}`} cx={cx(c)} cy={cy(r)} r={DISC + 1} fill="none" stroke="#eef0fa" strokeWidth={5} />
              ))}
              <motion.line
                x1={cx(sortedLine[0][1])}
                y1={cy(sortedLine[0][0])}
                x2={cx(sortedLine[sortedLine.length - 1][1])}
                y2={cy(sortedLine[sortedLine.length - 1][0])}
                stroke="#eef0fa"
                strokeWidth={9}
                strokeLinecap="round"
                initial={reduce ? false : { pathLength: 0 }}
                animate={{ pathLength: 1 }}
                transition={{ delay: winSequence.line, duration: motionTokens.duration.normal, ease: motionTokens.easing.smooth }}
              />
            </motion.g>
          )}
        </AnimatePresence>
      </svg>

      {/* columnas interactivas, accesibles con teclado */}
      <div className="absolute inset-0 grid grid-cols-7" style={{ paddingInline: `${BOARD_PAD_PCT}%` }} onMouseLeave={() => setHover(null)}>
        {Array.from({ length: WIDTH }, (_, c) => {
          const full = heights[c] >= HEIGHT
          return (
            <button
              key={c}
              type="button"
              aria-label={`Jugar en la columna ${c + 1}`}
              disabled={!interactive || full}
              onMouseEnter={() => setHover(c)}
              onFocus={() => setHover(c)}
              onBlur={() => setHover(null)}
              onClick={() => interactive && !full && onPlay?.(c)}
              className="h-full w-full rounded-[44px] bg-transparent focus-visible:bg-white/5 focus-visible:outline-none enabled:cursor-pointer disabled:cursor-default"
            />
          )
        })}
      </div>
    </div>
  )
}
