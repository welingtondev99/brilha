import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react'
import {
  CNPJ_PROVISORIO,
  STATUS_NOME,
  baseItens,
  calcularTotal,
  novoItem,
  subtotalItens,
  valorItem,
  type Cliente,
  type ClienteForm,
  type Empresa,
  type Evento,
  type Item,
  type Orcamento,
  type Status,
} from './orcamentos.ts'
import { baixarPdf, prepararEnvioWhats } from './pdf.ts'
import { AcoesConta, AvisoEnvio, useEnvioWhats } from './Conta.tsx'

// Editor de orçamento + geração do PDF.
// Quem decide onde os dados ficam (nuvem ou local) é o AdminApp; aqui só há o formulário.

const UNIDADES = ['un', 'm', 'pt', 'h', 'vb', '%']
const UNIDADES_NOME: Record<string, string> = {
  un: 'Unidade',
  m: 'Metro',
  pt: 'Ponto',
  h: 'Hora',
  vb: 'Verba',
  '%': '%',
}

const brl = (n: number) => n.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })
const pad = (n: number) => String(n).padStart(4, '0')

const campo =
  'w-full rounded-[8px] border border-border bg-background px-3 py-2.5 text-sm text-text-primary placeholder:text-text-secondary/60 focus:border-primary focus:outline-none'

function Campo({ label, children, className = '', obrigatorio = false }: { label: string; children: ReactNode; className?: string; obrigatorio?: boolean }) {
  return (
    <label className={`block min-w-0 ${className}`}>
      <span className="mb-1.5 block font-technical text-[11px] uppercase tracking-wider text-text-secondary">
        {label}
        {obrigatorio && <span className="ml-0.5 text-error" aria-hidden="true">*</span>}
      </span>
      {children}
    </label>
  )
}

type EditorProps = {
  inicial: Orcamento
  // true quando abriu um orçamento já salvo (edição)
  existente?: boolean
  empresa: Empresa
  onEmpresa: (e: Empresa) => void
  // Com Supabase: salva na nuvem. Sem Supabase: não existe (modo local).
  // Devolve o número final (pode mudar se outro aparelho usou o mesmo número ao mesmo tempo)
  onSalvar?: (o: Orcamento) => Promise<number | void>
  // Cadastro de clientes (só existe com Supabase)
  clientes?: Cliente[]
  onCadastrarCliente?: (c: ClienteForm) => Promise<Cliente>
  // Histórico de situação (só para orçamento já salvo, com Supabase)
  carregarHistorico?: () => Promise<Evento[]>
  onVoltar?: () => void
  onSair?: () => void
  onBaixou?: (o: Orcamento) => void
}

export default function Editor({ inicial, existente = false, empresa, onEmpresa, onSalvar, clientes, onCadastrarCliente, carregarHistorico, onVoltar, onSair, onBaixou }: EditorProps) {
  const [editEmpresa, setEditEmpresa] = useState(false)
  const [historico, setHistorico] = useState<Evento[]>([])
  const recarregarHistorico = useCallback(() => {
    carregarHistorico?.()
      .then(setHistorico)
      .catch(() => {})
  }, [carregarHistorico])
  useEffect(recarregarHistorico, [recarregarHistorico])
  const [o, setO] = useState<Orcamento>(inicial)
  const [jaSalvo, setJaSalvo] = useState(existente)
  const [gerando, setGerando] = useState(false)
  const [salvando, setSalvando] = useState(false)
  const [aviso, setAviso] = useState<{ ok: boolean; texto: string } | null>(null)
  // resposta do "Cadastrar este cliente", mostrada logo abaixo do campo
  const [avisoCliente, setAvisoCliente] = useState<{ ok: boolean; texto: string } | null>(null)

  const subtotal = useMemo(() => subtotalItens(o.itens), [o.itens])
  const total = calcularTotal(o)
  const base = baseItens(o.itens)
  const envio = useEnvioWhats()

  const set = <K extends keyof Orcamento>(k: K, v: Orcamento[K]) => setO((p) => ({ ...p, [k]: v }))
  const setItem = (id: number, patch: Partial<Item>) =>
    setO((p) => ({ ...p, itens: p.itens.map((i) => (i.id === id ? { ...i, ...patch } : i)) }))

  // Devolve o orçamento como ficou salvo (com o número final), ou null se não salvou.
  const salvar = async (): Promise<Orcamento | null> => {
    if (!onSalvar) return o
    setSalvando(true)
    setAviso(null)
    try {
      const n = await onSalvar(o)
      const salvo = typeof n === 'number' ? { ...o, numero: n } : o
      setO(salvo)
      setJaSalvo(true)
      setAviso({ ok: true, texto: `Orçamento nº ${pad(salvo.numero)} salvo.` })
      recarregarHistorico()
      return salvo
    } catch (e) {
      setAviso({ ok: false, texto: e instanceof Error ? e.message : 'Não foi possível salvar.' })
      return null
    } finally {
      setSalvando(false)
    }
  }

  // Baixar ou enviar o PDF sempre salva antes, para nenhum orçamento enviado ficar fora da lista.
  const avisoSalvo = (salvo: Orcamento | null, acao: string) =>
    setAviso(
      salvo
        ? { ok: true, texto: onSalvar ? `Orçamento nº ${pad(salvo.numero)} salvo. ${acao}` : acao }
        : { ok: false, texto: `${acao} Mas o orçamento NÃO foi salvo: toque em "Salvar" para tentar de novo.` },
    )

  const baixar = async () => {
    setGerando(true)
    try {
      const salvo = await salvar()
      await baixarPdf(salvo ?? o, empresa)
      avisoSalvo(salvo, 'PDF baixado.')
      onBaixou?.(salvo ?? o)
    } finally {
      setGerando(false)
    }
  }

  const whats = async () => {
    setGerando(true)
    try {
      const salvo = await salvar()
      avisoSalvo(salvo, 'PDF gerado para o WhatsApp.')
      await envio.enviar(() => prepararEnvioWhats(salvo ?? o, empresa))
    } finally {
      setGerando(false)
    }
  }

  // Escolher um cliente cadastrado copia os dados dele para o orçamento
  const escolherCliente = (id: string) => {
    const c = clientes?.find((x) => x.id === id)
    if (!c) {
      set('clienteId', null)
      return
    }
    setO((p) => ({
      ...p,
      clienteId: c.id,
      cliente: c.nome,
      contato: [c.telefone, c.email].filter(Boolean).join(' · '),
      local: [c.endereco, c.cep && `CEP ${c.cep}`].filter(Boolean).join(' — '),
    }))
  }

  // Cadastra como cliente o que foi digitado à mão no orçamento
  const cadastrarEste = async () => {
    if (!onCadastrarCliente || !o.cliente.trim()) return
    setAvisoCliente(null)
    try {
      const c = await onCadastrarCliente({ nome: o.cliente, telefone: o.contato, email: '', cep: '', endereco: o.local, observacoes: '' })
      set('clienteId', c.id)
      setAvisoCliente({ ok: true, texto: `${c.nome} foi cadastrado em Clientes e ligado a este orçamento.` })
    } catch (e) {
      setAvisoCliente({ ok: false, texto: e instanceof Error ? e.message : 'Não foi possível cadastrar.' })
    }
  }

  const novoLocal = () => {
    if (!confirm('Começar um novo orçamento? Os campos atuais serão limpos.')) return
    setO({ ...inicial, clienteId: null, status: 'analise', numero: o.numero + 1, itens: [novoItem()], cliente: '', contato: '', local: '', desconto: 0, prazo: '', pagamento: '', observacoes: '' })
    setAviso(null)
  }

  // O que falta para liberar o PDF (mostrado perto dos botões)
  const temItem = o.itens.some((i) => i.descricao.trim() && valorItem(i, o.itens) > 0)
  const falta = [
    !o.cliente.trim() && 'nome do cliente',
    !temItem && !o.itens.some((i) => i.descricao.trim()) && 'descrição de um item',
    !temItem && 'valor de um item',
  ].filter(Boolean) as string[]
  const pronto = falta.length === 0

  return (
    <div className="min-h-screen bg-background text-text-primary">
      <header className="sticky top-0 z-20 border-b border-border bg-background/95 backdrop-blur">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-3 px-4 py-3 sm:px-5">
          {onVoltar ? (
            <button type="button" onClick={onVoltar} className="inline-flex min-h-11 items-center gap-2 rounded-[8px] border border-border px-3 text-sm font-medium hover:border-primary hover:text-primary">
              <span aria-hidden="true">←</span> Orçamentos
            </button>
          ) : (
            <img src={`${import.meta.env.BASE_URL}logo-256.webp`} alt="Brilha" className="h-9 w-auto" />
          )}
          <span className="hidden font-technical text-xs uppercase tracking-widest text-text-secondary sm:inline">{jaSalvo ? `Editando · Nº ${pad(o.numero)}` : 'Novo orçamento'}</span>
          <AcoesConta onSair={onSair} />
        </div>
      </header>

      <main className="mx-auto grid max-w-6xl gap-8 px-5 py-8 lg:grid-cols-[1fr_340px]">
        <div className="space-y-8">
          <section className="rounded-[16px] border border-border bg-surface p-5">
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-semibold">Dados da empresa</h2>
              <button type="button" onClick={() => setEditEmpresa((v) => !v)} className="text-sm text-primary hover:underline">
                {editEmpresa ? 'Fechar' : 'Editar'}
              </button>
            </div>
            {!editEmpresa ? (
              <p className="mt-2 text-sm text-text-secondary">
                {empresa.nome} · CNPJ {empresa.cnpj} · {empresa.telefone}
              </p>
            ) : (
              <div className="mt-4 grid gap-4 sm:grid-cols-2">
                {(
                  [
                    ['nome', 'Razão / nome'],
                    ['cnpj', 'CNPJ'],
                    ['telefone', 'Telefone'],
                    ['email', 'E-mail'],
                    ['instagram', 'Instagram'],
                    ['cidade', 'Região de atendimento'],
                  ] as [keyof Empresa, string][]
                ).map(([k, l]) => (
                  <Campo key={k} label={l}>
                    <input className={campo} value={empresa[k]} onChange={(e) => onEmpresa({ ...empresa, [k]: e.target.value })} />
                  </Campo>
                ))}
              </div>
            )}
            {empresa.cnpj === CNPJ_PROVISORIO && (
              <p className="mt-3 text-xs text-warning">O CNPJ ainda é o provisório (zeros). Atualize antes de enviar orçamentos reais.</p>
            )}
          </section>

          <section className="rounded-[16px] border border-border bg-surface p-5">
            <h2 className="text-lg font-semibold">{jaSalvo ? `Editando orçamento nº ${pad(o.numero)}` : 'Novo orçamento'}</h2>
            {jaSalvo && <p className="mt-1 text-xs text-text-secondary">Altere o que precisar e toque em Salvar. O número continua o mesmo.</p>}
            <div className="mt-4 grid gap-4 sm:grid-cols-3">
              <Campo label="Número (automático)">
                <output className={`${campo} block cursor-default font-technical text-text-secondary`} aria-live="polite">
                  {pad(o.numero)}
                </output>
              </Campo>
              <Campo label="Data">
                <input type="date" className={campo} value={o.data} onChange={(e) => set('data', e.target.value)} />
              </Campo>
              <Campo label="Validade (dias)">
                <input type="number" min={1} className={campo} value={o.validadeDias} onChange={(e) => set('validadeDias', Number(e.target.value) || 1)} />
              </Campo>
              {clientes && clientes.length > 0 && (
                <Campo label="Cliente cadastrado" className="sm:col-span-3">
                  <select className={campo} value={o.clienteId ?? ''} onChange={(e) => escolherCliente(e.target.value)}>
                    <option value="">— digitar manualmente —</option>
                    {clientes.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.nome}
                      </option>
                    ))}
                  </select>
                </Campo>
              )}
              <Campo label="Cliente" obrigatorio className="sm:col-span-3">
                <input
                  className={campo}
                  placeholder="Nome do cliente ou empresa"
                  value={o.cliente}
                  onChange={(e) => {
                    setAvisoCliente(null)
                    setO((p) => ({ ...p, cliente: e.target.value, clienteId: null }))
                  }}
                />
                {onCadastrarCliente && !o.clienteId && o.cliente.trim() && (
                  <button
                    type="button"
                    onClick={cadastrarEste}
                    className="mt-2 min-h-10 rounded-[8px] border border-primary/50 px-3 text-sm text-primary hover:bg-primary/10"
                  >
                    + Cadastrar este cliente em Clientes
                  </button>
                )}
                {avisoCliente && (
                  <span role="status" className={`mt-2 block text-sm ${avisoCliente.ok ? 'text-success' : 'text-error'}`}>
                    {avisoCliente.ok ? '✓ ' : ''}
                    {avisoCliente.texto}
                  </span>
                )}
              </Campo>
              <Campo label="Contato" className="sm:col-span-1">
                <input className={campo} placeholder="Telefone / e-mail" value={o.contato} onChange={(e) => set('contato', e.target.value)} />
              </Campo>
              <Campo label="Local da obra" className="sm:col-span-2">
                <input className={campo} placeholder="Endereço do serviço" value={o.local} onChange={(e) => set('local', e.target.value)} />
              </Campo>
            </div>
          </section>

          <section className="rounded-[16px] border border-border bg-surface p-5">
            <h2 className="text-lg font-semibold">
              Itens<span className="ml-0.5 text-error" aria-hidden="true">*</span>
            </h2>
            <p className="mt-1 text-xs text-text-secondary">Pelo menos um item com descrição e valor.</p>
            <div className="mt-4 space-y-4">
              {o.itens.map((i, n) => (
                <div key={i.id} className="grid grid-cols-2 gap-3 rounded-[8px] border border-border p-3 sm:grid-cols-[1fr_80px_110px_120px_auto]">
                  <input
                    aria-label={`Descrição do item ${n + 1}`}
                    className={`${campo} col-span-2 sm:col-span-1`}
                    placeholder={`Item ${n + 1} — descrição do serviço *`}
                    value={i.descricao}
                    onChange={(e) => setItem(i.id, { descricao: e.target.value })}
                  />
                  <input
                    aria-label={i.un === '%' ? 'Porcentagem sobre os demais itens' : 'Quantidade'}
                    type="number"
                    min={0}
                    step="any"
                    className={campo}
                    value={i.qtd}
                    onChange={(e) => setItem(i.id, { qtd: Number(e.target.value) || 0 })}
                  />
                  <select aria-label="Unidade" className={campo} value={i.un} onChange={(e) => setItem(i.id, { un: e.target.value })}>
                    {UNIDADES.map((u) => (
                      <option key={u} value={u}>
                        {UNIDADES_NOME[u]}
                      </option>
                    ))}
                  </select>
                  {i.un === '%' ? (
                    <p className="flex min-h-11 flex-col justify-center rounded-[8px] border border-dashed border-border px-3 text-xs leading-tight text-text-secondary" aria-live="polite">
                      <span>de {brl(base)}</span>
                      <span className="text-sm text-text-primary">= {brl(valorItem(i, o.itens))}</span>
                    </p>
                  ) : (
                    <input
                      aria-label="Valor unitário em reais"
                      type="number"
                      min={0}
                      step="0.01"
                      className={campo}
                      placeholder="Valor unit. (R$) *"
                      value={i.valor || ''}
                      onChange={(e) => setItem(i.id, { valor: Number(e.target.value) || 0 })}
                    />
                  )}
                  <button
                    type="button"
                    aria-label={`Remover item ${n + 1}`}
                    disabled={o.itens.length === 1}
                    onClick={() => setO((p) => ({ ...p, itens: p.itens.filter((x) => x.id !== i.id) }))}
                    className="min-h-11 rounded-[8px] border border-border px-3 text-sm text-text-secondary hover:border-error hover:text-error disabled:opacity-30"
                  >
                    <span className="sm:hidden">Remover</span>
                    <span className="hidden sm:inline" aria-hidden="true">✕</span>
                  </button>
                </div>
              ))}
            </div>
            <button
              type="button"
              onClick={() => setO((p) => ({ ...p, itens: [...p.itens, novoItem()] }))}
              className="mt-4 rounded-[8px] border border-border px-4 py-2 text-sm hover:border-primary hover:text-primary"
            >
              + Adicionar item
            </button>
            {o.itens.some((i) => i.un === '%') && (
              <p className="mt-3 text-xs text-text-secondary">Itens em % são calculados sobre a soma dos outros itens (ex.: 10% de taxa de mobilização).</p>
            )}
          </section>

          <section className="rounded-[16px] border border-border bg-surface p-5">
            <h2 className="text-lg font-semibold">Condições</h2>
            <div className="mt-4 grid gap-4 sm:grid-cols-2">
              <Campo label="Desconto (R$)">
                <input type="number" min={0} step="0.01" className={campo} value={o.desconto || ''} onChange={(e) => set('desconto', Number(e.target.value) || 0)} />
              </Campo>
              <Campo label="Prazo de execução">
                <input className={campo} placeholder="Ex.: 5 dias úteis" value={o.prazo} onChange={(e) => set('prazo', e.target.value)} />
              </Campo>
              <Campo label="Condições de pagamento" className="sm:col-span-2">
                <textarea rows={2} className={campo} placeholder="Ex.: 50% na aprovação e 50% na entrega" value={o.pagamento} onChange={(e) => set('pagamento', e.target.value)} />
              </Campo>
              <Campo label="Observações" className="sm:col-span-2">
                <textarea rows={3} className={campo} placeholder="Materiais, garantia, exclusões… (aparece no PDF)" value={o.observacoes} onChange={(e) => set('observacoes', e.target.value)} />
              </Campo>
            </div>
          </section>
        </div>

        <aside className="lg:sticky lg:top-6 lg:self-start">
          <div className="rounded-[16px] border border-border bg-surface p-5">
            <p className="font-technical text-[11px] uppercase tracking-wider text-text-secondary">Resumo · Nº {pad(o.numero)}</p>
            <dl className="mt-4 space-y-2 text-sm">
              <div className="flex justify-between">
                <dt className="text-text-secondary">Itens</dt>
                <dd>{o.itens.filter((i) => i.descricao.trim()).length}</dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-text-secondary">Subtotal</dt>
                <dd>{brl(subtotal)}</dd>
              </div>
              {o.desconto > 0 && (
                <div className="flex justify-between">
                  <dt className="text-text-secondary">Desconto</dt>
                  <dd>- {brl(o.desconto)}</dd>
                </div>
              )}
            </dl>
            <div className="mt-4 border-t border-border pt-4">
              <p className="text-xs text-text-secondary">Total</p>
              <p className="font-heading text-3xl font-semibold text-primary">{brl(total)}</p>
            </div>
            <button
              type="button"
              onClick={baixar}
              disabled={!pronto || gerando}
              className="mt-5 w-full rounded-[8px] bg-primary px-4 py-3 font-semibold text-background hover:bg-primary-hover disabled:cursor-not-allowed disabled:opacity-40"
            >
              {gerando ? 'Gerando…' : 'Baixar PDF'}
            </button>
            <button
              type="button"
              onClick={whats}
              disabled={!pronto || gerando}
              className="mt-3 flex w-full items-center justify-center gap-2 rounded-[8px] border border-success/60 px-4 py-3 font-semibold text-success hover:bg-success/10 disabled:cursor-not-allowed disabled:opacity-40"
            >
              Enviar PDF no WhatsApp
            </button>
            {aviso && (
              <p role="status" className={`mt-3 rounded-[8px] border px-3 py-2 text-sm ${aviso.ok ? 'border-success/40 text-success' : 'border-error/40 text-error'}`}>
                {aviso.ok ? '✓ ' : ''}
                {aviso.texto}
              </p>
            )}
            <AvisoEnvio envio={envio} />
            {!pronto && (
              <p className="mt-3 rounded-[8px] border border-warning/40 px-3 py-2 text-sm text-warning">
                Para liberar o PDF, falta: {falta.join(', ')}.
              </p>
            )}
            {onSalvar && (
              <label className="mt-5 block">
                <span className="mb-1.5 block font-technical text-[11px] uppercase tracking-wider text-text-secondary">Situação</span>
                <select className={campo} value={o.status} onChange={(e) => set('status', e.target.value as Status)}>
                  {(Object.keys(STATUS_NOME) as Status[]).map((s) => (
                    <option key={s} value={s}>
                      {STATUS_NOME[s]}
                    </option>
                  ))}
                </select>
                <span className="mt-1 block text-xs text-text-secondary">A mudança vale depois de salvar.</span>
              </label>
            )}
            {onSalvar && (
              <button
                type="button"
                onClick={salvar}
                disabled={!o.cliente.trim() || salvando}
                className="mt-3 w-full rounded-[8px] border border-primary px-4 py-2.5 text-sm text-primary hover:bg-primary/10 disabled:cursor-not-allowed disabled:opacity-40"
              >
                {salvando ? 'Salvando…' : jaSalvo ? 'Salvar alterações' : 'Salvar'}
              </button>
            )}
            <button
              type="button"
              onClick={onVoltar ?? novoLocal}
              className="mt-3 w-full rounded-[8px] border border-border px-4 py-2.5 text-sm hover:border-primary hover:text-primary"
            >
              {onVoltar ? '← Voltar à lista' : 'Novo orçamento'}
            </button>
            {historico.length > 0 && (
              <div className="mt-5 border-t border-border pt-4">
                <p className="font-technical text-[11px] uppercase tracking-wider text-text-secondary">Histórico</p>
                <ol className="mt-3 space-y-2 text-sm">
                  {historico.map((h) => (
                    <li key={h.id} className="flex justify-between gap-3">
                      <span className={h.status === 'aprovado' ? 'text-success' : h.status === 'recusado' ? 'text-error' : 'text-text-primary'}>
                        {STATUS_NOME[h.status]}
                      </span>
                      <span className="text-text-secondary">
                        {new Date(h.em).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' })}
                      </span>
                    </li>
                  ))}
                </ol>
              </div>
            )}
          </div>
        </aside>
      </main>
    </div>
  )
}
