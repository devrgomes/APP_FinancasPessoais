import type { DataISO } from './datas'
import type { Evento } from './tipos'

export type Situacao = 'ativo' | 'excluido' | 'corrigido'

/** Visão de um lançamento para a lista: receitas, despesas e compras no cartão. */
export interface LancamentoLista {
  id: string
  natureza: 'receita' | 'despesa'
  data: DataISO
  valor: number
  descricao?: string
  categoriaId?: string
  situacao: Situacao
  /** Para o lançamento que corrigiu outro: data da correção. */
  corrigidoEm?: DataISO
  pagamento: 'conta' | 'cartao'
  parcelas: number
}

export interface FiltroLancamentos {
  inicio?: DataISO
  fim?: DataISO
  categoriaId?: string
}

function eEstornoDe(x: Evento, id: string): boolean {
  return (
    (x.tipo === 'estorno_compra' && x.compraId === id) ||
    (x.tipo === 'estorno_lancamento' && x.lancamentoId === id)
  )
}

/** Situação atual de um lançamento. Correção tem precedência sobre exclusão. */
export function situacaoDe(eventos: Evento[], id: string): Situacao {
  if (eventos.some((x) => x.substituiId === id)) return 'corrigido'
  if (eventos.some((x) => eEstornoDe(x, id))) return 'excluido'
  return 'ativo'
}

/** Lista de lançamentos, do mais recente para o mais antigo. Por padrão mostra só os ativos. */
export function listarLancamentos(eventos: Evento[], incluirInativos = false): LancamentoLista[] {
  const itens: LancamentoLista[] = []
  for (const e of eventos) {
    if (e.tipo !== 'receita' && e.tipo !== 'despesa' && e.tipo !== 'compra_cartao') continue
    const situacao = situacaoDe(eventos, e.id)
    if (!incluirInativos && situacao !== 'ativo') continue
    itens.push({
      id: e.id,
      natureza: e.tipo === 'receita' ? 'receita' : 'despesa',
      data: e.data,
      valor: e.valor,
      descricao: e.descricao,
      categoriaId: e.categoriaId,
      situacao,
      corrigidoEm: e.substituiId ? e.data : undefined,
      pagamento: e.tipo === 'compra_cartao' ? 'cartao' : 'conta',
      parcelas: e.tipo === 'compra_cartao' ? e.parcelas.length : 1,
    })
  }
  return itens.sort((a, b) => (a.data < b.data ? 1 : a.data > b.data ? -1 : a.id < b.id ? 1 : -1))
}

export function filtrarLancamentos(lista: LancamentoLista[], f: FiltroLancamentos): LancamentoLista[] {
  return lista.filter(
    (l) =>
      (!f.inicio || l.data >= f.inicio) &&
      (!f.fim || l.data <= f.fim) &&
      (!f.categoriaId || l.categoriaId === f.categoriaId),
  )
}
