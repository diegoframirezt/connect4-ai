import { REPO_URL as REPO } from './links'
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

const FACTS = [
  ['49 bits', 'por tablero, repartidos en dos enteros de 32 porque JavaScript no hace operaciones de bits de 64'],
  ['~7 M', 'posiciones por segundo en el navegador para el solver exacto'],
  ['10 687', 'posiciones de apertura resueltas de antemano, en paralelo con 22 hilos'],
  ['0', 'peticiones a un servidor: todo corre en tu navegador, en Web Workers'],
]

export function AboutPage() {
  return (
    <>
      <PageHeader title="De un proyecto de clase a jugar perfecto" sub="Qué hace cada algoritmo, qué falló en la primera versión y qué se mejoró." />
      <div className="mx-auto max-w-[1400px] px-4 pb-20 sm:px-6">
        <div className="grid gap-14 lg:grid-cols-[minmax(0,7fr)_minmax(0,4fr)]">
          <ol className="relative space-y-10 border-l border-white/10 pl-8">
            {STEPS.map((s) => (
              <li key={s.title} className="relative">
                <span
                  className={`absolute top-0.5 -left-[46px] grid size-7 place-items-center rounded-full font-display text-[10px] font-semibold ${
                    s.tag === 'Nuevo' ? 'bg-amber text-ink' : 'bg-red text-white'
                  }`}
                  aria-hidden="true"
                >
                  {s.tag === 'Nuevo' ? '+' : s.tag}
                </span>
                <h2 className="font-display text-lg font-medium">
                  <span className="sr-only">{s.tag}: </span>
                  {s.title}
                </h2>
                <p className="mt-2 max-w-[68ch] leading-relaxed text-paper/90">{s.what}</p>
                <p className="mt-2 max-w-[68ch] leading-relaxed text-mist">{s.now}</p>
                {s.file && (
                  <a className="mt-2 inline-block text-sm text-mist underline decoration-white/25 underline-offset-4 hover:text-paper" href={`${REPO}/blob/main/${s.file}`}>
                    Ver el código original en Python
                  </a>
                )}
              </li>
            ))}
          </ol>

          <aside className="space-y-10">
            <dl className="space-y-6">
              {FACTS.map(([n, label]) => (
                <div key={n}>
                  <dt className="tabular font-display text-4xl font-semibold tracking-tight">{n}</dt>
                  <dd className="mt-1 max-w-[34ch] text-sm text-mist">{label}</dd>
                </div>
              ))}
            </dl>

            <section className="surface p-6">
              <h2 className="font-display text-base font-medium">Equipo</h2>
              <p className="mt-2 text-sm leading-relaxed text-mist">
                Las versiones V0 a V5 en Python, el informe y la interfaz en Pygame son de un proyecto de clase hecho por Andrey Conejo, Juan José Rodríguez y Diego Ramírez. La
                reescritura en TypeScript, Minimax, el Oráculo, el libro de aperturas y este sitio son de Diego Ramírez.
              </p>
              <ul className="mt-4 space-y-1.5 text-sm">
                <li>
                  <a className="underline decoration-white/25 underline-offset-4 hover:decoration-paper" href={`${REPO}/blob/main/research/entrega.ipynb`}>
                    Informe original (notebook)
                  </a>
                </li>
                <li>
                  <a className="underline decoration-white/25 underline-offset-4 hover:decoration-paper" href={`${REPO}/tree/main/research/python`}>
                    Código original en Python
                  </a>
                </li>
                <li>
                  <a className="underline decoration-white/25 underline-offset-4 hover:decoration-paper" href="https://blog.gamesolver.org/solving-connect-four/01-introduction/">
                    Pascal Pons, “Solving Connect 4”, base técnica del solver
                  </a>
                </li>
              </ul>
            </section>
          </aside>
        </div>
      </div>
    </>
  )
}
