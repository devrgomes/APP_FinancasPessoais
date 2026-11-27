import { adicionarMeses, dataFechamento, dataVencimento, refDe, refFaturaDaCompra, type DataISO, type RefFatura } from './datas'
import { dividirEmParcelas, formatarBRL } from './dinheiro'
import type { Cartao, Evento, ParcelaPlanejada } from './tipos'

export interface Fatura {
  cartaoId: string
  ref: RefFatura
  fechamento: DataISO
  vencimento: DataISO
  valorTotal: number
  valorPago: number
  saldo: number
  /** paga: saldo zero · fechada: fechamento já ocorreu e há saldo · aberta: ciclo corrente · futura: ciclo ainda não iniciado */
  status: 'paga' | 'fechada' | 'aberta' | 'futura'
}

/** Gera as parcelas de uma compra, cada uma atribuída à fatura correspondente. */
export function planejarCompraCartao(
  cartao: Cartao,
  dataCompra: DataISO,
  valor: number,
  numeroParcelas: number,
): ParcelaPlanejada[] {
  const primeira = refFaturaDaCompra(dataCompra, cartao.diaFechamento)
  return dividirEmParcelas(valor, numeroParcelas).map((v, i) => ({
    faturaRef: adicionarMeses(primeira, i),
    valor: v,
  }))
}

/** Primeira fatura ainda não fechada na data de referência (o ciclo corrente). */
export function refAtual(cartao: Cartao, dataRef: DataISO): RefFatura {
  const ref = refDe(dataRef)
  return dataFechamento(ref, cartao.diaFechamento) > dataRef ? ref : adicionarMeses(ref, 1)
}

/**
 * Deriva as faturas de um cartão na data de referência.
 * Compras estornadas não contam; pagamentos reduzem o saldo da fatura correspondente.
 */
export function calcularFaturas(cartao: Cartao, eventos: Evento[], dataRef: DataISO): Fatura[] {
  const estornadas = new Set<string>()
  for (const e of eventos) {
    if (e.tipo === 'estorno_compra' && e.data <= dataRef) estornadas.add(e.compraId)
  }

  const totais = new Map<RefFatura, number>()
  const pagos = new Map<RefFatura, number>()
  for (const e of eventos) {
    if (e.data > dataRef) continue
    if (e.tipo === 'compra_cartao' && e.cartaoId === cartao.id && !estornadas.has(e.id)) {
      for (const p of e.parcelas) totais.set(p.faturaRef, (totais.get(p.faturaRef) ?? 0) + p.valor)
    } else if (e.tipo === 'pagamento_fatura' && e.cartaoId === cartao.id) {
      pagos.set(e.faturaRef, (pagos.get(e.faturaRef) ?? 0) + e.valor)
    }
  }

  const atual = refAtual(cartao, dataRef)
  const refs = [...new Set([...totais.keys(), ...pagos.keys()])].sort()
  return refs.map((ref) => {
    const valorTotal = totais.get(ref) ?? 0
    const valorPago = pagos.get(ref) ?? 0
    const saldo = valorTotal - valorPago
    let status: Fatura['status']
    if (saldo === 0) status = 'paga'
    else if (ref < atual) status = 'fechada'
    else if (ref === atual) status = 'aberta'
    else status = 'futura'
    return {
      cartaoId: cartao.id,
      ref,
      fechamento: dataFechamento(ref, cartao.diaFechamento),
      vencimento: dataVencimento(ref, cartao.diaVencimento),
      valorTotal,
      valorPago,
      saldo,
      status,
    }
  })
}

export function validarPagamento(
  cartao: Cartao,
  eventos: Evento[],
  faturaRef: RefFatura,
  valor: number,
  dataRef: DataISO,
): void {
  const fatura = calcularFaturas(cartao, eventos, dataRef).find((f) => f.ref === faturaRef)
  if (!fatura || fatura.saldo <= 0) throw new Error(`Fatura ${faturaRef} não possui saldo em aberto`)
  if (valor > fatura.saldo) {
    throw new Error(`Pagamento de ${formatarBRL(valor)} excede o saldo da fatura (${formatarBRL(fatura.saldo)})`)
  }
}

/** Simula o estorno: nenhuma fatura pode ficar com pagamento maior que o total. */
export function validarEstornoCompra(cartao: Cartao, eventos: Evento[], compraId: string, dataRef: DataISO): void {
  const simulado: Evento = { id: '__simulado__', data: dataRef, tipo: 'estorno_compra', compraId, valor: 0 }
  const faturas = calcularFaturas(cartao, [...eventos, simulado], dataRef)
  if (faturas.some((f) => f.saldo < 0)) {
    throw new Error(
      'Esta compra já tem parcelas pagas: a fatura ficaria com pagamento maior que o total. Estorne o pagamento da fatura antes.',
    )
  }
}
