import { useEffect, useState } from 'react'
import { EngineClient } from '../engine/client'

/** Un cliente de motor (worker) por componente, liberado al desmontar. */
export function useEngineClient(): EngineClient {
  const [client] = useState(() => new EngineClient())
  useEffect(() => () => client.dispose(), [client])
  return client
}

export const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms))
