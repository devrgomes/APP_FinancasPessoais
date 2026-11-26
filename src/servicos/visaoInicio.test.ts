import { describe, it, expect } from 'vitest'
import { criarRepositorioFicticio } from '../dados-ficticios'
import { calcularDisponibilidade, calcularSnapshot, somarDespesasPrevistas } from '../dominio/patrimonio'
import { montarVisaoInicio } from './visaoInicio'

const HOJE = '2026-11-26'

describe('visão da tela Início', () => {
  it('exibe exatamente os números calculados pelo domínio', async () => {
    const repo = await criarRepositorioFicticio()
    const { cadastros, eventos } = await repo.carregar()
    const visao = montarVisaoInicio(cadastros, eventos, HOJE)
    const snap = calcularSnapshot(cadastros, eventos, HOJE)
    const disp = calcularDisponibilidade(snap, somarDespesasPrevistas([], HOJE))

    expect(visao.patrimonioLiquido).toBe(snap.patrimonioLiquido)
    expect(visao.caixaTotal).toBe(snap.caixa)
    expect(visao.faturasAbertas).toBe(snap.faturasAteAtual)
    expect(visao.disponivelParaGastar).toBe(disp.disponivelParaGastar)
    expect(visao.comprometimentoFuturo).toBe(snap.faturasFuturas)
  })

  it('apresenta 12 meses, do mais antigo ao atual', async () => {
    const repo = await criarRepositorioFicticio()
    const { cadastros, eventos } = await repo.carregar()
    const visao = montarVisaoInicio(cadastros, eventos, HOJE)
    expect(visao.evolucao).toHaveLength(12)
    expect(visao.evolucao[0].rotulo).toBe('dez/25')
    expect(visao.evolucao[11].rotulo).toBe('nov/26')
  })

  it('cada variação mensal é a soma de economia, rendimentos e valorização', async () => {
    const repo = await criarRepositorioFicticio()
    const { cadastros, eventos } = await repo.carregar()
    const visao = montarVisaoInicio(cadastros, eventos, HOJE)
    for (const p of visao.evolucao) {
      expect(p.variacao).toBe(p.dinheiroNovo + p.rendimentosLiquidos + p.valorizacao)
    }
  })

  it('o último ponto do gráfico é o patrimônio de hoje', async () => {
    const repo = await criarRepositorioFicticio()
    const { cadastros, eventos } = await repo.carregar()
    const visao = montarVisaoInicio(cadastros, eventos, HOJE)
    expect(visao.evolucao[11].patrimonioFinal).toBe(visao.patrimonioLiquido)
    expect(visao.variacaoMes).toBe(visao.mesAtual.variacao)
  })
})
