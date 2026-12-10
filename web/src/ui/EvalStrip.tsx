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
    // @container: el tamaño de las etiquetas depende del ancho real de la franja (igual al del tablero), no de la pantalla
    <div className="@container">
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
          // sin datos, el número de la columna (las teclas 1 a 7); con datos de otras columnas, esta no se evaluó
          const label = ev ? evalLabel(ev) : columns?.some(Boolean) ? '—' : String(c + 1)
          return (
            <div key={c} className="flex min-w-0 flex-col items-center gap-1.5">
              <div className="relative h-12 w-[68%] rounded-[7px] bg-white/[0.035] ring-1 ring-white/[0.04] ring-inset sm:h-16 short:h-8">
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
                  <motion.span
                    layoutId={`best-${id}`}
                    className="absolute -inset-[3px] rounded-[9px] ring-2 ring-paper/75"
                    transition={reduce ? { duration: 0 } : springs.snappy}
                  />
                )}
              </div>
              {/*
              La etiqueta cambia varias veces por segundo mientras el motor piensa: se reemplaza en su sitio, solo el color transiciona.
              Ocupa la columna entera. Si la franja mide menos de 20rem, una palabra como «victoria» no cabe en su columna:
              ahí se ocultan las etiquetas y quedan las barras (el panel de la IA dice lo mismo en palabras).
            */}
              <span
                className={`tabular hidden min-h-[2.5em] w-full px-0.5 text-center text-[10px] leading-tight text-balance transition-colors duration-150 @[20rem]:block @[30rem]:text-xs short:min-h-[1.4em] ${ev ? TONE_TEXT[t] : 'text-mist'} ${isBest ? 'font-semibold' : ''}`}
              >
                {label}
              </span>
            </div>
          )
        })}
      </motion.div>
    </div>
  )
}
