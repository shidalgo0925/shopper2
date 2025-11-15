/**
 * Shopper App - Index/Landing Page JavaScript
 * Handles PWA status and redirection
 */

// Redirigir directamente a la app principal sin autenticación
// Preservar parámetros de URL si existen (para compartir productos)
const urlParams = window.location.search;
window.location.replace('/web_demo.html' + urlParams);

// PWA Status
let isInstalled = false;
let isOnline = navigator.onLine;

function updateStatus() {
    const status = document.getElementById('status');
    const pwaStatus = isInstalled ? 'Instalada' : 'No instalada';
    const onlineStatus = isOnline ? 'En línea' : 'Sin conexión';
    
    if (status) {
        status.innerHTML = `
            PWA: ${pwaStatus} | ${onlineStatus}
        `;
    }
}

// Check if app is already installed
if (window.matchMedia('(display-mode: standalone)').matches || window.navigator.standalone === true) {
    isInstalled = true;
}

// Register Service Worker
if ('serviceWorker' in navigator) {
    navigator.serviceWorker.register('/sw.js')
        .then((registration) => {
            console.log('✅ Service Worker registrado');
        })
        .catch((error) => {
            console.log('❌ Error registrando Service Worker:', error);
        });
}

// Handle online/offline
window.addEventListener('online', () => {
    isOnline = true;
    updateStatus();
});

window.addEventListener('offline', () => {
    isOnline = false;
    updateStatus();
});

// Handle PWA install
window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault();
    // Show install option if needed
});

window.addEventListener('appinstalled', () => {
    isInstalled = true;
    updateStatus();
});

// Initialize
updateStatus();

// Botón de acceso directo controlado por onboarding
// Si el dispositivo no está configurado, la redirección arriba enviará a onboarding

