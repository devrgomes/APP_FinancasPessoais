export type TipoCategoria = 'receita' | 'despesa' | 'ambos'

/**
 * Categoria financeira. Ícone e cor são chaves interpretadas pela interface, para que
 * o domínio não dependa de bibliotecas visuais. paiId prepara as subcategorias.
 */
export interface Categoria {
  id: string
  nome: string
  icone: string
  cor: string
  tipo: TipoCategoria
  ativa: boolean
  paiId?: string
}

export const CATEGORIAS_PADRAO: Categoria[] = [
  { id: 'alimentacao', nome: 'Alimentação', icone: 'utensils', cor: 'amber', tipo: 'despesa', ativa: true },
  { id: 'transporte', nome: 'Transporte', icone: 'car', cor: 'sky', tipo: 'despesa', ativa: true },
  { id: 'lazer', nome: 'Lazer', icone: 'ticket', cor: 'violet', tipo: 'despesa', ativa: true },
  { id: 'assinaturas', nome: 'Assinaturas', icone: 'repeat', cor: 'indigo', tipo: 'despesa', ativa: true },
  { id: 'saude', nome: 'Saúde', icone: 'heart', cor: 'rose', tipo: 'despesa', ativa: true },
  { id: 'vestuario', nome: 'Vestuário', icone: 'shirt', cor: 'pink', tipo: 'despesa', ativa: true },
  { id: 'moradia', nome: 'Moradia', icone: 'home', cor: 'sky', tipo: 'despesa', ativa: true },
  { id: 'casa', nome: 'Casa', icone: 'sofa', cor: 'indigo', tipo: 'despesa', ativa: true },
  { id: 'viagem', nome: 'Viagem', icone: 'plane', cor: 'pink', tipo: 'despesa', ativa: true },
  { id: 'freelance', nome: 'Freelance', icone: 'briefcase', cor: 'teal', tipo: 'receita', ativa: true },
  { id: 'salario', nome: 'Salário', icone: 'wallet', cor: 'emerald', tipo: 'receita', ativa: true },
]

/** Categorias ativas que podem ser usadas em uma movimentação de determinada natureza. */
export function categoriasDisponiveis(lista: Categoria[], natureza: 'receita' | 'despesa'): Categoria[] {
  return lista.filter((c) => c.ativa && (c.tipo === 'ambos' || c.tipo === natureza))
}

export function buscarCategoria(lista: Categoria[], id: string): Categoria | undefined {
  return lista.find((c) => c.id === id)
}
