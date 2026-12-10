import { AnimatePresence, motion, useReducedMotion } from 'motion/react'
import { useEffect } from 'react'
import { AboutPage } from './ui/AboutPage'
import { ArenaPage } from './ui/ArenaPage'
import { IconBoard, IconBook, IconChart, IconGitHub, IconVersus } from './ui/icons'
import { LabPage } from './ui/LabPage'
import { REPO_URL } from './ui/links'
import { motionTokens, springs } from './ui/motion'
import { PlayPage } from './ui/PlayPage'
import { Link } from './ui/Link'
import { ROUTES, useRoute, type Route } from './ui/router'

const TAB_ICONS: Record<Route, React.ComponentType<{ className?: string }>> = {
  jugar: IconBoard,
  arena: IconVersus,
  laboratorio: IconChart,
  'como-funciona': IconBook,
}

const TITLES: Record<Route, string> = {
  jugar: 'VictorIA · Conecta 4 contra la IA',
  arena: 'Arena · VictorIA',
  laboratorio: 'Laboratorio · VictorIA',
  'como-funciona': 'Cómo funciona · VictorIA',
}

function Logo() {
  return (
    <Link to="jugar" className="flex items-center gap-2.5 rounded-lg" aria-label="VictorIA, ir a jugar">
      <span className="grid size-8 grid-cols-2 gap-[3px] rounded-[10px] bg-board p-[5px] shadow-[inset_0_1px_0_rgb(255_255_255/0.25)]">
        <span className="rounded-full bg-ink" />
        <span className="rounded-full bg-red" />
        <span className="rounded-full bg-red" />
        <span className="rounded-full bg-amber" />
      </span>
      <span className="font-display text-[17px] font-semibold tracking-tight">VictorIA</span>
    </Link>
  )
}

export default function App() {
  const route = useRoute()
  const reduce = useReducedMotion()

  useEffect(() => {
    document.title = TITLES[route]
  }, [route])

  return (
    <div className="flex min-h-dvh flex-col pb-[calc(64px+env(safe-area-inset-bottom))] sm:pb-0">
      <header className="sticky top-0 z-40 short:static border-b border-white/[0.06] bg-ink/75 backdrop-blur-xl">
        <div className="mx-auto flex h-14 max-w-[1400px] items-center justify-between gap-4 px-4 sm:px-6">
          <Logo />
          <nav aria-label="Secciones" className="-mr-2 flex items-center gap-0.5">
            {ROUTES.map((r) => {
              const active = route === r.id
              return (
                <Link
                  key={r.id}
                  to={r.id}
                  aria-current={active ? 'page' : undefined}
                  className={`relative hidden shrink-0 rounded-lg px-3 py-2 text-sm transition-colors duration-150 sm:block ${active ? 'text-paper' : 'text-mist hover:text-paper'}`}
                >
                  {active && <motion.span layoutId="nav-pill" className="absolute inset-0 rounded-lg bg-ink-3" transition={reduce ? { duration: 0 } : springs.snappy} />}
                  <span className="relative">{r.label}</span>
                </Link>
              )
            })}
            <a
              href={REPO_URL}
              className="ml-1 grid size-9 shrink-0 place-items-center rounded-lg text-mist transition-colors duration-150 hover:bg-ink-3 hover:text-paper"
              aria-label="Código en GitHub"
              title="Código en GitHub"
            >
              <IconGitHub />
            </a>
          </nav>
        </div>
      </header>

      <AnimatePresence mode="wait" initial={false}>
        <motion.main
          key={route}
          className="flex-1"
          initial={reduce ? { opacity: 0 } : { opacity: 0, y: motionTokens.distance.sm }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, transition: { duration: motionTokens.duration.fast } }}
          transition={{ duration: motionTokens.duration.normal, ease: motionTokens.easing.smooth }}
        >
          {route === 'jugar' && <PlayPage />}
          {route === 'arena' && <ArenaPage />}
          {route === 'laboratorio' && <LabPage />}
          {route === 'como-funciona' && <AboutPage />}
        </motion.main>
      </AnimatePresence>

      {/* pestañas inferiores en el teléfono, al alcance del pulgar */}
      <nav
        aria-label="Secciones"
        className="fixed inset-x-0 bottom-0 z-40 grid grid-cols-4 border-t border-white/[0.08] bg-ink/85 pb-[env(safe-area-inset-bottom)] backdrop-blur-xl sm:hidden"
      >
        {ROUTES.map((r) => {
          const active = route === r.id
          const Icon = TAB_ICONS[r.id]
          return (
            <Link
              key={r.id}
              to={r.id}
              aria-current={active ? 'page' : undefined}
              className={`relative flex h-16 flex-col items-center justify-center gap-1 text-[11px] transition-colors duration-150 ${active ? 'text-paper' : 'text-mist'}`}
            >
              {active && (
                <motion.span layoutId="tab-indicator" className="absolute top-0 h-[3px] w-10 rounded-b-full bg-amber" transition={reduce ? { duration: 0 } : springs.snappy} />
              )}
              <motion.span
                className={`transition-colors duration-150 ${active ? 'text-amber' : ''}`}
                initial={false}
                animate={{ scale: active && !reduce ? 1.1 : 1, y: active && !reduce ? -1 : 0 }}
                transition={springs.snappy}
              >
                <Icon className="size-[22px]" />
              </motion.span>
              {r.label}
            </Link>
          )
        })}
      </nav>

      <footer className="border-t border-white/[0.06]">
        <div className="mx-auto flex max-w-[1400px] flex-col gap-2 px-4 py-6 text-sm text-mist sm:flex-row sm:items-center sm:justify-between sm:px-6">
          <p>Proyecto de clase hecho en equipo, reescrito y ampliado por Diego Ramírez.</p>
          <a className="-my-2 self-start py-2 sm:self-auto text-paper underline decoration-white/25 underline-offset-4 transition-colors hover:decoration-paper" href={REPO_URL}>
            Ver el código en GitHub
          </a>
        </div>
      </footer>
    </div>
  )
}
