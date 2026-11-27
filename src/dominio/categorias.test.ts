import { describe, it, expect } from 'vitest'
import { CATEGORIAS_PADRAO, buscarCategoria, categoriasDisponiveis } from './categorias'

describe('categorias', () => {
  it('separa categorias de despesa e de receita, na ordem do catálogo', () => {
    const despesas = categoriasDisponiveis(CATEGORIAS_PADRAO, 'despesa').map((c) => c.id)
    const receitas = categoriasDisponiveis(CATEGORIAS_PADRAO, 'receita').map((c) => c.id)
    expect(despesas).toEqual([
      'alimentacao',
      'transporte',
      'lazer',
      'assinaturas',
      'saude',
      'vestuario',
      'moradia',
      'casa',
      'viagem',
    ])
    expect(receitas).toEqual(['freelance', 'salario'])
  })

  it('categorias desativadas não aparecem nas opções', () => {
    const lista = CATEGORIAS_PADRAO.map((c) => (c.id === 'lazer' ? { ...c, ativa: false } : c))
    expect(categoriasDisponiveis(lista, 'despesa').some((c) => c.id === 'lazer')).toBe(false)
  })

  it('busca categoria pelo identificador', () => {
    expect(buscarCategoria(CATEGORIAS_PADRAO, 'salario')?.nome).toBe('Salário')
    expect(buscarCategoria(CATEGORIAS_PADRAO, 'inexistente')).toBeUndefined()
  })
})
