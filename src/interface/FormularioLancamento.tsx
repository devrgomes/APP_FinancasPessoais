import { useEffect, useState } from 'react'
import { CATEGORIAS_PADRAO, categoriasDisponiveis } from '../dominio/categorias'
import { formatarBRL } from '../dominio/dinheiro'
import type { Cadastros } from '../dominio/tipos'
import { criarServicoLancamentos } from '../servicos/lancamentos'
import { criarServicoCorrecoes } from '../servicos/correcoes'
import type { Evento } from '../dominio/tipos'
import { dataDeHoje } from './formato'
import {
  PARCELAS_OPCOES,
  montarNovoLancamento,
  paraNovoLancamento,
  rascunhoDeEvento,
  novoId,
  resumoCompraCartao,
  textoDoValor,
  valorDoCampo,
  validarRascunho,
  type Rascunho,
} from './formularioLogica'
import { repositorio } from './repositorio'

interface Props {
  cadastros: Cadastros
  onFechar: () => void
  onSalvo: () => void
  /** Presente quando o formulário está editando um lançamento existente (correção por estorno). */
  edicao?: { lancamentoId: string; evento: Evento }
}

// classes completas para o Tailwind encontrar cada cor
const PONTO: Record<string, string> = {
  amber: 'bg-amber-400',
  sky: 'bg-sky-400',
  violet: 'bg-violet-400',
  indigo: 'bg-indigo-400',
  rose: 'bg-rose-400',
  pink: 'bg-pink-400',
  teal: 'bg-teal-400',
  emerald: 'bg-emerald-400',
}

const LABEL = 'mb-1 block text-[11px] font-medium uppercase tracking-wide text-zinc-500 dark:text-zinc-400'
const CAMPO =
  'w-full rounded-xl border border-zinc-200 bg-white px-3 py-2.5 text-sm outline-none focus:border-zinc-400 dark:border-zinc-700 dark:bg-zinc-800 dark:focus:border-zinc-500'

function Segmento<T extends string>({
  opcoes,
  valor,
  onChange,
}: {
  opcoes: [T, string][]
  valor: T
  onChange: (v: T) => void
}) {
  return (
    <div role="radiogroup" className="grid gap-1 rounded-xl bg-zinc-100 p-1 dark:bg-zinc-800" style={{ gridTemplateColumns: `repeat(${opcoes.length}, minmax(0, 1fr))` }}>
      {opcoes.map(([v, rotulo]) => (
        <button
          key={v}
          type="button"
          role="radio"
          aria-checked={valor === v}
          onClick={() => onChange(v)}
          className={`rounded-lg py-1.5 text-sm font-medium transition-colors ${
            valor === v ? 'bg-white text-zinc-900 shadow-sm dark:bg-zinc-700 dark:text-zinc-100' : 'text-zinc-500 dark:text-zinc-400'
          }`}
        >
          {rotulo}
        </button>
      ))}
    </div>
  )
}

function rascunhoInicial(cadastros: Cadastros): Rascunho {
  const contaPadrao = cadastros.contas.find((c) => !c.reservada) ?? cadastros.contas[0]
  return {
    natureza: 'despesa',
    centavos: 0,
    descricao: '',
    categoriaId: 'alimentacao',
    data: dataDeHoje(),
    formaPagamento: 'conta',
    contaId: contaPadrao?.id ?? '',
    cartaoId: cadastros.cartoes[0]?.id ?? '',
    parcelado: false,
    numeroParcelas: 2,
  }
}

export function FormularioLancamento({ cadastros, onFechar, onSalvo, edicao }: Props) {
  const [r, setR] = useState<Rascunho>(() => (edicao ? rascunhoDeEvento(edicao.evento) : rascunhoInicial(cadastros)))
  const [erro, setErro] = useState<string | null>(null)
  const [salvando, setSalvando] = useState(false)

  // trava a rolagem da página de fundo enquanto o formulário está aberto
  useEffect(() => {
    const anterior = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => {
      document.body.style.overflow = anterior
    }
  }, [])

  const atualizar = (parcial: Partial<Rascunho>) => setR((atual) => ({ ...atual, ...parcial }))
  const categorias = categoriasDisponiveis(CATEGORIAS_PADRAO, r.natureza)
  const contas = cadastros.contas.filter((c) => !c.reservada)
  const cartao = cadastros.cartoes.find((c) => c.id === r.cartaoId)
  const usaCartao = r.natureza === 'despesa' && r.formaPagamento === 'cartao'

  function trocarNatureza(natureza: 'receita' | 'despesa') {
    const cats = categoriasDisponiveis(CATEGORIAS_PADRAO, natureza)
    atualizar({ natureza, categoriaId: cats[0]?.id ?? '', formaPagamento: 'conta' })
    setErro(null)
  }

  async function salvar() {
    const msg = validarRascunho(r)
    if (msg) {
      setErro(msg)
      return
    }
    setSalvando(true)
    setErro(null)
    try {
      if (edicao) {
        await criarServicoCorrecoes(repositorio).corrigir({
          idCorrecao: novoId(),
          lancamentoId: edicao.lancamentoId,
          novo: paraNovoLancamento(r),
        })
      } else {
        await criarServicoLancamentos(repositorio).registrar(montarNovoLancamento(r, novoId()))
      }
      onSalvo()
    } catch (e) {
      setErro(e instanceof Error ? e.message : 'Não foi possível salvar')
    } finally {
      setSalvando(false)
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/50 lg:items-center"
      onTouchMove={(e) => {
        if (e.target === e.currentTarget) e.preventDefault()
      }}
      onClick={onFechar}
      onKeyDown={(e) => {
        if (e.key === 'Escape') onFechar()
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Novo lançamento"
        onClick={(e) => e.stopPropagation()}
        className="max-h-[85dvh] w-full max-w-sm overflow-y-auto overscroll-contain rounded-t-3xl bg-white p-4 pb-[calc(env(safe-area-inset-bottom)+1rem)] text-zinc-900 shadow-xl dark:bg-zinc-900 dark:text-zinc-100 lg:rounded-2xl lg:p-5"
      >
        <div className="mx-auto mb-3 h-1 w-10 rounded-full bg-zinc-300 dark:bg-zinc-700 lg:hidden" />

        <Segmento
          opcoes={[
            ['despesa', 'Despesa'],
            ['receita', 'Receita'],
          ]}
          valor={r.natureza}
          onChange={trocarNatureza}
        />

        <input
          inputMode="numeric"
          autoComplete="off"
          placeholder="R$ 0,00"
          aria-label="Valor"
          value={textoDoValor(r.centavos)}
          onChange={(e) => atualizar({ centavos: valorDoCampo(e.target.value) })}
          className="my-2 w-full bg-transparent text-center text-[clamp(1.75rem,8.5vw,2.25rem)] font-semibold tabular-nums tracking-tight outline-none placeholder:text-zinc-300 dark:placeholder:text-zinc-600"
        />

        <div className="space-y-3">
          <div>
            <label className={LABEL} htmlFor="descricao">Descrição</label>
            <input
              id="descricao"
              type="text"
              placeholder="Ex.: Mercado do bairro"
              value={r.descricao}
              onChange={(e) => atualizar({ descricao: e.target.value })}
              className={CAMPO}
            />
          </div>

          <div>
            <span className={LABEL}>Categoria</span>
            <div className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1">
              {categorias.map((c) => (
                <button
                  key={c.id}
                  type="button"
                  aria-pressed={r.categoriaId === c.id}
                  onClick={() => atualizar({ categoriaId: c.id })}
                  className={`flex shrink-0 items-center gap-1.5 rounded-full border px-3 py-1.5 text-sm transition-colors ${
                    r.categoriaId === c.id
                      ? 'border-zinc-900 bg-zinc-900 text-white dark:border-zinc-100 dark:bg-zinc-100 dark:text-zinc-900'
                      : 'border-zinc-200 dark:border-zinc-700'
                  }`}
                >
                  <span className={`size-2 shrink-0 rounded-full ${PONTO[c.cor] ?? 'bg-zinc-400'}`} />
                  {c.nome}
                </button>
              ))}
            </div>
          </div>

          <div>
            <label className={LABEL} htmlFor="data">Data</label>
            <input id="data" type="date" value={r.data} onChange={(e) => atualizar({ data: e.target.value })} className={CAMPO} />
          </div>

          {r.natureza === 'despesa' && (
            <div className="space-y-2">
              <span className={LABEL}>Forma de pagamento</span>
              <Segmento
                opcoes={[
                  ['conta', 'Conta corrente'],
                  ['cartao', 'Cartão de crédito'],
                ]}
                valor={r.formaPagamento}
                onChange={(v) => atualizar({ formaPagamento: v })}
              />

              {!usaCartao && (
                <select aria-label="Conta" value={r.contaId} onChange={(e) => atualizar({ contaId: e.target.value })} className={CAMPO}>
                  {contas.map((c) => (
                    <option key={c.id} value={c.id}>{c.nome}</option>
                  ))}
                </select>
              )}

              {usaCartao && (
                <>
                  <select aria-label="Cartão" value={r.cartaoId} onChange={(e) => atualizar({ cartaoId: e.target.value })} className={CAMPO}>
                    {cadastros.cartoes.map((c) => (
                      <option key={c.id} value={c.id}>{c.nome}</option>
                    ))}
                  </select>

                  <Segmento
                    opcoes={[
                      ['avista', 'À vista'],
                      ['parcelado', 'Parcelado'],
                    ]}
                    valor={r.parcelado ? 'parcelado' : 'avista'}
                    onChange={(v) => atualizar({ parcelado: v === 'parcelado' })}
                  />

                  {r.parcelado && (
                    <select
                      aria-label="Número de parcelas"
                      value={r.numeroParcelas}
                      onChange={(e) => atualizar({ numeroParcelas: Number(e.target.value) })}
                      className={CAMPO}
                    >
                      {PARCELAS_OPCOES.map((n) => (
                        <option key={n} value={n}>{n}x</option>
                      ))}
                    </select>
                  )}

                  {cartao && r.centavos > 0 && (
                    <p className="text-xs text-zinc-500 dark:text-zinc-400">
                      {resumoCompraCartao(cartao, r.data, r.centavos, r.parcelado ? r.numeroParcelas : 1)}
                    </p>
                  )}
                </>
              )}
            </div>
          )}
        </div>

        {erro && (
          <p role="alert" className="mt-3 text-sm text-rose-600 dark:text-rose-400">
            {erro}
          </p>
        )}

        <button
          type="button"
          onClick={salvar}
          disabled={salvando || r.centavos <= 0}
          className={`mt-4 w-full rounded-2xl py-3.5 text-sm font-semibold text-white transition-colors disabled:opacity-50 ${
            r.natureza === 'receita' ? 'bg-emerald-600 hover:bg-emerald-700' : 'bg-rose-600 hover:bg-rose-700'
          }`}
        >
          {salvando ? 'Salvando…' : edicao ? `Salvar alteração de ${formatarBRL(r.centavos)}` : `Salvar ${r.natureza} de ${formatarBRL(r.centavos)}`}
        </button>
      </div>
    </div>
  )
}
