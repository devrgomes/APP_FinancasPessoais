import { calcularFaturas, planejarCompraCartao, validarEstornoCompra, validarPagamento } from './cartoes'
import { diasEntre } from './datas'
import { calcularResgate } from './impostos'
import type { Cadastros, Evento } from './tipos'

const DATA_VALIDA = /^\d{4}-\d{2}-\d{2}$/

const CADASTROS_FEMININOS = new Set(['Conta', 'Conta de origem', 'Conta de destino', 'Dívida'])

function encontrar<T extends { id: string }>(lista: T[], id: string, rotulo: string): T {
  const item = lista.find((i) => i.id === id)
  if (!item) {
    const participio = CADASTROS_FEMININOS.has(rotulo) ? 'encontrada' : 'encontrado'
    throw new Error(`${rotulo} não ${participio}: ${id}`)
  }
  return item
}

function exigirPositivo(valor: number, campo: string): void {
  if (!Number.isInteger(valor) || valor <= 0) throw new Error(`${campo} deve ser um valor positivo em centavos`)
}

function exigirNaoNulo(valor: number, campo: string): void {
  if (!Number.isInteger(valor) || valor === 0) throw new Error(`${campo} deve ser um valor inteiro diferente de zero`)
}

/** Valida um evento antes de ele ser gravado. Lança erro com mensagem legível se algo estiver inconsistente. */
export function validarEvento(cad: Cadastros, eventos: Evento[], e: Evento): void {
  if (!e.id) throw new Error('Evento sem identificador')
  if (eventos.some((x) => x.id === e.id)) throw new Error(`Identificador já utilizado: ${e.id}`)
  if (!DATA_VALIDA.test(e.data)) throw new Error(`Data inválida: ${e.data}`)

  switch (e.tipo) {
    case 'receita':
    case 'despesa':
      exigirPositivo(e.valor, 'Valor')
      encontrar(cad.contas, e.contaId, 'Conta')
      return

    case 'compra_cartao': {
      exigirPositivo(e.valor, 'Valor da compra')
      const cartao = encontrar(cad.cartoes, e.cartaoId, 'Cartão')
      const esperado = planejarCompraCartao(cartao, e.data, e.valor, e.parcelas.length)
      const confere =
        esperado.length === e.parcelas.length &&
        esperado.every((p, i) => p.faturaRef === e.parcelas[i].faturaRef && p.valor === e.parcelas[i].valor)
      if (!confere) throw new Error('Parcelas não conferem com o plano do cartão')
      const usado = calcularFaturas(cartao, eventos, e.data).reduce((s, f) => s + f.saldo, 0)
      if (usado + e.valor > cartao.limite) throw new Error('Compra excede o limite disponível do cartão')
      return
    }

    case 'estorno_compra': {
      const compra = eventos.find(
        (x): x is Extract<Evento, { tipo: 'compra_cartao' }> => x.id === e.compraId && x.tipo === 'compra_cartao',
      )
      if (!compra) throw new Error(`Compra não encontrada: ${e.compraId}`)
      if (eventos.some((x) => x.tipo === 'estorno_compra' && x.compraId === e.compraId)) {
        throw new Error('Compra já estornada')
      }
      if (e.valor !== compra.valor) throw new Error('Valor do estorno difere do valor da compra')
      validarEstornoCompra(encontrar(cad.cartoes, compra.cartaoId, 'Cartão'), eventos, e.compraId, e.data)
      return
    }

    case 'pagamento_fatura':
      exigirPositivo(e.valor, 'Valor do pagamento')
      encontrar(cad.contas, e.contaId, 'Conta')
      validarPagamento(encontrar(cad.cartoes, e.cartaoId, 'Cartão'), eventos, e.faturaRef, e.valor, e.data)
      return

    case 'transferencia':
      exigirPositivo(e.valor, 'Valor')
      encontrar(cad.contas, e.origemId, 'Conta de origem')
      encontrar(cad.contas, e.destinoId, 'Conta de destino')
      if (e.origemId === e.destinoId) throw new Error('Origem e destino devem ser contas diferentes')
      return

    case 'aporte':
      exigirPositivo(e.valor, 'Valor')
      encontrar(cad.contas, e.contaId, 'Conta')
      encontrar(cad.investimentos, e.investimentoId, 'Investimento')
      return

    case 'resgate': {
      exigirPositivo(e.valorBruto, 'Valor bruto')
      if (!Number.isInteger(e.principal) || e.principal < 0) throw new Error('Principal inválido')
      if (!DATA_VALIDA.test(e.dataAplicacao) || e.dataAplicacao > e.data) {
        throw new Error('Data de aplicação inválida ou posterior ao resgate')
      }
      encontrar(cad.contas, e.contaId, 'Conta')
      const inv = encontrar(cad.investimentos, e.investimentoId, 'Investimento')
      const r = calcularResgate({
        valorBruto: e.valorBruto,
        principal: e.principal,
        dias: diasEntre(e.dataAplicacao, e.data),
        isentoIR: inv.isentoIR,
      })
      if (r.iof + r.ir !== e.impostos) throw new Error('Impostos informados não conferem com o cálculo de IOF e IR')
      return
    }

    case 'rendimento':
      exigirNaoNulo(e.valor, 'Rendimento')
      encontrar(cad.investimentos, e.investimentoId, 'Investimento')
      return

    case 'valorizacao_bem':
      exigirNaoNulo(e.valor, 'Variação de valor')
      encontrar(cad.bens, e.bemId, 'Bem')
      return

    case 'pagamento_divida':
      exigirPositivo(e.valor, 'Valor')
      encontrar(cad.contas, e.contaId, 'Conta')
      encontrar(cad.dividas, e.dividaId, 'Dívida')
      return
  }
}
