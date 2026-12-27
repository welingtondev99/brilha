import url from './dicionario.bin?url'

// Dicionário completo do português do Brasil (VERO), num grafo de letras compacto.
// Formato do arquivo: ver scripts/gerar-dicionario.mjs. Carregado só no painel.

export type Dicionario = {
  existe: (palavra: string) => boolean
  // "instalacao" -> "instalação"; null se não houver ou se houver dúvida
  comAcento: (palavra: string) => string | null
  // "intalação" -> ["instalação"]: palavras a uma letra de distância, ou mais (sem contar acentos)
  parecidas: (palavra: string, erros?: number) => string[]
  // todas as formas que só diferem no acento: "historia" -> ["história"]
  variantes: (palavra: string) => string[]
  // quanto a palavra é usada no dia a dia: 0 (nunca vista) a ~7 ("de", "que")
  uso: (palavra: string) => number
}

export const semAcento = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '')

export async function carregarDicionario(): Promise<Dicionario> {
  const res = await fetch(url)
  if (!res.ok || !res.body) throw new Error('Dicionário indisponível.')
  const buf = await new Response(res.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer()
  const tam = new DataView(buf).getUint32(0, true)
  const [alfabeto, lista, ...niveis] = new TextDecoder().decode(new Uint8Array(buf, 4, tam)).split('\n')
  const arestas = new Uint32Array(buf.slice(4 + tam))
  const letras = [...alfabeto]
  const bases = letras.map(semAcento)
  const preferidas = new Map(lista.split(' ').map((w) => [semAcento(w), w]))

  const usos = new Map<string, number>()
  for (const l of niveis) {
    const [n, ...ws] = l.split(' ')
    for (const w of ws) usos.set(w, Number(n) / 10)
  }

  const existe = (w: string) => {
    let no = 1
    let fim = false
    for (const l of w) {
      const c = letras.indexOf(l)
      if (c < 0 || !no) return false
      let i = no
      while (arestas[i] >>> 26 !== c) {
        if ((arestas[i] >>> 24) & 1) return false
        i++
      }
      fim = ((arestas[i] >>> 25) & 1) === 1
      no = arestas[i] & 0xffffff
    }
    return fim
  }

  // Percorre o grafo aceitando até `erros` letras trocadas, a mais, a menos ou invertidas
  const buscar = (alvo: string, erros: number) => {
    const achadas = new Set<string>()
    const andar = (no: number, pos: number, resta: number, feito: string, fim: boolean) => {
      if (fim && (pos === alvo.length || (resta > 0 && pos === alvo.length - 1))) achadas.add(feito)
      // letra a mais no que foi digitado (nunca a primeira)
      if (resta && pos > 0 && pos < alvo.length) andar(no, pos + 1, resta - 1, feito, false)
      if (!no) return
      for (let i = no; ; i++) {
        const a = arestas[i]
        const c = a >>> 26
        const prox = a & 0xffffff
        const f = ((a >>> 25) & 1) === 1
        const base = bases[c]
        const nova = feito + letras[c]
        if (pos < alvo.length && base === alvo[pos]) andar(prox, pos + 1, resta, nova, f)
        else if (resta && pos > 0 && pos < alvo.length) andar(prox, pos + 1, resta - 1, nova, f) // trocada
        if (resta && pos > 0) {
          andar(prox, pos, resta - 1, nova, f) // faltou uma letra
          // duas letras invertidas ("luminaira")
          if (pos + 1 < alvo.length && base === alvo[pos + 1] && alvo[pos] !== alvo[pos + 1] && prox)
            for (let j = prox; ; j++) {
              const b = arestas[j]
              if (bases[b >>> 26] === alvo[pos]) andar(b & 0xffffff, pos + 2, resta - 1, nova + letras[b >>> 26], ((b >>> 25) & 1) === 1)
              if ((b >>> 24) & 1) break
            }
        }
        if ((a >>> 24) & 1) break
      }
    }
    andar(1, 0, erros, '', false)
    return [...achadas]
  }

  const comAcento = (w: string) => {
    const k = semAcento(w)
    const pref = preferidas.get(k)
    if (pref) return pref
    const op = buscar(k, 0)
    return op.length === 1 ? op[0] : null
  }

  return {
    existe,
    comAcento,
    parecidas: (w, erros = 1) => buscar(semAcento(w), erros),
    variantes: (w) => buscar(semAcento(w), 0),
    uso: (w) => usos.get(w) ?? 0,
  }
}
