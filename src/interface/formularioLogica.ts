import { planejarCompraCartao } from '../dominio/cartoes'
import type { Evento } from '../dominio/tipos'
import { VALOR_MAXIMO } from '../dominio/limites'
import type { DataISO } from '../dominio/datas'
import { formatarBRL } from '../dominio/dinheiro'
import type { Cartao } from '../dominio/tipos'
import type { NovoLancamento } from '../servicos/lancamentos'
import { rotuloRef } from '../servicos/visaoInicio'

export const PARCELAS_OPCOES = Array.from({ length: 11 }, (_, i) => i + 2) // 2x a 12x

/** Converte o texto digitado em centavos: só os dígitos contam, como em apps de banco. */
export function valorDoCampo(texto: string): number {
  const digitos = texto.replace(/\D/g, '')
  return digitos === '' ? 0 : Number(digitos)
}

export function textoDoValor(centavos: number): string {
  return centavos === 0 ? '' : formatarBRL(centavos)
}

/** Identificador local. crypto.randomUUID não existe em páginas http sem contexto seguro (ex.: IP da rede). */
export function novoId(): string {
  return `l-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`
}

export interface Rascunho {
  natureza: 'receita' | 'despesa'
  centavos: number
  descricao: string
  categoriaId: string
  data: DataISO
  formaPagamento: 'conta' | 'cartao'
  contaId: string
  cartaoId: string
  parcelado: boolean
  numeroParcelas: number
}

/** Validação de preenchimento da tela. As regras financeiras ficam no domínio. */
export function validarRascunho(r: Rascunho): string | null {
  if (r.centavos <= 0) return 'Informe o valor do lançamento'
  if (r.centavos > VALOR_MAXIMO) return `O valor máximo por lançamento é ${formatarBRL(VALOR_MAXIMO)}`
  if (!r.categoriaId) return 'Escolha uma categoria'
  if (!/^\d{4}-\d{2}-\d{2}$/.test(r.data)) return 'Informe a data'
  const usaCartao = r.natureza === 'despesa' && r.formaPagamento === 'cartao'
  if (usaCartao) {
    if (!r.cartaoId) return 'Escolha o cartão'
    if (r.parcelado && !PARCELAS_OPCOES.includes(r.numeroParcelas)) return 'Escolha o número de parcelas'
  } else if (!r.contaId) {
    return 'Escolha a conta'
  }
  return null
}

/** Lançamento sem id: usado tanto na criação quanto na correção (que gera o próprio id). */
export function paraNovoLancamento(r: Rascunho): Omit<NovoLancamento, 'id'> {
  const usaCartao = r.natureza === 'despesa' && r.formaPagamento === 'cartao'
  return {
    natureza: r.natureza,
    valor: r.centavos,
    descricao: r.descricao.trim() || undefined,
    categoriaId: r.categoriaId,
    data: r.data,
    pagamento: usaCartao
      ? { tipo: 'cartao', cartaoId: r.cartaoId, numeroParcelas: r.parcelado ? r.numeroParcelas : 1 }
      : { tipo: 'conta', contaId: r.contaId },
  }
}

export function montarNovoLancamento(r: Rascunho, id: string): NovoLancamento {
  return { id, ...paraNovoLancamento(r) }
}

/** Preenche o formulário com um lançamento existente (para edição). */
export function rascunhoDeEvento(e: Evento): Rascunho {
  const comum: Rascunho = {
    natureza: 'despesa',
    centavos: 0,
    descricao: e.descricao ?? '',
    categoriaId: e.categoriaId ?? '',
    data: e.data,
    formaPagamento: 'conta',
    contaId: '',
    cartaoId: '',
    parcelado: false,
    numeroParcelas: 2,
  }
  if (e.tipo === 'receita') return { ...comum, natureza: 'receita', centavos: e.valor, contaId: e.contaId }
  if (e.tipo === 'despesa') return { ...comum, centavos: e.valor, contaId: e.contaId }
  if (e.tipo === 'compra_cartao') {
    const n = e.parcelas.length
    return {
      ...comum,
      centavos: e.valor,
      formaPagamento: 'cartao',
      cartaoId: e.cartaoId,
      parcelado: n > 1,
      numeroParcelas: n,
    }
  }
  throw new Error('Só receitas, despesas e compras no cartão podem ser editadas')
}

/**
 * Resumo de uma compra no cartão: quanto cai em cada fatura e em quais meses.
 * Usa o mesmo planejamento do domínio que grava a compra.
 */
export function resumoCompraCartao(cartao: Cartao, data: DataISO, valor: number, parcelas: number): string {
  const plano = planejarCompraCartao(cartao, data, valor, parcelas)
  const primeira = plano[0]
  const ultima = plano[plano.length - 1]
  if (parcelas === 1) return `Vence na fatura de ${rotuloRef(primeira.faturaRef)}`
  return `${parcelas}× de ${formatarBRL(primeira.valor)} · de ${rotuloRef(primeira.faturaRef)} a ${rotuloRef(ultima.faturaRef)}`
}
