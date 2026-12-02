import { fileURLToPath } from 'node:url'
import { defineConfig, loadEnv, type Plugin } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'

// Política de segurança (CSP) colocada na própria página, porque o GitHub Pages não
// deixa configurar cabeçalhos no servidor. Só no build publicado: no "npm run dev" ela
// bloquearia o recarregamento automático do Vite.
//  - script-src 'self': só roda JavaScript do próprio site (nada injetado de fora).
//  - connect-src: o site só conversa com o próprio Supabase.
function seguranca(supabaseUrl: string): Plugin {
  const api = supabaseUrl.trim().replace(/\/$/, '')
  const ws = api.replace(/^https:/, 'wss:')
  const csp = [
    "default-src 'self'",
    "script-src 'self'",
    "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
    "font-src 'self' https://fonts.gstatic.com",
    "img-src 'self' data: blob:",
    `connect-src 'self'${api ? ` ${api} ${ws}` : ''}`,
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self'",
    'upgrade-insecure-requests',
  ].join('; ')
  return {
    name: 'brilha-seguranca',
    apply: 'build',
    transformIndexHtml(html) {
      return html.replace(
        '<meta charset="UTF-8" />',
        `<meta charset="UTF-8" />\n    <meta http-equiv="Content-Security-Policy" content="${csp}" />\n    <meta name="referrer" content="strict-origin-when-cross-origin" />`,
      )
    },
  }
}

export default defineConfig(({ command, mode }) => {
  const env = loadEnv(mode, process.cwd(), 'VITE_')
  return {
    plugins: [react(), tailwindcss(), seguranca(env.VITE_SUPABASE_URL ?? '')],
    // No build, caminhos relativos: o site funciona em qualquer pasta
    // (ex.: GitHub Pages em usuario.github.io/brilha/). As rotas usam "#", então não há 404.
    base: command === 'build' ? './' : '/',
    // sem "source maps" no site publicado: o código-fonte original não fica exposto
    // duas páginas: o site (index.html) e o painel instalável (admin.html)
    build: {
      sourcemap: false,
      rolldownOptions: {
        input: {
          main: fileURLToPath(new URL('./index.html', import.meta.url)),
          admin: fileURLToPath(new URL('./admin.html', import.meta.url)),
        },
      },
    },
  }
})
