import { useEffect, useState } from 'react'
import { aplicarTema, lerTemaSalvo, resolverTema, type Tema } from '../tema'

export function App() {
  const [tema, setTema] = useState<Tema>(() => resolverTema(lerTemaSalvo()))

  useEffect(() => {
    aplicarTema(tema)
  }, [tema])

  const alternar = () => setTema((atual) => (atual === 'escuro' ? 'claro' : 'escuro'))

  return (
    <div className="min-h-dvh bg-zinc-50 text-zinc-900 dark:bg-[#0f1113] dark:text-zinc-100">
      <header className="flex items-center justify-between px-5 py-4">
        <div>
          <p className="text-sm font-medium text-zinc-500 dark:text-zinc-400">Finanças Pessoais</p>
          <p className="text-xs text-zinc-400 dark:text-zinc-500">Fase 0 · fundação do protótipo</p>
        </div>
        <button
          type="button"
          onClick={alternar}
          className="rounded-lg border border-zinc-200 px-3 py-1.5 text-sm hover:bg-zinc-100 dark:border-zinc-800 dark:hover:bg-zinc-900"
        >
          {tema === 'escuro' ? 'Modo claro' : 'Modo escuro'}
        </button>
      </header>

      <main className="px-5 pt-10">
        <section className="rounded-2xl border border-zinc-200 bg-white p-6 dark:border-zinc-800 dark:bg-zinc-900/60">
          <p className="text-sm text-zinc-500 dark:text-zinc-400">Patrimônio líquido</p>
          <p className="mt-1 text-3xl font-semibold tracking-tight">R$ 0,00</p>
          <p className="mt-2 text-sm text-zinc-400">Os módulos serão construídos nas próximas fases.</p>
        </section>
      </main>
    </div>
  )
}
