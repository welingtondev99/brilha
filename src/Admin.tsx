import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react'
import { jsPDF } from 'jspdf'
import autoTable from 'jspdf-autotable'
import {
  EMPRESA_PADRAO,
  STATUS_NOME,
  novoItem,
  type Cliente,
  type ClienteForm,
  type Empresa,
  type Evento,
  type Item,
  type Orcamento,
  type Status,
} from './orcamentos.ts'

// Editor de orçamento + geração do PDF.
// Quem decide onde os dados ficam (nuvem ou local) é o AdminApp; aqui só há o formulário.

const UNIDADES = ['un', 'm', 'pt', 'h', 'vb']
const UNIDADES_NOME: Record<string, string> = {
  un: 'un — unidade',
  m: 'm — metro',
  pt: 'pt — ponto',
  h: 'h — hora',
  vb: 'vb — verba',
}

const brl = (n: number) => n.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })
const dataBR = (iso: string) => (iso ? iso.split('-').reverse().join('/') : '')
const pad = (n: number) => String(n).padStart(4, '0')

// Converte o logo em PNG (com fundo transparente) para colocar no PDF.
async function carregarLogo(): Promise<{ dataUrl: string; w: number; h: number } | null> {
  try {
    const img = new Image()
    img.src = `${import.meta.env.BASE_URL}logo.webp`
    await img.decode()
    const c = document.createElement('canvas')
    c.width = img.naturalWidth
    c.height = img.naturalHeight
    c.getContext('2d')!.drawImage(img, 0, 0)
    return { dataUrl: c.toDataURL('image/png'), w: c.width, h: c.height }
  } catch {
    return null
  }
}

async function gerarPdf(o: Orcamento, e: Empresa, subtotal: number, total: number) {
  const doc = new jsPDF({ unit: 'mm', format: 'a4' })
  const W = 210
  const M = 16
  const PRETO: [number, number, number] = [9, 11, 15]
  const OURO: [number, number, number] = [255, 214, 0]
  const CINZA: [number, number, number] = [95, 105, 120]

  // Cabeçalho escuro com logo e número do orçamento
  doc.setFillColor(...PRETO)
  doc.rect(0, 0, W, 38, 'F')
  doc.setFillColor(...OURO)
  doc.rect(0, 38, W, 1.2, 'F')

  const logo = await carregarLogo()
  if (logo) {
    const h = 24
    const w = (logo.w / logo.h) * h
    doc.addImage(logo.dataUrl, 'PNG', M, 7, Math.min(w, 70), w > 70 ? (70 / w) * h : h)
  } else {
    doc.setTextColor(...OURO)
    doc.setFont('helvetica', 'bold')
    doc.setFontSize(18)
    doc.text(e.nome, M, 22)
  }
  doc.setTextColor(...OURO)
  doc.setFont('helvetica', 'bold')
  doc.setFontSize(20)
  doc.text('ORÇAMENTO', W - M, 18, { align: 'right' })
  doc.setTextColor(244, 246, 250)
  doc.setFont('helvetica', 'normal')
  doc.setFontSize(10)
  doc.text(`Nº ${pad(o.numero)}`, W - M, 25, { align: 'right' })
  doc.text(`Emitido em ${dataBR(o.data)}`, W - M, 31, { align: 'right' })

  // Blocos: cliente e empresa
  let y = 50
  const bloco = (titulo: string, linhas: string[], x: number, largura: number) => {
    doc.setTextColor(...CINZA)
    doc.setFont('helvetica', 'bold')
    doc.setFontSize(8)
    doc.text(titulo.toUpperCase(), x, y)
    doc.setTextColor(20, 24, 32)
    doc.setFontSize(10)
    let yy = y + 5.5
    linhas.filter(Boolean).forEach((l, i) => {
      doc.setFont('helvetica', i === 0 ? 'bold' : 'normal')
      const partes = doc.splitTextToSize(l, largura) as string[]
      doc.text(partes, x, yy)
      yy += partes.length * 5
    })
    return yy
  }
  const y1 = bloco('Cliente', [o.cliente || '—', o.contato, o.local], M, 84)
  const y2 = bloco(
    'Prestador',
    [e.nome, `CNPJ ${e.cnpj}`, e.telefone, e.email, e.cidade],
    W / 2 + 4,
    84,
  )
  y = Math.max(y1, y2) + 4

  // Tabela de itens
  const itens = o.itens.filter((i) => i.descricao.trim() || i.valor > 0)
  autoTable(doc, {
    startY: y,
    margin: { left: M, right: M },
    head: [['#', 'Descrição', 'Qtd', 'Un', 'Valor unit.', 'Subtotal']],
    body: itens.map((i, n) => [
      String(n + 1),
      i.descricao,
      String(i.qtd).replace('.', ','),
      i.un,
      brl(i.valor),
      brl(i.qtd * i.valor),
    ]),
    theme: 'grid',
    styles: { font: 'helvetica', fontSize: 9.5, cellPadding: 2.6, lineColor: [225, 229, 235], lineWidth: 0.2, textColor: [20, 24, 32] },
    headStyles: { fillColor: PRETO, textColor: OURO, fontStyle: 'bold', lineColor: PRETO },
    columnStyles: {
      0: { cellWidth: 9, halign: 'center' },
      2: { cellWidth: 16, halign: 'right' },
      3: { cellWidth: 12, halign: 'center' },
      4: { cellWidth: 30, halign: 'right' },
      5: { cellWidth: 32, halign: 'right' },
    },
    didParseCell: (d) => {
      if (d.section === 'head') d.cell.styles.halign = d.column.index === 1 ? 'left' : [0, 3].includes(d.column.index) ? 'center' : 'right'
    },
    alternateRowStyles: { fillColor: [248, 249, 251] },
  })

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  y = (doc as any).lastAutoTable.finalY + 6

  // Totais
  if (y > 250) {
    doc.addPage()
    y = 20
  }
  const xr = W - M
  doc.setFontSize(10)
  doc.setTextColor(...CINZA)
  doc.setFont('helvetica', 'normal')
  doc.text('Subtotal', xr - 60, y)
  doc.setTextColor(20, 24, 32)
  doc.text(brl(subtotal), xr, y, { align: 'right' })
  if (o.desconto > 0) {
    y += 6
    doc.setTextColor(...CINZA)
    doc.text('Desconto', xr - 60, y)
    doc.setTextColor(20, 24, 32)
    doc.text(`- ${brl(o.desconto)}`, xr, y, { align: 'right' })
  }
  y += 4
  doc.setFillColor(...PRETO)
  doc.rect(xr - 80, y, 80, 11, 'F')
  doc.setTextColor(...OURO)
  doc.setFont('helvetica', 'bold')
  doc.setFontSize(11)
  doc.text('TOTAL', xr - 76, y + 7.2)
  doc.text(brl(total), xr - 4, y + 7.2, { align: 'right' })
  y += 21

  // Condições
  const condicoes: [string, string][] = [
    ['Prazo de execução', o.prazo],
    ['Condições de pagamento', o.pagamento],
    ['Validade da proposta', `${o.validadeDias} dias, a partir de ${dataBR(o.data)}`],
    ['Observações', o.observacoes],
  ]
  for (const [titulo, texto] of condicoes) {
    if (!texto.trim()) continue
    const linhas = doc.splitTextToSize(texto, W - 2 * M) as string[]
    const altura = 5.5 + linhas.length * 5 + 4
    if (y + altura > 275) {
      doc.addPage()
      y = 20
    }
    doc.setFont('helvetica', 'bold')
    doc.setFontSize(8)
    doc.setTextColor(...CINZA)
    doc.text(titulo.toUpperCase(), M, y)
    doc.setFont('helvetica', 'normal')
    doc.setFontSize(10)
    doc.setTextColor(20, 24, 32)
    doc.text(linhas, M, y + 5.5)
    y += altura
  }

  // Rodapé em todas as páginas
  const paginas = doc.getNumberOfPages()
  for (let p = 1; p <= paginas; p++) {
    doc.setPage(p)
    doc.setDrawColor(...OURO)
    doc.setLineWidth(0.5)
    doc.line(M, 284, W - M, 284)
    doc.setFont('helvetica', 'normal')
    doc.setFontSize(8)
    doc.setTextColor(...CINZA)
    doc.text(`${e.nome}  ·  ${e.telefone}  ·  ${e.email}  ·  ${e.instagram}`, M, 289)
    doc.text(`Página ${p} de ${paginas}`, W - M, 289, { align: 'right' })
  }

  const nomeArquivo = `Orcamento-${pad(o.numero)}-${(o.cliente || 'cliente')
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[^a-zA-Z0-9]+/g, '-')
    .replace(/^-|-$/g, '')}.pdf`
  doc.save(nomeArquivo)
}

const campo =
  'w-full rounded-[8px] border border-border bg-background px-3 py-2.5 text-sm text-text-primary placeholder:text-text-secondary/60 focus:border-primary focus:outline-none'

function Campo({ label, children, className = '' }: { label: string; children: ReactNode; className?: string }) {
  return (
    <label className={`block ${className}`}>
      <span className="mb-1.5 block font-technical text-[11px] uppercase tracking-wider text-text-secondary">{label}</span>
      {children}
    </label>
  )
}

type EditorProps = {
  inicial: Orcamento
  empresa: Empresa
  onEmpresa: (e: Empresa) => void
  // Com Supabase: salva na nuvem. Sem Supabase: não existe (modo local).
  onSalvar?: (o: Orcamento) => Promise<void>
  // Cadastro de clientes (só existe com Supabase)
  clientes?: Cliente[]
  onCadastrarCliente?: (c: ClienteForm) => Promise<Cliente>
  // Histórico de situação (só para orçamento já salvo, com Supabase)
  carregarHistorico?: () => Promise<Evento[]>
  onVoltar?: () => void
  onSair?: () => void
  onBaixou?: (o: Orcamento) => void
}

export default function Editor({ inicial, empresa, onEmpresa, onSalvar, clientes, onCadastrarCliente, carregarHistorico, onVoltar, onSair, onBaixou }: EditorProps) {
  const [editEmpresa, setEditEmpresa] = useState(false)
  const [historico, setHistorico] = useState<Evento[]>([])
  const recarregarHistorico = useCallback(() => {
    carregarHistorico?.()
      .then(setHistorico)
      .catch(() => {})
  }, [carregarHistorico])
  useEffect(recarregarHistorico, [recarregarHistorico])
  const [o, setO] = useState<Orcamento>(inicial)
  const [gerando, setGerando] = useState(false)
  const [salvando, setSalvando] = useState(false)
  const [aviso, setAviso] = useState<{ ok: boolean; texto: string } | null>(null)

  const subtotal = useMemo(() => o.itens.reduce((s, i) => s + i.qtd * i.valor, 0), [o.itens])
  const total = Math.max(0, subtotal - o.desconto)

  const set = <K extends keyof Orcamento>(k: K, v: Orcamento[K]) => setO((p) => ({ ...p, [k]: v }))
  const setItem = (id: number, patch: Partial<Item>) =>
    setO((p) => ({ ...p, itens: p.itens.map((i) => (i.id === id ? { ...i, ...patch } : i)) }))

  // Devolve true se salvou (ou se não há nuvem para salvar).
  const salvar = async (): Promise<boolean> => {
    if (!onSalvar) return true
    setSalvando(true)
    setAviso(null)
    try {
      await onSalvar(o)
      setAviso({ ok: true, texto: 'Orçamento salvo.' })
      recarregarHistorico()
      return true
    } catch (e) {
      setAviso({ ok: false, texto: e instanceof Error ? e.message : 'Não foi possível salvar.' })
      return false
    } finally {
      setSalvando(false)
    }
  }

  // Baixar o PDF também salva, para o orçamento enviado nunca ficar fora da lista.
  const baixar = async () => {
    setGerando(true)
    try {
      await salvar()
      await gerarPdf(o, empresa, subtotal, total)
      onBaixou?.(o)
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
    try {
      const c = await onCadastrarCliente({ nome: o.cliente, telefone: o.contato, email: '', cep: '', endereco: o.local, observacoes: '' })
      set('clienteId', c.id)
      setAviso({ ok: true, texto: `${c.nome} foi cadastrado em Clientes.` })
    } catch (e) {
      setAviso({ ok: false, texto: e instanceof Error ? e.message : 'Não foi possível cadastrar.' })
    }
  }

  const novoLocal = () => {
    if (!confirm('Começar um novo orçamento? Os campos atuais serão limpos.')) return
    setO({ ...inicial, clienteId: null, status: 'analise', numero: o.numero + 1, itens: [novoItem()], cliente: '', contato: '', local: '', desconto: 0, prazo: '', pagamento: '', observacoes: '' })
    setAviso(null)
  }

  const pronto = o.cliente.trim() && o.itens.some((i) => i.descricao.trim() && i.valor > 0)

  return (
    <div className="min-h-screen bg-background text-text-primary">
      <header className="border-b border-border">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-5 py-4">
          <div className="flex items-center gap-3">
            <img src={`${import.meta.env.BASE_URL}logo-256.webp`} alt="Brilha" className="h-9 w-auto" />
            <span className="font-technical text-xs uppercase tracking-widest text-text-secondary">Painel · Orçamentos</span>
          </div>
          <div className="flex items-center gap-4 text-sm">
            <a href="./" className="text-text-secondary hover:text-primary">← Voltar ao site</a>
            {onSair && (
              <button type="button" onClick={onSair} className="text-text-secondary hover:text-primary">
                Sair
              </button>
            )}
          </div>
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
            {empresa.cnpj === EMPRESA_PADRAO.cnpj && (
              <p className="mt-3 text-xs text-warning">O CNPJ ainda é o provisório (zeros). Atualize antes de enviar orçamentos reais.</p>
            )}
          </section>

          <section className="rounded-[16px] border border-border bg-surface p-5">
            <h2 className="text-lg font-semibold">Orçamento</h2>
            <div className="mt-4 grid gap-4 sm:grid-cols-3">
              <Campo label="Número">
                <input type="number" min={1} className={campo} value={o.numero} onChange={(e) => set('numero', Number(e.target.value) || 1)} />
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
              <Campo label="Cliente" className="sm:col-span-3">
                <input
                  className={campo}
                  placeholder="Nome do cliente ou empresa"
                  value={o.cliente}
                  onChange={(e) => setO((p) => ({ ...p, cliente: e.target.value, clienteId: null }))}
                />
                {onCadastrarCliente && !o.clienteId && o.cliente.trim() && (
                  <button type="button" onClick={cadastrarEste} className="mt-2 text-xs text-primary hover:underline">
                    + Cadastrar este cliente em Clientes
                  </button>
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
            <h2 className="text-lg font-semibold">Itens</h2>
            <div className="mt-4 space-y-4">
              {o.itens.map((i, n) => (
                <div key={i.id} className="grid grid-cols-[1fr_auto] gap-3 rounded-[8px] border border-border p-3 sm:grid-cols-[1fr_80px_110px_120px_auto]">
                  <input
                    aria-label={`Descrição do item ${n + 1}`}
                    className={`${campo} col-span-2 sm:col-span-1`}
                    placeholder={`Item ${n + 1} — descrição do serviço`}
                    value={i.descricao}
                    onChange={(e) => setItem(i.id, { descricao: e.target.value })}
                  />
                  <input
                    aria-label="Quantidade"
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
                  <input
                    aria-label="Valor unitário em reais"
                    type="number"
                    min={0}
                    step="0.01"
                    className={campo}
                    placeholder="Valor unit. (R$)"
                    value={i.valor || ''}
                    onChange={(e) => setItem(i.id, { valor: Number(e.target.value) || 0 })}
                  />
                  <button
                    type="button"
                    aria-label={`Remover item ${n + 1}`}
                    disabled={o.itens.length === 1}
                    onClick={() => setO((p) => ({ ...p, itens: p.itens.filter((x) => x.id !== i.id) }))}
                    className="rounded-[8px] border border-border px-3 text-text-secondary hover:border-error hover:text-error disabled:opacity-30"
                  >
                    ✕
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
            {!pronto && <p className="mt-2 text-xs text-text-secondary">Preencha o cliente e ao menos um item com valor.</p>}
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
                {salvando ? 'Salvando…' : 'Salvar sem baixar'}
              </button>
            )}
            {aviso && (
              <p role="status" className={`mt-2 text-xs ${aviso.ok ? 'text-success' : 'text-error'}`}>
                {aviso.texto}
              </p>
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
