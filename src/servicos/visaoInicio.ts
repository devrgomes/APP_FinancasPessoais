import { adicionarMeses, fimDoMes, refDe, type DataISO, type RefFatura } from '../dominio/datas'
import { calcularDisponibilidade, calcularEvolucao, calcularSnapshot, somarDespesasPrevistas } from '../dominio/patrimonio'
import type { Cadastros, Evento } from '../dominio/tipos'

const ABREV = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez']

/** Rótulo curto de um mês de fatura: 'AAAA-MM' -> 'mar/26'. */
export function rotuloRef(ref: string): string {
  const mes = Number(ref.slice(5, 7))
  return `${ABREV[mes - 1]}/${ref.slice(2, 4)}`
}

export interface PontoEvolucao {
  ref: RefFatura
  rotulo: string
  patrimonioFinal: number
  variacao: number
  dinheiroNovo: number
  rendimentosLiquidos: number
  valorizacao: number
  aportes: number
}

export interface VisaoInicio {
  hoje: DataISO
  patrimonioLiquido: number
  variacaoMes: number
  variacaoMesPercentual: number | null
  caixaTotal: number
  faturasAbertas: number
  disponivelParaGastar: number
  comprometimentoFuturo: number
  evolucao: PontoEvolucao[]
  mesAtual: PontoEvolucao
}

/**
 * Organiza, para a tela Início, os resultados já calculados pelo domínio.
 * Não há cálculo financeiro novo aqui: cada número vem de calcularSnapshot,
 * calcularDisponibilidade ou calcularEvolucao.
 */
/**
 * Percentual só é exibido quando a variação fica abaixo de 100% da base.
 * Evita valores como -2287366% quando o patrimônio inicial é quase zero.
 */
function percentualVisivel(variacao: number, base: number): number | null {
  if (base === 0) return null
  const pct = (variacao / base) * 100
  return Math.abs(pct) < 100 ? pct : null
}

export function montarVisaoInicio(cadastros: Cadastros, eventos: Evento[], hoje: DataISO): VisaoInicio {
  const refHoje = refDe(hoje)
  const refs = Array.from({ length: 12 }, (_, i) => adicionarMeses(refHoje, i - 11))

  const evolucao: PontoEvolucao[] = refs.map((ref) => {
    const inicio = fimDoMes(adicionarMeses(ref, -1))
    const fim = ref === refHoje ? hoje : fimDoMes(ref)
    const e = calcularEvolucao(cadastros, eventos, inicio, fim)
    return {
      ref,
      rotulo: rotuloRef(ref),
      patrimonioFinal: e.patrimonioFinal,
      variacao: e.variacao,
      dinheiroNovo: e.dinheiroNovo,
      rendimentosLiquidos: e.rendimentosLiquidos,
      valorizacao: e.valorizacao,
      aportes: e.aportes,
    }
  })

  const snap = calcularSnapshot(cadastros, eventos, hoje)
  const disp = calcularDisponibilidade(snap, somarDespesasPrevistas([], hoje))
  const mesAtual = evolucao[evolucao.length - 1]
  const inicioMes = mesAtual.patrimonioFinal - mesAtual.variacao

  return {
    hoje,
    patrimonioLiquido: snap.patrimonioLiquido,
    variacaoMes: mesAtual.variacao,
    variacaoMesPercentual: percentualVisivel(mesAtual.variacao, inicioMes),
    caixaTotal: snap.caixa,
    faturasAbertas: snap.faturasAteAtual,
    disponivelParaGastar: disp.disponivelParaGastar,
    comprometimentoFuturo: disp.comprometimentoFuturo,
    evolucao,
    mesAtual,
  }
}
