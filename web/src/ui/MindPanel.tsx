import { motion } from 'motion/react'
import type { ThinkInfo } from '../engine/types'
import { AnimatedNumber } from './animated'
import { SOURCE_LABEL, dec, formatCount, formatOutcome } from './engines'
import { motionTokens } from './motion'

/** Jugadas de la línea esperada que se muestran; el resto se resume en "+N". */
const PV_SHOWN = 12

/**
 * Línea principal como fichas pequeñas que alternan color.
 * Cambia varias veces por segundo: se actualiza en su sitio, sin fundidos que dejen fichas viejas encimadas.
 */
export function PvDiscs({ pv, firstPlayer }: { pv: number[]; firstPlayer: number }) {
  const shown = pv.slice(0, PV_SHOWN)
  const rest = pv.length - shown.length
  return (
    <ol className="flex flex-wrap items-center gap-1" aria-label={`Columnas de la línea esperada: ${pv.map((c) => c + 1).join(', ')}`}>
      {shown.map((c, i) => {
        const p = (firstPlayer + i) % 2
        return (
          <li
            key={i}
            aria-hidden
            className={`tabular grid size-6 place-items-center rounded-full text-[11px] font-semibold shadow-[inset_0_-2px_0_rgb(0_0_0/0.18)] transition-colors duration-150 ${p === 0 ? 'bg-red text-white' : 'bg-amber text-ink'}`}
          >
            {c + 1}
          </li>
        )
      })}
      {rest > 0 && (
        <li aria-hidden className="tabular pl-1 text-xs text-mist">
          +{rest}
        </li>
      )}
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

/**
 * Píldora de "pensando". Siempre ocupa su lugar y solo cambia de opacidad: en la Arena se enciende y apaga
 * varias veces por segundo, y montarla y desmontarla con animación la dejaba a medio desvanecer.
 */
export function Thinking({ show }: { show: boolean }) {
  return (
    <span
      aria-hidden={!show}
      className={`flex shrink-0 items-center gap-2 rounded-full bg-amber/12 px-2.5 py-1 text-xs font-medium text-amber transition-opacity duration-150 ${show ? 'opacity-100' : 'opacity-0'}`}
    >
      <span className="relative flex size-1.5">
        <span className="absolute inline-flex size-full animate-ping rounded-full bg-amber opacity-70 motion-reduce:hidden" />
        <span className="relative inline-flex size-1.5 rounded-full bg-amber" />
      </span>
      Pensando
    </span>
  )
}

const jugadas = (n: number) => (Math.round(n) === 1 ? '1 jugada' : `${Math.round(n)} jugadas`)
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

      {/* que está pensando ya lo dicen el titular ("Calculando…") y la barra de tiempo de arriba */}
      <h2 className="flex min-w-0 items-center gap-2.5 font-display text-sm font-medium">
        <span className={`size-3 shrink-0 rounded-full ${dot}`} />
        <span className="truncate">{title}</span>
      </h2>

      <div aria-live="polite" aria-atomic="true">
        {!info ? (
          <p className="mt-4 text-sm leading-relaxed text-mist">{emptyText}</p>
        ) : (
          <>
            {/* cambia con cada jugada (varias por segundo en la Arena): se actualiza en su sitio, solo el color transiciona */}
            <p
              className={`mt-4 font-display text-[22px] leading-tight font-semibold tracking-tight transition-colors duration-200 ${verdict ? VERDICT_TONE[info.verdict!.type] : 'text-paper'}`}
            >
              {headline}
            </p>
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
