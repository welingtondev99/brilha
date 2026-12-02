import { StrictMode, Suspense, lazy, useEffect, useState } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App.tsx'

// O painel de orçamentos carrega só quando alguém abre /#/admin (não pesa no site público).
const Admin = lazy(() => import('./AdminApp.tsx'))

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
