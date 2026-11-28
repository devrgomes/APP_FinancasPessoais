import { useEffect, useMemo, useState } from 'react'
import { restaurarDadosFicticios } from '../dados-ficticios'
import type { LancamentoLista } from '../dominio/lancamentos'
import type { Cadastros, Evento } from '../dominio/tipos'
import { montarVisaoInicio } from '../servicos/visaoInicio'
import { aplicarTema, lerTemaSalvo, resolverTema, type Tema } from '../tema'
import { ConfirmarExclusao } from './ConfirmarExclusao'
import { dataDeHoje, formatarDataISO } from './formato'
import { FormularioLancamento } from './FormularioLancamento'
import { ListaLancamentos } from './ListaLancamentos'
import { garantirDadosIniciais, repositorio } from './repositorio'
import { TelaInicio } from './TelaInicio'

interface Estado {
  cadastros: Cadastros
  eventos: Evento[]
}

type Tela = 'inicio' | 'lancamentos'

/** Uma ação por vez: criar, editar ou excluir. */
type Acao =
  | { tipo: 'novo' }
  | { tipo: 'editar'; evento: Evento }
  | { tipo: 'excluir'; lancamento: LancamentoLista }

function mensagemDe(e: unknown): string {
  return e instanceof Error ? e.message : 'Erro inesperado'
}

export function App() {
  const [tema, setTema] = useState<Tema>(() => resolverTema(lerTemaSalvo()))
  const [estado, setEstado] = useState<Estado | null>(null)
  const [acao, setAcao] = useState<Acao | null>(null)
  const [tela, setTela] = useState<Tela>('inicio')
  const [erro, setErro] = useState<string | null>(null)
  const [ocupado, setOcupado] = useState(false)

  useEffect(() => {
    aplicarTema(tema)
  }, [tema])

  async function carregar(): Promise<void> {
    await garantirDadosIniciais()
    setEstado(await repositorio.carregar())
  }

  useEffect(() => {
    carregar().catch((e: unknown) => setErro(mensagemDe(e)))
    // carregamento inicial único
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  // a Tela de Início é recalculada sempre que os dados mudam, pelo domínio
  const visao = useMemo(
    () => (estado ? montarVisaoInicio(estado.cadastros, estado.eventos, dataDeHoje()) : null),
    [estado],
  )

  async function restaurar(): Promise<void> {
    setOcupado(true)
    setErro(null)
    try {
      await restaurarDadosFicticios(repositorio)
      await carregar()
    } catch (e) {
      setErro(mensagemDe(e))
    } finally {
      setOcupado(false)
    }
  }

  async function aoConcluirAcao(): Promise<void> {
    setAcao(null)
    try {
      await carregar()
    } catch (e) {
      setErro(mensagemDe(e))
    }
  }

  function iniciarEdicao(id: string): void {
    const evento = estado?.eventos.find((e) => e.id === id)
    if (!evento) {
      setErro('Lançamento não encontrado')
      return
    }
    setAcao({ tipo: 'editar', evento })
  }

  const alternarTema = () => setTema((atual) => (atual === 'escuro' ? 'claro' : 'escuro'))

  return (
    <div className="min-h-dvh bg-zinc-50 text-zinc-900 dark:bg-[#0f1113] dark:text-zinc-100">
      <header className="sticky top-0 z-10 flex items-center justify-between gap-3 bg-zinc-50/85 px-4 pb-3 pt-[calc(env(safe-area-inset-top)+0.75rem)] backdrop-blur dark:bg-[#0f1113]/85 lg:px-8">
        <div className="min-w-0">
          <p className="text-xs text-zinc-500 dark:text-zinc-400">{visao ? formatarDataISO(visao.hoje) : ' '}</p>
          <h1 className="text-lg font-semibold">{tela === 'inicio' ? 'Início' : 'Lançamentos'}</h1>
        </div>
        <div className="flex shrink-0 items-center gap-1">
          {import.meta.env.DEV && (
            <button
              type="button"
              onClick={restaurar}
              disabled={ocupado}
              aria-label="Restaurar dados de exemplo"
              className="rounded-lg px-2 py-1.5 text-xs text-zinc-500 hover:bg-zinc-100 disabled:opacity-50 dark:text-zinc-400 dark:hover:bg-zinc-900"
            >
              Restaurar
            </button>
          )}
          <button
            type="button"
            onClick={() => setTela(tela === 'inicio' ? 'lancamentos' : 'inicio')}
            className="rounded-lg px-2 py-1.5 text-xs text-zinc-500 hover:bg-zinc-100 dark:text-zinc-400 dark:hover:bg-zinc-900"
          >
            {tela === 'inicio' ? 'Lançamentos' : 'Início'}
          </button>
          <button
            type="button"
            onClick={alternarTema}
            className="rounded-lg border border-zinc-200 px-3 py-1.5 text-xs hover:bg-zinc-100 dark:border-zinc-800 dark:hover:bg-zinc-900"
          >
            {tema === 'escuro' ? 'Claro' : 'Escuro'}
          </button>
        </div>
      </header>

      <main>
        {erro && (
          <p role="alert" className="mx-auto mb-4 max-w-5xl px-4 text-sm text-rose-600 dark:text-rose-400 lg:px-8">
            {erro}
          </p>
        )}
        {tela === 'lancamentos' && estado ? (
          <ListaLancamentos
            eventos={estado.eventos}
            onVoltar={() => setTela('inicio')}
            onEditar={iniciarEdicao}
            onExcluir={(lancamento) => setAcao({ tipo: 'excluir', lancamento })}
          />
        ) : visao ? (
          <TelaInicio visao={visao} />
        ) : (
          !erro && <p className="px-4 py-10 text-center text-sm text-zinc-500">Carregando…</p>
        )}
      </main>

      {estado && (
        <button
          type="button"
          onClick={() => setAcao({ tipo: 'novo' })}
          aria-label="Novo lançamento"
          className="fixed bottom-[calc(env(safe-area-inset-bottom)+1.5rem)] right-5 z-40 flex size-14 items-center justify-center rounded-full bg-zinc-900 text-3xl leading-none text-white shadow-lg hover:bg-zinc-700 dark:bg-zinc-100 dark:text-zinc-900 dark:hover:bg-zinc-300 lg:bottom-8 lg:right-8"
        >
          +
        </button>
      )}

      {acao?.tipo === 'novo' && estado && (
        <FormularioLancamento cadastros={estado.cadastros} onFechar={() => setAcao(null)} onSalvo={aoConcluirAcao} />
      )}
      {acao?.tipo === 'editar' && estado && (
        <FormularioLancamento
          cadastros={estado.cadastros}
          edicao={{ lancamentoId: acao.evento.id, evento: acao.evento }}
          onFechar={() => setAcao(null)}
          onSalvo={aoConcluirAcao}
        />
      )}
      {acao?.tipo === 'excluir' && (
        <ConfirmarExclusao lancamento={acao.lancamento} onCancelar={() => setAcao(null)} onConfirmado={aoConcluirAcao} />
      )}
    </div>
  )
}
