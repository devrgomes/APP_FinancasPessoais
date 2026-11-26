import { planejarCompraCartao } from '../dominio/cartoes'
import { diasEntre, type DataISO } from '../dominio/datas'
import { calcularResgate } from '../dominio/impostos'
import type { Evento } from '../dominio/tipos'
import { validarEvento } from '../dominio/validacao'
import type { RepositorioFinanceiro } from '../repositorios/tipos'

/** Casos de uso: monta eventos, valida contra o estado atual e grava. */
export function criarServicoFinanceiro(repo: RepositorioFinanceiro) {
  async function registrar(evento: Evento): Promise<void> {
    const { cadastros, eventos } = await repo.carregar()
    validarEvento(cadastros, eventos, evento)
    await repo.adicionarEvento(evento)
  }

  return {
    registrar,

    /** Compra no cartão: gera as parcelas e registra a despesa no momento da compra. */
    async registrarCompraCartao(input: {
      id: string
      cartaoId: string
      data: DataISO
      valor: number
      numeroParcelas: number
      descricao?: string
      categoriaId?: string
    }): Promise<void> {
      const { cadastros } = await repo.carregar()
      const cartao = cadastros.cartoes.find((c) => c.id === input.cartaoId)
      if (!cartao) throw new Error(`Cartão não encontrado: ${input.cartaoId}`)
      const parcelas = planejarCompraCartao(cartao, input.data, input.valor, input.numeroParcelas)
      await registrar({
        id: input.id,
        data: input.data,
        descricao: input.descricao,
        categoriaId: input.categoriaId,
        tipo: 'compra_cartao',
        cartaoId: input.cartaoId,
        valor: input.valor,
        parcelas,
      })
    },

    /** Estorno: reverte uma compra inteira, usando o valor original registrado. */
    async estornarCompra(input: { id: string; compraId: string; data: DataISO; descricao?: string }): Promise<void> {
      const { eventos } = await repo.carregar()
      const compra = eventos.find(
        (x): x is Extract<Evento, { tipo: 'compra_cartao' }> => x.id === input.compraId && x.tipo === 'compra_cartao',
      )
      if (!compra) throw new Error(`Compra não encontrada: ${input.compraId}`)
      await registrar({
        id: input.id,
        data: input.data,
        descricao: input.descricao,
        tipo: 'estorno_compra',
        compraId: input.compraId,
        valor: compra.valor,
      })
    },

    /** Resgate: calcula IOF e IR a partir da data da aplicação escolhida (lote). */
    async resgatar(input: {
      id: string
      contaId: string
      investimentoId: string
      dataAplicacao: DataISO
      principal: number
      valorBruto: number
      data: DataISO
      descricao?: string
    }): Promise<void> {
      const { cadastros } = await repo.carregar()
      const inv = cadastros.investimentos.find((i) => i.id === input.investimentoId)
      if (!inv) throw new Error(`Investimento não encontrado: ${input.investimentoId}`)
      const r = calcularResgate({
        valorBruto: input.valorBruto,
        principal: input.principal,
        dias: diasEntre(input.dataAplicacao, input.data),
        isentoIR: inv.isentoIR,
      })
      await registrar({
        id: input.id,
        data: input.data,
        descricao: input.descricao,
        tipo: 'resgate',
        contaId: input.contaId,
        investimentoId: input.investimentoId,
        dataAplicacao: input.dataAplicacao,
        valorBruto: input.valorBruto,
        principal: input.principal,
        impostos: r.iof + r.ir,
      })
    },
  }
}
