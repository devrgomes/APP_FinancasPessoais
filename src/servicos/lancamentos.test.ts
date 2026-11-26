import { describe, it, expect } from 'vitest'
import { calcularFaturas } from '../dominio/cartoes'
import { calcularSnapshot } from '../dominio/patrimonio'
import type { Cadastros } from '../dominio/tipos'
import { criarRepositorioMemoria } from '../persistencia/memoria'
import { criarServicoLancamentos } from './lancamentos'

const CAD: Cadastros = {
  contas: [{ id: 'corrente', nome: 'Corrente', reservada: false, saldoInicial: 1000000 }],
  cartoes: [
    { id: 'visa', nome: 'Visa', banco: 'A', bandeira: 'Visa', limite: 1000000, diaFechamento: 5, diaVencimento: 15 },
  ],
  investimentos: [],
  bens: [],
  dividas: [],
}

function ambiente() {
  const repo = criarRepositorioMemoria(CAD)
  const lancar = criarServicoLancamentos(repo)
  const estado = async (data: string) => {
    const { cadastros, eventos } = await repo.carregar()
    return { snap: calcularSnapshot(cadastros, eventos, data), eventos, cadastros }
  }
  return { lancar, estado, repo }
}

describe('lançamento rápido', () => {
  it('receita entra na conta e aumenta o patrimônio', async () => {
    const a = ambiente()
    await a.lancar.registrar({
      id: 'r1', natureza: 'receita', valor: 500000, categoriaId: 'salario', data: '2026-03-05',
      pagamento: { tipo: 'conta', contaId: 'corrente' },
    })
    const { snap } = await a.estado('2026-03-05')
    expect(snap.caixa).toBe(1500000)
    expect(snap.patrimonioLiquido).toBe(1500000)
  })

  it('despesa à vista reduz o caixa e o patrimônio', async () => {
    const a = ambiente()
    await a.lancar.registrar({
      id: 'd1', natureza: 'despesa', valor: 3590, descricao: 'Mercado', categoriaId: 'alimentacao', data: '2026-03-05',
      pagamento: { tipo: 'conta', contaId: 'corrente' },
    })
    const { snap } = await a.estado('2026-03-05')
    expect(snap.caixa).toBe(1000000 - 3590)
    expect(snap.patrimonioLiquido).toBe(1000000 - 3590)
  })

  it('compra à vista no cartão cria obrigação de uma parcela', async () => {
    const a = ambiente()
    await a.lancar.registrar({
      id: 'c1', natureza: 'despesa', valor: 30000, categoriaId: 'lazer', data: '2026-03-03',
      pagamento: { tipo: 'cartao', cartaoId: 'visa', numeroParcelas: 1 },
    })
    const { snap } = await a.estado('2026-03-03')
    expect(snap.caixa).toBe(1000000)
    expect(snap.passivos).toBe(30000)
    expect(snap.patrimonioLiquido).toBe(970000)
  })

  it('compra parcelada cria uma parcela por fatura e reduz o patrimônio pelo total', async () => {
    const a = ambiente()
    await a.lancar.registrar({
      id: 'c2', natureza: 'despesa', valor: 300000, categoriaId: 'vestuario', data: '2026-03-15',
      pagamento: { tipo: 'cartao', cartaoId: 'visa', numeroParcelas: 3 },
    })
    const { cadastros, eventos, snap } = await a.estado('2026-03-15')
    const faturas = calcularFaturas(cadastros.cartoes[0], eventos, '2026-03-15')
    expect(faturas.map((f) => f.ref)).toEqual(['2026-04', '2026-05', '2026-06'])
    expect(snap.patrimonioLiquido).toBe(700000)
  })

  it('recusa compra acima do limite do cartão', async () => {
    const a = ambiente()
    await expect(
      a.lancar.registrar({
        id: 'c3', natureza: 'despesa', valor: 1100000, categoriaId: 'lazer', data: '2026-03-03',
        pagamento: { tipo: 'cartao', cartaoId: 'visa', numeroParcelas: 1 },
      }),
    ).rejects.toThrow(/limite/)
  })

  it('recusa conta ou cartão inexistente', async () => {
    const a = ambiente()
    await expect(
      a.lancar.registrar({
        id: 'd2', natureza: 'despesa', valor: 1000, categoriaId: 'lazer', data: '2026-03-03',
        pagamento: { tipo: 'conta', contaId: 'nao-existe' },
      }),
    ).rejects.toThrow(/não encontrada/)
  })

  it('recusa valor zero', async () => {
    const a = ambiente()
    await expect(
      a.lancar.registrar({
        id: 'd3', natureza: 'despesa', valor: 0, categoriaId: 'lazer', data: '2026-03-03',
        pagamento: { tipo: 'conta', contaId: 'corrente' },
      }),
    ).rejects.toThrow(/maior que zero/)
  })

  it('recusa parcelamento inválido', async () => {
    const a = ambiente()
    await expect(
      a.lancar.registrar({
        id: 'c4', natureza: 'despesa', valor: 1000, categoriaId: 'lazer', data: '2026-03-03',
        pagamento: { tipo: 'cartao', cartaoId: 'visa', numeroParcelas: 0 },
      }),
    ).rejects.toThrow(/parcelas/i)
  })

  it('receita não pode ser lançada no cartão', async () => {
    const a = ambiente()
    await expect(
      a.lancar.registrar({
        id: 'r2', natureza: 'receita', valor: 1000, categoriaId: 'salario', data: '2026-03-03',
        pagamento: { tipo: 'cartao', cartaoId: 'visa', numeroParcelas: 1 },
      }),
    ).rejects.toThrow(/entram em uma conta/)
  })
})
