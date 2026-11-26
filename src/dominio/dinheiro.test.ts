import { describe, it, expect } from 'vitest'
import { dividirEmParcelas, formatarBRL, paraCentavos, percentualDe } from './dinheiro'

describe('dinheiro', () => {
  it('converte reais em centavos sem erro de ponto flutuante', () => {
    expect(paraCentavos(0.1 + 0.2)).toBe(30)
    expect(paraCentavos(1234.56)).toBe(123456)
  })

  it('divide em parcelas inteiras, dando os centavos excedentes às primeiras', () => {
    expect(dividirEmParcelas(100000, 3)).toEqual([33334, 33333, 33333])
    expect(dividirEmParcelas(300000, 10)).toEqual(Array(10).fill(30000))
  })

  it('a soma das parcelas é sempre igual ao total', () => {
    const partes = dividirEmParcelas(123457, 7)
    expect(partes.reduce((a, b) => a + b, 0)).toBe(123457)
  })

  it('rejeita número de parcelas inválido', () => {
    expect(() => dividirEmParcelas(100, 0)).toThrow()
  })

  it('aplica percentuais fracionados arredondando ao centavo', () => {
    expect(percentualDe(5000, 66)).toBe(3300)
    expect(percentualDe(1700, 22.5)).toBe(383)
  })

  it('formata em reais brasileiros', () => {
    expect(formatarBRL(123456).replace(/\s/g, ' ')).toBe('R$ 1.234,56')
  })
})
