import { useState } from 'react'
import { formatarBRL } from '../dominio/dinheiro'
import type { LancamentoLista } from '../dominio/lancamentos'
import { criarServicoCorrecoes } from '../servicos/correcoes'
import { dataDeHoje, formatarDataISO } from './formato'
import { novoId } from './formularioLogica'
import { repositorio } from './repositorio'

interface Props {
  lancamento: LancamentoLista
  onCancelar: () => void
  onConfirmado: () => void
}

export function ConfirmarExclusao({ lancamento, onCancelar, onConfirmado }: Props) {
  const [erro, setErro] = useState<string | null>(null)
  const [ocupado, setOcupado] = useState(false)

  async function confirmar(): Promise<void> {
    setOcupado(true)
    setErro(null)
    try {
      await criarServicoCorrecoes(repositorio).excluir({ id: novoId(), lancamentoId: lancamento.id, data: dataDeHoje() })
      onConfirmado()
    } catch (e) {
      setErro(e instanceof Error ? e.message : 'Não foi possível excluir')
      setOcupado(false)
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4" onClick={onCancelar}>
      <div
        role="alertdialog"
        aria-modal="true"
        aria-label="Confirmar exclusão"
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-sm rounded-2xl bg-white p-5 text-zinc-900 shadow-xl dark:bg-zinc-900 dark:text-zinc-100"
      >
        <h2 className="text-base font-semibold">Excluir lançamento?</h2>
        <p className="mt-2 text-sm text-zinc-600 dark:text-zinc-400">
          {lancamento.descricao || 'Lançamento'} de {formatarBRL(lancamento.valor)} em {formatarDataISO(lancamento.data)}.
          Ele continua no histórico, marcado como excluído, e o saldo ou a fatura são ajustados.
        </p>
        {erro && (
          <p role="alert" className="mt-3 text-sm text-rose-600 dark:text-rose-400">
            {erro}
          </p>
        )}
        <div className="mt-5 grid grid-cols-2 gap-3">
          <button
            type="button"
            onClick={onCancelar}
            disabled={ocupado}
            className="rounded-xl border border-zinc-200 py-2.5 text-sm font-medium dark:border-zinc-700"
          >
            Cancelar
          </button>
          <button
            type="button"
            onClick={confirmar}
            disabled={ocupado}
            className="rounded-xl bg-rose-600 py-2.5 text-sm font-semibold text-white hover:bg-rose-700 disabled:opacity-50"
          >
            {ocupado ? 'Excluindo…' : 'Excluir'}
          </button>
        </div>
      </div>
    </div>
  )
}
