import type { Dicionario } from './dicionario.ts'

// Concordância de número e gênero entre palavras vizinhas:
//   "algumas palavra" -> "algumas palavras", "duas lâmpada queimada" -> "duas lâmpadas queimadas",
//   "um tomada" -> "uma tomada", "as tomadas está" -> "as tomadas estão".
// Só mexe quando a frase não deixa dúvida; o gênero só é ajustado em palavras conhecidas.

export type Ajuste = { ini: number; fim: number; por: string }
export type Concordancia = { ini: number; fim: number; por: string; ajustes: Ajuste[]; alcance: number }

type Genero = 'm' | 'f'
const lista = (s: string) => s.trim().split(/\s+/)

const FEMININAS = lista(`tomada lâmpada luminária parede sala cozinha varanda garagem piscina portaria luz fase peça placa chave
  câmera área calçada bancada fachada escada porta janela casa loja empresa obra visita medida norma etapa parcela semana hora
  arandela eletrocalha fita fiação tubulação instalação ligação conexão extensão proteção manutenção troca bomba cerca antena
  bateria máquina ferramenta fotocélula campainha emenda haste canaleta abraçadeira nota taxa garantia palavra unidade
  suíte churrasqueira torneira geladeira cortina sanca viga coluna laje telha caixa rede tarefa pessoa data mesa cadeira
  infiltração lavanderia recepção despensa entrada saída`)
const MASCULINOS = lista(`quadro cabo fio disjuntor interruptor chuveiro ponto circuito eletroduto conduíte refletor spot led dimmer
  sensor motor plafon pendente lustre ventilador transformador inversor gerador poste portão quarto banheiro corredor jardim teto
  piso forro muro prédio apartamento escritório cômodo serviço material equipamento orçamento projeto painel contator relé aparelho
  medidor aterramento conector terminal suporte parafuso trilho perfilado elevador reparo conserto metro dia mês ano mil valor
  prazo pagamento item cliente defeito problema curto teste furo buraco corte acabamento ambiente espaço lado lavabo closet
  andar bloco local produto preço desconto boleto documento anexo sistema computador telhado eletricista técnico`)
const GENERO = new Map<string, Genero>([...FEMININAS.map((w) => [w, 'f'] as const), ...MASCULINOS.map((w) => [w, 'm'] as const)])
GENERO.delete('mil')
// servem para os dois ("o caixa", "a cliente") ou também são verbo ("ele o troca"): gênero não é ajustado
const DOIS_GENEROS = new Set(lista('caixa cliente eletricista led técnico pendente terminal local material corte troca visita data porta fase curto teste conserto reparo cerca nota medida'))
const TAMBEM_VERBO = new Set(lista('troca visita corte teste conserto reparo cerca nota medida data taxa furo telha obra projeto anexo norma fita emenda valor casa'))

// Palavras que pedem plural; [masculino, feminino] quando mudam com o gênero
const PLURAIS: [string, string][] = lista(`os/as dois/duas alguns/algumas todos/todas muitos/muitas poucos/poucas vários/várias
  outros/outras esses/essas estes/estas aqueles/aquelas nossos/nossas meus/minhas seus/suas novos/novas dos/das nos/nas aos/às
  pelos/pelas desses/dessas destes/destas nesses/nessas diversos/diversas quantos/quantas tantos/tantas ambos/ambas
  certos/certas mesmos/mesmas próximos/próximas primeiros/primeiras últimos/últimas quaisquer/quaisquer
  três/três quatro/quatro cinco/cinco seis/seis sete/sete oito/oito nove/nove dez/dez doze/doze quinze/quinze vinte/vinte trinta/trinta`).map(
  (p) => p.split('/') as [string, string],
)
const SINGULARES: [string, string][] = lista(`o/a um/uma algum/alguma nenhum/nenhuma outro/outra esse/essa este/esta aquele/aquela
  nosso/nossa meu/minha seu/sua novo/nova do/da no/na ao/à pelo/pela desse/dessa neste/nesta nesse/nessa deste/desta
  mesmo/mesma próximo/próxima primeiro/primeira último/última todo/toda`).map((p) => p.split('/') as [string, string])

// Só acompanham outro determinante: sozinhos podem ser advérbio ("faça primeiro uma visita")
const ACOMPANHA = new Set(lista('outro outra novo nova mesmo mesma próximo próxima primeiro primeira último última nosso nossa meu minha seu sua'))

type Det = { plural: boolean; genero: Genero | null; par: [string, string]; outroNumero?: [string, string] }
const DETS = new Map<string, Det>()
const doPlural = new Map(PLURAIS.map((p) => [p[0], p]))
const PLURAL_DE: Record<string, string> = {
  o: 'os', algum: 'alguns', outro: 'outros', esse: 'esses', este: 'estes', aquele: 'aqueles', nosso: 'nossos', meu: 'meus', seu: 'seus',
  novo: 'novos', do: 'dos', no: 'nos', ao: 'aos', pelo: 'pelos', desse: 'desses', deste: 'destes', nesse: 'nesses', mesmo: 'mesmos',
  próximo: 'próximos', primeiro: 'primeiros', último: 'últimos',
}
for (const par of PLURAIS)
  par.forEach((w, i) => DETS.set(w, { plural: true, genero: par[0] === par[1] ? null : i ? 'f' : 'm', par }))
for (const par of SINGULARES)
  par.forEach((w, i) => DETS.set(w, { plural: false, genero: i ? 'f' : 'm', par, outroNumero: doPlural.get(PLURAL_DE[par[0]]) }))

// "de, em, por..." antes do substantivo: o adjetivo seguinte pode ser de outra palavra
// ("ponto de luz queimado"), então fica como está
const LIGACAO = new Set(
  lista(`de do da dos das em no na nos nas por pelo pela pelos pelas com sem para ao à aos às entre sobre sob até desse dessa desses
  dessas deste desta destes destas nesse nessa nesses nessas neste nesta e ou nem`),
)

// Não são substantivo: nunca vão para o plural
const FORA = new Set(
  lista(`de do da em no na por que se mais menos bem mal já não com sem para pra ou mas nem até lá cá ali aqui aí só também quase
  quando como onde quem qual cada nada tudo algo alguém ninguém hoje ontem amanhã sempre nunca ainda agora depois antes então
  muito pouco tanto quanto todo toda outro outra mesmo mesma um uma dois duas mil cem cento meio meia ele ela eu nós você isso isto
  aquilo este esta esse essa aquele aquela meu minha seu sua nosso nossa é são foi era está estão ser estar ter tem têm há vai vão
  ar internet gente água energia eletricidade tão tal assim vez conforme sobre entre após desde contra durante perante via segundo
  demais abaixo acima dentro fora perto longe junto além atrás frente cerca exceto salvo menor maior real sul norte leste oeste
  nome falta quer pode deve precisa faz fica dá deu pra pro pros num numa dum duma lhe me te nos vos si comigo ok pix wifi online`),
)

const ADJETIVOS = new Set(
  lista(`novo velho antigo externo interno elétrico hidráulico trifásico monofásico bifásico pequeno completo solto aberto pronto feito
  descoberto coberto branco preto amarelo vermelho moderno eletrônico automático metálico plástico cerâmico decorativo definitivo
  provisório necessário fixo exposto extra médio alto baixo simples danificado queimado quebrado estragado`),
)
const SO_PLURAL = new Set(lista('azul verde cinza existente grande comum simples principal residencial comercial industrial inteligente resistente'))
// terminam em -ado/-ida, mas são substantivo
const SUBSTANTIVOS_ADO = new Set(
  lista(`tomada entrada saída lado estado resultado mercado telhado teclado gramado sobrado cuidado pedido sentido líquido vestido tecido
  partido medida ida vida subida descida escada calçada fachada bancada chamada parada camada almofada década cada nada madrugada
  temporada chegada retirada empreitada comida bebida condado advogado empregado certificado comunicado atestado contato perfilado
  machado sábado feriado dado soldado significado passado obrigado obrigada quadrado cunhado apelido conteúdo duvida cuida convida
  decida lida agrado recado gado brado brigada pancada rodada laminado gelado cascalho privada`),
)

// Verbo logo depois do sujeito no começo da frase: "As tomadas está"
const VERBOS = new Map(
  lista(`está=estão é=são foi=foram era=eram estava=estavam será=serão tem=têm tinha=tinham precisa=precisam fica=ficam ficou=ficaram
  ficará=ficarão vai=vão pode=podem deve=devem queimou=queimaram queima=queimam parou=pararam funciona=funcionam funcionou=funcionaram
  caiu=caíram apresenta=apresentam apresentou=apresentaram necessita=necessitam`).map((x) => x.split('=') as [string, string]),
)

const FINAIS: [RegExp, string[]][] = [
  [/ão$/, ['ões', 'ãos', 'ães']],
  [/m$/, ['ns']],
  [/[rz]$/, ['$&es']],
  [/ês$/, ['eses']],
  [/([aou])l$/, ['$1is']],
  [/el$/, ['éis', 'eis']],
  [/il$/, ['is', 'eis']],
  [/[^s]$/, ['$&s']],
]
const PLURAL_PRONTO = new Map([['led', 'leds'], ['spot', 'spots'], ['dimmer', 'dimmers'], ['plafon', 'plafons'], ['closet', 'closets'], ['mês', 'meses'], ['simples', 'simples'], ['extra', 'extras']])

export function plural(w: string, d: Dicionario): string | null {
  const pronto = PLURAL_PRONTO.get(w)
  if (pronto) return pronto
  for (const [re, fins] of FINAIS) {
    if (!re.test(w)) continue
    const ops = fins.map((f) => w.replace(re, f)).filter(d.existe)
    return ops.sort((a, b) => d.uso(b) - d.uso(a))[0] ?? null
  }
  return null
}

// plural -> singular das palavras de gênero conhecido
let conhecidas: Map<string, { base: string; plural: boolean }> | null = null
const conhecida = (w: string, d: Dicionario) => {
  if (!conhecidas) {
    conhecidas = new Map()
    for (const b of GENERO.keys()) {
      conhecidas.set(b, { base: b, plural: false })
      const p = plural(b, d)
      if (p) conhecidas.set(p, { base: b, plural: true })
    }
  }
  return conhecidas.get(w) ?? null
}

const generoDe = (base: string): Genero | null => {
  if (DOIS_GENEROS.has(base) || base === 'personagem' || base === 'personagens') return null
  return GENERO.get(base) ?? (/(ção|ções|dade|dades|agem|agens)$/.test(base) ? 'f' : /mentos?$/.test(base) ? 'm' : null)
}

// Palavra comum que pode ir para o plural sem dúvida (fora da lista de conhecidas)
function pluralSeguro(w: string, d: Dicionario): string | null {
  if (w.length < 4 || FORA.has(w) || DETS.has(w) || /s$/.test(w) || (/[aeiô]r$/.test(w) && !/(dor|tor|sor)$/.test(w)) || /(ndo|mente|ou|iu|eu)$/.test(w) || !d.existe(w)) return null
  const p = plural(w, d)
  // o plural precisa ser usado de verdade: "funciona" -> "funcionas" não é
  return p && d.uso(p) >= 2.8 && d.uso(w) - d.uso(p) < 1.5 ? p : null
}

type Adj = { formas: (g: Genero | null, plural: boolean) => string | null; plural: boolean; genero: Genero | null }
function adjetivo(w: string, d: Dicionario): Adj | null {
  const sing = w.replace(/s$/, '')
  if (w !== 'simples' && SO_PLURAL.has(w)) return { plural: false, genero: null, formas: (_, p) => (p ? plural(w, d) : w) }
  const m = sing.replace(/a$/, 'o')
  if (!/[oa]$/.test(sing) || SUBSTANTIVOS_ADO.has(sing) || SUBSTANTIVOS_ADO.has(m)) return null
  if (!ADJETIVOS.has(m) && !(/[aií]do$/.test(m) && m.length >= 6 && d.existe(m) && d.existe(m.slice(0, -1) + 'a'))) return null
  const raiz = m.slice(0, -1)
  const eu: Genero = sing.endsWith('a') ? 'f' : 'm'
  return { plural: w.endsWith('s'), genero: eu, formas: (g, p) => raiz + ((g ?? eu) === 'f' ? 'a' : 'o') + (p ? 's' : '') }
}

type Token = { w: string; k: string; ini: number; fim: number; num: boolean }

// Procura problemas nos grupos de palavras que terminam entre `de` e `ate`
export function concordar(texto: string, de: number, ate: number, d: Dicionario): Concordancia[] {
  const achados: Concordancia[] = []
  // pedaços sem pontuação: só palavras separadas por um espaço
  for (const trecho of texto.slice(0, ate).matchAll(/[\p{L}\p{N}]+(?: [\p{L}\p{N}]+)+/gu)) {
    if (trecho.index + trecho[0].length < de) continue
    const ts: Token[] = [...trecho[0].matchAll(/[^ ]+/g)].map((m) => {
      const ini = trecho.index + m.index
      return { w: m[0], k: m[0].toLowerCase(), ini, fim: ini + m[0].length, num: /^\d+$/.test(m[0]) }
    })
    // começo do trecho colado em outra coisa ("200x", "R$ 5", "a/c") não é começo de frase
    const antes = texto.slice(Math.max(0, trecho.index - 4), trecho.index)
    const comecoFrase = /(^|[\n.!?:]\s*|^\s*[-•*–] |\n\s*[-•*–] )$/.test(antes)
    const limpo = comecoFrase || /[,;+(] ?$/.test(antes)
    grupo(ts, comecoFrase, limpo, d, achados, texto)
  }
  return achados.filter((a) => a.alcance > de)
}

function grupo(ts: Token[], comecoFrase: boolean, limpo: boolean, d: Dicionario, achados: Concordancia[], texto: string) {
  const nomeProprio = (t: Token, i: number) => t.w !== t.k && t.w !== t.w.toUpperCase() && !(i === 0 && comecoFrase)
  let i = 0
  while (i < ts.length) {
    const inicio = i
    // 1. determinantes: "os", "todas as", "as outras três", "2"
    const dets: { t: Token; det: Det | null }[] = []
    while (i < ts.length) {
      const t = ts[i]
      const det = DETS.get(t.k)
      // número só vale depois de outro determinante ou no começo de um item ("2 tomada")
      if (t.num && Number(t.k) >= 2 && Number(t.k) < 1000 && (dets.length || (i === 0 ? limpo : /^(com|mais|e|instalar|trocar|colocar|instalação|troca)$/.test(ts[i - 1].k)))) dets.push({ t, det: null })
      else if (det && !nomeProprio(t, i)) {
        if (!dets.length && /^(novo|nova|mesmo|mesma|próximo|próxima|primeiro|primeira|último|última)$/.test(t.k)) break
        dets.push({ t, det })
      }
      else break
      i++
    }
    const nome = ts[i]
    if (!nome) return
    if (nome.num || nomeProprio(nome, i) || (nome.w.length > 1 && nome.w === nome.w.toUpperCase() && nome.k.length < 5)) {
      i = Math.max(i, inicio + 1)
      continue
    }
    const con = conhecida(nome.k, d)
    if (!dets.length && !con) {
      i++
      continue
    }
    const antes = ts[inicio - 1]?.k ?? ''
    const numerico = dets.some((x) => !x.det)
    const pedePlural = numerico || dets.some((x) => x.det?.plural)
    const primeiro = dets[0]?.t.k ?? ''
    // "que os leva", "não as troca", "nos avisa": pronome, não artigo
    const pronome =
      dets.length === 1 &&
      ((/^(o|a|os|as)$/.test(primeiro) && /^(que|não|se|já|quem|ele|ela|eu|você|também|só|nunca|sempre|lhe|quando|como|onde)$/.test(antes)) || primeiro === 'nos')
    if (pronome && (!con || TAMBEM_VERBO.has(con.base))) {
      i++
      continue
    }

    const ajustes: Ajuste[] = []
    const por = (t: Token, novo: string | null) => {
      if (!novo || novo === t.k) return
      const feito = t.w === t.w.toUpperCase() && t.w.length > 1 ? novo.toUpperCase() : t.w[0] !== t.k[0] ? novo[0].toUpperCase() + novo.slice(1) : novo
      ajustes.push({ ini: t.ini, fim: t.fim, por: feito })
    }

    // 2. número do substantivo
    let nomePlural = con?.plural ?? false
    let ehNome = !!con
    // com número solto, só palavras conhecidas; "2 andar" e "dia 3" são ordem, não quantidade
    const soNumero = dets.length === 1 && numerico
    if (pedePlural && !nomePlural) {
      // determinante no plural seguido de "um/uma" ou de singular ("todos o quadro") fica como está
      if (dets.some((x) => x.det && !x.det.plural && !ACOMPANHA.has(x.t.k))) {
        i++
        continue
      }
      if (con) {
        if (!(soNumero && /^(andar|bloco|apartamento|quarto|sala|casa|loja|lado|fase|dia|item|nota)$/.test(con.base))) {
          const p = plural(con.base, d)
          if (p) {
            por(nome, p)
            nomePlural = true
          }
        }
      } else if (!soNumero) {
        const p = adjetivo(nome.k, d) ? null : pluralSeguro(nome.k, d)
        if (p) {
          por(nome, p)
          nomePlural = true
          ehNome = true
        } else if (/s$/.test(nome.k)) nomePlural = ehNome = !FORA.has(nome.k)
      }
    }
    if (!ehNome && !generoDe(nome.k)) {
      i = Math.max(i, inicio + 1)
      continue
    }
    const base = con?.base ?? nome.k
    const genero = generoDe(base)

    // 3. determinantes: gênero e, se o nome já está no plural, número ("alguma tomadas")
    const todosSing = dets.length > 0 && !pedePlural
    for (const { t, det } of dets) {
      if (!det) continue
      // "esta" pode ser "está"; "a" pode ser preposição ("cabo a cabo"); "ao/às" idem
      if (/^(a|à|às|esta|nesta|desta)$/.test(t.k)) continue
      let par = det.par
      if ((todosSing ? con : !det.plural && ACOMPANHA.has(t.k)) && nomePlural && det.outroNumero && !/^(todo|toda)$/.test(t.k)) par = det.outroNumero
      const g = genero ?? det.genero
      if (g) por(t, par[g === 'f' ? 1 : 0])
    }

    // 4. adjetivos logo depois: "tomadas queimada", "quadro elétrica"
    let j = i + 1
    const ligado = LIGACAO.has(antes) || (!dets.length && !!ts[inicio - 1]?.num) || dets.some((x) => LIGACAO.has(x.t.k)) || (inicio === 0 && !limpo)
    const lerAdjetivos = (podeGenero: boolean) => {
      while (j < ts.length) {
        const a = ts[j]
        const adj = nomeProprio(a, j) ? null : adjetivo(a.k, d)
        if (!adj) break
        // plural depois de singular ("quadro e tomada novos") não se mexe
        if (!(adj.plural && !nomePlural)) por(a, adj.formas(podeGenero ? genero : adj.genero, nomePlural))
        j++
      }
    }
    // "tomadas e os fios velho": pode falar dos dois, então só o plural é certo
    if (/^(e|ou)$/.test(antes) && dets[0]?.det?.plural && !dets.some((x) => LIGACAO.has(x.t.k))) {
      if (nomePlural) lerAdjetivos(false)
    } else if (!ligado && con) lerAdjetivos(true)
    else if (!ligado && nomePlural && dets.length) lerAdjetivos(!!genero)

    // 5. verbo, só com o sujeito no começo da frase: "As tomadas está queimada"
    if (comecoFrase && inicio === 0 && nomePlural && dets[0]?.det && !ligado && ts[j]) {
      const v = VERBOS.get(ts[j].k)
      if (v || [...VERBOS.values()].includes(ts[j].k)) {
        if (v) por(ts[j], v)
        j++
        if (/^(não|muito|bem|todos|todas|ainda)$/.test(ts[j]?.k ?? '')) j++
        if (genero) lerAdjetivos(true)
      }
    }

    if (ajustes.length) {
      ajustes.sort((a, b) => a.ini - b.ini)
      const ini = Math.min(ts[inicio].ini, ajustes[0].ini)
      const fim = Math.max(nome.fim, ajustes.at(-1)!.fim) // "um tomada" inteiro, para o aviso
      let novo = ''
      let p = ini
      for (const a of ajustes) {
        novo += texto.slice(p, a.ini) + a.por
        p = a.fim
      }
      achados.push({ ini, fim, por: novo + texto.slice(p, fim), ajustes, alcance: ts[Math.max(i, j - 1)].fim })
    }
    i = Math.max(j, inicio + 1)
  }
}
