/**
 * Shopper App - Login Page JavaScript
 * Handles user authentication and form submission
 */

// API Base URL
const API_BASE = window.location.origin;

// Storage keys
const AUTH_TOKEN_KEY = 'auth_token';
const USER_DATA_KEY = 'user_data';

/**
 * Handle login form submission
 */
async function handleLogin(event) {
    event.preventDefault();
    
    const email = document.getElementById('email').value.trim().toLowerCase();
    const password = document.getElementById('password').value;
    const rememberMe = document.getElementById('rememberMe').checked;
    
    // Validar formato de email
    if (!email || !email.includes('@') || !email.includes('.')) {
        showError('Por favor ingresa un email válido');
        return;
    }
    
    // Hide previous messages
    hideMessages();
    
    // Show loading
    const loading = document.getElementById('loading');
    const loginBtn = document.getElementById('loginBtn');
    loading.classList.add('show');
    loginBtn.disabled = true;
    loginBtn.textContent = 'Iniciando sesión...';
    
    try {
        const response = await fetch(`${API_BASE}/api/auth/login`, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json'
            },
            body: JSON.stringify({
                email,
                password,
                remember_me: rememberMe
            })
        });
        
        const data = await response.json();
        
        if (response.ok && data.success) {
            // Save token and user data
            const token = data.token;
            const user = data.user;
            
            localStorage.setItem(AUTH_TOKEN_KEY, token);
            localStorage.setItem(USER_DATA_KEY, JSON.stringify(user));
            
            // Set cookie for server-side access
            document.cookie = `auth_token=${token}; path=/; max-age=${rememberMe ? 2592000 : 604800}; SameSite=Lax`;
            
            // Show success message
            showSuccess('¡Inicio de sesión exitoso! Redirigiendo...');
            
            // Redirect to app principal (web_demo.html) NO a admin.html
            setTimeout(() => {
                window.location.href = '/web_demo.html';
            }, 1000);
        } else {
            // Show error
            const errorMsg = data.error || 'Error al iniciar sesión. Verifica tus credenciales.';
            showError(errorMsg);
            
            // Clear password field
            document.getElementById('password').value = '';
            document.getElementById('password').focus();
        }
    } catch (error) {
        console.error('Login error:', error);
        showError('Error de conexión. Por favor, intenta nuevamente.');
    } finally {
        loading.classList.remove('show');
        loginBtn.disabled = false;
        loginBtn.textContent = 'Iniciar Sesión';
    }
}

/**
 * Show error message
 */
function showError(message) {
    const errorEl = document.getElementById('errorMessage');
    errorEl.textContent = message;
    errorEl.classList.add('show');
}

/**
 * Show success message
 */
function showSuccess(message) {
    const successEl = document.getElementById('successMessage');
    successEl.textContent = message;
    successEl.classList.add('show');
}

/**
 * Hide all messages
 */
function hideMessages() {
    document.getElementById('errorMessage').classList.remove('show');
    document.getElementById('successMessage').classList.remove('show');
}

// Check if already logged in
document.addEventListener('DOMContentLoaded', () => {
    const token = localStorage.getItem(AUTH_TOKEN_KEY);
    if (token) {
        // Verify token is still valid
        fetch(`${API_BASE}/api/auth/refresh`, {
            method: 'POST',
            headers: {
                'Authorization': `Bearer ${token}`,
                'Content-Type': 'application/json'
            }
        }).then(res => {
            if (res.ok) {
                // Token is valid, redirect to app principal
                window.location.href = '/web_demo.html';
            } else {
                // Token invalid, clear it
                localStorage.removeItem(AUTH_TOKEN_KEY);
                localStorage.removeItem(USER_DATA_KEY);
            }
        }).catch(() => {
            // Network error, stay on login page
        });
    }
    
    // Handle Enter key
    const passwordInput = document.getElementById('password');
    if (passwordInput) {
        passwordInput.addEventListener('keypress', (e) => {
            if (e.key === 'Enter') {
                document.getElementById('loginForm').dispatchEvent(new Event('submit'));
            }
        });
    }
});

