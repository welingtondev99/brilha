import type { Empresa, Orcamento } from './orcamentos.ts'

// Interpreta o texto de um orçamento feito em outro modelo e encaixa nos nossos campos.
// Em três passos: 1) lê o texto inteiro e refaz as frases quebradas; 2) julga o que é cada
// trecho pelo que ele diz (o título da seção ajuda, mas não manda sozinho); 3) só então
// preenche os campos. São regras, não inteligência artificial: a pessoa sempre confere.

export type Pedaco = { x: number; y: number; larg: number; tam: number; t: string }
export type Celula = { x: number; fim: number; t: string }
export type Linha = { celulas: Celula[]; tam: number; y: number }

export type Interpretado = {
  dados: Partial<Orcamento>
  achou: string[]
  conferir: string[]
  texto: string
}

const MARCA = /^(?:[•●▪■◦‣∙·*➢➤►✓✔–—-]|\p{Extended_Pictographic}\uFE0F?)$/u
const simples = (s: string) =>
  s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/\s+/g, ' ').trim()

// Junta os pedaços soltos do PDF em linhas; espaços grandes separam colunas (células)
export function montarLinhas(pedacos: Pedaco[]): Linha[] {
  const grupos: Pedaco[][] = []
  for (const p of [...pedacos].sort((a, b) => b.y - a.y || a.x - b.x)) {
    const g = grupos.at(-1)
    if (g && Math.abs(g[0].y - p.y) <= Math.max(2, Math.min(g[0].tam, p.tam) * 0.4)) g.push(p)
    else grupos.push([p])
  }
  const linhas: Linha[] = []
  for (const g of grupos) {
    const celulas: Celula[] = []
    for (const p of g.filter((q) => q.t.trim()).sort((a, b) => a.x - b.x)) {
      const c = celulas.at(-1)
      const vao = c ? p.x - c.fim : 0
      if (c && (vao < p.tam * 1.2 || MARCA.test(c.t.trim()) || /^\d+[.)]$/.test(c.t.trim()))) {
        c.t += (vao > p.tam * 0.12 && !/\s$/.test(c.t) && !/^\s/.test(p.t) ? ' ' : '') + p.t
        c.fim = Math.max(c.fim, p.x + p.larg)
      } else celulas.push({ x: p.x, fim: p.x + p.larg, t: p.t })
    }
    for (const c of celulas) c.t = c.t.replace(/[\u00a0\s]+/g, ' ').trim()
    const boas = celulas.filter((c) => c.t)
    if (boas.length) linhas.push({ celulas: boas, tam: Math.max(...g.map((p) => p.tam)), y: g[0].y })
  }
  return linhas
}

// ---------------------------------------------------------------
// Rótulos e títulos de seção
// ---------------------------------------------------------------
type Tipo =
  | 'cliente' | 'prestador' | 'telefone' | 'email' | 'local' | 'data' | 'ignorar'
  | 'titulo' | 'escopo' | 'valores' | 'obs' | 'prazo' | 'pagamento' | 'validade' | 'garantia' | 'fim' | 'cortesia'

const ROTULOS: [Tipo, RegExp][] = [
  ['cliente', /^(dados d[oa] )?(cliente|contratante|destinatario|tomador|solicitante|nome( d[oa] cliente)?|para|ao?|aos|a\/c|aos cuidados( de)?|razao social)$/],
  ['prestador', /^(dados d[oa] )?(de|prestador(a)?( de servicos?)?|contratad[oa]|empresa|emitente|fornecedor|responsavel( tecnico)?|elaborado por|vendedor|orcamentista)$/],
  ['telefone', /^(tel|telefone|fone|cel|celular|whatsapp|contato|telefone ?\/ ?whatsapp|tel\.?\/cel)\.?$/],
  ['email', /^e-?mail$/],
  ['local', /^(endereco( da obra| do cliente| do servico)?|local( da obra| do servico| de execucao)?|obra|unidade consumidora|logradouro|end|bairro|cidade|cidade ?\/ ?uf|municipio)$/],
  ['data', /^(data( d[aeo] (emissao|orcamento|proposta))?|emissao|emitido em)$/],
  ['ignorar', /^(cpf|cnpj|cod|cliente desde|cpf ?\/ ?cnpj|cep|rg|ie|inscricao estadual|n|no|nº|numero|orcamento n[ºo°.]*|pedido|codigo|site|instagram)$/],
  ['titulo', /^(objeto|assunto|referente( a)?|ref|servico|tipo de servico|projeto)$/],
  ['escopo', /^((descricao|discriminacao|detalhamento|especificacao|relacao|lista|escopo)( (d[aeo]s? )?(servicos?|trabalhos?|itens|atividades|escopo|materiais|orcamento|projeto))?( a serem (executados|realizados|prestados))?|servicos( a (serem )?(executar|executados|realizar|realizados|prestados))?|servicos inclusos|itens( do orcamento)?|o que sera feito|atividades)$/],
  ['valores', /^(valor(es)?( (d[aeo]s?|total d[aeo]s?) (orcamento|servicos?|proposta|investimento))?|investimento|precos?|resumo( financeiro| d[oe]s? valores)?|totais|orcamento financeiro)$/],
  ['obs', /^(condicoes gerais|disposicoes gerais|exclusoes|nao inclus[oa]s?|observac(ao|oes)( (gerais|importantes?))?|obs|notas?|consideracoes( finais| gerais)?|informacoes (adicionais|importantes)|importante)$/],
  ['prazo', /^(prazos?( (de|para|da) (execucao|entrega|conclusao|realizacao|obra))?( d[aeo]s? (servicos?|obra))?|previsao de (execucao|entrega|conclusao)|tempo de execucao|quando( fica pronto)?|entrega|execucao|duracao|inicio)$/],
  ['pagamento', /^((condicao|condicoes|formas?|modo) de pagamento|pagamento|como pagar|condicoes comerciais)$/],
  ['validade', /^(validade( d[aeo] (proposta|orcamento))?|proposta valida( por| ate)?|orcamento valido( por| ate)?)$/],
  ['garantia', /^(garantias?( d[aeo]s? servicos?)?)$/],
  ['fim', /^(assinaturas?.*|aceite.*|de acordo.*|aprovacao( do cliente)?|atenciosamente|cordialmente)$/],
]

function rotulo(t: string): { tipo: Tipo; resto: string; vazio?: boolean } | null {
  const semNumero = t.replace(/^\s*(\d+(\.\d+)*\s?[.)–—-]?|[•●▪■*-])\s+(?=\p{L})/u, '')
  const achar = (s: string) => {
    const k = simples(s).replace(/[:.\-–—\s]+$/, '')
    if (k.length > 60) return undefined
    const tipo = (x: string) => ROTULOS.find(([, re]) => re.test(x))?.[0]
    return tipo(k) ?? (k.includes('/') && !k.includes(':') ? tipo(k.split('/')[0].trim()) : undefined) // "Nome/Razão social"
  }
  const inteiro = achar(semNumero)
  if (inteiro) return { tipo: inteiro, resto: '', vazio: true }
  const m = semNumero.match(/^([^:]{1,60}):\s*(.+)$/) ?? semNumero.match(/^(\S[^–—]{1,40}?)\s+[–—]\s+(.+)$/)
  const tipo = m && achar(m[1])
  return tipo ? { tipo, resto: m[2].trim() } : null
}

const TITULO_ORC = /^((?:or[çc]amento|proposta(?:\s+comercial|\s+de\s+or[çc]amento)?)(?:\s+el[ée]tric[oa]|\s+comercial)?)\s*[–—:-]\s*(.+)$/i
const PALAVRA_CAB = /^(cod|codigo|item|itens|descricao|discriminacao|especificacao|d[aeo]s?|servicos?|produtos?|materia(l|is)|qtde?|quant|quantidade|un|und|unid|unidade|vlr|valor|unit|unitario|preco|total|sub-?total)$/
const CABECALHO = /^(#|cod\.?|codigo|item|itens|descricao.*|discriminacao.*|especificacao.*|servicos?|produtos?|qtde?\.?|quant\.?|quantidade|un|und|unid\.?|unidade|valor.*|v\. ?unit.*|preco.*|sub-?total|total|vlr.*)$/

// ---------------------------------------------------------------
// Valores, telefone, data
// ---------------------------------------------------------------
const DINHEIRO = /(?:R\$\s*)?\d{1,3}(?:\.\d{3})+,\d{2}(?!\d)|(?:R\$\s*)?\d+,\d{2}(?![\d%])|R\$\s*\d{1,3}(?:\.\d{3})+(?![\d,])|R\$\s*\d+(?:\.\d{2})?(?![\d,])|\d+(?:\.\d{3})*\s+reais\b/gi
const emReais = (s: string) => {
  const n = s.replace(/[^\d.,]/g, '')
  return Number(n.includes(',') || /^\d{1,3}(\.\d{3})+$/.test(n) ? n.replace(/\./g, '').replace(',', '.') : n) || 0
}
const digitos = (s: string) => s.replace(/\D/g, '')
const FONE = /(?:\+?55\s*)?\(?\d{2}\)?\s*9?\s?\d{4}[-.\s]?\d{4}(?!\d)/
const EMAIL = /[\w.+-]+@[\w-]+(?:\.[\w-]+)+/
const MESES = 'janeiro fevereiro marco abril maio junho julho agosto setembro outubro novembro dezembro'.split(' ')
const UN = 'un|und|unid|unidade|unidades|m|mt|mts|metro|metros|m2|m²|pt|pts|ponto|pontos|h|hr|hora|horas|vb|verba|pc|pç|pcs|cj|kit|rolo|rolos|dia|dias|sv'

function lerData(t: string): string | null {
  const a = t.match(/(?<!\d)(\d{1,2})[/.-](\d{1,2})[/.-](\d{4}|\d{2})(?!\d)/)
  const b = simples(t).match(/(\d{1,2})º? de ([a-z]+) de (\d{4})/)
  const [d, m, y] = a ? [+a[1], +a[2], +a[3]] : b ? [+b[1], MESES.indexOf(b[2]) + 1, +b[3]] : [0, 0, 0]
  const ano = y && y < 100 ? 2000 + y : y
  if (!d || !m || m > 12 || d > 31 || ano < 2000 || ano > 2100) return null
  return `${ano}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`
}

const maiuscula = (t: string) => t.replace(/\p{L}/u, (x) => x.toUpperCase())
const minusculas = (t: string) => {
  // "SUBSTITUIÇÃO DE LUMINÁRIAS" -> "Substituição de luminárias"
  if (t !== t.toUpperCase() || !/\p{L}{4}/u.test(t)) return t
  return maiuscula(
    t
      .toLowerCase()
      .replace(/(?<!\p{L})(leds?|qdc|dps|dr|tv|wi-?fi|nbr|pvc|cftv|usb|din|pix)(?!\p{L})/gu, (x) => x.toUpperCase())
      .replace(/(\d ?)(k?va|a|v|k?w)(?![\p{L}\d])/gu, (_, n, u) => n + (u.startsWith('k') ? `k${u.slice(1).toUpperCase()}` : u.toUpperCase())),
  )
}

// ---------------------------------------------------------------
// Julgamento pelo conteúdo: o que a frase diz, com ou sem título por perto
// ---------------------------------------------------------------
const semMarca = (t: string) => t.replace(/^\s*(?:[-•]|\d+(?:\.\d+)*\s?[.)–—-]|\d+(?:\.\d+)+)\s+/, '')
const TRABALHO = 'instal|troca|substitu|manuten|revis|passa(?:gem|r)|lanca(?:mento|r)|aterra|identific|desmont|monta(?:gem|r)|fixa|coloca|retira|remo(?:cao|ver)|adequa|reform|repar|consert|constru|fornec|confec|limpeza|limpar|teste|testar|inspe|ligacao|ligar|pontos? de|quadro|padrao de|tomada|lumin|ilumin|lampada|refletor|disjuntor|cabeamento|fiacao|eletroduto|canaleta|projeto|laudo|automacao|ampliacao|modernizacao|servicos? de'
const COMECA_TRABALHO = new RegExp(`^(?:${TRABALHO})`)
const FALA_DE_TRABALHO = new RegExp(`\\b(?:${TRABALHO}|eletric)`)
const TEMPO = '(?:\\d+|um|uma|dois|duas|tres|quatro|cinco|dez) ?(?:\\([^)]*\\) ?)?(?:dias?|semanas?|horas?|mes(?:es)?)\\b'
const E_PRAZO = new RegExp(`\\bprazo\\b|inicio imediato|previsao de|(?:duracao|conclu|execu|finaliz|entreg|realizad|feit[oa]|pront[oa]|faco|fazemos|leva|termin|inicia|inicio).{0,45}\\b${TEMPO}`)
const E_PAGAMENTO = /\bpagamento|\bparcela|\bboleto|\bpix\b|\ba vista\b|\b(no|em|com|de|por|via) cartao|cartao de (credito|debito)|\b\d+ ?x (de|no|sem|com|em)\b|\d ?% (de |a |como )?(entrada|sinal|n[oa] |ao |apos|antes|restante)|^(entrada|sinal|saldo|restante)( de)?:? ?r\$/
const E_OBS = /\bnao (esta(o)? |sera(o)? )?(inclu|contempl|previst|compreend)|por conta d|sera(o)? (comprad|fornecid)|fornecid[oa]s? pel|responsabilidade d|horario comercial|servicos? (adiciona|extra)|^(obs|nota)\b/
const E_CORTESIA = /^(prezad|ola\b|bom dia|boa (tarde|noite)|car[oa]s? |ilm|exm|segue|vimos|venho|apresent|encaminh|temos o prazer|agradec|(fico|ficamos|estou|estamos|nos colocamos).{0,20} disposicao|a disposicao|quaisquer|qualquer duvida|desde ja|att\b|em atencao|conforme (solicit|convers|combin|visita|pedid)|obrigad)/
const EMPRESARIAL = /\b(ltda|me|epp|eireli|s\/?a|cnpj|eletric|instalac|engenharia|servicos|solucoes|comercio)/
const ENDERECO = /\b(rua|r\.|avenida|av\.?|alameda|travessa|rodovia|quadra|qd\.?|lote|lt\.?|bloco|conjunto|apto|apartamento|chacara|condominio|setor|cep)\b.*\d|^(sq[ns]|sqsw|sqnw|cl[ns]|scl[nrs]*|sh[a-z]{1,3}|q[a-z]{1,3}|cs[a-z]|sc[ns]|sia|saa[n]?|sig)\b ?\d/

// "direto": a frase diz com todas as letras o assunto; vale mais que o título da seção
function julgar(texto: string): { tipo: Tipo; direto: boolean } | null {
  const k = simples(semMarca(texto))
  const trabalho = COMECA_TRABALHO.test(k)
  if (/^(atenciosamente|cordialmente|att\b)/.test(k)) return { tipo: 'fim', direto: true }
  if (E_CORTESIA.test(k) && !(k.startsWith('conforme') && !/orcamento|proposta/.test(k) && FALA_DE_TRABALHO.test(k))) return { tipo: 'cortesia', direto: true }
  if (!trabalho) {
    if (/\bvalidade\b|(proposta|orcamento|oferta|precos?).{0,30} valid[oa]s?\b|^valid[oa]s? (por|ate)/.test(k)) return { tipo: 'validade', direto: true }
    if (/\bgarantia\b|\bgarantimos\b/.test(k)) return { tipo: 'garantia', direto: true }
    if (E_OBS.test(k)) return { tipo: 'obs', direto: true }
    if (E_PAGAMENTO.test(k)) return { tipo: 'pagamento', direto: true }
    if (E_PRAZO.test(k)) return { tipo: 'prazo', direto: true }
    if (/^(sr|sra|srta|dona|dr|dra)\.? \S/.test(k) && k.length < 90) return { tipo: 'cliente', direto: true }
    if (ENDERECO.test(k) && k.length < 130) return { tipo: 'local', direto: false }
  }
  if (/^(orcamento|proposta)( [a-z]+)? (para|de|referente)\b/.test(k)) return { tipo: 'cortesia', direto: true }
  if (trabalho || FALA_DE_TRABALHO.test(k)) return { tipo: 'escopo', direto: trabalho }
  return /^\s*(- |\d+[.)]\s)/.test(texto) ? { tipo: 'escopo', direto: false } : null
}

const NOME = /^\p{Lu}[\p{L}'.]+(?:\s+(?:d[aeo]s?|e|\p{Lu}[\p{L}'.]*)){1,6}$/u
const TRATAMENTO = /^(sr|sra|srta|dona|dr|dra)\.? /
const nomeDePessoa = (t: string) => {
  const k = simples(t)
  return TRATAMENTO.test(k) || (NOME.test(t) && !FALA_DE_TRABALHO.test(k) && !EMPRESARIAL.test(k) && !/\b(area|casa|loja|rede|sistema|sala|orcamento|proposta|total|valor)\b/.test(k))
}

// Frases de um mesmo parágrafo que falam de assuntos diferentes são separadas
function separarFrases(t: string): string[] {
  const partes: string[] = []
  for (const f of t.split(/(?<=[.!?])\s+(?=\p{Lu})/u)) {
    const antes = partes.at(-1)
    if (antes && (/\b(sr|sra|srta|dr|dra|av|obs|apto|tel|ltda|eng|art|n|r|ref|qd|lt)\.$/.test(simples(antes)) || (julgar(antes)?.tipo ?? null) === (julgar(f)?.tipo ?? null))) partes[partes.length - 1] = `${antes} ${f}`
    else partes.push(f)
  }
  return partes
}

// Junta de volta as frases que o PDF quebrou no fim da linha, e o rótulo ao valor que ficou embaixo
function juntarQuebras(linhas: Linha[]): Linha[] {
  const direita = Math.max(0, ...linhas.map((l) => l.celulas.at(-1)!.fim))
  const saida: Linha[] = []
  let antesOriginal: Linha | null = null
  for (const l of linhas) {
    const a = saida.at(-1)
    const o = antesOriginal
    antesOriginal = l
    const vao = o ? o.y - l.y : 0
    const c = l.celulas[0]
    if (a && o && vao > 0 && a.celulas.length === 1 && l.celulas.length === 1 && Math.abs(o.tam - l.tam) < 1 && vao <= l.tam * 1.7) {
      const p = o.celulas[0]
      const palavra = ((c.fim - c.x) / c.t.length) * (c.t.split(' ')[0].length + 1)
      const naoCabia = p.fim + palavra > direita
      const minuscula = /^\p{Ll}/u.test(c.t) && !/[.:;!?]$/.test(p.t) && p.fim - p.x > direita * 0.4
      const alinhada = c.x <= p.x + l.tam * 2.5 && c.x >= p.x - l.tam
      if (alinhada && (naoCabia || minuscula) && !/^(- |\d+[.)]\s)/.test(c.t) && !rotulo(p.t + ' ')?.vazio && !rotulo(c.t)) {
        a.celulas[0] = { ...a.celulas[0], fim: Math.max(a.celulas[0].fim, c.fim), t: `${a.celulas[0].t} ${c.t}` }
        a.y = l.y
        continue
      }
    }
    // "Mão de obra | Materiais | Total" com os valores na linha de baixo
    const soValor = l.celulas.every((x) => /\d/.test(x.t) && !x.t.replace(DINHEIRO, '').trim())
    if (a && soValor && vao > 0 && vao < l.tam * 4 && a.celulas.length === l.celulas.length && a.celulas.every((x) => !/\d/.test(x.t)) && a.celulas.some((x) => /total|valor|mao de obra|materia|investimento/.test(simples(x.t)))) {
      const nomes = saida.pop()!.celulas
      l.celulas.forEach((x, i) => saida.push({ ...l, celulas: [{ ...x, t: `${nomes[i].t.replace(/:$/, '')}: ${x.t}` }] }))
      continue
    }
    saida.push({ ...l, celulas: [...l.celulas] })
  }
  return saida
}

type Trecho = { tipo: Tipo | null; t: string; qtd?: string; x?: number }

export function interpretar(originais: Linha[], empresa: Empresa): Interpretado {
  // ---------------- 1. Ler tudo ----------------
  const linhas = juntarQuebras(originais)
  // "Cliente: Fulano Telefone: (61)..." com pouco espaço entre os campos
  for (const l of linhas)
    l.celulas = l.celulas.flatMap((c) => {
      const p = /^[^:]{2,30}:/.test(c.t) ? c.t.split(/[\s,;|–-]+(?=(?:contato|telefone|tel\.?|fone|celular|whatsapp|cpf|cnpj|e-?mail|endere[çc]o|end\.|bairro|cidade|cep|data)\s*:)/i) : [c.t]
      return p.map((t, i) => ({ x: c.x + i, fim: c.fim, t }))
    })
  const letras = new Map<number, number>()
  for (const l of linhas) letras.set(Math.round(l.tam), (letras.get(Math.round(l.tam)) ?? 0) + l.celulas.reduce((s, c) => s + c.t.length, 0))
  const corpo = [...letras].sort((a, b) => b[1] - a[1])[0]?.[0] ?? 12 // tamanho de letra do texto comum

  const d = { cliente: '', contato: [] as string[], local: [] as string[], titulo: '', data: '', validade: 0 }
  const trechos: Trecho[] = []
  let secao = null as Tipo | null
  let maoDeObra = 0
  let materiais = 0
  let desconto = 0
  let total = 0
  let somaServicos = 0
  let somaMateriais = 0
  let subtotal = 0
  let qtdPrimeiro = false
  let tabela = false
  let listaMateriais = false
  let pedido = '' // "orçamento para a reforma elétrica": serve de título se não houver outro
  let nomeIncerto = false
  let viEmpresa = false

  // Dados da própria empresa não são do cliente
  const nossos = [empresa.nome, empresa.cnpj, empresa.email, empresa.instagram, empresa.responsavel].filter((x) => x?.length > 4).map(simples)
  const nossoFone = digitos(empresa.telefone).slice(-8)
  const eNosso = (t: string) => {
    const k = simples(t)
    return nossos.some((n) => k.includes(n)) || (nossoFone.length === 8 && digitos(t).includes(nossoFone))
  }

  const pessoa = (t: string, soRotulo?: 'telefone' | 'email' | 'local') => {
    if (eNosso(t)) return
    const mail = t.match(EMAIL)?.[0]
    const fone = t.match(FONE)?.[0]?.trim()
    if (mail) d.contato.push(mail)
    if (fone && soRotulo !== 'local') d.contato.push(fone)
    if (mail || (fone && soRotulo !== 'local')) {
      // "Sra. Fernanda - (61) 98222-3344": o que sobra é o nome
      const resto = t.replace(EMAIL, ' ').replace(FONE, ' ').replace(/\b(tel|fone|telefone|cel|celular|whatsapp|zap|e-?mail)\b\.?:?/gi, ' ').replace(/^[\s,;|/–—-]+|[\s,;|/–—:-]+$/g, '')
      if (!soRotulo && !d.cliente && /\p{L}{3}/u.test(resto)) d.cliente = resto
      return
    }
    if (soRotulo === 'local') d.local.push(t.replace(/\.$/, ''))
    else if (soRotulo) return
    else if (/^\D{0,12}(\d{3}\.\d{3}\.\d{3}-\d{2}|\d{2}\.\d{3}\.\d{3}\/\d{4}-\d{2})$/.test(t)) return // CPF/CNPJ
    else if (!d.cliente) d.cliente = t.replace(/[,;.]$/, '')
    else d.local.push(t.replace(/\.$/, ''))
  }

  // Linha "nome ..... R$ valor" do resumo. Devolve true se era do resumo.
  const resumo = (t: string, sozinho: boolean): boolean => {
    const vs = t.match(DINHEIRO)
    if (!vs || (vs.length > 1 && sozinho)) return false // frase com vários valores: valoresNaFrase
    const nome = simples(t.replace(DINHEIRO, ' ').replace(/\([^)]*\)?/g, ' ')).replace(/r\$|[:.=|–—-]|^\d+[.)]?\s/g, ' ').replace(/\s+/g, ' ').trim()
    const v = emReais(vs.at(-1)!)
    const de = '(valor (d[aeo]s? )?|custo (d[aeo]s? )?)?(sub ?)?(total (d[aeo]s? |em )?)?(com )?'
    if (new RegExp(`^${de}(mao de obra|servicos?)( especializada| eletrica| eletricos?)?( total)?$`).test(nome)) maoDeObra ||= v
    else if (new RegExp(`^${de}(materia(l|is)|produtos|pecas)( eletricos?| utilizados?| necessarios?)?( total)?$`).test(nome)) materiais ||= v
    else if (/^(valor )?(d[eo] )?desconto( concedido| a vista)?$/.test(nome)) desconto ||= v
    else if (/^sub ?total\b.{0,20}$/.test(nome)) subtotal ||= v
    else if (/^(valor |preco |investimento )?(total|global|final)\b.{0,45}$/.test(nome) || /^(valor|preco|investimento)( (d[aeo]|para) .{0,40}| a vista| a pagar)?$/.test(nome) || (!nome && secao === 'valores')) total = Math.max(total, v)
    else return false
    return true
  }

  // Valores dentro de uma frase: "a mão de obra é R$ 2.800,00 e os materiais ficam em R$ 1.450,00"
  const valoresNaFrase = (t: string): boolean => {
    const oQue = (s: string) => {
      const achados = [...simples(s).matchAll(/(mao de obra)|(materia(?:l|is)\b|produtos|pecas)|(total|global)|(desconto)|(servicos?\b|valor|preco|investimento|custo|cobr|orcad)/g)]
      const forte = achados.filter((m) => !m[5]).at(-1) ?? achados.at(-1)
      // "mão de obra e materiais: R$ X" é um valor só para os dois
      if (achados.some((m) => m[1]) && achados.some((m) => m[2]) && !/r\$|\d,\d/i.test(s)) return 3
      return forte ? [1, 2, 3, 4, 5].find((n) => forte[n])! : 0
    }
    let de = 0
    let achou = false
    for (const m of t.matchAll(DINHEIRO)) {
      const fim = m.index + m[0].length
      const depois = t.slice(fim).match(/^\s*(?:\([^)]*\)\s*)?(?:de|da|do|para|pel[ao]|em|referentes?)\s+(?:à |a |ao |o |os |as )?(?:mão de obra|mao de obra|materia\p{L}+|desconto)/iu)?.[0] ?? ''
      const q = oQue(depois) || oQue(t.slice(de, m.index))
      de = fim + depois.length
      const v = emReais(m[0])
      if (q === 1) maoDeObra ||= v
      else if (q === 2) materiais ||= v
      else if (q === 4) desconto ||= v
      else if (q) total = Math.max(total, v)
      achou ||= q > 0
    }
    return achou
  }

  const item = (l: Linha, t: string) => {
    // "1 | Tomada dupla | 10 | un | R$ 20,00 | R$ 200,00" -> "- Tomada dupla (10 un)"
    const v = emReais(t.match(DINHEIRO)?.at(-1) ?? '')
    if (listaMateriais) somaMateriais += v
    else somaServicos += v
    let partes = l.celulas.map((c) => c.t.replace(DINHEIRO, ' ').replace(/R\$/g, ' ').replace(/\s+/g, ' ').trim()).filter(Boolean)
    if (partes.length > 1 && !qtdPrimeiro && /^\d{1,6}[.)]?$/.test(partes[0]) && partes.slice(1).some((p) => /\p{L}{3}/u.test(p))) partes = partes.slice(1)
    let texto = partes.join(' ')
    let qtd = ''
    const re = new RegExp(`(?:^|\\s)(\\d+(?:[.,]\\d+)?)\\s*(${UN})?\\.?$`, 'i')
    const ini = new RegExp(`^(\\d+(?:[.,]\\d+)?)\\s*(${UN})?\\.?\\s+(?=\\p{L}{3})`, 'iu')
    const m = qtdPrimeiro ? texto.match(ini) : (texto.match(re) ?? texto.match(new RegExp(`\\s(${UN})\\s+(\\d+(?:[.,]\\d+)?)$`, 'i')))
    if (m) {
      texto = (texto.slice(0, m.index) + ' ' + texto.slice(m.index! + m[0].length)).trim()
      const [a, b] = /^\d/.test(m[1]) ? [m[1], m[2]] : [m[2], m[1]]
      if (!/^1(,0+)?$/.test(a) || b) qtd = ` (${a}${b ? ` ${b.toLowerCase()}` : ''})`
    } else texto = texto.replace(/^\d{1,3}[.)]?\s+(?=\p{L}{3})/u, '')
    texto = texto.replace(/^[-•]\s*/, '').replace(/[\s:=.–—-]+$/, '')
    const x = l.celulas.find((c) => /\p{L}{3}/u.test(c.t))?.x
    // descrição em várias linhas, com os valores no meio da altura
    const antes = trechos.at(-1)
    if (tabela && antes?.tipo === 'escopo' && antes.qtd === undefined && antes.x !== undefined && perto && (x === undefined || Math.abs(antes.x - x) < 3)) {
      antes.t = `- ${`${semMarca(antes.t)} ${texto}`.trim()}`
      antes.qtd = qtd
    } else if (/\p{L}{2}/u.test(texto)) trechos.push({ tipo: 'escopo', t: `- ${texto}`, qtd, x })
  }

  // ---------------- 2. Julgar cada trecho ----------------
  const NAO_CORPO = /^(cliente|telefone|email|local|data)$/
  let fraca = false // seção aberta por "Rótulo: valor" numa linha só: a linha seguinte pode ser outro assunto

  const guardar = (sec: Tipo | null, bruto: string, porRotulo = false) => {
    const t = bruto.replace(/^[•●▪■◦‣∙·*➢➤►✓✔–—-]\s*(?=\S)|^\p{Extended_Pictographic}\uFE0F?\s*(?=\p{L})|^\d+\.\d+(?:\.\d+)*\s?[.)–—-]?\s+(?=\p{L})/u, '- ').replace(/^(\d+)\s?[–—-]\s+(?=\p{L})/u, '$1. ')
    if (!semMarca(t).trim()) return
    if (!porRotulo && !(sec && NAO_CORPO.test(sec))) {
      const frases = separarFrases(t)
      if (frases.length > 1) return frases.forEach((f) => guardarUm(sec, f, false))
    }
    guardarUm(sec, t, porRotulo)
  }

  const guardarUm = (sec: Tipo | null, t: string, porRotulo: boolean) => {
    const limpo = semMarca(t)
    let tipo = sec
    if (!porRotulo) {
      const j = julgar(t)
      if (sec === 'cliente' && !d.cliente) tipo = sec
      else if (sec && NAO_CORPO.test(sec)) tipo = j?.direto && j.tipo !== 'cliente' ? j.tipo : sec
      else if (sec && !fraca) tipo = j?.direto && j.tipo !== 'escopo' && j.tipo !== 'cliente' && sec !== 'prestador' && sec !== 'ignorar' && sec !== 'fim' ? j.tipo : sec
      else tipo = j?.tipo ?? sec
    }
    if (tipo === 'fim') return void (secao = 'fim')
    if (tipo === 'prestador' || tipo === 'ignorar') return
    if (tipo === 'cortesia') {
      const nome = limpo.match(/^(?:prezad[oa]s?(?:\([^)]*\))?|car[oa]|olá|bom dia|boa tarde|boa noite)[,\s]+((?:(?:sra?|srta|dra?|dona)\.?\s+)*[^,:.!]*)/i)?.[1]?.trim()
      if (nome && !d.cliente && /^\p{Lu}/u.test(nome) && !/^(senhor|cliente)/i.test(nome)) d.cliente = nome
      const p = limpo.match(/(?:or[çc]amento|proposta)(?:\s+\p{L}+)?\s+(?:para|de|referente\s+[aà]o?)\s+(?:[ao]s?\s+)?(.{5,})$/iu)?.[1]
      const quem = p?.split(/,|\s[–—-]\s|\.$/)[0].trim() ?? ''
      if (quem && nomeDePessoa(quem)) d.cliente ||= quem
      else if (p) pedido ||= p
      const fone = d.cliente && !eNosso(limpo) && limpo.match(FONE)?.[0]
      if (fone) d.contato.push(fone.trim())
      const onde = limpo.match(/\b(?:n[ao]|em|à)\s+((?:Rua|Avenida|Av\.|Quadra|Alameda|Travessa|S[QH][A-Z]{1,2}|Q[A-Z]{1,2})\s.+?)\.?$/)?.[1]
      if (onde && !d.local.length) d.local.push(onde)
      return
    }
    if (tipo === 'cliente') return pessoa(limpo)
    if (tipo === 'local' && !porRotulo && !sec && !d.cliente) return void trechos.push({ tipo, t: limpo })
    if (tipo === 'telefone' || tipo === 'email' || tipo === 'local') return pessoa(limpo, tipo)
    if (tipo === 'data') return void (d.data ||= lerData(limpo) ?? '')
    if (tipo === 'validade') {
      d.validade ||= Number(limpo.match(/(\d{1,3})\s*(?:\([^)]*\)\s*)?dias?/i)?.[1]) || 0
      const ate = !d.validade && d.data && lerData(limpo)
      if (ate) d.validade = Math.max(0, Math.round((Date.parse(ate) - Date.parse(d.data)) / 864e5))
      return
    }
    if (tipo === 'titulo') return void (d.titulo ||= minusculas(limpo))
    const topico = tipo === 'escopo' && listaMateriais && !/^(- |\d+[.)] )/.test(t) ? `- ${t}` : t
    trechos.push({ tipo: tipo === 'valores' ? null : tipo, t: minusculas(topico), x: porRotulo ? undefined : xAtual })
  }

  // Blocos lado a lado (Cliente | Prestador): cada coluna tem a sua seção
  let colunas: { x: number; sec: Tipo }[] = []
  let xAtual: number | undefined
  let antesL: Linha | null = null
  let perto = false
  let assinou = false

  for (const [indice, l] of linhas.entries()) {
    const t = l.celulas.map((c) => c.t).join(' ')
    const k = simples(t)
    const vao = antesL ? antesL.y - l.y : 0
    perto = vao > 0 && vao <= l.tam * 1.4
    antesL = l
    xAtual = l.celulas[0].x
    if (/^p[aá]g(ina)?\.?\s*\d+|^\d+\s*(\/|de)\s*\d+$/i.test(t)) continue
    if (/^[_\s.-]{5,}$/.test(t)) {
      assinou = /_{8}/.test(t)
      continue
    }
    // nome embaixo da linha de assinatura
    if (assinou) {
      assinou = false
      if (k.length < 60 && !/\d,\d\d|:/.test(k) && !COMECA_TRABALHO.test(k)) continue
    }
    if (secao === 'fim' && !rotulo(t)) continue
    if (/^(orcamento|proposta)( comercial| de orcamento| eletric[oa])?( n[ºo°.]*)?[\s\d/.-]*$/.test(k)) continue

    const tit = t.match(TITULO_ORC)
    const nomeTit = tit?.[2] ?? (l.celulas.length === 1 && t.length < 90 && !/[.,]\s|:\s*$|\.$/.test(t) ? t.match(/^(?:or[çc]amento|proposta)(?:\s+comercial)?\s+(?:para|de|d[ao])\s+(.{4,})$/i)?.[1] : undefined)
    if (nomeTit && !/^(n[º°.]|no\.? ?\d|\d|r\$)/i.test(nomeTit) && secao !== 'escopo' && !t.match(DINHEIRO)) {
      if (nomeDePessoa(nomeTit)) d.cliente ||= nomeTit
      else d.titulo ||= minusculas(nomeTit)
      secao = null
      colunas = []
      continue
    }

    // Cabeçalho de tabela: "Descrição | Qtd | Valor", mesmo quebrado em duas linhas
    const palavras = k.replace(/[^a-z\s-]/g, ' ').split(' ').filter(Boolean)
    const cab = l.celulas.every((c) => CABECALHO.test(simples(c.t)))
    if ((l.celulas.length >= 2 && cab) || (palavras.length >= 2 && !/\d/.test(k) && !rotulo(t) && palavras.every((p) => PALAVRA_CAB.test(p)) && palavras.some((p) => /^(cod|codigo|item|qtde?|quant|quantidade|unit|unitario)$/.test(p))) || (tabela && palavras.length > 0 && !/\d/.test(k) && palavras.every((p) => /^(cod|qtde?|quant|quantidade|vlr|valor|preco|unit|unitario|total|unid|un)$/.test(p)))) {
      if (secao !== 'valores' && (l.celulas.length >= 3 || palavras.length >= 3)) {
        secao = 'escopo'
        fraca = false
        tabela = true
        colunas = []
        qtdPrimeiro = /^q/.test(k)
        if (/produto|materia/.test(k)) listaMateriais = true
        else if (/servico/.test(k)) listaMateriais = false
      }
      continue
    }

    // Lista de materiais ou produtos
    if (/^(\d+[.)]? )?((relacao|lista|descricao) d[eo]s? )?(materia(l|is)|produtos|pecas)( (inclusos?|utilizados|necessarios|eletricos|fornecidos|a utilizar|e pecas))*:?$/.test(k)) {
      secao = 'escopo'
      fraca = false
      listaMateriais = true
      colunas = []
      trechos.push({ tipo: 'escopo', t: 'Materiais:', qtd: '' })
      continue
    }

    const sozinho = l.celulas.length === 1
    if (t.search(DINHEIRO) >= 0) {
      if (secao !== 'obs' && secao !== 'pagamento' && resumo(t, sozinho)) {
        // depois do total geral, a tabela acabou
        if (secao !== 'escopo') colunas = []
        else if (/total/.test(k)) [secao, tabela] = [null, false]
        continue
      }
      const r = rotulo(t)
      const j = julgar(t)
      const outroAssunto = (r && r.tipo !== 'valores' && r.tipo !== 'escopo' && r.tipo !== 'titulo') || /^(pagamento|obs|garantia|validade)$/.test(j?.tipo ?? '') || secao === 'pagamento' || secao === 'obs'
      if (!outroAssunto || (secao === 'escopo' && !sozinho)) {
        const citaValor = /mao de obra|materia|total|valor|preco|investimento|custo/.test(k)
        if ((secao === 'escopo' && !sozinho) || COMECA_TRABALHO.test(simples(semMarca(t))) || (secao === 'escopo' && !citaValor)) {
          item(l, t)
          continue
        }
        if (valoresNaFrase(t)) {
          if (j?.tipo === 'cortesia') guardar(null, t)
          continue
        }
        if (!sozinho && /\p{L}{3}/u.test(t)) {
          item(l, t)
          continue
        }
      }
    }

    const rs = l.celulas.map((c) => rotulo(c.t))
    if (rs.some((r) => r)) {
      tabela = false
      // "Contratante: X / Responsável: Fulana": é a pessoa de contato do cliente
      if (sozinho && secao === 'cliente' && d.cliente && rs[0]!.resto && /^responsavel$/.test(simples(t.split(':')[0]))) {
        d.contato.push(rs[0]!.resto)
        continue
      }
      if (rs.length === 1 || !rs.every((r) => r?.resto === '')) colunas = rs.length === 1 && colunas.length ? colunas : []
      if (rs.length > 1 && rs.filter((r) => r && !r.resto).length > 1) {
        // títulos lado a lado
        colunas = l.celulas.map((c, i) => ({ x: c.x, sec: rs[i]?.tipo ?? 'ignorar' }))
        secao = null
        continue
      }
      l.celulas.forEach((c, i) => {
        const r = rs[i]
        const campo = r && /^(telefone|email|local|data|ignorar)$/.test(r.tipo)
        const col = colunas.length ? colunas.reduce((a, b) => (Math.abs(b.x - c.x) < Math.abs(a.x - c.x) ? b : a)) : null
        xAtual = c.x
        if (!r) {
          // "Cliente:" numa coluna e o valor na outra
          const ant = rs[i - 1]
          if (ant && !ant.resto) guardar(ant.tipo, c.t, true)
          else guardar(col?.sec ?? secao, c.t)
        } else if (campo) {
          // telefone/endereço dentro do bloco do prestador não é do cliente
          const dono = col?.sec ?? secao
          // antes de aparecer o cliente, telefone e endereço são de quem fez o orçamento
          const doCliente = dono !== 'prestador' && (d.cliente || dono === 'cliente' || /^(data|ignorar)$/.test(r.tipo) || /cliente|obra|servico/.test(simples(c.t.split(':')[0])))
          if (doCliente && r.resto) guardar(r.tipo, r.resto, true)
          else if (doCliente && !r.resto && l.celulas.length === 1) [secao, fraca] = [r.tipo, false]
          else if (doCliente && !r.resto && rs[i + 1] === null) return
        } else {
          colunas = []
          if (r.tipo === 'escopo') listaMateriais = /materia/.test(simples(c.t.split(':')[0])) && !/servico/.test(simples(c.t.split(':')[0]))
          // "- Pagamento: ..." dentro de uma lista não encerra a lista
          const naLista = r.resto && secao && !NAO_CORPO.test(secao) && /^\s*[•●▪■◦*-]\s/.test(c.t)
          if (!naLista && (r.resto || l.celulas.length === 1 || r.tipo !== 'cliente')) [secao, fraca] = [r.tipo, !!r.resto]
          if (r.resto && r.tipo === 'cliente' && d.cliente) d.contato.push(r.resto) // "A/C: Sr. Paulo"
          else if (r.resto) {
            guardar(r.tipo, r.resto, true)
            // "Título: valor" numa linha só não abre seção
            if (r.tipo === 'titulo' || r.tipo === 'validade') secao = null
          }
        }
      })
      // "Para: Fulano | De: Empresa": o que vier embaixo segue a coluna
      if (rs.some((r) => r?.tipo === 'cliente') && rs.some((r) => r?.tipo === 'prestador')) {
        colunas = l.celulas.map((c, i) => ({ x: c.x, sec: rs[i]?.tipo ?? 'ignorar' }))
        secao = null
      }
      continue
    }

    if (colunas.length) {
      const c0 = l.celulas[0]
      const atravessa = sozinho && colunas.some((c) => c.x > c0.x + 20 && c0.fim > c.x)
      const mudou = sozinho && (l.tam > corpo * 1.1 || atravessa || (COMECA_TRABALHO.test(k) && !EMPRESARIAL.test(k)) || julgar(t)?.tipo === 'cortesia')
      if (!mudou) {
        for (const c of l.celulas) {
          const col = colunas.reduce((a, b) => (Math.abs(b.x - c.x) < Math.abs(a.x - c.x) ? b : a))
          xAtual = c.x
          guardar(col.sec, c.t)
        }
        continue
      }
      colunas = []
      secao = null
    }

    if (!d.data && secao !== 'escopo') {
      d.data = lerData(t) ?? ''
      // "Brasília, 3 de dezembro de 2026": linha que é só a data
      if (d.data && k.length < 45 && !/valid/.test(k)) continue
    }
    if (!d.validade) d.validade = Number(k.match(/valid[oa].{0,30}?(\d{1,3}) ?(?:\([^)]*\) ?)?dias/)?.[1]) || 0
    if (eNosso(t) || /^(n[º°.]|no\.? ?\d|(orcamento|proposta) n[ºo°.]|emitid|data\b)/.test(k)) continue
    if (d.data && k.length < 45 && !/valid/.test(k) && lerData(t)) continue

    // continuação da descrição de um item da tabela
    const ult = trechos.at(-1)
    if (tabela && secao === 'escopo') {
      if (sozinho && perto && ult?.qtd !== undefined && ult.x !== undefined && Math.abs(ult.x - xAtual) < 3) {
        ult.t += ` ${t}`
        continue
      }
      if (!sozinho && !julgar(t)?.direto) {
        item(l, t)
        continue
      }
    }

    // Título em letra maior: "Instalação de rede para climatização"
    if (sozinho && !d.titulo && l.tam > corpo * 1.1 && FALA_DE_TRABALHO.test(k) && secao !== 'escopo' && k.length < 110 && !EMPRESARIAL.test(k.replace(/eletric|instalac/g, ''))) {
      d.titulo = minusculas(semMarca(t).replace(/[:.]$/, ''))
      secao = null
      continue
    }

    if (!secao || fraca) {
      const partes = secao ? [{ t }] : l.celulas
      for (const c of partes) {
        const kc = simples(c.t)
        const temContato = EMAIL.test(c.t) || FONE.test(c.t)
        const proxima = linhas[indice + 1] ? linhas[indice + 1].celulas.map((x) => x.t).join(' ') : ''
        const jp = julgar(c.t)
        // cabeçalho com os dados de quem fez o orçamento
        if (!d.cliente && !trechos.length && jp?.tipo !== 'cliente' && jp?.tipo !== 'cortesia' && ((EMPRESARIAL.test(kc) && !jp?.direto && kc.length < 70) || /\bltda\b|cnpj|\beireli\b/.test(kc))) {
          viEmpresa = true
          continue
        }
        const aoCliente = c.t.match(/^(?:À|Ao|Aos)\s+(\p{Lu}.{3,70})$/u)?.[1]
        if (!d.cliente && (jp?.tipo === 'cliente' || jp?.tipo === 'cortesia')) guardar(secao, c.t)
        else if (!d.cliente && aoCliente) d.cliente = aoCliente.replace(/[,;.]$/, '')
        else if (temContato && !d.cliente && jp?.tipo !== 'cliente') {
          const nome = c.t.replace(EMAIL, '').replace(FONE, '').replace(/^[\s,;|/–—:-]+|[\s,;|/–—:-]+$/g, '')
          if (!viEmpresa && nomeDePessoa(nome)) (nomeIncerto = true), pessoa(c.t)
        } else if (temContato && kc.length < 90 && (d.cliente || jp?.tipo !== 'cliente')) pessoa(c.t, 'telefone')
        else if (!d.cliente && !viEmpresa && !trechos.some((x) => x.tipo === 'escopo') && nomeDePessoa(c.t) && (FONE.test(proxima) || ENDERECO.test(simples(proxima)))) {
          d.cliente = c.t
          nomeIncerto = !TRATAMENTO.test(kc)
        } else guardar(secao, c.t)
      }
      continue
    }
    guardar(secao, t)
  }

  // Trecho sem assunto claro: decide pelos vizinhos
  trechos.forEach((x, i) => {
    if (x.tipo) return
    const antes = trechos.slice(0, i).reverse().find((y) => y.tipo)?.tipo
    const depois = trechos.slice(i + 1).find((y) => y.tipo)?.tipo
    if (depois === 'escopo' && (antes === 'escopo' || /:$/.test(x.t))) x.tipo = 'escopo'
  })

  // ---------------- 3. Colocar cada coisa no seu lugar ----------------
  const achou: string[] = []
  const conferir: string[] = []
  const dados: Partial<Orcamento> = {}
  const juntar = (a: string[]) => a.join('\n').trim()
  const de = (tipo: Tipo | null) => trechos.filter((x) => x.tipo === tipo).map((x) => x.t + (x.qtd ?? ''))
  let linhasEscopo = de('escopo')
  const sobras = de(null).filter((t) => /\p{L}{3}/u.test(t) && !/^(orcamento|proposta|pedido|cnpj|cpf|cep)\b.{0,8}\d/.test(simples(t)))
  if (!d.local.length && !viEmpresa) d.local = de('local').slice(0, 1)

  // Tópicos cujo marcador era desenho no PDF: o que vem depois de "1. Área..." é tópico
  if (linhasEscopo.some((l) => /^\d+[.)]\s/.test(l)) && !linhasEscopo.some((l) => l.startsWith('- '))) {
    const i = linhasEscopo.findIndex((l) => /^\d+[.)]\s/.test(l))
    if (linhasEscopo.some((l, n) => n > i && !/^\d+[.)]\s/.test(l))) linhasEscopo = linhasEscopo.map((l, n) => (n < i || /^\d+[.)]\s/.test(l) ? l : `- ${l}`))
  }
  let escopo = juntar(linhasEscopo)
  const curto = (t: string) => minusculas(t.replace(/^servi[çc]os? de /i, '').split(/\s+d[aeo] su[ao]\b|\s+n[ao]s?\s|\s+conforme\s|[,.:;]/i)[0].trim())
  if (!escopo && pedido) {
    escopo = maiuscula(pedido.replace(/\.$/, ''))
    conferir.push('O PDF não tem uma lista de serviços. Usei a frase do pedido como descrição.')
  } else if (!escopo && sobras.length) {
    escopo = juntar(sobras.splice(0))
    conferir.push('Não tive certeza de qual parte é a descrição. Coloquei o texto que sobrou: apague o que não for serviço.')
  }
  // linha em branco antes de cada título numerado, como no nosso modelo
  dados.escopo = escopo.replace(/\n(?=\d+[.)]\s|Materiais:)/g, '\n\n').slice(0, 10000)
  if (escopo) achou.push('descrição dos serviços')
  else conferir.push('Não achei a descrição dos serviços.')

  if (d.cliente) (dados.cliente = d.cliente.slice(0, 200)), achou.unshift('cliente')
  else conferir.push('Não achei o nome do cliente.')
  if (d.cliente && nomeIncerto) conferir.push(`Entendi que o cliente é “${d.cliente}”, mas o PDF não diz isso claramente.`)
  if (d.contato.length) (dados.contato = [...new Set(d.contato)].join(' · ')), achou.push('contato')
  else conferir.push('Não achei o telefone do cliente.')
  if (d.local.length) (dados.local = [...new Set(d.local)].join(', ')), achou.push('local')
  if (!d.titulo) {
    const intro = linhasEscopo.find((l) => (/:$/.test(l) || linhasEscopo.length === 1) && COMECA_TRABALHO.test(simples(semMarca(l))))
    const sugestao = curto(semMarca(pedido || intro || '').replace(/ \([^)]*\)$/, ''))
    if (sugestao.length > 4 && sugestao.length < 90) {
      d.titulo = maiuscula(sugestao)
      conferir.push('O PDF não tem título. Montei um a partir do texto.')
    }
  }
  if (d.titulo) (dados.titulo = d.titulo.slice(0, 150)), achou.push('título')
  else conferir.push('Não achei o título do orçamento.')
  if (d.data) (dados.data = d.data), achou.push('data')
  if (d.data) conferir.push(`A data é a do PDF (${d.data.split('-').reverse().join('/')}). A validade conta a partir dela: mude se for reenviar.`)
  if (d.validade) (dados.validadeDias = d.validade), achou.push('validade')
  const prazo = de('prazo').map(semMarca)
  if (prazo.length) (dados.prazo = prazo.join(' ')), achou.push('prazo')
  const pagamento = de('pagamento')
  if (pagamento.length) (dados.pagamento = pagamento.length === 1 ? semMarca(pagamento[0]) : juntar(pagamento)), achou.push('pagamento')
  const garantia = de('garantia').map(semMarca).join(' ')
  const observacoes = de('obs')
  const obs = [observacoes.length === 1 ? semMarca(observacoes[0]) : juntar(observacoes), garantia && (/garanti/i.test(garantia) ? garantia : `Garantia: ${garantia}`)].filter(Boolean).join('\n')
  dados.observacoes = obs // sem observação no PDF, não afirma nada pelo cliente
  if (obs) achou.push('observação')
  if (sobras.length) conferir.push(`Não soube onde encaixar e deixei de fora: ${sobras.slice(0, 6).map((s) => `“${s.length > 90 ? `${s.slice(0, 90)}…` : s}”`).join(', ')}${sobras.length > 6 ? ' e outros (veja o texto do PDF)' : ''}.`)

  const cent = (n: number) => Math.round(n * 100) / 100
  const brl = (n: number) => n.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })
  const somaItens = subtotal || cent(somaServicos + somaMateriais)
  if (somaMateriais) {
    materiais ||= cent(somaMateriais)
    maoDeObra ||= cent(somaServicos)
  }
  const totalPdf = total || cent(somaItens - desconto)
  if (!maoDeObra && !materiais && totalPdf > 0) {
    maoDeObra = cent(totalPdf + desconto)
    conferir.push(`O PDF não separa mão de obra e materiais. Coloquei ${brl(maoDeObra)} em mão de obra: divida se precisar.`)
  } else if (total && (!maoDeObra || !materiais) && total + desconto - maoDeObra - materiais > 0.01) {
    const falta = cent(total + desconto - maoDeObra - materiais)
    if (maoDeObra) materiais = falta
    else maoDeObra = falta
    conferir.push(`Calculei ${maoDeObra === falta ? 'a mão de obra' : 'os materiais'} (${brl(falta)}) pela diferença até o total.`)
  } else if (!total && materiais && !maoDeObra && somaServicos) maoDeObra = cent(somaServicos)
  dados.maoDeObra = maoDeObra
  dados.materiais = materiais
  dados.desconto = desconto
  if (maoDeObra || materiais) achou.push('valores')
  else conferir.push('Não achei os valores.')
  const soma = cent(maoDeObra + materiais - desconto)
  if (total && Math.abs(soma - total) > 0.01) conferir.push(`A soma deu ${brl(soma)}, mas o total escrito no PDF é ${brl(total)}.`)

  return { dados, achou, conferir, texto: originais.map((l) => l.celulas.map((c) => c.t).join('   ')).join('\n') }
}
