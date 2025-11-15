/**
 * API Client - Panamá Trend Shopper
 * Centralized API calls with JWT authentication
 */

const API_BASE = '';

// Storage keys
const AUTH_TOKEN_KEY = 'auth_token';
const USER_DATA_KEY = 'user_data';

/**
 * Get auth token from storage or cookie
 */
function getAuthToken() {
    // Try localStorage first
    let token = localStorage.getItem(AUTH_TOKEN_KEY);
    
    // Fallback to cookie
    if (!token) {
        const cookies = document.cookie.split(';');
        for (let cookie of cookies) {
            const [name, value] = cookie.trim().split('=');
            if (name === 'auth_token') {
                token = value;
                break;
            }
        }
    }
    
    return token;
}

/**
 * Generic fetch wrapper with JWT authentication
 */
async function apiCall(endpoint, options = {}) {
    const defaultOptions = {
        headers: {
            'Content-Type': 'application/json',
        }
    };
    
    // Add auth token if available
    const token = getAuthToken();
    if (token) {
        defaultOptions.headers['Authorization'] = `Bearer ${token}`;
    }
    
    const config = {
        ...defaultOptions,
        ...options,
        headers: {
            ...defaultOptions.headers,
            ...options.headers
        }
    };
    
    try {
        const response = await fetch(`${API_BASE}${endpoint}`, config);
        
        // Handle auth errors
        if (response.status === 401) {
            const data = await response.json().catch(() => ({}));
            
            // Clear auth data
            localStorage.removeItem(AUTH_TOKEN_KEY);
            localStorage.removeItem(USER_DATA_KEY);
            document.cookie = 'auth_token=; path=/; max-age=0';
            
            // Redirect to login if not already there
            if (!window.location.pathname.includes('login.html')) {
                window.location.href = '/login.html';
            }
            
            throw new Error(data.error || 'Sesión expirada. Por favor, inicia sesión nuevamente.');
        }
        
        if (!response.ok) {
            const errorText = await response.text();
            const errorData = (() => {
                try {
                    return JSON.parse(errorText);
                } catch {
                    return { error: errorText.slice(0, 100) };
                }
            })();
            
            const error = new Error(errorData.error || `HTTP ${response.status}`);
            error.code = errorData.code;
            error.status = response.status;
            throw error;
        }
        
        const contentType = response.headers.get('content-type');
        if (contentType && contentType.includes('application/json')) {
            return await response.json();
        }
        
        return await response.text();
    } catch (error) {
        console.error(`API Error [${endpoint}]:`, error);
        throw error;
    }
}

/**
 * Auth API
 */
const AuthAPI = {
    async login(identifier, password, rememberMe = false) {
        const response = await apiCall('/api/auth/login', {
            method: 'POST',
            body: JSON.stringify({
                identifier,
                password,
                remember_me: rememberMe
            })
        });
        
        if (response.success && response.token) {
            localStorage.setItem(AUTH_TOKEN_KEY, response.token);
            localStorage.setItem(USER_DATA_KEY, JSON.stringify(response.user));
            document.cookie = `auth_token=${response.token}; path=/; max-age=${rememberMe ? 2592000 : 604800}; SameSite=Lax`;
        }
        
        return response;
    },
    
    async logout() {
        try {
            await apiCall('/api/auth/logout', {
                method: 'POST'
            });
        } catch (error) {
            console.error('Logout error:', error);
        } finally {
            localStorage.removeItem(AUTH_TOKEN_KEY);
            localStorage.removeItem(USER_DATA_KEY);
            document.cookie = 'auth_token=; path=/; max-age=0';
            window.location.href = '/login.html';
        }
    },
    
    async refresh() {
        return apiCall('/api/auth/refresh', {
            method: 'POST'
        });
    },
    
    getCurrentUser() {
        const userData = localStorage.getItem(USER_DATA_KEY);
        return userData ? JSON.parse(userData) : null;
    },
    
    isAuthenticated() {
        return !!getAuthToken();
    }
};

/**
 * Product API
 */
const ProductAPI = {
    async save(product) {
        return apiCall('/api/products', {
            method: 'POST',
            body: JSON.stringify(product)
        });
    },
    
    async getAll(creatorPhone = null) {
        const url = creatorPhone 
            ? `/api/products?creator_phone=${creatorPhone}`
            : '/api/products';
        return apiCall(url);
    }
};

/**
 * Admin API
 */
const AdminAPI = {
    async getStats() {
        return apiCall('/api/admin/stats');
    },
    
    async getProducts() {
        return apiCall('/api/admin/products');
    },
    
    async getShares() {
        return apiCall('/api/admin/shares');
    },
    
    async getOrders(status = 'all') {
        const url = status === 'all' 
            ? '/api/admin/orders'
            : `/api/admin/orders?status=${status}`;
        return apiCall(url);
    },
    
    async confirmOrder(orderId, notes = '', status = 'confirmed') {
        return apiCall(`/api/admin/orders/${orderId}/confirm`, {
            method: 'PUT',
            body: JSON.stringify({ notes, status })
        });
    },
    
    async getCommissions(status = 'all') {
        const url = status === 'all' 
            ? '/api/commissions'
            : `/api/commissions?status=${status}`;
        return apiCall(url);
    },
    
    async getCommissionStats() {
        return apiCall('/api/commissions/stats');
    },
    
    async markCommissionPaid(commissionId, notes = '') {
        return apiCall(`/api/commissions/${commissionId}/pay`, {
            method: 'PUT',
            body: JSON.stringify({ notes })
        });
    }
};

/**
 * Share API
 */
const ShareAPI = {
    async create(products, creatorPhone = null) {
        return apiCall('/api/share', {
            method: 'POST',
            body: JSON.stringify({ products, creator_phone: creatorPhone })
        });
    },
    
    async get(shareId) {
        return apiCall(`/api/share/${shareId}`);
    }
};

/**
 * Profile API
 */
const ProfileAPI = {
    async save(profile) {
        return apiCall('/api/profile', {
            method: 'POST',
            body: JSON.stringify(profile)
        });
    },
    
    async get(phone) {
        return apiCall(`/api/profile/${phone}`);
    }
};

/**
 * Order API
 */
const OrderAPI = {
    async create(shareId, selectedProducts) {
        return apiCall('/api/order', {
            method: 'POST',
            body: JSON.stringify({ share_id: shareId, selected_products: selectedProducts })
        });
    }
};

