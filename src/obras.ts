import { supabase } from './supabase.ts'

// Obras em andamento: valor fechado com o cliente, o que já foi recebido, as diárias e o material.
// Falta receber = valor fechado - recebimentos. Sobra = valor fechado - diárias - material.
// A previsão é só para comparar com o gasto real: não entra na sobra.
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

// Recebimento ("recebi X") ou material comprado. No material, "observacao" diz o que foi comprado.
export type Lancamento = { id: string; obraId: string; data: string; valor: number; observacao: string }
export type LancamentoForm = Omit<Lancamento, 'id' | 'obraId'>
export type TipoLancamento = 'recebimentos' | 'materiais'

export type Obra = {
  id: string
  nome: string
  endereco: string
  responsavel: string
  dono: string
  valor: number
  previstoDiarias: number
  previstoMaterial: number
  diarias: Diaria[]
  recebimentos: Lancamento[]
  materiais: Lancamento[]
}
export type Previsao = Pick<Obra, 'previstoDiarias' | 'previstoMaterial'>
export type ObraForm = Omit<Obra, 'id' | 'diarias' | TipoLancamento | keyof Previsao>

const centavos = (n: number) => Math.round(n * 100) / 100
export const totalDiaria = (d: Pick<Diaria, 'quantidade' | 'valor'>) => centavos(d.quantidade * d.valor)
const soma = (l: Lancamento[]) => centavos(l.reduce((s, r) => s + r.valor, 0))
export const gastoDiarias = (o: Obra) => centavos(o.diarias.reduce((s, d) => s + totalDiaria(d), 0))
export const gastoMaterial = (o: Obra) => soma(o.materiais)
export const gastoObra = (o: Obra) => centavos(gastoDiarias(o) + gastoMaterial(o))
export const sobraObra = (o: Obra) => centavos(o.valor - gastoObra(o))
export const previstoObra = (o: Previsao) => centavos(o.previstoDiarias + o.previstoMaterial)
export const recebidoObra = (o: Obra) => soma(o.recebimentos)
export const faltaReceber = (o: Obra) => centavos(o.valor - recebidoObra(o))

type ObraSalva = Omit<Obra, 'diarias' | TipoLancamento>
type LinhaLancamento = { id: string; obra_id: string; data: string; valor: number | string; observacao: string }
const lancamentoDe = (l: LinhaLancamento): Lancamento => ({ id: l.id, obraId: l.obra_id, data: l.data, valor: Number(l.valor), observacao: l.observacao })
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
type Local = { obras: ObraSalva[]; diarias: Diaria[]; recebimentos: Lancamento[]; materiais: Lancamento[] }
function lerLocal(): Local {
  const vazio: Local = { obras: [], diarias: [], recebimentos: [], materiais: [] }
  try {
    return { ...vazio, ...JSON.parse(localStorage.getItem(KEY) ?? 'null') }
  } catch {
    return vazio
  }
}
const gravarLocal = (d: Local) => localStorage.setItem(KEY, JSON.stringify(d))

// O Supabase devolve no máximo 1000 linhas por vez. Busca todas as páginas,
// senão o saldo das obras sairia errado quando houvesse muitos lançamentos.
async function todas<L>(tabela: 'obra_diarias' | 'obra_recebimentos' | 'obra_materiais', colunas: string): Promise<L[]> {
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
  let recebimentos: Lancamento[]
  let materiais: Lancamento[]
  if (!supabase) {
    const d = lerLocal()
    // obras salvas antes da previsão existir não têm esses campos
    obras = d.obras.map((o) => ({ ...o, previstoDiarias: o.previstoDiarias ?? 0, previstoMaterial: o.previstoMaterial ?? 0 })).reverse()
    diarias = d.diarias
    recebimentos = d.recebimentos
    materiais = d.materiais
  } else {
    const [o, d, r, m] = await Promise.all([
      supabase.from('obras').select('id, nome, endereco, responsavel, dono, valor, previsto_diarias, previsto_material').order('criado_em', { ascending: false }),
      todas<LinhaDiaria>('obra_diarias', 'id, obra_id, data, trabalhador, quantidade, valor, observacao'),
      todas<LinhaLancamento>('obra_recebimentos', 'id, obra_id, data, valor, observacao'),
      todas<LinhaLancamento>('obra_materiais', 'id, obra_id, data, valor, observacao'),
    ])
    if (o.error) throw new Error('Não foi possível carregar as obras.')
    obras = o.data.map(({ previsto_diarias, previsto_material, ...l }) => ({
      ...l,
      valor: Number(l.valor),
      previstoDiarias: Number(previsto_diarias),
      previstoMaterial: Number(previsto_material),
    }))
    diarias = d.map(diariaDe)
    recebimentos = r.map(lancamentoDe)
    materiais = m.map(lancamentoDe)
  }
  const daObra = (l: Lancamento[], id: string) => l.filter((r) => r.obraId === id).sort((a, b) => b.data.localeCompare(a.data))
  return obras.map((o) => ({
    ...o,
    diarias: diarias.filter((d) => d.obraId === o.id).sort((a, b) => b.data.localeCompare(a.data) || a.trabalhador.localeCompare(b.trabalhador, 'pt-BR')),
    recebimentos: daObra(recebimentos, o.id),
    materiais: daObra(materiais, o.id),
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
    if (id) d.obras = d.obras.map((o) => (o.id === id ? { ...o, ...dados } : o))
    else d.obras.push({ id: novo, ...dados, previstoDiarias: 0, previstoMaterial: 0 })
    gravarLocal(d)
    return novo
  }
  const { data, error } = id
    ? await supabase.from('obras').update(dados).eq('id', id).select('id').single()
    : await supabase.from('obras').insert(dados).select('id').single()
  if (error || !data) throw new Error('Não foi possível salvar a obra. Tente de novo.')
  return data.id
}

export async function salvarPrevisao(id: string, p: Previsao): Promise<void> {
  const previstoDiarias = centavos(p.previstoDiarias)
  const previstoMaterial = centavos(p.previstoMaterial)
  if (!supabase) {
    const d = lerLocal()
    d.obras = d.obras.map((o) => (o.id === id ? { ...o, previstoDiarias, previstoMaterial } : o))
    gravarLocal(d)
    return
  }
  const { error } = await supabase.from('obras').update({ previsto_diarias: previstoDiarias, previsto_material: previstoMaterial }).eq('id', id).select('id').single()
  if (error) throw new Error('Não foi possível salvar a previsão. Tente de novo.')
}

export async function excluirObra(id: string): Promise<void> {
  if (!supabase) {
    const d = lerLocal()
    gravarLocal({ obras: d.obras.filter((o) => o.id !== id), diarias: d.diarias.filter((x) => x.obraId !== id), recebimentos: d.recebimentos.filter((x) => x.obraId !== id), materiais: d.materiais.filter((x) => x.obraId !== id) })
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

const TABELA = { recebimentos: 'obra_recebimentos', materiais: 'obra_materiais' } as const

export async function salvarLancamento(tipo: TipoLancamento, obraId: string, f: LancamentoForm, id?: string): Promise<void> {
  const dados = { data: f.data, valor: centavos(f.valor), observacao: f.observacao.trim() }
  if (!supabase) {
    const d = lerLocal()
    if (id) d[tipo] = d[tipo].map((x) => (x.id === id ? { ...x, ...dados } : x))
    else d[tipo].push({ id: crypto.randomUUID(), obraId, ...dados })
    gravarLocal(d)
    return
  }
  const { error } = id
    ? await supabase.from(TABELA[tipo]).update(dados).eq('id', id).select('id').single()
    : await supabase.from(TABELA[tipo]).insert({ obra_id: obraId, ...dados })
  if (error) throw new Error('Não foi possível salvar o lançamento. Tente de novo.')
}

export async function excluirLancamento(tipo: TipoLancamento, id: string): Promise<void> {
  if (!supabase) {
    const d = lerLocal()
    gravarLocal({ ...d, [tipo]: d[tipo].filter((x) => x.id !== id) })
    return
  }
  const { error } = await supabase.from(TABELA[tipo]).delete().eq('id', id)
  if (error) throw new Error('Não foi possível excluir o lançamento.')
}
