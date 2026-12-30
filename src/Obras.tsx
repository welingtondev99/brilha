import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react'
import { Rotulo, brl, btnBorda, campo, dataBR } from './PainelAbas.tsx'
import { CampoValor } from './CampoValor.tsx'
import { hoje, type Cliente } from './orcamentos.ts'
import {
  excluirDiaria,
  excluirObra,
  excluirLancamento,
  faltaReceber,
  gastoDiarias,
  gastoMaterial,
  gastoObra,
  listarObras,
  previstoObra,
  recebidoObra,
  salvarDiaria,
  salvarObra,
  salvarLancamento,
  salvarPrevisao,
  sobraObra,
  totalDiaria,
  type Diaria,
  type DiariaForm,
  type Obra,
  type ObraForm,
  type Previsao,
  type Lancamento,
  type LancamentoForm,
  type TipoLancamento,
} from './obras.ts'

// Aba Obras: cadastro, recebimentos, diárias, material e quanto ainda sobra do valor fechado.

const btnPrimario = 'rounded-[8px] bg-primary px-4 py-2.5 font-semibold text-background hover:bg-primary-hover disabled:opacity-50'
const btnExcluir = 'rounded-[8px] border border-border px-3 py-1.5 text-sm text-text-secondary hover:border-error hover:text-error'
const OBRA_VAZIA: ObraForm = { nome: '', endereco: '', responsavel: '', dono: '', valor: 0 }

const qtdBR = (n: number) => n.toLocaleString('pt-BR', { maximumFractionDigits: 2 })
const plural = (n: number) => `${qtdBR(n)} ${n > 1 ? 'diárias' : 'diária'}`
const semAcento = (t: string) => t.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()

export function Obras({ clientes, onErro }: { clientes: Cliente[]; onErro: (e: unknown) => void }) {
  const [obras, setObras] = useState<Obra[] | null>(null)
  const [erroLista, setErroLista] = useState('')
  const [abertaId, setAbertaId] = useState<string | null>(null)
  const [editando, setEditando] = useState<{ id?: string; form: ObraForm } | null>(null)
  const [busca, setBusca] = useState('')
  const [excluindo, setExcluindo] = useState(false) // janela de confirmação aberta

  const recarregar = useCallback(async () => {
    try {
      setObras(await listarObras())
      setErroLista('')
    } catch (e) {
      setErroLista(e instanceof Error ? e.message : 'Algo deu errado.')
    }
  }, [])
  useEffect(() => void recarregar(), [recarregar])

  const aberta = obras?.find((o) => o.id === abertaId)

  const salvar = async (form: ObraForm) => {
    const id = await salvarObra(form, editando?.id)
    await recarregar()
    setEditando(null)
    setAbertaId(id)
    window.scrollTo(0, 0)
  }

  const excluir = async (o: Obra) => {
    await excluirObra(o.id)
    setExcluindo(false)
    setAbertaId(null)
    setEditando(null)
    window.scrollTo(0, 0)
    await recarregar()
  }

  const formulario = editando && (
    <FormObra key={editando.id ?? 'nova'} inicial={editando.form} nova={!editando.id} clientes={clientes} onSalvar={salvar} onCancelar={() => setEditando(null)} />
  )

  const falhou = erroLista && (
    <div role="alert" className="mt-5 rounded-[16px] border border-error/50 bg-surface p-5 text-sm">
      <p className="text-error">{erroLista}</p>
      <button type="button" onClick={recarregar} className={`${btnBorda} mt-3`}>
        Tentar de novo
      </button>
    </div>
  )

  if (aberta) {
    const nomes = [...new Set(obras!.flatMap((o) => o.diarias.map((d) => d.trabalhador)))].sort((a, b) => a.localeCompare(b, 'pt-BR'))
    return (
      <>
        <button
          type="button"
          onClick={() => {
            setAbertaId(null)
            setEditando(null)
          }}
          className={btnBorda}
        >
          ← Todas as obras
        </button>
        {falhou}
        {formulario || (
          <>
            <div className="mt-5 flex flex-wrap items-start justify-between gap-3">
              <h1 className="min-w-0 break-words text-2xl font-semibold">{aberta.nome}</h1>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => {
                    const { nome, endereco, responsavel, dono, valor } = aberta
                    setEditando({ id: aberta.id, form: { nome, endereco, responsavel, dono, valor } })
                  }}
                  className={btnBorda}
                >
                  Editar obra
                </button>
                <button type="button" onClick={() => setExcluindo(true)} className={btnExcluir}>
                  Excluir obra
                </button>
              </div>
            </div>
            <dl className="mt-4 grid gap-x-6 gap-y-3 text-sm sm:grid-cols-3">
              {[
                ['Endereço', aberta.endereco],
                ['Responsável', aberta.responsavel],
                ['Dono', aberta.dono],
              ].map(([t, v]) => (
                <div key={t} className="min-w-0">
                  <dt className="text-text-secondary">{t}</dt>
                  <dd className="break-words">{v || '—'}</dd>
                </div>
              ))}
            </dl>
            {excluindo && <ConfirmarExclusao obra={aberta} onExcluir={() => excluir(aberta)} onFechar={() => setExcluindo(false)} />}
            <Saldo obra={aberta} />
            <PrevisaoGastos key={`p-${aberta.id}`} obra={aberta} onMudou={recarregar} />
            <Lancamentos key={`r-${aberta.id}`} tipo="recebimentos" obra={aberta} onMudou={recarregar} onErro={onErro} />
            <Diarias key={aberta.id} obra={aberta} nomes={nomes} onMudou={recarregar} onErro={onErro} />
            <Lancamentos key={`m-${aberta.id}`} tipo="materiais" obra={aberta} onMudou={recarregar} onErro={onErro} />
          </>
        )}
      </>
    )
  }

  const q = semAcento(busca.trim())
  const filtradas = (obras ?? []).filter((o) => !q || semAcento([o.nome, o.endereco, o.responsavel, o.dono].join(' ')).includes(q))

  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold">Obras</h1>
          <p className="mt-1 text-sm text-text-secondary">Lance o que recebeu, as diárias e o material, e veja quanto sobra do valor fechado.</p>
        </div>
        <button type="button" onClick={() => setEditando({ form: OBRA_VAZIA })} className={btnPrimario}>
          + Nova obra
        </button>
      </div>

      {formulario}
      {falhou}

      {obras && obras.length > 0 && (
        <input type="search" aria-label="Buscar obra" placeholder="Buscar por obra, endereço, responsável ou dono" className={`${campo} mt-5`} value={busca} onChange={(e) => setBusca(e.target.value)} />
      )}

      <ul className="mt-5 space-y-3">
        {obras === null && !erroLista && <li className="text-sm text-text-secondary">Carregando…</li>}
        {obras && filtradas.length === 0 && (
          <li className="rounded-[16px] border border-border bg-surface p-6 text-center text-sm text-text-secondary">
            {obras.length === 0 ? 'Nenhuma obra cadastrada ainda. Clique em “Nova obra”.' : 'Nada encontrado para essa busca.'}
          </li>
        )}
        {filtradas.map((o) => (
          <li key={o.id}>
            <button
              type="button"
              onClick={() => {
                setEditando(null)
                setAbertaId(o.id)
                window.scrollTo(0, 0)
              }}
              className="block w-full rounded-[16px] border border-border bg-surface p-4 text-left hover:border-primary/60"
            >
              <span className="block break-words font-semibold">{o.nome}</span>
              <span className="mt-0.5 block break-words text-sm text-text-secondary">{o.endereco}</span>
              <Valores obra={o} />
            </button>
          </li>
        ))}
      </ul>
    </>
  )
}

// ---------------------------------------------------------------
// Valor fechado, recebido, gastos (diárias e material) e sobra
// ---------------------------------------------------------------
function Valores({ obra, grande = false }: { obra: Obra; grande?: boolean }) {
  const gasto = gastoObra(obra)
  const sobra = sobraObra(obra)
  const falta = faltaReceber(obra)
  const semValor = obra.valor <= 0
  const usado = semValor ? 0 : (gasto / obra.valor) * 100
  const cor = sobra < 0 ? 'text-error' : usado >= 80 ? 'text-warning' : 'text-success'
  const barra = sobra < 0 ? 'bg-error' : usado >= 80 ? 'bg-warning' : 'bg-success'
  const num = grande ? 'text-lg sm:text-2xl' : 'text-base'
  return (
    <>
      <span className="mt-3 grid grid-cols-2 gap-x-4 gap-y-3 sm:grid-cols-3">
        <span className="block">
          <span className="block text-xs text-text-secondary">Valor fechado</span>
          <span className={`block font-heading font-semibold ${num}`}>{semValor ? 'Não informado' : brl(obra.valor)}</span>
        </span>
        <span className="block">
          <span className="block text-xs text-text-secondary">Já recebido</span>
          <span className={`block font-heading font-semibold ${num}`}>{brl(recebidoObra(obra))}</span>
        </span>
        {!semValor && (
          <span className="block">
            <span className="block text-xs text-text-secondary">{falta < 0 ? 'Recebido a mais' : 'Falta receber'}</span>
            <span className={`block font-heading font-semibold ${num}`}>{brl(Math.abs(falta))}</span>
          </span>
        )}
        <span className="block">
          <span className="block text-xs text-text-secondary">Gasto em diárias</span>
          <span className={`block font-heading font-semibold ${num}`}>{brl(gastoDiarias(obra))}</span>
        </span>
        <span className="block">
          <span className="block text-xs text-text-secondary">Gasto em material</span>
          <span className={`block font-heading font-semibold ${num}`}>{brl(gastoMaterial(obra))}</span>
        </span>
        {!semValor && (
          <span className="block">
            <span className="block text-xs text-text-secondary">{sobra < 0 ? 'Passou do valor' : 'Sobra'}</span>
            <span className={`block font-heading font-semibold ${num} ${cor}`}>{brl(Math.abs(sobra))}</span>
          </span>
        )}
      </span>
      {!semValor && (
        <span className="mt-3 block h-2 overflow-hidden rounded-full bg-border" aria-hidden="true">
          <span className={`block h-full rounded-full ${barra}`} style={{ width: `${Math.min(100, usado)}%` }} />
        </span>
      )}
    </>
  )
}

function Saldo({ obra }: { obra: Obra }) {
  const usado = obra.valor > 0 ? (gastoObra(obra) / obra.valor) * 100 : null
  return (
    <section aria-label="Saldo da obra" className="mt-5 rounded-[16px] border border-border bg-surface p-5 pt-3">
      <Valores obra={obra} grande />
      <p className="mt-2 text-sm text-text-secondary">
        {usado === null
          ? 'Toque em “Editar obra” e informe o valor fechado para ver quanto sobra.'
          : `${usado.toLocaleString('pt-BR', { maximumFractionDigits: 1 })}% do valor já foi gasto com diárias e material.`}
      </p>
    </section>
  )
}

// ---------------------------------------------------------------
// Previsão de gastos: quanto se espera gastar, ao lado do que já foi gasto
// ---------------------------------------------------------------
function PrevisaoGastos({ obra, onMudou }: { obra: Obra; onMudou: () => Promise<void> }) {
  const [f, setF] = useState<Previsao | null>(null) // null = só mostrando
  const [salvando, setSalvando] = useState(false)
  const [erro, setErro] = useState('')
  const previsto = previstoObra(obra)
  const sobraPrevista = Math.round((obra.valor - (f ? previstoObra(f) : previsto)) * 100) / 100

  const enviar = async (e: FormEvent) => {
    e.preventDefault()
    if (!f) return
    setSalvando(true)
    setErro('')
    try {
      await salvarPrevisao(obra.id, f)
      await onMudou()
      setF(null)
    } catch (err) {
      setErro(err instanceof Error ? err.message : 'Algo deu errado.')
    } finally {
      setSalvando(false)
    }
  }

  const frase = obra.valor > 0 && (
    <p className="mt-4 text-sm text-text-secondary">
      {sobraPrevista < 0 ? 'A previsão passa do valor fechado em ' : 'Se gastar o previsto, sobra '}
      <strong className={`font-heading ${sobraPrevista < 0 ? 'text-error' : 'text-success'}`}>{brl(Math.abs(sobraPrevista))}</strong>
    </p>
  )

  return (
    <section className="mt-8">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-lg font-semibold">Previsão de gastos</h2>
        {!f && previsto > 0 && (
          <button type="button" onClick={() => setF({ previstoDiarias: obra.previstoDiarias, previstoMaterial: obra.previstoMaterial })} className={btnBorda}>
            Editar previsão
          </button>
        )}
      </div>
      <div className="mt-3 rounded-[16px] border border-border bg-surface p-5">
        {f ? (
          <form onSubmit={enviar}>
            <div className="grid gap-4 sm:grid-cols-2">
              <Rotulo label="Previsto em diárias (R$)">
                <CampoValor className={campo} valor={f.previstoDiarias} onValor={(v) => setF((s) => s && { ...s, previstoDiarias: v })} />
              </Rotulo>
              <Rotulo label="Previsto em material (R$)">
                <CampoValor className={campo} valor={f.previstoMaterial} onValor={(v) => setF((s) => s && { ...s, previstoMaterial: v })} />
              </Rotulo>
            </div>
            <p className="mt-4 text-sm text-text-secondary">
              Total previsto: <span className="text-text-primary">{brl(previstoObra(f))}</span>
            </p>
            {frase}
            {erro && (
              <p role="alert" className="mt-3 text-sm text-error">
                {erro}
              </p>
            )}
            <div className="mt-4 flex gap-3">
              <button type="submit" disabled={salvando} className={btnPrimario}>
                {salvando ? 'Salvando…' : 'Salvar previsão'}
              </button>
              <button
                type="button"
                onClick={() => {
                  setF(null)
                  setErro('')
                }}
                className={`${btnBorda} px-4`}
              >
                Cancelar
              </button>
            </div>
          </form>
        ) : previsto > 0 ? (
          <>
            <div className="space-y-5">
              <LinhaPrevisao titulo="Diárias" previsto={obra.previstoDiarias} gasto={gastoDiarias(obra)} />
              <LinhaPrevisao titulo="Material" previsto={obra.previstoMaterial} gasto={gastoMaterial(obra)} />
              <LinhaPrevisao titulo="Total" previsto={previsto} gasto={gastoObra(obra)} />
            </div>
            {frase}
          </>
        ) : (
          <>
            <p className="text-sm text-text-secondary">Informe quanto espera gastar em diárias e em material para comparar com o gasto de verdade.</p>
            <button type="button" onClick={() => setF({ previstoDiarias: 0, previstoMaterial: 0 })} className={`${btnPrimario} mt-4`}>
              + Fazer previsão
            </button>
          </>
        )}
      </div>
    </section>
  )
}

function LinhaPrevisao({ titulo, previsto, gasto }: { titulo: string; previsto: number; gasto: number }) {
  const resta = Math.round((previsto - gasto) * 100) / 100 // sem sobras de ponto flutuante
  const usado = previsto > 0 ? (gasto / previsto) * 100 : gasto > 0 ? 100 : 0
  const [cor, barra] = resta < 0 ? ['text-error', 'bg-error'] : usado >= 80 ? ['text-warning', 'bg-warning'] : ['text-success', 'bg-success']
  return (
    <div>
      <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
        <h3 className="font-semibold">{titulo}</h3>
        <p className={`text-sm font-semibold ${cor}`}>
          {resta < 0 ? 'Passou ' : 'Ainda pode gastar '}
          {brl(Math.abs(resta))}
        </p>
      </div>
      <p className="mt-0.5 text-sm text-text-secondary">
        Gastou <span className="text-text-primary">{brl(gasto)}</span> de <span className="text-text-primary">{brl(previsto)}</span> previstos
      </p>
      <div className="mt-2 h-2 overflow-hidden rounded-full bg-border" aria-hidden="true">
        <div className={`h-full rounded-full ${barra}`} style={{ width: `${Math.min(100, usado)}%` }} />
      </div>
    </div>
  )
}

// ---------------------------------------------------------------
// Excluir a obra: só libera depois de digitar o nome dela
// ---------------------------------------------------------------
// Maiúsculas, acentos e espaços a mais não impedem (o teclado do celular muda isso sozinho).
const mesmoNome = (a: string, b: string) => {
  const limpo = (t: string) => semAcento(t).trim().replace(/\s+/g, ' ')
  return limpo(a) === limpo(b)
}

function ConfirmarExclusao({ obra, onExcluir, onFechar }: { obra: Obra; onExcluir: () => Promise<void>; onFechar: () => void }) {
  const janela = useRef<HTMLDialogElement>(null)
  const [texto, setTexto] = useState('')
  const [apagando, setApagando] = useState(false)
  const [erro, setErro] = useState('')
  useEffect(() => janela.current?.showModal(), [])

  const confere = mesmoNome(texto, obra.nome)
  const itens = [
    [obra.recebimentos.length, 'recebimento(s)'],
    [obra.diarias.length, 'lançamento(s) de diária'],
    [obra.materiais.length, 'lançamento(s) de material'],
  ].filter(([n]) => n)

  const enviar = async (e: FormEvent) => {
    e.preventDefault()
    if (!confere || apagando) return
    setApagando(true)
    setErro('')
    try {
      await onExcluir()
    } catch (err) {
      setErro(err instanceof Error ? err.message : 'Algo deu errado.')
      setApagando(false)
    }
  }

  return (
    <dialog ref={janela} onClose={onFechar} aria-labelledby="titulo-excluir" className="m-auto w-[calc(100%-2.5rem)] max-w-md rounded-[16px] border border-error/50 bg-surface p-5 text-text-primary backdrop:bg-black/70">
      <form onSubmit={enviar}>
        <h2 id="titulo-excluir" className="text-lg font-semibold">
          Deseja realmente excluir esta obra?
        </h2>
        <p className="mt-3 text-sm text-text-secondary">Você estará excluindo:</p>
        <p className="mt-1 break-words font-heading text-xl font-semibold text-error">{obra.nome}</p>
        <p className="mt-3 text-sm text-text-secondary">
          {itens.length > 0 && `Também serão apagados: ${itens.map((i) => i.join(' ')).join(', ')}. `}
          Isso não pode ser desfeito.
        </p>
        <Rotulo label="Digite o nome da obra para confirmar" className="mt-4">
          <input autoFocus autoComplete="off" className={campo} value={texto} onChange={(e) => setTexto(e.target.value)} />
        </Rotulo>
        {erro && (
          <p role="alert" className="mt-3 text-sm text-error">
            {erro}
          </p>
        )}
        <div className="mt-5 flex flex-wrap gap-3">
          <button type="submit" disabled={!confere || apagando} className="rounded-[8px] bg-error px-4 py-2.5 font-semibold text-background disabled:cursor-not-allowed disabled:opacity-40">
            {apagando ? 'Excluindo…' : 'Confirmar exclusão'}
          </button>
          <button type="button" onClick={() => janela.current?.close()} className={`${btnBorda} px-4`}>
            Cancelar
          </button>
        </div>
      </form>
    </dialog>
  )
}

// ---------------------------------------------------------------
// Cadastro da obra
// ---------------------------------------------------------------
function FormObra(p: { inicial: ObraForm; nova: boolean; clientes: Cliente[]; onSalvar: (f: ObraForm) => Promise<void>; onCancelar: () => void }) {
  const [f, setF] = useState(p.inicial)
  const [salvando, setSalvando] = useState(false)
  const [erro, setErro] = useState('')
  const set = (k: Exclude<keyof ObraForm, 'valor'>, v: string) => setF((s) => ({ ...s, [k]: v }))

  const enviar = async (e: FormEvent) => {
    e.preventDefault()
    if (!f.nome.trim() || !f.endereco.trim()) return setErro('Preencha o nome e o endereço da obra.')
    setSalvando(true)
    setErro('')
    try {
      await p.onSalvar(f)
    } catch (err) {
      setErro(err instanceof Error ? err.message : 'Algo deu errado.')
      setSalvando(false)
    }
  }

  return (
    <form onSubmit={enviar} className="mt-5 rounded-[16px] border border-primary/40 bg-surface p-5">
      <h2 className="font-semibold">{p.nova ? 'Nova obra' : 'Editar obra'}</h2>
      <div className="mt-4 grid gap-4 sm:grid-cols-2">
        <Rotulo label="Nome da obra" obrigatorio className="sm:col-span-2">
          <input required autoFocus maxLength={150} className={campo} value={f.nome} onChange={(e) => set('nome', e.target.value)} />
        </Rotulo>
        <Rotulo label="Endereço" obrigatorio className="sm:col-span-2">
          <input required maxLength={300} placeholder="Rua, número, bairro, cidade" className={campo} value={f.endereco} onChange={(e) => set('endereco', e.target.value)} />
        </Rotulo>
        <Rotulo label="Responsável pela obra">
          <input maxLength={150} className={campo} value={f.responsavel} onChange={(e) => set('responsavel', e.target.value)} />
        </Rotulo>
        <Rotulo label="Nome do dono">
          <input maxLength={150} list="obra-donos" className={campo} value={f.dono} onChange={(e) => set('dono', e.target.value)} />
        </Rotulo>
        <Rotulo label="Valor fechado (R$)">
          <CampoValor className={campo} valor={f.valor} onValor={(v) => setF((s) => ({ ...s, valor: v }))} />
        </Rotulo>
      </div>
      <datalist id="obra-donos">
        {p.clientes.map((c) => (
          <option key={c.id} value={c.nome} />
        ))}
      </datalist>
      {erro && (
        <p role="alert" className="mt-3 text-sm text-error">
          {erro}
        </p>
      )}
      <div className="mt-4 flex gap-3">
        <button type="submit" disabled={salvando} className={btnPrimario}>
          {salvando ? 'Salvando…' : 'Salvar obra'}
        </button>
        <button type="button" onClick={p.onCancelar} className={`${btnBorda} px-4`}>
          Cancelar
        </button>
      </div>
    </form>
  )
}

// ---------------------------------------------------------------
// Diárias da obra
// ---------------------------------------------------------------
const diariaVazia = (): DiariaForm => ({ data: hoje(), trabalhador: '', quantidade: 1, valor: 0, observacao: '' })

function Diarias({ obra, nomes, onMudou, onErro }: { obra: Obra; nomes: string[]; onMudou: () => Promise<void>; onErro: (e: unknown) => void }) {
  const [f, setF] = useState<DiariaForm>(diariaVazia)
  const [id, setId] = useState<string | undefined>()
  const [salvando, setSalvando] = useState(false)
  const [erro, setErro] = useState('')
  const [feito, setFeito] = useState('')
  const set = <K extends keyof DiariaForm>(k: K, v: DiariaForm[K]) => {
    setF((s) => ({ ...s, [k]: v }))
    setFeito('')
  }

  const enviar = async (e: FormEvent) => {
    e.preventDefault()
    if (!f.trabalhador.trim()) return setErro('Informe quem trabalhou.')
    if (!f.data) return setErro('Informe a data.')
    if (!(f.quantidade > 0)) return setErro('A quantidade precisa ser maior que zero.')
    if (!(f.valor > 0)) return setErro('Informe o valor da diária.')
    setSalvando(true)
    setErro('')
    try {
      await salvarDiaria(obra.id, f, id)
      setFeito(id ? 'Diária atualizada.' : `Diária de ${f.trabalhador.trim()} lançada: ${brl(totalDiaria(f))}.`)
      // mantém a data para lançar a equipe do mesmo dia em sequência
      setF({ ...diariaVazia(), data: id ? hoje() : f.data })
      setId(undefined)
      await onMudou()
    } catch (err) {
      setErro(err instanceof Error ? err.message : 'Algo deu errado.')
    } finally {
      setSalvando(false)
    }
  }

  const editar = (d: Diaria) => {
    setId(d.id)
    setErro('')
    setFeito('')
    setF({ data: d.data, trabalhador: d.trabalhador, quantidade: d.quantidade, valor: d.valor, observacao: d.observacao })
    document.getElementById('form-diaria')?.scrollIntoView({ block: 'center' })
  }

  const excluir = async (d: Diaria) => {
    if (!confirm(`Excluir a diária de ${d.trabalhador} do dia ${dataBR(d.data)} (${brl(totalDiaria(d))})? Isso não pode ser desfeito.`)) return
    try {
      await excluirDiaria(d.id)
      if (id === d.id) {
        setId(undefined)
        setF(diariaVazia())
      }
      setFeito('')
      await onMudou()
    } catch (err) {
      onErro(err)
    }
  }

  const total = obra.diarias.reduce((s, d) => s + d.quantidade, 0)

  return (
    <section className="mt-8">
      <h2 className="text-lg font-semibold">Diárias</h2>

      <form id="form-diaria" onSubmit={enviar} noValidate className="mt-3 rounded-[16px] border border-border bg-surface p-5">
        <h3 className="font-semibold">{id ? 'Editar diária' : 'Lançar diária'}</h3>
        <div className="mt-4 grid grid-cols-2 gap-4 sm:grid-cols-4">
          <Rotulo label="Quem trabalhou" obrigatorio className="col-span-2">
            <input maxLength={150} list="obra-equipe" className={campo} value={f.trabalhador} onChange={(e) => set('trabalhador', e.target.value)} />
          </Rotulo>
          <Rotulo label="Data" obrigatorio className="col-span-2">
            <input type="date" className={campo} value={f.data} onChange={(e) => set('data', e.target.value)} />
          </Rotulo>
          <Rotulo label="Quantidade" obrigatorio>
            <input type="number" inputMode="decimal" min={0.5} max={999} step="0.5" className={campo} value={f.quantidade || ''} onChange={(e) => set('quantidade', Number(e.target.value) || 0)} />
          </Rotulo>
          <Rotulo label="Valor (R$)" obrigatorio>
            <CampoValor className={campo} valor={f.valor} onValor={(v) => set('valor', v)} />
          </Rotulo>
          <Rotulo label="Observação" className="col-span-2">
            <input maxLength={300} className={campo} value={f.observacao} onChange={(e) => set('observacao', e.target.value)} />
          </Rotulo>
        </div>
        <datalist id="obra-equipe">
          {nomes.map((n) => (
            <option key={n} value={n} />
          ))}
        </datalist>
        <p className="mt-3 text-sm text-text-secondary">
          Meia diária: use 0,5. {f.valor > 0 && f.quantidade > 0 && <span className="text-text-primary">Este lançamento: {brl(totalDiaria(f))}</span>}
        </p>
        {erro && (
          <p role="alert" className="mt-3 text-sm text-error">
            {erro}
          </p>
        )}
        {feito && (
          <p role="status" className="mt-3 text-sm text-success">
            {feito}
          </p>
        )}
        <div className="mt-4 flex gap-3">
          <button type="submit" disabled={salvando} className={btnPrimario}>
            {salvando ? 'Salvando…' : id ? 'Salvar diária' : '+ Lançar diária'}
          </button>
          {id && (
            <button
              type="button"
              onClick={() => {
                setId(undefined)
                setErro('')
                setF(diariaVazia())
              }}
              className={`${btnBorda} px-4`}
            >
              Cancelar
            </button>
          )}
        </div>
      </form>

      <p className="mt-5 text-sm text-text-secondary">{total > 0 ? `${plural(total)} nesta obra` : 'Nenhuma diária lançada ainda.'}</p>
      <ul className="mt-3 space-y-2">
        {obra.diarias.map((d) => (
          <li key={d.id} className="flex flex-wrap items-center justify-between gap-3 rounded-[8px] border border-border bg-surface px-4 py-3">
            <div className="min-w-0">
              <p className="break-words font-medium">{d.trabalhador}</p>
              <p className="text-sm text-text-secondary">
                {dataBR(d.data)} · {qtdBR(d.quantidade)} × {brl(d.valor)}
              </p>
              {d.observacao && <p className="break-words text-sm text-text-secondary">{d.observacao}</p>}
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <span className="mr-2 font-heading text-primary">{brl(totalDiaria(d))}</span>
              <button type="button" onClick={() => editar(d)} aria-label={`Editar diária de ${d.trabalhador}, ${dataBR(d.data)}`} className={btnBorda}>
                Editar
              </button>
              <button type="button" onClick={() => excluir(d)} aria-label={`Excluir diária de ${d.trabalhador}, ${dataBR(d.data)}`} className={btnExcluir}>
                Excluir
              </button>
            </div>
          </li>
        ))}
      </ul>
    </section>
  )
}

// ---------------------------------------------------------------
// Lançamentos simples: recebimentos ("recebi X") e material comprado
// ---------------------------------------------------------------
const TEXTOS = {
  recebimentos: { titulo: 'Recebimentos', um: 'recebimento', valor: 'Recebi (R$)', obs: 'Observação', exemplo: 'Ex.: entrada, 2ª parcela', vazio: 'Nenhum recebimento lançado ainda.', sinal: '+', cor: 'text-success' },
  materiais: { titulo: 'Material', um: 'material', valor: 'Valor (R$)', obs: 'O que comprou', exemplo: 'Ex.: cabos e disjuntores', vazio: 'Nenhum material lançado ainda.', sinal: '−', cor: 'text-primary' },
} as const

const lancamentoVazio = (): LancamentoForm => ({ data: hoje(), valor: 0, observacao: '' })

function Lancamentos({ tipo, obra, onMudou, onErro }: { tipo: TipoLancamento; obra: Obra; onMudou: () => Promise<void>; onErro: (e: unknown) => void }) {
  const t = TEXTOS[tipo]
  const idForm = `form-${tipo}`
  const lista = obra[tipo]
  const [f, setF] = useState<LancamentoForm>(lancamentoVazio)
  const [id, setId] = useState<string | undefined>()
  const [salvando, setSalvando] = useState(false)
  const [erro, setErro] = useState('')
  const [feito, setFeito] = useState('')
  const set = <K extends keyof LancamentoForm>(k: K, v: LancamentoForm[K]) => {
    setF((s) => ({ ...s, [k]: v }))
    setFeito('')
  }
  const limpar = () => {
    setId(undefined)
    setErro('')
    setF(lancamentoVazio())
  }

  const enviar = async (e: FormEvent) => {
    e.preventDefault()
    if (!(f.valor > 0)) return setErro('Informe o valor.')
    if (!f.data) return setErro('Informe a data.')
    if (tipo === 'materiais' && !f.observacao.trim()) return setErro('Informe o que comprou.')
    setSalvando(true)
    setErro('')
    try {
      await salvarLancamento(tipo, obra.id, f, id)
      setFeito(id ? 'Lançamento atualizado.' : `Lançado: ${brl(f.valor)}.`)
      limpar()
      await onMudou()
    } catch (err) {
      setErro(err instanceof Error ? err.message : 'Algo deu errado.')
    } finally {
      setSalvando(false)
    }
  }

  const editar = (r: Lancamento) => {
    setId(r.id)
    setErro('')
    setFeito('')
    setF({ data: r.data, valor: r.valor, observacao: r.observacao })
    document.getElementById(idForm)?.scrollIntoView({ block: 'center' })
  }

  const excluir = async (r: Lancamento) => {
    if (!confirm(`Excluir este ${t.um} de ${brl(r.valor)} do dia ${dataBR(r.data)}? Isso não pode ser desfeito.`)) return
    try {
      await excluirLancamento(tipo, r.id)
      if (id === r.id) limpar()
      setFeito('')
      await onMudou()
    } catch (err) {
      onErro(err)
    }
  }

  return (
    <section className="mt-8">
      <h2 className="text-lg font-semibold">{t.titulo}</h2>
      <form id={idForm} onSubmit={enviar} noValidate className="mt-3 rounded-[16px] border border-border bg-surface p-5">
        <h3 className="font-semibold">{id ? 'Editar' : 'Lançar'} {t.um}</h3>
        <div className="mt-4 grid grid-cols-2 gap-4 sm:grid-cols-4">
          <Rotulo label={t.valor} obrigatorio>
            <CampoValor className={campo} valor={f.valor} onValor={(v) => set('valor', v)} />
          </Rotulo>
          <Rotulo label="Data" obrigatorio>
            <input type="date" className={campo} value={f.data} onChange={(e) => set('data', e.target.value)} />
          </Rotulo>
          <Rotulo label={t.obs} obrigatorio={tipo === 'materiais'} className="col-span-2">
            <input maxLength={300} placeholder={t.exemplo} className={campo} value={f.observacao} onChange={(e) => set('observacao', e.target.value)} />
          </Rotulo>
        </div>
        {erro && (
          <p role="alert" className="mt-3 text-sm text-error">
            {erro}
          </p>
        )}
        {feito && (
          <p role="status" className="mt-3 text-sm text-success">
            {feito}
          </p>
        )}
        <div className="mt-4 flex gap-3">
          <button type="submit" disabled={salvando} className={btnPrimario}>
            {salvando ? 'Salvando…' : `${id ? 'Salvar' : '+ Lançar'} ${t.um}`}
          </button>
          {id && (
            <button type="button" onClick={limpar} className={`${btnBorda} px-4`}>
              Cancelar
            </button>
          )}
        </div>
      </form>

      {lista.length === 0 && <p className="mt-5 text-sm text-text-secondary">{t.vazio}</p>}
      <ul className="mt-3 space-y-2">
        {lista.map((r) => (
          <li key={r.id} className="flex flex-wrap items-center justify-between gap-3 rounded-[8px] border border-border bg-surface px-4 py-3">
            <div className="min-w-0">
              <p className={`font-heading font-semibold ${t.cor}`}>{t.sinal} {brl(r.valor)}</p>
              <p className="break-words text-sm text-text-secondary">{[dataBR(r.data), r.observacao].filter(Boolean).join(' · ')}</p>
            </div>
            <div className="flex gap-2">
              <button type="button" onClick={() => editar(r)} aria-label={`Editar ${t.um} de ${brl(r.valor)}, ${dataBR(r.data)}`} className={btnBorda}>
                Editar
              </button>
              <button type="button" onClick={() => excluir(r)} aria-label={`Excluir ${t.um} de ${brl(r.valor)}, ${dataBR(r.data)}`} className={btnExcluir}>
                Excluir
              </button>
            </div>
          </li>
        ))}
      </ul>
    </section>
  )
}
