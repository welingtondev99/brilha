import { useEffect, useState, type FormEvent } from 'react'
import type { Session } from '@supabase/supabase-js'
import { supabase } from './supabase.ts'
import Painel from './Painel.tsx'

// Porta de entrada do painel (admin.html).
//  - Com Supabase conectado: pede login e guarda tudo na nuvem.
//  - Sem as chaves: "modo local" - sem login, dados só neste navegador (bom para testar).

const campo =
  'w-full rounded-[8px] border border-border bg-background px-3 py-2.5 text-sm text-text-primary focus:border-primary focus:outline-none'

export default function AdminApp() {
  return supabase ? <Nuvem /> : <Local />
}

function Local() {
  return (
    <>
      <div className="bg-warning/15 px-5 py-2 text-center text-xs text-warning">
        Modo local: o Supabase ainda não está conectado. Tudo o que você cadastrar fica só neste navegador e pode se perder se os dados do navegador forem limpos. Veja supabase/LEIAME.md.
      </div>
      <Painel />
    </>
  )
}

// ---------------------------------------------------------------
// Modo nuvem (Supabase)
// ---------------------------------------------------------------
function Nuvem() {
  const sb = supabase!
  const [sessao, setSessao] = useState<Session | null | undefined>(undefined)

  useEffect(() => {
    sb.auth.getSession().then(({ data }) => setSessao(data.session))
    const { data } = sb.auth.onAuthStateChange((_ev, s) => setSessao(s))
    return () => data.subscription.unsubscribe()
  }, [sb])

  if (sessao === undefined) return <Carregando />
  if (!sessao) return <Login />
  return <Painel onSair={() => sb.auth.signOut()} />
}

function Carregando() {
  return <div className="grid min-h-screen place-items-center bg-background text-sm text-text-secondary">Carregando…</div>
}

function Login() {
  const [email, setEmail] = useState('')
  const [senha, setSenha] = useState('')
  const [erro, setErro] = useState('')
  const [entrando, setEntrando] = useState(false)

  const entrar = async (e: FormEvent) => {
    e.preventDefault()
    setEntrando(true)
    setErro('')
    const { error } = await supabase!.auth.signInWithPassword({ email: email.trim(), password: senha })
    if (error) setErro('E-mail ou senha incorretos.')
    setEntrando(false)
  }

  return (
    <div className="grid min-h-screen place-items-center bg-background px-5 text-text-primary">
      <form onSubmit={entrar} className="w-full max-w-sm rounded-[16px] border border-border bg-surface p-6">
        <img src={`${import.meta.env.BASE_URL}logo-256.webp`} alt="Brilha" className="mx-auto h-16 w-auto" />
        <h1 className="mt-4 text-center text-lg font-semibold">Painel de orçamentos</h1>
        <label className="mt-6 block">
          <span className="mb-1.5 block font-technical text-[11px] uppercase tracking-wider text-text-secondary">E-mail<span className="ml-0.5 text-error" aria-hidden="true">*</span></span>
          <input type="email" required autoComplete="username" className={campo} value={email} onChange={(e) => setEmail(e.target.value)} />
        </label>
        <label className="mt-4 block">
          <span className="mb-1.5 block font-technical text-[11px] uppercase tracking-wider text-text-secondary">Senha<span className="ml-0.5 text-error" aria-hidden="true">*</span></span>
          <input type="password" required autoComplete="current-password" className={campo} value={senha} onChange={(e) => setSenha(e.target.value)} />
        </label>
        {erro && (
          <p role="alert" className="mt-3 text-sm text-error">
            {erro}
          </p>
        )}
        <button
          type="submit"
          disabled={entrando}
          className="mt-5 w-full rounded-[8px] bg-primary px-4 py-3 font-semibold text-background hover:bg-primary-hover disabled:opacity-50"
        >
          {entrando ? 'Entrando…' : 'Entrar'}
        </button>
        <a
          href="./"
          className="mt-3 flex min-h-11 w-full items-center justify-center rounded-[8px] border border-border text-sm text-text-secondary hover:border-primary hover:text-primary"
        >
          Ver site
        </a>
      </form>
    </div>
  )
}

