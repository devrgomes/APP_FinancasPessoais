import { describe, it, expect } from 'vitest'
import type { Evento } from '../dominio/tipos'
import { montarNovoLancamento, paraNovoLancamento, rascunhoDeEvento, validarRascunho } from './formularioLogica'

const RECEITA: Evento = {
  id: 'r1', data: '2026-03-05', tipo: 'receita', contaId: 'conta-corrente', valor: 950000, categoriaId: 'salario', descricao: 'Salário',
}
const DESPESA: Evento = {
  id: 'd1', data: '2026-03-08', tipo: 'despesa', contaId: 'conta-corrente', valor: 220000, categoriaId: 'moradia',
}
const COMPRA_3X: Evento = {
  id: 'c3', data: '2026-03-15', tipo: 'compra_cartao', cartaoId: 'visa', valor: 300000, categoriaId: 'vestuario',
  parcelas: [
    { faturaRef: '2026-04', valor: 100000 },
    { faturaRef: '2026-05', valor: 100000 },
    { faturaRef: '2026-06', valor: 100000 },
  ],
}
const COMPRA_1X: Evento = {
  id: 'c1', data: '2026-03-03', tipo: 'compra_cartao', cartaoId: 'visa', valor: 30000, categoriaId: 'lazer',
  parcelas: [{ faturaRef: '2026-03', valor: 30000 }],
}

describe('rascunho a partir de lançamento existente', () => {
  it('receita preenche natureza, valor, descrição e conta', () => {
    const r = rascunhoDeEvento(RECEITA)
    expect(r.natureza).toBe('receita')
    expect(r.centavos).toBe(950000)
    expect(r.descricao).toBe('Salário')
    expect(r.contaId).toBe('conta-corrente')
  })

  it('despesa sem descrição fica com descrição vazia', () => {
    expect(rascunhoDeEvento(DESPESA).descricao).toBe('')
  })

  it('compra parcelada preenche cartão e número de parcelas', () => {
    const r = rascunhoDeEvento(COMPRA_3X)
    expect(r.formaPagamento).toBe('cartao')
    expect(r.cartaoId).toBe('visa')
    expect(r.parcelado).toBe(true)
    expect(r.numeroParcelas).toBe(3)
  })

  it('compra à vista não marca parcelado', () => {
    expect(rascunhoDeEvento(COMPRA_1X).parcelado).toBe(false)
  })

  it('o rascunho de uma compra parcelada passa na validação do formulário', () => {
    expect(validarRascunho(rascunhoDeEvento(COMPRA_3X))).toBeNull()
  })

  it('ida e volta: rascunho reconvertido gera o mesmo pagamento e valor', () => {
    const l = paraNovoLancamento(rascunhoDeEvento(COMPRA_3X))
    expect(l.valor).toBe(300000)
    expect(l.data).toBe('2026-03-15')
    expect(l.pagamento).toEqual({ tipo: 'cartao', cartaoId: 'visa', numeroParcelas: 3 })
  })

  it('descrição vazia volta como indefinida, sem texto fantasma', () => {
    expect(paraNovoLancamento(rascunhoDeEvento(DESPESA)).descricao).toBeUndefined()
  })

  it('montarNovoLancamento usa o id informado', () => {
    expect(montarNovoLancamento(rascunhoDeEvento(RECEITA), 'x-1').id).toBe('x-1')
  })

  it('estorno não pode ser aberto para edição', () => {
    const estorno: Evento = { id: 'e1', data: '2026-03-16', tipo: 'estorno_compra', compraId: 'c3', valor: 300000 }
    expect(() => rascunhoDeEvento(estorno)).toThrow(/Só receitas/)
  })
})
