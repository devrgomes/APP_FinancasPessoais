import { describe, it, expect } from 'vitest'
import { calcularFaturas } from '../dominio/cartoes'
import { calcularDisponibilidade, calcularEvolucao, calcularSnapshot } from '../dominio/patrimonio'
import type { Cadastros } from '../dominio/tipos'
import { criarRepositorioMemoria } from '../persistencia/memoria'
import { criarServicoFinanceiro } from '../servicos/financeiro'

/**
 * Testes de consistência patrimonial: fluxos completos pelo serviço, verificando o patrimônio
 * antes e depois de cada operação. Erros de duplicidade costumam aparecer aqui, mesmo quando
 * cada função isolada parece correta.
 */

const BASE: Cadastros = {
  contas: [
    { id: 'corrente', nome: 'Conta corrente', reservada: false, saldoInicial: 1000000 },
    { id: 'reserva', nome: 'Reserva', reservada: true, saldoInicial: 0 },
  ],
  cartoes: [
    { id: 'visa', nome: 'Visa', banco: 'Banco A', bandeira: 'Visa', limite: 5000000, diaFechamento: 10, diaVencimento: 20 },
  ],
  investimentos: [{ id: 'cdb', nome: 'CDB', categoria: 'CDB', instituicao: 'Banco B', isentoIR: false }],
  bens: [{ id: 'carro', nome: 'Carro', valorInicial: 0 }],
  dividas: [],
}

function ambiente(cadastros: Cadastros = BASE) {
  const repo = criarRepositorioMemoria(cadastros)
  const servico = criarServicoFinanceiro(repo)

  async function estado(data: string) {
    const { cadastros: c, eventos } = await repo.carregar()
    return calcularSnapshot(c, eventos, data)
  }
  async function evolucao(inicio: string, fim: string) {
    const { cadastros: c, eventos } = await repo.carregar()
    return calcularEvolucao(c, eventos, inicio, fim)
  }
  return { repo, servico, estado, evolucao }
}

describe('consistência patrimonial: cartão de crédito', () => {
  it('compra à vista: patrimônio cai uma vez e o caixa não muda', async () => {
    const a = ambiente()
    expect((await a.estado('2026-03-04')).patrimonioLiquido).toBe(1000000)

    await a.servico.registrarCompraCartao({ id: 'c1', cartaoId: 'visa', data: '2026-03-05', valor: 300000, numeroParcelas: 1 })

    const depois = await a.estado('2026-03-05')
    expect(depois.caixa).toBe(1000000)
    expect(depois.passivos).toBe(300000)
    expect(depois.patrimonioLiquido).toBe(700000)
  })

  it('compra parcelada: patrimônio cai pelo total; disponível vê só a fatura atual; futuro fica separado', async () => {
    const a = ambiente()
    await a.servico.registrarCompraCartao({ id: 'c2', cartaoId: 'visa', data: '2026-03-05', valor: 300000, numeroParcelas: 10 })

    const s = await a.estado('2026-03-05')
    expect(s.patrimonioLiquido).toBe(700000)

    const d = calcularDisponibilidade(s, 0)
    expect(d.disponivelParaGastar).toBe(970000) // 1.000,00 - 30,00 da fatura atual
    expect(d.comprometimentoFuturo).toBe(270000) // 9 parcelas de R$ 30,00
  })

  it('compra atravessando meses: parcelas nas faturas certas, sem alterar o patrimônio além do total', async () => {
    const a = ambiente()
    await a.servico.registrarCompraCartao({ id: 'c3', cartaoId: 'visa', data: '2026-03-15', valor: 100000, numeroParcelas: 3 })

    const { cadastros, eventos } = await a.repo.carregar()
    const faturas = calcularFaturas(cadastros.cartoes[0], eventos, '2026-03-15')
    expect(faturas.map((f) => [f.ref, f.valorTotal])).toEqual([
      ['2026-04', 33334],
      ['2026-05', 33333],
      ['2026-06', 33333],
    ])
    expect(faturas.map((f) => f.status)).toEqual(['aberta', 'futura', 'futura'])
    expect((await a.estado('2026-03-15')).patrimonioLiquido).toBe(900000)
  })

  it('fechamento e pagamento: o pagamento não reduz o patrimônio novamente', async () => {
    const a = ambiente()
    await a.servico.registrarCompraCartao({ id: 'c4', cartaoId: 'visa', data: '2026-03-05', valor: 300000, numeroParcelas: 1 })

    expect((await a.estado('2026-03-12')).patrimonioLiquido).toBe(700000) // fatura já fechada

    await a.servico.registrar({
      id: 'p1',
      data: '2026-03-15',
      tipo: 'pagamento_fatura',
      cartaoId: 'visa',
      contaId: 'corrente',
      faturaRef: '2026-03',
      valor: 300000,
    })

    const depois = await a.estado('2026-03-15')
    expect(depois.caixa).toBe(700000)
    expect(depois.passivos).toBe(0)
    expect(depois.patrimonioLiquido).toBe(700000)

    const evo = await a.evolucao('2026-02-28', '2026-03-31')
    expect(evo.dinheiroNovo).toBe(-300000) // a despesa aparece uma única vez
    expect(evo.diferencaDeConsistencia).toBe(0)
  })

  it('pagamento parcial: reduz o saldo, não altera o patrimônio, e rejeita valor acima do saldo', async () => {
    const a = ambiente()
    await a.servico.registrarCompraCartao({ id: 'c5', cartaoId: 'visa', data: '2026-03-05', valor: 300000, numeroParcelas: 1 })
    await a.servico.registrar({
      id: 'p2',
      data: '2026-03-15',
      tipo: 'pagamento_fatura',
      cartaoId: 'visa',
      contaId: 'corrente',
      faturaRef: '2026-03',
      valor: 100000,
    })

    expect((await a.estado('2026-03-15')).patrimonioLiquido).toBe(700000)
    expect((await a.estado('2026-03-15')).passivos).toBe(200000)

    await expect(
      a.servico.registrar({
        id: 'p3',
        data: '2026-03-16',
        tipo: 'pagamento_fatura',
        cartaoId: 'visa',
        contaId: 'corrente',
        faturaRef: '2026-03',
        valor: 250000,
      }),
    ).rejects.toThrow(/excede/)

    await a.servico.registrar({
      id: 'p4',
      data: '2026-03-16',
      tipo: 'pagamento_fatura',
      cartaoId: 'visa',
      contaId: 'corrente',
      faturaRef: '2026-03',
      valor: 200000,
    })
    const { cadastros, eventos } = await a.repo.carregar()
    expect(calcularFaturas(cadastros.cartoes[0], eventos, '2026-03-16')[0].status).toBe('paga')
  })

  it('estorno: reverte o patrimônio e a despesa; não pode ser repetido', async () => {
    const a = ambiente()
    await a.servico.registrarCompraCartao({ id: 'c6', cartaoId: 'visa', data: '2026-03-05', valor: 300000, numeroParcelas: 1 })
    await a.servico.estornarCompra({ id: 'e1', compraId: 'c6', data: '2026-03-06' })

    const s = await a.estado('2026-03-06')
    expect(s.patrimonioLiquido).toBe(1000000)
    expect(s.passivos).toBe(0)

    const evo = await a.evolucao('2026-02-28', '2026-03-31')
    expect(evo.dinheiroNovo).toBe(0)
    expect(evo.diferencaDeConsistencia).toBe(0)

    await expect(a.servico.estornarCompra({ id: 'e2', compraId: 'c6', data: '2026-03-07' })).rejects.toThrow(/já estornada/)
    await expect(a.servico.estornarCompra({ id: 'e3', compraId: 'inexistente', data: '2026-03-07' })).rejects.toThrow(
      /não encontrada/,
    )
  })

  it('estorno após pagamento integral: rejeitado para não gerar saldo credor', async () => {
    const a = ambiente()
    await a.servico.registrarCompraCartao({ id: 'c7', cartaoId: 'visa', data: '2026-03-05', valor: 300000, numeroParcelas: 1 })
    await a.servico.registrar({
      id: 'p7',
      data: '2026-03-15',
      tipo: 'pagamento_fatura',
      cartaoId: 'visa',
      contaId: 'corrente',
      faturaRef: '2026-03',
      valor: 300000,
    })
    await expect(a.servico.estornarCompra({ id: 'e7', compraId: 'c7', data: '2026-03-16' })).rejects.toThrow(
      /pagamento maior que o total/,
    )
  })

  it('compra acima do limite do cartão é rejeitada', async () => {
    const a = ambiente()
    await expect(
      a.servico.registrarCompraCartao({ id: 'c8', cartaoId: 'visa', data: '2026-03-05', valor: 6000000, numeroParcelas: 1 }),
    ).rejects.toThrow(/limite/)
  })
})

describe('consistência patrimonial: contas, investimentos e bens', () => {
  it('transferência entre contas próprias não altera o patrimônio nem a disponibilidade total', async () => {
    const a = ambiente()
    await a.servico.registrar({
      id: 't1',
      data: '2026-03-02',
      tipo: 'transferencia',
      origemId: 'corrente',
      destinoId: 'reserva',
      valor: 200000,
    })

    const s = await a.estado('2026-03-02')
    expect(s.patrimonioLiquido).toBe(1000000)
    expect(s.caixa).toBe(1000000)
    expect(s.caixaReservado).toBe(200000)
    expect(calcularDisponibilidade(s, 0).disponivelParaGastar).toBe(800000)
  })

  it('aporte, rendimento e resgate com IR: cada componente vai para o lugar certo', async () => {
    const a = ambiente()
    await a.servico.registrar({ id: 'a1', data: '2026-03-01', tipo: 'aporte', contaId: 'corrente', investimentoId: 'cdb', valor: 200000 })
    expect((await a.estado('2026-03-01')).patrimonioLiquido).toBe(1000000)

    await a.servico.registrar({ id: 'y1', data: '2026-03-31', tipo: 'rendimento', investimentoId: 'cdb', valor: 5000 })
    expect((await a.estado('2026-03-31')).patrimonioLiquido).toBe(1005000)

    // aplicado em 01/03, resgatado em 30/04 (60 dias): sem IOF, IR de 22,5% sobre R$ 50,00
    await a.servico.resgatar({
      id: 'rs1',
      contaId: 'corrente',
      investimentoId: 'cdb',
      dataAplicacao: '2026-03-01',
      principal: 200000,
      valorBruto: 205000,
      data: '2026-04-30',
    })

    const s = await a.estado('2026-04-30')
    expect(s.investimentos).toBe(0)
    expect(s.caixa).toBe(1003875)
    expect(s.patrimonioLiquido).toBe(1003875)

    const evo = await a.evolucao('2026-02-28', '2026-04-30')
    expect(evo.dinheiroNovo).toBe(0)
    expect(evo.rendimentosLiquidos).toBe(3875)
    expect(evo.aportes).toBe(200000)
    expect(evo.diferencaDeConsistencia).toBe(0)
  })

  it('valorização e desvalorização de bens alteram o patrimônio e aparecem separadas', async () => {
    const a = ambiente({ ...BASE, bens: [{ id: 'carro', nome: 'Carro', valorInicial: 2000000 }] })
    await a.servico.registrar({ id: 'v1', data: '2026-03-10', tipo: 'valorizacao_bem', bemId: 'carro', valor: -100000 })
    await a.servico.registrar({ id: 'v2', data: '2026-03-20', tipo: 'valorizacao_bem', bemId: 'carro', valor: 50000 })

    expect((await a.estado('2026-03-31')).patrimonioLiquido).toBe(2950000)
    const evo = await a.evolucao('2026-02-28', '2026-03-31')
    expect(evo.valorizacao).toBe(-50000)
    expect(evo.dinheiroNovo).toBe(0)
    expect(evo.diferencaDeConsistencia).toBe(0)
  })

  it('pagamento de dívida: reduz caixa e dívida juntos, sem alterar o patrimônio', async () => {
    const a = ambiente({ ...BASE, dividas: [{ id: 'emp', nome: 'Empréstimo', saldoInicial: 500000 }] })
    expect((await a.estado('2026-03-01')).patrimonioLiquido).toBe(500000)

    await a.servico.registrar({
      id: 'd1',
      data: '2026-03-10',
      tipo: 'pagamento_divida',
      contaId: 'corrente',
      dividaId: 'emp',
      valor: 100000,
    })

    const s = await a.estado('2026-03-10')
    expect(s.dividas).toBe(400000)
    expect(s.patrimonioLiquido).toBe(500000)
  })
})

describe('consistência patrimonial: sequência mista', () => {
  it('após misturar todas as operações, a evolução fecha em zero em cada etapa e no total', async () => {
    const a = ambiente()
    const s = a.servico

    await s.registrar({ id: 'r1', data: '2026-03-02', tipo: 'receita', contaId: 'corrente', valor: 500000 })
    await s.registrar({ id: 'd1', data: '2026-03-25', tipo: 'despesa', contaId: 'corrente', valor: 20000 })
    await s.registrarCompraCartao({ id: 'k1', cartaoId: 'visa', data: '2026-03-05', valor: 100000, numeroParcelas: 1 })
    await s.estornarCompra({ id: 'x1', compraId: 'k1', data: '2026-03-06' })
    await s.registrarCompraCartao({ id: 'k2', cartaoId: 'visa', data: '2026-03-15', valor: 300000, numeroParcelas: 3 })
    await s.registrar({
      id: 'p1',
      data: '2026-04-12',
      tipo: 'pagamento_fatura',
      cartaoId: 'visa',
      contaId: 'corrente',
      faturaRef: '2026-04',
      valor: 40000,
    })
    await s.registrar({ id: 'a1', data: '2026-03-20', tipo: 'aporte', contaId: 'corrente', investimentoId: 'cdb', valor: 200000 })
    await s.registrar({ id: 'y1', data: '2026-03-31', tipo: 'rendimento', investimentoId: 'cdb', valor: 3000 })
    await s.resgatar({
      id: 'rs1',
      contaId: 'corrente',
      investimentoId: 'cdb',
      dataAplicacao: '2026-03-20',
      principal: 200000,
      valorBruto: 203000,
      data: '2026-05-10',
    })
    await s.registrar({ id: 'v1', data: '2026-04-01', tipo: 'valorizacao_bem', bemId: 'carro', valor: 80000 })
    await s.registrar({
      id: 't1',
      data: '2026-04-05',
      tipo: 'transferencia',
      origemId: 'corrente',
      destinoId: 'reserva',
      valor: 50000,
    })

    // em cada data de evento, a variação por saldos deve ser igual à soma dos componentes
    for (const data of ['2026-03-02', '2026-03-06', '2026-03-15', '2026-03-31', '2026-04-12', '2026-05-10']) {
      const evo = await a.evolucao('2025-12-31', data)
      expect(evo.diferencaDeConsistencia).toBe(0)
    }

    const final = await a.estado('2026-12-31')
    expect(final.patrimonioLiquido).toBe(1262325)
    expect(final.caixa).toBe(1442325)
    expect(final.passivos).toBe(260000)

    const evo = await a.evolucao('2025-12-31', '2026-12-31')
    expect(evo.dinheiroNovo).toBe(180000) // 500.000 - 20.000 - 300.000; o estorno anula a compra de R$ 1.000
    expect(evo.rendimentosLiquidos).toBe(2325) // 3.000 - 675 de IR
    expect(evo.valorizacao).toBe(80000)
    expect(evo.diferencaDeConsistencia).toBe(0)
  })
})
