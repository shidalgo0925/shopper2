/**
 * Shopper App - Register Page JavaScript
 * Handles user registration and form validation
 */

// Si ya está logueado, redirigir al dashboard
try {
    const token = localStorage.getItem('auth_token');
    if (token) {
        window.location.replace('/admin.html');
    }
} catch (_) {}

function normalizeDigits(value) {
    return (value || '').toString().replace(/\D/g, '');
}

function clearErrors() {
    document.querySelectorAll('.error-message').forEach(el => {
        el.classList.remove('show');
        el.textContent = '';
    });
    document.querySelectorAll('.input').forEach(el => {
        el.classList.remove('error');
    });
}

function showError(fieldId, message) {
    const errorEl = document.getElementById(fieldId + 'Error');
    const inputEl = document.getElementById(fieldId);
    if (errorEl) {
        errorEl.textContent = message;
        errorEl.classList.add('show');
    }
    if (inputEl) {
        inputEl.classList.add('error');
    }
}

function validateForm() {
    clearErrors();
    let valid = true;

    const name = document.getElementById('name').value.trim();
    const email = document.getElementById('email').value.trim().toLowerCase();
    const country = normalizeDigits(document.getElementById('country').value.trim());
    const phone = normalizeDigits(document.getElementById('phone').value.trim());
    const adminCountry = normalizeDigits(document.getElementById('adminCountry').value.trim());
    const adminPhone = normalizeDigits(document.getElementById('adminPhone').value.trim());
    const password = document.getElementById('password').value;
    const password2 = document.getElementById('password2').value;

    if (!name) {
        showError('name', 'El nombre es requerido');
        valid = false;
    }

    if (!email) {
        showError('email', 'El correo electrónico es requerido');
        valid = false;
    } else if (!email.includes('@') || !email.includes('.')) {
        showError('email', 'Email inválido');
        valid = false;
    }

    // Phone es opcional ahora
    if (phone) {
        const fullPhone = country + phone;
        if (fullPhone.length < 8) {
            showError('phone', 'El teléfono debe tener al menos 8 dígitos');
            valid = false;
        }
    }

    if (!password) {
        showError('password', 'La contraseña es requerida');
        valid = false;
    } else if (password.length < 4) {
        showError('password', 'La contraseña debe tener al menos 4 caracteres');
        valid = false;
    } else if (password !== password2) {
        showError('password', 'Las contraseñas no coinciden');
        valid = false;
    }

    // Admin phone es opcional ahora
    if (adminPhone) {
        const adminFull = adminCountry + adminPhone;
        if (adminFull.length < 8) {
            showError('adminPhone', 'El teléfono del administrador debe tener al menos 8 dígitos');
            valid = false;
        }
    }

    return valid;
}

async function sha256(str) {
    const enc = new TextEncoder().encode(str);
    const buf = await crypto.subtle.digest('SHA-256', enc);
    return Array.from(new Uint8Array(buf)).map(b => b.toString(16).padStart(2, '0')).join('');
}

async function register() {
    if (!validateForm()) {
        return;
    }

    const name = document.getElementById('name').value.trim();
    const email = document.getElementById('email').value.trim().toLowerCase();
    const country = normalizeDigits(document.getElementById('country').value.trim());
    const phone = normalizeDigits(document.getElementById('phone').value.trim());
    const adminCountry = normalizeDigits(document.getElementById('adminCountry').value.trim());
    const adminPhone = normalizeDigits(document.getElementById('adminPhone').value.trim());
    const password = document.getElementById('password').value;

    const fullPhone = phone ? `${country}${phone}` : null;
    const adminFull = adminPhone ? `${adminCountry}${adminPhone}` : null;

    // Disable button and show loading
    const btn = document.getElementById('saveBtn');
    const loading = document.getElementById('loading');
    btn.disabled = true;
    loading.classList.add('show');
    clearErrors();

    try {
        const response = await fetch('/api/profile/register', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                email: email,
                name: name,
                phone: fullPhone || null,
                admin_phone: adminFull || null,
                password: password
            })
        });

        const data = await response.json();

        if (response.ok && data.success) {
            // Success - hacer login automático y redirigir a app principal
            showNotification('✅ Registro exitoso. Iniciando sesión...', 'success', 2000);
            
            // Auto-login después del registro
            setTimeout(async () => {
                try {
                    const loginResponse = await fetch('/api/auth/login', {
                        method: 'POST',
                        headers: { 'Content-Type': 'application/json' },
                        body: JSON.stringify({
                            email: email,
                            password: password
                        })
                    });
                    
                    const loginData = await loginResponse.json();
                    if (loginResponse.ok && loginData.success) {
                        const token = loginData.token;
                        localStorage.setItem('auth_token', token);
                        localStorage.setItem('user_data', JSON.stringify(loginData.user));
                        
                        // Guardar también en cookie para que admin.html lo encuentre
                        document.cookie = `auth_token=${token}; path=/; max-age=2592000; SameSite=Lax`;
                        
                        window.location.replace('/web_demo.html');
                    } else {
                        // Si falla auto-login, ir a login manual
                        window.location.replace('/login.html');
                    }
                } catch (e) {
                    // Si falla, ir a login manual
                    window.location.replace('/login.html');
                }
            }, 1500);
        } else {
            // Error from server
            const errorMsg = data.error || 'Error al registrar';
            const code = data.code || 'UNKNOWN_ERROR';

            if (code === 'EMAIL_EXISTS' || code === 'PHONE_EXISTS') {
                showNotification('Este email ya está registrado. Redirigiendo a login...', 'warning', 4000);
                setTimeout(() => {
                    window.location.replace('/login.html');
                }, 2000);
            } else {
                // Show field-specific errors
                if (code.includes('PHONE')) {
                    showError('phone', errorMsg);
                } else if (code.includes('NAME')) {
                    showError('name', errorMsg);
                } else if (code.includes('PASSWORD')) {
                    showError('password', errorMsg);
                } else if (code.includes('ADMIN')) {
                    showError('adminPhone', errorMsg);
                } else {
                    showNotification(`❌ ${errorMsg}`, 'error', 4000);
                }
            }
        }
    } catch (error) {
        console.error('Error registering:', error);
        showNotification('Error de conexión. Intenta de nuevo.', 'error', 4000);
    } finally {
        btn.disabled = false;
        loading.classList.remove('show');
    }
}

// Enter key support
document.addEventListener('keypress', (e) => {
    if (e.key === 'Enter') {
        register();
    }
});

