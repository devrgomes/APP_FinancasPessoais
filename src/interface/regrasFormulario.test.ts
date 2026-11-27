import { describe, it, expect } from 'vitest'
import { validarRascunho, type Rascunho } from './formularioLogica'

const BASE: Rascunho = {
  natureza: 'despesa',
  centavos: 3590,
  descricao: '',
  categoriaId: 'alimentacao',
  data: '2026-03-05',
  formaPagamento: 'conta',
  contaId: 'corrente',
  cartaoId: 'visa',
  parcelado: false,
  numeroParcelas: 2,
}

describe('teto de valor no formulário', () => {
  it('aceita exatamente R$ 1.000.000,00', () => {
    expect(validarRascunho({ ...BASE, centavos: 100000000 })).toBeNull()
  })

  it('recusa acima de R$ 1.000.000,00 antes de chamar o serviço', () => {
    expect(validarRascunho({ ...BASE, centavos: 100000001 })).toMatch(/1\.000\.000/)
  })
})
