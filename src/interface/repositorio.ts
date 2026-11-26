import { popularDadosFicticios } from '../dados-ficticios'
import { criarRepositorioIndexedDB } from '../persistencia/indexeddb'

/** Instância única do armazenamento local usada pela interface. */
export const repositorio = criarRepositorioIndexedDB()

let semeadura: Promise<void> | undefined

/**
 * Garante que o banco local tenha dados. Memoizado: evita semear duas vezes
 * quando o React executa efeitos duas vezes em desenvolvimento.
 */
export function garantirDadosIniciais(): Promise<void> {
  semeadura ??= (async () => {
    const { cadastros } = await repositorio.carregar()
    if (cadastros.contas.length === 0) await popularDadosFicticios(repositorio)
  })()
  return semeadura
}
