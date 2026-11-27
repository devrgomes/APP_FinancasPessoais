import { describe, it, expect } from 'vitest'
import { calcularFaturas } from '../dominio/cartoes'
import { situacaoDe } from '../dominio/lancamentos'
import { calcularEvolucao, calcularSnapshot } from '../dominio/patrimonio'
import type { Cadastros } from '../dominio/tipos'
import { criarRepositorioMemoria } from '../persistencia/memoria'
import { criarServicoFinanceiro } from './financeiro'
import { criarServicoLancamentos } from './lancamentos'
import { criarServicoCorrecoes } from './correcoes'

const CAD: Cadastros = {
  contas: [{ id: 'corrente', nome: 'Corrente', reservada: false, saldoInicial: 1000000 }],
  cartoes: [
    { id: 'visa', nome: 'Visa', banco: 'A', bandeira: 'Visa', limite: 500000000, diaFechamento: 5, diaVencimento: 15 },
  ],
  investimentos: [],
  bens: [],
  dividas: [],
}

const CAD_LIMITE_BAIXO: Cadastros = {
  ...CAD,
  cartoes: [{ ...CAD.cartoes[0], limite: 100000 }],
}

function ambiente(cad: Cadastros = CAD) {
  const repo = criarRepositorioMemoria(cad)
  const lancar = criarServicoLancamentos(repo)
  const fin = criarServicoFinanceiro(repo)
  const cor = criarServicoCorrecoes(repo)
  const estado = async () => repo.carregar()
  const snap = async (data: string) => {
    const { cadastros, eventos } = await repo.carregar()
    return calcularSnapshot(cadastros, eventos, data)
  }
  const evolucao = async (inicio: string, fim: string) => {
    const { cadastros, eventos } = await repo.carregar()
    return calcularEvolucao(cadastros, eventos, inicio, fim)
  }
  return { repo, lancar, fin, cor, estado, snap, evolucao }
}

const despesa = (id: string, valor: number, data: string) => ({
  id,
  natureza: 'despesa' as const,
  valor,
  categoriaId: 'alimentacao',
  data,
  pagamento: { tipo: 'conta' as const, contaId: 'corrente' },
})

const compra = (id: string, valor: number, data: string, parcelas: number) => ({
  id,
  natureza: 'despesa' as const,
  valor,
  categoriaId: 'vestuario',
  data,
  pagamento: { tipo: 'cartao' as const, cartaoId: 'visa', numeroParcelas: parcelas },
})

const pagamentoFatura = (id: string, faturaRef: string, valor: number, data: string) => ({
  id,
  data,
  tipo: 'pagamento_fatura' as const,
  cartaoId: 'visa',
  contaId: 'corrente',
  faturaRef,
  valor,
})

describe('exclusão por estorno', () => {
  it('excluir despesa à vista devolve o saldo e o patrimônio, preservando o registro', async () => {
    const a = ambiente()
    await a.lancar.registrar(despesa('d1', 30000, '2026-03-05'))
    await a.cor.excluir({ id: 'x1', lancamentoId: 'd1', data: '2026-03-06' })

    expect((await a.snap('2026-03-06')).caixa).toBe(1000000)
    expect((await a.snap('2026-03-06')).patrimonioLiquido).toBe(1000000)
    const { eventos } = await a.estado()
    expect(eventos.some((e) => e.id === 'd1')).toBe(true) // histórico preservado
    expect(situacaoDe(eventos, 'd1')).toBe('excluido')
    expect((await a.evolucao('2026-02-28', '2026-03-31')).dinheiroNovo).toBe(0)
  })

  it('não exclui o mesmo lançamento duas vezes', async () => {
    const a = ambiente()
    await a.lancar.registrar(despesa('d1', 30000, '2026-03-05'))
    await a.cor.excluir({ id: 'x1', lancamentoId: 'd1', data: '2026-03-06' })
    await expect(a.cor.excluir({ id: 'x2', lancamentoId: 'd1', data: '2026-03-07' })).rejects.toThrow(/já foi excluído/)
  })

  it('não permite excluir antes da data do lançamento original', async () => {
    const a = ambiente()
    await a.lancar.registrar(compra('c-data', 30000, '2026-03-10', 1))
    await expect(a.cor.excluir({ id: 'x3', lancamentoId: 'c-data', data: '2026-03-05' })).rejects.toThrow(/anterior/)
  })

  it('excluir compra à vista no cartão zera a obrigação', async () => {
    const a = ambiente()
    await a.lancar.registrar(compra('c1', 30000, '2026-03-03', 1))
    await a.cor.excluir({ id: 'x4', lancamentoId: 'c1', data: '2026-03-04' })
    const s = await a.snap('2026-03-04')
    expect(s.passivos).toBe(0)
    expect(s.patrimonioLiquido).toBe(1000000)
  })

  it('excluir compra parcelada sem pagamentos remove todas as parcelas, sem crédito', async () => {
    const a = ambiente()
    await a.lancar.registrar(compra('c3', 300000, '2026-03-15', 3))
    await a.cor.excluir({ id: 'x5', lancamentoId: 'c3', data: '2026-03-16' })
    const { cadastros, eventos } = await a.estado()
    expect(calcularFaturas(cadastros.cartoes[0], eventos, '2026-03-16')).toEqual([])
    expect((await a.snap('2026-03-16')).passivos).toBe(0)
    expect((await a.snap('2026-03-16')).patrimonioLiquido).toBe(1000000)
  })

  it('não exclui compra parcelada cuja fatura já foi paga, e não grava nada', async () => {
    const a = ambiente()
    await a.lancar.registrar(compra('c2', 200000, '2026-03-05', 2)) // 03: R$ 1.000 · 04: R$ 1.000
    await a.fin.registrar(pagamentoFatura('p1', '2026-03', 100000, '2026-03-12'))
    const antes = (await a.estado()).eventos.length
    const passivoAntes = (await a.snap('2026-03-13')).passivos

    await expect(a.cor.excluir({ id: 'x6', lancamentoId: 'c2', data: '2026-03-13' })).rejects.toThrow(/já tem parcelas pagas/)

    expect((await a.estado()).eventos.length).toBe(antes)
    expect((await a.snap('2026-03-13')).passivos).toBe(passivoAntes)
  })

  it('exclui compra com pagamento parcial sem gerar crédito na fatura', async () => {
    const a = ambiente()
    await a.lancar.registrar(compra('c4', 200000, '2026-03-05', 2)) // 03: R$ 1.000 · 04: R$ 1.000
    await a.lancar.registrar(compra('b4', 100000, '2026-03-04', 1)) // mesma fatura de março
    await a.fin.registrar(pagamentoFatura('p2', '2026-03', 100000, '2026-03-12')) // paga só metade da fatura

    await a.cor.excluir({ id: 'x7', lancamentoId: 'c4', data: '2026-03-13' })

    const { cadastros, eventos } = await a.estado()
    const faturas = calcularFaturas(cadastros.cartoes[0], eventos, '2026-03-13')
    expect(faturas.every((f) => f.saldo >= 0)).toBe(true) // nenhum crédito indevido
    expect(faturas.find((f) => f.ref === '2026-03')?.saldo).toBe(0) // o pagamento agora cobre só a compra b4
    expect((await a.snap('2026-03-13')).caixa).toBe(900000)
    expect((await a.snap('2026-03-13')).patrimonioLiquido).toBe(900000)
  })
})

describe('correção (edição por estorno + novo lançamento)', () => {
  it('corrigir despesa ajusta o saldo e marca o original como corrigido', async () => {
    const a = ambiente()
    await a.lancar.registrar(despesa('d3', 30000, '2026-03-05'))
    await a.cor.corrigir({
      idCorrecao: 'd3b',
      lancamentoId: 'd3',
      novo: despesa('x', 35000, '2026-03-05'),
    })

    expect((await a.snap('2026-03-05')).caixa).toBe(965000)
    const { eventos } = await a.estado()
    expect(situacaoDe(eventos, 'd3')).toBe('corrigido')
    expect(situacaoDe(eventos, 'd3b')).toBe('ativo')
    expect(eventos.find((e) => e.id === 'd3b')?.substituiId).toBe('d3')
  })

  it('corrigir receita: estorno e nova receita, saldo final correto', async () => {
    const a = ambiente()
    await a.lancar.registrar({
      id: 'r2', natureza: 'receita', valor: 500000, categoriaId: 'salario', data: '2026-03-05',
      pagamento: { tipo: 'conta', contaId: 'corrente' },
    })
    await a.cor.corrigir({
      idCorrecao: 'r2b',
      lancamentoId: 'r2',
      novo: {
        natureza: 'receita', valor: 600000, categoriaId: 'salario', data: '2026-03-05',
        pagamento: { tipo: 'conta', contaId: 'corrente' },
      },
    })
    expect((await a.snap('2026-03-05')).caixa).toBe(1600000)
  })

  it('corrigir compra parcelada de 3x para 6x mantém o passivo com o novo total, sem duplicar', async () => {
    const a = ambiente()
    await a.lancar.registrar(compra('c5', 300000, '2026-03-15', 3))
    await a.cor.corrigir({
      idCorrecao: 'c5b',
      lancamentoId: 'c5',
      novo: compra('x', 300000, '2026-03-15', 6),
    })
    const s = await a.snap('2026-03-15')
    expect(s.passivos).toBe(300000)
    expect(s.patrimonioLiquido).toBe(700000)
    const { cadastros, eventos } = await a.estado()
    expect(calcularFaturas(cadastros.cartoes[0], eventos, '2026-03-16')).toHaveLength(6)
  })

  it('corrigir compra com parcela já paga é recusado e não grava nada', async () => {
    const a = ambiente()
    await a.lancar.registrar(compra('c6', 200000, '2026-03-05', 2))
    await a.fin.registrar(pagamentoFatura('p3', '2026-03', 100000, '2026-03-12'))
    const antes = (await a.estado()).eventos.length
    const passivoAntes = (await a.snap('2026-03-13')).passivos

    await expect(
      a.cor.corrigir({ idCorrecao: 'c6b', lancamentoId: 'c6', novo: compra('x', 200000, '2026-03-13', 1) }),
    ).rejects.toThrow(/já tem parcelas pagas/)

    expect((await a.estado()).eventos.length).toBe(antes)
    expect((await a.snap('2026-03-13')).passivos).toBe(passivoAntes)
    const { eventos } = await a.estado()
    expect(situacaoDe(eventos, 'c6')).toBe('ativo')
  })

  it('corrigir não grava nada se a nova versão violar o limite do cartão', async () => {
    const a = ambiente(CAD_LIMITE_BAIXO)
    await a.lancar.registrar(compra('c7', 50000, '2026-03-05', 1))
    const antes = (await a.estado()).eventos.length

    await expect(
      a.cor.corrigir({ idCorrecao: 'c7b', lancamentoId: 'c7', novo: compra('x', 200000, '2026-03-05', 1) }),
    ).rejects.toThrow(/limite/)

    expect((await a.estado()).eventos.length).toBe(antes)
    const { eventos } = await a.estado()
    expect(situacaoDe(eventos, 'c7')).toBe('ativo')
  })

  it('não corrige lançamento já excluído', async () => {
    const a = ambiente()
    await a.lancar.registrar(despesa('d4', 30000, '2026-03-05'))
    await a.cor.excluir({ id: 'x8', lancamentoId: 'd4', data: '2026-03-06' })
    await expect(
      a.cor.corrigir({ idCorrecao: 'd4b', lancamentoId: 'd4', novo: despesa('x', 35000, '2026-03-06') }),
    ).rejects.toThrow(/já foi excluído/)
  })
})
