import { motion, useReducedMotion } from 'motion/react'
import { useId } from 'react'
import { springs } from './motion'

const press = 'transition-[transform,background-color,color,opacity,box-shadow] duration-150 ease-out active:scale-[0.96] disabled:active:scale-100'

export function Segmented<T extends string | number>({
  label,
  value,
  options,
  onChange,
}: {
  label: string
  value: T
  options: { value: T; label: string }[]
  onChange: (v: T) => void
}) {
  const id = useId()
  const reduce = useReducedMotion()
  return (
    <fieldset>
      <legend className="mb-2 text-[13px] text-mist">{label}</legend>
      <div className="flex rounded-[12px] bg-ink/80 p-1 ring-1 ring-white/[0.05]">
        {options.map((o) => {
          const on = o.value === value
          return (
            <button
              key={String(o.value)}
              type="button"
              aria-pressed={on}
              onClick={() => onChange(o.value)}
              className={`relative min-h-9 flex-1 rounded-[8px] px-2 text-sm transition-colors duration-150 ${on ? 'font-medium text-paper' : 'text-mist hover:text-paper'}`}
            >
              {on && (
                <motion.span
                  layoutId={`seg-${id}`}
                  className="absolute inset-0 rounded-[8px] bg-ink-4 shadow-[inset_0_1px_0_rgb(255_255_255/0.08)]"
                  transition={reduce ? { duration: 0 } : springs.snappy}
                />
              )}
              <span className="relative">{o.label}</span>
            </button>
          )
        })}
      </div>
    </fieldset>
  )
}

export function Toggle({ label, hint, checked, onChange }: { label: string; hint?: string; checked: boolean; onChange: (v: boolean) => void }) {
  const id = useId()
  const reduce = useReducedMotion()
  return (
    <div className="flex items-center justify-between gap-4">
      <label htmlFor={id} className="cursor-pointer text-sm">
        {label}
        {hint && <span className="mt-0.5 block text-[13px] text-mist">{hint}</span>}
      </label>
      <button
        id={id}
        type="button"
        role="switch"
        aria-checked={checked}
        onClick={() => onChange(!checked)}
        className={`relative h-7 w-12 shrink-0 rounded-full transition-colors duration-200 ${checked ? 'bg-win' : 'bg-ink-4'}`}
      >
        <motion.span
          className="absolute top-1 left-1 size-5 rounded-full bg-paper shadow-[0_1px_3px_rgb(0_0_0/0.35)]"
          initial={false}
          animate={{ x: checked ? 20 : 0 }}
          whileTap={reduce ? undefined : { scaleX: 1.15 }}
          transition={reduce ? { duration: 0 } : springs.snappy}
        />
      </button>
    </div>
  )
}

export function Button({
  children,
  onClick,
  disabled,
  variant = 'ghost',
  icon,
  className = '',
  label,
}: {
  children: React.ReactNode
  onClick: () => void
  disabled?: boolean
  variant?: 'primary' | 'ghost' | 'quiet'
  icon?: React.ReactNode
  className?: string
  /** nombre completo para lectores de pantalla y tooltip, cuando el texto visible es corto */
  label?: string
}) {
  const look =
    variant === 'primary'
      ? 'bg-paper text-ink hover:bg-white shadow-[0_8px_24px_-10px_rgb(238_240_250/0.6)]'
      : variant === 'quiet'
        ? 'text-mist hover:bg-ink-3 hover:text-paper'
        : 'bg-ink-3 text-paper ring-1 ring-white/[0.06] hover:bg-ink-4'
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      aria-label={label}
      title={label}
      className={`inline-flex min-h-10 items-center justify-center gap-2 rounded-[12px] px-4 text-sm font-medium disabled:opacity-35 ${press} ${look} ${className}`}
    >
      {icon}
      {children}
    </button>
  )
}
