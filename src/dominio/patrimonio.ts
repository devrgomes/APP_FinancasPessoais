import { calcularFaturas, refAtual } from './cartoes'
import { somarDias, type DataISO } from './datas'
import type { Cadastros, Evento } from './tipos'

export interface Snapshot {
  /** Soma dos saldos de todas as contas (inclui reservadas). */
  caixa: number
  caixaReservado: number
  investimentos: number
  bens: number
  ativos: number
  /** Saldo das faturas do ciclo corrente e anteriores ainda não pagas. */
  faturasAteAtual: number
  /** Parcelas ainda não pagas em faturas de ciclos futuros. */
  faturasFuturas: number
  dividas: number
  passivos: number
  patrimonioLiquido: number
}

/**
 * Saldo de cada conta na data de referência. Fonte única para o saldo das contas:
 * usada pelo patrimônio e pela regra de saldo suficiente nas despesas.
 */
export function saldosContas(cad: Cadastros, eventos: Evento[], dataRef: DataISO): Map<string, number> {
  const saldo = new Map<string, number>(cad.contas.map((c): [string, number] => [c.id, c.saldoInicial]))
  const soma = (chave: string, valor: number) => saldo.set(chave, (saldo.get(chave) ?? 0) + valor)

  for (const e of eventos) {
    if (e.data > dataRef) continue
    switch (e.tipo) {
      case 'receita':
        soma(e.contaId, e.valor)
        break
      case 'despesa':
        soma(e.contaId, -e.valor)
        break
      case 'transferencia':
        soma(e.origemId, -e.valor)
        soma(e.destinoId, e.valor)
        break
      case 'aporte':
        soma(e.contaId, -e.valor)
        break
      case 'resgate':
        soma(e.contaId, e.valorBruto - e.impostos)
        break
      case 'pagamento_fatura':
        soma(e.contaId, -e.valor)
        break
      case 'pagamento_divida':
        soma(e.contaId, -e.valor)
        break
      case 'estorno_lancamento':
        soma(e.contaId, e.naturezaOriginal === 'receita' ? -e.valor : e.valor)
        break
      default:
        // compras e estornos no cartão não movimentam conta
        break
    }
  }
  return saldo
}

/**
 * Patrimônio líquido na data de referência, por saldos (não por soma de impactos).
 * Compras no cartão entram como obrigação no momento da compra; pagamentos reduzem caixa e obrigação juntos.
 */
export function calcularSnapshot(cad: Cadastros, eventos: Evento[], dataRef: DataISO): Snapshot {
  const ev = eventos.filter((e) => e.data <= dataRef)
  const saldoContas = saldosContas(cad, ev, dataRef)
  const saldoInv = new Map<string, number>()
  const valorBens = new Map<string, number>(cad.bens.map((b): [string, number] => [b.id, b.valorInicial]))
  const saldoDividas = new Map<string, number>(cad.dividas.map((d): [string, number] => [d.id, d.saldoInicial]))
  const soma = (m: Map<string, number>, chave: string, valor: number) => m.set(chave, (m.get(chave) ?? 0) + valor)

  for (const e of ev) {
    switch (e.tipo) {
      case 'aporte':
        soma(saldoInv, e.investimentoId, e.valor)
        break
      case 'resgate':
        soma(saldoInv, e.investimentoId, -e.valorBruto)
        break
      case 'rendimento':
        soma(saldoInv, e.investimentoId, e.valor)
        break
      case 'valorizacao_bem':
        soma(valorBens, e.bemId, e.valor)
        break
      case 'pagamento_divida':
        soma(saldoDividas, e.dividaId, -e.valor)
        break
      default:
        break
    }
  }

  const total = (m: Map<string, number>) => [...m.values()].reduce((s, v) => s + v, 0)
  const caixa = total(saldoContas)
  const caixaReservado = cad.contas
    .filter((c) => c.reservada)
    .reduce((s, c) => s + (saldoContas.get(c.id) ?? 0), 0)
  const investimentos = total(saldoInv)
  const bens = total(valorBens)
  const ativos = caixa + investimentos + bens

  let faturasAteAtual = 0
  let faturasFuturas = 0
  for (const cartao of cad.cartoes) {
    const atual = refAtual(cartao, dataRef)
    for (const f of calcularFaturas(cartao, ev, dataRef)) {
      if (f.ref <= atual) faturasAteAtual += f.saldo
      else faturasFuturas += f.saldo
    }
  }

  const dividas = total(saldoDividas)
  const passivos = faturasAteAtual + faturasFuturas + dividas

  return {
    caixa,
    caixaReservado,
    investimentos,
    bens,
    ativos,
    faturasAteAtual,
    faturasFuturas,
    dividas,
    passivos,
    patrimonioLiquido: ativos - passivos,
  }
}

export interface Disponibilidade {
  /** Caixa livre, descontadas faturas em aberto e despesas previstas no período. */
  disponivelParaGastar: number
  /** Parcelas futuras já comprometidas, mostradas separadamente. */
  comprometimentoFuturo: number
}

export function calcularDisponibilidade(s: Snapshot, despesasPrevistas30d: number): Disponibilidade {
  return {
    disponivelParaGastar: s.caixa - s.caixaReservado - s.faturasAteAtual - despesasPrevistas30d,
    comprometimentoFuturo: s.faturasFuturas,
  }
}

export function somarDespesasPrevistas(
  previstas: { data: DataISO; valor: number }[],
  hoje: DataISO,
  dias = 30,
): number {
  const limite = somarDias(hoje, dias)
  return previstas.filter((p) => p.data >= hoje && p.data <= limite).reduce((s, p) => s + p.valor, 0)
}

export type GrupoImpacto = 'economia' | 'rendimento' | 'valorizacao' | 'neutro'

/** Efeito de cada evento sobre o patrimônio líquido e a qual componente da evolução ele pertence. */
export function impactoNoPatrimonio(e: Evento): { delta: number; grupo: GrupoImpacto } {
  switch (e.tipo) {
    case 'receita':
      return { delta: e.valor, grupo: 'economia' }
    case 'despesa':
      return { delta: -e.valor, grupo: 'economia' }
    case 'compra_cartao':
      return { delta: -e.valor, grupo: 'economia' }
    case 'estorno_compra':
      return { delta: e.valor, grupo: 'economia' }
    case 'estorno_lancamento':
      return { delta: e.naturezaOriginal === 'receita' ? -e.valor : e.valor, grupo: 'economia' }
    case 'rendimento':
      return { delta: e.valor, grupo: 'rendimento' }
    case 'resgate':
      return { delta: -e.impostos, grupo: 'rendimento' }
    case 'valorizacao_bem':
      return { delta: e.valor, grupo: 'valorizacao' }
    default:
      // aportes, resgates principais, transferências e pagamentos não alteram o patrimônio
      return { delta: 0, grupo: 'neutro' }
  }
}

export interface Evolucao {
  patrimonioInicial: number
  patrimonioFinal: number
  variacao: number
  /** Receitas menos despesas, incluindo compras no cartão no momento da compra. */
  dinheiroNovo: number
  /** Rendimentos brutos menos IOF e IR sobre resgates. */
  rendimentosLiquidos: number
  valorizacao: number
  /** Informativo: aportes no período (não alteram o patrimônio). */
  aportes: number
  /** Deve ser sempre zero: variação medida por saldos menos soma dos componentes. */
  diferencaDeConsistencia: number
}

export function calcularEvolucao(cad: Cadastros, eventos: Evento[], inicio: DataISO, fim: DataISO): Evolucao {
  const patrimonioInicial = calcularSnapshot(cad, eventos, inicio).patrimonioLiquido
  const patrimonioFinal = calcularSnapshot(cad, eventos, fim).patrimonioLiquido

  let dinheiroNovo = 0
  let rendimentosLiquidos = 0
  let valorizacao = 0
  let aportes = 0
  for (const e of eventos) {
    if (e.data <= inicio || e.data > fim) continue
    const { delta, grupo } = impactoNoPatrimonio(e)
    if (grupo === 'economia') dinheiroNovo += delta
    else if (grupo === 'rendimento') rendimentosLiquidos += delta
    else if (grupo === 'valorizacao') valorizacao += delta
    if (e.tipo === 'aporte') aportes += e.valor
  }

  const variacao = patrimonioFinal - patrimonioInicial
  return {
    patrimonioInicial,
    patrimonioFinal,
    variacao,
    dinheiroNovo,
    rendimentosLiquidos,
    valorizacao,
    aportes,
    diferencaDeConsistencia: variacao - (dinheiroNovo + rendimentosLiquidos + valorizacao),
  }
}
