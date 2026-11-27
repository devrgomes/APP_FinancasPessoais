import { describe, it, expect } from 'vitest'
import { calcularSnapshot } from './patrimonio'
import type { Cadastros } from './tipos'
import { criarRepositorioMemoria } from '../persistencia/memoria'
import { criarServicoLancamentos } from '../servicos/lancamentos'

const CAD: Cadastros = {
  contas: [{ id: 'corrente', nome: 'Corrente', reservada: false, saldoInicial: 1000000 }],
  cartoes: [
    { id: 'visa', nome: 'Visa', banco: 'A', bandeira: 'Visa', limite: 500000000, diaFechamento: 5, diaVencimento: 15 },
  ],
  investimentos: [],
  bens: [],
  dividas: [],
}

function ambiente() {
  const repo = criarRepositorioMemoria(CAD)
  const lancar = criarServicoLancamentos(repo)
  const snap = async (data: string) => {
    const { cadastros, eventos } = await repo.carregar()
    return calcularSnapshot(cadastros, eventos, data)
  }
  return { lancar, snap }
}

describe('regra de saldo para despesas à vista', () => {
  it('aceita despesa igual ao saldo da conta', async () => {
    const a = ambiente()
    await a.lancar.registrar({
      id: 'd1', natureza: 'despesa', valor: 1000000, categoriaId: 'lazer', data: '2026-03-05',
      pagamento: { tipo: 'conta', contaId: 'corrente' },
    })
    expect((await a.snap('2026-03-05')).caixa).toBe(0)
  })

  it('recusa despesa acima do saldo, com o saldo disponível na mensagem', async () => {
    const a = ambiente()
    await expect(
      a.lancar.registrar({
        id: 'd2', natureza: 'despesa', valor: 1000001, categoriaId: 'lazer', data: '2026-03-05',
        pagamento: { tipo: 'conta', contaId: 'corrente' },
      }),
    ).rejects.toThrow(/Saldo insuficiente em Corrente: disponível R\$\s10\.000,00/)
  })

  it('considera o saldo na data da despesa, não o saldo final', async () => {
    const a = ambiente()
    // receita de R$ 5.000 só em 10/03
    await a.lancar.registrar({
      id: 'r1', natureza: 'receita', valor: 500000, categoriaId: 'salario', data: '2026-03-10',
      pagamento: { tipo: 'conta', contaId: 'corrente' },
    })
    // em 05/03 o saldo era R$ 10.000; a despesa de R$ 12.000 não cabe
    await expect(
      a.lancar.registrar({
        id: 'd3', natureza: 'despesa', valor: 1200000, categoriaId: 'lazer', data: '2026-03-05',
        pagamento: { tipo: 'conta', contaId: 'corrente' },
      }),
    ).rejects.toThrow(/Saldo insuficiente/)
  })

  it('compra no cartão não depende do saldo da conta', async () => {
    const a = ambiente()
    await a.lancar.registrar({
      id: 'c1', natureza: 'despesa', valor: 2000000, categoriaId: 'lazer', data: '2026-03-03',
      pagamento: { tipo: 'cartao', cartaoId: 'visa', numeroParcelas: 1 },
    })
    expect((await a.snap('2026-03-03')).caixa).toBe(1000000)
  })
})

describe('limite máximo de R$ 1.000.000,00 por lançamento', () => {
  it('aceita receita de exatamente R$ 1.000.000,00', async () => {
    const a = ambiente()
    await a.lancar.registrar({
      id: 'r2', natureza: 'receita', valor: 100000000, categoriaId: 'salario', data: '2026-03-05',
      pagamento: { tipo: 'conta', contaId: 'corrente' },
    })
    expect((await a.snap('2026-03-05')).caixa).toBe(1000000 + 100000000)
  })

  it('recusa receita acima de R$ 1.000.000,00', async () => {
    const a = ambiente()
    await expect(
      a.lancar.registrar({
        id: 'r3', natureza: 'receita', valor: 100000001, categoriaId: 'salario', data: '2026-03-05',
        pagamento: { tipo: 'conta', contaId: 'corrente' },
      }),
    ).rejects.toThrow(/1\.000\.000/)
  })

  it('recusa compra no cartão acima de R$ 1.000.000,00, mesmo com limite maior', async () => {
    const a = ambiente()
    await expect(
      a.lancar.registrar({
        id: 'c2', natureza: 'despesa', valor: 100000001, categoriaId: 'lazer', data: '2026-03-03',
        pagamento: { tipo: 'cartao', cartaoId: 'visa', numeroParcelas: 1 },
      }),
    ).rejects.toThrow(/1\.000\.000/)
  })
})
