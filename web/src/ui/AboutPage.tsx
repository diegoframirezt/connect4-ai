import { motion, useInView, useReducedMotion, useScroll, useSpring } from 'motion/react'
import { useRef } from 'react'
import { AnimatedNumber, InView } from './animated'
import { REPO_URL as REPO } from './links'
import { motionTokens, springs } from './motion'
import { PageHeader } from './PageHeader'

interface Step {
  tag: string
  title: string
  what: string
  now: string
  file?: string
}

const STEPS: Step[] = [
  {
    tag: 'V0',
    title: 'Monte Carlo Tree Search',
    what: 'Gana si puede, bloquea si debe y, si no, corre 400 simulaciones al azar guiadas por UCB1 y juega la columna más visitada.',
    now: 'Se corrigió la perspectiva del árbol (ver Laboratorio) y se reescribió sobre bitboards: hace en un segundo lo que en Python tomaba minutos.',
    file: 'research/python/policyV0.py',
  },
  {
    tag: 'V2',
    title: 'Simulaciones con criterio',
    what: 'Ordena las jugadas por prioridad táctica y hace que las simulaciones ganen, bloqueen y eviten regalar victorias. Corrige un rollout que aplicaba dos veces la misma jugada.',
    now: 'Estas ideas pasaron a las simulaciones de la V5.',
    file: 'research/python/policyV2.py',
  },
  {
    tag: 'V3',
    title: 'Revisión a tres jugadas',
    what: 'Antes de buscar, descarta jugadas que dan al rival una victoria o una doble amenaza en las siguientes tres jugadas.',
    now: 'El filtro sobrevive como la poda de jugadas perdedoras que usan Minimax y el Oráculo.',
    file: 'research/python/policyV3.py',
  },
  {
    tag: 'V4',
    title: 'Sistema experto táctico',
    what: 'La versión entregada. Abandona las simulaciones: siete reglas en cascada, detección de forks y un análisis selectivo a cuatro jugadas.',
    now: 'Se portó de forma fiel y se corrigió el orden de las reglas, que lo hacía perder en una jugada.',
    file: 'research/python/policyV4.py',
  },
  {
    tag: 'V5',
    title: 'MCTS mejorado, terminado',
    what: 'El equipo la diseñó, pero no alcanzó a terminarla y el archivo no llegaba a ejecutarse.',
    now: 'Ahora funciona: simulaciones tácticas, MCTS-Solver (demuestra victorias y derrotas dentro del árbol) y filtro de jugadas perdedoras en la raíz.',
    file: 'research/python/policyV5.py',
  },
  {
    tag: 'Nuevo',
    title: 'Minimax con poda alfa-beta',
    what: 'Profundización iterativa, tabla de transposición, ordenamiento por amenazas y una evaluación que considera la paridad de las amenazas: al que empieza le sirven las filas impares y al otro las pares.',
    now: 'Analiza millones de posiciones por segundo y en un segundo ve más de 12 jugadas adelante.',
  },
  {
    tag: 'Nuevo',
    title: 'Oráculo',
    what: 'Un solver exacto: negamax con ventana nula, tabla de transposición con cotas superior e inferior y poda de jugadas que pierden de inmediato. Responde si cada columna gana, empata o pierde, y en cuántas jugadas.',
    now: 'Las primeras jugadas salen de un libro de 10 687 posiciones resueltas en paralelo con el mismo solver; a partir de ahí resuelve en tiempo real. Si empieza, nadie le gana.',
  },
]

const FACTS: { value: number; prefix?: string; suffix?: string; label: string }[] = [
  { value: 49, suffix: ' bits', label: 'por tablero, repartidos en dos enteros de 32 porque JavaScript no hace operaciones de bits de 64' },
  { value: 7, prefix: '~', suffix: ' M', label: 'posiciones por segundo en el navegador para el solver exacto' },
  { value: 10687, label: 'posiciones de apertura resueltas de antemano, en paralelo con 22 hilos' },
  { value: 0, label: 'peticiones a un servidor: todo corre en tu navegador, en Web Workers' },
]

/** Cifra que cuenta hasta su valor la primera vez que se ve. */
function Fact({ value, prefix = '', suffix = '' }: { value: number; prefix?: string; suffix?: string }) {
  const ref = useRef<HTMLElement>(null)
  const seen = useInView(ref, { once: true, margin: '-60px' })
  const format = (n: number) => `${prefix}${Math.round(n).toLocaleString('es').replace(/\./g, ' ')}${suffix}`
  return (
    <dt ref={ref} className="tabular font-display text-4xl font-semibold tracking-tight">
      <span className="sr-only">{format(value)}</span>
      <span aria-hidden="true">
        <AnimatedNumber value={seen ? value : 0} format={format} />
      </span>
    </dt>
  )
}

/** Hito de la línea de tiempo: el punto entra con un pequeño impulso cuando llega a la pantalla. */
function StepDot({ tag }: { tag: string }) {
  const reduce = useReducedMotion()
  return (
    <motion.span
      className={`absolute top-0.5 -left-12 grid size-7 place-items-center rounded-full font-display text-[10px] font-semibold ${
        tag === 'Nuevo' ? 'bg-amber text-ink' : 'bg-red text-white'
      }`}
      aria-hidden="true"
      initial={reduce ? false : { scale: 0.4, opacity: 0 }}
      whileInView={{ scale: 1, opacity: 1 }}
      viewport={{ once: true, margin: '-80px' }}
      transition={springs.snappy}
    >
      {tag === 'Nuevo' ? '+' : tag}
    </motion.span>
  )
}

export function AboutPage() {
  const timeline = useRef<HTMLOListElement>(null)
  const reduce = useReducedMotion()
  // la línea de tiempo se dibuja a medida que se recorre
  const { scrollYProgress } = useScroll({ target: timeline, offset: ['start 0.85', 'end 0.95'] })
  const drawn = useSpring(scrollYProgress, springs.bar)
  return (
    <>
      <PageHeader title="De un proyecto de clase a jugar perfecto" sub="Qué hace cada algoritmo, qué falló en la primera versión y qué se mejoró." />
      <div className="mx-auto max-w-[1400px] px-4 pb-20 sm:px-6">
        <div className="grid gap-14 lg:grid-cols-[minmax(0,7fr)_minmax(0,4fr)]">
          <ol ref={timeline} className="relative space-y-10 pl-12">
            <span className="absolute inset-y-0 left-3.5 w-px bg-white/10" aria-hidden="true" />
            <motion.span
              className="absolute inset-y-0 left-3.5 w-px origin-top bg-gradient-to-b from-red via-amber to-amber"
              style={{ scaleY: reduce ? 1 : drawn }}
              aria-hidden="true"
            />
            {STEPS.map((s) => (
              <li key={s.title} className="relative">
                <StepDot tag={s.tag} />
                <InView>
                  <h2 className="font-display text-lg font-medium">
                    <span className="sr-only">{s.tag}: </span>
                    {s.title}
                  </h2>
                  <p className="mt-2 max-w-[68ch] leading-relaxed text-paper/90">{s.what}</p>
                  <p className="mt-2 max-w-[68ch] leading-relaxed text-mist">{s.now}</p>
                  {s.file && (
                    <a
                      className="mt-1 inline-block py-1.5 text-sm text-mist underline decoration-white/25 underline-offset-4 hover:text-paper"
                      href={`${REPO}/blob/main/${s.file}`}
                    >
                      Ver el código original en Python
                    </a>
                  )}
                </InView>
              </li>
            ))}
          </ol>

          <aside className="space-y-10">
            <dl className="space-y-6">
              {FACTS.map((f, i) => (
                <InView key={f.label} delay={i * motionTokens.stagger.normal}>
                  <Fact value={f.value} prefix={f.prefix} suffix={f.suffix} />
                  <dd className="mt-1 max-w-[34ch] text-sm text-mist">{f.label}</dd>
                </InView>
              ))}
            </dl>

            <InView>
              <section className="surface p-6">
                <h2 className="font-display text-base font-medium">Equipo</h2>
                <p className="mt-2 text-sm leading-relaxed text-mist">
                  Las versiones V0 a V5 en Python, el informe y la interfaz en Pygame son de un proyecto de clase hecho por Andrey Conejo, Juan José Rodríguez y Diego Ramírez. La
                  reescritura en TypeScript, Minimax, el Oráculo, el libro de aperturas y este sitio son de Diego Ramírez.
                </p>
                <ul className="mt-3 text-sm">
                  <li>
                    <a className="inline-block py-1.5 underline decoration-white/25 underline-offset-4 hover:decoration-paper" href={`${REPO}/blob/main/research/entrega.ipynb`}>
                      Informe original (notebook)
                    </a>
                  </li>
                  <li>
                    <a className="inline-block py-1.5 underline decoration-white/25 underline-offset-4 hover:decoration-paper" href={`${REPO}/tree/main/research/python`}>
                      Código original en Python
                    </a>
                  </li>
                  <li>
                    <a
                      className="inline-block py-1.5 underline decoration-white/25 underline-offset-4 hover:decoration-paper"
                      href="https://blog.gamesolver.org/solving-connect-four/01-introduction/"
                    >
                      Pascal Pons, “Solving Connect 4”, base técnica del solver
                    </a>
                  </li>
                </ul>
              </section>
            </InView>
          </aside>
        </div>
      </div>
    </>
  )
}
