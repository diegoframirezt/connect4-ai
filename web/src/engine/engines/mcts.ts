/**
 * Monte Carlo Tree Search parametrizado para reproducir la evolución de VictorIA.
 *
 *  - v0-original: port fiel de policyV0.py. Incluye su bug: el reward se guarda
 *    siempre desde la perspectiva del jugador raíz y UCB1 maximiza en todos los
 *    niveles, así que el árbol asume que el rival le ayuda.
 *  - v0: mismo algoritmo con la perspectiva corregida (negamax): cada nodo se
 *    evalúa desde el jugador que hizo la jugada.
 *  - v5: lo que el equipo planteó para la V5 y no alcanzó a terminar, completo:
 *    rollouts tácticos (ganar / bloquear / no regalar), MCTS-Solver (prueba
 *    victorias y derrotas en el árbol) y filtro de jugadas perdedoras en la raíz.
 */
import {
  BOARD_HI,
  BOARD_LO,
  BOTTOM_HI,
  BOTTOM_LO,
  CELLS,
  COL_HI,
  M28,
  Position,
  WIDTH,
  WIN,
  bottomMask,
  colMask,
  hasAlignment,
  winningCells,
} from '../bitboard'
import { makeRng, now } from '../rng'
import type { ColumnEval, Engine, EngineId, ThinkInfo, ThinkRequest, ThinkResult } from '../types'
import { emptyColumns } from '../types'

export interface MctsOptions {
  /** Reproduce el bug de perspectiva del código original. */
  originalBug: boolean
  /** Rollouts aleatorios (V0) o tácticos (V5). */
  heavyRollouts: boolean
  /** MCTS-Solver: propaga victorias/derrotas demostradas. */
  solver: boolean
  /** Reglas previas a la búsqueda: V0 = ganar/bloquear, V5 = ganar + filtro de jugadas perdedoras. */
  rootTactics: 'v0' | 'v5'
  exploration: number
}

class Node {
  children: Node[] = []
  untried: number[]
  visits = 0
  /** Suma de recompensas desde la perspectiva de `perspective`. */
  value = 0
  /** 1: el jugador que movió aquí gana con juego perfecto; -1: pierde. */
  proven = 0
  /** Partida terminada en este nodo: 1 victoria del que movió, 2 tablas. */
  terminal = 0
  readonly pos: Position
  readonly parent: Node | null
  readonly move: number

  constructor(pos: Position, parent: Node | null, move: number, untried: number[]) {
    this.pos = pos
    this.parent = parent
    this.move = move
    this.untried = untried
  }
}

const CENTER_WEIGHT = [1, 2, 3, 4, 3, 2, 1]

export class MctsEngine implements Engine {
  readonly id: EngineId
  private opts: MctsOptions
  private rand: () => number = Math.random
  private rootPlayer = 0

  constructor(id: EngineId, opts: MctsOptions) {
    this.id = id
    this.opts = opts
  }

  think(req: ThinkRequest, onProgress?: (info: ThinkInfo) => void): ThinkResult {
    const start = now()
    const deadline = start + req.timeMs
    this.rand = makeRng(req.seed ?? (Math.random() * 2 ** 31) | 0)
    const pos = Position.fromMoves(req.moves)
    const legal = pos.legalMoves()

    // ---------- reglas tácticas previas ----------
    for (const c of legal) {
      if (pos.isWinningMove(c)) return this.tacticResult(c, 'win', start)
    }
    let rootMoves = legal
    if (this.opts.rootTactics === 'v0') {
      // policyV0: bloquear la primera columna donde el rival ganaría
      const opp = pos.clone()
      opp.cH ^= opp.mH
      opp.cL ^= opp.mL
      for (const c of legal) if (opp.isWinningMove(c)) return this.tacticResult(c, 'block', start)
    } else {
      const safe = pos.nonLosingColumns()
      const filtered = legal.filter((c) => safe & (1 << c))
      if (filtered.length === 1) return this.tacticResult(filtered[0], 'block', start)
      if (filtered.length > 0) rootMoves = filtered
    }

    // ---------- búsqueda ----------
    // el código original mide todo desde el jugador al turno en la raíz
    this.rootPlayer = pos.moves & 1
    const root = new Node(pos, null, -1, this.shuffle(rootMoves.slice()))
    let iterations = 0
    let lastReport = start
    while (true) {
      this.iterate(root)
      iterations++
      if ((iterations & 63) === 0) {
        const t = now()
        if (t >= deadline) break
        if (onProgress && t - lastReport > 120) {
          lastReport = t
          onProgress(this.info(root, iterations, t - start))
        }
      }
      if (root.proven !== 0) break
    }

    const best = this.bestChild(root)
    const info = this.info(root, iterations, now() - start)
    info.bestMove = best.move
    info.source = root.proven !== 0 ? 'solver' : 'mcts'
    return { move: best.move, info }
  }

  private tacticResult(col: number, tag: 'win' | 'block', start: number): ThinkResult {
    const columns = emptyColumns()
    columns[col] = { value: tag === 'win' ? 1 : 0.6, tag }
    return {
      move: col,
      info: { columns, nodes: 0, elapsedMs: now() - start, source: `rule:${tag}`, bestMove: col },
    }
  }

  private shuffle(a: number[]): number[] {
    for (let i = a.length - 1; i > 0; i--) {
      const j = Math.floor(this.rand() * (i + 1))
      ;[a[i], a[j]] = [a[j], a[i]]
    }
    return a
  }

  /** Perspectiva desde la que se guarda el valor del nodo. */
  private perspective(node: Node): number {
    // jugador que movió hasta este nodo: (moves - 1) & 1
    return this.opts.originalBug ? this.rootPlayer : (node.pos.moves + 1) & 1
  }

  private iterate(root: Node): void {
    let node = root
    // 1) selección
    while (node.untried.length === 0 && node.children.length > 0 && node.terminal === 0) {
      node = this.select(node)
    }
    // 2) expansión
    if (node.terminal === 0 && node.untried.length > 0) {
      const col = node.untried.pop()!
      const pos = node.pos.clone()
      const wins = pos.isWinningMove(col)
      pos.play(col)
      const child = new Node(pos, node, col, [])
      if (wins) {
        child.terminal = 1
        if (this.opts.solver) child.proven = 1
      } else if (pos.moves === CELLS) {
        child.terminal = 2
      } else {
        child.untried = this.shuffle(pos.legalMoves())
      }
      node.children.push(child)
      node = child
    }
    // 3) simulación: resultado para el jugador `winner` (0/1) o -1 = tablas
    let winner: number
    if (node.terminal === 1) winner = (node.pos.moves + 1) & 1
    else if (node.terminal === 2) winner = -1
    else winner = this.opts.heavyRollouts ? this.heavyRollout(node.pos) : this.randomRollout(node.pos)

    // 4) retropropagación
    for (let n: Node | null = node; n; n = n.parent) {
      n.visits++
      const p = this.perspective(n)
      if (this.opts.originalBug || !this.opts.heavyRollouts) {
        // recompensas del código original: +1 / -1 / -0.1 (tablas)
        n.value += winner === -1 ? -0.1 : winner === p ? 1 : -1
      } else {
        n.value += winner === -1 ? 0.5 : winner === p ? 1 : 0
      }
      if (this.opts.solver && n.proven === 0 && n.children.length > 0) this.updateProof(n)
    }
  }

  private updateProof(n: Node): void {
    let allLose = n.untried.length === 0
    for (const c of n.children) {
      if (c.proven === 1) {
        n.proven = -1
        return
      }
      if (c.proven !== -1) allLose = false
    }
    if (allLose) n.proven = 1
  }

  private select(node: Node): Node {
    const c = this.opts.exploration
    const logN = Math.log(node.visits)
    let best: Node | null = null
    let bestScore = -Infinity
    for (const ch of node.children) {
      if (this.opts.solver) {
        if (ch.proven === 1) return ch
        if (ch.proven === -1) continue
      }
      if (ch.visits === 0) return ch
      const score = ch.value / ch.visits + c * Math.sqrt(logN / ch.visits)
      if (score > bestScore) {
        bestScore = score
        best = ch
      }
    }
    // todas las jugadas pierden: elegir la más visitada (resiste más)
    return best ?? node.children.reduce((a, b) => (b.visits > a.visits ? b : a))
  }

  private bestChild(root: Node): Node {
    const kids = root.children
    if (this.opts.solver) {
      const win = kids.find((k) => k.proven === 1)
      if (win) return win
      const alive = kids.filter((k) => k.proven !== -1)
      if (alive.length) return alive.reduce((a, b) => (b.visits > a.visits ? b : a))
    }
    return kids.reduce((a, b) => (b.visits > a.visits ? b : a))
  }

  private info(root: Node, iterations: number, elapsed: number): ThinkInfo {
    const columns = emptyColumns()
    const total = Math.max(1, root.visits)
    for (const ch of root.children) {
      const q = ch.visits ? ch.value / ch.visits : 0
      // normalizar a [-1, 1] según la escala de recompensas usada
      const usesSigned = this.opts.originalBug || !this.opts.heavyRollouts
      const value = usesSigned ? q : q * 2 - 1
      const ev: ColumnEval = { value: Math.max(-1, Math.min(1, value)), share: ch.visits / total, raw: ch.visits }
      if (ch.proven === 1) ev.outcome = { type: 'win' }
      else if (ch.proven === -1) ev.outcome = { type: 'loss' }
      if (ch.proven !== 0) ev.value = ch.proven
      columns[ch.move] = ev
    }
    const pv: number[] = []
    let n: Node | undefined = root
    let depth = 0
    while (n && n.children.length) {
      n = n.children.reduce((a, b) => (b.visits > a.visits ? b : a))
      if (n.visits < 2) break
      pv.push(n.move)
      depth++
    }
    const info: ThinkInfo = { columns, nodes: iterations, elapsedMs: elapsed, depth, pv }
    if (root.proven === -1) info.verdict = { type: 'win' }
    else if (root.proven === 1) info.verdict = { type: 'loss' }
    return info
  }

  // ---------------- rollouts ----------------

  /** Rollout uniforme. Devuelve el ganador (0 = primer jugador, 1 = segundo) o -1 si tablas. */
  private randomRollout(p: Position): number {
    let cH = p.cH, cL = p.cL, mH = p.mH, mL = p.mL, moves = p.moves
    const rand = this.rand
    while (moves < CELLS) {
      let col: number
      let mvL = 0, mvH = 0
      while (true) {
        col = (rand() * WIDTH) | 0
        if (COL_HI[col]) {
          mvH = (mH + bottomMask(col)) & colMask(col)
          if (mvH) break
        } else {
          mvL = (mL + bottomMask(col)) & colMask(col)
          if (mvL) break
        }
      }
      if (hasAlignment(cH | mvH, cL | mvL)) return moves & 1
      cH ^= mH
      cL ^= mL
      mH |= mvH
      mL |= mvL
      moves++
    }
    return -1
  }

  /**
   * Rollout táctico (V5): gana si puede, bloquea si debe, nunca juega debajo
   * de una casilla ganadora del rival y prefiere el centro.
   */
  private heavyRollout(p: Position): number {
    let cH = p.cH, cL = p.cL, mH = p.mH, mL = p.mL, moves = p.moves
    const rand = this.rand
    while (moves < CELLS) {
      const posL = (mL + BOTTOM_LO) & BOARD_LO
      const posH = (mH + BOTTOM_HI) & BOARD_HI
      winningCells(cH, cL, mH, mL)
      if ((WIN.lo & posL) | (WIN.hi & posH)) return moves & 1
      winningCells(cH ^ mH, cL ^ mL, mH, mL)
      const oL = WIN.lo
      const oH = WIN.hi
      let candL = posL & oL
      let candH = posH & oH
      if (candL | candH) {
        // dos amenazas del rival: pierde el jugador al turno
        if ((candL & (candL - 1)) | (candH & (candH - 1)) || (candL && candH)) return (moves + 1) & 1
      } else {
        candL = posL & ~((oL >>> 1) | ((oH << 27) & M28))
        candH = posH & ~(oH >>> 1)
        if (!(candL | candH)) {
          candL = posL
          candH = posH
        }
      }
      // elegir columna ponderada hacia el centro
      let total = 0
      for (let c = 0; c < WIDTH; c++) {
        if ((COL_HI[c] ? candH : candL) & colMask(c)) total += CENTER_WEIGHT[c]
      }
      let r = rand() * total
      let mvL = 0, mvH = 0
      for (let c = 0; c < WIDTH; c++) {
        const half = COL_HI[c] ? candH : candL
        const bits = half & colMask(c)
        if (!bits) continue
        r -= CENTER_WEIGHT[c]
        if (r < 0) {
          if (COL_HI[c]) mvH = bits
          else mvL = bits
          break
        }
      }
      if (!(mvL | mvH)) {
        // redondeo: tomar la última candidata
        for (let c = WIDTH - 1; c >= 0; c--) {
          const bits = (COL_HI[c] ? candH : candL) & colMask(c)
          if (bits) {
            if (COL_HI[c]) mvH = bits
            else mvL = bits
            break
          }
        }
      }
      cH ^= mH
      cL ^= mL
      mH |= mvH
      mL |= mvL
      moves++
    }
    return -1
  }
}

export const createV0Original = () =>
  new MctsEngine('v0-original', { originalBug: true, heavyRollouts: false, solver: false, rootTactics: 'v0', exploration: 1.414 })
export const createV0 = () =>
  new MctsEngine('v0', { originalBug: false, heavyRollouts: false, solver: false, rootTactics: 'v0', exploration: 1.414 })
export const createV5 = () =>
  new MctsEngine('v5', { originalBug: false, heavyRollouts: true, solver: true, rootTactics: 'v5', exploration: 0.9 })
