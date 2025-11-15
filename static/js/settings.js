/**
 * Shopper App - Settings Page JavaScript
 * Handles user settings and configuration updates
 */

// Cargar configuración actual
let currentConfig = null;

function loadCurrentConfig() {
    try {
        currentConfig = JSON.parse(localStorage.getItem('shopper_config') || 'null');
        if (!currentConfig || !currentConfig.deviceConfigured) {
            // Si no está configurado, redirigir a registro
            window.location.replace('/register.html');
            return;
        }
        
        // Verificar si viene de recuperación de PIN
        const hasAuth = JSON.parse(localStorage.getItem('shopper_auth') || 'null');
        if (!hasAuth || !hasAuth.hash) {
            // No tiene PIN - viene de recuperación
            const pinHint = document.getElementById('pinHint');
            if (pinHint) {
                pinHint.innerHTML = 
                    '<span style="color: #1D63FF; font-weight: 600;">🔑 Recuperación de PIN: Crea un nuevo PIN para acceder al dashboard</span><br>' +
                    '<span style="color: #28a745; font-size: 12px;">✅ Tus pedidos y productos están seguros en el servidor</span>';
            }
            const pinInput = document.getElementById('pin');
            const pin2Input = document.getElementById('pin2');
            if (pinInput) pinInput.placeholder = 'Nuevo PIN (requerido para dashboard)';
            if (pin2Input) pin2Input.placeholder = 'Confirmar nuevo PIN';
        }
        
        // Llenar formulario con datos actuales
        const nameInput = document.getElementById('name');
        if (nameInput) nameInput.value = currentConfig.name || '';
        
        // Separar código de país y número
        const phone = currentConfig.phone || '';
        const countryMatch = phone.match(/^(\d{1,4})(.*)$/);
        if (countryMatch) {
            const countryInput = document.getElementById('country');
            const phoneInput = document.getElementById('phone');
            if (countryInput) countryInput.value = countryMatch[1] || '';
            if (phoneInput) phoneInput.value = countryMatch[2] || '';
        }
        
        const adminPhone = currentConfig.adminPhone || '';
        const adminCountryMatch = adminPhone.match(/^(\d{1,4})(.*)$/);
        if (adminCountryMatch) {
            const adminCountryInput = document.getElementById('adminCountry');
            const adminPhoneInput = document.getElementById('adminPhone');
            if (adminCountryInput) adminCountryInput.value = adminCountryMatch[1] || '';
            if (adminPhoneInput) adminPhoneInput.value = adminCountryMatch[2] || '';
        }
    } catch (e) {
        console.error('Error cargando configuración:', e);
        showAlert('Error al cargar configuración', 'error');
    }
}

function normalizeDigits(value) {
    return (value || '').toString().replace(/\D/g, '');
}

function showAlert(message, type = 'success') {
    // Use showNotification from utils.js if available
    if (typeof showNotification === 'function') {
        showNotification(message, type, 4000);
        return;
    }
    
    // Fallback to old method
    const container = document.getElementById('alertContainer');
    if (container) {
        const alert = document.createElement('div');
        alert.className = `alert alert-${type}`;
        alert.textContent = message;
        container.innerHTML = '';
        container.appendChild(alert);
        
        // Auto-hide after 5 seconds
        setTimeout(() => {
            alert.remove();
        }, 5000);
    }
}

async function sha256(str) {
    if (!str) return null;
    const enc = new TextEncoder().encode(str);
    const buf = await crypto.subtle.digest('SHA-256', enc);
    return Array.from(new Uint8Array(buf)).map(b => b.toString(16).padStart(2, '0')).join('');
}

async function saveSettings() {
    const saveBtn = document.getElementById('saveBtn');
    saveBtn.disabled = true;
    saveBtn.textContent = '⏳ Guardando...';

    try {
        const name = document.getElementById('name').value.trim();
        const country = normalizeDigits(document.getElementById('country').value.trim());
        const phone = normalizeDigits(document.getElementById('phone').value.trim());
        const adminCountry = normalizeDigits(document.getElementById('adminCountry').value.trim());
        const adminPhone = normalizeDigits(document.getElementById('adminPhone').value.trim());
        const pin = document.getElementById('pin').value;
        const pin2 = document.getElementById('pin2').value;

        // Validaciones
        if (!name) {
            showAlert('Ingresa tu nombre', 'error');
            saveBtn.disabled = false;
            saveBtn.textContent = '💾 Guardar Cambios';
            return;
        }
        
        if (!country || !phone) {
            showAlert('Ingresa tu número de celular completo', 'error');
            saveBtn.disabled = false;
            saveBtn.textContent = '💾 Guardar Cambios';
            return;
        }

        if (!adminCountry || !adminPhone) {
            showAlert('Ingresa el número del administrador completo', 'error');
            saveBtn.disabled = false;
            saveBtn.textContent = '💾 Guardar Cambios';
            return;
        }

        const fullPhone = `${country}${phone}`;
        const adminFull = `${adminCountry}${adminPhone}`;
        
        if (fullPhone.length < 8) {
            showAlert('Número de celular inválido', 'error');
            saveBtn.disabled = false;
            saveBtn.textContent = '💾 Guardar Cambios';
            return;
        }

        // Validar PIN si se ingresó
        let passHash = null;
        const currentAuth = JSON.parse(localStorage.getItem('shopper_auth') || 'null');
        const hasCurrentPin = currentAuth && currentAuth.hash;
        
        if (pin || pin2) {
            if (pin.length < 4) {
                showAlert('El PIN debe tener al menos 4 caracteres', 'error');
                saveBtn.disabled = false;
                saveBtn.textContent = '💾 Guardar Cambios';
                return;
            }
            if (pin !== pin2) {
                showAlert('Los PIN no coinciden', 'error');
                saveBtn.disabled = false;
                saveBtn.textContent = '💾 Guardar Cambios';
                return;
            }
            passHash = await sha256(pin);
        } else {
            // Si no tiene PIN actual (recuperación) y no ingresó uno nuevo, permitir continuar sin PIN
            // Si tiene PIN actual, mantenerlo
            if (hasCurrentPin) {
                passHash = currentAuth.hash;
            }
            // Si no tiene PIN actual, puede continuar sin PIN (passHash será null)
        }

        // Actualizar configuración
        const config = {
            ...currentConfig,
            name,
            countryCode: country,
            phone: fullPhone,
            adminPhone: adminFull,
            updatedAt: new Date().toISOString(),
            deviceConfigured: true  // Asegurar que está configurado
        };

        // Update profile in backend using PUT endpoint
        const updateData = {
            phone: fullPhone,
            name: name,
            admin_phone: adminFull
        };
        
        if (pin && pin2 && pin === pin2) {
            updateData.pin = pin; // Send PIN, not hash
        }
        
        try {
            const response = await fetch('/api/profile/update', {
                method: 'PUT',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(updateData)
            });

            const data = await response.json();
            if (!response.ok || !data.success) {
                throw new Error(data.error || 'Error al guardar en servidor');
            }
        } catch (e) {
            console.error('Error guardando en backend:', e);
            showAlert('Error al guardar en el servidor: ' + e.message, 'error');
            saveBtn.disabled = false;
            saveBtn.textContent = '💾 Guardar Cambios';
            return;
        }

        // Actualizar localStorage
        localStorage.setItem('shopper_config', JSON.stringify(config));
        
        if (passHash) {
            // Guardar nuevo PIN
            localStorage.setItem('shopper_auth', JSON.stringify({ 
                hash: passHash, 
                phone: fullPhone 
            }));
        } else if (!hasCurrentPin) {
            // Si no tenía PIN y no ingresó uno nuevo, eliminar auth
            // Esto permite trabajar sin PIN (menos seguro pero funcional)
            localStorage.removeItem('shopper_auth');
        }
        // Si tenía PIN y no lo cambió, mantenerlo (no hacer nada)

        showAlert('✅ Configuración guardada correctamente', 'success');
        
        // Limpiar campos de PIN
        const pinInput = document.getElementById('pin');
        const pin2Input = document.getElementById('pin2');
        if (pinInput) pinInput.value = '';
        if (pin2Input) pin2Input.value = '';
        
        // Recargar configuración actual
        currentConfig = config;
        
    } catch (error) {
        console.error('Error guardando configuración:', error);
        showAlert('Error al guardar: ' + error.message, 'error');
    } finally {
        saveBtn.disabled = false;
        saveBtn.textContent = '💾 Guardar Cambios';
    }
}

function goBack() {
    window.location.replace('/web_demo.html');
}

// Cargar configuración al iniciar
document.addEventListener('DOMContentLoaded', () => {
    loadCurrentConfig();
});

