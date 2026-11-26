import { percentualDe } from './dinheiro'

/** Tabela regressiva de IOF sobre o rendimento, dias 1 a 29 (Decreto 6.306/2007). Zera a partir do 30º dia. */
const TABELA_IOF = [96, 93, 90, 86, 83, 80, 76, 73, 70, 66, 63, 60, 56, 53, 50, 46, 43, 40, 36, 33, 30, 26, 23, 20, 16, 13, 10, 6, 3]

/** Dia zero ou negativo é tratado como primeiro dia (alíquota mais alta, postura conservadora). */
export function aliquotaIOF(dias: number): number {
  const d = Math.max(1, Math.floor(dias))
  return d >= 30 ? 0 : TABELA_IOF[d - 1]
}

export function aliquotaIR(dias: number): number {
  if (dias <= 180) return 22.5
  if (dias <= 360) return 20
  if (dias <= 720) return 17.5
  return 15
}

export interface ResultadoResgate {
  rendimento: number
  iof: number
  baseIR: number
  ir: number
  liquido: number
}

/**
 * IOF incide sobre o rendimento; o IR incide sobre o rendimento já líquido de IOF.
 * Valores em centavos. Produtos isentos (ex.: LCI/LCA) não têm IOF nem IR.
 */
export function calcularResgate(p: {
  valorBruto: number
  principal: number
  dias: number
  isentoIR: boolean
}): ResultadoResgate {
  const rendimento = Math.max(0, p.valorBruto - p.principal)
  if (p.isentoIR) {
    return { rendimento, iof: 0, baseIR: 0, ir: 0, liquido: p.valorBruto }
  }
  const iof = percentualDe(rendimento, aliquotaIOF(p.dias))
  const baseIR = rendimento - iof
  const ir = percentualDe(baseIR, aliquotaIR(p.dias))
  return { rendimento, iof, baseIR, ir, liquido: p.valorBruto - iof - ir }
}
