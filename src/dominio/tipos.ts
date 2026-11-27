import type { DataISO, RefFatura } from './datas'

export interface Conta {
  id: string
  nome: string
  /** Contas reservadas (ex.: reserva de emergência) contam no patrimônio, mas não no dinheiro disponível. */
  reservada: boolean
  saldoInicial: number
}

export interface Cartao {
  id: string
  nome: string
  banco: string
  bandeira: string
  limite: number
  diaFechamento: number
  diaVencimento: number
}

export interface Investimento {
  id: string
  nome: string
  categoria: string
  instituicao: string
  isentoIR: boolean
}

export interface Bem {
  id: string
  nome: string
  valorInicial: number
}

export interface Divida {
  id: string
  nome: string
  saldoInicial: number
}

export interface Cadastros {
  contas: Conta[]
  cartoes: Cartao[]
  investimentos: Investimento[]
  bens: Bem[]
  dividas: Divida[]
}

export const CADASTROS_VAZIOS: Cadastros = {
  contas: [],
  cartoes: [],
  investimentos: [],
  bens: [],
  dividas: [],
}

export interface ParcelaPlanejada {
  faturaRef: RefFatura
  valor: number
}

interface Comum {
  id: string
  data: DataISO
  descricao?: string
  categoriaId?: string
  /** Quando este lançamento corrige outro: id do lançamento substituído (rastreabilidade). */
  substituiId?: string
}

/**
 * Livro de eventos imutável: cada movimentação é um fato datado.
 * Saldos, faturas e patrimônio são derivados por replay, nunca armazenados.
 * Exclusões e correções são eventos de estorno, nunca apagam o registro original.
 */
export type Evento = Comum &
  (
    | { tipo: 'receita'; contaId: string; valor: number }
    | { tipo: 'despesa'; contaId: string; valor: number }
    | { tipo: 'compra_cartao'; cartaoId: string; valor: number; parcelas: ParcelaPlanejada[] }
    | { tipo: 'estorno_compra'; compraId: string; valor: number }
    | {
        tipo: 'estorno_lancamento'
        lancamentoId: string
        naturezaOriginal: 'receita' | 'despesa'
        contaId: string
        valor: number
      }
    | { tipo: 'pagamento_fatura'; cartaoId: string; contaId: string; faturaRef: RefFatura; valor: number }
    | { tipo: 'transferencia'; origemId: string; destinoId: string; valor: number }
    | { tipo: 'aporte'; contaId: string; investimentoId: string; valor: number }
    | {
        tipo: 'resgate'
        contaId: string
        investimentoId: string
        dataAplicacao: DataISO
        valorBruto: number
        principal: number
        impostos: number
      }
    | { tipo: 'rendimento'; investimentoId: string; valor: number }
    | { tipo: 'valorizacao_bem'; bemId: string; valor: number }
    | { tipo: 'pagamento_divida'; contaId: string; dividaId: string; valor: number }
  )
