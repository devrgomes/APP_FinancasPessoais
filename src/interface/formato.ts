import { formatarBRL } from '../dominio/dinheiro'

/** Converte AAAA-MM-DD para DD/MM/AAAA. */
export function formatarDataISO(iso: string): string {
  const [ano, mes, dia] = iso.split('-')
  return `${dia}/${mes}/${ano}`
}

/** Data local do dispositivo no formato AAAA-MM-DD. */
export function dataDeHoje(): string {
  const d = new Date()
  const mm = String(d.getMonth() + 1).padStart(2, '0')
  const dd = String(d.getDate()).padStart(2, '0')
  return `${d.getFullYear()}-${mm}-${dd}`
}

export function formatarPercentual(valor: number): string {
  return `${valor > 0 ? '+' : ''}${valor.toFixed(1).replace('.', ',')}%`
}

/** Valor monetário com sinal explícito, em reais. */
export function comSinal(centavos: number): string {
  return `${centavos > 0 ? '+' : ''}${formatarBRL(centavos)}`
}
