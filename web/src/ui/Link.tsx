import { navigate, type Route } from './router'

/** Enlace interno: navegación sin recargar, pero con href real (abrir en otra pestaña funciona). */
export function Link({ to, className, children, ...rest }: { to: Route; className?: string; children: React.ReactNode } & React.AnchorHTMLAttributes<HTMLAnchorElement>) {
  return (
    <a
      href={`/${to}`}
      className={className}
      onClick={(e) => {
        if (e.metaKey || e.ctrlKey || e.shiftKey || e.button !== 0) return
        e.preventDefault()
        navigate(to)
      }}
      {...rest}
    >
      {children}
    </a>
  )
}
