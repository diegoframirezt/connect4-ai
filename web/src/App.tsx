import { useEffect, useState } from 'react'
import { AboutPage } from './ui/AboutPage'
import { ArenaPage } from './ui/ArenaPage'
import { LabPage } from './ui/LabPage'
import { PlayPage } from './ui/PlayPage'

const ROUTES = [
  { id: 'jugar', label: 'Jugar' },
  { id: 'arena', label: 'Arena' },
  { id: 'laboratorio', label: 'Laboratorio' },
  { id: 'como-funciona', label: 'Cómo funciona' },
] as const
type Route = (typeof ROUTES)[number]['id']

const REPO_URL = 'https://github.com/diegoframirezt/connect4-ai'

function currentRoute(): Route {
  const h = window.location.hash.replace('#/', '').replace('#', '')
  return (ROUTES.find((r) => r.id === h)?.id ?? 'jugar') as Route
}

const HEADLINES: Record<Route, { title: string; sub: string }> = {
  jugar: {
    title: 'Juega contra seis generaciones de IA',
    sub: 'Desde un MCTS escrito en clase hasta un solver que resuelve el juego. Sobre el tablero ves cómo evalúa cada columna mientras piensa.',
  },
  arena: {
    title: 'Ponlas a jugar entre ellas',
    sub: 'Elige dos motores y mira la partida jugada a jugada, con el razonamiento de cada uno.',
  },
  laboratorio: {
    title: 'Quién le gana a quién',
    sub: 'Un torneo de todos contra todos, con aperturas variadas y ambos colores. Incluye las versiones originales con sus bugs.',
  },
  'como-funciona': {
    title: 'De un proyecto de clase a jugar perfecto',
    sub: 'Qué hace cada algoritmo, qué falló en la primera versión y qué se mejoró.',
  },
}

export default function App() {
  const [route, setRoute] = useState<Route>(currentRoute)

  useEffect(() => {
    const onHash = () => {
      setRoute(currentRoute())
      window.scrollTo({ top: 0 })
    }
    window.addEventListener('hashchange', onHash)
    return () => window.removeEventListener('hashchange', onHash)
  }, [])

  const h = HEADLINES[route]

  return (
    <div className="min-h-dvh">
      <header className="mx-auto flex max-w-[1320px] flex-wrap items-center justify-between gap-x-8 gap-y-3 px-4 pt-5 pb-4 sm:px-6">
        <a href="#/jugar" className="flex items-center gap-2.5" aria-label="VictorIA, inicio">
          <span className="relative grid size-8 grid-cols-2 gap-0.5 rounded-lg bg-board p-1">
            <span className="rounded-full bg-ink" />
            <span className="rounded-full bg-red" />
            <span className="rounded-full bg-red" />
            <span className="rounded-full bg-amber" />
          </span>
          <span className="font-display text-lg font-semibold tracking-tight">VictorIA</span>
        </a>
        <nav aria-label="Secciones" className="-mx-1 flex gap-1 overflow-x-auto [scrollbar-width:none]">
          {ROUTES.map((r) => (
            <a
              key={r.id}
              href={`#/${r.id}`}
              aria-current={route === r.id ? 'page' : undefined}
              className={`shrink-0 rounded-lg px-3 py-1.5 text-sm transition-colors ${
                route === r.id ? 'bg-ink-3 text-paper' : 'text-mist hover:text-paper'
              }`}
            >
              {r.label}
            </a>
          ))}
          <a href={REPO_URL} className="shrink-0 rounded-lg px-3 py-1.5 text-sm text-mist hover:text-paper">
            Código
          </a>
        </nav>
      </header>

      <div className="mx-auto max-w-[1320px] px-4 pt-4 pb-6 sm:px-6 lg:pt-6">
        <h1 className="max-w-[22ch] font-display text-3xl leading-[1.1] font-semibold tracking-tight text-balance sm:text-4xl lg:text-[2.6rem]">{h.title}</h1>
        <p className="mt-3 max-w-[64ch] text-base text-mist">{h.sub}</p>
      </div>

      <main>
        {route === 'jugar' && <PlayPage />}
        {route === 'arena' && <ArenaPage />}
        {route === 'laboratorio' && <LabPage />}
        {route === 'como-funciona' && <AboutPage />}
      </main>

      <footer className="mx-auto max-w-[1320px] border-t border-white/8 px-4 py-8 text-sm text-mist sm:px-6">
        Proyecto original de inteligencia artificial hecho en equipo; motores reescritos en TypeScript y ampliados por Diego Ramírez.{' '}
        <a className="text-paper underline decoration-white/30 underline-offset-4 hover:decoration-paper" href={REPO_URL}>
          Ver el código en GitHub
        </a>
        .
      </footer>
    </div>
  )
}
