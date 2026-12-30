import { supabase } from './supabase.ts'

export type Item = { id: number; descricao: string; qtd: number; un: string; valor: number }


export type Empresa = {
  nome: string
  cnpj: string
  telefone: string
  email: string
  instagram: string
  cidade: string
  responsavel: string
}

export type Status = 'analise' | 'aprovado' | 'concluido' | 'recusado'

export const STATUS_NOME: Record<Status, string> = {
  analise: 'Em análise',
  aprovado: 'Aprovado',
  concluido: 'Concluído',
  recusado: 'Recusado',
}

// Situações que podem ser escolhidas: só um orçamento aprovado pode ser concluído.
export const opcoesStatus = (atual: Status) =>
  (Object.keys(STATUS_NOME) as Status[]).filter((s) => s !== 'concluido' || atual === 'aprovado' || atual === 'concluido')

export type Evento = { id: string; status: Status; em: string }

export type Cliente = {
  id: string
  nome: string
  telefone: string
  email: string
  cep: string
  endereco: string
  observacoes: string
}

export type ClienteForm = Omit<Cliente, 'id'>

export type Orcamento = {
  // cliente cadastrado a que o orçamento está ligado (os dados dele são copiados para os campos abaixo)
  clienteId: string | null
  status: Status
  numero: number
  data: string
  validadeDias: number
  cliente: string
  contato: string
  local: string
  // ex.: "Substituição de luminárias" -> no PDF: "ORÇAMENTO – SUBSTITUIÇÃO DE LUMINÁRIAS"
  titulo: string
  // "Descrição dos serviços": texto livre. No PDF, linhas "1. Área..." viram títulos
  // e linhas "- ..." viram tópicos.
  escopo: string
  maoDeObra: number
  materiais: number
  // itens com valor (formato antigo; os orçamentos novos usam descrição + mão de obra/materiais)
  itens: Item[]
  desconto: number
  // imposto em % sobre o valor total: só aparece no painel e no PDF da contabilidade, nunca no do cliente
  imposto: number
  prazo: string
  pagamento: string
  observacoes: string
}

export type ResumoOrcamento = {
  id: string
  clienteId: string | null
  numero: number
  data: string
  cliente: string
  total: number
  status: Status
  atualizadoEm: string
}

export const EMPRESA_PADRAO: Empresa = {
  nome: 'Brilha Serviços Elétricos',
  cnpj: '60.687.466/0001-39',
  telefone: '(61) 99207-8961',
  email: 'brilhaservicoseletricosoficial@gmail.com',
  instagram: '@brilhaservicoseletricos',
  cidade: 'Brasília e entorno',
  responsavel: 'Jardiel Ferreira de Souza',
}

// Data de hoje no fuso do computador (toISOString usaria UTC e erraria à noite).
export const hoje = () => {
  const d = new Date()
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

let seq = 1
export const novoItem = (): Item => ({ id: seq++, descricao: '', qtd: 1, un: 'un', valor: 0 })
export const OBSERVACAO_PADRAO =
  'Os valores contemplam a mão de obra e o fornecimento dos materiais descritos neste orçamento.'


export const IMPOSTO_PADRAO = 10

export const orcamentoVazio = (numero: number): Orcamento => ({
  clienteId: null,
  status: 'analise',
  numero,
  data: hoje(),
  validadeDias: 15,
  cliente: '',
  contato: '',
  local: '',
  titulo: '',
  escopo: '',
  maoDeObra: 0,
  materiais: 0,
  itens: [],
  desconto: 0,
  imposto: IMPOSTO_PADRAO,
  prazo: '',
  pagamento: '',
  observacoes: OBSERVACAO_PADRAO,
})

// Item em "%" é calculado sobre a soma dos outros itens (ex.: taxa de mobilização 10%).
const centavos = (n: number) => Math.round(n * 100) / 100
export const baseItens = (itens: Item[]) => centavos(itens.filter((i) => i.un !== '%').reduce((s, i) => s + i.qtd * i.valor, 0))
export const valorItem = (i: Item, itens: Item[]) => centavos(i.un === '%' ? (baseItens(itens) * i.qtd) / 100 : i.qtd * i.valor)
export const subtotalItens = (itens: Item[]) => centavos(itens.reduce((s, i) => s + valorItem(i, itens), 0))

export const calcularTotal = (o: Pick<Orcamento, 'itens' | 'desconto' | 'maoDeObra' | 'materiais'>) =>
  Math.max(0, centavos(o.maoDeObra + o.materiais + subtotalItens(o.itens) - o.desconto))

export const valorImposto = (o: Parameters<typeof calcularTotal>[0] & Pick<Orcamento, 'imposto'>) =>
  centavos((calcularTotal(o) * o.imposto) / 100)

// ---------------------------------------------------------------
// Solicitações de orçamento (pedidos que chegam pelo formulário do site)
// ---------------------------------------------------------------
export type StatusSolicitacao = 'nova' | 'em_contato' | 'orcada' | 'descartada'

export const STATUS_SOLICITACAO_NOME: Record<StatusSolicitacao, string> = {
  nova: 'Nova',
  em_contato: 'Em contato',
  orcada: 'Orçamento feito',
  descartada: 'Descartada',
}

export type Solicitacao = {
  id: string
  criadaEm: string
  nome: string
  telefone: string
  tipo: string
  servico: string
  regiao: string
  descricao: string
  status: StatusSolicitacao
  orcamentoId: string | null
}

export type NovaSolicitacao = Pick<Solicitacao, 'nome' | 'telefone' | 'tipo' | 'servico' | 'regiao' | 'descricao'>

// ---------------------------------------------------------------
// Onde os dados ficam:
//  - Supabase conectado -> no banco, na nuvem.
//  - Sem Supabase       -> no navegador deste computador (modo local, para testar).
// Todas as funções abaixo funcionam nos dois modos, com o mesmo resultado para a tela.
// ---------------------------------------------------------------
export const modoNuvem = supabase !== null

type Linha = {
  id: string
  cliente_id: string | null
  status: Status
  numero: number
  data: string
  validade_dias: number
  cliente: string
  contato: string
  local_obra: string
  titulo: string | null
  escopo: string | null
  mao_de_obra: number | string | null
  materiais: number | string | null
  itens: Omit<Item, 'id'>[]
  desconto: number
  imposto?: number | string | null
  prazo: string
  pagamento: string
  observacoes: string
}

type LinhaLocal = Linha & { total: number; atualizado_em: string }
type HistLocal = { id: string; orcamento_id: string; status: Status; em: string }
type BancoLocal = {
  orcamentos: LinhaLocal[]
  clientes: Cliente[]
  historico: HistLocal[]
  solicitacoes: Solicitacao[]
  empresa?: Empresa
  ultimoNumero?: number // contador que só sobe (nunca reaproveita número excluído)
}

const KEY_LOCAL = 'brilha-painel-local'

function lerLocal(): BancoLocal {
  const vazio: BancoLocal = { orcamentos: [], clientes: [], historico: [], solicitacoes: [] }
  try {
    return { ...vazio, ...JSON.parse(localStorage.getItem(KEY_LOCAL) ?? 'null') }
  } catch {
    return vazio
  }
}
const gravarLocal = (d: BancoLocal) => localStorage.setItem(KEY_LOCAL, JSON.stringify(d))
const novoId = () => crypto.randomUUID()
const agora = () => new Date().toISOString()

function doBanco(l: Linha): Orcamento {
  return {
    clienteId: l.cliente_id,
    status: l.status,
    numero: l.numero,
    data: l.data,
    validadeDias: l.validade_dias,
    cliente: l.cliente,
    contato: l.contato,
    local: l.local_obra,
    // o id dos itens só existe na tela (chave do React); é gerado de novo ao abrir
    titulo: l.titulo ?? '',
    escopo: l.escopo ?? '',
    maoDeObra: Number(l.mao_de_obra) || 0,
    materiais: Number(l.materiais) || 0,
    itens: (l.itens ?? []).map((i) => ({
      id: novoItem().id,
      descricao: i.descricao ?? '',
      qtd: Number(i.qtd) || 0,
      un: i.un ?? 'un',
      valor: Number(i.valor) || 0,
    })),
    desconto: Number(l.desconto) || 0,
    imposto: l.imposto == null ? IMPOSTO_PADRAO : Number(l.imposto),
    prazo: l.prazo,
    pagamento: l.pagamento,
    observacoes: l.observacoes,
  }
}

function paraBanco(o: Orcamento) {
  return {
    cliente_id: o.clienteId,
    status: o.status,
    numero: o.numero,
    data: o.data,
    validade_dias: o.validadeDias,
    cliente: o.cliente.trim(),
    contato: o.contato.trim(),
    local_obra: o.local.trim(),
    titulo: o.titulo.trim(),
    escopo: o.escopo.trim(),
    mao_de_obra: o.maoDeObra,
    materiais: o.materiais,
    itens: o.itens
      .filter((i) => i.descricao.trim() || i.valor > 0)
      .map(({ descricao, qtd, un, valor }) => ({ descricao, qtd, un, valor })),
    desconto: o.desconto,
    imposto: o.imposto,
    total: calcularTotal(o),
    prazo: o.prazo,
    pagamento: o.pagamento,
    observacoes: o.observacoes,
  }
}

const resumoDe = (r: { id: string; cliente_id: string | null; numero: number; data: string; cliente: string; total: number | string; status: Status; atualizado_em: string }): ResumoOrcamento => ({
  id: r.id,
  clienteId: r.cliente_id ?? null,
  numero: r.numero,
  data: r.data,
  cliente: r.cliente,
  total: Number(r.total),
  status: r.status,
  atualizadoEm: r.atualizado_em,
})

// ---------------- Orçamentos ----------------
export async function listarOrcamentos(): Promise<ResumoOrcamento[]> {
  if (!supabase) return lerLocal().orcamentos.map(resumoDe).sort((a, b) => b.numero - a.numero)
  const { data, error } = await supabase
    .from('orcamentos')
    .select('id, cliente_id, numero, data, cliente, total, status, atualizado_em')
    .order('numero', { ascending: false })
  if (error) throw new Error('Não foi possível carregar a lista de orçamentos.')
  return (data ?? []).map((r) => resumoDe(r as Parameters<typeof resumoDe>[0]))
}

export async function carregarOrcamento(id: string): Promise<Orcamento> {
  if (!supabase) {
    const l = lerLocal().orcamentos.find((x) => x.id === id)
    if (!l) throw new Error('Orçamento não encontrado.')
    return doBanco(l)
  }
  const { data, error } = await supabase.from('orcamentos').select('*').eq('id', id).single()
  if (error || !data) throw new Error('Orçamento não encontrado.')
  return doBanco(data as Linha)
}

// Numeração automática: começa em 1001 e só sobe. Um número usado nunca volta,
// mesmo que o orçamento seja excluído. Na nuvem, quem dá o número é o banco
// (contador na tabela "numeracao"), na hora de criar o orçamento.
const PRIMEIRO_NUMERO = 1001

// Prévia do número que o próximo orçamento vai receber
export async function proximoNumero(): Promise<number> {
  if (!supabase) {
    const d = lerLocal()
    return Math.max(PRIMEIRO_NUMERO - 1, d.ultimoNumero ?? 0, ...d.orcamentos.map((o) => o.numero)) + 1
  }
  const [c, o] = await Promise.all([
    supabase.from('numeracao').select('ultimo').maybeSingle(),
    supabase.from('orcamentos').select('numero').order('numero', { ascending: false }).limit(1),
  ])
  if (o.error) throw new Error('Não foi possível calcular o próximo número.')
  return Math.max(PRIMEIRO_NUMERO - 1, c.data?.ultimo ?? 0, o.data?.[0]?.numero ?? 0) + 1
}

// Cria (sem id) ou atualiza (com id). Devolve o id e o número final do orçamento.
export async function salvarOrcamento(o: Orcamento, id?: string): Promise<{ id: string; numero: number }> {
  if (!supabase) {
    const d = lerLocal()
    if (id) {
      const i = d.orcamentos.findIndex((x) => x.id === id)
      if (i < 0) throw new Error('Orçamento não encontrado.')
      const numero = d.orcamentos[i].numero // o número não muda depois de criado
      if (d.orcamentos[i].status !== o.status) d.historico.push({ id: novoId(), orcamento_id: id, status: o.status, em: agora() })
      d.orcamentos[i] = { ...d.orcamentos[i], ...paraBanco(o), numero, atualizado_em: agora() }
      gravarLocal(d)
      return { id, numero }
    }
    const numero = Math.max(PRIMEIRO_NUMERO - 1, d.ultimoNumero ?? 0, ...d.orcamentos.map((x) => x.numero)) + 1
    d.ultimoNumero = numero
    const novo = novoId()
    d.orcamentos.push({ id: novo, ...paraBanco(o), numero, atualizado_em: agora() })
    d.historico.push({ id: novoId(), orcamento_id: novo, status: o.status, em: agora() })
    gravarLocal(d)
    return { id: novo, numero }
  }
  const q = id
    ? supabase.from('orcamentos').update(paraBanco(o)).eq('id', id).select('id, numero').single()
    : supabase.from('orcamentos').insert(paraBanco(o)).select('id, numero').single()
  const { data, error } = await q
  if (error || !data) throw new Error('Não foi possível salvar. Tente de novo.')
  return { id: data.id, numero: data.numero }
}

export async function excluirOrcamento(id: string): Promise<void> {
  if (!supabase) {
    const d = lerLocal()
    d.orcamentos = d.orcamentos.filter((x) => x.id !== id)
    d.historico = d.historico.filter((h) => h.orcamento_id !== id)
    d.solicitacoes = d.solicitacoes.map((s) => (s.orcamentoId === id ? { ...s, orcamentoId: null } : s))
    gravarLocal(d)
    return
  }
  const { error } = await supabase.from('orcamentos').delete().eq('id', id)
  if (error) throw new Error('Não foi possível excluir.')
}

// Muda só a situação (no Supabase, o gatilho do banco grava no histórico).
export async function mudarStatus(id: string, status: Status): Promise<void> {
  if (!supabase) {
    const d = lerLocal()
    const l = d.orcamentos.find((x) => x.id === id)
    if (!l) throw new Error('Orçamento não encontrado.')
    if (l.status !== status) {
      l.status = status
      l.atualizado_em = agora()
      d.historico.push({ id: novoId(), orcamento_id: id, status, em: agora() })
      gravarLocal(d)
    }
    return
  }
  const { error } = await supabase.from('orcamentos').update({ status }).eq('id', id)
  if (error) throw new Error('Não foi possível mudar a situação.')
}

export async function listarHistorico(orcamentoId: string): Promise<Evento[]> {
  if (!supabase) {
    return lerLocal()
      .historico.filter((h) => h.orcamento_id === orcamentoId)
      .sort((a, b) => a.em.localeCompare(b.em))
      .map(({ id, status, em }) => ({ id, status, em }))
  }
  const { data, error } = await supabase
    .from('orcamento_historico')
    .select('id, status, em')
    .eq('orcamento_id', orcamentoId)
    .order('em', { ascending: true })
  if (error) throw new Error('Não foi possível carregar o histórico.')
  return (data ?? []) as Evento[]
}

// ---------------- Clientes ----------------
const COLS_CLIENTE = 'id, nome, telefone, email, cep, endereco, observacoes'

export async function listarClientes(): Promise<Cliente[]> {
  if (!supabase) return lerLocal().clientes.slice().sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR'))
  const { data, error } = await supabase.from('clientes').select(COLS_CLIENTE).order('nome', { ascending: true })
  if (error) throw new Error('Não foi possível carregar os clientes.')
  return data ?? []
}

// Cria (sem id) ou atualiza (com id). Devolve o cliente salvo.
export async function salvarCliente(c: ClienteForm, id?: string): Promise<Cliente> {
  const dados: ClienteForm = {
    nome: c.nome.trim(),
    telefone: c.telefone.trim(),
    email: c.email.trim(),
    cep: c.cep.trim(),
    endereco: c.endereco.trim(),
    observacoes: c.observacoes.trim(),
  }
  if (!supabase) {
    const d = lerLocal()
    if (id) {
      const i = d.clientes.findIndex((x) => x.id === id)
      if (i < 0) throw new Error('Cliente não encontrado.')
      d.clientes[i] = { id, ...dados }
      gravarLocal(d)
      return d.clientes[i]
    }
    const novo = { id: novoId(), ...dados }
    d.clientes.push(novo)
    gravarLocal(d)
    return novo
  }
  const { data, error } = id
    ? await supabase.from('clientes').update(dados).eq('id', id).select(COLS_CLIENTE).single()
    : await supabase.from('clientes').insert(dados).select(COLS_CLIENTE).single()
  if (error || !data) throw new Error('Não foi possível salvar o cliente.')
  return data
}

export async function excluirCliente(id: string): Promise<void> {
  if (!supabase) {
    const d = lerLocal()
    d.clientes = d.clientes.filter((x) => x.id !== id)
    d.orcamentos = d.orcamentos.map((o) => (o.cliente_id === id ? { ...o, cliente_id: null } : o))
    gravarLocal(d)
    return
  }
  const { error } = await supabase.from('clientes').delete().eq('id', id)
  if (error) throw new Error('Não foi possível excluir o cliente.')
}

// ---------------- Solicitações ----------------
type LinhaSolicitacao = {
  id: string
  criada_em: string
  nome: string
  telefone: string
  tipo: string
  servico: string
  regiao: string
  descricao: string
  status: StatusSolicitacao
  orcamento_id: string | null
}

const solicitacaoDe = (l: LinhaSolicitacao): Solicitacao => ({
  id: l.id,
  criadaEm: l.criada_em,
  nome: l.nome,
  telefone: l.telefone,
  tipo: l.tipo,
  servico: l.servico,
  regiao: l.regiao,
  descricao: l.descricao,
  status: l.status,
  orcamentoId: l.orcamento_id,
})

// Usada pelo formulário PÚBLICO do site (visitante sem login).
export async function criarSolicitacao(s: NovaSolicitacao): Promise<void> {
  const dados = {
    nome: s.nome.trim().slice(0, 120),
    telefone: s.telefone.trim().slice(0, 40),
    tipo: s.tipo.slice(0, 40),
    servico: s.servico.slice(0, 120),
    regiao: s.regiao.trim().slice(0, 120),
    descricao: s.descricao.trim().slice(0, 2000),
  }
  if (!supabase) {
    const d = lerLocal()
    d.solicitacoes.push({ id: novoId(), criadaEm: agora(), status: 'nova', orcamentoId: null, ...dados })
    gravarLocal(d)
    return
  }
  // sem .select(): o visitante pode gravar, mas nunca ler
  const { error } = await supabase.from('solicitacoes').insert(dados)
  if (error) throw new Error('Não foi possível registrar a solicitação.')
}

export async function listarSolicitacoes(): Promise<Solicitacao[]> {
  if (!supabase) return lerLocal().solicitacoes.slice().sort((a, b) => b.criadaEm.localeCompare(a.criadaEm))
  const { data, error } = await supabase.from('solicitacoes').select('*').order('criada_em', { ascending: false })
  if (error) throw new Error('Não foi possível carregar as solicitações.')
  return (data ?? []).map((l) => solicitacaoDe(l as LinhaSolicitacao))
}

export async function atualizarSolicitacao(id: string, patch: { status?: StatusSolicitacao; orcamentoId?: string | null }): Promise<void> {
  if (!supabase) {
    const d = lerLocal()
    d.solicitacoes = d.solicitacoes.map((s) => (s.id === id ? { ...s, ...patch } : s))
    gravarLocal(d)
    return
  }
  const dados: Record<string, unknown> = {}
  if (patch.status !== undefined) dados.status = patch.status
  if (patch.orcamentoId !== undefined) dados.orcamento_id = patch.orcamentoId
  const { error } = await supabase.from('solicitacoes').update(dados).eq('id', id)
  if (error) throw new Error('Não foi possível atualizar a solicitação.')
}

export async function excluirSolicitacao(id: string): Promise<void> {
  if (!supabase) {
    const d = lerLocal()
    d.solicitacoes = d.solicitacoes.filter((s) => s.id !== id)
    gravarLocal(d)
    return
  }
  const { error } = await supabase.from('solicitacoes').delete().eq('id', id)
  if (error) throw new Error('Não foi possível excluir a solicitação.')
}

// ---------------- Dados da empresa ----------------
// Valores provisórios de antes: se ainda estiverem salvos, valem os dados reais.
export const CNPJ_PROVISORIO = '00.000.000/0001-00'
const ANTIGOS: Partial<Record<keyof Empresa, string[]>> = {
  cnpj: [CNPJ_PROVISORIO],
  email: ['brilhaservicoseletricos@gmail.com'],
}
const atualizarAntigos = (salvo: Partial<Empresa>): Empresa => {
  const e = { ...EMPRESA_PADRAO, ...salvo }
  for (const k of Object.keys(ANTIGOS) as (keyof Empresa)[]) if (ANTIGOS[k]!.includes(e[k])) e[k] = EMPRESA_PADRAO[k]
  return e
}

// Tudo o que fica em "dados": empresa + vocabulário do corretor.
type DadosSalvos = Partial<Empresa> & { vocabulario?: string[] }

async function lerDados(): Promise<DadosSalvos> {
  if (!supabase) return { ...lerLocal().empresa }
  const { data, error } = await supabase.from('empresa').select('dados').maybeSingle()
  if (error) throw new Error('Não foi possível ler os dados da empresa.')
  return (data?.dados as DadosSalvos | undefined) ?? {}
}

// Muda só a parte informada e mantém o resto. Uma gravação por vez, para a empresa
// e o vocabulário não apagarem um ao outro.
let fila: Promise<unknown> = Promise.resolve()
function mudarDados(parte: DadosSalvos): Promise<void> {
  const tarefa = fila.then(async () => {
    const dados = { ...(await lerDados()), ...parte }
    if (!supabase) {
      gravarLocal({ ...lerLocal(), empresa: dados as Empresa })
      return
    }
    const { data: u } = await supabase.auth.getUser()
    if (!u.user) throw new Error('Sessão expirada.')
    const { error } = await supabase.from('empresa').upsert({ user_id: u.user.id, dados }, { onConflict: 'user_id' })
    if (error) throw new Error('Não foi possível salvar os dados.')
  })
  fila = tarefa.catch(() => {})
  return tarefa
}

export async function lerEmpresa(): Promise<Empresa> {
  const { vocabulario: _, ...e } = await lerDados()
  return atualizarAntigos(e)
}
export const salvarEmpresa = (e: Empresa) => mudarDados(e)

// Palavras que o corretor não deve trocar
export async function lerVocabulario(): Promise<string[]> {
  const { vocabulario } = await lerDados()
  return Array.isArray(vocabulario) ? vocabulario.map(String) : []
}
export const salvarVocabulario = (vocabulario: string[]) => mudarDados({ vocabulario })
