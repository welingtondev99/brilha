// Pontuação e maiúsculas: só regras que valem sempre. O que depende do sentido da frase
// (vírgula de lista, ponto de interrogação, ponto final) fica com quem escreve.

const ABREVIADAS = new Set(
  'aprox obs ex av qd qda cj lt lote apto ap tel cel sr sra dr dra eng arq min mín máx max ref pag pág un und pç pc cx vol num núm nº etc art ltda cia resp'.split(' '),
)

type Mudanca = { ini: number; fim: number; por: string }

// O pedaço em volta é e-mail ou site?
const endereco = (t: string, i: number) => {
  const a = t.slice(0, i).match(/\S*$/)![0]
  const b = t.slice(i).match(/^\S*/)![0]
  return /@|www\.|:\/\/|\p{L}\.\p{Ll}/u.test(a + b)
}

function comecoDeFrase(t: string, i: number) {
  const linha = t.slice(t.lastIndexOf('\n', i - 1) + 1, i)
  // começo de linha: a primeira, um tópico ("- "), um título ("1. ") ou depois de linha terminada
  const m = linha.match(/^\s*((?:\d+[.)]\s+|[-•*–]\s*)?)["“(]?$/)
  if (m) {
    if (m[1]) return true
    const antes = t.slice(0, i - linha.length).replace(/\n$/, '')
    return !antes.trim() || /(^|\n)\s*$|[.:!?]\s*$/.test(antes)
  }
  // depois de ponto, exclamação ou interrogação
  const f = linha.match(/([\p{L}\d%)"”º]+)([.!?])\s+["“(]?$/u)
  if (!f) return false
  const palavra = f[1].toLowerCase()
  return f[2] !== '.' || !(ABREVIADAS.has(palavra) || /^\p{L}$/u.test(palavra))
}

// Ajusta só o que começa entre `de` e `ate`; devolve o texto e a nova posição do cursor
export function pontuar(texto: string, de: number, ate: number, cursor: number, manter: (p: string) => boolean) {
  const ms: Mudanca[] = []
  const achar = (re: RegExp, muda: (m: RegExpExecArray) => Mudanca | null) => {
    for (const m of texto.matchAll(re)) {
      if (m.index >= ate) break
      const x = muda(m)
      if (x && x.ini >= de && x.fim <= ate) ms.push(x)
    }
  }
  // "sala , quarto" -> "sala, quarto"
  achar(/(?<=[\p{L}\d)"”%]) +(?=[,;:!?](?!\d)|\.(?![.\d\p{L}]))/gu, (m) => ({ ini: m.index, fim: m.index + m[0].length, por: '' }))
  // "sala,quarto" -> "sala, quarto"
  achar(/(?<=[\p{L}\d)"”%][,;:!?])(?=\p{L})/gu, (m) => (endereco(texto, m.index) ? null : { ini: m.index, fim: m.index, por: ' ' }))
  // "sala.Trocar" -> "sala. Trocar"
  achar(/(?<=\p{Ll}{2}\.)(?=\p{Lu}\p{Ll})/gu, (m) => (endereco(texto, m.index) ? null : { ini: m.index, fim: m.index, por: ' ' }))
  // ",," -> ","  e  ".." -> "." (reticências ficam)
  achar(/([,;:])\1+|(?<!\.)\.\.(?!\.)/g, (m) => ({ ini: m.index + 1, fim: m.index + m[0].length, por: '' }))
  // espaços repetidos no meio da linha
  achar(/(?<=[^\s]) {2,}(?=[^\s,;:!?.])/g, (m) => ({ ini: m.index + 1, fim: m.index + m[0].length, por: '' }))
  // "liga mas não acende" -> "liga, mas não acende"
  achar(/(\p{L}+|\d+|[)"”%])(?= +(?:mas|porém|pois)(?!\p{L}))/gu, (m) => {
    if (/^(e|ou|que|mas|porém|pois|não|nem)$/i.test(m[0])) return null
    const p = m.index + m[0].length
    return { ini: p, fim: p, por: ',' }
  })
  // maiúscula no começo da frase
  achar(/(?<![\p{L}\d])\p{Ll}[\p{L}]*/gu, (m) => {
    const i = m.index
    if (m[0].slice(1) !== m[0].slice(1).toLowerCase() || manter(m[0]) || endereco(texto, i) || !comecoDeFrase(texto, i)) return null
    return { ini: i, fim: i + 1, por: m[0][0].toUpperCase() }
  })

  ms.sort((a, b) => a.ini - b.ini || a.fim - b.fim)
  let novo = ''
  let i = 0
  let pos = cursor
  for (const m of ms) {
    if (m.ini < i) continue // já mexeu aqui
    novo += texto.slice(i, m.ini) + m.por
    i = m.fim
    if (m.fim <= cursor) pos += m.por.length - (m.fim - m.ini)
  }
  return { texto: novo + texto.slice(i), cursor: pos }
}
