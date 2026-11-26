import { describe, it, expect } from 'vitest'
import { aliquotaIOF, aliquotaIR, calcularResgate } from './impostos'

const APLICADO = 1000000 // R$ 10.000,00

describe('IOF e IR sobre resgate de renda fixa', () => {
  it('IOF incide só sobre o rendimento, com alíquota do dia', () => {
    const r = calcularResgate({ valorBruto: 1005000, principal: APLICADO, dias: 10, isentoIR: false })
    expect(r.rendimento).toBe(5000)
    expect(r.iof).toBe(3300) // 66% de R$ 50
    expect(r.baseIR).toBe(1700)
    expect(r.ir).toBe(383) // 22,5% de R$ 17,00
    expect(r.liquido).toBe(1001317)
  })

  it('a tabela de IOF zera a partir do 30º dia', () => {
    expect(aliquotaIOF(1)).toBe(96)
    expect(aliquotaIOF(29)).toBe(3)
    expect(aliquotaIOF(30)).toBe(0)
  })

  it('IR regressivo por prazo', () => {
    expect(aliquotaIR(180)).toBe(22.5)
    expect(aliquotaIR(181)).toBe(20)
    expect(aliquotaIR(361)).toBe(17.5)
    expect(aliquotaIR(721)).toBe(15)
  })

  it('sem IOF após 30 dias, apenas IR sobre o rendimento', () => {
    const r = calcularResgate({ valorBruto: 1005000, principal: APLICADO, dias: 40, isentoIR: false })
    expect(r.iof).toBe(0)
    expect(r.ir).toBe(1125)
    expect(r.liquido).toBe(1003875)
  })

  it('o IR cai conforme o prazo cresce', () => {
    const ir = (dias: number) => calcularResgate({ valorBruto: 1005000, principal: APLICADO, dias, isentoIR: false }).ir
    expect(ir(200)).toBe(1000)
    expect(ir(400)).toBe(875)
    expect(ir(800)).toBe(750)
  })

  it('produtos isentos não pagam IOF nem IR', () => {
    const r = calcularResgate({ valorBruto: 1005000, principal: APLICADO, dias: 10, isentoIR: true })
    expect(r.iof).toBe(0)
    expect(r.ir).toBe(0)
    expect(r.liquido).toBe(1005000)
  })

  it('sem rendimento, não há imposto', () => {
    const r = calcularResgate({ valorBruto: 990000, principal: APLICADO, dias: 10, isentoIR: false })
    expect(r.rendimento).toBe(0)
    expect(r.iof).toBe(0)
    expect(r.ir).toBe(0)
    expect(r.liquido).toBe(990000)
  })
})
