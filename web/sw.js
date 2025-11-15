// Service Worker para Shopper Mobile App PWA
const CACHE_NAME = 'shopper-app-v1.0.13';
const STATIC_CACHE = 'shopper-static-v15';
const DYNAMIC_CACHE = 'shopper-dynamic-v15';

// Archivos estáticos para cachear
const STATIC_FILES = [
  '/',
  '/web_demo.html',
  '/chrome_test.html',
  '/test_camera.html',
  '/manifest.json',
  '/sw.js'
];

// Instalación del Service Worker
self.addEventListener('install', (event) => {
  console.log('💼 Shopper App Service Worker: Instalando...');
  
  event.waitUntil(
    caches.open(STATIC_CACHE)
      .then((cache) => {
        console.log('📦 Cacheando archivos estáticos...');
        return cache.addAll(STATIC_FILES);
      })
      .then(() => {
        console.log('✅ Service Worker instalado correctamente');
        return self.skipWaiting();
      })
      .catch((error) => {
        console.error('❌ Error instalando Service Worker:', error);
      })
  );
});

// Activación del Service Worker
self.addEventListener('activate', (event) => {
  console.log('💼 Shopper App Service Worker: Activando...');
  
  event.waitUntil(
    caches.keys()
      .then((cacheNames) => {
        return Promise.all(
          cacheNames.map((cacheName) => {
            // Eliminar TODOS los caches antiguos que contengan "chopper" o versiones antiguas
            if (cacheName.includes('chopper') || 
                (cacheName !== STATIC_CACHE && cacheName !== DYNAMIC_CACHE && cacheName.includes('shopper'))) {
              console.log('🗑️ Eliminando cache antiguo:', cacheName);
              return caches.delete(cacheName);
            }
          })
        );
      })
      .then(() => {
        console.log('✅ Service Worker activado correctamente - Cache limpiado');
        return self.clients.claim();
      })
  );
});

// Interceptar requests
self.addEventListener('fetch', (event) => {
  const { request } = event;
  const url = new URL(request.url);
  
  // Estrategia: Cache First para archivos estáticos
  if (STATIC_FILES.includes(url.pathname)) {
    event.respondWith(
      caches.match(request)
        .then((response) => {
          if (response) {
            console.log('📦 Sirviendo desde cache:', url.pathname);
            return response;
          }
          
          // Si no está en cache, hacer fetch y cachear
          return fetch(request)
            .then((response) => {
              if (response.status === 200) {
                const responseClone = response.clone();
                caches.open(STATIC_CACHE)
                  .then((cache) => {
                    cache.put(request, responseClone);
                  });
              }
              return response;
            });
        })
        .catch(() => {
          // Fallback para archivos HTML
          if (request.destination === 'document') {
            return caches.match('/web_demo.html');
          }
        })
    );
  }
  
  // Estrategia: Network First para APIs y recursos dinámicos
  else if (url.pathname.startsWith('/api/') || request.destination === 'image') {
    event.respondWith(
      fetch(request)
        .then((response) => {
          if (response.status === 200) {
            const responseClone = response.clone();
            caches.open(DYNAMIC_CACHE)
              .then((cache) => {
                cache.put(request, responseClone);
              });
          }
          return response;
        })
        .catch(() => {
          return caches.match(request);
        })
    );
  }
});

// Manejar mensajes del cliente
self.addEventListener('message', (event) => {
  if (event.data && event.data.type === 'SKIP_WAITING') {
    self.skipWaiting();
  }
  
  if (event.data && event.data.type === 'GET_VERSION') {
    event.ports[0].postMessage({
      version: CACHE_NAME,
      staticCache: STATIC_CACHE,
      dynamicCache: DYNAMIC_CACHE
    });
  }
});

// Notificaciones push (para futuras funcionalidades)
self.addEventListener('push', (event) => {
  console.log('📱 Push notification recibida');
  
  const options = {
    body: event.data ? event.data.text() : 'Nueva notificación de Shopper App',
    icon: '/icon-192.png',
    badge: '/icon-96.png',
    vibrate: [200, 100, 200],
    data: {
      dateOfArrival: Date.now(),
      primaryKey: 1
    },
    actions: [
      {
        action: 'explore',
        title: 'Ver detalles',
        icon: '/icon-96.png'
      },
      {
        action: 'close',
        title: 'Cerrar',
        icon: '/icon-96.png'
      }
    ]
  };
  
  event.waitUntil(
    self.registration.showNotification('💼 Shopper App', options)
  );
});

// Manejar clicks en notificaciones
self.addEventListener('notificationclick', (event) => {
  console.log('🔔 Notificación clickeada:', event.notification.tag);
  
  event.notification.close();
  
  if (event.action === 'explore') {
    event.waitUntil(
      clients.openWindow('/')
    );
  } else if (event.action === 'close') {
    // Solo cerrar la notificación
  } else {
    // Click en el cuerpo de la notificación
    event.waitUntil(
      clients.openWindow('/')
    );
  }
});

console.log('💼 Shopper App Service Worker cargado correctamente');
