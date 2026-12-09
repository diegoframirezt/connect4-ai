import { useEffect, useState } from 'react'

export const ROUTES = [
  { id: 'jugar', label: 'Jugar' },
  { id: 'arena', label: 'Arena' },
  { id: 'laboratorio', label: 'Laboratorio' },
  { id: 'como-funciona', label: 'Cómo funciona' },
] as const
export type Route = (typeof ROUTES)[number]['id']

function parse(): Route {
  // enlaces viejos con hash (#/arena) siguen funcionando
  const legacy = window.location.hash.match(/^#\/?([\w-]+)/)?.[1]
  const seg = legacy ?? window.location.pathname.replace(/^\/+|\/+$/g, '').split('/')[0]
  return (ROUTES.find((r) => r.id === seg)?.id ?? 'jugar') as Route
}

export function navigate(to: Route) {
  if (parse() === to && !window.location.hash) return
  window.history.pushState(null, '', `/${to}`)
  window.dispatchEvent(new PopStateEvent('popstate'))
  window.scrollTo({ top: 0 })
}

export function useRoute(): Route {
  const [route, setRoute] = useState<Route>(parse)
  useEffect(() => {
    if (window.location.hash) window.history.replaceState(null, '', `/${parse()}`)
    const on = () => setRoute(parse())
    window.addEventListener('popstate', on)
    return () => window.removeEventListener('popstate', on)
  }, [])
  return route
}
