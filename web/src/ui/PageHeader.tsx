/** Encabezado de las páginas secundarias (Jugar usa uno compacto propio). */
export function PageHeader({ title, sub, compact }: { title: string; sub: string; compact?: boolean }) {
  return (
    <div className={`mx-auto max-w-[1400px] px-4 sm:px-6 ${compact ? 'pt-6 pb-5 lg:pt-8' : 'pt-10 pb-8 lg:pt-14'}`}>
      <h1 className={`max-w-[24ch] font-display leading-[1.08] font-semibold tracking-tight ${compact ? 'text-2xl sm:text-[1.75rem]' : 'text-3xl sm:text-4xl lg:text-[2.75rem]'}`}>
        {title}
      </h1>
      <p className={`max-w-[62ch] text-mist ${compact ? 'mt-2 text-[15px]' : 'mt-3 text-base sm:text-lg'}`}>{sub}</p>
    </div>
  )
}
