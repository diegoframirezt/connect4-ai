import { AnimatePresence, motion, useReducedMotion } from 'motion/react'
import { useState } from 'react'
import type { EngineId } from '../engine/types'
import { InView } from './animated'
import { ENGINE_META, dec } from './engines'
import { COARSE } from './layout'
import { motionConfig, motionTokens } from './motion'
import { PageHeader } from './PageHeader'
import { TOURNAMENT as T, type WDL } from './ratings'

/** Barra que crece desde su base la primera vez que entra en pantalla, una tras otra. */
function GrowBar({ className, width, index }: { className: string; width: string; index: number }) {
  const animate = motionConfig.shouldAnimate()
  return (
    <motion.span
      className={`absolute inset-y-0 left-0 origin-left rounded-r-[4px] ${className}`}
      style={{ width }}
      initial={animate ? { scaleX: 0 } : false}
      whileInView={{ scaleX: 1 }}
      viewport={{ once: true, margin: '-40px' }}
      transition={{ duration: motionTokens.duration.slow, ease: motionTokens.easing.smooth, delay: index * motionTokens.stagger.tight }}
    />
  )
}

/** Globo con el detalle de una barra o celda. */
function Tip({ show, className, children }: { show: boolean; className: string; children: React.ReactNode }) {
  const reduce = useReducedMotion()
  return (
    <AnimatePresence>
      {show && (
        <motion.span
          className={`pointer-events-none absolute z-10 rounded-md bg-ink shadow-lg ${className}`}
          initial={{ opacity: 0, scale: reduce ? 1 : motionTokens.scale.subtle }}
          animate={{ opacity: 1, scale: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: motionTokens.duration.instant }}
        >
          {children}
        </motion.span>
      )}
    </AnimatePresence>
  )
}

const pct = (r: WDL) => (r.w + r.d / 2) / Math.max(1, r.w + r.d + r.l)
const isOriginal = (id: EngineId) => id === 'v0-original' || id === 'v4-original'

/** Escala divergente: rosa (pierde) -> gris (50%) -> menta (gana). */
function cellColor(p: number): string {
  const loss = [255, 107, 139]
  const mid = [58, 66, 110]
  const win = [69, 224, 168]
  const t = Math.abs(p - 0.5) * 2
  const to = p >= 0.5 ? win : loss
  const c = mid.map((m, i) => Math.round(m + (to[i] - m) * t ** 0.85))
  return `rgb(${c.join(',')})`
}

function EloChart() {
  const ranked = [...T.engines].sort((a, b) => T.elo[b] - T.elo[a])
  const max = Math.max(...ranked.map((e) => T.elo[e]))
  const [hover, setHover] = useState<EngineId | null>(null)
  return (
    <figure className="surface min-w-0 p-5 sm:p-6">
      <figcaption className="mb-4">
        <h2 className="font-display text-xl font-medium">Ranking Elo</h2>
        <p className="mt-1 text-sm text-mist">Calculado con todas las partidas del torneo. Azar = 0; 400 puntos de diferencia equivalen a ganar unas 10 de cada 11.</p>
      </figcaption>
      <ol className="space-y-2.5">
        {ranked.map((id, i) => {
          const v = T.elo[id]
          const totals = T.engines
            .filter((o) => o !== id)
            .reduce(
              (acc, o) => {
                const r = T.pairs[`${id}|${o}`]
                return { w: acc.w + r.w, d: acc.d + r.d, l: acc.l + r.l }
              },
              { w: 0, d: 0, l: 0 },
            )
          return (
            <li
              key={id}
              className="grid grid-cols-[6.5rem_1fr_2.75rem] items-center gap-3 sm:grid-cols-[10rem_1fr_4rem]"
              onMouseEnter={() => !COARSE && setHover(id)}
              onMouseLeave={() => setHover(null)}
              onClick={() => setHover((h) => (h === id ? null : id))}
            >
              <span className={`truncate text-sm ${isOriginal(id) ? 'text-mist' : ''}`}>{ENGINE_META[id].name}</span>
              <span className="relative h-5 rounded-r-[4px] bg-white/[0.03]">
                <GrowBar
                  index={i}
                  className={`transition-[filter] duration-150 ${isOriginal(id) ? 'bg-[repeating-linear-gradient(135deg,#8d96c2_0_3px,transparent_3px_7px)]' : 'bg-draw'} ${hover === id ? 'brightness-125' : ''}`}
                  width={`${Math.max(0.5, (v / max) * 100)}%`}
                />
                <span className="absolute top-1/2 left-2 -translate-y-1/2">
                  <Tip show={hover === id} className="tabular -top-3 left-0 block px-2 py-0.5 text-xs whitespace-nowrap">
                    {totals.w} victorias, {totals.d} tablas, {totals.l} derrotas
                  </Tip>
                </span>
              </span>
              <span className="tabular text-right text-sm">{v}</span>
            </li>
          )
        })}
      </ol>
      <p className="mt-3 flex items-center gap-2 text-xs text-mist">
        <span className="inline-block h-3 w-6 rounded-sm bg-[repeating-linear-gradient(135deg,#8d96c2_0_3px,transparent_3px_7px)]" />
        Versiones originales del proyecto de clase, con sus bugs
      </p>
    </figure>
  )
}

function Matrix() {
  const order = [...T.engines].sort((a, b) => T.elo[b] - T.elo[a])
  // con el mouse basta pasar por encima; en pantallas táctiles se toca la celda
  const [sel, setSel] = useState<[EngineId, EngineId] | null>(null)
  const res = sel ? T.pairs[`${sel[0]}|${sel[1]}`] : null
  return (
    <figure className="surface min-w-0 p-5 sm:p-6">
      <figcaption className="mb-4">
        <h2 className="font-display text-xl font-medium">Enfrentamientos directos</h2>
        <p className="mt-1 text-sm text-mist">
          Puntos de la fila contra la columna (tablas = medio punto), sobre {T.gamesPerPair} partidas por pareja.{' '}
          {COARSE ? 'Toca una celda para ver el detalle; la tabla se desliza de lado.' : 'Pasa el cursor por una celda para ver el detalle.'}
        </p>
      </figcaption>
      <div className="no-scrollbar overflow-x-auto" onMouseLeave={() => setSel(null)}>
        <table className="tabular w-full min-w-[560px] table-fixed border-separate border-spacing-[2px] text-xs">
          <thead>
            <tr>
              <th className="sticky left-0 z-[1] w-24 bg-ink-2 shadow-[3px_0_0_var(--color-ink-2)] sm:w-28" />
              {order.map((c) => (
                <th
                  key={c}
                  scope="col"
                  className={`px-0.5 pb-2 text-center align-bottom leading-tight font-normal transition-colors duration-150 ${sel?.[1] === c ? 'text-paper' : 'text-mist'}`}
                >
                  {ENGINE_META[c].name}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {order.map((r) => (
              <tr key={r}>
                <th
                  scope="row"
                  className={`sticky left-0 z-[1] bg-ink-2 pr-2 shadow-[3px_0_0_var(--color-ink-2)] text-left text-[13px] font-normal whitespace-nowrap transition-colors duration-150 sm:pr-3 sm:text-sm ${sel?.[0] === r ? 'text-paper' : sel ? 'text-mist' : ''}`}
                >
                  {ENGINE_META[r].name}
                </th>
                {order.map((c) => {
                  if (r === c) return <td key={c} className="rounded-[4px] bg-ink-3/60" />
                  const p = pct(T.pairs[`${r}|${c}`])
                  const on = sel?.[0] === r && sel?.[1] === c
                  return (
                    <td
                      key={c}
                      onMouseEnter={() => !COARSE && setSel([r, c])}
                      onClick={() => setSel(on ? null : [r, c])}
                      className={`h-10 cursor-pointer rounded-[4px] text-center font-semibold transition-[box-shadow,opacity] duration-150 ${on ? 'ring-2 ring-paper ring-inset' : ''} ${sel && !on ? 'opacity-70' : ''}`}
                      style={{ background: cellColor(p), color: Math.abs(p - 0.5) > 0.3 ? '#0e1430' : '#eef0fa' }}
                    >
                      {Math.round(p * 100)}%
                    </td>
                  )
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="tabular mt-3 min-h-10 text-sm text-paper/90 sm:min-h-5" aria-live="polite">
        {sel && res ? (
          <>
            <span className="font-medium">{ENGINE_META[sel[0]].name}</span> contra <span className="font-medium">{ENGINE_META[sel[1]].name}</span>: {res.w} ganadas, {res.d} tablas,{' '}
            {res.l} perdidas.
          </>
        ) : (
          <span className="flex items-center gap-3 text-xs text-mist">
            <span>Pierde todo</span>
            <span className="h-2.5 w-32 rounded-full sm:w-40" style={{ background: `linear-gradient(90deg, ${cellColor(0)}, ${cellColor(0.5)}, ${cellColor(1)})` }} />
            <span>Gana todo</span>
          </span>
        )}
      </p>
    </figure>
  )
}

function Accuracy() {
  const rows = [...T.engines].map((id) => ({ id, ...T.accuracy[id], ok: 1 - T.accuracy[id].drops / T.accuracy[id].games })).sort((a, b) => b.ok - a.ok)
  const known = T.theory.win + T.theory.draw + T.theory.loss
  return (
    <figure className="surface grid min-w-0 gap-8 p-5 sm:p-6 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)] lg:p-8">
      <figcaption>
        <h2 className="font-display text-xl font-medium">Contra la teoría</h2>
        <p className="mt-2 max-w-[60ch] text-sm leading-relaxed text-mist">
          Cada apertura tiene un resultado exacto que el solver conoce: de las {known} aperturas de dos jugadas resueltas, el jugador que empezó gana {T.theory.win}, empata{' '}
          {T.theory.draw} y pierde {T.theory.loss}. Si un motor termina una partida peor de lo que la teoría le garantizaba, se equivocó en alguna jugada. Esta medida no depende
          del rival: un motor perfecto tendría 100%.
        </p>
        <p className="mt-3 max-w-[60ch] text-sm leading-relaxed text-mist">
          Los errores del Oráculo vienen de posiciones de estas aperturas que quedan fuera de su libro y no alcanza a resolver en {dec(T.timeMs / 1000, 1)} s. Desde el tablero
          vacío, que es como juegas tú, el libro lo cubre hasta que el solver resuelve en tiempo real.
        </p>
      </figcaption>
      <ol className="space-y-2.5 self-center">
        {rows.map((r, i) => (
          <li key={r.id} className="grid grid-cols-[6.5rem_1fr_3.75rem] items-center gap-3 sm:grid-cols-[10rem_1fr_4.5rem]" title={`${r.drops} partidas con error de ${r.games}`}>
            <span className={`truncate text-sm ${isOriginal(r.id) ? 'text-mist' : ''}`}>{ENGINE_META[r.id].name}</span>
            <span className="relative h-5 rounded-r-[4px] bg-white/[0.04]">
              <GrowBar index={i} className={isOriginal(r.id) ? 'bg-[repeating-linear-gradient(135deg,#8d96c2_0_3px,transparent_3px_7px)]' : 'bg-win/80'} width={`${r.ok * 100}%`} />
            </span>
            <span className="tabular text-right text-sm">{dec(r.ok * 100, 1)} %</span>
          </li>
        ))}
      </ol>
    </figure>
  )
}

function BugCard({ title, fixed, orig, children }: { title: string; fixed: EngineId; orig: EngineId; children: React.ReactNode }) {
  const r = T.pairs[`${fixed}|${orig}`]
  return (
    <article className="surface p-6">
      <h3 className="font-display text-lg font-medium">{title}</h3>
      <div className="mt-3 space-y-3 text-sm leading-relaxed text-mist">{children}</div>
      <p className="mt-4 text-sm">
        Versión corregida contra la original: <span className="tabular font-semibold text-win">{Math.round(pct(r) * 100)}% de los puntos</span>{' '}
        <span className="tabular text-mist">
          ({r.w} victorias, {r.d} tablas, {r.l} derrotas)
        </span>
      </p>
    </article>
  )
}

export function LabPage() {
  return (
    <>
      <PageHeader title="Quién le gana a quién" sub="Un torneo de todos contra todos, con aperturas variadas y ambos colores. Incluye las versiones originales con sus bugs." />
      <div className="mx-auto max-w-[1400px] space-y-8 px-4 pb-20 sm:px-6">
        <p className="tabular -mt-2 max-w-[75ch] text-sm text-mist">
          {T.totalGames.toLocaleString('es')} partidas, {T.timeMs} ms por jugada, las {T.openings} aperturas posibles de dos jugadas con cada color. Partidas de{' '}
          {dec(T.avgGameLength, 1)} jugadas en promedio. Se puede regenerar con{' '}
          <code className="rounded-md bg-ink-3 px-1.5 py-0.5 whitespace-nowrap text-paper">npm run tournament</code>.
        </p>

        <div className="grid gap-8 xl:grid-cols-[minmax(0,5fr)_minmax(0,7fr)]">
          <InView className="min-w-0">
            <EloChart />
          </InView>
          <InView className="min-w-0" delay={motionTokens.stagger.normal}>
            <Matrix />
          </InView>
        </div>

        <InView>
          <Accuracy />
        </InView>

        <InView className="pt-6">
          <h2 className="font-display text-xl font-medium">Dos bugs del código original</h2>
          <p className="mt-1 max-w-[70ch] text-sm text-mist">
            Al portar el proyecto encontramos dos errores que no se notaban jugando a mano. Las versiones originales siguen aquí para medir cuánto costaban.
          </p>
          <div className="mt-6 grid gap-6 md:grid-cols-2">
            <BugCard title="El árbol de MCTS creía que el rival le ayudaba" fixed="v0" orig="v0-original">
              <p>
                En <code className="text-paper">policyV0.py</code> a <code className="text-paper">policyV3.py</code> el resultado de cada simulación se guardaba siempre desde el
                punto de vista del jugador que empezó a buscar, y UCB1 elegía el máximo en todos los niveles. En los turnos del rival el árbol escogía las jugadas que más le
                convenían a la IA, como si el rival jugara para ella.
              </p>
              <p>La corrección es la de negamax: cada nodo se evalúa desde el jugador que hizo esa jugada.</p>
            </BugCard>
            <BugCard title="V4 revisaba los forks antes que las victorias del rival" fixed="v4" orig="v4-original">
              <p>
                <code className="text-paper">policyV4.py</code> buscaba primero columnas donde el rival podía crear una doble amenaza. Como{' '}
                <code className="text-paper">get_winner</code> recorre todo el tablero, una columna donde el rival ya gana también cuenta como “fork”; si había otro fork más
                central, lo bloqueaba y perdía en la jugada siguiente.
              </p>
              <p>La corrección pone el bloqueo obligatorio antes que cualquier otra regla.</p>
            </BugCard>
          </div>
        </InView>
      </div>
    </>
  )
}
