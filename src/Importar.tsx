import { useRef } from 'react'

// Importar um orçamento em PDF feito em outro modelo.

export type Importado = { arquivo: string; achou: string[]; conferir: string[]; texto: string }

export function BotaoImportar({ onEscolher, lendo }: { onEscolher: (f: File) => void; lendo: boolean }) {
  const ref = useRef<HTMLInputElement>(null)
  return (
    <>
      <input
        ref={ref}
        type="file"
        accept="application/pdf,.pdf"
        className="hidden"
        aria-label="Escolher PDF de orçamento"
        onChange={(e) => {
          const f = e.target.files?.[0]
          e.target.value = '' // permite escolher o mesmo arquivo de novo
          if (f) onEscolher(f)
        }}
      />
      <button
        type="button"
        disabled={lendo}
        onClick={() => ref.current?.click()}
        className="rounded-[8px] border border-primary/60 px-4 py-2.5 font-semibold text-primary hover:bg-primary/10 disabled:opacity-50"
      >
        {lendo ? 'Lendo o PDF…' : 'Importar PDF'}
      </button>
    </>
  )
}

export function AvisoImportado({ i }: { i: Importado }) {
  return (
    <section role="status" className="rounded-[16px] border border-primary/60 bg-surface p-5">
      <h2 className="text-lg font-semibold">Confira antes de salvar</h2>
      <p className="mt-1 break-words text-sm text-text-secondary">
        Preenchi a partir de “{i.arquivo}”. Ainda não está salvo.
        {i.achou.length > 0 && <> Encontrei: {i.achou.join(', ')}.</>}
      </p>
      {i.conferir.length > 0 && (
        <ul className="mt-3 list-disc space-y-1 pl-5 text-sm text-warning">
          {i.conferir.map((c) => (
            <li key={c}>{c}</li>
          ))}
        </ul>
      )}
      <details className="mt-3 rounded-[8px] border border-border px-3 py-2 text-sm">
        <summary className="min-h-7 cursor-pointer text-text-secondary">Ver o texto do PDF para comparar</summary>
        <pre className="mt-2 max-h-80 overflow-auto whitespace-pre-wrap break-words font-body text-xs leading-relaxed text-text-secondary">{i.texto}</pre>
      </details>
    </section>
  )
}
