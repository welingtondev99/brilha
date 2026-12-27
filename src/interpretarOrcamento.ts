import type { Empresa, Orcamento } from './orcamentos.ts'

// Interpreta o texto de um orçamento feito em outro modelo e encaixa nos nossos campos.
// São regras (rótulos, títulos, valores em R$), não inteligência artificial: por isso a
// pessoa sempre confere antes de salvar.

export type Pedaco = { x: number; y: number; larg: number; tam: number; t: string }
export type Celula = { x: number; fim: number; t: string }
export type Linha = { celulas: Celula[]; tam: number }

export type Interpretado = {
  dados: Partial<Orcamento>
  achou: string[]
  conferir: string[]
  texto: string
}

const MARCA = /^[•●▪■◦‣∙·*➢➤►✓✔–—-]$/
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
    if (boas.length) linhas.push({ celulas: boas, tam: Math.max(...g.map((p) => p.tam)) })
  }
  return linhas
}

// ---------------------------------------------------------------
// Rótulos e títulos de seção
// ---------------------------------------------------------------
type Tipo =
  | 'cliente' | 'prestador' | 'telefone' | 'email' | 'local' | 'data' | 'ignorar'
  | 'titulo' | 'escopo' | 'valores' | 'obs' | 'prazo' | 'pagamento' | 'validade' | 'garantia' | 'fim'

const ROTULOS: [Tipo, RegExp][] = [
  ['cliente', /^(dados d[oa] )?(cliente|contratante|destinatario|tomador|solicitante|nome( d[oa] cliente)?|para|a\/c|aos cuidados( de)?|razao social)$/],
  ['prestador', /^(dados d[oa] )?(prestador(a)?( de servicos?)?|contratad[oa]|empresa|emitente|fornecedor|responsavel( tecnico)?|elaborado por|vendedor|orcamentista)$/],
  ['telefone', /^(tel|telefone|fone|cel|celular|whatsapp|contato|telefone ?\/ ?whatsapp|tel\.?\/cel)\.?$/],
  ['email', /^e-?mail$/],
  ['local', /^(endereco( da obra| do cliente| do servico)?|local( da obra| do servico| de execucao)?|obra|logradouro|bairro|cidade|cidade ?\/ ?uf|municipio)$/],
  ['data', /^(data( d[aeo] (emissao|orcamento|proposta))?|emissao|emitido em)$/],
  ['ignorar', /^(cpf|cnpj|cpf ?\/ ?cnpj|cep|rg|ie|inscricao estadual|n|no|nº|numero|orcamento n[ºo°.]*|pedido|codigo|site|instagram)$/],
  ['titulo', /^(objeto|assunto|referente( a)?|ref|servico|tipo de servico|projeto)$/],
  ['escopo', /^((descricao|discriminacao|detalhamento|especificacao|relacao|lista|escopo)( (d[aeo]s? )?(servicos?|trabalhos?|itens|atividades|escopo|materiais|orcamento|projeto))?( a serem (executados|realizados|prestados))?|servicos( a (serem )?(executar|executados|realizar|realizados|prestados))?|servicos inclusos|itens( do orcamento)?|o que sera feito|atividades)$/],
  ['valores', /^(valor(es)?( (d[aeo]s?|total d[aeo]s?) (orcamento|servicos?|proposta|investimento))?|investimento|precos?|resumo( financeiro| d[oe]s? valores)?|totais|orcamento financeiro)$/],
  ['obs', /^(observac(ao|oes)( (gerais|importantes?))?|obs|notas?|consideracoes( finais| gerais)?|informacoes (adicionais|importantes)|importante)$/],
  ['prazo', /^(prazos?( (de|para|da) (execucao|entrega|conclusao|realizacao|obra))?( d[aeo]s? (servicos?|obra))?|previsao de (execucao|entrega|conclusao)|tempo de execucao)$/],
  ['pagamento', /^((condicao|condicoes|formas?) de pagamento|pagamento|condicoes comerciais)$/],
  ['validade', /^(validade( d[aeo] (proposta|orcamento))?|proposta valida( por| ate)?|orcamento valido( por| ate)?)$/],
  ['garantia', /^(garantias?( d[aeo]s? servicos?)?)$/],
  ['fim', /^(assinaturas?.*|aceite.*|de acordo.*|aprovacao( do cliente)?|atenciosamente|cordialmente)$/],
]

function rotulo(t: string): { tipo: Tipo; resto: string } | null {
  const semNumero = t.replace(/^\s*(\d+(\.\d+)*[.)]?|[•●▪■*-])\s+(?=\p{L})/u, '')
  const achar = (s: string) => {
    const k = simples(s).replace(/[:.\-–—\s]+$/, '')
    return k.length > 60 ? undefined : ROTULOS.find(([, re]) => re.test(k))?.[0]
  }
  const inteiro = achar(semNumero)
  if (inteiro) return { tipo: inteiro, resto: '' }
  const m = semNumero.match(/^([^:]{1,60}):\s*(.+)$/) ?? semNumero.match(/^(\S[^–—]{1,40}?)\s+[–—]\s+(.+)$/)
  const tipo = m && achar(m[1])
  return tipo ? { tipo, resto: m[2].trim() } : null
}

const TITULO_ORC = /^(or[çc]amento|proposta(?:\s+comercial|\s+de\s+or[çc]amento)?)\s*[–—:-]\s*(.+)$/i
const CABECALHO = /^(#|item|itens|descricao.*|servicos?|produtos?|qtde?\.?|quant\.?|quantidade|un|und|unid\.?|unidade|valor.*|v\. ?unit.*|preco.*|sub-?total|total|vlr.*)$/

// ---------------------------------------------------------------
// Valores, telefone, data
// ---------------------------------------------------------------
const DINHEIRO = /(?:R\$\s*)?\d{1,3}(?:\.\d{3})+,\d{2}(?!\d)|(?:R\$\s*)?\d+,\d{2}(?![\d%])|R\$\s*\d{1,3}(?:\.\d{3})+(?![\d,])|R\$\s*\d+(?:\.\d{2})?(?![\d,])/g
const emReais = (s: string) => {
  const n = s.replace(/[R$\s]/g, '')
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

const minusculas = (t: string) => {
  // "SUBSTITUIÇÃO DE LUMINÁRIAS" -> "Substituição de luminárias"
  if (t !== t.toUpperCase() || !/\p{L}{4}/u.test(t)) return t
  const m = t.toLowerCase().replace(/\b(led|qdc|dps|dr|tv|wi-?fi)\b/g, (x) => x.toUpperCase())
  return m[0].toUpperCase() + m.slice(1)
}

export function interpretar(linhas: Linha[], empresa: Empresa): Interpretado {
  const d = { cliente: '', contato: [] as string[], local: [] as string[], titulo: '', data: '', validade: 0 }
  const blocos: Record<'escopo' | 'obs' | 'prazo' | 'pagamento' | 'garantia', string[]> = { escopo: [], obs: [], prazo: [], pagamento: [], garantia: [] }
  const sobras: string[] = []
  let maoDeObra = 0
  let materiais = 0
  let desconto = 0
  let total = 0
  let somaItens = 0
  let qtdPrimeiro = false

  const direita = Math.max(0, ...linhas.map((l) => l.celulas.at(-1)!.fim))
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
    if (mail || (fone && soRotulo !== 'local')) return
    if (soRotulo === 'local') d.local.push(t)
    else if (soRotulo) return
    else if (/^\D{0,12}(\d{3}\.\d{3}\.\d{3}-\d{2}|\d{2}\.\d{3}\.\d{3}\/\d{4}-\d{2})$/.test(t)) return // CPF/CNPJ
    else if (!d.cliente) d.cliente = t.replace(/[,;.]$/, '')
    else d.local.push(t)
  }

  // Linha "nome ..... R$ valor" do resumo. Devolve true se era do resumo.
  const resumo = (t: string): boolean => {
    const vs = t.match(DINHEIRO)
    if (!vs) return false
    const nome = simples(t.replace(DINHEIRO, ' ').replace(/\([^)]*\)?/g, ' ')).replace(/r\$|[:.=|–—-]|^\d+[.)]?\s/g, ' ').replace(/\s+/g, ' ').trim()
    const v = emReais(vs.at(-1)!)
    const de = '(valor (d[aeo]s? )?|custo (d[aeo]s? )?)?(total (d[aeo]s? )?)?(com )?'
    if (new RegExp(`^${de}(mao de obra|servicos?)( especializada| eletrica| eletricos?)?( total)?$`).test(nome)) maoDeObra ||= v
    else if (new RegExp(`^${de}materia(l|is)( eletricos?| utilizados?| necessarios?)?( total)?$`).test(nome)) materiais ||= v
    else if (/^(valor )?(d[eo] )?desconto( concedido| a vista)?$/.test(nome)) desconto ||= v
    else if (/^sub ?total\b.{0,20}$/.test(nome)) somaItens ||= v
    else if (/^(valor |preco |investimento )?(total|global|final)\b.{0,45}$/.test(nome) || /^(valor|preco|investimento)( (d[aeo]|para) .{0,40})?$/.test(nome)) total = Math.max(total, v)
    else return false
    return true
  }

  const item = (l: Linha, t: string) => {
    // "1 | Tomada dupla | 10 | un | R$ 20,00 | R$ 200,00" -> "- Tomada dupla (10 un)"
    somaItens += emReais(t.match(DINHEIRO)!.at(-1)!)
    let partes = l.celulas.map((c) => c.t.replace(DINHEIRO, ' ').replace(/R\$/g, ' ').replace(/\s+/g, ' ').trim()).filter(Boolean)
    if (partes.length > 1 && !qtdPrimeiro && /^\d{1,3}[.)]?$/.test(partes[0]) && partes.slice(1).some((p) => /\p{L}{3}/u.test(p))) partes = partes.slice(1)
    let texto = partes.join(' ')
    let qtd = ''
    const re = new RegExp(`(?:^|\\s)(\\d+(?:[.,]\\d+)?)\\s*(${UN})?\\.?$`, 'i')
    const ini = new RegExp(`^(\\d+(?:[.,]\\d+)?)\\s*(${UN})?\\.?\\s+(?=\\p{L}{3})`, 'iu')
    const m = qtdPrimeiro ? texto.match(ini) : (texto.match(re) ?? texto.match(new RegExp(`\\s(${UN})\\s+(\\d+(?:[.,]\\d+)?)$`, 'i')))
    if (m) {
      texto = texto.replace(m[0], ' ').trim()
      const [a, b] = /^\d/.test(m[1]) ? [m[1], m[2]] : [m[2], m[1]]
      if (a !== '1' || b) qtd = ` (${a}${b ? ` ${b.toLowerCase()}` : ''})`
    } else texto = texto.replace(/^\d{1,3}[.)]?\s+(?=\p{L}{3})/u, '')
    if (/\p{L}{2}/u.test(texto)) blocos.escopo.push(`- ${texto.replace(/^[-•]\s*/, '')}${qtd}`)
  }

  const guardar = (sec: Tipo | null, t: string, l: Linha, cel?: Celula) => {
    if (!t) return
    if (sec === 'cliente') return pessoa(t)
    if (sec === 'telefone' || sec === 'email' || sec === 'local') return pessoa(t, sec)
    if (sec === 'data') return void (d.data ||= lerData(t) ?? '')
    if (sec === 'validade') return void (d.validade ||= Number(t.match(/(\d{1,3})\s*(?:\([^)]*\)\s*)?dias?/i)?.[1]) || 0)
    if (sec === 'titulo') return void (d.titulo ||= minusculas(t))
    if (sec === 'prestador' || sec === 'ignorar' || sec === 'fim') return
    const alvo = sec === 'escopo' || sec === 'obs' || sec === 'prazo' || sec === 'pagamento' || sec === 'garantia' ? blocos[sec] : sobras
    const marcada = t.replace(/^[•●▪■◦‣∙·*➢➤►✓✔–—-]\s*(?=\S)/, '- ')
    const antes = alvo.at(-1)
    // continuação de uma linha que bateu na margem direita
    const continua = antes && anterior === alvo && anteriorCheia && !/^(- |\d+[.)]\s)/.test(marcada) && !/[.:;!?]$/.test(antes)
    if (continua) alvo[alvo.length - 1] = `${antes} ${marcada}`
    else alvo.push(marcada)
    anterior = alvo
    anteriorCheia = (cel ?? l.celulas.at(-1)!).fim > direita * 0.82
  }
  let anterior: string[] | null = null
  let anteriorCheia = false

  let secao = null as Tipo | null
  // Blocos lado a lado (Cliente | Prestador): cada coluna tem a sua seção
  let colunas: { x: number; sec: Tipo }[] = []

  for (const l of linhas) {
    const t = l.celulas.map((c) => c.t).join(' ')
    const k = simples(t)
    if (/^p[aá]g(ina)?\.?\s*\d+|^\d+\s*(\/|de)\s*\d+$|^[_\s.-]{5,}$/i.test(t)) continue
    if (/^(orcamento|proposta( comercial)?)$/.test(k)) continue

    const tit = t.match(TITULO_ORC)
    if (tit && !/^(n[ºo°.]|\d)/i.test(tit[2]) && secao !== 'escopo') {
      d.titulo ||= minusculas(tit[2])
      secao = null
      colunas = []
      continue
    }

    // Cabeçalho de tabela: "Descrição | Qtd | Valor"
    const cab = l.celulas.filter((c) => CABECALHO.test(simples(c.t)))
    if (l.celulas.length >= 2 && cab.length === l.celulas.length) {
      if (secao !== 'valores' && l.celulas.length >= 3) {
        secao = 'escopo'
        colunas = []
        qtdPrimeiro = /^q/.test(simples(l.celulas[0].t))
      }
      continue
    }

    if (t.search(DINHEIRO) >= 0) {
      if (secao !== 'obs' && secao !== 'pagamento' && resumo(t)) {
        if (secao !== 'escopo') colunas = []
        continue
      }
      if (secao === 'escopo' && l.celulas.length > 1) {
        item(l, t)
        anterior = null
        continue
      }
    }
    const rs = l.celulas.map((c) => rotulo(c.t))
    if (rs.some((r) => r)) {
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
        if (!r) {
          // "Cliente:" numa coluna e o valor na outra
          const ant = rs[i - 1]
          guardar(ant && !ant.resto ? ant.tipo : (col?.sec ?? secao), c.t, l, c)
        } else if (campo) {
          // telefone/endereço dentro do bloco do prestador não é do cliente
          const dono = col?.sec ?? secao
          // antes de aparecer o cliente, telefone e endereço são de quem fez o orçamento
          const doCliente = dono !== 'prestador' && (d.cliente || dono === 'cliente' || /^(data|ignorar)$/.test(r.tipo) || /cliente|obra|servico/.test(simples(c.t.split(':')[0])))
          if (doCliente && r.resto) guardar(r.tipo, r.resto, l, c)
          else if (doCliente && !r.resto && l.celulas.length === 1) secao = r.tipo
        } else {
          colunas = []
          anterior = null
          if (r.resto || l.celulas.length === 1 || r.tipo !== 'cliente') secao = r.tipo
          if (r.resto && r.tipo === 'cliente' && d.cliente) d.contato.push(r.resto) // "A/C: Sr. Paulo"
          else if (r.resto) {
            guardar(r.tipo, r.resto, l, c)
            // "Título: valor" numa linha só não abre seção
            if (r.tipo === 'titulo' || r.tipo === 'validade') secao = null
          }
        }
      })
      continue
    }

    if (colunas.length) {
      for (const c of l.celulas) {
        const col = colunas.reduce((a, b) => (Math.abs(b.x - c.x) < Math.abs(a.x - c.x) ? b : a))
        guardar(col.sec, c.t, l, c)
      }
      continue
    }

    if (!d.data && secao !== 'escopo') d.data = lerData(t) ?? ''
    if (!d.validade) d.validade = Number(k.match(/valid[oa].{0,30}?(\d{1,3}) ?(?:\([^)]*\) ?)?dias/)?.[1]) || 0
    if (eNosso(t) || /^(n[ºo°.]|orcamento n|proposta n|emitid|data\b)/.test(k)) continue
    if (/^(atenciosamente|cordialmente)/.test(k)) secao = 'fim'
    if (d.validade && k.length < 70 && /^(est[ae] |a |o )?(proposta|orcamento).{0,12} valid/.test(k)) continue // já foi para "Validade"
    guardar(secao === 'valores' ? null : secao, t, l)
  }

  // ---------------- Montagem ----------------
  const achou: string[] = []
  const conferir: string[] = []
  const dados: Partial<Orcamento> = {}
  const juntar = (a: string[]) => a.join('\n').trim()

  // Tópicos cujo marcador era desenho no PDF: o que vem depois de "1. Área..." é tópico
  if (blocos.escopo.some((l) => /^\d+[.)]\s/.test(l)) && !blocos.escopo.some((l) => l.startsWith('- '))) {
    const i = blocos.escopo.findIndex((l) => /^\d+[.)]\s/.test(l))
    if (blocos.escopo.some((l, n) => n > i && !/^\d+[.)]\s/.test(l))) blocos.escopo = blocos.escopo.map((l, n) => (n < i || /^\d+[.)]\s/.test(l) ? l : `- ${l}`))
  }
  let escopo = juntar(blocos.escopo)
  if (!escopo && sobras.length) {
    escopo = juntar(sobras)
    conferir.push('Não achei um título de descrição no PDF. Coloquei o texto que sobrou na descrição: apague o que não for serviço.')
  }
  // linha em branco antes de cada título numerado, como no nosso modelo
  dados.escopo = escopo.replace(/\n(?=\d+[.)]\s)/g, '\n\n').slice(0, 10000)
  if (escopo) achou.push('descrição dos serviços')
  else conferir.push('Não achei a descrição dos serviços.')

  if (d.cliente) (dados.cliente = d.cliente.slice(0, 200)), achou.unshift('cliente')
  else conferir.push('Não achei o nome do cliente.')
  if (d.contato.length) (dados.contato = [...new Set(d.contato)].join(' · ')), achou.push('contato')
  else conferir.push('Não achei o telefone do cliente.')
  if (d.local.length) (dados.local = [...new Set(d.local)].join(', ')), achou.push('local')
  if (d.titulo) (dados.titulo = d.titulo.slice(0, 150)), achou.push('título')
  else conferir.push('Não achei o título do orçamento.')
  if (d.data) (dados.data = d.data), achou.push('data')
  if (d.data) conferir.push(`A data é a do PDF (${d.data.split('-').reverse().join('/')}). A validade conta a partir dela: mude se for reenviar.`)
  if (d.validade) (dados.validadeDias = d.validade), achou.push('validade')
  if (blocos.prazo.length) (dados.prazo = blocos.prazo.join(' ')), achou.push('prazo')
  if (blocos.pagamento.length) (dados.pagamento = juntar(blocos.pagamento)), achou.push('pagamento')
  const obs = [juntar(blocos.obs), blocos.garantia.length ? `Garantia: ${blocos.garantia.join(' ')}` : ''].filter(Boolean).join('\n')
  dados.observacoes = obs // sem observação no PDF, não afirma nada pelo cliente
  if (obs) achou.push('observação')

  const cent = (n: number) => Math.round(n * 100) / 100
  const brl = (n: number) => n.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })
  const totalPdf = total || cent(somaItens - (total ? 0 : desconto))
  if (!maoDeObra && !materiais && totalPdf > 0) {
    maoDeObra = cent(totalPdf + desconto)
    conferir.push(`O PDF não separa mão de obra e materiais. Coloquei ${brl(maoDeObra)} em mão de obra: divida se precisar.`)
  } else if (total && (!maoDeObra || !materiais) && total + desconto - maoDeObra - materiais > 0.01) {
    const falta = cent(total + desconto - maoDeObra - materiais)
    if (maoDeObra) materiais = falta
    else maoDeObra = falta
    conferir.push(`Calculei ${maoDeObra === falta ? 'a mão de obra' : 'os materiais'} (${brl(falta)}) pela diferença até o total.`)
  }
  dados.maoDeObra = maoDeObra
  dados.materiais = materiais
  dados.desconto = desconto
  if (maoDeObra || materiais) achou.push('valores')
  else conferir.push('Não achei os valores.')
  const soma = cent(maoDeObra + materiais - desconto)
  if (total && Math.abs(soma - total) > 0.01) conferir.push(`A soma deu ${brl(soma)}, mas o total escrito no PDF é ${brl(total)}.`)

  return { dados, achou, conferir, texto: linhas.map((l) => l.celulas.map((c) => c.t).join('   ')).join('\n') }
}
