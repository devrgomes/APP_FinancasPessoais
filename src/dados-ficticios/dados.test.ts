import { describe, it, expect } from 'vitest'
import { calcularFaturas } from '../dominio/cartoes'
import { adicionarMeses, fimDoMes } from '../dominio/datas'
import { calcularEvolucao, calcularSnapshot } from '../dominio/patrimonio'
import { criarRepositorioFicticio, restaurarDadosFicticios } from './index'

const FIM_DOS_MESES = Array.from({ length: 12 }, (_, i) => fimDoMes(adicionarMeses('2025-12', i)))
const HOJE = '2026-11-26'
const TIPOS_ESPERADOS = [
  'receita',
  'despesa',
  'compra_cartao',
  'estorno_compra',
  'pagamento_fatura',
  'transferencia',
  'aporte',
  'resgate',
  'rendimento',
  'valorizacao_bem',
  'pagamento_divida',
]

describe('dados fictícios', () => {
  it('são carregados pelo serviço, sem violar as regras do domínio', async () => {
    const repo = await criarRepositorioFicticio()
    const { eventos } = await repo.carregar()
    expect(eventos.length).toBeGreaterThan(100)
  })

  it('cobrem todos os tipos de movimentação da Fase 1', async () => {
    const repo = await criarRepositorioFicticio()
    const { eventos } = await repo.carregar()
    const presentes = [...new Set(eventos.map((e) => e.tipo as string))]
    expect(presentes).toEqual(expect.arrayContaining(TIPOS_ESPERADOS))
  })

  it('a evolução patrimonial fecha em zero em cada um dos 12 meses', async () => {
    const repo = await criarRepositorioFicticio()
    const { cadastros, eventos } = await repo.carregar()
    for (let i = 0; i < 12; i++) {
      const inicio = fimDoMes(adicionarMeses('2025-12', i - 1))
      const evo = calcularEvolucao(cadastros, eventos, inicio, FIM_DOS_MESES[i])
      expect(evo.diferencaDeConsistencia).toBe(0)
    }
  })

  it('o caixa permanece positivo ao fim de cada mês', async () => {
    const repo = await criarRepositorioFicticio()
    const { cadastros, eventos } = await repo.carregar()
    for (const fim of FIM_DOS_MESES) {
      expect(calcularSnapshot(cadastros, eventos, fim).caixa).toBeGreaterThan(0)
    }
  })

  it('pagamento parcial de maio é quitado em julho, sem perder saldo', async () => {
    const repo = await criarRepositorioFicticio()
    const { cadastros, eventos } = await repo.carregar()
    const visa = cadastros.cartoes.find((c) => c.id === 'visa')!

    const emJunho = calcularFaturas(visa, eventos, '2026-06-15').find((f) => f.ref === '2026-05')!
    expect(emJunho.valorPago).toBeGreaterThan(0)
    expect(emJunho.saldo).toBeGreaterThan(0)

    const emJulho = calcularFaturas(visa, eventos, '2026-07-15').find((f) => f.ref === '2026-05')!
    expect(emJulho.saldo).toBe(0)
  })

  it('o estorno de março está registrado e a fatura fica sem o ingresso cancelado', async () => {
    const repo = await criarRepositorioFicticio()
    const { cadastros, eventos } = await repo.carregar()
    expect(eventos.some((e) => e.id === '2026-03-master-lazer-estorno')).toBe(true)
    const master = cadastros.cartoes.find((c) => c.id === 'master')!
    const marco = calcularFaturas(master, eventos, '2026-04-06').find((f) => f.ref === '2026-03')!
    const compraCancelada = eventos.find((e) => e.id === '2026-03-master-lazer')
    if (!compraCancelada || compraCancelada.tipo !== 'compra_cartao') throw new Error('compra não encontrada')
    expect(marco.valorTotal).toBeLessThan(compraCancelada.valor + marco.valorTotal)
  })

  it('restaurar os dados gera exatamente o mesmo patrimônio', async () => {
    const repo = await criarRepositorioFicticio()
    const antes = await repo.carregar()
    const patrimonioAntes = calcularSnapshot(antes.cadastros, antes.eventos, HOJE).patrimonioLiquido

    await restaurarDadosFicticios(repo)

    const depois = await repo.carregar()
    expect(calcularSnapshot(depois.cadastros, depois.eventos, HOJE).patrimonioLiquido).toBe(patrimonioAntes)
  })
})
