export type Tema = 'escuro' | 'claro'

export const CHAVE_TEMA = 'financas.tema'

/** Escuro é o padrão; apenas o valor "claro" salvo altera a escolha. */
export function resolverTema(valorSalvo: string | null | undefined): Tema {
  return valorSalvo === 'claro' ? 'claro' : 'escuro'
}

export function lerTemaSalvo(): string | null {
  try {
    return localStorage.getItem(CHAVE_TEMA)
  } catch {
    return null
  }
}

export function aplicarTema(tema: Tema): void {
  document.documentElement.classList.toggle('dark', tema === 'escuro')
  try {
    localStorage.setItem(CHAVE_TEMA, tema)
  } catch {
    // armazenamento indisponível: o tema vale apenas para a sessão atual
  }
}
