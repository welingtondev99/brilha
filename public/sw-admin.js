// Service worker do Painel Brilha.
// Segurança: só guarda arquivos do próprio site (HTML, JS, CSS, ícones).
// Pedidos ao Supabase (dados, login) são de outro domínio e NUNCA passam pelo cache.
const CACHE = 'brilha-painel-v2'
const CASCA = ['./admin.html', './admin.webmanifest', './logo-256.webp', './icons/painel-192.png', './icons/painel-512.png']

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(CASCA)).then(() => self.skipWaiting()))
})

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches
      .keys()
      .then((nomes) => Promise.all(nomes.filter((n) => n.startsWith('brilha-painel-') && n !== CACHE).map((n) => caches.delete(n))))
      .then(() => self.clients.claim()),
  )
})

async function daRede(req) {
  const res = await fetch(req)
  if (res.ok && res.type === 'basic') {
    const copia = res.clone()
    caches.open(CACHE).then((c) => c.put(req, copia))
  }
  return res
}

self.addEventListener('fetch', (e) => {
  const req = e.request
  if (req.method !== 'GET') return
  const url = new URL(req.url)
  if (url.origin !== self.location.origin) return // Supabase, fontes etc.: direto da rede

  // páginas: sempre a versão nova; sem internet, a casca guardada
  if (req.mode === 'navigate') {
    e.respondWith(daRede(req).catch(() => caches.match('./admin.html')))
    return
  }
  // arquivos com hash no nome nunca mudam: cache primeiro
  if (url.pathname.includes('/assets/')) {
    e.respondWith(caches.match(req).then((c) => c || daRede(req)))
    return
  }
  e.respondWith(daRede(req).catch(() => caches.match(req)))
})
