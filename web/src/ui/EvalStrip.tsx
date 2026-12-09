import { motion } from 'motion/react'
import type { ColumnEval } from '../engine/types'
import { evalLabel, evalTone } from './engines'
import { BOARD_PAD_PCT } from './layout'
import { springs } from './motion'

const TONE_BG = { win: 'from-win/90 to-win/40', draw: 'from-draw/80 to-draw/30', loss: 'from-loss/85 to-loss/35' }
const TONE_TEXT = { win: 'text-win', draw: 'text-draw', loss: 'text-loss' }

/**
 * Siete barras alineadas con las columnas del tablero: lo que el motor piensa de cada jugada.
 * Sin datos, muestra el número de cada columna (las teclas 1 a 7).
 */
export function EvalStrip({ columns, best, dim }: { columns: (ColumnEval | null)[] | null; best?: number; dim?: boolean }) {
  return (
    <div className={`grid grid-cols-7 transition-opacity duration-300 ${dim ? 'opacity-40' : ''}`} style={{ paddingInline: `${BOARD_PAD_PCT}%` }} aria-hidden="true">
      {Array.from({ length: 7 }, (_, c) => {
        const ev = columns?.[c] ?? null
        const t = ev ? evalTone(ev) : 'draw'
        const h = ev && ev.value !== null ? Math.max(0.06, (ev.value + 1) / 2) : 0
        const isBest = best === c && !!ev
        return (
          <div key={c} className="flex flex-col items-center gap-1.5 px-[16%]">
            <div className="relative h-12 w-full overflow-hidden rounded-[7px] bg-white/[0.035] ring-1 ring-white/[0.04] ring-inset sm:h-16">
              {ev && (
                <motion.div
                  className={`absolute inset-x-0 bottom-0 origin-bottom rounded-[7px] bg-gradient-to-b ${TONE_BG[t]} ${isBest ? '' : 'opacity-55'}`}
                  style={{ height: '100%' }}
                  initial={{ scaleY: 0 }}
                  animate={{ scaleY: h }}
                  transition={springs.bar}
                />
              )}
              {ev?.share !== undefined && (
                <div
                  className="absolute inset-x-0 top-0 h-[3px] origin-left bg-paper/70"
                  style={{ transform: `scaleX(${Math.min(1, ev.share)})` }}
                  title="Fracción de simulaciones"
                />
              )}
              {isBest && <span className="absolute inset-0 rounded-[7px] ring-2 ring-paper/70 ring-inset" />}
            </div>
            <span
              className={`tabular min-h-[2.5em] text-center text-[10px] leading-tight text-balance sm:text-xs ${ev ? TONE_TEXT[t] : 'text-haze'} ${isBest ? 'font-semibold' : ''}`}
            >
              {ev ? evalLabel(ev) : c + 1}
            </span>
          </div>
        )
      })}
    </div>
  )
}
