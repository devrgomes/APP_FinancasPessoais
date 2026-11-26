import { calcularFaturas } from '../dominio/cartoes'
import { adicionarMeses, dataVencimento, type DataISO } from '../dominio/datas'
import { CADASTROS_VAZIOS, type Cadastros, type Evento } from '../dominio/tipos'
import { percentualDe } from '../dominio/dinheiro'
import { criarRepositorioMemoria } from '../persistencia/memoria'
import type { RepositorioFinanceiro } from '../repositorios/tipos'
import { criarServicoFinanceiro } from '../servicos/financeiro'

/**
 * Cenário fictício de 12 meses (dez/2025 a nov/2026).
 * Nenhum valor de saldo ou patrimônio é digitado aqui: tudo entra como evento
 * pelo serviço financeiro, que valida cada operação com as regras do domínio.
 */

export const CADASTROS_FICTICIOS: Cadastros = {
  contas: [
    { id: 'conta-corrente', nome: 'Conta corrente', reservada: false, saldoInicial: 2000000 },
    { id: 'reserva', nome: 'Reserva de emergência', reservada: true, saldoInicial: 0 },
  ],
  cartoes: [
    { id: 'visa', nome: 'Visa Gold', banco: 'Banco Alfa', bandeira: 'Visa', limite: 1500000, diaFechamento: 5, diaVencimento: 15 },
    { id: 'master', nome: 'Mastercard Platinum', banco: 'Banco Beta', bandeira: 'Mastercard', limite: 1500000, diaFechamento: 25, diaVencimento: 5 },
  ],
  investimentos: [
    { id: 'cdb', nome: 'CDB Banco Alfa 110% CDI', categoria: 'CDB', instituicao: 'Banco Alfa', isentoIR: false },
    { id: 'tesouro-selic', nome: 'Tesouro Selic 2029', categoria: 'Tesouro Direto', instituicao: 'Tesouro Nacional', isentoIR: false },
    { id: 'lci', nome: 'LCI Banco Beta', categoria: 'LCI', instituicao: 'Banco Beta', isentoIR: true },
  ],
  bens: [{ id: 'carro', nome: 'Carro', valorInicial: 4500000 }],
  dividas: [{ id: 'emprestimo', nome: 'Empréstimo pessoal', saldoInicial: 2000000 }],
}

const CONTA = 'conta-corrente'
const RESERVA = 'reserva'
const HISTORICO = Array.from({ length: 12 }, (_, i) => adicionarMeses('2025-12', i))

type Servico = ReturnType<typeof criarServicoFinanceiro>
interface Acao {
  data: DataISO
  executar: (servico: Servico, repo: RepositorioFinanceiro) => Promise<void>
}

const dia = (ref: string, d: number): DataISO => `${ref}-${String(d).padStart(2, '0')}`

async function pagarFatura(
  servico: Servico,
  repo: RepositorioFinanceiro,
  cartaoId: string,
  ref: string,
  data: DataISO,
  parcial: boolean,
  sufixo: string,
): Promise<void> {
  const { cadastros, eventos } = await repo.carregar()
  const cartao = cadastros.cartoes.find((c) => c.id === cartaoId)
  if (!cartao) throw new Error(`Cartão ausente nos dados fictícios: ${cartaoId}`)
  const fatura = calcularFaturas(cartao, eventos, data).find((f) => f.ref === ref)
  if (!fatura || fatura.saldo <= 0) return
  const valor = parcial ? Math.floor(fatura.saldo / 2) : fatura.saldo
  await servico.registrar({
    id: `pag-${cartaoId}-${ref}${sufixo}`,
    data,
    tipo: 'pagamento_fatura',
    cartaoId,
    contaId: CONTA,
    faturaRef: ref,
    valor,
    descricao: parcial ? 'Pagamento parcial da fatura' : 'Pagamento da fatura',
  })
}

function montarAcoes(): Acao[] {
  const acoes: Acao[] = []
  // saldos dos investimentos, usados para calcular rendimentos na ordem cronológica
  const saldo = { cdb: 0, tesouro: 0, lci: 0 }

  const agendar = (data: DataISO, executar: Acao['executar']) => {
    acoes.push({ data, executar })
  }
  const lancar = (e: Evento) => agendar(e.data, (s) => s.registrar(e))
  const comprar = (
    id: string,
    cartaoId: string,
    data: DataISO,
    valor: number,
    parcelas: number,
    categoriaId: string,
    descricao: string,
  ) => agendar(data, (s) => s.registrarCompraCartao({ id, cartaoId, data, valor, numeroParcelas: parcelas, categoriaId, descricao }))

  // investimentos iniciais
  agendar('2025-12-15', async (s) => {
    saldo.cdb += 800000
    await s.registrar({
      id: 'aporte-cdb-inicial',
      data: '2025-12-15',
      tipo: 'aporte',
      contaId: CONTA,
      investimentoId: 'cdb',
      valor: 800000,
      descricao: 'Aplicação inicial no CDB',
    })
  })
  agendar('2026-02-10', async (s) => {
    saldo.lci += 150000
    await s.registrar({
      id: 'aporte-lci',
      data: '2026-02-10',
      tipo: 'aporte',
      contaId: CONTA,
      investimentoId: 'lci',
      valor: 150000,
      descricao: 'Aplicação na LCI',
    })
  })

  // compras parceladas que atravessam meses
  comprar('eletro-visa', 'visa', '2026-01-08', 360000, 10, 'casa', 'Eletrodoméstico em 10x')
  comprar('viagem-master', 'master', '2026-06-12', 120000, 6, 'viagem', 'Passagens em 6x')
  comprar('notebook-visa', 'visa', '2026-09-03', 240000, 12, 'tecnologia', 'Notebook em 12x')

  // eventos pontuais
  agendar('2026-05-31', (s) =>
    s.registrar({
      id: 'depreciacao-carro-2026',
      data: '2026-05-31',
      tipo: 'valorizacao_bem',
      bemId: 'carro',
      valor: -45000,
      descricao: 'Depreciação do veículo',
    }),
  )
  agendar('2026-08-20', async (s) => {
    const principal = 200000
    const bruto = principal + percentualDe(principal, 4)
    saldo.cdb -= bruto
    await s.resgatar({
      id: 'resgate-cdb-ago',
      contaId: CONTA,
      investimentoId: 'cdb',
      dataAplicacao: '2025-12-15',
      principal,
      valorBruto: bruto,
      data: '2026-08-20',
      descricao: 'Resgate parcial do CDB',
    })
  })

  // movimentos mensais
  HISTORICO.forEach((ref, i) => {
    lancar({ id: `${ref}-salario`, data: dia(ref, 5), tipo: 'receita', contaId: CONTA, valor: 950000, categoriaId: 'salario', descricao: 'Salário' })
    if (i % 3 === 1) {
      lancar({ id: `${ref}-freelance`, data: dia(ref, 18), tipo: 'receita', contaId: CONTA, valor: 120000, categoriaId: 'freelance', descricao: 'Projeto freelance' })
    }
    lancar({ id: `${ref}-aluguel`, data: dia(ref, 8), tipo: 'despesa', contaId: CONTA, valor: 220000, categoriaId: 'moradia', descricao: 'Aluguel' })
    lancar({ id: `${ref}-contas`, data: dia(ref, 12), tipo: 'despesa', contaId: CONTA, valor: 45000 + (i % 4) * 2000, categoriaId: 'moradia', descricao: 'Luz, água e internet' })
    lancar({ id: `${ref}-transporte`, data: dia(ref, 16), tipo: 'despesa', contaId: CONTA, valor: 25000 + (i % 5) * 1500, categoriaId: 'transporte', descricao: 'Combustível e transporte' })

    comprar(`${ref}-visa-mercado`, 'visa', dia(ref, 3), 70000 + (i % 3) * 5000, 1, 'alimentacao', 'Supermercado')
    comprar(`${ref}-visa-assinaturas`, 'visa', dia(ref, 2), 5990, 1, 'assinaturas', 'Streaming e apps')
    comprar(`${ref}-visa-restaurantes`, 'visa', dia(ref, 11), 15000 + (i % 4) * 3000, 1, 'alimentacao', 'Restaurantes')
    comprar(`${ref}-master-mercado`, 'master', dia(ref, 20), 45000 + (i % 2) * 4000, 1, 'alimentacao', 'Supermercado')
    comprar(`${ref}-master-lazer`, 'master', dia(ref, 22), 12000 + ((i + 1) % 3) * 4000, 1, 'lazer', 'Lazer')
    if (i % 4 === 2) comprar(`${ref}-master-vestuario`, 'master', dia(ref, 14), 18000, 1, 'vestuario', 'Roupas')
    if (ref === '2026-03') {
      // ingresso cancelado: estorno antes do pagamento da fatura
      agendar(dia(ref, 27), (s) =>
        s.estornarCompra({ id: `${ref}-master-lazer-estorno`, compraId: `${ref}-master-lazer`, data: dia(ref, 27), descricao: 'Ingresso cancelado' }),
      )
    }

    lancar({ id: `${ref}-reserva`, data: dia(ref, 6), tipo: 'transferencia', origemId: CONTA, destinoId: RESERVA, valor: 80000, descricao: 'Reserva de emergência' })
    lancar({ id: `${ref}-divida`, data: dia(ref, 20), tipo: 'pagamento_divida', contaId: CONTA, dividaId: 'emprestimo', valor: 150000, descricao: 'Parcela do empréstimo' })

    agendar(dia(ref, 25), async (s) => {
      const r = percentualDe(saldo.cdb, 1.1)
      saldo.cdb += r
      await s.registrar({ id: `${ref}-rendimento-cdb`, data: dia(ref, 25), tipo: 'rendimento', investimentoId: 'cdb', valor: r })
    })

    if (i >= 1) {
      agendar(dia(ref, 10), async (s) => {
        saldo.tesouro += 50000
        await s.registrar({
          id: `${ref}-aporte-tesouro`,
          data: dia(ref, 10),
          tipo: 'aporte',
          contaId: CONTA,
          investimentoId: 'tesouro-selic',
          valor: 50000,
          descricao: 'Aporte mensal no Tesouro Selic',
        })
      })
      agendar(dia(ref, 25), async (s) => {
        const r = percentualDe(saldo.tesouro, 0.9)
        saldo.tesouro += r
        await s.registrar({ id: `${ref}-rendimento-tesouro`, data: dia(ref, 25), tipo: 'rendimento', investimentoId: 'tesouro-selic', valor: r })
      })
    }

    if (i >= 3) {
      agendar(dia(ref, 25), async (s) => {
        const r = percentualDe(saldo.lci, 0.8)
        saldo.lci += r
        await s.registrar({ id: `${ref}-rendimento-lci`, data: dia(ref, 25), tipo: 'rendimento', investimentoId: 'lci', valor: r })
      })
    }
  })

  // pagamentos das faturas no vencimento; Visa de maio paga pela metade e quitada em julho
  const cartoes = [
    { id: 'visa', diaVenc: 15 },
    { id: 'master', diaVenc: 5 },
  ]
  for (const c of cartoes) {
    for (let i = 1; i < HISTORICO.length; i++) {
      const ref = HISTORICO[i - 1]
      const data = dataVencimento(ref, c.diaVenc)
      const parcial = c.id === 'visa' && ref === '2026-05'
      agendar(data, (s, repo) => pagarFatura(s, repo, c.id, ref, data, parcial, ''))
    }
  }
  agendar('2026-07-15', (s, repo) => pagarFatura(s, repo, 'visa', '2026-05', '2026-07-15', false, '-restante'))

  return acoes.sort((a, b) => (a.data < b.data ? -1 : a.data > b.data ? 1 : 0))
}

/** Grava o cenário fictício em um repositório vazio. Lança erro se alguma regra do domínio for violada. */
export async function popularDadosFicticios(repo: RepositorioFinanceiro): Promise<void> {
  await repo.salvarCadastros(CADASTROS_FICTICIOS)
  const servico = criarServicoFinanceiro(repo)
  for (const acao of montarAcoes()) {
    await acao.executar(servico, repo)
  }
}

/** Apaga tudo e recria o cenário fictício. Útil durante o desenvolvimento. */
export async function restaurarDadosFicticios(repo: RepositorioFinanceiro): Promise<void> {
  await repo.limparTudo()
  await popularDadosFicticios(repo)
}

/** Repositório em memória já populado, para testes. */
export async function criarRepositorioFicticio(): Promise<RepositorioFinanceiro> {
  const repo = criarRepositorioMemoria(CADASTROS_VAZIOS)
  await popularDadosFicticios(repo)
  return repo
}
