;(function () {
  var meta = document.querySelector('meta[name="ingresso-api-base"]')
  var base = (meta && meta.content) || window.INGRESSO_API_BASE || '/api'
  base = String(base).replace(/\/+$/, '')

  window.INGRESSO_API_BASE = base
  window.ingressoApiUrl = function (caminho) {
    var resto = String(caminho || '')
    if (resto.indexOf('/api') === 0) resto = resto.slice(4)
    if (resto.charAt(0) !== '/') resto = '/' + resto
    return base + resto
  }

  if ('serviceWorker' in navigator) {
    var seguro = window.location.protocol === 'https:' ||
      window.location.hostname === 'localhost' ||
      window.location.hostname === '127.0.0.1'

    if (seguro) {
      var origemScript = document.currentScript ? document.currentScript.src : document.baseURI
      window.addEventListener('load', function () {
        navigator.serviceWorker.register(new URL('../sw.js', origemScript).href).catch(function (erro) {
          console.warn('[PWA] Service worker não registrado:', erro)
        })
      })
    }
  }
})()
