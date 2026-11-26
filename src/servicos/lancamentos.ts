import type { DataISO } from '../dominio/datas'
import type { RepositorioFinanceiro } from '../repositorios/tipos'
import { criarServicoFinanceiro } from './financeiro'

export type FormaPagamento =
  | { tipo: 'conta'; contaId: string }
  | { tipo: 'cartao'; cartaoId: string; numeroParcelas: number }

/** Lançamento como o usuário descreve; o serviço traduz para os eventos do domínio. */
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
 * Traduz um lançamento para o serviço financeiro. Não há regra financeira aqui:
 * limite, parcelas, faturas e patrimônio são validados pelo domínio.
 */
export function criarServicoLancamentos(repo: RepositorioFinanceiro) {
  const servico = criarServicoFinanceiro(repo)

  return {
    async registrar(l: NovoLancamento): Promise<void> {
      if (!Number.isInteger(l.valor) || l.valor <= 0) throw new Error('Informe um valor maior que zero')

      if (l.natureza === 'receita') {
        if (l.pagamento.tipo !== 'conta') throw new Error('Receitas entram em uma conta')
        await servico.registrar({
          id: l.id,
          data: l.data,
          descricao: l.descricao,
          categoriaId: l.categoriaId,
          tipo: 'receita',
          contaId: l.pagamento.contaId,
          valor: l.valor,
        })
        return
      }

      if (l.pagamento.tipo === 'conta') {
        await servico.registrar({
          id: l.id,
          data: l.data,
          descricao: l.descricao,
          categoriaId: l.categoriaId,
          tipo: 'despesa',
          contaId: l.pagamento.contaId,
          valor: l.valor,
        })
        return
      }

      const n = l.pagamento.numeroParcelas
      if (!Number.isInteger(n) || n < 1) throw new Error('Número de parcelas inválido')
      await servico.registrarCompraCartao({
        id: l.id,
        cartaoId: l.pagamento.cartaoId,
        data: l.data,
        valor: l.valor,
        numeroParcelas: n,
        descricao: l.descricao,
        categoriaId: l.categoriaId,
      })
    },
  }
}
