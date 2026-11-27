import { describe, it, expect } from 'vitest'
import type { Evento } from './tipos'
import { filtrarLancamentos, listarLancamentos, situacaoDe } from './lancamentos'

const EVENTOS: Evento[] = [
  { id: 'r1', data: '2026-03-02', tipo: 'receita', contaId: 'corrente', valor: 500000, categoriaId: 'salario' },
  { id: 'd1', data: '2026-03-05', tipo: 'despesa', contaId: 'corrente', valor: 30000, categoriaId: 'alimentacao' },
  { id: 'd1-est', data: '2026-03-06', tipo: 'estorno_lancamento', lancamentoId: 'd1', naturezaOriginal: 'despesa', contaId: 'corrente', valor: 30000 },
  { id: 'd2', data: '2026-03-07', tipo: 'despesa', contaId: 'corrente', valor: 10000, categoriaId: 'lazer' },
  { id: 'd2b', data: '2026-03-08', tipo: 'despesa', contaId: 'corrente', valor: 12000, categoriaId: 'lazer', substituiId: 'd2' },
]

describe('situação dos lançamentos', () => {
  it('exclusão marca o lançamento como excluído; correção como corrigido', () => {
    expect(situacaoDe(EVENTOS, 'd1')).toBe('excluido')
    expect(situacaoDe(EVENTOS, 'd2')).toBe('corrigido')
    expect(situacaoDe(EVENTOS, 'd2b')).toBe('ativo')
    expect(situacaoDe(EVENTOS, 'r1')).toBe('ativo')
  })
})

describe('lista de lançamentos', () => {
  it('mostra só os ativos, do mais recente para o mais antigo', () => {
    expect(listarLancamentos(EVENTOS).map((l) => l.id)).toEqual(['d2b', 'r1'])
  })

  it('inclui excluídos e corrigidos quando solicitado', () => {
    expect(listarLancamentos(EVENTOS, true)).toHaveLength(4)
  })

  it('o lançamento que corrigiu registra a data da correção', () => {
    const d2b = listarLancamentos(EVENTOS).find((l) => l.id === 'd2b')
    expect(d2b?.corrigidoEm).toBe('2026-03-08')
  })

  it('filtra por período e por categoria', () => {
    const lista = listarLancamentos(EVENTOS)
    expect(filtrarLancamentos(lista, { inicio: '2026-03-06', fim: '2026-03-31' }).map((l) => l.id)).toEqual(['d2b'])
    expect(filtrarLancamentos(lista, { categoriaId: 'salario' }).map((l) => l.id)).toEqual(['r1'])
  })
})
