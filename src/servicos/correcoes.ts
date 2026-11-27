import type { DataISO } from '../dominio/datas'
import { situacaoDe } from '../dominio/lancamentos'
import type { Evento } from '../dominio/tipos'
import { validarEvento } from '../dominio/validacao'
import type { RepositorioFinanceiro } from '../repositorios/tipos'
import { montarEvento, type NovoLancamento } from './lancamentos'

/** Estorno do lançamento original: nunca apaga, só registra a reversão. */
function montarEstorno(eventos: Evento[], lancamentoId: string, id: string, data: DataISO, descricao?: string): Evento {
  const original = eventos.find((x) => x.id === lancamentoId)
  if (!original || !(original.tipo === 'receita' || original.tipo === 'despesa' || original.tipo === 'compra_cartao')) {
    throw new Error(`Lançamento não encontrado: ${lancamentoId}`)
  }
  const situacao = situacaoDe(eventos, lancamentoId)
  if (situacao === 'excluido') throw new Error('Este lançamento já foi excluído')
  if (situacao === 'corrigido') throw new Error('Este lançamento foi corrigido; edite o lançamento atual')

  if (original.tipo === 'compra_cartao') {
    return { id, data, descricao, tipo: 'estorno_compra', compraId: lancamentoId, valor: original.valor }
  }
  return {
    id,
    data,
    descricao,
    tipo: 'estorno_lancamento',
    lancamentoId,
    naturezaOriginal: original.tipo,
    contaId: original.contaId,
    valor: original.valor,
  }
}

/**
 * Edição e exclusão por estorno. Cada operação valida todos os eventos antes de gravar,
 * e grava em uma única transação: ou tudo entra, ou nada entra.
 */
export function criarServicoCorrecoes(repo: RepositorioFinanceiro) {
  async function gravarVarios(novos: Evento[]): Promise<void> {
    const { cadastros, eventos } = await repo.carregar()
    let atual = eventos
    for (const e of novos) {
      validarEvento(cadastros, atual, e)
      atual = [...atual, e]
    }
    await repo.adicionarEventos(novos)
  }

  return {
    /** Exclui por estorno. O histórico do lançamento original é preservado. */
    async excluir(input: { id: string; lancamentoId: string; data: DataISO; descricao?: string }): Promise<void> {
      const { eventos } = await repo.carregar()
      await gravarVarios([montarEstorno(eventos, input.lancamentoId, input.id, input.data, input.descricao)])
    },

    /**
     * Corrige por estorno + novo lançamento, na mesma data.
     * Se qualquer parte falhar (saldo, limite, parcelas pagas), nada é gravado.
     */
    async corrigir(input: { idCorrecao: string; lancamentoId: string; novo: Omit<NovoLancamento, 'id'> }): Promise<void> {
      const { cadastros, eventos } = await repo.carregar()
      const estorno = montarEstorno(
        eventos,
        input.lancamentoId,
        `${input.idCorrecao}-estorno`,
        input.novo.data,
        undefined,
      )
      const substituto: Evento = {
        ...montarEvento(cadastros, { ...input.novo, id: input.idCorrecao }),
        substituiId: input.lancamentoId,
      }
      await gravarVarios([estorno, substituto])
    },
  }
}
