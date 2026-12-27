import type { Dicionario } from './dicionario.ts'
import { pontuar } from './pontuacao.ts'
import { concordar } from './concordancia.ts'

// Corretor automático (português do Brasil), feito no próprio aparelho:
// nenhum texto é enviado para fora.
//  - No site público: só a lista curta abaixo.
//  - No painel: a lista + o dicionário completo (ligarDicionario), que também conserta
//    erros de digitação quando existe uma única opção clara.
// Quem manda é a pessoa: se ela desfaz a correção, a palavra entra no vocabulário
// e nunca mais é trocada.

// Palavras comuns. Valem mais que o dicionário quando há dúvida.
const PARES = `
nao=não voce=você voces=vocês tambem=também ja=já la=lá ate=até alem=além entao=então apos=após
porem=porém atraves=através ninguem=ninguém ola=olá otimo=ótimo
orcamento=orçamento orcamentos=orçamentos servico=serviço servicos=serviços
instalacao=instalação instalacoes=instalações substituicao=substituição manutencao=manutenção
eletrica=elétrica eletricas=elétricas eletrico=elétrico eletricos=elétricos
luminaria=luminária luminarias=luminárias lampada=lâmpada lampadas=lâmpadas iluminacao=iluminação
residencia=residência residencias=residências area=área areas=áreas fiacao=fiação tubulacao=tubulação
comodo=cômodo comodos=cômodos calcada=calçada calcadas=calçadas medicao=medição protecao=proteção
potencia=potência tensao=tensão ligacao=ligação ligacoes=ligações conexao=conexão conexoes=conexões
execucao=execução aprovacao=aprovação observacao=observação observacoes=observações
descricao=descrição condicao=condição condicoes=condições numero=número numeros=números
endereco=endereço tecnico=técnico tecnica=técnica responsavel=responsável util=útil uteis=úteis
rapido=rápido facil=fácil dificil=difícil possivel=possível disponivel=disponível minimo=mínimo
maximo=máximo proximo=próximo proxima=próxima ultimo=último ultima=última unico=único unica=única
publico=público publica=pública predio=prédio condominio=condomínio sao=são estao=estão serao=serão
vao=vão podera=poderá havera=haverá ficara=ficará sera=será agua=água automacao=automação
camera=câmera cameras=câmeras seguranca=segurança portao=portão portoes=portões revisao=revisão
cotacao=cotação periodo=período historico=histórico codigo=código gas=gás frequencia=frequência
emergencia=emergência eficiencia=eficiência experiencia=experiência padrao=padrão padroes=padrões
versao=versão regiao=região regioes=regiões decoracao=decoração acao=ação funcao=função
solucao=solução solucoes=soluções opcao=opção opcoes=opções informacao=informação
informacoes=informações construcao=construção ampliacao=ampliação fixacao=fixação mao=mão
reposicao=reposição inspecao=inspeção avaliacao=avaliação orcar=orçar cobranca=cobrança
trifasico=trifásico monofasico=monofásico bifasico=bifásico fotocelula=fotocélula conduite=conduíte
el=ele els=eles vc=você vcs=vocês vç=você tb=também tbm=também mto=muito mta=muita qdo=quando hj=hoje eh=é
concerto=conserto concertos=consertos concertar=consertar menas=menos seje=seja esteje=esteja
video=vídeo videos=vídeos ta=tá duvida=dúvida
tenção=tensão tencao=tensão tençao=tensão conecção=conexão coneccao=conexão conecao=conexão tomda=tomada
concerteza=com_certeza exessao=exceção exessão=exceção escessão=exceção derrepente=de_repente apartir=a_partir encima=em_cima porisso=por_isso
conduites=conduítes dimerizavel=dimerizável paineis=painéis brasilia=Brasília goias=Goiás ceilandia=Ceilândia
`

const MAPA = new Map(PARES.trim().split(/\s+/).map((par) => par.replaceAll('_', ' ').split('=') as [string, string]))
const COMUNS = new Set(MAPA.values())

// Termos da área que não estão no dicionário e não podem ser "consertados"
const JARGAO = new Set(
  `led leds spot spots dimmer dimmers dimerizável dimerizada dimerizado driver drivers wifi bluetooth
  smart alexa google volts watts ampere amperes kva kwh lumens lux bivolt trifásico monofásico
  bifásico eletrocalha eletrocalhas perfilado perfilados conduíte conduítes eletroduto
  eletrodutos fotocélula fotovoltaico fotovoltaica nobreak nobreaks drywall balizador balizadores
  arandela arandelas plafon plafons painel painéis inversor inversores datacenter rack racks patch switch
  whatsapp instagram email online ok pix home office gourmet deck closet hall lavabo intelbras
  schneider siemens tramontina philips osram stella avant ourolux taschibra`.split(/\s+/),
)

// ---------------------------------------------------------------
// Estado: dicionário, vocabulário da pessoa e o aviso da última correção
// ---------------------------------------------------------------
type Campo = HTMLInputElement | HTMLTextAreaElement
type Aplicar = (v: string) => void
export type Troca = { de: string; para: string; vezes: number }
export type AvisoCorrecao = { tipo: 'corrigiu' | 'manteve'; trocas: Troca[]; el: Campo; aplicar: Aplicar; pos: number }

let dic: Dicionario | null = null
let vocabulario: ReadonlySet<string> = new Set()
let aviso: AvisoCorrecao | null = null
let versao = 0
let salvarFora: ((palavras: string[]) => void) | null = null
const ouvintes = new Set<() => void>()
const avisar = () => {
  versao++
  ouvintes.forEach((f) => f())
}

export const assinar = (f: () => void) => {
  ouvintes.add(f)
  return () => void ouvintes.delete(f)
}
export const lerVersao = () => versao
export const lerAviso = () => aviso
export const lerVocab = () => vocabulario
export const fecharAviso = () => {
  if (aviso) {
    aviso = null
    avisar()
  }
}

export function ligarDicionario(d: Dicionario) {
  dic = d
  avisar()
}
// Vocabulário guardado + quem salva as mudanças
export function ligarVocabulario(palavras: string[], salvar: (p: string[]) => void) {
  vocabulario = new Set([...palavras, ...vocabulario])
  salvarFora = salvar
  avisar()
}
const mudarVocab = (muda: (s: Set<string>) => void) => {
  const s = new Set(vocabulario)
  muda(s)
  vocabulario = s
  salvarFora?.([...s].sort())
  avisar()
}
export const adicionarPalavra = (p: string) => {
  const k = p.trim().toLowerCase()
  if (/^[\p{L}\p{N}-]+( [\p{L}\p{N}-]+)*$/u.test(k) && k.length <= 80 && !vocabulario.has(k)) mudarVocab((s) => s.add(k))
}
export const removerPalavra = (p: string) => mudarVocab((s) => s.delete(p.toLowerCase()))

// ---------------------------------------------------------------
// Decisão palavra por palavra
// ---------------------------------------------------------------
const maiuscula = (p: string) => p[0].toUpperCase() + p.slice(1)

// Pedaços que não são texto comum: e-mail, site, código, medida (220v)
const especial = (texto: string, ini: number, fim: number) => {
  let a = ini
  let b = fim
  while (a > 0 && !/\s/.test(texto[a - 1])) a--
  while (b < texto.length && !/\s/.test(texto[b])) b++
  return /[@_\d]|www\.|:\/\/|\p{L}\.\p{L}/u.test(texto.slice(a, b))
}

const simples = (w: string) => w.normalize('NFD').replace(/[\u0300-\u036f]/g, '')
const semS = (w: string) => simples(w).replace(/s$/, '')

// Letras com o mesmo som, o erro mais comum: "cosinha", "asertando", "fiassao"
const SONS = 'ss>c c>ss s>z z>s x>ch ch>x sc>c g>j j>g s>c c>s s>ss ss>s u>l l>u mt>nt mc>nc md>nd ms>ns nb>mb np>mp'.split(' ').map((x) => x.split('>'))
function porSom(base: string, d: Dicionario) {
  const achadas = new Set<string>()
  for (const [de, para] of SONS)
    for (let i = base.indexOf(de, 1); i > 0; i = base.indexOf(de, i + 1))
      for (const w of d.variantes(base.slice(0, i) + para + base.slice(i + de.length))) achadas.add(w)
  return achadas
}
// Dois desses erros na mesma palavra: "nessecidade" -> necessidade
const SONS2 = [...SONS, ...'e>i i>e o>u u>o m>n n>m'.split(' ').map((x) => x.split('>'))]
function porDoisSons(base: string, d: Dicionario) {
  const trocar = (p: string) =>
    SONS2.flatMap(([de, para]) => {
      const r: string[] = []
      for (let i = p.indexOf(de, 1); i > 0; i = p.indexOf(de, i + 1)) r.push(p.slice(0, i) + para + p.slice(i + de.length))
      return r
    })
  const formas = new Set(trocar(base).flatMap(trocar))
  formas.delete(base)
  return new Set([...formas].flatMap((f) => d.variantes(f)))
}

// Palavras que também são comuns sem acento na área: "chave faca", "baia", "maca"...
const DUPLAS = new Set('faca facas baia baias ira forca forcas maca macas avo avos caca regia media medias poco pocos copia publica medica anuncio valida formula'.split(' '))

// Palavras da área ganham preferência: "tomda" é tomada, não toda
const AREA = new Set(
  `tomada tomadas quadro quadros cabo cabos fio fios caixa caixas chuveiro chuveiros disjuntor disjuntores interruptor
  interruptores quarto quartos cozinha banheiro banheiros sala salas corredor garagem varanda jardim piscina parede paredes
  teto piso gesso forro sanca pendente pendentes lustre refletor refletores ventilador queimado queimada queimados queimadas
  curto circuito circuitos aterramento cabeamento bomba motor sensor portaria elevador troca reparo conserto`.split(/\s+/),
)
const usoDe = (w: string, d: Dicionario) => (AREA.has(w) ? d.uso(w) + 2.2 : Math.max(d.uso(w), COMUNS.has(w) ? 4 : 0))

// A palavra mais provável para algo que não está no dicionário, ou null se houver dúvida
function maisProvavel(k: string, d: Dicionario): string | null {
  const base = simples(k)
  // "algums", "imagems"
  if (/.{3}ms$/.test(k)) {
    const [ns] = d.variantes(k.slice(0, -2) + 'ns')
    if (ns) return ns
  }
  const notas = new Map<string, number>()
  const por = (w: string, custo: number) => {
    const n = usoDe(w, d) - custo
    if (n > (notas.get(w) ?? -9)) notas.set(w, n)
  }
  for (const w of d.variantes(k)) por(w, 0)
  if (base.length >= 4) for (const w of porSom(base, d)) por(w, 0.4)
  if (base.length >= 5 || (base.length === 4 && !notas.size))
    for (const w of d.parecidas(k)) {
      // só singular x plural não é erro de digitação
      if (semS(w) === semS(k) && simples(w) !== base) {
        if (!notas.size) return null
        continue
      }
      const b = simples(w)
      // trocar vogal parecida (e/i, o/u) ou dobrar letra é mais comum que trocar qualquer letra
      const leve = b.replace(/i/g, 'e').replace(/u/g, 'o').replace(/(.)\1/g, '$1') === base.replace(/i/g, 'e').replace(/u/g, 'o').replace(/(.)\1/g, '$1')
      por(w, leve ? 0.7 : 1.4)
    }
  // Dois erros na mesma palavra: só nas mais compridas, que não se confundem com outras
  if (base.length >= 6) for (const w of porDoisSons(base, d)) por(w, 1)
  if (base.length >= 8 && !notas.size) for (const w of d.parecidas(k, 2)) if (semS(w) !== semS(k)) por(w, 2)
  const [melhor, segunda] = [...notas].sort((a, b) => b[1] - a[1])
  if (!melhor) return null
  const [w, nota] = melhor
  const soAcento = simples(w) === base
  // quanto mais curta a palavra, mais certeza é preciso
  const minimo = soAcento ? 0 : base.length <= 5 ? 3.5 : 1
  const folga = soAcento ? 0.3 : base.length <= 5 ? 1.5 : 0.7
  if (nota < minimo || (segunda && nota - segunda[1] < folga)) return null
  // palavra bastante usada mesmo fora do dicionário (nome, marca, estrangeira)
  if (!soAcento && d.uso(k) >= 3 && d.uso(w) - d.uso(k) < 2.5) return null
  return w
}

// Existe sem acento, mas quase sempre é a outra: "historia" -> história
function faltouAcento(k: string, d: Dicionario): string | null {
  if (k !== simples(k) || DUPLAS.has(k)) return null
  const [a] = d.variantes(k).filter((w) => w !== k).sort((x, y) => d.uso(y) - d.uso(x))
  return a && d.uso(a) >= 2.5 && d.uso(a) - d.uso(k) >= 1 ? a : null
}

// "esta" x "está": decide pelas palavras vizinhas
function peloContexto(k: string, texto: string, ini: number, fim: number): string | null {
  if (k !== 'esta') return null
  const antes = texto.slice(0, ini).match(/(\p{L}+) +$/u)?.[1].toLowerCase() ?? ''
  const depois = texto.slice(fim).match(/^ +(\p{L}+)(?=[^\p{L}])/u)?.[1].toLowerCase() ?? ''
  const sim =
    /^(não|nao|ele|ela|você|já|ja|também|onde|tudo|isso|quem|ainda|só|nada)$/.test(antes) ||
    /([aei]ndo|[ai]do)$/.test(depois) ||
    /^(em|com|sem|no|na|nos|nas|muito|muita|bem|mal|tudo|pronto|pronta|certo|certa|errado|errada|bom|boa|ok|quase|aqui|ali|solto|solta|aberto|aberta)$/.test(depois)
  return sim ? 'está' : null
}

function decidir(texto: string, ini: number, fim: number): string | null {
  const p = texto.slice(ini, fim)
  const k = p.toLowerCase()
  if (vocabulario.has(k) || especial(texto, ini, fim)) return null
  const tudoMaiusculo = p.length > 1 && p === p.toUpperCase()
  const inicial = p[0] !== k[0]
  const formato = (certa: string) => (tudoMaiusculo ? certa.toUpperCase() : inicial ? maiuscula(certa) : certa)

  const comum = MAPA.get(k)
  if (comum) return formato(comum)
  const vizinha = peloContexto(k, texto, ini, fim)
  if (vizinha) return formato(vizinha)
  if (!dic || p.length < 2 || JARGAO.has(k)) return null
  if (!tudoMaiusculo && p.slice(1) !== k.slice(1)) return null // iPhone, WiFi
  if (texto[ini - 1] === '-' || texto[fim] === '-') return null
  // Maiúscula no meio da frase costuma ser nome próprio: não mexe
  if (inicial && !tudoMaiusculo && !/(^|[\n.!?:])[\s\d.)("“•*–-]*$/.test(texto.slice(Math.max(0, ini - 20), ini))) return null
  if (tudoMaiusculo && p.length < 5) return null // siglas
  if (/\d\s*$/.test(texto.slice(0, ini)) && p.length < 4) return null // medidas: "10 ha", "3 cv"

  if (dic.existe(k)) {
    const a = faltouAcento(k, dic)
    return a && formato(a)
  }
  const certa = maisProvavel(k, dic)
  if (!certa || (simples(certa) !== simples(k) && (tudoMaiusculo || p.length < 4))) return null
  return formato(certa)
}

// Corrige as palavras inteiras entre `de` e `ate`
function corrigirTrecho(texto: string, de: number, ate: number) {
  const trocas: Troca[] = []
  let novo = texto.slice(0, de)
  let i = de
  for (const m of texto.slice(de, ate).matchAll(/\p{L}+/gu)) {
    const ini = de + m.index
    const fim = ini + m[0].length
    const certa = decidir(texto, ini, fim)
    if (!certa || certa === m[0]) continue
    novo += texto.slice(i, ini) + certa
    i = fim
    const igual = trocas.find((t) => t.de === m[0])
    if (igual) igual.vezes++
    else trocas.push({ de: m[0], para: certa, vezes: 1 })
  }
  return { texto: novo + texto.slice(i), trocas }
}

// Concordância entre palavras vizinhas ("algumas palavra"). Quem insiste guarda a expressão
// inteira no vocabulário ("algumas palavra"), e não a palavra, que continua valendo sozinha.
function concordarTrecho(texto: string, de: number, ate: number) {
  const trocas: Troca[] = []
  if (!dic) return { texto, trocas }
  let novo = ''
  let i = 0
  for (const c of concordar(texto, de, ate, dic)) {
    const antes = texto.slice(c.ini, c.fim)
    if (c.ini < i || vocabulario.has(antes.toLowerCase()) || c.ajustes.some((a) => vocabulario.has(texto.slice(a.ini, a.fim).toLowerCase()))) continue
    novo += texto.slice(i, c.ini) + c.por
    i = c.fim
    for (const a of c.ajustes) feitas.set(a.por.toLowerCase(), texto.slice(a.ini, a.fim).toLowerCase())
    const igual = trocas.find((t) => t.de === antes)
    if (igual) igual.vezes++
    else trocas.push({ de: antes, para: c.por, vezes: 1 })
  }
  return { texto: novo + texto.slice(i), trocas }
}

// ---------------------------------------------------------------
// Digitação
// ---------------------------------------------------------------
// Correções já feitas nesta sessão (certa -> como a pessoa escreveu)
const feitas = new Map<string, string>()
// Palavras trocadas pelo corretor que a pessoa está apagando/reescrevendo agora
// (ao apagar "Trocar" letra por letra passa-se também por "Troca", por isso são várias)
const revendo = new Set<string>()
// Onde começa a palavra que está sendo apagada. Apagar várias palavras é limpar o texto,
// não insistir numa delas: aí nada é mantido e a correção continua valendo.
let apagandoEm = -1
let apagouVarias = false

function notarRevisao(antes: string, depois: string) {
  let p = 0
  while (p < antes.length && p < depois.length && antes[p] === depois[p]) p++
  let f = 0
  while (f < antes.length - p && f < depois.length - p && antes[antes.length - 1 - f] === depois[depois.length - 1 - f]) f++
  const fim = antes.length - f
  if (fim === p) return // só inseriu
  if (fim - p > 32) apagouVarias = true
  let a = p
  let b = fim
  while (a > 0 && /\p{L}/u.test(antes[a - 1])) a--
  while (b < antes.length && /\p{L}/u.test(antes[b])) b++
  const mexida = antes.slice(a, b).trim().toLowerCase()
  if (/\p{L}/u.test(mexida)) {
    if (/[^\p{L}]/u.test(mexida) || (apagandoEm >= 0 && apagandoEm !== a)) apagouVarias = true
    apagandoEm = a
  }
  const original = feitas.get(mexida)
  if (original) revendo.add(original)
}

function corrigir(el: Campo, texto: string, de: number, ate: number, cursor: number, aplicar: Aplicar) {
  const o = corrigirTrecho(texto, de, ate)
  const c = concordarTrecho(o.texto, de, ate + o.texto.length - texto.length)
  const r = { texto: c.texto, trocas: [...o.trocas, ...c.trocas] }
  const depois = cursor + r.texto.length - texto.length
  // pontuação: do fim da palavra anterior até o cursor
  const p = pontuar(r.texto, Math.max(0, texto.slice(0, de).search(/[^\p{L}\n]*$/u)), depois, depois, (w) => vocabulario.has(w))
  if (p.texto === texto || (el.maxLength > 0 && p.texto.length > el.maxLength)) return aplicar(texto)
  for (const t of o.trocas) feitas.set(t.para.toLowerCase(), t.de.toLowerCase())
  // maiúscula posta pelo corretor: se a pessoa reescrever em minúscula, fica
  for (const m of p.texto.slice(0, p.cursor).slice(-60).matchAll(/\p{Lu}\p{Ll}*/gu)) {
    const k = m[0].toLowerCase()
    if (!feitas.has(k)) feitas.set(k, k)
  }
  aplicar(p.texto)
  if (r.trocas.length) {
    aviso = { tipo: 'corrigiu', trocas: r.trocas, el, aplicar, pos: p.cursor }
    avisar()
  }
  if (document.activeElement === el) requestAnimationFrame(() => el.setSelectionRange(p.cursor, p.cursor))
}

// Última palavra antes do cursor: [início, fim]
const palavraAntes = (texto: string, pos: number): [number, number] | null => {
  const m = texto.slice(0, pos).match(/(\p{L}+)[^\p{L}\n]*\n?$/u)
  return m ? [m.index!, m.index! + m[1].length] : null
}

function terminouPalavra(el: Campo, texto: string, pos: number, aplicar: Aplicar) {
  const alvo = palavraAntes(texto, pos)
  if (!alvo) return aplicar(texto)
  const escrita = texto.slice(...alvo)
  // a palavra nova pode esclarecer a anterior: "esta" + "funcionando"
  const anterior = palavraAntes(texto, alvo[0])
  const desde = anterior && texto.slice(...anterior).toLowerCase() === 'esta' ? anterior[0] : alvo[0]
  const insistiu = !apagouVarias && revendo.has(escrita.toLowerCase())
  revendo.clear()
  apagandoEm = -1
  apagouVarias = false
  if (insistiu && decidir(texto, ...alvo)) {
    // Escreveu de novo do mesmo jeito depois da correção: fica como a pessoa quer
    const certa = decidir(texto, ...alvo)!
    adicionarPalavra(escrita)
    aplicar(texto)
    aviso = { tipo: 'manteve', trocas: [{ de: escrita, para: certa, vezes: 1 }], el, aplicar, pos }
    avisar()
    return
  }
  if (insistiu) {
    // "algumas palavra" escrito de novo: guarda a expressão
    const c = concordarTrecho(texto, alvo[0], alvo[1])
    c.trocas.forEach((t) => adicionarPalavra(t.de))
    aplicar(texto) // reescreveu assim de propósito
    if (c.trocas.length) {
      aviso = { tipo: 'manteve', trocas: c.trocas, el, aplicar, pos }
      avisar()
    }
    return
  }
  corrigir(el, texto, desde, alvo[1], pos, aplicar)
}

function aoDigitar(el: Campo, antes: string, aplicar: Aplicar) {
  const texto = el.value
  const pos = el.selectionStart ?? texto.length
  notarRevisao(antes, texto)
  const entrou = texto.length - antes.length
  // colou um trecho: corrige tudo o que entrou
  if (entrou > 2 && /\p{L}\s+\p{L}/u.test(texto.slice(pos - entrou, pos))) return corrigir(el, texto, pos - entrou, pos, pos, aplicar)
  // terminou uma palavra (o ponto espera o espaço, por causa de "site.com")
  if (entrou > 0 && /[\s,;:!?)"”]/.test(texto[pos - 1] ?? '')) return terminouPalavra(el, texto, pos, aplicar)
  aplicar(texto)
}

const naoRevisados = new WeakSet<Campo>()

// Texto que não foi digitado aqui (ex.: importado de um PDF): só a ortografia
export function revisarTexto(texto: string): { texto: string; trocas: Troca[] } {
  const r = corrigirTrecho(texto, 0, texto.length)
  for (const t of r.trocas) feitas.set(t.para.toLowerCase(), t.de.toLowerCase())
  return r
}

// Ao sair do campo: última palavra + o que passou antes de o dicionário carregar
function aoSair(el: Campo, aplicar: Aplicar) {
  let atual = el.value
  const guardar: Aplicar = (v) => {
    atual = v
    aplicar(v)
  }
  const avisoAntes = aviso
  terminouPalavra(el, atual, el.selectionStart ?? atual.length, guardar)
  const o = revisarTexto(atual)
  const c = concordarTrecho(o.texto, 0, o.texto.length)
  const r = { texto: c.texto, trocas: [...o.trocas, ...c.trocas] }
  if (!r.trocas.length || (el.maxLength > 0 && r.texto.length > el.maxLength)) return
  const novas = aviso !== avisoAntes && aviso?.tipo === 'corrigiu' ? aviso.trocas : []
  aplicar(r.texto)
  aviso = { tipo: 'corrigiu', trocas: [...novas, ...r.trocas], el, aplicar, pos: r.texto.length }
  avisar()
}

// Props prontas para um campo de texto livre
export function propsCorretor(valor: string, aplicar: Aplicar) {
  return {
    lang: 'pt-BR',
    spellCheck: true,
    autoCorrect: 'on',
    value: valor,
    onChange: (e: { target: Campo }) => {
      naoRevisados.add(e.target)
      aoDigitar(e.target, valor, aplicar)
    },
    // saiu do campo sem dar espaço: confere a última palavra digitada
    onBlur: (e: { target: Campo }) => {
      if (!naoRevisados.delete(e.target)) return
      aoSair(e.target, aplicar)
    },
  }
}

// ---------------------------------------------------------------
// Botões do aviso
// ---------------------------------------------------------------
// Troca a ocorrência de `de` mais próxima de onde a pessoa estava
function trocarPerto(a: AvisoCorrecao, de: string, para: string, vezes: number) {
  if (!a.el.isConnected) return
  let texto = a.el.value
  for (let n = 0; n < vezes; n++) {
    let melhor = -1
    for (const m of texto.matchAll(new RegExp(`(?<!\\p{L})${de}(?!\\p{L})`, 'giu')))
      if ((melhor < 0 || Math.abs(m.index - a.pos) < Math.abs(melhor - a.pos))) melhor = m.index
    if (melhor < 0) break
    const alta = texto[melhor] !== texto[melhor].toLowerCase()
    texto = texto.slice(0, melhor) + (alta ? maiuscula(para) : para) + texto.slice(melhor + de.length)
  }
  a.aplicar(texto)
}

// "Manter como escrevi": volta a palavra e guarda no vocabulário
export function manterOriginal(t: Troca) {
  if (!aviso) return
  const a = aviso
  adicionarPalavra(t.de)
  trocarPerto(a, t.para, t.de, t.vezes)
  const restam = a.trocas.filter((x) => x !== t)
  aviso = restam.length ? { ...a, trocas: restam } : null
  avisar()
}
// "Corrigir mesmo assim" depois de ter mantido
export function voltarACorrigir(t: Troca) {
  if (!aviso) return
  const a = aviso
  removerPalavra(t.de)
  trocarPerto(a, t.de, t.para, 1)
  aviso = null
  avisar()
}

// Palavras do texto que o dicionário não conhece (para oferecer "adicionar ao vocabulário")
export function desconhecidas(texto: string): string[] {
  if (!dic) return []
  const achadas = new Set<string>()
  for (const m of texto.matchAll(/\p{L}+/gu)) {
    const k = m[0].toLowerCase()
    const fim = m.index + m[0].length
    if (fim === texto.length || k.length < 4 || m[0] !== k) continue // ainda digitando, curta ou nome próprio
    if (vocabulario.has(k) || JARGAO.has(k) || MAPA.has(k) || dic.existe(k) || especial(texto, m.index, fim)) continue
    achadas.add(k)
  }
  return [...achadas]
}
