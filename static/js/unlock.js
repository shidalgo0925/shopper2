/**
 * Shopper App - Unlock Page JavaScript
 * Handles PIN-based device unlocking
 */

function getAuth() {
    try {
        return JSON.parse(localStorage.getItem('shopper_auth') || 'null');
    } catch (_) {
        return null;
    }
}

async function sha256(str) {
    const enc = new TextEncoder().encode(str);
    const buf = await crypto.subtle.digest('SHA-256', enc);
    return Array.from(new Uint8Array(buf)).map(b => b.toString(16).padStart(2, '0')).join('');
}

async function unlock() {
    const auth = getAuth();
    if (!auth || !auth.hash) {
        window.location.replace('/onboarding.html');
        return;
    }
    const pin = document.getElementById('pin').value;
    const h = await sha256(pin);
    if (h === auth.hash) {
        window.location.replace('/web_demo.html');
    } else {
        alert('PIN incorrecto');
    }
}

function forgot() {
    if (confirm('Esto eliminará tu PIN guardado. Deberás volver a configurarlo.')) {
        localStorage.removeItem('shopper_auth');
        window.location.replace('/onboarding.html');
    }
}

