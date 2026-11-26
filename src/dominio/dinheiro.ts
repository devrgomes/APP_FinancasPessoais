/** Valores monetários são sempre inteiros em centavos, para evitar erros de ponto flutuante. */

export function paraCentavos(reais: number): number {
  return Math.round(reais * 100)
}

export function formatarBRL(centavos: number): string {
  return new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(centavos / 100)
}

/** Aplica um percentual (aceita frações, ex.: 22.5) a um valor em centavos, arredondando ao centavo. */
export function percentualDe(valor: number, percentual: number): number {
  return Math.round((valor * percentual) / 100)
}

/** Divide um total em n parcelas inteiras; as primeiras recebem os centavos excedentes. */
export function dividirEmParcelas(total: number, n: number): number[] {
  if (!Number.isInteger(n) || n < 1) throw new Error('Número de parcelas inválido')
  const base = Math.floor(total / n)
  const resto = total - base * n
  return Array.from({ length: n }, (_, i) => base + (i < resto ? 1 : 0))
}
