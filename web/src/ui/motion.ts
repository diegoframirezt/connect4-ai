/**
 * Tokens de movimiento (patrón de ECC motion-foundations): todas las duraciones,
 * curvas y resortes salen de aquí para que la interfaz se mueva de forma coherente.
 */
export const motionTokens = {
  duration: {
    instant: 0.08,
    fast: 0.18,
    normal: 0.32,
    slow: 0.6,
  },
  easing: {
    smooth: [0.22, 1, 0.36, 1] as const,
    sharp: [0.4, 0, 0.2, 1] as const,
  },
  distance: { xs: 4, sm: 8, md: 16 },
  scale: { press: 0.96 },
}

export const springs = {
  snappy: { type: 'spring', stiffness: 380, damping: 32 } as const,
  gentle: { type: 'spring', stiffness: 170, damping: 24 } as const,
  bar: { type: 'spring', stiffness: 260, damping: 30 } as const,
}
