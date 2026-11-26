/** Datas no formato ISO 'YYYY-MM-DD' (comparáveis como texto). Exibição em DD/MM/AAAA fica na interface. */
export type DataISO = string
/** Referência de fatura no formato 'YYYY-MM' (mês do fechamento). */
export type RefFatura = string

export function refDe(data: DataISO): RefFatura {
  return data.slice(0, 7)
}

export function adicionarMeses(ref: RefFatura, meses: number): RefFatura {
  const [ano, mes] = ref.split('-').map(Number)
  const total = ano * 12 + (mes - 1) + meses
  const novoAno = Math.floor(total / 12)
  const novoMes = (total % 12) + 1
  return `${novoAno}-${String(novoMes).padStart(2, '0')}`
}

function ultimoDiaDoMes(ref: RefFatura): number {
  const [ano, mes] = ref.split('-').map(Number)
  return new Date(Date.UTC(ano, mes, 0)).getUTCDate()
}

function diaDoMes(ref: RefFatura, dia: number): DataISO {
  const d = Math.min(dia, ultimoDiaDoMes(ref))
  return `${ref}-${String(d).padStart(2, '0')}`
}

/** Data de fechamento da fatura referenciada (no próprio mês da referência). */
export function dataFechamento(ref: RefFatura, diaFechamento: number): DataISO {
  return diaDoMes(ref, diaFechamento)
}

/** Vencimento sempre cai no mês seguinte ao fechamento. */
export function dataVencimento(ref: RefFatura, diaVencimento: number): DataISO {
  return diaDoMes(adicionarMeses(ref, 1), diaVencimento)
}

/** Compra até o dia de fechamento entra na fatura do mês; após o fechamento, na seguinte. */
export function refFaturaDaCompra(dataCompra: DataISO, diaFechamento: number): RefFatura {
  const dia = Number(dataCompra.slice(8, 10))
  const ref = refDe(dataCompra)
  return dia <= diaFechamento ? ref : adicionarMeses(ref, 1)
}

export function diasEntre(inicio: DataISO, fim: DataISO): number {
  const ms = Date.parse(`${fim}T00:00:00Z`) - Date.parse(`${inicio}T00:00:00Z`)
  return Math.round(ms / 86400000)
}

export function somarDias(data: DataISO, dias: number): DataISO {
  return new Date(Date.parse(`${data}T00:00:00Z`) + dias * 86400000).toISOString().slice(0, 10)
}

/** Último dia do mês da referência (ex.: '2026-02' -> '2026-02-28'). */
export function fimDoMes(ref: RefFatura): DataISO {
  return diaDoMes(ref, 31)
}
