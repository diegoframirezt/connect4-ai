import { Position } from './bitboard'

/** [columna, valor -1/0/1 (null = no demostrado), valor por columna (null = desconocido)] */
export type BookEntry = [move: number, value: number | null, columns: (number | null)[]]

/**
 * Formato compacto: clave canónica (base 36) -> 9 caracteres:
 * columna, valor y los 7 valores por columna ('w' gana, 'd' tablas, 'l' pierde, '.' desconocido).
 */
export interface BookData {
  entries: Record<string, string>
}

const ENC: Record<string, string> = { '1': 'w', '0': 'd', '-1': 'l', null: '.' }
const DEC: Record<string, number | null> = { w: 1, d: 0, l: -1, '.': null }

export function encodeEntry([move, value, cols]: BookEntry): string {
  return `${move}${ENC[String(value)]}${cols.map((v) => ENC[String(v)]).join('')}`
}

export function decodeEntry(s: string): BookEntry {
  return [Number(s[0]), DEC[s[1]], [...s.slice(2)].map((ch) => DEC[ch])]
}

export function mirrorEntry([move, value, cols]: BookEntry): BookEntry {
  return [6 - move, value, cols.slice().reverse()]
}

/** Clave canónica de una secuencia (la menor entre la posición y su espejo). */
export function canonicalKey(moves: readonly number[]): { key: string; mirrored: boolean } {
  const k = Position.fromMoves(moves).key()
  const km = Position.fromMoves(moves.map((c) => 6 - c)).key()
  return km < k ? { key: km.toString(36), mirrored: true } : { key: k.toString(36), mirrored: false }
}

/** Libro de aperturas con simetría de espejo. */
export class OpeningBook {
  private entries: Record<string, string>

  constructor(data: BookData) {
    this.entries = data.entries
  }

  get size(): number {
    return Object.keys(this.entries).length
  }

  lookup(moves: readonly number[]): BookEntry | undefined {
    const { key, mirrored } = canonicalKey(moves)
    const raw = this.entries[key]
    if (!raw) return undefined
    const e = decodeEntry(raw)
    return mirrored ? mirrorEntry(e) : e
  }
}
