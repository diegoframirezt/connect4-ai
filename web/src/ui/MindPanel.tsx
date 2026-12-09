import type { ThinkInfo } from '../engine/types'
import { SOURCE_LABEL, dec, formatCount, formatOutcome } from './engines'

/** Línea principal como fichas pequeñas que alternan color. */
export function PvDiscs({ pv, firstPlayer }: { pv: number[]; firstPlayer: number }) {
  return (
    <div className="flex flex-wrap gap-1">
      {pv.map((c, i) => {
        const p = (firstPlayer + i) % 2
        return (
          <span
            key={i}
            className={`tabular grid size-6 place-items-center rounded-full text-[11px] font-semibold ${p === 0 ? 'bg-red text-white' : 'bg-amber text-ink'}`}
          >
            {c + 1}
          </span>
        )
      })}
    </div>
  )
}

function Metric({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <dt className="text-xs text-mist">{label}</dt>
      <dd className="tabular font-display text-lg font-medium">{value}</dd>
    </div>
  )
}

export function MindPanel({
  title,
  info,
  thinking,
  mover,
  emptyText,
}: {
  title: string
  info: ThinkInfo | null
  thinking: boolean
  /** Jugador (0/1) al que pertenece este análisis. */
  mover: number
  emptyText: string
}) {
  const nps = info && info.elapsedMs > 5 ? (info.nodes / info.elapsedMs) * 1000 : 0
  const verdict = formatOutcome(info?.verdict)
  return (
    <section aria-live="polite" className="rounded-2xl border border-white/8 bg-ink-2/80 p-5">
      <div className="flex items-center justify-between gap-3">
        <h2 className="font-display text-sm font-medium">{title}</h2>
        {thinking && (
          <span className="flex items-center gap-2 text-xs text-mist">
            <span className="relative flex size-2">
              <span className="absolute inline-flex size-full animate-ping rounded-full bg-amber opacity-60" />
              <span className="relative inline-flex size-2 rounded-full bg-amber" />
            </span>
            Pensando
          </span>
        )}
      </div>

      {!info ? (
        <p className="mt-3 text-sm text-mist">{emptyText}</p>
      ) : (
        <>
          {verdict && (
            <p className={`mt-3 font-display text-xl ${info.verdict?.type === 'win' ? 'text-win' : info.verdict?.type === 'loss' ? 'text-loss' : 'text-draw'}`}>
              {verdict}
            </p>
          )}
          <p className="mt-1 text-sm text-mist">{SOURCE_LABEL[info.source ?? ''] ?? info.source}</p>
          <dl className="mt-4 grid grid-cols-2 gap-x-4 gap-y-3">
            <Metric label="Posiciones" value={info.nodes ? formatCount(info.nodes) : '—'} />
            <Metric label="Por segundo" value={nps > 0 && info.nodes > 100 ? formatCount(nps) : '—'} />
            <Metric label="Profundidad" value={info.depth ? `${info.depth} jug.` : '—'} />
            <Metric label="Tiempo" value={`${dec(info.elapsedMs / 1000, 2)} s`} />
          </dl>
          {info.pv && info.pv.length > 1 && (
            <div className="mt-4">
              <p className="mb-1.5 text-xs text-mist">Línea que espera</p>
              <PvDiscs pv={info.pv} firstPlayer={mover} />
            </div>
          )}
        </>
      )}
    </section>
  )
}
