import { motion, useReducedMotion, useSpring, useTransform, type Variants } from 'motion/react'
import { useEffect, type ComponentProps } from 'react'
import { useSafeMotion } from './hooks'
import { motionConfig, motionTokens, springs } from './motion'

const container: Variants = {
  hidden: {},
  shown: { transition: { staggerChildren: motionTokens.stagger.normal, delayChildren: motionTokens.stagger.tight } },
}

/**
 * Entrada orquestada de una página: sus bloques llegan uno tras otro.
 * Es el único momento de movimiento que no responde a una acción.
 */
export function Stagger({ className, children, as = 'div' }: { className?: string; children: React.ReactNode; as?: 'div' | 'ol' | 'dl' }) {
  const Tag = motion[as] as typeof motion.div
  const animate = motionConfig.shouldAnimate()
  return (
    <Tag className={className} variants={container} initial={animate ? 'hidden' : false} animate="shown">
      {children}
    </Tag>
  )
}

/** Bloque dentro de un <Stagger>. */
export function Reveal({
  className,
  children,
  as = 'div',
  ...rest
}: { className?: string; children: React.ReactNode; as?: 'div' | 'section' | 'aside' | 'li' | 'figure' } & Omit<ComponentProps<'div'>, 'ref' | 'children' | 'className'>) {
  const reduce = useReducedMotion()
  const Tag = motion[as] as typeof motion.div
  const item: Variants = {
    hidden: { opacity: 0, y: reduce ? 0 : motionTokens.distance.md },
    shown: { opacity: 1, y: 0, transition: reduce ? { duration: motionTokens.duration.fast } : springs.gentle },
  }
  return (
    <Tag className={className} variants={item} {...(rest as object)}>
      {children}
    </Tag>
  )
}

/** Aparece una sola vez al entrar en pantalla (regla: viewport once). */
export function InView({ className, children, delay = 0 }: { className?: string; children: React.ReactNode; delay?: number }) {
  const safe = useSafeMotion(motionTokens.distance.lg)
  const animate = motionConfig.shouldAnimate()
  return (
    <motion.div
      className={className}
      initial={animate ? safe.initial : false}
      whileInView={safe.animate}
      viewport={{ once: true, margin: '-80px' }}
      transition={{ duration: motionTokens.duration.slow, ease: motionTokens.easing.smooth, delay }}
    >
      {children}
    </motion.div>
  )
}

/**
 * Número que se acomoda con un resorte en vez de saltar. Cuando el valor baja
 * (una búsqueda nueva) salta directo: contar hacia atrás no significa nada.
 * Usa valores de motion, así que no vuelve a renderizar React en cada cuadro.
 */
export function AnimatedNumber({ value, format, className }: { value: number; format: (n: number) => string; className?: string }) {
  const reduce = useReducedMotion()
  const spring = useSpring(value, springs.count)
  const text = useTransform(spring, format)

  useEffect(() => {
    if (reduce || value < spring.get()) spring.jump(value)
    else spring.set(value)
  }, [value, reduce, spring])

  return <motion.span className={className}>{text}</motion.span>
}
