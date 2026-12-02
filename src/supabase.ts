import { createClient } from '@supabase/supabase-js'

// As duas chaves ficam em site/.env.local (veja .env.example).
// A chave "anon" é pública por natureza: quem protege os dados é o login + as regras (RLS) do banco.
// .trim(): uma quebra de linha colada junto com a chave invalidaria a conexão
const url = (import.meta.env.VITE_SUPABASE_URL as string | undefined)?.trim()
const anon = (import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined)?.trim()

// Sem as chaves, o painel continua funcionando em "modo local" (sem salvar na nuvem).
export const supabase = url && anon ? createClient(url, anon) : null
