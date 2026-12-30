import { useCallback, useEffect, useRef, useState } from 'react'
import Editor from './Admin.tsx'
import { Clientes, Orcamentos, brl, btnBorda } from './PainelAbas.tsx'
import { Obras } from './Obras.tsx'
import { AcoesConta, AvisoEnvio, useEnvioWhats } from './Conta.tsx'
import { prepararEnvioWhats } from './pdf.ts'
import { ligarVocabulario, revisarTexto } from './corretor.ts'
import { BotaoImportar, type Importado } from './Importar.tsx'
import { AvisoCorretor, useDicionario } from './Vocabulario.tsx'
import {
  EMPRESA_PADRAO,
  STATUS_SOLICITACAO_NOME,
  atualizarSolicitacao,
  carregarOrcamento,
  excluirOrcamento,
  excluirSolicitacao,
  lerEmpresa,
  lerVocabulario,
  listarClientes,
  listarHistorico,
  listarOrcamentos,
  listarSolicitacoes,
  modoNuvem,
  mudarStatus,
  orcamentoVazio,
  proximoNumero,
  salvarCliente,
  salvarEmpresa,
  salvarVocabulario,
  salvarOrcamento,
  type Cliente,
  type Empresa,
  type Orcamento,
  type ResumoOrcamento,
  type Solicitacao,
  type Status,
  type StatusSolicitacao,
} from './orcamentos.ts'

// Painel de administração: Início, Solicitações, Orçamentos, Obras e Clientes.
// Funciona com Supabase (login + nuvem) ou, sem as chaves, em modo local (dados só neste navegador).

type Aba = 'inicio' | 'solicitacoes' | 'orcamentos' | 'obras' | 'clientes'
type Tela = { tipo: 'lista' } | { tipo: 'editor'; chave: number; inicial: Orcamento; existente: boolean; importado?: Importado }
type Aviso = { ok: boolean; texto: string } | null

const NOME_ABA: Record<Aba, string> = {
  inicio: 'Início',
  solicitacoes: 'Solicitações',
  orcamentos: 'Orçamentos',
  obras: 'Obras',
  clientes: 'Clientes',
}

const dataHora = (iso: string) => new Date(iso).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' })

export default function Painel({ onSair }: { onSair?: () => void }) {
  return (
    <>
      <Telas onSair={onSair} />
      <AvisoCorretor />
    </>
  )
}

function Telas({ onSair }: { onSair?: () => void }) {
  useDicionario()
  const [empresa, setEmpresa] = useState<Empresa>(EMPRESA_PADRAO)
  const [lista, setLista] = useState<ResumoOrcamento[] | null>(null)
  const [clientes, setClientes] = useState<Cliente[]>([])
  const [solicitacoes, setSolicitacoes] = useState<Solicitacao[]>([])
  const [aviso, setAviso] = useState<Aviso>(null)
  const [tela, setTela] = useState<Tela>({ tipo: 'lista' })
  const [aba, setAba] = useState<Aba>('inicio')
  const [busca, setBusca] = useState('')
  const [filtro, setFiltro] = useState<Status | 'todos'>('todos')
  const idRef = useRef<string | undefined>(undefined)
  const solicitacaoRef = useRef<string | undefined>(undefined)
  const chave = useRef(0)
  const timerEmpresa = useRef<number | undefined>(undefined)

  const falha = (e: unknown) => setAviso({ ok: false, texto: e instanceof Error ? e.message : 'Algo deu errado.' })
  const ok = (texto: string) => setAviso({ ok: true, texto })

  const recarregar = useCallback(async () => {
    try {
      const [o, c, s] = await Promise.all([listarOrcamentos(), listarClientes(), listarSolicitacoes()])
      setLista(o)
      setClientes(c)
      setSolicitacoes(s)
    } catch (e) {
      falha(e)
    }
  }, [])

  useEffect(() => {
    recarregar()
    lerEmpresa()
      .then(setEmpresa)
      .catch(() => {})
    lerVocabulario()
      .then((p) => ligarVocabulario(p, (lista) => void salvarVocabulario(lista).catch(falha)))
      .catch(() => {})
  }, [recarregar])

  const irPara = (a: Aba) => {
    setAba(a)
    setAviso(null)
  }

  const abrir = (inicial: Orcamento, id?: string, solicitacao?: string, importado?: Importado) => {
    idRef.current = id
    solicitacaoRef.current = solicitacao
    setTela({ tipo: 'editor', chave: ++chave.current, inicial, existente: !!id, importado })
  }

  // Novo orçamento em branco, a partir de um cliente ou a partir de uma solicitação do site.
  const novo = async (de?: { cliente?: Cliente; solicitacao?: Solicitacao }) => {
    try {
      const o = orcamentoVazio(await proximoNumero())
      const c = de?.cliente
      const s = de?.solicitacao
      if (c) {
        o.clienteId = c.id
        o.cliente = c.nome
        o.contato = [c.telefone, c.email].filter(Boolean).join(' · ')
        o.local = [c.endereco, c.cep && `CEP ${c.cep}`].filter(Boolean).join(' — ')
      }
      if (s) {
        o.cliente = s.nome
        o.contato = s.telefone
        o.local = s.regiao
        o.titulo = s.servico
        o.escopo = s.descricao
      }
      abrir(o, undefined, s?.id)
    } catch (e) {
      falha(e)
    }
  }

  // Orçamento feito em outro modelo: lê o PDF aqui mesmo e abre o editor já preenchido.
  // Nada é salvo até a pessoa conferir e tocar em Salvar.
  const [lendoPdf, setLendoPdf] = useState(false)
  const importar = async (arquivo: File) => {
    setLendoPdf(true)
    setAviso(null)
    try {
      const [{ lerPdf }, { interpretar }] = await Promise.all([import('./lerPdf.ts'), import('./interpretarOrcamento.ts')])
      const { dados, achou, conferir, texto } = interpretar(await lerPdf(arquivo), empresa)
      const o: Orcamento = { ...orcamentoVazio(await proximoNumero()), ...dados }
      const trocas = new Set<string>()
      for (const c of ['titulo', 'escopo', 'prazo', 'pagamento', 'observacoes'] as const) {
        const r = revisarTexto(o[c])
        o[c] = r.texto
        r.trocas.forEach((t) => trocas.add(`${t.de} → ${t.para}`))
      }
      if (trocas.size) conferir.push(`Corrigi a ortografia: ${[...trocas].join(', ')}.`)
      const igual = (a: string) => a.normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim().toLowerCase()
      const c = o.cliente && clientes.find((x) => igual(x.nome) === igual(o.cliente))
      if (c) o.clienteId = c.id
      abrir(o, undefined, undefined, { arquivo: arquivo.name, achou, conferir, texto })
      window.scrollTo(0, 0)
    } catch (e) {
      falha(e)
    } finally {
      setLendoPdf(false)
    }
  }

  // WhatsApp direto da lista: carrega o orçamento salvo e gera o PDF
  const envio = useEnvioWhats()
  const whats = (id: string) => envio.enviar(async () => prepararEnvioWhats(await carregarOrcamento(id), empresa))

  const abrirExistente = async (id: string) => {
    try {
      abrir(await carregarOrcamento(id), id)
    } catch (e) {
      falha(e)
    }
  }

  const duplicar = async (id: string) => {
    try {
      const [o, n] = await Promise.all([carregarOrcamento(id), proximoNumero()])
      // cópia começa "em análise", com número e data novos
      abrir({ ...o, numero: n, data: orcamentoVazio(n).data, status: 'analise' })
    } catch (e) {
      falha(e)
    }
  }

  const excluir = async (r: ResumoOrcamento) => {
    if (!confirm(`Excluir o orçamento Nº ${r.numero} (${r.cliente || 'sem cliente'})? O histórico dele também será apagado. Isso não pode ser desfeito.`)) return
    try {
      await excluirOrcamento(r.id)
      await recarregar()
    } catch (e) {
      falha(e)
    }
  }

  const trocarStatus = async (r: ResumoOrcamento, status: Status) => {
    try {
      await mudarStatus(r.id, status)
      await recarregar()
      if (status === 'concluido') ok(`Orçamento nº ${String(r.numero).padStart(4, '0')} concluído.`)
      else setAviso(null)
    } catch (e) {
      falha(e)
    }
  }

  // ---- solicitações ----
  const statusSolicitacao = async (s: Solicitacao, status: StatusSolicitacao) => {
    try {
      await atualizarSolicitacao(s.id, { status })
      await recarregar()
    } catch (e) {
      falha(e)
    }
  }

  const apagarSolicitacao = async (s: Solicitacao) => {
    if (!confirm(`Excluir a solicitação de ${s.nome || 'sem nome'}? Isso não pode ser desfeito.`)) return
    try {
      await excluirSolicitacao(s.id)
      await recarregar()
    } catch (e) {
      falha(e)
    }
  }

  const cadastrarDaSolicitacao = async (s: Solicitacao) => {
    try {
      await salvarCliente({ nome: s.nome || 'Sem nome', telefone: s.telefone, email: '', cep: '', endereco: s.regiao, observacoes: '' })
      await recarregar()
      ok(`${s.nome || 'Cliente'} foi cadastrado em Clientes.`)
    } catch (e) {
      falha(e)
    }
  }

  // Dados da empresa: salva 0,6 s depois da última digitação.
  const onEmpresa = (e: Empresa) => {
    setEmpresa(e)
    window.clearTimeout(timerEmpresa.current)
    timerEmpresa.current = window.setTimeout(() => {
      salvarEmpresa(e).catch(() => {})
    }, 600)
  }

  // Estável durante a vida do editor; lê o id no momento da chamada.
  const historico = useCallback(() => (idRef.current ? listarHistorico(idRef.current) : Promise.resolve([])), [])

  if (tela.tipo === 'editor') {
    return (
      <Editor
        key={tela.chave}
        inicial={tela.inicial}
        existente={tela.existente}
        importado={tela.importado}
        empresa={empresa}
        onEmpresa={onEmpresa}
        clientes={clientes}
        onCadastrarCliente={async (f) => {
          const c = await salvarCliente(f)
          setClientes((p) => [...p, c].sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR')))
          return c
        }}
        carregarHistorico={historico}
        onSair={onSair}
        onVoltar={() => {
          setTela({ tipo: 'lista' })
          recarregar()
        }}
        onSalvar={async (o) => {
          // 1º salvamento cria (o banco dá o número); os seguintes atualizam o mesmo registro
          const salvo = await salvarOrcamento(o, idRef.current)
          idRef.current = salvo.id
          // se veio de uma solicitação do site, ela passa a "orçamento feito" e fica ligada a este orçamento
          if (solicitacaoRef.current) {
            await atualizarSolicitacao(solicitacaoRef.current, { status: 'orcada', orcamentoId: idRef.current })
            solicitacaoRef.current = undefined
          }
          return salvo.numero
        }}
      />
    )
  }

  const novas = solicitacoes.filter((s) => s.status === 'nova').length

  return (
    <div className="min-h-screen bg-background text-text-primary lg:grid lg:grid-cols-[230px_1fr]">
      <aside className="border-b border-border lg:sticky lg:top-0 lg:h-screen lg:border-b-0 lg:border-r">
        <div className="flex items-center justify-between gap-3 px-5 py-4 lg:block">
          <img src={`${import.meta.env.BASE_URL}logo-256.webp`} alt="Brilha" className="h-10 w-auto lg:h-14" />
          <p className="hidden font-technical text-[11px] uppercase tracking-widest text-text-secondary sm:block lg:mt-3">
            Painel{!modoNuvem && ' · modo local'}
          </p>
          <AcoesConta onSair={onSair} className="lg:hidden" />
        </div>
        <nav aria-label="Seções do painel" className="grid grid-cols-2 gap-1 px-3 pb-3 sm:grid-cols-5 lg:flex lg:flex-col lg:px-3 lg:pb-0">
          {(Object.keys(NOME_ABA) as Aba[]).map((a) => (
            <button
              key={a}
              type="button"
              onClick={() => irPara(a)}
              aria-current={aba === a ? 'page' : undefined}
              className={`flex min-h-11 items-center justify-center gap-2 whitespace-nowrap rounded-[8px] px-3 py-2 text-sm font-medium lg:justify-between lg:text-left ${aba === a ? 'bg-primary/10 text-primary' : 'text-text-secondary hover:bg-surface hover:text-text-primary'}`}
            >
              {NOME_ABA[a]}
              {a === 'solicitacoes' && novas > 0 && (
                <span className="rounded-full bg-primary px-2 py-0.5 text-xs font-semibold text-background">{novas}</span>
              )}
            </button>
          ))}
        </nav>
        <AcoesConta onSair={onSair} className="hidden px-3 pt-6 lg:flex" />
      </aside>

      <main className="min-w-0 px-5 py-8 lg:px-10">
        <div className="mx-auto max-w-4xl">
          {aviso && (
            <p role={aviso.ok ? 'status' : 'alert'} className={`mb-4 text-sm ${aviso.ok ? 'text-success' : 'text-error'}`}>
              {aviso.texto}
            </p>
          )}

          {aba === 'inicio' && (
            <Inicio lista={lista} solicitacoes={solicitacoes} clientes={clientes} irPara={irPara} onNovoOrcamento={() => novo()} onImportar={importar} lendoPdf={lendoPdf} onNovoCliente={() => irPara('clientes')} onEditar={abrirExistente} />
          )}

          {aba === 'solicitacoes' && (
            <Solicitacoes
              itens={solicitacoes}
              onStatus={statusSolicitacao}
              onOrcamento={(s) => novo({ solicitacao: s })}
              onCliente={cadastrarDaSolicitacao}
              onExcluir={apagarSolicitacao}
              onAbrirOrcamento={abrirExistente}
            />
          )}

          {aba === 'orcamentos' && (
            <Orcamentos
              lista={lista}
              busca={busca}
              setBusca={setBusca}
              filtro={filtro}
              setFiltro={setFiltro}
              onNovo={() => novo()}
              onImportar={importar}
              lendoPdf={lendoPdf}
              onAbrir={abrirExistente}
              onDuplicar={duplicar}
              onExcluir={excluir}
              onStatus={trocarStatus}
              onWhats={whats}
            />
          )}

          {aba === 'obras' && <Obras clientes={clientes} onErro={falha} />}

          {aba === 'clientes' && <Clientes clientes={clientes} orcamentos={lista ?? []} onAbrir={abrirExistente} onMudou={recarregar} onErro={falha} onNovoOrcamento={(c) => novo({ cliente: c })} />}
        </div>

        <AvisoEnvio envio={envio} flutuante />
      </main>
    </div>
  )
}

// ---------------------------------------------------------------
// Início: resumo e atalhos
// ---------------------------------------------------------------
function Inicio(p: {
  lista: ResumoOrcamento[] | null
  solicitacoes: Solicitacao[]
  clientes: Cliente[]
  irPara: (a: Aba) => void
  onNovoOrcamento: () => void
  onImportar: (f: File) => void
  lendoPdf: boolean
  onNovoCliente: () => void
  onEditar: (id: string) => void
}) {
  const orc = p.lista ?? []
  const por = (s: Status) => orc.filter((r) => r.status === s)
  const soma = (rs: ResumoOrcamento[]) => rs.reduce((t, r) => t + r.total, 0)
  const novas = p.solicitacoes.filter((s) => s.status === 'nova')

  const cards = [
    { nome: 'Solicitações novas', valor: String(novas.length), sub: 'chegaram pelo site', aba: 'solicitacoes' as Aba, cor: novas.length ? 'text-primary' : '' },
    { nome: 'Em análise', valor: String(por('analise').length), sub: brl(soma(por('analise'))), aba: 'orcamentos' as Aba, cor: 'text-warning' },
    { nome: 'Aprovados', valor: String(por('aprovado').length), sub: brl(soma(por('aprovado'))), aba: 'orcamentos' as Aba, cor: 'text-success' },
    { nome: 'Concluídos', valor: String(por('concluido').length), sub: brl(soma(por('concluido'))), aba: 'orcamentos' as Aba, cor: 'text-technology' },
    { nome: 'Recusados', valor: String(por('recusado').length), sub: brl(soma(por('recusado'))), aba: 'orcamentos' as Aba, cor: 'text-error' },
  ]

  return (
    <>
      <h1 className="text-2xl font-semibold">Início</h1>
      <p className="mt-1 text-sm text-text-secondary">Resumo do que está acontecendo na Brilha.</p>

      <div className="mt-6 flex flex-wrap gap-3">
        <button type="button" onClick={p.onNovoOrcamento} className="rounded-[8px] bg-primary px-4 py-2.5 font-semibold text-background hover:bg-primary-hover">
          + Novo orçamento
        </button>
        <BotaoImportar onEscolher={p.onImportar} lendo={p.lendoPdf} />
        <button type="button" onClick={p.onNovoCliente} className={`${btnBorda} px-4 py-2.5`}>
          + Cadastrar cliente
        </button>
        <button type="button" onClick={() => p.irPara('solicitacoes')} className={`${btnBorda} px-4 py-2.5`}>
          Ver solicitações
        </button>
      </div>

      <div className="mt-6 grid gap-4 sm:grid-cols-2">
        {cards.map((c) => (
          <button
            key={c.nome}
            type="button"
            onClick={() => p.irPara(c.aba)}
            className="rounded-[16px] border border-border bg-surface p-5 text-left hover:border-primary/60"
          >
            <p className="text-sm text-text-secondary">{c.nome}</p>
            <p className={`mt-1 font-heading text-4xl font-semibold ${c.cor}`}>{c.valor}</p>
            <p className="mt-1 text-sm text-text-secondary">{c.sub}</p>
          </button>
        ))}
      </div>

      <div className="mt-8 grid gap-6 lg:grid-cols-2">
        <section>
          <h2 className="font-semibold">Últimas solicitações</h2>
          <ul className="mt-3 space-y-2">
            {p.solicitacoes.length === 0 && <li className="text-sm text-text-secondary">Nenhuma solicitação ainda.</li>}
            {p.solicitacoes.slice(0, 5).map((s) => (
              <li key={s.id} className="rounded-[8px] border border-border bg-surface px-4 py-3 text-sm">
                <div className="flex justify-between gap-3">
                  <span className="font-medium">{s.nome || 'Sem nome'}</span>
                  <span className="text-text-secondary">{dataHora(s.criadaEm)}</span>
                </div>
                <p className="mt-0.5 text-text-secondary">{s.servico}</p>
              </li>
            ))}
          </ul>
        </section>
        <section>
          <h2 className="font-semibold">Últimos orçamentos</h2>
          <ul className="mt-3 space-y-2">
            {orc.length === 0 && <li className="text-sm text-text-secondary">Nenhum orçamento ainda.</li>}
            {orc.slice(0, 5).map((r) => (
              <li key={r.id}>
                <button
                  type="button"
                  onClick={() => p.onEditar(r.id)}
                  className="flex w-full justify-between gap-3 rounded-[8px] border border-border bg-surface px-4 py-3 text-left text-sm hover:border-primary"
                >
                  <span>
                    <span className="font-technical text-xs text-text-secondary">Nº {String(r.numero).padStart(4, '0')}</span>
                    <span className="ml-2 font-medium">{r.cliente || 'Sem cliente'}</span>
                  </span>
                  <span className="text-primary">{brl(r.total)}</span>
                </button>
              </li>
            ))}
          </ul>
        </section>
      </div>

      <p className="mt-8 text-xs text-text-secondary">{p.clientes.length} cliente(s) cadastrado(s).</p>
    </>
  )
}

// ---------------------------------------------------------------
// Solicitações: pedidos de orçamento que chegaram pelo site
// ---------------------------------------------------------------
const COR_SOLICITACAO: Record<StatusSolicitacao, string> = {
  nova: 'border-primary/60 text-primary',
  em_contato: 'border-technology/50 text-technology',
  orcada: 'border-success/50 text-success',
  descartada: 'border-border text-text-secondary',
}

// Número para o link do WhatsApp (assume Brasil quando vem só DDD + telefone)
const linkWhats = (tel: string) => {
  const d = tel.replace(/\D/g, '')
  if (d.length < 10) return null
  return `https://wa.me/${d.length <= 11 ? '55' + d : d}`
}

function Solicitacoes(p: {
  itens: Solicitacao[]
  onStatus: (s: Solicitacao, st: StatusSolicitacao) => void
  onOrcamento: (s: Solicitacao) => void
  onCliente: (s: Solicitacao) => void
  onExcluir: (s: Solicitacao) => void
  onAbrirOrcamento: (id: string) => void
}) {
  const [filtro, setFiltro] = useState<StatusSolicitacao | 'todas'>('todas')
  const nomes = Object.keys(STATUS_SOLICITACAO_NOME) as StatusSolicitacao[]
  const mostrar = p.itens.filter((s) => filtro === 'todas' || s.status === filtro)

  return (
    <>
      <h1 className="text-2xl font-semibold">Solicitações</h1>
      <p className="mt-1 text-sm text-text-secondary">Pedidos de orçamento enviados pelo formulário do site.</p>

      <div className="mt-5 flex flex-wrap gap-2" role="group" aria-label="Filtrar por situação">
        {(['todas', ...nomes] as const).map((f) => (
          <button
            key={f}
            type="button"
            onClick={() => setFiltro(f)}
            aria-pressed={filtro === f}
            className={`rounded-full border px-3 py-1 text-sm ${filtro === f ? 'border-primary bg-primary/10 text-primary' : 'border-border text-text-secondary hover:text-text-primary'}`}
          >
            {f === 'todas' ? 'Todas' : STATUS_SOLICITACAO_NOME[f]}{' '}
            <span className="font-technical text-xs">{f === 'todas' ? p.itens.length : p.itens.filter((s) => s.status === f).length}</span>
          </button>
        ))}
      </div>

      <ul className="mt-5 space-y-3">
        {mostrar.length === 0 && (
          <li className="rounded-[16px] border border-border bg-surface p-6 text-center text-sm text-text-secondary">
            {p.itens.length === 0 ? 'Nenhuma solicitação ainda. Quando alguém enviar o formulário do site, ela aparece aqui.' : 'Nada nesse filtro.'}
          </li>
        )}
        {mostrar.map((s) => {
          const wa = linkWhats(s.telefone)
          return (
            <li key={s.id} className="rounded-[16px] border border-border bg-surface p-4">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <p className="font-semibold">{s.nome || 'Sem nome'}</p>
                  <p className="mt-0.5 font-technical text-xs text-text-secondary">{dataHora(s.criadaEm)}</p>
                </div>
                <select
                  aria-label={`Situação da solicitação de ${s.nome || 'sem nome'}`}
                  value={s.status}
                  onChange={(e) => p.onStatus(s, e.target.value as StatusSolicitacao)}
                  className={`rounded-full border bg-background px-3 py-1 text-sm ${COR_SOLICITACAO[s.status]}`}
                >
                  {nomes.map((n) => (
                    <option key={n} value={n}>
                      {STATUS_SOLICITACAO_NOME[n]}
                    </option>
                  ))}
                </select>
              </div>

              <dl className="mt-3 grid gap-x-6 gap-y-1 text-sm sm:grid-cols-2">
                <div>
                  <dt className="inline text-text-secondary">Serviço: </dt>
                  <dd className="inline">{s.servico}</dd>
                </div>
                <div>
                  <dt className="inline text-text-secondary">Tipo: </dt>
                  <dd className="inline">{s.tipo}</dd>
                </div>
                <div>
                  <dt className="inline text-text-secondary">Região: </dt>
                  <dd className="inline">{s.regiao || '—'}</dd>
                </div>
                <div>
                  <dt className="inline text-text-secondary">Telefone: </dt>
                  <dd className="inline">{s.telefone || '—'}</dd>
                </div>
              </dl>
              {s.descricao && <p className="mt-3 whitespace-pre-wrap rounded-[8px] bg-background p-3 text-sm text-text-secondary">{s.descricao}</p>}

              <div className="mt-4 flex flex-wrap gap-2">
                {s.orcamentoId ? (
                  <button type="button" onClick={() => p.onAbrirOrcamento(s.orcamentoId!)} className={btnBorda}>
                    Ver orçamento
                  </button>
                ) : (
                  <button type="button" onClick={() => p.onOrcamento(s)} className="rounded-[8px] bg-primary px-3 py-1.5 text-sm font-semibold text-background hover:bg-primary-hover">
                    Criar orçamento
                  </button>
                )}
                <button type="button" onClick={() => p.onCliente(s)} className={btnBorda}>
                  Cadastrar cliente
                </button>
                {wa && (
                  <a href={wa} target="_blank" rel="noopener noreferrer" className={btnBorda}>
                    Responder no WhatsApp
                  </a>
                )}
                <button type="button" onClick={() => p.onExcluir(s)} className="rounded-[8px] border border-border px-3 py-1.5 text-sm text-text-secondary hover:border-error hover:text-error">
                  Excluir
                </button>
              </div>
            </li>
          )
        })}
      </ul>
    </>
  )
}
