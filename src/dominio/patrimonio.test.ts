import { describe, it, expect } from 'vitest'
import { calcularDisponibilidade, calcularEvolucao, calcularSnapshot, somarDespesasPrevistas } from './patrimonio'
import type { Cadastros, Evento } from './tipos'

const CAD: Cadastros = {
  contas: [
    { id: 'corrente', nome: 'Corrente', reservada: false, saldoInicial: 1000000 },
    { id: 'reserva', nome: 'Reserva', reservada: true, saldoInicial: 0 },
  ],
  cartoes: [],
  investimentos: [{ id: 'cdb', nome: 'CDB', categoria: 'CDB', instituicao: 'Banco B', isentoIR: false }],
  bens: [],
  dividas: [],
}

describe('patrimônio líquido', () => {
  it('é ativos menos obrigações', () => {
    const cad: Cadastros = { ...CAD, dividas: [{ id: 'emp', nome: 'Empréstimo', saldoInicial: 300000 }] }
    const s = calcularSnapshot(cad, [], '2026-03-01')
    expect(s.ativos).toBe(1000000)
    expect(s.passivos).toBe(300000)
    expect(s.patrimonioLiquido).toBe(700000)
  })

  it('exemplo: R$ 10.000 + R$ 1.000 de economia + R$ 120 de rendimento = R$ 11.120, sem contar a transferência', () => {
    const eventos: Evento[] = [
      { id: 'r1', data: '2026-03-02', tipo: 'receita', contaId: 'corrente', valor: 100000 },
      { id: 't1', data: '2026-03-10', tipo: 'transferencia', origemId: 'corrente', destinoId: 'reserva', valor: 50000 },
      { id: 'y1', data: '2026-03-31', tipo: 'rendimento', investimentoId: 'cdb', valor: 12000 },
    ]
    const evo = calcularEvolucao(CAD, eventos, '2026-02-28', '2026-03-31')
    expect(evo.patrimonioInicial).toBe(1000000)
    expect(evo.patrimonioFinal).toBe(1112000)
    expect(evo.variacao).toBe(112000)
    expect(evo.dinheiroNovo).toBe(100000)
    expect(evo.rendimentosLiquidos).toBe(12000)
    expect(evo.diferencaDeConsistencia).toBe(0)
  })
})

describe('disponibilidade', () => {
  it('desconta reservas e despesas previstas, e mostra o comprometimento futuro à parte', () => {
    const cad: Cadastros = {
      ...CAD,
      contas: [
        { id: 'corrente', nome: 'Corrente', reservada: false, saldoInicial: 1000000 },
        { id: 'reserva', nome: 'Reserva', reservada: true, saldoInicial: 200000 },
      ],
    }
    const s = calcularSnapshot(cad, [], '2026-03-31')
    const d = calcularDisponibilidade(s, 50000)
    expect(s.patrimonioLiquido).toBe(1200000)
    expect(d.disponivelParaGastar).toBe(950000)
    expect(d.comprometimentoFuturo).toBe(0)
  })

  it('soma apenas despesas previstas dentro de 30 dias', () => {
    const previstas = [
      { data: '2026-03-10', valor: 50000 },
      { data: '2026-05-01', valor: 99999 },
    ]
    expect(somarDespesasPrevistas(previstas, '2026-03-05', 30)).toBe(50000)
  })
})
