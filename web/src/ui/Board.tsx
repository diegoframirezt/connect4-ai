import { motion, useReducedMotion } from 'motion/react'
import { useEffect, useState } from 'react'
import { HEIGHT, WIDTH } from '../engine/bitboard'
import type { Grid } from './game'
import { BOARD_PAD, BOARD_PAD_PCT, BOARD_TOP, CELL } from './layout'
import { motionTokens } from './motion'

const S = CELL
const PAD = BOARD_PAD
const TOP = BOARD_TOP
const HOLE = 40
const DISC = 38.5
const R = 26 // radio de las esquinas del tablero

const cx = (c: number) => c * S + S / 2
const cy = (r: number) => (HEIGHT - 1 - r) * S + S / 2

export type Tone = 'win' | 'draw' | 'loss'
const TONE_FILL: Record<Tone, string> = { win: '#45e0a8', draw: '#a3abd6', loss: '#ff6b8b' }

function Disc({ player, r, c, last, dim, animate }: { player: number; r: number; c: number; last: boolean; dim: boolean; animate: boolean }) {
  const reduce = useReducedMotion()
  const dist = cy(r) + TOP - 10
  const red = player === 1
  return (
    <motion.g
      initial={animate && !reduce ? { y: -dist } : false}
      animate={{ y: [null, 0, -Math.min(16, dist * 0.035), 0], opacity: dim ? 0.38 : 1 }}
      transition={{
        y: { duration: 0.24 + Math.sqrt(dist) * 0.012, times: [0, 0.7, 0.85, 1], ease: ['easeIn', 'easeOut', 'easeIn'] },
        opacity: { duration: motionTokens.duration.slow, delay: dim ? 0.5 : 0 },
      }}
    >
      <circle cx={cx(c)} cy={cy(r)} r={DISC} fill={red ? 'url(#disc-red)' : 'url(#disc-amber)'} />
      <circle cx={cx(c)} cy={cy(r)} r={DISC - 8.5} fill="none" stroke={red ? '#b72a20' : '#c98a0c'} strokeWidth={3} opacity={0.5} />
      <circle cx={cx(c)} cy={cy(r)} r={DISC - 10} fill="none" stroke="#fff" strokeWidth={1.5} opacity={0.18} strokeDasharray="0 4 60 200" />
      {last && <circle cx={cx(c)} cy={cy(r)} r={5.5} fill="#0c1130" opacity={0.5} />}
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
}

export function Board({ grid, heights, lastMove, line, interactive, onPlay, tint, mark }: BoardProps) {
  const [hover, setHover] = useState<number | null>(null)
  const reduce = useReducedMotion()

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

  const winSet = line ? new Set(line.map(([r, c]) => `${r}-${c}`)) : null
  const sortedLine = line?.slice().sort((a, b) => a[1] - b[1] || a[0] - b[0])
  const W = WIDTH * S + PAD * 2
  const H = HEIGHT * S + PAD * 2
  const canHover = interactive && hover !== null && heights[hover] < HEIGHT

  return (
    <div className="relative w-full select-none">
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
        {tint?.map((t, c) =>
          t ? (
            <motion.rect
              key={c}
              x={c * S}
              y={0}
              width={S}
              height={HEIGHT * S}
              fill={TONE_FILL[t]}
              initial={false}
              animate={{ opacity: 0.2 }}
              transition={{ duration: motionTokens.duration.normal }}
            />
          ) : null,
        )}

        {/* columna bajo el cursor */}
        {canHover && <rect x={hover * S + 6} y={0} width={S - 12} height={HEIGHT * S} rx={44} fill="#fff" opacity={0.06} />}

        {/* fichas, detrás del panel */}
        <g clipPath="url(#board-clip)">
          {grid.flatMap((row, r) =>
            row.map((p, c) =>
              p ? (
                <Disc
                  key={`${r}-${c}`}
                  player={p}
                  r={r}
                  c={c}
                  last={lastMove?.[0] === r && lastMove?.[1] === c && !winSet}
                  dim={!!winSet && !winSet.has(`${r}-${c}`)}
                  animate={lastMove?.[0] === r && lastMove?.[1] === c}
                />
              ) : null,
            ),
          )}
        </g>

        {/* panel del tablero */}
        <rect x={-PAD} y={-PAD} width={W} height={H} rx={R} fill="url(#board-face)" mask="url(#holes)" />
        <rect x={-PAD + 1} y={-PAD + 1} width={W - 2} height={H - 2} rx={R - 1} fill="none" stroke="url(#edge)" strokeWidth={2} />
        {Array.from({ length: WIDTH * HEIGHT }, (_, i) => (
          <circle key={i} cx={cx(i % WIDTH)} cy={cy(Math.floor(i / WIDTH))} r={HOLE} fill="none" stroke="url(#hole-rim)" strokeWidth={2.5} />
        ))}

        {/* ficha fantasma */}
        {canHover && (
          <motion.circle
            key={hover}
            cx={cx(hover)}
            cy={-TOP / 2 - 2}
            r={DISC}
            fill={interactive === 1 ? 'url(#disc-red)' : 'url(#disc-amber)'}
            initial={reduce ? false : { opacity: 0, y: -8 }}
            animate={{ opacity: 0.92, y: 0 }}
            transition={{ duration: motionTokens.duration.fast }}
          />
        )}

        {/* celda marcada en la revisión */}
        {mark && (
          <motion.circle
            key={`${mark.r}-${mark.c}`}
            cx={cx(mark.c)}
            cy={cy(mark.r)}
            r={DISC + 4}
            fill="none"
            stroke={TONE_FILL[mark.tone]}
            strokeWidth={6}
            initial={reduce ? false : { opacity: 0, scale: 1.2 }}
            animate={{ opacity: 1, scale: 1 }}
            style={{ transformOrigin: `${cx(mark.c)}px ${cy(mark.r)}px` }}
            transition={{ duration: motionTokens.duration.normal }}
          />
        )}

        {/* línea ganadora */}
        {sortedLine && (
          <motion.g initial={reduce ? false : { opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 0.45, duration: 0.3 }}>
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
              transition={{ delay: 0.6, duration: 0.45, ease: 'easeOut' }}
            />
          </motion.g>
        )}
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
