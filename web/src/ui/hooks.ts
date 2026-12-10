import { useReducedMotion } from 'motion/react'
import { useEffect, useState } from 'react'
import { EngineClient } from '../engine/client'
import { motionTokens } from './motion'

/** Un cliente de motor (worker) por componente, liberado al desmontar. */
export function useEngineClient(): EngineClient {
  const [client] = useState(() => new EngineClient())
  useEffect(() => () => client.dispose(), [client])
  return client
}

export const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms))

/** Entrada/salida que pierde el desplazamiento con movimiento reducido (ECC useSafeMotion). */
export function useSafeMotion(distance: number = motionTokens.distance.md) {
  const reduce = useReducedMotion()
  const y = reduce ? 0 : distance
  return {
    initial: { opacity: 0, y },
    animate: { opacity: 1, y: 0 },
    exit: { opacity: 0, y: reduce ? 0 : -y / 2 },
  }
}
