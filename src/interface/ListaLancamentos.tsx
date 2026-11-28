import { useMemo, useState, type ReactNode } from 'react'
import { CATEGORIAS_PADRAO, buscarCategoria } from '../dominio/categorias'
import { formatarBRL } from '../dominio/dinheiro'
import { filtrarLancamentos, listarLancamentos, type LancamentoLista } from '../dominio/lancamentos'
import type { Evento } from '../dominio/tipos'
import { dataDeHoje, formatarDataISO } from './formato'

interface Props {
  eventos: Evento[]
  onVoltar: () => void
  onEditar: (id: string) => void
  onExcluir: (lancamento: LancamentoLista) => void
}

const ROTULO_SITUACAO: Record<LancamentoLista['situacao'], string> = {
  ativo: '',
  excluido: 'Excluído',
  corrigido: 'Corrigido',
}

const CAMPO =
  'w-full rounded-xl border border-zinc-200 bg-white px-3 py-2.5 text-sm outline-none dark:border-zinc-700 dark:bg-zinc-800'

/** Rótulo sempre acima do campo, com espaço entre os dois. */
function Campo({ rotulo, children }: { rotulo: string; children: ReactNode }) {
  return (
    <label className="flex flex-col gap-1.5 text-xs font-medium text-zinc-500 dark:text-zinc-400">
      <span>{rotulo}</span>
      {children}
    </label>
  )
}

interface ItemProps {
  l: LancamentoLista
  onEditar: (id: string) => void
  onExcluir: (lancamento: LancamentoLista) => void
}

function Item({ l, onEditar, onExcluir }: ItemProps) {
  const categoria = l.categoriaId ? buscarCategoria(CATEGORIAS_PADRAO, l.categoriaId)?.nome : undefined
  const titulo = l.descricao || categoria || 'Sem descrição'
  const sinal = l.natureza === 'receita' ? '+' : '-'
  const cor = l.natureza === 'receita' ? 'text-emerald-600 dark:text-emerald-400' : 'text-rose-600 dark:text-rose-400'
  const pagamento = l.pagamento === 'cartao' ? `Cartão${l.parcelas > 1 ? ` · ${l.parcelas}x` : ''}` : 'Conta'
  const rotulo = ROTULO_SITUACAO[l.situacao]

  return (
    <li className={`flex items-center justify-between gap-3 py-3 ${l.situacao === 'ativo' ? '' : 'opacity-60'}`}>
      <div className="min-w-0">
        <p className="truncate text-sm font-medium">{titulo}</p>
        <p className="text-xs text-zinc-500 dark:text-zinc-400">
          {formatarDataISO(l.data)} · {categoria ?? 'Sem categoria'} · {pagamento}
        </p>
        {l.corrigidoEm && (
          <p className="text-xs text-zinc-500 dark:text-zinc-400">corrigido em {formatarDataISO(l.corrigidoEm)}</p>
        )}
        {rotulo && <span className="text-xs font-medium text-zinc-500 dark:text-zinc-400">{rotulo}</span>}
        {l.situacao === 'ativo' && (
          <div className="mt-2 flex gap-4 text-xs font-medium">
            <button type="button" onClick={() => onEditar(l.id)} className="text-zinc-700 hover:underline dark:text-zinc-300">
              Editar
            </button>
            <button type="button" onClick={() => onExcluir(l)} className="text-rose-600 hover:underline dark:text-rose-400">
              Excluir
            </button>
          </div>
        )}
      </div>
      <p className={`shrink-0 whitespace-nowrap text-sm font-semibold tabular-nums ${cor}`}>
        {sinal}
        {formatarBRL(l.valor)}
      </p>
    </li>
  )
}

export function ListaLancamentos({ eventos, onVoltar, onEditar, onExcluir }: Props) {
  const hoje = dataDeHoje()
  const [inicio, setInicio] = useState(`${hoje.slice(0, 8)}01`)
  const [fim, setFim] = useState(hoje)
  const [categoriaId, setCategoriaId] = useState('')
  const [mostrarInativos, setMostrarInativos] = useState(false)

  const itens = useMemo(
    () =>
      filtrarLancamentos(listarLancamentos(eventos, mostrarInativos), {
        inicio,
        fim,
        categoriaId: categoriaId || undefined,
      }),
    [eventos, mostrarInativos, inicio, fim, categoriaId],
  )

  return (
    <section className="mx-auto max-w-2xl px-4 pb-24 lg:px-8">
      <button
        type="button"
        onClick={onVoltar}
        className="mb-4 text-sm text-zinc-500 hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-zinc-100"
      >
        ← Início
      </button>

      <div className="grid grid-cols-2 gap-4">
        <Campo rotulo="De">
          <input type="date" value={inicio} onChange={(e) => setInicio(e.target.value)} className={CAMPO} />
        </Campo>
        <Campo rotulo="Até">
          <input type="date" value={fim} onChange={(e) => setFim(e.target.value)} className={CAMPO} />
        </Campo>
      </div>

      <div className="mt-4">
        <Campo rotulo="Categoria">
          <select value={categoriaId} onChange={(e) => setCategoriaId(e.target.value)} className={CAMPO}>
            <option value="">Todas</option>
            {CATEGORIAS_PADRAO.map((c) => (
              <option key={c.id} value={c.id}>
                {c.nome}
              </option>
            ))}
          </select>
        </Campo>
      </div>

      <label className="mt-4 flex items-center gap-2 text-xs text-zinc-500 dark:text-zinc-400">
        <input type="checkbox" checked={mostrarInativos} onChange={(e) => setMostrarInativos(e.target.checked)} />
        Mostrar excluídos e corrigidos
      </label>

      {itens.length === 0 ? (
        <p className="py-10 text-center text-sm text-zinc-500">Nenhum lançamento neste período.</p>
      ) : (
        <ul className="mt-5 divide-y divide-zinc-200 dark:divide-zinc-800">
          {itens.map((l) => (
            <Item key={l.id} l={l} onEditar={onEditar} onExcluir={onExcluir} />
          ))}
        </ul>
      )}
    </section>
  )
}
