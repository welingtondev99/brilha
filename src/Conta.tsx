import { useState } from 'react'
import type { EnvioWhats } from './pdf.ts'

// Peças compartilhadas pelas telas do painel.

const btnTopo =
  'inline-flex min-h-11 items-center justify-center gap-1.5 rounded-[8px] border border-border px-3 text-sm text-text-secondary hover:border-primary hover:text-primary'

// Sair desconecta a conta neste aparelho: pede confirmação para não sair sem querer.
export const confirmarSaida = () =>
  confirm('Deseja realmente sair da conta?\n\nVocê vai precisar digitar o e-mail e a senha de novo neste aparelho.')

// "Ver site" e "Sair", do mesmo jeito em todas as telas
export function AcoesConta({ onSair, className = '' }: { onSair?: () => void; className?: string }) {
  return (
    <div className={`flex items-center gap-2 ${className}`}>
      <a href="./" className={btnTopo}>
        Ver site
      </a>
      {onSair && (
        <button type="button" onClick={() => confirmarSaida() && onSair()} className={btnTopo}>
          Sair
        </button>
      )}
    </div>
  )
}

type Msg = { ok: boolean; texto: string } | null

// Envio do PDF pelo WhatsApp. Se o navegador exigir um toque novo para compartilhar
// (acontece quando gerar o PDF demora), aparece o botão "Abrir no WhatsApp".
export function useEnvioWhats() {
  const [pendente, setPendente] = useState<EnvioWhats | null>(null)
  const [msg, setMsg] = useState<Msg>(null)

  const concluir = (r: Awaited<ReturnType<EnvioWhats['enviar']>>) =>
    setMsg(
      r === 'enviado'
        ? { ok: true, texto: 'PDF enviado.' }
        : r === 'baixado'
          ? { ok: true, texto: 'PDF baixado. Na conversa do WhatsApp que abriu, anexe o arquivo baixado.' }
          : null,
    )
  const falhou = () => setMsg({ ok: false, texto: 'Não foi possível compartilhar. Use "Baixar PDF" e envie o arquivo.' })

  const tentar = async (e: EnvioWhats) => {
    try {
      concluir(await e.enviar())
    } catch (err) {
      if (err instanceof DOMException && err.name === 'NotAllowedError') setPendente(e)
      else falhou()
    }
  }

  const enviar = async (preparar: () => Promise<EnvioWhats>) => {
    setMsg(null)
    setPendente(null)
    let e: EnvioWhats
    try {
      e = await preparar()
    } catch {
      setMsg({ ok: false, texto: 'Não foi possível gerar o PDF.' })
      return
    }
    await tentar(e)
  }

  const confirmar = () => {
    const e = pendente
    setPendente(null)
    if (e) void tentar(e) // chamado direto no toque: o navegador libera o compartilhamento
  }

  return { enviar, pendente, msg, confirmar, fechar: () => (setPendente(null), setMsg(null)) }
}

export function AvisoEnvio({ envio, flutuante = false }: { envio: ReturnType<typeof useEnvioWhats>; flutuante?: boolean }) {
  if (!envio.pendente && !envio.msg) return null
  const caixa = flutuante
    ? 'fixed inset-x-4 bottom-4 z-50 mx-auto max-w-md rounded-[12px] border border-border bg-surface-elevated p-4 shadow-2xl'
    : 'mt-3 rounded-[8px] border border-border bg-background p-3'
  return (
    <div className={caixa} role="status">
      {envio.pendente ? (
        <>
          <p className="text-sm">PDF pronto: {envio.pendente.nome}</p>
          <div className="mt-3 flex gap-2">
            <button type="button" onClick={envio.confirmar} className="min-h-11 flex-1 rounded-[8px] bg-success px-4 font-semibold text-background">
              Abrir no WhatsApp
            </button>
            <button type="button" onClick={envio.fechar} className="min-h-11 rounded-[8px] border border-border px-3 text-sm text-text-secondary">
              Cancelar
            </button>
          </div>
        </>
      ) : (
        envio.msg && (
          <div className="flex items-start justify-between gap-3">
            <p className={`text-sm ${envio.msg.ok ? 'text-success' : 'text-error'}`}>{envio.msg.texto}</p>
            {flutuante && (
              <button type="button" onClick={envio.fechar} aria-label="Fechar aviso" className="text-text-secondary hover:text-text-primary">
                ✕
              </button>
            )}
          </div>
        )
      )}
    </div>
  )
}
