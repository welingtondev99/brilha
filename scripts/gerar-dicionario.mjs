// Gera src/dicionario.bin a partir do dicionário VERO (pt-BR, LibreOffice).
// Só precisa rodar de novo para atualizar o dicionário:
//   npm i --no-save dictionary-pt
//   pip install wordfreq, e exportar "palavra<TAB>zipf" do português para um .tsv
//   node --max-old-space-size=4000 scripts/gerar-dicionario.mjs <pasta do dictionary-pt> <frequencias.tsv>
//
// Todas as formas (plural, feminino, conjugação...) viram um grafo de letras compacto.
// Cada aresta ocupa 32 bits: letra (6) | fim de palavra (1) | última do nó (1) | destino (24).
import fs from 'node:fs'
import zlib from 'node:zlib'

const pasta = process.argv[2] ?? 'node_modules/dictionary-pt'
const letras = (w) => /^[a-zà-öø-ÿ]+$/.test(w) && w.length <= 30
const semAcento = (s) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '')

const regras = {} // sufixos
const prefixos = {}
let proibida = ''
for (const l of fs.readFileSync(`${pasta}/index.aff`, 'utf8').split(/\r?\n/)) {
  const p = l.split(/\s+/)
  if (p[0] === 'FORBIDDENWORD') proibida = p[1]
  if (p[0] === 'PFX' && p.length >= 5) {
    const poe = p[3].split('/')[0]
    ;(prefixos[p[1]] ??= []).push({ tira: p[2] === '0' ? '' : p[2], poe: poe === '0' ? '' : poe, se: p[4] === '.' ? null : new RegExp('^' + p[4]) })
  }
  if (p[0] !== 'SFX' || p.length < 5) continue
  const poe = p[3].split('/')[0]
  ;(regras[p[1]] ??= []).push({ tira: p[2] === '0' ? '' : p[2], poe: poe === '0' ? '' : poe, se: p[4] === '.' ? null : new RegExp(p[4] + '$') })
}

const formas = new Set()
const radicais = new Set()
for (const l of fs.readFileSync(`${pasta}/index.dic`, 'utf8').split(/\r?\n/).slice(1)) {
  const [w, flags = ''] = l.split(/\s/)[0].split('/')
  if (!w) continue
  if (proibida && flags.includes(proibida)) continue
  // cada forma também com os prefixos permitidos: re + tornar -> "retorno"
  const pre = [...flags].flatMap((f) => prefixos[f] ?? [])
  const add = (x) => {
    const y = x.toLowerCase()
    if (letras(y)) formas.add(y)
    for (const r of pre)
      if (y.startsWith(r.tira) && (!r.se || r.se.test(y))) {
        const z = (r.poe + y.slice(r.tira.length)).toLowerCase()
        if (letras(z)) formas.add(z)
      }
  }
  add(w)
  radicais.add(w)
  for (const f of flags)
    for (const r of regras[f] ?? []) if (w.endsWith(r.tira) && (!r.se || r.se.test(w))) add(w.slice(0, w.length - r.tira.length) + r.poe)
}

// Sem acento -> mais de uma forma possível, mas só uma é palavra-base ("agua": água x aguá)
const porBase = new Map()
for (const w of formas) {
  const k = semAcento(w)
  if (k !== w && !formas.has(k)) (porBase.get(k) ?? porBase.set(k, []).get(k)).push(w)
}
const preferidas = []
for (const op of porBase.values()) {
  const base = op.filter((w) => radicais.has(w))
  if (op.length > 1 && base.length === 1) preferidas.push(base[0])
}

// Grafo mínimo, montado com as palavras em ordem
const palavras = [...formas].sort((a, b) => (a < b ? -1 : 1))
const novo = () => ({ k: [], id: -1 })
const unicos = new Map()
const canonico = (n) => {
  const chave = n.k.map((e) => e.l + (e.fim ? 1 : 0) + e.n.id).join(',')
  const r = unicos.get(chave)
  if (r) return r
  n.id = unicos.size
  unicos.set(chave, n)
  return n
}
const caminho = [novo()]
const fechar = (ate) => {
  while (caminho.length - 1 > ate) {
    const n = caminho.pop()
    caminho.at(-1).k.at(-1).n = canonico(n)
  }
}
let anterior = ''
for (const w of palavras) {
  let c = 0
  while (c < w.length && w[c] === anterior[c]) c++
  fechar(c)
  for (let i = c; i < w.length; i++) {
    const n = novo()
    caminho[i].k.push({ l: w[i], fim: i === w.length - 1, n })
    caminho.push(n)
  }
  anterior = w
}
fechar(0)
const raiz = canonico(caminho[0])

const alfabeto = [...new Set(palavras.join(''))].sort().join('')
if (alfabeto.length > 64) throw new Error('alfabeto grande demais')
const inicio = new Map()
let total = 1 // 0 = sem continuação
for (const n of [raiz, ...[...unicos.values()].filter((x) => x !== raiz)]) if (n.k.length) (inicio.set(n, total), (total += n.k.length))
const arestas = new Uint32Array(total)
for (const [n, i] of inicio)
  n.k.forEach((e, j) => {
    arestas[i + j] = ((alfabeto.indexOf(e.l) << 26) | (e.fim ? 1 << 25 : 0) | (j === n.k.length - 1 ? 1 << 24 : 0) | (inicio.get(e.n) ?? 0)) >>> 0
  })

// Quanto cada palavra é usada no dia a dia (escala zipf x10: 60 = muito comum, 20 = rara).
// Uma linha por nível, para o corretor escolher a palavra mais provável.
const niveis = new Map()
let comUso = 0
for (const l of fs.readFileSync(process.argv[3], 'utf8').split('\n')) {
  const [w, z] = l.split('\t')
  if (!w || !letras(w) || Number(z) < (formas.has(w) ? 1.5 : 3)) continue
  const n = Math.round(Number(z) * 10)
  ;(niveis.get(n) ?? niveis.set(n, []).get(n)).push(w)
  comUso++
}
const usos = [...niveis].map(([n, ws]) => n + ' ' + ws.sort().join(' '))

// Arquivo: tamanho do texto (4 bytes) + texto (alfabeto \n preferidas \n usos...) + arestas, tudo comprimido
const texto = Buffer.from([alfabeto, preferidas.join(' '), ...usos].join('\n'))
const cab = Buffer.alloc(4)
cab.writeUInt32LE(texto.length)
const bin = zlib.gzipSync(Buffer.concat([cab, texto, Buffer.from(arestas.buffer)]), { level: 9 })
fs.writeFileSync('src/dicionario.bin', bin)
console.log(`${palavras.length} palavras, ${total} arestas, ${preferidas.length} preferidas, ${comUso} com frequência, ${(bin.length / 1e6).toFixed(2)} MB`)
