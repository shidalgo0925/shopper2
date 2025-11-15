/**
 * Admin Dashboard JavaScript
 */

// Global state
const AdminState = {
    currentOrderId: null,
    currentOrderStatus: 'confirmed',
    allProducts: [],
    allShares: [],
    allOrders: [],
    sentProducts: []
};

// Device detection
const isDesktop = window.innerWidth >= 1024;

/**
 * Toggle mobile menu
 */
window.toggleMobileMenu = function toggleMobileMenu() {
    const sidebar = document.querySelector('.sidebar');
    const overlay = document.getElementById('sidebarOverlay');
    const toggle = document.getElementById('mobileMenuToggle');
    
    if (sidebar && overlay && toggle) {
        sidebar.classList.toggle('open');
        overlay.classList.toggle('active');
        toggle.classList.toggle('active');
    }
}

// Cerrar sidebar al hacer clic en un item (móvil)
document.addEventListener('DOMContentLoaded', () => {
    const menuItems = document.querySelectorAll('.menu-item');
    menuItems.forEach(item => {
        item.addEventListener('click', () => {
            if (window.innerWidth <= 768) {
                setTimeout(() => toggleMobileMenu(), 300);
            }
        });
    });
});

/**
 * Handle logout
 */
window.handleLogout = async function handleLogout() {
    if (confirm('¿Estás seguro que deseas cerrar sesión?')) {
        await AuthAPI.logout();
    }
};

// Initialize on page load
document.addEventListener('DOMContentLoaded', () => {
    // Check authentication
    if (!AuthAPI.isAuthenticated()) {
        window.location.href = '/login.html';
        return;
    }
    
    // Show user info in sidebar
    const user = AuthAPI.getCurrentUser();
    if (user) {
        // Update sidebar with user name if needed
        const companyNameEl = document.getElementById('companyName');
        if (companyNameEl && user.name) {
            // Keep company name but show user name somewhere if needed
        }
    }
    
    // Check if desktop device
    if (!isDesktop) {
        showDesktopWarning();
    } else {
        optimizeForDesktop();
    }
    
    // Cargar info de empresa para sidebar
    loadCompanyConfig();
    
    loadAllData();
    updateLastUpdate();
    
    // Auto-refresh cada 30 segundos
    setInterval(() => {
        loadAllData();
        updateLastUpdate();
    }, 30000);
});

/**
 * Show warning if not desktop
 */
function showDesktopWarning() {
    // Ya no mostramos advertencia - versión móvil está optimizada
    // Mostrar botón de menú móvil si es necesario
    const mobileToggle = document.getElementById('mobileMenuToggle');
    if (mobileToggle) {
        mobileToggle.style.display = window.innerWidth <= 768 ? 'flex' : 'none';
    }
    
    // Agregar clase móvil al body para estilos específicos
    if (window.innerWidth <= 768) {
        document.body.classList.add('mobile-view');
    }
}

/**
 * Optimize layout for desktop
 */
function optimizeForDesktop() {
    // Add desktop-specific classes
    document.body.classList.add('desktop-view');
    const contentArea = document.querySelector('.content-area');
    if (contentArea) {
        contentArea.classList.add('desktop-optimized');
    }
}

/**
 * Load all dashboard data
 */
async function loadAllData() {
    try {
        await Promise.all([
            loadStats(),
            loadSentProducts(),
            loadProducts(),
            loadShares(),
            loadOrders()
        ]);
    } catch (error) {
        console.error('Error loading dashboard data:', error);
    }
}

/**
 * Update last update timestamp
 */
function updateLastUpdate() {
    const now = new Date();
    const lastUpdateEl = document.getElementById('lastUpdate');
    if (lastUpdateEl) {
        lastUpdateEl.textContent = `Última actualización: ${now.toLocaleTimeString()}`;
    }
}

/**
 * Show section in dashboard
 */
function showSection(sectionName) {
    // Ocultar todas las secciones
    document.querySelectorAll('.tab-content').forEach(section => {
        section.classList.remove('active');
    });
    
    // Desactivar todos los items del menu
    document.querySelectorAll('.menu-item').forEach(item => {
        item.classList.remove('active');
    });
    
    // Mostrar sección seleccionada
    const sectionEl = document.getElementById(sectionName);
    if (sectionEl) {
        sectionEl.classList.add('active');
    }
    
    // Activar item del menu correspondiente
    const menuItems = document.querySelectorAll('.menu-item');
    menuItems.forEach(item => {
        const onclick = item.getAttribute('onclick') || '';
        if (onclick.includes(`'${sectionName}'`) || onclick.includes(`"${sectionName}"`)) {
            item.classList.add('active');
        }
    });
    
    // Actualizar título de página
    const titles = {
        'dashboard': 'Dashboard',
        'products': 'Productos Enviados',
        'all-products': 'Todos los Productos',
        'shares': 'Galerías Compartidas',
        'orders': 'Pedidos',
        'customers': 'Clientes',
        'admins': 'Administradores',
        'company': 'Configuración de Empresa'
    };
    const pageTitle = document.getElementById('pageTitle');
    if (pageTitle) pageTitle.textContent = titles[sectionName] || 'Dashboard';
    
    // Cargar datos específicos de la sección
    if (sectionName === 'customers') {
        loadCustomers();
    } else if (sectionName === 'admins') {
        loadAdmins();
    } else if (sectionName === 'company') {
        loadCompanyConfig();
    }
}

/**
 * Load customers
 */
async function loadCustomers() {
    try {
        const response = await fetch('/api/admin/customers');
        const data = await response.json();
        if (data.success) {
            AdminState.customers = data.customers || [];
            renderCustomers(AdminState.customers);
        }
    } catch (e) {
        console.error('Error cargando clientes:', e);
    }
}

/**
 * Render customers table
 */
function renderCustomers(customers) {
    const tbody = document.getElementById('customersBody');
    if (!tbody) return;
    
    if (customers.length === 0) {
        tbody.innerHTML = '<tr><td colspan="7" class="empty-state"><div class="empty-state-icon">👥</div><p>No hay clientes registrados</p></td></tr>';
        return;
    }
    
    tbody.innerHTML = customers.map(c => `
        <tr>
            <td><strong>${c.name || 'Sin nombre'}</strong></td>
            <td>${c.phone || '-'}</td>
            <td>${c.email || '-'}</td>
            <td>${formatDate(c.first_view_at)}</td>
            <td>${formatDate(c.last_view_at)}</td>
            <td>${c.total_orders || 0}</td>
            <td><strong>$${(c.total_spent || 0).toFixed(2)}</strong></td>
        </tr>
    `).join('');
}

/**
 * Filter customers
 */
window.filterCustomers = function filterCustomers() {
    const search = document.getElementById('customerSearch')?.value.toLowerCase() || '';
    const filtered = AdminState.customers.filter(c => 
        (c.name || '').toLowerCase().includes(search) ||
        (c.phone || '').includes(search) ||
        (c.email || '').toLowerCase().includes(search)
    );
    renderCustomers(filtered);
}

/**
 * Load admins
 */
async function loadAdmins() {
    try {
        const companyId = window.getCompanyId();
        const response = await fetch('/api/admin/admins?company_id=' + encodeURIComponent(companyId), {
            headers: {
                'X-Company-Id': companyId
            }
        });
        const data = await response.json();
        console.log('Admins cargados:', data);
        if (data.success) {
            AdminState.admins = data.admins || [];
            renderAdmins(AdminState.admins);
        } else {
            console.error('Error en respuesta:', data.error);
            showNotification('Error cargando administradores: ' + (data.error || 'Error desconocido'), 'error');
        }
    } catch (e) {
        console.error('Error cargando admins:', e);
        showNotification('Error de conexión al cargar administradores', 'error');
    }
}

/**
 * Render admins table
 */
function renderAdmins(admins) {
    const tbody = document.getElementById('adminsBody');
    if (!tbody) return;
    
    if (admins.length === 0) {
        tbody.innerHTML = '<tr><td colspan="6" class="empty-state"><div class="empty-state-icon">👤</div><p>No hay administradores</p></td></tr>';
        return;
    }
    
    tbody.innerHTML = admins.map(a => `
        <tr>
            <td><strong>${a.name || '-'}</strong></td>
            <td>${a.phone || '-'}</td>
            <td>${a.email || '-'}</td>
            <td><span class="badge ${a.is_active ? 'badge-success' : 'badge-pending'}">${a.is_active ? 'Activo' : 'Inactivo'}</span></td>
            <td>${formatDate(a.created_at)}</td>
            <td>
                <button class="btn btn-primary btn-sm" onclick="editAdmin('${a.phone}')">Editar</button>
            </td>
        </tr>
    `).join('');
}

/**
 * Load company config
 */
async function loadCompanyConfig() {
    try {
        const companyId = window.getCompanyId();
        const response = await fetch('/api/admin/company?company_id=' + encodeURIComponent(companyId), {
            headers: {
                'X-Company-Id': companyId
            }
        });
        const data = await response.json();
        console.log('Configuración empresa cargada:', data);
        if (data.success && data.company) {
            // Actualizar campo de nombre en configuración
            const nameInput = document.getElementById('companyNameInput');
            if (nameInput && nameInput.tagName === 'INPUT') {
                nameInput.value = data.company.name || '';
            }
            
            // Actualizar logo preview en configuración
            if (data.company.logo_url) {
                const preview = document.getElementById('companyLogoPreview');
                if (preview) {
                    preview.innerHTML = `<img src="${data.company.logo_url}" style="width: 100%; height: 100%; object-fit: cover;">`;
                }
            }
            
            // Actualizar logo y nombre en sidebar
            updateSidebarCompanyInfo(data.company);
        }
    } catch (e) {
        console.error('Error cargando config empresa:', e);
    }
}

/**
 * Update sidebar with company logo and name
 */
function updateSidebarCompanyInfo(company) {
    // Actualizar nombre en sidebar
    const sidebarName = document.getElementById('companyName');
    if (sidebarName && sidebarName.classList.contains('logo-text')) {
        const name = company.name || 'Empresa';
        // Si el nombre es largo, dividirlo en dos líneas con <br>
        if (name.length > 15) {
            const words = name.split(' ');
            const mid = Math.ceil(words.length / 2);
            sidebarName.innerHTML = words.slice(0, mid).join(' ') + '<br>' + words.slice(mid).join(' ');
        } else {
            // Si tiene espacios, mantener estructura similar
            sidebarName.innerHTML = name.replace(/\s+/g, '<br>');
        }
    }
    
    // Actualizar logo en sidebar
    const logoContainer = document.getElementById('companyLogo');
    const logoPlaceholder = document.getElementById('logoPlaceholder');
    
    if (logoContainer && company.logo_url) {
        // Ocultar placeholder
        if (logoPlaceholder) {
            logoPlaceholder.style.display = 'none';
        }
        
        // Crear o actualizar imagen del logo
        let logoImg = logoContainer.querySelector('img');
        if (!logoImg) {
            logoImg = document.createElement('img');
            logoImg.style.cssText = 'width: 100%; height: 100%; object-fit: cover; border-radius: 50%;';
            logoImg.onerror = function() {
                // Si falla cargar imagen, mostrar placeholder
                if (logoPlaceholder) logoPlaceholder.style.display = 'flex';
                logoImg.style.display = 'none';
            };
            logoContainer.appendChild(logoImg);
        }
        
        logoImg.src = company.logo_url;
        logoImg.style.display = 'block';
    } else if (logoPlaceholder) {
        // Mostrar placeholder si no hay logo
        logoPlaceholder.style.display = 'flex';
        const logoImg = logoContainer.querySelector('img');
        if (logoImg) logoImg.style.display = 'none';
    }
}

/**
 * Handle logo upload
 */
window.handleLogoUpload = function handleLogoUpload(event) {
    const file = event.target.files[0];
    if (!file) return;
    
    if (!file.type.startsWith('image/')) {
        showNotification('Por favor selecciona una imagen', 'error');
        return;
    }
    
    // Validar tamaño (max 5MB)
    if (file.size > 5 * 1024 * 1024) {
        showNotification('La imagen es muy grande. Máximo 5MB', 'error');
        return;
    }
    
    const reader = new FileReader();
    reader.onload = (e) => {
        const preview = document.getElementById('companyLogoPreview');
        if (preview) {
            preview.innerHTML = `<img src="${e.target.result}" style="width: 100%; height: 100%; object-fit: cover;">`;
        }
        AdminState.companyLogoData = e.target.result;
        showNotification('✅ Logo cargado. Haz clic en "Guardar Configuración"', 'success');
    };
    reader.onerror = () => {
        showNotification('Error al leer el archivo', 'error');
    };
    reader.readAsDataURL(file);
}

/**
 * Get current company ID from localStorage or default (función global)
 */
window.getCompanyId = function getCompanyId() {
    try {
        const config = JSON.parse(localStorage.getItem('shopper_config') || '{}');
        return config.company_id || 'default';
    } catch (e) {
        return 'default';
    }
}

/**
 * Save company config
 */
window.saveCompanyConfig = async function saveCompanyConfig() {
    // Buscar el input correcto (usando ID único para evitar conflicto con sidebar)
    const nameInput = document.getElementById('companyNameInput');
    
    if (!nameInput) {
        showNotification('❌ Error: campo de nombre no encontrado. ¿Estás en la sección de Empresa?', 'error');
        console.error('Campo companyNameInput no encontrado en DOM');
        return;
    }
    
    const name = (nameInput.value || '').trim();
    
    if (!name) {
        showNotification('❌ El nombre de la empresa es requerido', 'error');
        nameInput.focus();
        return;
    }
    
    try {
        // Obtener company_id (por defecto 'default')
        const companyId = window.getCompanyId() || 'default';
        
        const payload = { name };
        if (AdminState.companyLogoData) {
            payload.logo_data = AdminState.companyLogoData;
            console.log('Logo incluido en payload (tamaño aprox):', AdminState.companyLogoData.length, 'caracteres');
        }
        
        console.log('Guardando configuración empresa:', { 
            name, 
            hasLogo: !!AdminState.companyLogoData, 
            companyId,
            payloadSize: JSON.stringify(payload).length 
        });
        
        // Mostrar indicador de carga
        const saveBtn = document.querySelector('button[onclick*="saveCompanyConfig"]');
        const originalText = saveBtn ? saveBtn.textContent : '';
        if (saveBtn) {
            saveBtn.disabled = true;
            saveBtn.textContent = '⏳ Guardando...';
        }
        
        const response = await fetch('/api/admin/company?company_id=' + encodeURIComponent(companyId), {
            method: 'PUT',
            headers: { 
                'Content-Type': 'application/json',
                'X-Company-Id': companyId
            },
            body: JSON.stringify(payload)
        });
        
        // Restaurar botón
        if (saveBtn) {
            saveBtn.disabled = false;
            saveBtn.textContent = originalText;
        }
        
        if (!response.ok) {
            const errorText = await response.text();
            let errorMsg = 'Error al guardar';
            try {
                const errorData = JSON.parse(errorText);
                errorMsg = errorData.error || errorMsg;
            } catch {
                errorMsg = errorText || `HTTP ${response.status}`;
            }
            console.error('Error del servidor:', errorMsg, 'Status:', response.status);
            showNotification('❌ ' + errorMsg, 'error');
            return;
        }
        
        const data = await response.json();
        console.log('Respuesta del servidor:', data);
        
        if (data.success) {
            showNotification('✅ Configuración guardada correctamente', 'success');
            // Limpiar logo data después de guardar
            AdminState.companyLogoData = null;
            // Limpiar input de archivo
            const logoFileInput = document.getElementById('logoFile');
            if (logoFileInput) logoFileInput.value = '';
            // Recargar configuración para actualizar sidebar
            await loadCompanyConfig();
        } else {
            showNotification('❌ ' + (data.error || 'Error al guardar'), 'error');
        }
    } catch (e) {
        console.error('Error guardando configuración:', e);
        // Restaurar botón en caso de error
        const saveBtn = document.querySelector('button[onclick*="saveCompanyConfig"]');
        if (saveBtn) {
            saveBtn.disabled = false;
            saveBtn.textContent = '💾 Guardar Configuración';
        }
        showNotification('❌ Error de conexión: ' + e.message, 'error');
    }
}

async function loadStats() {
    try {
        const data = await AdminAPI.getStats();
        
        if (data.success) {
            const stats = data.stats;
            
            // Update stat cards
            const statEls = {
                'statUsers': stats.total_users,
                'statProducts': stats.total_products,
                'statShares': stats.total_shares,
                'statOrders': stats.total_orders,
                'statPending': stats.pending_orders,
                'statAmount': `$${stats.total_pending_amount.toFixed(2)}`
            };
            
            Object.entries(statEls).forEach(([id, value]) => {
                const el = document.getElementById(id);
                if (el) el.textContent = value;
            });
            
            // Update charts
            updateCharts(stats);
            
            // Update top sellers table
            const tbody = document.getElementById('topSellersBody');
            if (tbody) {
                if (stats.top_sellers.length > 0) {
                    tbody.innerHTML = stats.top_sellers.map(seller => `
                        <tr>
                            <td>${seller.creator_phone || 'N/A'}</td>
                            <td>${seller.count}</td>
                            <td>$${parseFloat(seller.total || 0).toFixed(2)}</td>
                        </tr>
                    `).join('');
                } else {
                    tbody.innerHTML = '<tr><td colspan="3" class="empty-state">No hay datos</td></tr>';
                }
            }
        }
    } catch (error) {
        console.error('Error loading stats:', error);
    }
}

/**
 * Load sent products
 */
async function loadSentProducts() {
    try {
        const [sharesData, productsData] = await Promise.all([
            AdminAPI.getShares(),
            AdminAPI.getProducts()
        ]);
        
        if (sharesData.success && productsData.success) {
            const sharesMap = {};
            sharesData.shares.forEach(share => {
                sharesMap[share.id] = share;
            });
            
            AdminState.sentProducts = productsData.products.map(product => ({
                ...product,
                share_info: sharesMap[product.share_id] || null,
                share_url: sharesMap[product.share_id] ? sharesMap[product.share_id].share_url : null
            }));
            
            // Update counters
            const uniqueLinks = new Set(AdminState.sentProducts.map(p => p.share_id));
            const totalViews = AdminState.sentProducts.reduce((sum, p) => 
                sum + (p.share_info ? p.share_info.views : p.share_views || 0), 0);
            
            const countEls = {
                'sentProductsCount': AdminState.sentProducts.length,
                'sentLinksCount': uniqueLinks.size,
                'sentViewsCount': totalViews
            };
            
            Object.entries(countEls).forEach(([id, value]) => {
                const el = document.getElementById(id);
                if (el) el.textContent = value;
            });
            
            renderSentProducts(AdminState.sentProducts);
        }
    } catch (error) {
        console.error('Error loading sent products:', error);
        const tbody = document.getElementById('sentProductsBody');
        if (tbody) {
            tbody.innerHTML = '<tr><td colspan="8" class="empty-state">Error al cargar</td></tr>';
        }
    }
}

/**
 * Render sent products table
 */
function renderSentProducts(products) {
    const tbody = document.getElementById('sentProductsBody');
    if (!tbody) return;
    
    if (products.length === 0) {
        tbody.innerHTML = '<tr><td colspan="8" class="empty-state"><div class="empty-state-icon">📤</div><p>No hay productos enviados</p></td></tr>';
        return;
    }
    
    tbody.innerHTML = products.map(product => {
        const imageUrl = product.image || getDefaultImage();
        const date = formatDate(
            product.share_created_at || product.timestamp || product.created_at,
            { hour: '2-digit', minute: '2-digit' }
        );
        // Asegurar que hay un share_id válido
        if (!product.share_id || product.share_id === 'undefined') {
            console.warn('Producto sin share_id:', product);
        }
        
        const shareUrl = product.share_url || (product.share_id && product.share_id !== 'undefined' ? `/share/${product.share_id}` : '#');
        const fullUrl = shareUrl.startsWith('http') ? shareUrl : (shareUrl !== '#' ? window.location.origin + shareUrl : '#');
        
        return `
            <tr>
                <td><img src="${imageUrl}" class="product-image" onclick="showImageModal('${imageUrl}')" onerror="this.src='${getDefaultImage()}'"></td>
                <td><strong>${product.category || 'General'}</strong></td>
                <td><strong style="color: #28a745; font-size: 16px;">$${(product.finalPrice || 0).toFixed(2)}</strong></td>
                <td>${product.creator_name || product.creator_phone || 'N/A'}</td>
                <td style="min-width: 350px;">
                    ${product.share_id && product.share_id !== 'undefined' ? `
                    <div class="link-container">
                        <code class="link-code">${fullUrl}</code>
                        <button class="btn btn-sm btn-primary" onclick="copyToClipboard('${fullUrl}', event)">📋 Copiar</button>
                        <a href="${fullUrl}" target="_blank" class="btn btn-sm btn-primary">🔗 Abrir</a>
                    </div>
                    ` : '<span style="color: #999; font-style: italic;">Sin link (producto no enviado)</span>'}
                </td>
                <td><strong style="color: #1D63FF;">${product.share_info ? product.share_info.views : product.share_views || 0}</strong></td>
                <td>${date}</td>
                <td>
                    <button class="btn btn-sm btn-primary" onclick="viewProductDetails('${product.share_id}')">👁️ Ver</button>
                </td>
            </tr>
        `;
    }).join('');
}

/**
 * Filter sent products
 */
function filterSentProducts() {
    const search = document.getElementById('sentSearch')?.value.toLowerCase() || '';
    const filtered = AdminState.sentProducts.filter(p => 
        (p.category || '').toLowerCase().includes(search) ||
        (p.creator_name || '').toLowerCase().includes(search) ||
        (p.creator_phone || '').includes(search) ||
        (p.share_url || '').toLowerCase().includes(search) ||
        (p.share_id || '').includes(search)
    );
    renderSentProducts(filtered);
}

/**
 * Load all products
 */
async function loadProducts() {
    try {
        const data = await AdminAPI.getProducts();
        
        if (data.success) {
            AdminState.allProducts = data.products;
            renderProducts(AdminState.allProducts);
        }
    } catch (error) {
        console.error('Error loading products:', error);
        const tbody = document.getElementById('productsBody');
        if (tbody) {
            tbody.innerHTML = '<tr><td colspan="6" class="empty-state">Error al cargar</td></tr>';
        }
    }
}

/**
 * Render products table
 */
function renderProducts(products) {
    const tbody = document.getElementById('productsBody');
    if (!tbody) return;
    
    if (products.length === 0) {
        tbody.innerHTML = '<tr><td colspan="6" class="empty-state"><div class="empty-state-icon">📦</div><p>No hay productos</p></td></tr>';
        return;
    }
    
    tbody.innerHTML = products.map(product => {
        const imageUrl = product.image || getDefaultImage();
        const date = formatDate(product.timestamp || product.created_at);
        
        return `
            <tr>
                <td><img src="${imageUrl}" class="product-image" onclick="showImageModal('${imageUrl}')" onerror="this.src='${getDefaultImage()}'"></td>
                <td><strong>${product.category || 'General'}</strong></td>
                <td>$${(product.basePrice || 0).toFixed(2)}</td>
                <td><strong style="color: #28a745;">$${(product.finalPrice || 0).toFixed(2)}</strong></td>
                <td>${product.creator_name || product.creator_phone || 'N/A'}</td>
                <td>${date}</td>
            </tr>
        `;
    }).join('');
}

/**
 * Filter products
 */
function filterProducts() {
    const search = document.getElementById('productSearch')?.value.toLowerCase() || '';
    const filtered = AdminState.allProducts.filter(p => 
        (p.category || '').toLowerCase().includes(search) ||
        (p.creator_name || '').toLowerCase().includes(search) ||
        (p.creator_phone || '').includes(search)
    );
    renderProducts(filtered);
}

/**
 * Load shares
 */
async function loadShares() {
    try {
        const data = await AdminAPI.getShares();
        
        if (data.success) {
            AdminState.allShares = data.shares;
            renderShares(AdminState.allShares);
        }
    } catch (error) {
        console.error('Error loading shares:', error);
        const tbody = document.getElementById('sharesBody');
        if (tbody) {
            tbody.innerHTML = '<tr><td colspan="7" class="empty-state">Error al cargar</td></tr>';
        }
    }
}

/**
 * Render shares table
 */
function renderShares(shares) {
    const tbody = document.getElementById('sharesBody');
    if (!tbody) return;
    
    if (shares.length === 0) {
        tbody.innerHTML = '<tr><td colspan="7" class="empty-state"><div class="empty-state-icon">🔗</div><p>No hay galerías</p></td></tr>';
        return;
    }
    
    tbody.innerHTML = shares.map(share => {
        const created = formatDate(share.created_at);
        const expires = formatDate(share.expires_at);
        
        return `
            <tr>
                <td><code>${share.id}</code></td>
                <td>${share.creator_name || share.creator_phone || 'N/A'}</td>
                <td><strong>${share.products_count}</strong></td>
                <td>${share.views}</td>
                <td>${created}</td>
                <td>${expires}</td>
                <td><a href="${share.share_url}" target="_blank" class="btn btn-sm btn-primary">Abrir</a></td>
            </tr>
        `;
    }).join('');
}

/**
 * Filter shares
 */
function filterShares() {
    const search = document.getElementById('shareSearch')?.value.toLowerCase() || '';
    const filtered = AdminState.allShares.filter(s => 
        (s.creator_name || '').toLowerCase().includes(search) ||
        (s.creator_phone || '').includes(search) ||
        s.id.includes(search)
    );
    renderShares(filtered);
}

/**
 * Load orders
 */
async function loadOrders() {
    try {
        const status = document.getElementById('orderStatusFilter')?.value || 'all';
        const companyId = window.getCompanyId();
        
        const url = `/api/admin/orders?company_id=${encodeURIComponent(companyId)}&status=${status}`;
        const response = await fetch(url, {
            headers: {
                'X-Company-Id': companyId
            }
        });
        
        const data = await response.json();
        console.log('Pedidos cargados:', data);
        
        if (data.success) {
            AdminState.allOrders = data.orders || [];
            renderOrders(AdminState.allOrders);
        } else {
            console.error('Error en respuesta:', data.error);
            showNotification('Error cargando pedidos: ' + (data.error || 'Error desconocido'), 'error');
            const tbody = document.getElementById('ordersBody');
            if (tbody) {
                tbody.innerHTML = '<tr><td colspan="8" class="empty-state">Error al cargar</td></tr>';
            }
        }
    } catch (error) {
        console.error('Error loading orders:', error);
        showNotification('Error de conexión al cargar pedidos', 'error');
        const tbody = document.getElementById('ordersBody');
        if (tbody) {
            tbody.innerHTML = '<tr><td colspan="8" class="empty-state">Error al cargar</td></tr>';
        }
    }
}

/**
 * Render orders table
 */
function renderOrders(orders) {
    const tbody = document.getElementById('ordersBody');
    if (!tbody) return;
    
    if (orders.length === 0) {
        tbody.innerHTML = '<tr><td colspan="8" class="empty-state"><div class="empty-state-icon">🛒</div><p>No hay pedidos</p></td></tr>';
        return;
    }
    
    tbody.innerHTML = orders.map(order => {
        const date = formatDate(order.created_at);
        
        // Determinar clase y texto del badge según estado
        let statusClass, statusText;
        if (order.status === 'paid') {
            statusClass = 'badge-success';
            statusText = '💰 Pagado';
        } else if (order.status === 'confirmed') {
            statusClass = 'badge-confirmed';
            statusText = '✅ Confirmado';
        } else {
            statusClass = 'badge-pending';
            statusText = '⏳ Pendiente';
        }
        
        return `
            <tr>
                <td><code>${order.id}</code></td>
                <td><strong>${order.customer_name || 'Sin nombre'}</strong></td>
                <td>${order.creator_name || order.creator_phone || 'N/A'}</td>
                <td>${order.selected_products.length} producto(s)</td>
                <td><strong style="color: #28a745;">$${parseFloat(order.total_amount || 0).toFixed(2)}</strong></td>
                <td><span class="badge ${statusClass}">${statusText}</span></td>
                <td>${date}</td>
                <td>
                    ${order.status === 'pending' ? 
                        `<button class="btn btn-success btn-sm" onclick="openConfirmModal('${order.id}', 'confirmed')">Confirmar</button> ` : 
                        ''
                    }
                    ${order.status === 'confirmed' ? 
                        `<button class="btn btn-primary btn-sm" onclick="openConfirmModal('${order.id}', 'paid')" style="background: #28a745;">💰 Pagado</button> ` : 
                        ''
                    }
                    <button class="btn btn-primary btn-sm" onclick="viewOrderDetails('${order.id}')">Ver</button>
                </td>
            </tr>
        `;
    }).join('');
}

/**
 * Filter orders
 */
function filterOrders() {
    const search = document.getElementById('orderSearch')?.value.toLowerCase() || '';
    const filtered = AdminState.allOrders.filter(o => 
        (o.customer_name || '').toLowerCase().includes(search) ||
        (o.creator_name || '').toLowerCase().includes(search) ||
        (o.creator_phone || '').includes(search) ||
        o.id.includes(search)
    );
    renderOrders(filtered);
}

/**
 * View product details
 */
function viewProductDetails(shareId) {
    const share = AdminState.allShares.find(s => s.id === shareId);
    if (share) {
        window.open(share.share_url, '_blank');
    } else {
        window.open(`/share/${shareId}`, '_blank');
    }
}

/**
 * Show image modal
 */
function showImageModal(imageUrl) {
    const modal = document.getElementById('imageModal');
    const img = document.getElementById('modalImage');
    if (modal && img) {
        img.src = imageUrl;
        modal.style.display = 'block';
    }
}

/**
 * Close image modal
 */
function closeImageModal() {
    const modal = document.getElementById('imageModal');
    if (modal) {
        modal.style.display = 'none';
    }
}

/**
 * Open confirm order modal
 */
function openConfirmModal(orderId, newStatus = 'confirmed') {
    AdminState.currentOrderId = orderId;
    AdminState.currentOrderStatus = newStatus;
    const order = AdminState.allOrders.find(o => o.id === orderId);
    if (!order) return;
    
    const actionText = newStatus === 'paid' ? 'Marcar como Pagado' : 'Confirmar';
    const actionTitle = newStatus === 'paid' ? '💰 Marcar como Pagado' : '✅ Confirmar Pedido';
    
    const content = `
        <div style="margin-bottom: 15px;">
            <strong>Pedido ID:</strong> ${order.id}<br>
            <strong>👤 Cliente:</strong> <strong style="color: #1D63FF;">${order.customer_name || 'Sin nombre'}</strong><br>
            <strong>Vendedor:</strong> ${order.creator_name || order.creator_phone || 'N/A'}<br>
            <strong>Total:</strong> $${parseFloat(order.total_amount || 0).toFixed(2)}
        </div>
        <div style="background: #f8f9fa; padding: 15px; border-radius: 8px;">
            <strong>Productos:</strong><br>
            ${order.selected_products.map((p, i) => `${i+1}. ${p.category || 'General'} - $${(p.finalPrice || 0).toFixed(2)}`).join('<br>')}
        </div>
    `;
    
    const contentEl = document.getElementById('confirmModalContent');
    const modal = document.getElementById('confirmModal');
    const modalTitle = modal.querySelector('h3');
    const confirmBtn = modal.querySelector('.btn-success');
    
    if (contentEl && modal) {
        contentEl.innerHTML = content;
        if (modalTitle) modalTitle.textContent = actionTitle;
        if (confirmBtn) confirmBtn.textContent = actionText;
        modal.style.display = 'block';
    }
}

/**
 * Close confirm modal
 */
function closeConfirmModal() {
    const modal = document.getElementById('confirmModal');
    const notesEl = document.getElementById('confirmNotes');
    if (modal) modal.style.display = 'none';
    if (notesEl) notesEl.value = '';
    AdminState.currentOrderId = null;
    AdminState.currentOrderStatus = 'confirmed';
}

/**
 * Confirm order
 */
async function confirmOrder() {
    if (!AdminState.currentOrderId) return;
    
    const notesEl = document.getElementById('confirmNotes');
    const notes = notesEl ? notesEl.value : '';
    const status = AdminState.currentOrderStatus || 'confirmed';
    
    try {
        const data = await AdminAPI.confirmOrder(AdminState.currentOrderId, notes, status);
        
        if (data.success) {
            const message = status === 'paid' 
                ? '💰 Pedido marcado como pagado correctamente'
                : '✅ Pedido confirmado correctamente';
            showNotification(message, 'success');
            closeConfirmModal();
            loadOrders();
            loadStats();
        } else {
            showNotification('Error: ' + (data.error || 'No se pudo actualizar'), 'error');
        }
    } catch (error) {
        console.error('Error confirming order:', error);
        showNotification('Error al actualizar el pedido', 'error');
    }
}

/**
 * View order details
 */
function viewOrderDetails(orderId) {
    const order = AdminState.allOrders.find(o => o.id === orderId);
    if (!order) return;
    
    const statusText = order.status === 'paid' ? '💰 Pagado' : 
                      order.status === 'confirmed' ? '✅ Confirmado' : 
                      '⏳ Pendiente';
    
    const details = `
Pedido ID: ${order.id}
👤 Cliente: ${order.customer_name || 'Sin nombre'}
Vendedor: ${order.creator_name || order.creator_phone}
Total: $${parseFloat(order.total_amount || 0).toFixed(2)}
Estado: ${statusText}
Fecha: ${formatDate(order.created_at, { hour: '2-digit', minute: '2-digit' })}
${order.confirmed_at ? `Confirmado: ${formatDate(order.confirmed_at, { hour: '2-digit', minute: '2-digit' })}` : ''}
${order.paid_at ? `Pagado: ${formatDate(order.paid_at, { hour: '2-digit', minute: '2-digit' })}` : ''}

Productos:
${order.selected_products.map((p, i) => `${i+1}. ${p.category || 'General'} - $${(p.finalPrice || 0).toFixed(2)}`).join('\n')}

${order.notes ? `Notas: ${order.notes}` : ''}
    `;
    
    alert(details);
}

/**
 * Get default placeholder image
 */
function getDefaultImage() {
    return 'data:image/svg+xml;base64,PHN2ZyB3aWR0aD0iODAiIGhlaWdodD0iODAiIHZpZXdCb3g9IjAgMCA4MCA4MCIgZmlsbD0ibm9uZSIgeG1sbnM9Imh0dHA6Ly93d3cudzMub3JnLzIwMDAvc3ZnIj4KPHJlY3Qgd2lkdGg9IjgwIiBoZWlnaHQ9IjgwIiBmaWxsPSIjZThlOWViIi8+CjxwYXRoIGQ9Ik00MCA0MEMzOC4zIDQwIDM3IDQxLjMgMzcgNDNDMzcgNDQuNyAzOC4zIDQ2IDQwIDQ2QzQxLjcgNDYgNDMgNDQuNyA0MyA0M0M0MyA0MS4zIDQxLjcgNDAgNDAgNDBaIiBmaWxsPSIjOTk5Ii8+Cjwvc3ZnPg==';
}

/**
 * Draw mini chart in widget
 */
function drawMiniChart(containerId, type = 'line', data = []) {
    const container = document.getElementById(containerId);
    if (!container) return;
    
    // Generate sample data if empty
    if (data.length === 0) {
        data = Array.from({ length: 7 }, () => Math.random() * 40 + 30);
    }
    
    const width = container.offsetWidth;
    const height = 60;
    const padding = 4;
    const chartWidth = width - (padding * 2);
    const chartHeight = height - (padding * 2);
    
    // Normalize data
    const max = Math.max(...data);
    const min = Math.min(...data);
    const range = max - min || 1;
    const normalized = data.map(v => (v - min) / range);
    
    // Create SVG
    const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    svg.setAttribute('width', width);
    svg.setAttribute('height', height);
    svg.style.cssText = 'overflow: visible;';
    
    if (type === 'line') {
        // Line chart with points
        const points = normalized.map((val, i) => {
            const x = padding + (i / (normalized.length - 1 || 1)) * chartWidth;
            const y = padding + chartHeight - (val * chartHeight);
            return `${x},${y}`;
        }).join(' ');
        
        // Smooth line path
        let path = `M ${padding},${padding + chartHeight}`;
        normalized.forEach((val, i) => {
            const x = padding + (i / (normalized.length - 1 || 1)) * chartWidth;
            const y = padding + chartHeight - (val * chartHeight);
            if (i === 0) {
                path += ` L ${x},${y}`;
            } else {
                const prevX = padding + ((i - 1) / (normalized.length - 1 || 1)) * chartWidth;
                const prevY = padding + chartHeight - (normalized[i - 1] * chartHeight);
                const cpX1 = prevX + (x - prevX) / 3;
                const cpY1 = prevY;
                const cpX2 = x - (x - prevX) / 3;
                const cpY2 = y;
                path += ` C ${cpX1},${prevY} ${cpX2},${cpY2} ${x},${y}`;
            }
        });
        
        const pathEl = document.createElementNS('http://www.w3.org/2000/svg', 'path');
        pathEl.setAttribute('d', path);
        pathEl.setAttribute('fill', 'none');
        pathEl.setAttribute('stroke', 'rgba(255,255,255,0.6)');
        pathEl.setAttribute('stroke-width', '2');
        svg.appendChild(pathEl);
        
        // Points
        normalized.forEach((val, i) => {
            const x = padding + (i / (normalized.length - 1 || 1)) * chartWidth;
            const y = padding + chartHeight - (val * chartHeight);
            const circle = document.createElementNS('http://www.w3.org/2000/svg', 'circle');
            circle.setAttribute('cx', x);
            circle.setAttribute('cy', y);
            circle.setAttribute('r', '3');
            circle.setAttribute('fill', 'rgba(255,255,255,0.9)');
            svg.appendChild(circle);
        });
    } else if (type === 'area') {
        // Area chart
        let path = `M ${padding},${padding + chartHeight}`;
        normalized.forEach((val, i) => {
            const x = padding + (i / (normalized.length - 1 || 1)) * chartWidth;
            const y = padding + chartHeight - (val * chartHeight);
            path += ` L ${x},${y}`;
        });
        path += ` L ${padding + chartWidth},${padding + chartHeight} Z`;
        
        const pathEl = document.createElementNS('http://www.w3.org/2000/svg', 'path');
        pathEl.setAttribute('d', path);
        pathEl.setAttribute('fill', 'rgba(255,255,255,0.3)');
        pathEl.setAttribute('stroke', 'rgba(255,255,255,0.6)');
        pathEl.setAttribute('stroke-width', '1.5');
        svg.appendChild(pathEl);
    } else if (type === 'bar') {
        // Bar chart
        if (normalized.length > 0) {
            const barSpacing = 2;
            const totalSpacing = (normalized.length - 1) * barSpacing;
            const barWidth = Math.max(1, (chartWidth - totalSpacing) / normalized.length);
            
            normalized.forEach((val, i) => {
                const x = padding + (i * (chartWidth / normalized.length)) + (i * barSpacing);
                const y = padding + chartHeight - (val * chartHeight);
                const barHeight = Math.max(0, val * chartHeight); // Evitar negativo
                
                if (barWidth > 0 && barHeight > 0) {
                    const rect = document.createElementNS('http://www.w3.org/2000/svg', 'rect');
                    rect.setAttribute('x', x);
                    rect.setAttribute('y', y);
                    rect.setAttribute('width', barWidth);
                    rect.setAttribute('height', barHeight);
                    rect.setAttribute('fill', 'rgba(255,255,255,0.7)');
                    svg.appendChild(rect);
                }
            });
        }
    }
    
    container.innerHTML = '';
    container.appendChild(svg);
}

/**
 * Update charts after stats loaded
 */
function updateCharts(stats) {
    // Generate trend data based on stats
    setTimeout(() => {
        // Solo dibujar charts si los contenedores existen
        try {
            if (document.getElementById('chartUsers')) drawMiniChart('chartUsers', 'line');
            if (document.getElementById('chartProducts')) drawMiniChart('chartProducts', 'line');
            if (document.getElementById('chartShares')) drawMiniChart('chartShares', 'line');
            if (document.getElementById('chartOrders')) drawMiniChart('chartOrders', 'line');
            if (document.getElementById('chartPending')) drawMiniChart('chartPending', 'area');
            if (document.getElementById('chartAmount')) drawMiniChart('chartAmount', 'bar');
        } catch (e) {
            console.warn('Error dibujando charts:', e);
        }
    }, 100);
}

/**
 * Export sent links to clipboard (all links)
 */
function exportSentLinks() {
    const links = AdminState.sentProducts
        .filter(p => p.share_url || p.share_id)
        .map(p => {
            const shareUrl = p.share_url || `/share/${p.share_id}`;
            return shareUrl.startsWith('http') ? shareUrl : window.location.origin + shareUrl;
        });
    
    const uniqueLinks = [...new Set(links)];
    
    if (uniqueLinks.length === 0) {
        showNotification('No hay links para exportar', 'warning');
        return;
    }
    
    const text = uniqueLinks.join('\n');
    
    if (navigator.clipboard) {
        navigator.clipboard.writeText(text).then(() => {
            showNotification(`✅ ${uniqueLinks.length} links copiados al portapapeles`, 'success');
        }).catch(() => {
            downloadLinksFile(text);
        });
    } else {
        downloadLinksFile(text);
    }
}

/**
 * Download links as text file
 */
function downloadLinksFile(content) {
    const blob = new Blob([content], { type: 'text/plain' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `links-compartidos-${new Date().toISOString().split('T')[0]}.txt`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    showNotification('✅ Links descargados como archivo', 'success');
}

