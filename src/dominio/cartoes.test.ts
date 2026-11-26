import { describe, it, expect } from 'vitest'
import { calcularFaturas, planejarCompraCartao, refAtual, validarPagamento } from './cartoes'
import type { Cartao, Evento } from './tipos'

const CARTAO: Cartao = {
  id: 'visa',
  nome: 'Visa',
  banco: 'Banco A',
  bandeira: 'Visa',
  limite: 5000000,
  diaFechamento: 10,
  diaVencimento: 20,
}

describe('planejamento de parcelas', () => {
  it('compra antes do fechamento começa na fatura do mês', () => {
    expect(planejarCompraCartao(CARTAO, '2026-03-05', 300000, 1)).toEqual([{ faturaRef: '2026-03', valor: 300000 }])
  })

  it('compra parcelada atravessando meses gera uma parcela por fatura', () => {
    expect(planejarCompraCartao(CARTAO, '2026-03-15', 100000, 3)).toEqual([
      { faturaRef: '2026-04', valor: 33334 },
      { faturaRef: '2026-05', valor: 33333 },
      { faturaRef: '2026-06', valor: 33333 },
    ])
  })
})

describe('ciclo corrente e status das faturas', () => {
  it('identifica o ciclo corrente pela data de fechamento', () => {
    expect(refAtual(CARTAO, '2026-03-05')).toBe('2026-03')
    expect(refAtual(CARTAO, '2026-03-10')).toBe('2026-04')
    expect(refAtual(CARTAO, '2026-03-11')).toBe('2026-04')
  })

  it('classifica faturas como fechada, aberta e futura', () => {
    const eventos: Evento[] = [
      {
        id: 'c1',
        data: '2026-03-05',
        tipo: 'compra_cartao',
        cartaoId: 'visa',
        valor: 100000,
        parcelas: planejarCompraCartao(CARTAO, '2026-03-05', 100000, 3),
      },
    ]
    const faturas = calcularFaturas(CARTAO, eventos, '2026-03-12')
    expect(faturas.map((f) => [f.ref, f.status])).toEqual([
      ['2026-03', 'fechada'],
      ['2026-04', 'aberta'],
      ['2026-05', 'futura'],
    ])
  })

  it('pagamento parcial reduz o saldo sem fechar a fatura', () => {
    const eventos: Evento[] = [
      {
        id: 'c1',
        data: '2026-03-05',
        tipo: 'compra_cartao',
        cartaoId: 'visa',
        valor: 50000,
        parcelas: planejarCompraCartao(CARTAO, '2026-03-05', 50000, 1),
      },
      {
        id: 'p1',
        data: '2026-03-12',
        tipo: 'pagamento_fatura',
        cartaoId: 'visa',
        contaId: 'corrente',
        faturaRef: '2026-03',
        valor: 20000,
      },
    ]
    const [fatura] = calcularFaturas(CARTAO, eventos, '2026-03-13')
    expect(fatura.valorTotal).toBe(50000)
    expect(fatura.valorPago).toBe(20000)
    expect(fatura.saldo).toBe(30000)
    expect(fatura.status).toBe('fechada')
  })

  it('compra estornada deixa de aparecer nas faturas', () => {
    const eventos: Evento[] = [
      {
        id: 'c1',
        data: '2026-03-05',
        tipo: 'compra_cartao',
        cartaoId: 'visa',
        valor: 50000,
        parcelas: planejarCompraCartao(CARTAO, '2026-03-05', 50000, 1),
      },
      { id: 'e1', data: '2026-03-06', tipo: 'estorno_compra', compraId: 'c1', valor: 50000 },
    ]
    expect(calcularFaturas(CARTAO, eventos, '2026-03-07')).toEqual([])
  })
})

describe('validação de pagamento', () => {
  it('rejeita pagamento acima do saldo e aceita até o saldo', () => {
    const eventos: Evento[] = [
      {
        id: 'c1',
        data: '2026-03-05',
        tipo: 'compra_cartao',
        cartaoId: 'visa',
        valor: 50000,
        parcelas: planejarCompraCartao(CARTAO, '2026-03-05', 50000, 1),
      },
    ]
    expect(() => validarPagamento(CARTAO, eventos, '2026-03', 50001, '2026-03-12')).toThrow(/excede/)
    expect(() => validarPagamento(CARTAO, eventos, '2026-03', 50000, '2026-03-12')).not.toThrow()
  })
})
