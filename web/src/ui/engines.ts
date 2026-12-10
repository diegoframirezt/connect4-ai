import type { ColumnEval, EngineId, Outcome, TacticTag } from '../engine/types'

export interface EngineMeta {
  id: EngineId
  name: string
  technique: string
  /** Qué hace, en una o dos frases. */
  blurb: string
  /** De dónde viene. */
  origin: 'class' | 'new' | 'baseline'
}

export const ENGINE_META: Record<EngineId, EngineMeta> = {
  random: {
    id: 'random',
    name: 'Azar',
    technique: 'Jugadas aleatorias',
    blurb: 'Elige cualquier columna libre. Sirve de línea base: todo lo demás tiene que ganarle siempre.',
    origin: 'baseline',
  },
  'v0-original': {
    id: 'v0-original',
    name: 'V0 original',
    technique: 'MCTS con el bug de perspectiva',
    blurb: 'El policyV0.py tal como se entregó: el árbol suponía que el rival también jugaba para ayudarle.',
    origin: 'class',
  },
  v0: {
    id: 'v0',
    name: 'VictorIA V0',
    technique: 'Monte Carlo Tree Search',
    blurb: 'Simula miles de partidas al azar y juega la columna que más gana. Es la primera versión del proyecto, con el error de perspectiva ya corregido.',
    origin: 'class',
  },
  'v4-original': {
    id: 'v4-original',
    name: 'V4 original',
    technique: 'Reglas con el bug de prioridad',
    blurb: 'El policyV4.py tal como se entregó: revisaba los forks del rival antes que sus victorias inmediatas.',
    origin: 'class',
  },
  v4: {
    id: 'v4',
    name: 'VictorIA V4',
    technique: 'Reglas tácticas a 4 jugadas',
    blurb: 'Un sistema experto: gana, bloquea, detecta dobles amenazas y descarta jugadas que caen en trampas hasta 4 jugadas adelante.',
    origin: 'class',
  },
  v5: {
    id: 'v5',
    name: 'VictorIA V5',
    technique: 'MCTS-Solver con simulaciones tácticas',
    blurb: 'La versión que el equipo diseñó y no alcanzó a terminar, completa: simulaciones que ganan y bloquean, y un árbol que demuestra victorias.',
    origin: 'class',
  },
  minimax: {
    id: 'minimax',
    name: 'Minimax',
    technique: 'Alfa-beta con profundización iterativa',
    blurb: 'Explora millones de posiciones por segundo y evalúa las hojas por amenazas y su paridad. Ve unas 12 a 16 jugadas adelante.',
    origin: 'new',
  },
  oracle: {
    id: 'oracle',
    name: 'Oráculo',
    technique: 'Solver exacto + libro de aperturas',
    blurb: 'Resuelve el juego: sabe si cada columna gana, empata o pierde, y en cuántas jugadas. Si empieza, no se le puede ganar.',
    origin: 'new',
  },
}

export function formatOutcome(o: Outcome | undefined, short = false): string | null {
  if (!o) return null
  if (o.type === 'draw') return 'Tablas'
  const verb = o.type === 'win' ? 'Gana' : 'Pierde'
  if (o.moves === undefined) return verb
  if (short) return `${verb} en ${o.moves}`
  return `${verb} en ${o.moves} ${o.moves === 1 ? 'jugada' : 'jugadas'}`
}

export const TAG_LABEL: Record<TacticTag, string> = {
  win: 'Gana',
  block: 'Bloquea',
  fork: 'Doble amenaza',
  'block-fork': 'Corta un fork',
  safe: 'Segura',
  risky: 'Riesgosa',
  'gives-fork': 'Regala fork',
  'gives-win': 'Regala victoria',
}

export const SOURCE_LABEL: Record<string, string> = {
  'rule:win': 'Regla: victoria inmediata',
  'rule:block': 'Regla: bloqueo obligatorio',
  'rule:block-fork': 'Regla: cortar doble amenaza',
  'rule:force': 'Regla: forzar respuesta',
  'rule:min-forks': 'Regla: minimizar forks',
  'rule:fork': 'Regla: crear doble amenaza',
  'rule:priority': 'Regla: mejor jugada segura',
  'rule:least-risk': 'Regla: menor riesgo',
  'rule:fallback': 'Regla: último recurso',
  mcts: 'Búsqueda Monte Carlo',
  solver: 'Solución exacta',
  book: 'Libro de aperturas',
  alphabeta: 'Búsqueda alfa-beta',
  'solver+alphabeta': 'Solver parcial + alfa-beta',
  random: 'Azar',
}

/** Número decimal con coma, como se escribe en español. */
export const dec = (n: number, digits: number) => n.toFixed(digits).replace('.', ',')

export function formatCount(n: number): string {
  if (n >= 1e9) return `${dec(n / 1e9, 1)} mil M`
  if (n >= 1e6) return `${dec(n / 1e6, n >= 1e7 ? 0 : 1)} M`
  if (n >= 1e3) return `${dec(n / 1e3, n >= 1e4 ? 0 : 1)} k`
  return String(Math.round(n))
}

// ---------- lectura de evaluaciones por columna ----------

const GOOD_TAGS = new Set<TacticTag>(['win', 'block', 'fork', 'block-fork', 'safe'])

/** Gana / tablas / pierde, sea cual sea el tipo de motor que evaluó la columna. */
export function evalTone(ev: ColumnEval): 'win' | 'draw' | 'loss' {
  if (ev.outcome) return ev.outcome.type
  if (ev.tag) return GOOD_TAGS.has(ev.tag) ? 'win' : 'loss'
  if (ev.value === null) return 'draw'
  return ev.value > 0.35 ? 'win' : ev.value < -0.35 ? 'loss' : 'draw'
}

/** Etiqueta corta para mostrar bajo la barra de una columna. */
export function evalLabel(ev: ColumnEval): string {
  const o = formatOutcome(ev.outcome, true)
  if (o) return o
  if (ev.tag) return TAG_LABEL[ev.tag]
  if (ev.value === null) return '—'
  if (ev.share !== undefined) return `${Math.round(((ev.value + 1) / 2) * 100)} %`
  // un puntaje heurístico crudo (+17, -24) no le dice nada a quien juega: se lee con los mismos umbrales del color
  return ev.value > 0.35 ? 'Buena' : ev.value < -0.35 ? 'Mala' : 'Pareja'
}
