import { StrictMode, Suspense, lazy, useEffect, useState } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App.tsx'

// O painel de orçamentos carrega só quando alguém abre /#/admin (não pesa no site público).
// Se o site foi atualizado enquanto a página antiga estava aberta, o arquivo antigo do painel
// não existe mais: recarrega uma vez para pegar a versão nova (sem entrar em loop).
const Admin = lazy(() =>
  import('./AdminApp.tsx')
    .then((m) => {
      sessionStorage.removeItem('brilha-recarregou')
      return m
    })
    .catch((e) => {
      if (!sessionStorage.getItem('brilha-recarregou')) {
        sessionStorage.setItem('brilha-recarregou', '1')
        location.reload()
        return new Promise<never>(() => {})
      }
      throw e
    }),
)

function Root() {
  const [admin, setAdmin] = useState(() => location.hash.startsWith('#/admin'))
  useEffect(() => {
    const on = () => setAdmin(location.hash.startsWith('#/admin'))
    window.addEventListener('hashchange', on)
    return () => window.removeEventListener('hashchange', on)
  }, [])
  return admin ? (
    <Suspense fallback={null}>
      <Admin />
    </Suspense>
  ) : (
    <App />
  )
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <Root />
  </StrictMode>,
)
