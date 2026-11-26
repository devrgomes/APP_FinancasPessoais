import type { Cadastros, Evento } from '../dominio/tipos'
import type { RepositorioFinanceiro } from '../repositorios/tipos'

/** Adaptador em memória: usado nos testes e como referência de comportamento. */
export function criarRepositorioMemoria(cadastros: Cadastros, eventos: Evento[] = []): RepositorioFinanceiro {
  let estadoCadastros = cadastros
  const lista = [...eventos]
  return {
    async carregar() {
      return { cadastros: estadoCadastros, eventos: [...lista] }
    },
    async adicionarEvento(evento) {
      lista.push(evento)
    },
    async salvarCadastros(novos) {
      estadoCadastros = novos
    },
  }
}
