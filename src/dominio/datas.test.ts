import { describe, it, expect } from 'vitest'
import { adicionarMeses, dataFechamento, dataVencimento, diasEntre, refFaturaDaCompra, somarDias } from './datas'

describe('datas e ciclo de fatura', () => {
  it('compra até o dia de fechamento entra na fatura do mês', () => {
    expect(refFaturaDaCompra('2026-03-10', 10)).toBe('2026-03')
  })

  it('compra após o fechamento entra na fatura seguinte', () => {
    expect(refFaturaDaCompra('2026-03-11', 10)).toBe('2026-04')
  })

  it('trata a virada de ano', () => {
    expect(refFaturaDaCompra('2026-12-20', 10)).toBe('2027-01')
    expect(adicionarMeses('2026-11', 3)).toBe('2027-02')
  })

  it('vencimento cai no mês seguinte ao fechamento', () => {
    expect(dataVencimento('2026-03', 20)).toBe('2026-04-20')
  })

  it('ajusta dia inexistente para o último dia do mês', () => {
    expect(dataFechamento('2026-02', 31)).toBe('2026-02-28')
  })

  it('conta dias corridos e soma dias', () => {
    expect(diasEntre('2026-03-01', '2026-04-30')).toBe(60)
    expect(somarDias('2026-03-05', 30)).toBe('2026-04-04')
  })
})
