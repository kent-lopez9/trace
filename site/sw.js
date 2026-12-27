// The app used to live at this address, and phones that opened it then still run its old worker.
// This replaces that worker, so the promotion page shows. New visitors never get it.
self.addEventListener('install', () => self.skipWaiting())

self.addEventListener('activate', (event) => {
  const old = `-${self.registration.scope}`
  event.waitUntil(
    caches
      .keys()
      .then((names) => Promise.all(names.filter((n) => n.endsWith(old)).map((n) => caches.delete(n))))
      .then(() => self.clients.claim()),
  )
})

// Older home screen icons open this address. With no signal, send them to the app, which works offline.
self.addEventListener('fetch', (event) => {
  if (event.request.mode !== 'navigate' || event.request.url !== self.registration.scope) return
  event.respondWith(fetch(event.request).catch(() => Response.redirect('app/')))
})
