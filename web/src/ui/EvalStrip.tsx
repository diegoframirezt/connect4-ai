import { motion } from 'motion/react'
import type { ColumnEval } from '../engine/types'
import { BOARD_PAD_PCT } from './layout'
import { TAG_LABEL, formatOutcome } from './engines'

const GOOD_TAGS = new Set(['win', 'block', 'fork', 'block-fork', 'safe'])

function tone(ev: ColumnEval): 'win' | 'draw' | 'loss' {
  if (ev.outcome) return ev.outcome.type
  if (ev.tag) return GOOD_TAGS.has(ev.tag) ? 'win' : 'loss'
  if (ev.value === null) return 'draw'
  return ev.value > 0.35 ? 'win' : ev.value < -0.35 ? 'loss' : 'draw'
}

const TONE_BG = { win: 'bg-win', draw: 'bg-draw', loss: 'bg-loss' }
const TONE_TEXT = { win: 'text-win', draw: 'text-draw', loss: 'text-loss' }

function label(ev: ColumnEval): string {
  const o = formatOutcome(ev.outcome, true)
  if (o) return o
  if (ev.tag) return TAG_LABEL[ev.tag]
  if (ev.value === null) return '—'
  if (ev.share !== undefined) return `${Math.round(((ev.value + 1) / 2) * 100)}%`
  if (ev.raw !== undefined) return ev.raw > 0 ? `+${ev.raw}` : String(ev.raw)
  return ev.value.toFixed(2)
}

export function EvalStrip({ columns, best, dim }: { columns: (ColumnEval | null)[]; best?: number; dim?: boolean }) {
  return (
    <div
      className={`grid grid-cols-7 gap-0 transition-opacity duration-300 ${dim ? 'opacity-45' : ''}`}
      style={{ paddingInline: `${BOARD_PAD_PCT}%` }}
      aria-hidden="true"
    >
      {columns.map((ev, c) => {
        const t = ev ? tone(ev) : 'draw'
        const h = ev && ev.value !== null ? Math.max(0.04, (ev.value + 1) / 2) : 0
        const isBest = best === c && !!ev
        return (
          <div key={c} className="flex flex-col items-center gap-1.5 px-[14%]">
            <div className="relative h-16 w-full overflow-hidden rounded-t-md rounded-b-sm bg-white/[0.04] sm:h-20">
              {ev && (
                <motion.div
                  className={`absolute inset-x-0 bottom-0 rounded-t-md ${TONE_BG[t]} ${isBest ? 'opacity-100' : 'opacity-60'}`}
                  initial={false}
                  animate={{ height: `${h * 100}%` }}
                  transition={{ type: 'spring', stiffness: 260, damping: 30 }}
                />
              )}
              {ev?.share !== undefined && (
                <div className="absolute inset-x-0 top-0 h-1 bg-paper/70" style={{ width: `${Math.min(100, ev.share * 100)}%` }} title="Fracción de simulaciones" />
              )}
            </div>
            <span
              className={`tabular text-center text-[10px] leading-tight sm:text-xs ${ev ? TONE_TEXT[t] : 'text-haze'} ${isBest ? 'font-semibold' : ''}`}
            >
              {ev ? label(ev) : ''}
            </span>
          </div>
        )
      })}
    </div>
  )
}
