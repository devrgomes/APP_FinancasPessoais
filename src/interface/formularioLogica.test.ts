import { describe, it, expect } from 'vitest'
import type { Cartao } from '../dominio/tipos'
import {
  montarNovoLancamento,
  novoId,
  resumoCompraCartao,
  textoDoValor,
  valorDoCampo,
  validarRascunho,
  type Rascunho,
} from './formularioLogica'

const BASE: Rascunho = {
  natureza: 'despesa',
  centavos: 3590,
  descricao: '  Mercado  ',
  categoriaId: 'alimentacao',
  data: '2026-03-05',
  formaPagamento: 'conta',
  contaId: 'conta-corrente',
  cartaoId: 'visa',
  parcelado: false,
  numeroParcelas: 2,
}

const CARTAO: Cartao = {
  id: 'visa',
  nome: 'Visa',
  banco: 'A',
  bandeira: 'Visa',
  limite: 1500000,
  diaFechamento: 5,
  diaVencimento: 15,
}

describe('campo de valor', () => {
  it('converte dígitos digitados em centavos', () => {
    expect(valorDoCampo('3590')).toBe(3590)
    expect(valorDoCampo('R$ 35,90')).toBe(3590)
    expect(valorDoCampo('')).toBe(0)
    expect(valorDoCampo('0005')).toBe(5)
  })

  it('formata em reais e mostra vazio quando zero', () => {
    expect(textoDoValor(3590).replace(/\s/g, ' ')).toBe('R$ 35,90')
    expect(textoDoValor(0)).toBe('')
  })
})

describe('validação do rascunho', () => {
  it('aceita um rascunho completo', () => {
    expect(validarRascunho(BASE)).toBeNull()
  })

  it('exige valor, categoria, data e conta ou cartão', () => {
    expect(validarRascunho({ ...BASE, centavos: 0 })).toMatch(/valor/)
    expect(validarRascunho({ ...BASE, categoriaId: '' })).toMatch(/categoria/)
    expect(validarRascunho({ ...BASE, data: '05/03/2026' })).toMatch(/data/)
    expect(validarRascunho({ ...BASE, contaId: '' })).toMatch(/conta/)
  })

  it('exige cartão e parcelas válidas quando o pagamento é no cartão', () => {
    const noCartao = { ...BASE, formaPagamento: 'cartao' as const }
    expect(validarRascunho({ ...noCartao, cartaoId: '' })).toMatch(/cartão/)
    expect(validarRascunho({ ...noCartao, parcelado: true, numeroParcelas: 13 })).toMatch(/parcelas/)
    expect(validarRascunho({ ...noCartao, parcelado: true, numeroParcelas: 3 })).toBeNull()
  })

  it('receita ignora a forma de pagamento escolhida', () => {
    expect(validarRascunho({ ...BASE, natureza: 'receita', formaPagamento: 'cartao', cartaoId: '' })).toBeNull()
  })
})

describe('montagem do lançamento', () => {
  it('despesa à vista no cartão vira uma parcela', () => {
    const l = montarNovoLancamento({ ...BASE, formaPagamento: 'cartao' }, 'x1')
    expect(l.pagamento).toEqual({ tipo: 'cartao', cartaoId: 'visa', numeroParcelas: 1 })
  })

  it('compra parcelada usa o número escolhido e descrição sem espaços extras', () => {
    const l = montarNovoLancamento({ ...BASE, formaPagamento: 'cartao', parcelado: true, numeroParcelas: 4 }, 'x2')
    expect(l.pagamento).toEqual({ tipo: 'cartao', cartaoId: 'visa', numeroParcelas: 4 })
    expect(l.descricao).toBe('Mercado')
  })

  it('receita sempre entra em conta, mesmo com cartão selecionado antes', () => {
    const l = montarNovoLancamento({ ...BASE, natureza: 'receita', formaPagamento: 'cartao' }, 'x3')
    expect(l.pagamento).toEqual({ tipo: 'conta', contaId: 'conta-corrente' })
  })
})

describe('resumo da compra no cartão', () => {
  it('mostra as faturas inicial e final da compra parcelada', () => {
    const texto = resumoCompraCartao(CARTAO, '2026-03-15', 100000, 3)
    expect(texto).toContain('abr/26')
    expect(texto).toContain('jun/26')
  })

  it('à vista mostra a fatura única', () => {
    expect(resumoCompraCartao(CARTAO, '2026-03-03', 30000, 1)).toBe('Vence na fatura de mar/26')
  })
})

describe('identificador local', () => {
  it('gera identificadores distintos', () => {
    expect(novoId()).not.toBe(novoId())
  })
})
