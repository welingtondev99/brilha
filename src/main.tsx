import { StrictMode, useEffect } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App.tsx'

// O painel agora é uma página própria (admin.html), instalável como aplicativo.
// Endereços antigos (/#/admin) continuam funcionando: vão direto para lá.
const irParaPainel = () => {
  if (location.hash.startsWith('#/admin')) location.replace('./admin.html')
}
irParaPainel()

function Root() {
  useEffect(() => {
    window.addEventListener('hashchange', irParaPainel)
    return () => window.removeEventListener('hashchange', irParaPainel)
  }, [])
  return <App />
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <Root />
  </StrictMode>,
)
