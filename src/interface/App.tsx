import { useEffect, useState } from 'react'
import { restaurarDadosFicticios } from '../dados-ficticios'
import { montarVisaoInicio, type VisaoInicio } from '../servicos/visaoInicio'
import { aplicarTema, lerTemaSalvo, resolverTema, type Tema } from '../tema'
import { dataDeHoje, formatarDataISO } from './formato'
import { garantirDadosIniciais, repositorio } from './repositorio'
import { TelaInicio } from './TelaInicio'

function mensagemDe(e: unknown): string {
  return e instanceof Error ? e.message : 'Erro inesperado'
}

export function App() {
  const [tema, setTema] = useState<Tema>(() => resolverTema(lerTemaSalvo()))
  const [visao, setVisao] = useState<VisaoInicio | null>(null)
  const [erro, setErro] = useState<string | null>(null)
  const [ocupado, setOcupado] = useState(false)

  useEffect(() => {
    aplicarTema(tema)
  }, [tema])

  async function carregar(): Promise<void> {
    await garantirDadosIniciais()
    const { cadastros, eventos } = await repositorio.carregar()
    setVisao(montarVisaoInicio(cadastros, eventos, dataDeHoje()))
  }

  useEffect(() => {
    carregar().catch((e: unknown) => setErro(mensagemDe(e)))
    // carregamento inicial único
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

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

  const alternarTema = () => setTema((atual) => (atual === 'escuro' ? 'claro' : 'escuro'))

  return (
    <div className="min-h-dvh bg-zinc-50 text-zinc-900 dark:bg-[#0f1113] dark:text-zinc-100">
      <header className="sticky top-0 z-10 flex items-center justify-between gap-3 bg-zinc-50/85 px-4 pb-3 pt-[calc(env(safe-area-inset-top)+0.75rem)] backdrop-blur dark:bg-[#0f1113]/85 lg:px-8">
        <div className="min-w-0">
          <p className="text-xs text-zinc-500 dark:text-zinc-400">{visao ? formatarDataISO(visao.hoje) : ' '}</p>
          <h1 className="text-lg font-semibold">Início</h1>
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
        {visao ? (
          <TelaInicio visao={visao} />
        ) : (
          !erro && <p className="px-4 py-10 text-center text-sm text-zinc-500">Carregando…</p>
        )}
      </main>
    </div>
  )
}
