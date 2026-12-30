import { useState, type FormEvent, type ReactNode } from 'react'
import { propsCorretor } from './corretor.ts'
import { BotaoImportar } from './Importar.tsx'
import {
  STATUS_NOME,
  opcoesStatus,
  excluirCliente,
  salvarCliente,
  type Cliente,
  type ClienteForm,
  type ResumoOrcamento,
  type Status,
} from './orcamentos.ts'

// Telas de listas do painel: Orçamentos e Clientes.

export const brl = (n: number) => n.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })
export const dataBR = (iso: string) => (iso ? iso.split('-').reverse().join('/') : '')

export const campo =
  'w-full rounded-[8px] border border-border bg-background px-3 py-2.5 text-sm text-text-primary placeholder:text-text-secondary/60 focus:border-primary focus:outline-none'
export const btnBorda = 'rounded-[8px] border border-border px-3 py-1.5 text-sm hover:border-primary hover:text-primary'

const COR_STATUS: Record<Status, string> = {
  analise: 'border-warning/50 text-warning',
  aprovado: 'border-success/50 text-success',
  concluido: 'border-technology/50 text-technology',
  recusado: 'border-error/50 text-error',
}

// "72000000" -> "72000-000"
const mascaraCep = (v: string) => {
  const d = v.replace(/\D/g, '').slice(0, 8)
  return d.length > 5 ? `${d.slice(0, 5)}-${d.slice(5)}` : d
}

const CLIENTE_VAZIO: ClienteForm = { nome: '', telefone: '', email: '', cep: '', endereco: '', observacoes: '' }

// ---------------------------------------------------------------
// Aba Orçamentos
// ---------------------------------------------------------------
export function Orcamentos(p: {
  lista: ResumoOrcamento[] | null
  busca: string
  setBusca: (v: string) => void
  filtro: Status | 'todos'
  setFiltro: (v: Status | 'todos') => void
  onNovo: () => void
  onImportar: (f: File) => void
  lendoPdf: boolean
  onAbrir: (id: string) => void
  onDuplicar: (id: string) => void
  onExcluir: (r: ResumoOrcamento) => void
  onStatus: (r: ResumoOrcamento, s: Status) => void
  onWhats: (id: string) => void
}) {
  const todos = p.lista ?? []
  const conta = (s: Status) => todos.filter((r) => r.status === s)
  const q = p.busca.trim().toLowerCase()
  const filtrada = todos.filter(
    (r) => (p.filtro === 'todos' || r.status === p.filtro) && (!q || r.cliente.toLowerCase().includes(q) || String(r.numero).includes(q)),
  )
  const soma = (s: Status) => conta(s).reduce((t, r) => t + r.total, 0)
  const somas = [
    conta('aprovado').length > 0 && { nome: 'Aprovados', valor: soma('aprovado'), cor: 'text-success' },
    conta('concluido').length > 0 && { nome: 'Concluídos', valor: soma('concluido'), cor: 'text-technology' },
  ].filter((x) => x !== false)

  const chips: { id: Status | 'todos'; nome: string; n: number }[] = [
    { id: 'todos', nome: 'Todos', n: todos.length },
    { id: 'analise', nome: 'Em análise', n: conta('analise').length },
    { id: 'aprovado', nome: 'Aprovados', n: conta('aprovado').length },
    { id: 'concluido', nome: 'Concluídos', n: conta('concluido').length },
    { id: 'recusado', nome: 'Recusados', n: conta('recusado').length },
  ]

  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold">Orçamentos</h1>
          {somas.map((s) => (
            <p key={s.nome} className="mt-1 text-sm text-text-secondary">
              {s.nome} somam <span className={s.cor}>{brl(s.valor)}</span>
            </p>
          ))}
        </div>
        <div className="flex flex-wrap gap-3">
          <button type="button" onClick={p.onNovo} className="rounded-[8px] bg-primary px-4 py-2.5 font-semibold text-background hover:bg-primary-hover">
            + Novo orçamento
          </button>
          <BotaoImportar onEscolher={p.onImportar} lendo={p.lendoPdf} />
        </div>
      </div>

      <div className="mt-5 flex flex-wrap gap-2" role="group" aria-label="Filtrar por situação">
        {chips.map((c) => (
          <button
            key={c.id}
            type="button"
            onClick={() => p.setFiltro(c.id)}
            aria-pressed={p.filtro === c.id}
            className={`rounded-full border px-3 py-1 text-sm ${p.filtro === c.id ? 'border-primary bg-primary/10 text-primary' : 'border-border text-text-secondary hover:text-text-primary'}`}
          >
            {c.nome} <span className="font-technical text-xs">{c.n}</span>
          </button>
        ))}
      </div>

      <input
        type="search"
        aria-label="Buscar orçamento"
        placeholder="Buscar por cliente ou número"
        className={`${campo} mt-4`}
        value={p.busca}
        onChange={(e) => p.setBusca(e.target.value)}
      />

      <ul className="mt-5 space-y-3">
        {p.lista === null && <li className="text-sm text-text-secondary">Carregando…</li>}
        {p.lista && filtrada.length === 0 && (
          <li className="rounded-[16px] border border-border bg-surface p-6 text-center text-sm text-text-secondary">
            {todos.length === 0 ? 'Nenhum orçamento ainda. Clique em “Novo orçamento”.' : 'Nada encontrado com esse filtro.'}
          </li>
        )}
        {filtrada.map((r) => (
          <li key={r.id} className="rounded-[16px] border border-border bg-surface p-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <p className="font-technical text-xs text-text-secondary">
                  Nº {String(r.numero).padStart(4, '0')} · {dataBR(r.data)}
                </p>
                <p className="mt-0.5 font-semibold">{r.cliente || 'Sem cliente'}</p>
              </div>
              <p className="font-heading text-lg text-primary">{brl(r.total)}</p>
            </div>
            <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
              <select
                aria-label={`Situação do orçamento ${r.numero}`}
                value={r.status}
                onChange={(e) => p.onStatus(r, e.target.value as Status)}
                className={`rounded-full border bg-background px-3 py-1 text-sm ${COR_STATUS[r.status]}`}
              >
                {opcoesStatus(r.status).map((s) => (
                  <option key={s} value={s}>
                    {STATUS_NOME[s]}
                  </option>
                ))}
              </select>
              <div className="flex flex-wrap gap-2">
                {r.status === 'aprovado' && (
                  <button
                    type="button"
                    onClick={() => p.onStatus(r, 'concluido')}
                    className="rounded-[8px] border border-technology/60 px-3 py-1.5 text-sm font-semibold text-technology hover:bg-technology/10"
                  >
                    ✓ Concluir
                  </button>
                )}
                <button type="button" onClick={() => p.onAbrir(r.id)} className={btnBorda}>
                  Editar
                </button>
                <button type="button" onClick={() => p.onWhats(r.id)} className="rounded-[8px] border border-success/50 px-3 py-1.5 text-sm text-success hover:bg-success/10">
                  WhatsApp
                </button>
                <button type="button" onClick={() => p.onDuplicar(r.id)} className={btnBorda}>
                  Duplicar
                </button>
                <button type="button" onClick={() => p.onExcluir(r)} className="rounded-[8px] border border-border px-3 py-1.5 text-sm text-text-secondary hover:border-error hover:text-error">
                  Excluir
                </button>
              </div>
            </div>
          </li>
        ))}
      </ul>
    </>
  )
}

// ---------------------------------------------------------------
// Aba Clientes
// ---------------------------------------------------------------
export function Clientes(p: {
  clientes: Cliente[]
  orcamentos: ResumoOrcamento[]
  onAbrir: (id: string) => void
  onMudou: () => Promise<void>
  onErro: (e: unknown) => void
  onNovoOrcamento: (c: Cliente) => void
}) {
  // editando: null = formulário fechado; { id: undefined } = novo cliente
  const [editando, setEditando] = useState<{ id?: string; form: ClienteForm } | null>(null)
  const [busca, setBusca] = useState('')
  const [salvando, setSalvando] = useState(false)
  const [aberto, setAberto] = useState<string | null>(null) // cliente com o histórico aberto

  const q = busca.trim().toLowerCase()
  const filtrados = p.clientes.filter((c) => !q || c.nome.toLowerCase().includes(q) || c.telefone.includes(q))

  const salvar = async (e: FormEvent) => {
    e.preventDefault()
    if (!editando || !editando.form.nome.trim()) return
    setSalvando(true)
    try {
      await salvarCliente(editando.form, editando.id)
      setEditando(null)
      await p.onMudou()
    } catch (err) {
      p.onErro(err)
    } finally {
      setSalvando(false)
    }
  }

  const excluir = async (c: Cliente) => {
    if (!confirm(`Excluir o cliente ${c.nome}? Os orçamentos dele continuam na lista.`)) return
    try {
      await excluirCliente(c.id)
      await p.onMudou()
    } catch (err) {
      p.onErro(err)
    }
  }

  const set = (k: keyof ClienteForm, v: string) => setEditando((s) => (s ? { ...s, form: { ...s.form, [k]: v } } : s))

  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-semibold">Clientes</h1>
        <button
          type="button"
          onClick={() => setEditando({ form: CLIENTE_VAZIO })}
          className="rounded-[8px] bg-primary px-4 py-2.5 font-semibold text-background hover:bg-primary-hover"
        >
          + Novo cliente
        </button>
      </div>

      {editando && (
        <form onSubmit={salvar} className="mt-5 rounded-[16px] border border-primary/40 bg-surface p-5">
          <h2 className="font-semibold">{editando.id ? 'Editar cliente' : 'Novo cliente'}</h2>
          <div className="mt-4 grid gap-4 sm:grid-cols-2">
            <Rotulo label="Nome" obrigatorio className="sm:col-span-2">
              <input required autoFocus className={campo} value={editando.form.nome} onChange={(e) => set('nome', e.target.value)} />
            </Rotulo>
            <Rotulo label="Telefone / WhatsApp">
              <input type="tel" className={campo} placeholder="(61) 99999-9999" value={editando.form.telefone} onChange={(e) => set('telefone', e.target.value)} />
            </Rotulo>
            <Rotulo label="E-mail">
              <input type="email" className={campo} value={editando.form.email} onChange={(e) => set('email', e.target.value)} />
            </Rotulo>
            <Rotulo label="CEP">
              <input inputMode="numeric" className={campo} placeholder="00000-000" value={editando.form.cep} onChange={(e) => set('cep', mascaraCep(e.target.value))} />
            </Rotulo>
            <Rotulo label="Endereço">
              <input className={campo} placeholder="Rua, número, bairro, cidade" value={editando.form.endereco} onChange={(e) => set('endereco', e.target.value)} />
            </Rotulo>
            <Rotulo label="Observações" className="sm:col-span-2">
              <textarea rows={2} className={campo} {...propsCorretor(editando.form.observacoes, (v) => set('observacoes', v))} />
            </Rotulo>
          </div>
          <div className="mt-4 flex gap-3">
            <button type="submit" disabled={salvando} className="rounded-[8px] bg-primary px-4 py-2.5 font-semibold text-background hover:bg-primary-hover disabled:opacity-50">
              {salvando ? 'Salvando…' : 'Salvar cliente'}
            </button>
            <button type="button" onClick={() => setEditando(null)} className={`${btnBorda} px-4`}>
              Cancelar
            </button>
          </div>
        </form>
      )}

      <input
        type="search"
        aria-label="Buscar cliente"
        placeholder="Buscar por nome ou telefone"
        className={`${campo} mt-5`}
        value={busca}
        onChange={(e) => setBusca(e.target.value)}
      />

      <ul className="mt-5 space-y-3">
        {filtrados.length === 0 && (
          <li className="rounded-[16px] border border-border bg-surface p-6 text-center text-sm text-text-secondary">
            {p.clientes.length === 0 ? 'Nenhum cliente cadastrado ainda.' : 'Nada encontrado para essa busca.'}
          </li>
        )}
        {filtrados.map((c) => (
          <li key={c.id} className="rounded-[16px] border border-border bg-surface p-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="min-w-0">
              <p className="font-semibold">{c.nome}</p>
              <p className="mt-0.5 text-sm text-text-secondary">{[c.telefone, c.email].filter(Boolean).join(' · ') || 'Sem contato'}</p>
              {(c.endereco || c.cep) && (
                <p className="text-sm text-text-secondary">{[c.endereco, c.cep && `CEP ${c.cep}`].filter(Boolean).join(' — ')}</p>
              )}
            </div>
            <div className="flex flex-wrap gap-2">
              <button type="button" onClick={() => p.onNovoOrcamento(c)} className={btnBorda}>
                Novo orçamento
              </button>
              <button
                type="button"
                onClick={() =>
                  setEditando({
                    id: c.id,
                    form: { nome: c.nome, telefone: c.telefone, email: c.email, cep: c.cep, endereco: c.endereco, observacoes: c.observacoes },
                  })
                }
                className={btnBorda}
              >
                Editar
              </button>
              <button type="button" onClick={() => excluir(c)} className="rounded-[8px] border border-border px-3 py-1.5 text-sm text-text-secondary hover:border-error hover:text-error">
                Excluir
              </button>
            </div>
            </div>
            {(() => {
              const dele = p.orcamentos.filter((r) => r.clienteId === c.id)
              const aprovado = dele.filter((r) => r.status === 'aprovado' || r.status === 'concluido').reduce((s, r) => s + r.total, 0)
              return (
                <div className="mt-3 border-t border-border pt-3">
                  <button
                    type="button"
                    onClick={() => setAberto((a) => (a === c.id ? null : c.id))}
                    aria-expanded={aberto === c.id}
                    disabled={dele.length === 0}
                    className="flex w-full items-center justify-between gap-3 text-left text-sm text-text-secondary enabled:hover:text-primary disabled:cursor-default"
                  >
                    <span>
                      {dele.length === 0 ? 'Nenhum orçamento ligado a este cliente' : `Histórico: ${dele.length} orçamento${dele.length > 1 ? 's' : ''}`}
                      {aprovado > 0 && <span className="text-success"> · {brl(aprovado)} aprovados</span>}
                    </span>
                    {dele.length > 0 && <span aria-hidden="true">{aberto === c.id ? '▴' : '▾'}</span>}
                  </button>
                  {aberto === c.id && (
                    <ul className="mt-3 space-y-2">
                      {dele.map((r) => (
                        <li key={r.id}>
                          <button
                            type="button"
                            onClick={() => p.onAbrir(r.id)}
                            className="flex w-full flex-wrap items-center justify-between gap-2 rounded-[8px] border border-border px-3 py-2 text-left text-sm hover:border-primary"
                          >
                            <span className="font-technical text-xs text-text-secondary">
                              Nº {String(r.numero).padStart(4, '0')} · {dataBR(r.data)}
                            </span>
                            <span className="flex items-center gap-3">
                              <span className={`rounded-full border px-2 py-0.5 text-xs ${COR_STATUS[r.status]}`}>{STATUS_NOME[r.status]}</span>
                              <span>{brl(r.total)}</span>
                            </span>
                          </button>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              )
            })()}
          </li>
        ))}
      </ul>
    </>
  )
}

export function Rotulo({ label, children, className = '', obrigatorio = false }: { label: string; children: ReactNode; className?: string; obrigatorio?: boolean }) {
  return (
    <label className={`block ${className}`}>
      <span className="mb-1.5 block font-technical text-[11px] uppercase tracking-wider text-text-secondary">
        {label}
        {obrigatorio && <span className="ml-0.5 text-error" aria-hidden="true">*</span>}
      </span>
      {children}
    </label>
  )
}
