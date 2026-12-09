import { motion, useReducedMotion } from 'motion/react'
import { useEffect, useState } from 'react'
import { HEIGHT, WIDTH } from '../engine/bitboard'
import type { Grid } from './game'
import { BOARD_PAD, BOARD_PAD_PCT, CELL } from './layout'

const S = CELL
const PAD = BOARD_PAD
const HOLE = 41
const DISC = 39
const TOP = 96 // zona para la ficha "fantasma" encima del tablero

const cx = (c: number) => c * S + S / 2
const cy = (r: number) => (HEIGHT - 1 - r) * S + S / 2

function Disc({ player, r, c, last, win, animate }: { player: number; r: number; c: number; last: boolean; win: boolean; animate: boolean }) {
  const reduce = useReducedMotion()
  const dist = cy(r) + TOP - 20
  const fill = player === 1 ? 'url(#disc-red)' : 'url(#disc-amber)'
  return (
    <motion.g
      initial={animate && !reduce ? { y: -dist } : false}
      animate={{ y: [null, 0, -Math.min(18, dist * 0.04), 0] }}
      transition={{ duration: 0.26 + Math.sqrt(dist) * 0.012, times: [0, 0.68, 0.84, 1], ease: ['easeIn', 'easeOut', 'easeIn'] }}
    >
      <circle cx={cx(c)} cy={cy(r)} r={DISC} fill={fill} />
      <circle cx={cx(c)} cy={cy(r)} r={DISC - 9} fill="none" stroke={player === 1 ? '#c0302a' : '#d49516'} strokeWidth={3} opacity={0.55} />
      {last && !win && <circle cx={cx(c)} cy={cy(r)} r={6} fill="#0e1430" opacity={0.55} />}
    </motion.g>
  )
}

export interface BoardProps {
  grid: Grid
  lastMove: [number, number] | null
  line: [number, number][] | null
  /** Jugador (1 o 2) cuya ficha se previsualiza al pasar el mouse; null = sin interacción. */
  interactive: 1 | 2 | null
  onPlay?: (col: number) => void
  heights: number[]
}

export function Board({ grid, lastMove, line, interactive, onPlay, heights }: BoardProps) {
  const [hover, setHover] = useState<number | null>(null)
  const reduce = useReducedMotion()

  // teclas 1-7 para jugar
  useEffect(() => {
    if (!interactive || !onPlay) return
    const onKey = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLSelectElement) return
      const n = Number(e.key)
      if (n >= 1 && n <= WIDTH && heights[n - 1] < HEIGHT) onPlay(n - 1)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [interactive, onPlay, heights])

  const winSet = new Set(line?.map(([r, c]) => `${r}-${c}`))
  const sortedLine = line?.slice().sort((a, b) => a[1] - b[1] || a[0] - b[0])
  const W = WIDTH * S + PAD * 2
  const H = HEIGHT * S + PAD * 2

  return (
    <div className="relative w-full select-none">
      <svg viewBox={`${-PAD} ${-PAD - TOP} ${W} ${H + TOP}`} className="block w-full" role="img" aria-label="Tablero de Conecta 4">
        <defs>
          <radialGradient id="disc-red" cx="38%" cy="32%" r="75%">
            <stop offset="0%" stopColor="#ff8a7a" />
            <stop offset="45%" stopColor="#f2493d" />
            <stop offset="100%" stopColor="#b8261d" />
          </radialGradient>
          <radialGradient id="disc-amber" cx="38%" cy="32%" r="75%">
            <stop offset="0%" stopColor="#ffe08a" />
            <stop offset="45%" stopColor="#f7b928" />
            <stop offset="100%" stopColor="#c98a0c" />
          </radialGradient>
          <linearGradient id="board-face" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#2a3db0" />
            <stop offset="100%" stopColor="#1a2780" />
          </linearGradient>
          <mask id="holes">
            <rect x={-PAD} y={-PAD} width={W} height={H} rx={22} fill="white" />
            {Array.from({ length: WIDTH * HEIGHT }, (_, i) => (
              <circle key={i} cx={cx(i % WIDTH)} cy={cy(Math.floor(i / WIDTH))} r={HOLE} fill="black" />
            ))}
          </mask>
          <clipPath id="board-clip">
            <rect x={-PAD} y={-PAD - TOP} width={W} height={H + TOP} />
          </clipPath>
        </defs>

        {/* fondo de los agujeros */}
        <rect x={-PAD} y={-PAD} width={W} height={H} rx={22} fill="#0b1029" />

        {/* columna resaltada */}
        {interactive && hover !== null && heights[hover] < HEIGHT && (
          <rect x={hover * S + 4} y={0} width={S - 8} height={HEIGHT * S} rx={40} fill="#ffffff" opacity={0.05} />
        )}

        {/* fichas (detrás del panel) */}
        <g clipPath="url(#board-clip)">
          {grid.flatMap((row, r) =>
            row.map((p, c) =>
              p ? (
                <Disc
                  key={`${r}-${c}`}
                  player={p}
                  r={r}
                  c={c}
                  last={lastMove?.[0] === r && lastMove?.[1] === c}
                  win={winSet.has(`${r}-${c}`)}
                  animate={lastMove?.[0] === r && lastMove?.[1] === c}
                />
              ) : null,
            ),
          )}
        </g>

        {/* panel del tablero con agujeros */}
        <rect x={-PAD} y={-PAD} width={W} height={H} rx={22} fill="url(#board-face)" mask="url(#holes)" />
        {Array.from({ length: WIDTH * HEIGHT }, (_, i) => (
          <circle key={i} cx={cx(i % WIDTH)} cy={cy(Math.floor(i / WIDTH))} r={HOLE} fill="none" stroke="#0e1430" strokeOpacity={0.45} strokeWidth={3} />
        ))}

        {/* ficha fantasma */}
        {interactive && hover !== null && heights[hover] < HEIGHT && (
          <circle cx={cx(hover)} cy={-TOP / 2 - 4} r={DISC} fill={interactive === 1 ? 'url(#disc-red)' : 'url(#disc-amber)'} opacity={0.9} />
        )}

        {/* línea ganadora */}
        {sortedLine && (
          <motion.g initial={reduce ? false : { opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 0.45, duration: 0.3 }}>
            {sortedLine.map(([r, c]) => (
              <circle key={`${r}-${c}`} cx={cx(c)} cy={cy(r)} r={DISC + 1} fill="none" stroke="#eef0fa" strokeWidth={6} />
            ))}
            <motion.line
              x1={cx(sortedLine[0][1])}
              y1={cy(sortedLine[0][0])}
              x2={cx(sortedLine[sortedLine.length - 1][1])}
              y2={cy(sortedLine[sortedLine.length - 1][0])}
              stroke="#eef0fa"
              strokeWidth={10}
              strokeLinecap="round"
              initial={reduce ? false : { pathLength: 0 }}
              animate={{ pathLength: 1 }}
              transition={{ delay: 0.6, duration: 0.45, ease: 'easeOut' }}
            />
          </motion.g>
        )}
      </svg>

      {/* columnas interactivas (accesibles con teclado) */}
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
              className="h-full w-full bg-transparent disabled:cursor-default focus-visible:outline-none focus-visible:bg-white/5 rounded-[40px]"
            />
          )
        })}
      </div>
    </div>
  )
}
