import { AnimatePresence, motion, useReducedMotion } from 'motion/react'
import type { ThinkInfo } from '../engine/types'
import { AnimatedNumber } from './animated'
import { SOURCE_LABEL, dec, formatCount, formatOutcome } from './engines'
import { motionTokens, springs } from './motion'

/** Línea principal como fichas pequeñas que alternan color. Las que cambian entran con un impulso. */
export function PvDiscs({ pv, firstPlayer }: { pv: number[]; firstPlayer: number }) {
  const reduce = useReducedMotion()
  return (
    <ol className="flex flex-wrap gap-1" aria-label="Columnas de la línea esperada">
      <AnimatePresence mode="popLayout" initial={false}>
        {pv.map((c, i) => {
          const p = (firstPlayer + i) % 2
          return (
            <motion.li
              key={`${i}-${c}`}
              className={`tabular grid size-6 place-items-center rounded-full text-[11px] font-semibold shadow-[inset_0_-2px_0_rgb(0_0_0/0.18)] ${p === 0 ? 'bg-red text-white' : 'bg-amber text-ink'}`}
              initial={reduce ? { opacity: 0 } : { opacity: 0, scale: 0.5 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={reduce ? { opacity: 0 } : { opacity: 0, scale: 0.5 }}
              transition={reduce ? { duration: motionTokens.duration.fast } : springs.snappy}
            >
              {c + 1}
            </motion.li>
          )
        })}
      </AnimatePresence>
    </ol>
  )
}

function Metric({ label, value, format }: { label: string; value: number | null; format: (n: number) => string }) {
  return (
    <div className="min-w-0">
      <dt className="text-[13px] text-mist">{label}</dt>
      <dd className="tabular truncate font-display text-[17px] font-medium">{value === null ? '—' : <AnimatedNumber value={value} format={format} />}</dd>
    </div>
  )
}

/** Píldora de "pensando". Va dentro de un AnimatePresence: entra y sale con escala. */
export function Thinking() {
  const reduce = useReducedMotion()
  return (
    <motion.span
      className="flex items-center gap-2 rounded-full bg-amber/12 px-2.5 py-1 text-xs font-medium text-amber"
      initial={reduce ? { opacity: 0 } : { opacity: 0, scale: 0.85 }}
      animate={{ opacity: 1, scale: 1 }}
      exit={reduce ? { opacity: 0 } : { opacity: 0, scale: 0.85 }}
      transition={reduce ? { duration: motionTokens.duration.fast } : springs.snappy}
    >
      <span className="relative flex size-1.5">
        <span className="absolute inline-flex size-full animate-ping rounded-full bg-amber opacity-70 motion-reduce:hidden" />
        <span className="relative inline-flex size-1.5 rounded-full bg-amber" />
      </span>
      Pensando
    </motion.span>
  )
}

const jugadas = (n: number) => `${Math.round(n)} jugadas`
const seconds = (n: number) => `${dec(n, 2)} s`

const VERDICT_TONE = { win: 'text-win', draw: 'text-draw', loss: 'text-loss' }

export function MindPanel({
  title,
  dot,
  info,
  thinking,
  budgetMs,
  mover,
  emptyText,
}: {
  title: string
  /** Clase de color de la ficha del motor. */
  dot: string
  info: ThinkInfo | null
  thinking: boolean
  budgetMs?: number
  /** Jugador (0/1) al que pertenece este análisis. */
  mover: number
  emptyText: string
}) {
  const reduce = useReducedMotion()
  const nps = info && info.elapsedMs > 5 ? (info.nodes / info.elapsedMs) * 1000 : 0
  const verdict = formatOutcome(info?.verdict)
  const progress = thinking && info && budgetMs ? Math.min(1, info.elapsedMs / budgetMs) : 0
  const headline = verdict ?? (thinking ? 'Calculando…' : info?.bestMove !== undefined ? `Jugó la columna ${info.bestMove + 1}` : '')

  return (
    <section aria-label={title} className="surface relative overflow-hidden p-5">
      {/* tiempo de pensamiento usado */}
      <div className="absolute inset-x-0 top-0 h-[2px] bg-white/[0.04]">
        <motion.div
          className="h-full origin-left bg-amber/80"
          initial={false}
          animate={{ scaleX: thinking ? progress : 0, opacity: thinking ? 1 : 0 }}
          transition={{ scaleX: { duration: thinking ? motionTokens.duration.normal : 0, ease: motionTokens.easing.linear }, opacity: { duration: motionTokens.duration.fast } }}
        />
      </div>

      <div className="flex items-center justify-between gap-3">
        <h2 className="flex min-w-0 items-center gap-2.5 font-display text-sm font-medium">
          <span className={`size-3 shrink-0 rounded-full ${dot}`} />
          <span className="truncate">{title}</span>
        </h2>
        <AnimatePresence>{thinking && <Thinking key="thinking" />}</AnimatePresence>
      </div>

      <div aria-live="polite" aria-atomic="true">
        {!info ? (
          <p className="mt-4 text-sm leading-relaxed text-mist">{emptyText}</p>
        ) : (
          <>
            <AnimatePresence mode="wait" initial={false}>
              <motion.p
                // se anima cuando cambia el tipo de veredicto; si solo cambia la cifra ("en 7" → "en 9") se actualiza en su sitio
                key={verdict ? info.verdict!.type : thinking ? 'calc' : `col-${info.bestMove}`}
                className={`mt-4 font-display text-[22px] leading-tight font-semibold tracking-tight ${verdict ? VERDICT_TONE[info.verdict!.type] : 'text-paper'}`}
                initial={reduce ? { opacity: 0 } : { opacity: 0, y: motionTokens.distance.xs }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0 }}
                transition={{ duration: motionTokens.duration.fast }}
              >
                {headline}
              </motion.p>
            </AnimatePresence>
            <p className="mt-1 text-sm text-mist">{SOURCE_LABEL[info.source ?? ''] ?? info.source}</p>

            <dl className="mt-5 grid grid-cols-2 gap-x-4 gap-y-3.5">
              <Metric label="Posiciones" value={info.nodes || null} format={formatCount} />
              <Metric label="Por segundo" value={nps > 0 && info.nodes > 100 ? nps : null} format={formatCount} />
              <Metric label="Profundidad" value={info.depth || null} format={jugadas} />
              <Metric label="Tiempo" value={info.elapsedMs / 1000} format={seconds} />
            </dl>

            {info.pv && info.pv.length > 1 && (
              <div className="mt-5">
                <p className="mb-2 text-[13px] text-mist">Línea que espera</p>
                <PvDiscs pv={info.pv} firstPlayer={mover} />
              </div>
            )}
          </>
        )}
      </div>
    </section>
  )
}
