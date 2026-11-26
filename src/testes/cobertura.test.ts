import { describe, it, expect } from 'vitest'
import { calcularDisponibilidade, calcularEvolucao, calcularSnapshot } from '../dominio/patrimonio'
import type { Cadastros } from '../dominio/tipos'
import { validarEvento } from '../dominio/validacao'
import { criarRepositorioMemoria } from '../persistencia/memoria'
import { criarServicoFinanceiro } from '../servicos/financeiro'

/**
 * Testes de cobertura complementar: estornos com parcelas e pagamentos parciais,
 * impostos no fluxo completo de resgate e disponibilidade com fatura fechada.
 */

const CADASTROS: Cadastros = {
  contas: [
    { id: 'corrente', nome: 'Conta corrente', reservada: false, saldoInicial: 1000000 },
    { id: 'reserva', nome: 'Reserva', reservada: true, saldoInicial: 0 },
  ],
  cartoes: [
    { id: 'visa', nome: 'Visa', banco: 'Banco A', bandeira: 'Visa', limite: 5000000, diaFechamento: 10, diaVencimento: 20 },
  ],
  investimentos: [{ id: 'cdb', nome: 'CDB', categoria: 'CDB', instituicao: 'Banco B', isentoIR: false }],
  bens: [],
  dividas: [],
}

function ambiente() {
  const repo = criarRepositorioMemoria(CADASTROS)
  const servico = criarServicoFinanceiro(repo)

  async function estado(data: string) {
    const { cadastros, eventos } = await repo.carregar()
    return calcularSnapshot(cadastros, eventos, data)
  }
  async function evolucao(inicio: string, fim: string) {
    const { cadastros, eventos } = await repo.carregar()
    return calcularEvolucao(cadastros, eventos, inicio, fim)
  }
  return { repo, servico, estado, evolucao }
}

describe('estornos com parcelas e pagamentos', () => {
  it('estorno de compra parcelada em 3 vezes remove todas as parcelas das faturas futuras', async () => {
    const a = ambiente()
    await a.servico.registrarCompraCartao({ id: 'c1', cartaoId: 'visa', data: '2026-03-15', valor: 300000, numeroParcelas: 3 })
    expect((await a.estado('2026-03-15')).passivos).toBe(300000)

    await a.servico.estornarCompra({ id: 'e1', compraId: 'c1', data: '2026-03-16' })

    const s = await a.estado('2026-03-16')
    expect(s.passivos).toBe(0)
    expect(s.faturasFuturas).toBe(0)
    expect(s.patrimonioLiquido).toBe(1000000)

    const evo = await a.evolucao('2026-02-28', '2026-03-31')
    expect(evo.dinheiroNovo).toBe(0)
    expect(evo.diferencaDeConsistencia).toBe(0)
  })

  it('estorno é permitido quando sobra saldo na fatura após o pagamento parcial', async () => {
    const a = ambiente()
    // duas compras no mesmo ciclo (fatura de março): R$ 3.000 e R$ 2.000
    await a.servico.registrarCompraCartao({ id: 'cA', cartaoId: 'visa', data: '2026-03-05', valor: 300000, numeroParcelas: 1 })
    await a.servico.registrarCompraCartao({ id: 'cB', cartaoId: 'visa', data: '2026-03-06', valor: 200000, numeroParcelas: 1 })
    // pagamento parcial de R$ 1.000 na fatura fechada
    await a.servico.registrar({
      id: 'p1',
      data: '2026-03-12',
      tipo: 'pagamento_fatura',
      cartaoId: 'visa',
      contaId: 'corrente',
      faturaRef: '2026-03',
      valor: 100000,
    })
    expect((await a.estado('2026-03-12')).patrimonioLiquido).toBe(500000)

    // estornar a compra de R$ 3.000: a fatura continua com R$ 2.000 de compra e R$ 1.000 pagos
    await a.servico.estornarCompra({ id: 'eA', compraId: 'cA', data: '2026-03-13' })

    const s = await a.estado('2026-03-13')
    expect(s.caixa).toBe(900000)
    expect(s.passivos).toBe(100000) // R$ 2.000 - R$ 1.000 pagos
    expect(s.patrimonioLiquido).toBe(800000)

    const evo = await a.evolucao('2026-02-28', '2026-03-31')
    expect(evo.dinheiroNovo).toBe(-200000) // só a compra B continua como despesa
    expect(evo.diferencaDeConsistencia).toBe(0)
  })
})

describe('impostos no fluxo completo de resgate', () => {
  it('resgate em 10 dias com IOF e IR: impostos são descontados do patrimônio', async () => {
    const a = ambiente()
    await a.servico.registrar({ id: 'a1', data: '2026-03-01', tipo: 'aporte', contaId: 'corrente', investimentoId: 'cdb', valor: 1000000 })
    await a.servico.registrar({ id: 'y1', data: '2026-03-05', tipo: 'rendimento', investimentoId: 'cdb', valor: 5000 })
    // resgate em 11/03: 10 dias após a aplicação -> IOF 66% de R$ 50 = R$ 33; IR 22,5% sobre R$ 17 = R$ 3,83
    await a.servico.resgatar({
      id: 'rs1',
      contaId: 'corrente',
      investimentoId: 'cdb',
      dataAplicacao: '2026-03-01',
      principal: 1000000,
      valorBruto: 1005000,
      data: '2026-03-11',
    })

    const { eventos } = await a.repo.carregar()
    const resgate = eventos.find((e) => e.id === 'rs1')
    if (!resgate || resgate.tipo !== 'resgate') throw new Error('resgate não gravado')
    expect(resgate.impostos).toBe(3683)

    const s = await a.estado('2026-03-11')
    expect(s.investimentos).toBe(0)
    expect(s.patrimonioLiquido).toBe(1001317)

    const evo = await a.evolucao('2026-02-28', '2026-03-31')
    expect(evo.rendimentosLiquidos).toBe(1317) // R$ 50,00 de rendimento - R$ 36,83 de impostos
    expect(evo.diferencaDeConsistencia).toBe(0)
  })

  it('resgate com prejuízo: não há IOF nem IR, e a perda aparece no patrimônio', async () => {
    const a = ambiente()
    await a.servico.registrar({ id: 'a1', data: '2026-03-01', tipo: 'aporte', contaId: 'corrente', investimentoId: 'cdb', valor: 1000000 })
    await a.servico.registrar({ id: 'y1', data: '2026-03-05', tipo: 'rendimento', investimentoId: 'cdb', valor: -20000 })
    await a.servico.resgatar({
      id: 'rs1',
      contaId: 'corrente',
      investimentoId: 'cdb',
      dataAplicacao: '2026-03-01',
      principal: 1000000,
      valorBruto: 980000,
      data: '2026-03-11',
    })

    const { eventos } = await a.repo.carregar()
    const resgate = eventos.find((e) => e.id === 'rs1')
    if (!resgate || resgate.tipo !== 'resgate') throw new Error('resgate não gravado')
    expect(resgate.impostos).toBe(0)

    expect((await a.estado('2026-03-11')).patrimonioLiquido).toBe(980000)
    const evo = await a.evolucao('2026-02-28', '2026-03-31')
    expect(evo.rendimentosLiquidos).toBe(-20000)
    expect(evo.diferencaDeConsistencia).toBe(0)
  })

  it('validação rejeita impostos informados que não conferem com o cálculo', () => {
    const base = {
      id: 'rs2',
      data: '2026-03-11',
      tipo: 'resgate' as const,
      contaId: 'corrente',
      investimentoId: 'cdb',
      dataAplicacao: '2026-03-01',
      valorBruto: 1005000,
      principal: 1000000,
    }
    expect(() => validarEvento(CADASTROS, [], { ...base, impostos: 1 })).toThrow(/não conferem/)
    expect(() => validarEvento(CADASTROS, [], { ...base, impostos: 3683 })).not.toThrow()
  })
})

describe('disponibilidade com fatura fechada', () => {
  it('fatura fechada e não paga reduz o disponível; o pagamento não reduz de novo', async () => {
    const a = ambiente()
    await a.servico.registrarCompraCartao({ id: 'c9', cartaoId: 'visa', data: '2026-03-05', valor: 300000, numeroParcelas: 1 })

    // fatura de março fechou em 10/03 e ainda não foi paga
    const antes = await a.estado('2026-03-12')
    expect(calcularDisponibilidade(antes, 0).disponivelParaGastar).toBe(700000) // R$ 10.000 - R$ 3.000 da fatura
    expect(calcularDisponibilidade(antes, 0).comprometimentoFuturo).toBe(0)

    await a.servico.registrar({
      id: 'p9',
      data: '2026-03-15',
      tipo: 'pagamento_fatura',
      cartaoId: 'visa',
      contaId: 'corrente',
      faturaRef: '2026-03',
      valor: 300000,
    })

    const depois = await a.estado('2026-03-15')
    expect(calcularDisponibilidade(depois, 0).disponivelParaGastar).toBe(700000) // caixa cai 3.000 e a dívida também
    expect(depois.patrimonioLiquido).toBe(700000)
  })
})
