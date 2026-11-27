import { formatarBRL } from '../dominio/dinheiro'
import type { PontoEvolucao } from '../servicos/visaoInicio'

const COR = {
  economia: '#34d399',
  rendimentos: '#38bdf8',
  valorizacao: '#a78bfa',
  perda: '#fb7185',
}

const LARGURA = 600
const ALTURA = 200
const RODAPE = 18
const TOPO = 8

interface Retangulo {
  chave: string
  y: number
  altura: number
  cor: string
  titulo: string
}

interface Componente {
  nome: string
  valor: number
  cor: string
}

function componentesDo(p: PontoEvolucao): Componente[] {
  return [
    { nome: 'Economia', valor: p.dinheiroNovo, cor: COR.economia },
    { nome: 'Rendimentos', valor: p.rendimentosLiquidos, cor: COR.rendimentos },
    { nome: 'Valorização', valor: p.valorizacao, cor: COR.valorizacao },
  ]
}

/** Empilha ganhos acima da linha de zero e perdas abaixo dela. */
function retangulosDo(p: PontoEvolucao, escala: number, yZero: number): Retangulo[] {
  const saida: Retangulo[] = []
  let cursor = yZero
  for (const c of componentesDo(p)) {
    if (c.valor > 0) {
      const altura = c.valor * escala
      cursor -= altura
      saida.push({ chave: `${c.nome}+`, y: cursor, altura, cor: c.cor, titulo: `${c.nome}: ${formatarBRL(c.valor)}` })
    }
  }
  cursor = yZero
  for (const c of componentesDo(p)) {
    if (c.valor < 0) {
      const altura = -c.valor * escala
      saida.push({ chave: `${c.nome}-`, y: cursor, altura, cor: COR.perda, titulo: `${c.nome}: ${formatarBRL(c.valor)}` })
      cursor += altura
    }
  }
  return saida
}

function escalaDo(pontos: PontoEvolucao[]): { escala: number; yZero: number } {
  let maxPos = 0
  let maxNeg = 0
  for (const p of pontos) {
    const valores = componentesDo(p).map((c) => c.valor)
    const pos = valores.filter((v) => v > 0).reduce((s, v) => s + v, 0)
    const neg = valores.filter((v) => v < 0).reduce((s, v) => s - v, 0)
    maxPos = Math.max(maxPos, pos)
    maxNeg = Math.max(maxNeg, neg)
  }
  const total = maxPos + maxNeg
  const area = ALTURA - RODAPE - TOPO
  const escala = total > 0 ? area / total : 0
  return { escala, yZero: TOPO + maxPos * escala }
}

export function GraficoEvolucao({ pontos }: { pontos: PontoEvolucao[] }) {
  const { escala, yZero } = escalaDo(pontos)
  const passo = LARGURA / pontos.length
  const larguraBarra = passo * 0.56

  return (
    <svg
      viewBox={`0 0 ${LARGURA} ${ALTURA}`}
      role="img"
      aria-label="Evolução patrimonial dos últimos 12 meses por economia, rendimentos e valorização"
      className="h-auto w-full"
    >
      <line x1={0} x2={LARGURA} y1={yZero} y2={yZero} stroke="currentColor" strokeOpacity={0.2} strokeWidth={1} />
      {pontos.map((p, i) => {
        const x = i * passo + (passo - larguraBarra) / 2
        const atual = i === pontos.length - 1
        return (
          <g key={p.ref}>
            {atual && (
              <rect x={i * passo} y={0} width={passo} height={ALTURA} fill="currentColor" fillOpacity={0.08} rx={6} />
            )}
            {retangulosDo(p, escala, yZero).map((r) => (
              <rect key={r.chave} x={x} y={r.y} width={larguraBarra} height={Math.max(r.altura, 0)} rx={2} fill={r.cor}>
                <title>{`${p.rotulo} · ${r.titulo}`}</title>
              </rect>
            ))}
            <text
              x={x + larguraBarra / 2}
              y={ALTURA - 4}
              textAnchor="middle"
              fontSize={11}
              fontWeight={atual ? 700 : 400}
              className={atual ? 'fill-zinc-900 dark:fill-zinc-100' : 'fill-zinc-500 dark:fill-zinc-400'}
            >
              {p.rotulo}
            </text>
          </g>
        )
      })}
    </svg>
  )
}
