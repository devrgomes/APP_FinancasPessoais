import { calcularFaturas, planejarCompraCartao, validarEstornoCompra, validarPagamento } from './cartoes'
import { diasEntre } from './datas'
import { formatarBRL } from './dinheiro'
import { calcularResgate } from './impostos'
import { VALOR_MAXIMO } from './limites'
import { saldosContas } from './patrimonio'
import type { Cadastros, Evento } from './tipos'

const DATA_VALIDA = /^\d{4}-\d{2}-\d{2}$/

// Cadastros femininos: a mensagem concorda em gênero com o nome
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

function exigirAteLimite(valor: number): void {
  if (valor > VALOR_MAXIMO) throw new Error(`Valor acima do limite de ${formatarBRL(VALOR_MAXIMO)}`)
}

/** Valida um evento antes de ele ser gravado. Lança erro com mensagem legível se algo estiver inconsistente. */
export function validarEvento(cad: Cadastros, eventos: Evento[], e: Evento): void {
  if (!e.id) throw new Error('Evento sem identificador')
  if (eventos.some((x) => x.id === e.id)) throw new Error(`Identificador já utilizado: ${e.id}`)
  if (!DATA_VALIDA.test(e.data)) throw new Error(`Data inválida: ${e.data}`)

  if (e.substituiId !== undefined) {
    if (!eventos.some((x) => x.id === e.substituiId)) {
      throw new Error(`Lançamento substituído não encontrado: ${e.substituiId}`)
    }
    if (eventos.some((x) => x.substituiId === e.substituiId)) throw new Error('Este lançamento já foi corrigido')
  }

  switch (e.tipo) {
    case 'receita':
      exigirPositivo(e.valor, 'Valor')
      exigirAteLimite(e.valor)
      encontrar(cad.contas, e.contaId, 'Conta')
      return

    case 'despesa': {
      exigirPositivo(e.valor, 'Valor')
      exigirAteLimite(e.valor)
      const conta = encontrar(cad.contas, e.contaId, 'Conta')
      // regra de saldo: despesa à vista só sai de conta com saldo suficiente naquela data
      const saldo = saldosContas(cad, eventos, e.data).get(conta.id) ?? 0
      if (e.valor > saldo) {
        throw new Error(`Saldo insuficiente em ${conta.nome}: disponível ${formatarBRL(Math.max(saldo, 0))}`)
      }
      return
    }

    case 'compra_cartao': {
      exigirPositivo(e.valor, 'Valor da compra')
      exigirAteLimite(e.valor)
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
      if (eventos.some((x) => x.substituiId === e.compraId)) throw new Error('Esta compra já foi corrigida')
      if (e.data < compra.data) throw new Error('Estorno não pode ser anterior ao lançamento original')
      if (e.valor !== compra.valor) throw new Error('Valor do estorno difere do valor da compra')
      validarEstornoCompra(encontrar(cad.cartoes, compra.cartaoId, 'Cartão'), eventos, e.compraId, e.data)
      return
    }

    case 'estorno_lancamento': {
      const original = eventos.find(
        (x): x is Extract<Evento, { tipo: 'receita' | 'despesa' }> =>
          x.id === e.lancamentoId && (x.tipo === 'receita' || x.tipo === 'despesa'),
      )
      if (!original) throw new Error(`Lançamento não encontrado: ${e.lancamentoId}`)
      if (
        eventos.some((x) => x.tipo === 'estorno_lancamento' && x.lancamentoId === e.lancamentoId) ||
        eventos.some((x) => x.substituiId === e.lancamentoId)
      ) {
        throw new Error('Este lançamento já foi excluído ou corrigido')
      }
      if (e.naturezaOriginal !== original.tipo) throw new Error('Natureza do estorno difere do lançamento original')
      if (e.contaId !== original.contaId || e.valor !== original.valor) {
        throw new Error('O estorno deve usar a mesma conta e o mesmo valor do lançamento original')
      }
      if (e.data < original.data) throw new Error('Estorno não pode ser anterior ao lançamento original')
      if (original.tipo === 'receita') {
        // estornar uma receita não pode deixar a conta negativa
        const conta = encontrar(cad.contas, e.contaId, 'Conta')
        const saldo = saldosContas(cad, eventos, e.data).get(conta.id) ?? 0
        if (e.valor > saldo) {
          throw new Error(`Saldo insuficiente para estornar esta receita: disponível ${formatarBRL(Math.max(saldo, 0))}`)
        }
      }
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
