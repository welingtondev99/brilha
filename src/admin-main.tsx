import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import AdminApp from './AdminApp.tsx'

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <AdminApp />
  </StrictMode>,
)

// Service worker do painel (só no site publicado): deixa instalar como aplicativo
// e abre a "casca" do painel mais rápido. Os dados do Supabase nunca são guardados
// em cache: sempre vêm da internet, com login.
if (import.meta.env.PROD && 'serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('./sw-admin.js', { scope: './admin' }).catch(() => {})
  })
}
