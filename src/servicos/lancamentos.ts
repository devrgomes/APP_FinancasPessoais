import { planejarCompraCartao } from '../dominio/cartoes'
import type { DataISO } from '../dominio/datas'
import type { Cadastros, Evento } from '../dominio/tipos'
import { validarEvento } from '../dominio/validacao'
import type { RepositorioFinanceiro } from '../repositorios/tipos'

export type FormaPagamento =
  | { tipo: 'conta'; contaId: string }
  | { tipo: 'cartao'; cartaoId: string; numeroParcelas: number }

/** Lançamento como o usuário descreve; é traduzido para um evento do domínio. */
export interface NovoLancamento {
  id: string
  natureza: 'receita' | 'despesa'
  /** Valor em centavos. */
  valor: number
  descricao?: string
  categoriaId: string
  data: DataISO
  pagamento: FormaPagamento
}

/**
 * Traduz um lançamento para o evento do domínio. Não há regra financeira aqui:
 * saldo, limite e demais validações ficam no domínio.
 */
export function montarEvento(cad: Cadastros, l: NovoLancamento): Evento {
  if (!Number.isInteger(l.valor) || l.valor <= 0) throw new Error('Informe um valor maior que zero')
  const base = { id: l.id, data: l.data, descricao: l.descricao, categoriaId: l.categoriaId }

  if (l.natureza === 'receita') {
    if (l.pagamento.tipo !== 'conta') throw new Error('Receitas entram em uma conta')
    return { ...base, tipo: 'receita', contaId: l.pagamento.contaId, valor: l.valor }
  }

  if (l.pagamento.tipo === 'conta') {
    return { ...base, tipo: 'despesa', contaId: l.pagamento.contaId, valor: l.valor }
  }

  // extraído antes da callback: dentro de find() o estreitamento de l.pagamento se perde
  const { cartaoId, numeroParcelas: n } = l.pagamento
  if (!Number.isInteger(n) || n < 1) throw new Error('Número de parcelas inválido')
  const cartao = cad.cartoes.find((c) => c.id === cartaoId)
  if (!cartao) throw new Error(`Cartão não encontrado: ${cartaoId}`)
  return {
    ...base,
    tipo: 'compra_cartao',
    cartaoId: cartao.id,
    valor: l.valor,
    parcelas: planejarCompraCartao(cartao, l.data, l.valor, n),
  }
}

export function criarServicoLancamentos(repo: RepositorioFinanceiro) {
  return {
    async registrar(l: NovoLancamento): Promise<void> {
      const { cadastros, eventos } = await repo.carregar()
      const evento = montarEvento(cadastros, l)
      validarEvento(cadastros, eventos, evento)
      await repo.adicionarEvento(evento)
    },
  }
}
