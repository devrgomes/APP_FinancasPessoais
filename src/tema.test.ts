import { describe, it, expect } from 'vitest'
import { resolverTema } from './tema'

describe('resolverTema', () => {
  it('usa o tema escuro quando nada foi salvo', () => {
    expect(resolverTema(null)).toBe('escuro')
  })

  it('respeita o tema claro salvo', () => {
    expect(resolverTema('claro')).toBe('claro')
  })

  it('ignora valores inválidos e volta ao escuro', () => {
    expect(resolverTema('azul')).toBe('escuro')
    expect(resolverTema('')).toBe('escuro')
  })
})
