import { supabase } from './supabase.ts'

// Obras em andamento: valor fechado com o cliente, o que já foi recebido e as diárias pagas.
// Falta receber = valor fechado - recebimentos. Sobra = valor fechado - diárias.
// Como no resto do painel: Supabase na nuvem ou, sem as chaves, só neste navegador.

export type Diaria = {
  id: string
  obraId: string
  data: string
  trabalhador: string
  // quantidade de diárias: 1 = dia inteiro, 0.5 = meia diária
  quantidade: number
  valor: number // valor de UMA diária
  observacao: string
}
export type DiariaForm = Omit<Diaria, 'id' | 'obraId'>

// Dinheiro que entrou da obra ("recebi X")
export type Recebimento = { id: string; obraId: string; data: string; valor: number; observacao: string }
export type RecebimentoForm = Omit<Recebimento, 'id' | 'obraId'>

export type Obra = {
  id: string
  nome: string
  endereco: string
  responsavel: string
  dono: string
  valor: number
  diarias: Diaria[]
  recebimentos: Recebimento[]
}
export type ObraForm = Omit<Obra, 'id' | 'diarias' | 'recebimentos'>

const centavos = (n: number) => Math.round(n * 100) / 100
export const totalDiaria = (d: Pick<Diaria, 'quantidade' | 'valor'>) => centavos(d.quantidade * d.valor)
export const gastoObra = (o: Obra) => centavos(o.diarias.reduce((s, d) => s + totalDiaria(d), 0))
export const sobraObra = (o: Obra) => centavos(o.valor - gastoObra(o))
export const recebidoObra = (o: Obra) => centavos(o.recebimentos.reduce((s, r) => s + r.valor, 0))
export const faltaReceber = (o: Obra) => centavos(o.valor - recebidoObra(o))

type ObraSalva = Omit<Obra, 'diarias' | 'recebimentos'>
type LinhaRecebimento = { id: string; obra_id: string; data: string; valor: number | string; observacao: string }
const recebimentoDe = (l: LinhaRecebimento): Recebimento => ({ id: l.id, obraId: l.obra_id, data: l.data, valor: Number(l.valor), observacao: l.observacao })
type LinhaDiaria = { id: string; obra_id: string; data: string; trabalhador: string; quantidade: number | string; valor: number | string; observacao: string }

const diariaDe = (l: LinhaDiaria): Diaria => ({
  id: l.id,
  obraId: l.obra_id,
  data: l.data,
  trabalhador: l.trabalhador,
  quantidade: Number(l.quantidade),
  valor: Number(l.valor),
  observacao: l.observacao,
})

// ---------------- modo local ----------------
const KEY = 'brilha-painel-obras'
type Local = { obras: ObraSalva[]; diarias: Diaria[]; recebimentos: Recebimento[] }
function lerLocal(): Local {
  const vazio: Local = { obras: [], diarias: [], recebimentos: [] }
  try {
    return { ...vazio, ...JSON.parse(localStorage.getItem(KEY) ?? 'null') }
  } catch {
    return vazio
  }
}
const gravarLocal = (d: Local) => localStorage.setItem(KEY, JSON.stringify(d))

// O Supabase devolve no máximo 1000 linhas por vez. Busca todas as páginas,
// senão o saldo das obras sairia errado quando houvesse muitos lançamentos.
async function todas<L>(tabela: 'obra_diarias' | 'obra_recebimentos', colunas: string): Promise<L[]> {
  const PAGINA = 1000
  const tudo: L[] = []
  for (;;) {
    const { data, error } = await supabase!
      .from(tabela)
      .select(colunas)
      .order('id')
      .range(tudo.length, tudo.length + PAGINA - 1)
    if (error) throw new Error('Não foi possível carregar os lançamentos das obras.')
    tudo.push(...(data as L[]))
    if (data.length < PAGINA) return tudo
  }
}

export async function listarObras(): Promise<Obra[]> {
  let obras: ObraSalva[]
  let diarias: Diaria[]
  let recebimentos: Recebimento[]
  if (!supabase) {
    const d = lerLocal()
    obras = d.obras.slice().reverse()
    diarias = d.diarias
    recebimentos = d.recebimentos
  } else {
    const [o, d, r] = await Promise.all([
      supabase.from('obras').select('id, nome, endereco, responsavel, dono, valor').order('criado_em', { ascending: false }),
      todas<LinhaDiaria>('obra_diarias', 'id, obra_id, data, trabalhador, quantidade, valor, observacao'),
      todas<LinhaRecebimento>('obra_recebimentos', 'id, obra_id, data, valor, observacao'),
    ])
    if (o.error) throw new Error('Não foi possível carregar as obras.')
    obras = o.data.map((l) => ({ ...l, valor: Number(l.valor) }))
    diarias = d.map(diariaDe)
    recebimentos = r.map(recebimentoDe)
  }
  return obras.map((o) => ({
    ...o,
    diarias: diarias.filter((d) => d.obraId === o.id).sort((a, b) => b.data.localeCompare(a.data) || a.trabalhador.localeCompare(b.trabalhador, 'pt-BR')),
    recebimentos: recebimentos.filter((r) => r.obraId === o.id).sort((a, b) => b.data.localeCompare(a.data)),
  }))
}

// Cria (sem id) ou atualiza (com id). Devolve o id.
export async function salvarObra(f: ObraForm, id?: string): Promise<string> {
  const dados: ObraForm = {
    nome: f.nome.trim(),
    endereco: f.endereco.trim(),
    responsavel: f.responsavel.trim(),
    dono: f.dono.trim(),
    valor: centavos(f.valor),
  }
  if (!supabase) {
    const d = lerLocal()
    const novo = id ?? crypto.randomUUID()
    if (id) d.obras = d.obras.map((o) => (o.id === id ? { id, ...dados } : o))
    else d.obras.push({ id: novo, ...dados })
    gravarLocal(d)
    return novo
  }
  const { data, error } = id
    ? await supabase.from('obras').update(dados).eq('id', id).select('id').single()
    : await supabase.from('obras').insert(dados).select('id').single()
  if (error || !data) throw new Error('Não foi possível salvar a obra. Tente de novo.')
  return data.id
}

export async function excluirObra(id: string): Promise<void> {
  if (!supabase) {
    const d = lerLocal()
    gravarLocal({ obras: d.obras.filter((o) => o.id !== id), diarias: d.diarias.filter((x) => x.obraId !== id), recebimentos: d.recebimentos.filter((x) => x.obraId !== id) })
    return
  }
  const { error } = await supabase.from('obras').delete().eq('id', id)
  if (error) throw new Error('Não foi possível excluir a obra.')
}

export async function salvarDiaria(obraId: string, f: DiariaForm, id?: string): Promise<void> {
  const dados = {
    data: f.data,
    trabalhador: f.trabalhador.trim(),
    quantidade: f.quantidade,
    valor: centavos(f.valor),
    observacao: f.observacao.trim(),
  }
  if (!supabase) {
    const d = lerLocal()
    if (id) d.diarias = d.diarias.map((x) => (x.id === id ? { ...x, ...dados } : x))
    else d.diarias.push({ id: crypto.randomUUID(), obraId, ...dados })
    gravarLocal(d)
    return
  }
  const { error } = id
    ? await supabase.from('obra_diarias').update(dados).eq('id', id).select('id').single()
    : await supabase.from('obra_diarias').insert({ obra_id: obraId, ...dados })
  if (error) throw new Error('Não foi possível salvar a diária. Tente de novo.')
}

export async function excluirDiaria(id: string): Promise<void> {
  if (!supabase) {
    const d = lerLocal()
    gravarLocal({ ...d, diarias: d.diarias.filter((x) => x.id !== id) })
    return
  }
  const { error } = await supabase.from('obra_diarias').delete().eq('id', id)
  if (error) throw new Error('Não foi possível excluir a diária.')
}

export async function salvarRecebimento(obraId: string, f: RecebimentoForm, id?: string): Promise<void> {
  const dados = { data: f.data, valor: centavos(f.valor), observacao: f.observacao.trim() }
  if (!supabase) {
    const d = lerLocal()
    if (id) d.recebimentos = d.recebimentos.map((x) => (x.id === id ? { ...x, ...dados } : x))
    else d.recebimentos.push({ id: crypto.randomUUID(), obraId, ...dados })
    gravarLocal(d)
    return
  }
  const { error } = id
    ? await supabase.from('obra_recebimentos').update(dados).eq('id', id).select('id').single()
    : await supabase.from('obra_recebimentos').insert({ obra_id: obraId, ...dados })
  if (error) throw new Error('Não foi possível salvar o recebimento. Tente de novo.')
}

export async function excluirRecebimento(id: string): Promise<void> {
  if (!supabase) {
    const d = lerLocal()
    gravarLocal({ ...d, recebimentos: d.recebimentos.filter((x) => x.id !== id) })
    return
  }
  const { error } = await supabase.from('obra_recebimentos').delete().eq('id', id)
  if (error) throw new Error('Não foi possível excluir o recebimento.')
}
