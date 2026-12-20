const CACHE = 'mi-privada-v32';
const ARCHIVOS = [
  './',
  './index.html',
  './vigilante.html',
  './styles.css',
  './auth.css',
  './app.js',
  './auth.js',
  './admin.js',
  './alertas.js',
  './push.js',
  './opciones.js',
  './config.js',
  './manifest.json',
];

self.addEventListener('install', (evento) => {
  evento.waitUntil(caches.open(CACHE).then((cache) => cache.addAll(ARCHIVOS)));
  self.skipWaiting();
});

self.addEventListener('activate', (evento) => {
  evento.waitUntil(
    caches.keys()
      .then((claves) => Promise.all(
        claves.filter((clave) => clave !== CACHE).map((clave) => caches.delete(clave))
      ))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (evento) => {
  const peticion = evento.request;
  if (peticion.method !== 'GET') return;
  if (new URL(peticion.url).origin !== self.location.origin) return;

  evento.respondWith(
    fetch(peticion)
      .then((respuesta) => {
        const copia = respuesta.clone();
        caches.open(CACHE).then((cache) => cache.put(peticion, copia));
        return respuesta;
      })
      .catch(() => caches.match(peticion))
  );
});

self.addEventListener('push', (evento) => {
  let datos = { titulo: 'Mi Privada', cuerpo: 'Tienes un aviso nuevo', url: './' };
  try {
    datos = { ...datos, ...evento.data.json() };
  } catch (e) {
  }

  evento.waitUntil(
    self.registration.showNotification(datos.titulo, {
      body: datos.cuerpo,
      icon: './icon-192.png',
      badge: './icon-192.png',
      tag: 'mi-privada-sos',
      renotify: true,
      requireInteraction: true,
      vibrate: [700, 300, 700, 300, 700, 300, 700],
      data: { url: datos.url || './' },
    })
  );
});

self.addEventListener('notificationclick', (evento) => {
  evento.notification.close();
  const destino = evento.notification.data?.url || './';

  evento.waitUntil(
    clients.matchAll({ type: 'window', includeUncontrolled: true }).then((lista) => {
      for (const cliente of lista) {
        if ('focus' in cliente) return cliente.focus();
      }
      return clients.openWindow(destino);
    })
  );
});
