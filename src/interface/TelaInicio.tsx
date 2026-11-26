import { formatarBRL } from '../dominio/dinheiro'
import type { VisaoInicio } from '../servicos/visaoInicio'
import { comSinal, formatarPercentual } from './formato'
import { GraficoEvolucao } from './GraficoEvolucao'

// min-w-0 permite que o card encolha dentro da grade em vez de estourar a largura
const CARD = 'min-w-0 rounded-2xl border border-zinc-200 bg-white p-4 sm:p-5 dark:border-zinc-800 dark:bg-zinc-900/60'
const ROTULO = 'text-xs font-medium uppercase tracking-wide text-zinc-500 dark:text-zinc-400'
const AJUDA = 'mt-2 text-xs leading-relaxed text-zinc-500 dark:text-zinc-400'

// Tamanho proporcional à largura da tela: valores longos cabem sem quebrar nem vazar.
// nowrap impede que "R$" e o número sejam separados em linhas diferentes.
const VALOR_PRINCIPAL = 'mt-2 whitespace-nowrap font-semibold tracking-tight tabular-nums text-[clamp(1.875rem,9vw,2.25rem)]'
const VALOR_SECUNDARIO = 'mt-2 whitespace-nowrap font-semibold tabular-nums text-[clamp(1rem,5.2vw,1.5rem)]'

function corDe(valor: number): string {
  if (valor > 0) return 'text-emerald-600 dark:text-emerald-400'
  if (valor < 0) return 'text-rose-600 dark:text-rose-400'
  return 'text-zinc-500 dark:text-zinc-400'
}

interface LinhaProps {
  nome: string
  valor: number
  descricao: string
}

function Linha({ nome, valor, descricao }: LinhaProps) {
  return (
    <div className="flex items-center justify-between gap-3 py-3">
      <div className="min-w-0">
        <p className="text-sm font-medium">{nome}</p>
        <p className="text-xs text-zinc-500 dark:text-zinc-400">{descricao}</p>
      </div>
      <p className={`shrink-0 whitespace-nowrap text-sm font-semibold tabular-nums ${corDe(valor)}`}>{comSinal(valor)}</p>
    </div>
  )
}

function Legenda() {
  const itens: [string, string][] = [
    ['bg-emerald-400', 'Economia'],
    ['bg-sky-400', 'Rendimentos'],
    ['bg-violet-400', 'Valorização'],
    ['bg-rose-400', 'Perdas e depreciação'],
  ]
  return (
    <ul className="mt-4 flex flex-wrap gap-x-4 gap-y-2 text-xs text-zinc-500 dark:text-zinc-400">
      {itens.map(([cor, nome]) => (
        <li key={nome} className="flex items-center gap-1.5">
          <span className={`size-2 shrink-0 rounded-full ${cor}`} />
          {nome}
        </li>
      ))}
    </ul>
  )
}

export function TelaInicio({ visao }: { visao: VisaoInicio }) {
  const mes = visao.mesAtual
  return (
    <div className="mx-auto grid max-w-5xl grid-cols-1 gap-4 px-4 pb-10 lg:grid-cols-5 lg:px-8">
      <section className={`${CARD} lg:col-span-3`}>
        <p className={ROTULO}>Patrimônio líquido</p>
        <p className={VALOR_PRINCIPAL}>{formatarBRL(visao.patrimonioLiquido)}</p>
        <p className={`mt-3 text-sm font-medium tabular-nums ${corDe(visao.variacaoMes)}`}>
          {comSinal(visao.variacaoMes)}
          {visao.variacaoMesPercentual !== null && ` (${formatarPercentual(visao.variacaoMesPercentual)})`} no mês
        </p>
        <p className={AJUDA}>Caixa, investimentos e bens, menos faturas e dívidas.</p>
      </section>

      <div className="grid min-w-0 grid-cols-2 gap-3 sm:gap-4 lg:col-span-2 lg:grid-cols-1">
        <section className={CARD}>
          <p className={ROTULO}>Disponível para gastar</p>
          <p className={VALOR_SECUNDARIO}>{formatarBRL(visao.disponivelParaGastar)}</p>
          <p className={AJUDA}>Sem reservas e descontadas as faturas abertas de {formatarBRL(visao.faturasAbertas)}.</p>
        </section>
        <section className={CARD}>
          <p className={ROTULO}>Comprometido no futuro</p>
          <p className={VALOR_SECUNDARIO}>{formatarBRL(visao.comprometimentoFuturo)}</p>
          <p className={AJUDA}>Parcelas de faturas que ainda não começaram.</p>
        </section>
      </div>

      <section className={`${CARD} lg:col-span-3`}>
        <div className="flex items-baseline justify-between gap-2">
          <p className={ROTULO}>Evolução patrimonial</p>
          <p className="text-xs text-zinc-500 dark:text-zinc-400">últimos 12 meses</p>
        </div>
        <div className="mt-4 text-zinc-400 dark:text-zinc-500">
          <GraficoEvolucao pontos={visao.evolucao} />
        </div>
        <Legenda />
      </section>

      <section className={`${CARD} lg:col-span-2`}>
        <p className={ROTULO}>Resumo do mês</p>
        <div className="mt-2 divide-y divide-zinc-200 dark:divide-zinc-800">
          <Linha nome="Economia" valor={mes.dinheiroNovo} descricao="Receitas menos despesas e compras" />
          <Linha nome="Rendimentos" valor={mes.rendimentosLiquidos} descricao="Juros, já descontados IOF e IR" />
          <Linha nome="Valorização" valor={mes.valorizacao} descricao="Variação de bens" />
        </div>
        <p className={AJUDA}>
          Aportes ({formatarBRL(mes.aportes)}) e transferências entre contas próprias não contam como dinheiro novo.
        </p>
      </section>
    </div>
  )
}
