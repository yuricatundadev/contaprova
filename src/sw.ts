/// <reference lib="webworker" />
import { receiveShared } from './share/inbox'

declare const self: ServiceWorkerGlobalScope
declare const __ASSETS__: string[]
declare const __VERSION__: string
const CACHE = `contaprova-${__VERSION__}`
const OCR = 'contaprova-ocr'

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(['/', ...__ASSETS__])).then(() => self.skipWaiting()))
})
self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys()
    .then((keys) => Promise.all(keys.filter((k) => k.startsWith('contaprova-') && k !== CACHE && k !== OCR).map((k) => caches.delete(k))))
    .then(() => self.clients.claim()))
})
self.addEventListener('fetch', (e) => {
  const url = new URL(e.request.url)
  if (url.origin !== location.origin || url.pathname.startsWith('/__/')) return
  if (e.request.method === 'POST' && url.pathname === '/receber') {
    e.respondWith((async () => {
      let ok = false
      try {
        ok = await receiveShared((await e.request.formData()).getAll('files').filter((f) => f instanceof File))
      } catch { /* a tela avisa que não recebeu */ }
      return Response.redirect(ok ? '/#/novo?recebido=1' : '/#/?recebido=falhou', 303)
    })())
    return
  }
  if (e.request.method !== 'GET') return
  if (e.request.mode === 'navigate') {
    e.respondWith(fetch(e.request).catch(async () => (await caches.match('/')) ?? Response.error()))
    return
  }
  e.respondWith((async () => {
    const hit = await caches.match(e.request)
    if (hit) return hit
    const res = await fetch(e.request)
    // O reconhecimento de texto só fica guardado depois da primeira leitura.
    if (res.ok && url.pathname.startsWith('/ocr/')) await (await caches.open(OCR)).put(e.request, res.clone())
    return res
  })())
})
