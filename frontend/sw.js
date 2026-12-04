const NOME_CACHE = 'ingresso-v5'

const RAIZ = self.registration.scope

const PRECACHE = [
  './',
  './index.html',
  './offline.html',
  './manifest.webmanifest',
  './css/estilo.css',
  './assets/logo.svg',
  './assets/imagens/hero.svg',
  './icons/icon-192.png',
  './icons/icon-512.png',
  './icons/icon-512-maskable.png',
  './icons/apple-touch-icon.png',
  './icons/favicon-32.png',
  './icons/icon.svg',
  './js/config.js',
  './js/dadosEstaticos.js',
  './js/api.js',
  './js/traducoes.js',
  './js/i18n.js',
  './js/seletor-idioma.js',
  './js/util.js',
  './js/dadosDemo.js',
  './js/componentes.js',
  './js/favoritos.js',
  './js/admin-integrado.js',
  './js/busca.js',
  './js/chat.js',
  './js/detalhes.js',
  './chat.html',
  './paginas/detalhes.html',
  './paginas/favoritos.html',
  './admin/index.html',
  './admin/dashboard.html',
  './admin/relatorios.html',
  './admin/css/admin.css',
  './admin/js/admin.js',
  './admin/js/login.js',
  './admin/js/dashboard.js',
  './admin/js/relatorios.js'
]

const ESTATICOS = /\.(?:css|js|json|webmanifest|svg|png|jpe?g|gif|webp|avif|ico|woff2?|html)$/i

function urlAbsoluta(caminho) {
  return new URL(caminho, RAIZ).href
}

function chaveCache(endereco) {
  const url = new URL(endereco)
  url.search = ''
  url.hash = ''
  if (url.pathname.endsWith('/')) url.pathname += 'index.html'
  return url.href
}

self.addEventListener('install', function (evento) {
  evento.waitUntil(
    caches.open(NOME_CACHE)
      .then(function (cache) {
        return cache.addAll(PRECACHE.map(urlAbsoluta))
      })
      .then(function () {
        return self.skipWaiting()
      })
  )
})

self.addEventListener('activate', function (evento) {
  evento.waitUntil(
    caches.keys()
      .then(function (chaves) {
        return Promise.all(chaves
          .filter(function (chave) { return chave.indexOf('ingresso-') === 0 && chave !== NOME_CACHE })
          .map(function (chave) { return caches.delete(chave) }))
      })
      .then(function () {
        return self.clients.claim()
      })
  )
})

self.addEventListener('fetch', function (evento) {
  const requisicao = evento.request
  if (requisicao.method !== 'GET') return

  const url = new URL(requisicao.url)
  if (url.origin !== self.location.origin) return
  if (/\/api(?:\/|$)/.test(url.pathname)) return

  const chave = chaveCache(url)

  if (requisicao.mode === 'navigate') {
    evento.respondWith(
      fetch(requisicao).then(function (resposta) {
        if (resposta.ok) {
          const copia = resposta.clone()
          evento.waitUntil(caches.open(NOME_CACHE).then(function (cache) {
            return cache.put(chave, copia)
          }))
        }
        return resposta
      }).catch(function () {
        return caches.match(chave)
          .then(function (resposta) { return resposta || caches.match(urlAbsoluta('./offline.html')) })
          .then(function (resposta) { return resposta || Response.error() })
      })
    )
    return
  }

  if (ESTATICOS.test(url.pathname)) {
    evento.respondWith(
      caches.match(chave).then(function (emCache) {
        const atualizar = fetch(requisicao).then(function (resposta) {
          if (resposta.ok) {
            const copia = resposta.clone()
            evento.waitUntil(caches.open(NOME_CACHE).then(function (cache) {
              return cache.put(chave, copia)
            }))
          }
          return resposta
        }).catch(function () { return emCache || Response.error() })

        evento.waitUntil(atualizar)
        return emCache || atualizar
      })
    )
  }
})
