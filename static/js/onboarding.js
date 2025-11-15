/**
 * Shopper App - Onboarding Page JavaScript
 * Handles device initial configuration
 */

// Si ya está configurado, ir directo a la app
try {
    const cfg = JSON.parse(localStorage.getItem('shopper_config') || 'null');
    if (cfg && cfg.deviceConfigured === true) {
        window.location.replace('/web_demo.html');
    }
} catch (_) {}

function normalizeDigits(value) {
    return (value || '').toString().replace(/\D/g, '');
}

async function saveAndContinue() {
    const name = document.getElementById('name').value.trim();
    const country = normalizeDigits(document.getElementById('country').value.trim());
    const phone = normalizeDigits(document.getElementById('phone').value.trim());
    const adminCountry = normalizeDigits(document.getElementById('adminCountry').value.trim());
    const adminPhone = normalizeDigits(document.getElementById('adminPhone').value.trim());
    const pin = document.getElementById('pin').value;
    const pin2 = document.getElementById('pin2').value;

    if (!name) {
        alert('Ingresa tu nombre');
        return;
    }
    if (!country) {
        alert('Ingresa el código de país');
        return;
    }
    if (!phone) {
        alert('Ingresa tu celular');
        return;
    }
    if (!adminCountry || !adminPhone) {
        alert('Ingresa el número del administrador');
        return;
    }
    if (pin || pin2) {
        if (pin.length < 4) {
            alert('El PIN debe tener al menos 4 caracteres');
            return;
        }
        if (pin !== pin2) {
            alert('Los PIN no coinciden');
            return;
        }
    }

    const fullPhone = `${country}${phone}`;
    const adminFull = `${adminCountry}${adminPhone}`;
    if (fullPhone.length < 8) {
        alert('Número inválido');
        return;
    }

    // Hash SHA-256 del PIN
    async function sha256(str) {
        const enc = new TextEncoder().encode(str);
        const buf = await crypto.subtle.digest('SHA-256', enc);
        return Array.from(new Uint8Array(buf)).map(b => b.toString(16).padStart(2, '0')).join('');
    }
    const passHash = pin ? await sha256(pin) : null;

    const config = {
        name,
        countryCode: country,
        phone: fullPhone,
        adminPhone: adminFull,
        deviceConfigured: true,
        configuredAt: new Date().toISOString()
    };

    // Guardar perfil en backend (SQLite)
    fetch('/api/profile', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ phone: fullPhone, name, admin_phone: adminFull, pass_hash: passHash })
    }).catch(() => {});

    localStorage.setItem('shopper_config', JSON.stringify(config));
    if (passHash) {
        localStorage.setItem('shopper_auth', JSON.stringify({ hash: passHash, phone: fullPhone }));
    } else {
        localStorage.removeItem('shopper_auth');
    }
    window.location.replace('/web_demo.html');
}

