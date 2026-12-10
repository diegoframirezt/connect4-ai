/**
 * Sistema de movimiento (ECC motion-foundations). Toda duración, curva, distancia,
 * escala y resorte de la interfaz sale de aquí; los componentes no escriben números sueltos.
 */
export const motionTokens = {
  duration: {
    instant: 0.08,
    fast: 0.18,
    normal: 0.32,
    slow: 0.6,
    crawl: 1.0,
  },
  easing: {
    smooth: [0.22, 1, 0.36, 1] as const,
    sharp: [0.4, 0, 0.2, 1] as const,
    /** aceleración pura: algo que cae */
    fall: [0.55, 0, 1, 0.45] as const,
    linear: [0, 0, 1, 1] as const,
  },
  distance: { xs: 4, sm: 8, md: 16, lg: 24, xl: 48 },
  scale: { subtle: 0.98, press: 0.96, pop: 1.08 },
  /** intervalo entre elementos de una secuencia (regla: 0,05–0,10 s) */
  stagger: { tight: 0.05, normal: 0.07 },
}

export const springs = {
  snappy: { type: 'spring', stiffness: 380, damping: 32 } as const,
  gentle: { type: 'spring', stiffness: 170, damping: 24 } as const,
  instant: { type: 'spring', stiffness: 600, damping: 38 } as const,
  bar: { type: 'spring', stiffness: 260, damping: 30 } as const,
  /** números que se acomodan sin rebotar */
  count: { type: 'spring', stiffness: 90, damping: 22, restDelta: 0.5 } as const,
}

/**
 * Física de la ficha: cae con aceleración constante y rebota una vez contra la que tiene debajo.
 * Las unidades son las del SVG del tablero (una celda = 100).
 */
export const discPhysics = {
  /** unidades por s²: una caída de 6 filas tarda unos 0,4 s */
  gravity: 4200,
  /** altura del rebote como fracción de la caída, con tope */
  bounce: 0.045,
  maxBounce: 14,
  /** duración del rebote como fracción del tiempo de caída */
  bounceTime: 0.42,
}

/** Tiempo de caída de una ficha que recorre `dist` unidades. */
export function fallTime(dist: number) {
  return Math.sqrt((2 * Math.max(0, dist)) / discPhysics.gravity)
}

/** Secuencia de la victoria: cuándo empieza cada parte, en segundos desde la última ficha. */
export const winSequence = {
  /** las fichas ganadoras laten una tras otra */
  pulse: 0.5,
  /** la línea se dibuja encima */
  line: 0.75,
  /** la tarjeta de resultado entra cuando la línea ya está */
  card: 1.1,
}

/** Banderas de ejecución, seguras sin `window` (regla 8). */
export const motionConfig = {
  isLowEnd() {
    return typeof navigator !== 'undefined' && (navigator.hardwareConcurrency ?? 8) <= 4
  },
  prefersReduced() {
    return typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches
  },
  /** Las animaciones decorativas se omiten en equipos lentos; las esenciales solo con movimiento reducido. */
  shouldAnimate({ essential = false } = {}) {
    if (this.prefersReduced()) return false
    if (!essential && this.isLowEnd()) return false
    return true
  },
}
