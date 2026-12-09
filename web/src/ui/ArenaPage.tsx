import { useCallback, useEffect, useMemo, useState } from 'react'
import { ALL_ENGINES } from '../engine/registry'
import type { EngineId, ThinkInfo } from '../engine/types'
import { Board } from './Board'
import { Button, Segmented, Toggle } from './controls'
import { sleep, useEngineClient } from './hooks'
import { ENGINE_META } from './engines'
import { EvalStrip } from './EvalStrip'
import { replay } from './game'
import { MindPanel } from './MindPanel'

function EnginePicker({ label, value, onChange, dot }: { label: string; value: EngineId; onChange: (id: EngineId) => void; dot: string }) {
  return (
    <label className="block">
      <span className="mb-1.5 flex items-center gap-2 text-xs text-mist">
        <span className={`size-2.5 rounded-full ${dot}`} />
        {label}
      </span>
      <select
        value={value}
        onChange={(e) => onChange(e.target.value as EngineId)}
        className="w-full rounded-xl border border-white/10 bg-ink px-3 py-2 text-sm text-paper"
      >
        {ALL_ENGINES.map((id) => (
          <option key={id} value={id}>
            {ENGINE_META[id].name}
          </option>
        ))}
      </select>
    </label>
  )
}

function randomOpening(): number[] {
  return [Math.floor(Math.random() * 7), Math.floor(Math.random() * 7)]
}

export function ArenaPage() {
  const client = useEngineClient()
  const [red, setRed] = useState<EngineId>('v4')
  const [amber, setAmber] = useState<EngineId>('minimax')
  const [timeMs, setTimeMs] = useState(400)
  const [randomStart, setRandomStart] = useState(true)
  const [moves, setMoves] = useState<number[]>([])
  const [running, setRunning] = useState(false)
  const [infos, setInfos] = useState<[ThinkInfo | null, ThinkInfo | null]>([null, null])
  const [tally, setTally] = useState({ red: 0, amber: 0, draw: 0 })
  const [stepOnce, setStepOnce] = useState(false)

  const game = useMemo(() => replay(moves), [moves])
  const over = game.winner !== null
  const mover = game.toMove
  const active = running || stepOnce

  const reset = useCallback(
    (opening?: number[]) => {
      client.cancel()
      client.newGame()
      setRunning(false)
      setStepOnce(false)
      setInfos([null, null])
      setMoves(opening ?? (randomStart ? randomOpening() : []))
    },
    [client, randomStart],
  )

  useEffect(() => {
    if (!active || over) return
    let alive = true
    const engine = mover === 0 ? red : amber
    const t0 = performance.now()
    client
      .think(engine, moves, timeMs, (info) => {
        if (alive) setInfos((prev) => (mover === 0 ? [info, prev[1]] : [prev[0], info]))
      })
      .then(async (res) => {
        await sleep(Math.max(0, 300 - (performance.now() - t0)))
        if (!alive) return
        setInfos((prev) => (mover === 0 ? [res.info, prev[1]] : [prev[0], res.info]))
        setStepOnce(false)
        setMoves((m) => [...m, res.move])
      })
      .catch(() => {})
    return () => {
      alive = false
      client.cancel()
    }
  }, [active, over, mover, red, amber, moves, timeMs, client])

  // contar resultados
  useEffect(() => {
    if (game.winner === null) return
    setRunning(false)
    setTally((t) => (game.winner === -1 ? { ...t, draw: t.draw + 1 } : game.winner === 0 ? { ...t, red: t.red + 1 } : { ...t, amber: t.amber + 1 }))
  }, [game.winner])

  const last = moves.length ? moves[moves.length - 1] : null
  const lastMove: [number, number] | null = last === null ? null : [game.heights[last] - 1, last]
  const current = infos[mover]
  const names = [ENGINE_META[red].name, ENGINE_META[amber].name]

  let status = ''
  if (game.winner === -1) status = 'Tablas.'
  else if (game.winner !== null) status = `Gana ${names[game.winner]}.`
  else if (running) status = `Piensa ${names[mover]}…`
  else status = moves.length ? 'En pausa.' : 'Listo para empezar.'

  const swap = () => {
    setRed(amber)
    setAmber(red)
    setTally((t) => ({ red: t.amber, amber: t.red, draw: t.draw }))
    reset()
  }

  return (
    <div className="mx-auto grid max-w-[1320px] gap-6 px-4 pb-16 sm:px-6 lg:grid-cols-[280px_minmax(0,1fr)_280px] lg:gap-8">
      <aside className="order-2 space-y-4 lg:order-1">
        <div className="space-y-4 rounded-2xl border border-white/8 p-5">
          <EnginePicker label="Coral (empieza)" value={red} onChange={(id) => { setRed(id); reset() }} dot="bg-red" />
          <EnginePicker label="Ámbar" value={amber} onChange={(id) => { setAmber(id); reset() }} dot="bg-amber" />
          <Segmented
            label="Tiempo por jugada"
            value={timeMs}
            onChange={setTimeMs}
            options={[
              { value: 150, label: '0,15 s' },
              { value: 400, label: '0,4 s' },
              { value: 1500, label: '1,5 s' },
            ]}
          />
          <Toggle label="Primeras dos jugadas al azar" checked={randomStart} onChange={setRandomStart} />
          <div className="flex flex-wrap gap-2 pt-1">
            {over ? (
              <Button variant="primary" onClick={() => { reset(); setRunning(true) }}>
                Otra partida
              </Button>
            ) : (
              <Button variant="primary" onClick={() => setRunning((r) => !r)}>
                {running ? 'Pausar' : moves.length ? 'Seguir' : 'Empezar'}
              </Button>
            )}
            <Button onClick={() => setStepOnce(true)} disabled={running || over || stepOnce}>
              Una jugada
            </Button>
            <Button onClick={swap}>Invertir colores</Button>
          </div>
        </div>
        <MindPanel title={`Mente de ${names[0]}`} info={infos[0]} thinking={active && mover === 0 && !over} mover={0} emptyText="Aún no ha jugado." />
      </aside>

      <section className="order-1 lg:order-2" aria-label="Partida entre motores">
        <EvalStrip columns={current?.columns ?? Array(7).fill(null)} best={current?.bestMove} />
        <div className="-mt-2">
          <Board grid={game.grid} heights={game.heights} lastMove={lastMove} line={game.line} interactive={null} />
        </div>
        <p className="mt-3 text-center font-display text-base" role="status">
          {status}
        </p>
        <dl className="tabular mx-auto mt-4 grid max-w-md grid-cols-3 gap-2 text-center">
          <div className="rounded-xl bg-ink-2 py-2">
            <dt className="truncate px-2 text-xs text-mist">{names[0]}</dt>
            <dd className="font-display text-xl text-red">{tally.red}</dd>
          </div>
          <div className="rounded-xl bg-ink-2 py-2">
            <dt className="text-xs text-mist">Tablas</dt>
            <dd className="font-display text-xl text-draw">{tally.draw}</dd>
          </div>
          <div className="rounded-xl bg-ink-2 py-2">
            <dt className="truncate px-2 text-xs text-mist">{names[1]}</dt>
            <dd className="font-display text-xl text-amber">{tally.amber}</dd>
          </div>
        </dl>
      </section>

      <aside className="order-3">
        <MindPanel title={`Mente de ${names[1]}`} info={infos[1]} thinking={active && mover === 1 && !over} mover={1} emptyText="Aún no ha jugado." />
      </aside>
    </div>
  )
}
