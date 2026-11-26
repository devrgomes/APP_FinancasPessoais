import type { Cadastros, Evento } from '../dominio/tipos'

/** Contrato de persistência. Serviços e interface não conhecem o armazenamento concreto. */
export interface RepositorioFinanceiro {
  carregar(): Promise<{ cadastros: Cadastros; eventos: Evento[] }>
  adicionarEvento(evento: Evento): Promise<void>
  salvarCadastros(cadastros: Cadastros): Promise<void>
  /** Apaga cadastros e eventos. Usado para restaurar os dados fictícios. */
  limparTudo(): Promise<void>
}
