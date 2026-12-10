import { AnimatePresence, motion, useReducedMotion } from 'motion/react'
import { useId } from 'react'
import type { ColumnEval } from '../engine/types'
import { evalLabel, evalTone } from './engines'
import { BOARD_PAD_PCT } from './layout'
import { motionTokens, springs } from './motion'

const TONE_BG = { win: 'from-win/90 to-win/40', draw: 'from-draw/80 to-draw/30', loss: 'from-loss/85 to-loss/35' }
const TONE_TEXT = { win: 'text-win', draw: 'text-draw', loss: 'text-loss' }

/**
 * Siete barras alineadas con las columnas del tablero: lo que el motor piensa de cada jugada.
 * Sin datos, muestra el número de cada columna (las teclas 1 a 7).
 */
export function EvalStrip({ columns, best, dim }: { columns: (ColumnEval | null)[] | null; best?: number; dim?: boolean }) {
  const id = useId()
  const reduce = useReducedMotion()
  const fade = { duration: motionTokens.duration.fast }
  return (
    <motion.div
      className="grid grid-cols-7"
      style={{ paddingInline: `${BOARD_PAD_PCT}%` }}
      aria-hidden="true"
      initial={false}
      animate={{ opacity: dim ? 0.4 : 1 }}
      transition={{ duration: motionTokens.duration.normal }}
    >
      {Array.from({ length: 7 }, (_, c) => {
        const ev = columns?.[c] ?? null
        const t = ev ? evalTone(ev) : 'draw'
        const h = ev && ev.value !== null ? Math.max(0.06, (ev.value + 1) / 2) : 0
        const isBest = best === c && !!ev
        const label = ev ? evalLabel(ev) : String(c + 1)
        return (
          <div key={c} className="flex flex-col items-center gap-1.5 px-[16%]">
            <div className="relative h-12 w-full rounded-[7px] bg-white/[0.035] ring-1 ring-white/[0.04] ring-inset sm:h-16 short:h-8">
              <div className="absolute inset-0 overflow-hidden rounded-[7px]">
                <AnimatePresence>
                  {ev && (
                    <motion.div
                      key="bar"
                      className={`absolute inset-0 origin-bottom bg-gradient-to-b ${TONE_BG[t]}`}
                      initial={{ scaleY: 0, opacity: isBest ? 1 : 0.55 }}
                      animate={{ scaleY: h, opacity: isBest ? 1 : 0.55 }}
                      exit={{ scaleY: 0, opacity: 0 }}
                      transition={reduce ? fade : { scaleY: springs.bar, opacity: fade }}
                    />
                  )}
                </AnimatePresence>
                {ev?.share !== undefined && (
                  <motion.div
                    className="absolute inset-x-0 top-0 h-[3px] origin-left bg-paper/70"
                    initial={false}
                    animate={{ scaleX: Math.min(1, ev.share) }}
                    transition={reduce ? fade : springs.bar}
                    title="Fracción de simulaciones"
                  />
                )}
              </div>
              {/* la mejor jugada: el anillo se desliza a la columna nueva */}
              {isBest && (
                <motion.span layoutId={`best-${id}`} className="absolute -inset-[3px] rounded-[9px] ring-2 ring-paper/75" transition={reduce ? { duration: 0 } : springs.snappy} />
              )}
            </div>
            <span className="relative grid min-h-[2.5em] w-full short:min-h-[1.4em] place-items-start justify-center text-[10px] leading-tight sm:text-xs">
              <AnimatePresence mode="popLayout" initial={false}>
                <motion.span
                  // las cifras (porcentajes de MCTS, puntajes de Minimax) cambian varias veces por segundo: se actualizan en su sitio
                  key={ev && /^[-+\d]/.test(label) ? `${t}-num` : `${t}-${label}`}
                  className={`tabular text-center text-[10px] leading-tight text-balance sm:text-xs ${ev ? TONE_TEXT[t] : 'text-mist'} ${isBest ? 'font-semibold' : ''}`}
                  initial={{ opacity: 0, y: reduce ? 0 : motionTokens.distance.xs }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: reduce ? 0 : -motionTokens.distance.xs }}
                  transition={fade}
                >
                  {label}
                </motion.span>
              </AnimatePresence>
            </span>
          </div>
        )
      })}
    </motion.div>
  )
}
