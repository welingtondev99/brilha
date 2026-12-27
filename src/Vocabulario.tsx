import { useEffect, useState, useSyncExternalStore } from 'react'
import {
  adicionarPalavra,
  assinar,
  desconhecidas,
  fecharAviso,
  lerAviso,
  lerVersao,
  lerVocab,
  ligarDicionario,
  manterOriginal,
  removerPalavra,
  voltarACorrigir,
} from './corretor.ts'

// Parte visível do corretor no painel: aviso de correção, palavras novas e vocabulário.

let carregando = false
export function useDicionario() {
  useEffect(() => {
    if (carregando) return
    carregando = true
    // Internet ruim: tenta de novo (5 s, 10 s, 20 s… até 1 min) e assim que a conexão voltar.
    // Enquanto isso vale a lista curta.
    let espera = 5000
    const carregar = () =>
      import('./dicionario.ts')
        .then((m) => m.carregarDicionario())
        .then(ligarDicionario)
        .catch(() => {
          const denovo = () => {
            window.clearTimeout(t)
            window.removeEventListener('online', denovo)
            void carregar()
          }
          const t = window.setTimeout(denovo, espera)
          window.addEventListener('online', denovo)
          espera = Math.min(espera * 2, 60000)
        })
    void carregar()
  }, [])
}

const botao = 'min-h-10 rounded-[8px] border border-primary/60 px-3 text-sm text-primary hover:bg-primary/10'
// não deixa o toque no botão tirar o foco do campo (o teclado do celular fecharia)
const semFoco = (e: { preventDefault: () => void }) => e.preventDefault()

export function AvisoCorretor() {
  const aviso = useSyncExternalStore(assinar, lerAviso)
  const [base, setBase] = useState(0)

  useEffect(() => {
    if (!aviso) return
    const t = window.setTimeout(fecharAviso, 9000)
    return () => window.clearTimeout(t)
  }, [aviso])
  useEffect(() => fecharAviso, [])

  // fica acima do teclado do celular
  useEffect(() => {
    const vv = window.visualViewport
    if (!vv) return
    const medir = () => setBase(Math.max(0, window.innerHeight - vv.offsetTop - vv.height))
    medir()
    vv.addEventListener('resize', medir)
    vv.addEventListener('scroll', medir)
    return () => {
      vv.removeEventListener('resize', medir)
      vv.removeEventListener('scroll', medir)
    }
  }, [])

  if (!aviso) return null
  return (
    <div
      role="status"
      onMouseDown={semFoco}
      style={{ bottom: base + 12 }}
      className="fixed inset-x-3 z-50 mx-auto max-h-48 max-w-md overflow-y-auto rounded-[12px] border border-border bg-surface-elevated p-3 shadow-2xl"
    >
      <div className="flex items-start justify-between gap-3">
        <ul className="min-w-0 flex-1 space-y-2">
          {aviso.trocas.map((t) => (
            <li key={t.de} className="flex flex-wrap items-center justify-between gap-2 text-sm">
              {aviso.tipo === 'corrigiu' ? (
                <>
                  <span className="min-w-0 break-words">
                    <s className="text-text-secondary">{t.de}</s> → {t.para}
                  </span>
                  <button type="button" onClick={() => manterOriginal(t)} className={botao}>
                    Manter “{t.de}”
                  </button>
                </>
              ) : (
                <>
                  <span className="min-w-0 break-words">Mantive “{t.de}” e guardei no seu vocabulário.</span>
                  <button type="button" onClick={() => voltarACorrigir(t)} className={botao}>
                    Trocar por “{t.para}”
                  </button>
                </>
              )}
            </li>
          ))}
        </ul>
        <button type="button" onClick={fecharAviso} aria-label="Fechar aviso" className="min-h-10 px-2 text-text-secondary hover:text-text-primary">
          ✕
        </button>
      </div>
    </div>
  )
}

// Vocabulário da pessoa + palavras do texto que o dicionário não conhece
export function Vocabulario({ texto }: { texto: string }) {
  useSyncExternalStore(assinar, lerVersao)
  const [nova, setNova] = useState('')
  const minhas = [...lerVocab()].sort((a, b) => a.localeCompare(b, 'pt-BR'))
  const fora = desconhecidas(texto).slice(0, 8)
  const incluir = () => {
    nova.split(/[\s,;]+/).forEach(adicionarPalavra)
    setNova('')
  }
  return (
    <div className="space-y-3 text-sm">
      {fora.length > 0 && (
        <div>
          <p className="text-xs text-text-secondary">Não estão no dicionário. Se estiverem certas, toque para adicionar ao seu vocabulário:</p>
          <div className="mt-2 flex flex-wrap gap-2">
            {fora.map((p) => (
              <button key={p} type="button" onClick={() => adicionarPalavra(p)} className={botao}>
                + {p}
              </button>
            ))}
          </div>
        </div>
      )}
      <details className="rounded-[8px] border border-border px-3 py-2">
        <summary className="min-h-7 cursor-pointer text-text-secondary">Meu vocabulário ({minhas.length})</summary>
        <p className="mt-2 text-xs text-text-secondary">O corretor nunca mexe nestas palavras.</p>
        <div className="mt-3 flex gap-2">
          <input
            aria-label="Nova palavra do vocabulário"
            className="min-w-0 flex-1 rounded-[8px] border border-border bg-background px-3 py-2 text-sm focus:border-primary focus:outline-none"
            placeholder="Escreva uma palavra"
            maxLength={200}
            value={nova}
            onChange={(e) => setNova(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault()
                incluir()
              }
            }}
          />
          <button type="button" onClick={incluir} disabled={!nova.trim()} className={`${botao} disabled:opacity-40`}>
            Adicionar
          </button>
        </div>
        <ul className="mt-3 flex flex-wrap gap-2">
          {minhas.map((p) => (
            <li key={p} className="flex items-center rounded-[8px] border border-border pl-3">
              {p}
              <button type="button" onClick={() => removerPalavra(p)} aria-label={`Remover ${p} do vocabulário`} className="min-h-10 px-3 text-text-secondary hover:text-error">
                ✕
              </button>
            </li>
          ))}
        </ul>
      </details>
    </div>
  )
}
