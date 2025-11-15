        // Migración de datos antiguos (chopper_* → shopper_*)
        function migrateOldData() {
            // Migrar productos
            if (localStorage.getItem('chopper_products') && !localStorage.getItem('shopper_products')) {
                const oldProducts = localStorage.getItem('chopper_products');
                localStorage.setItem('shopper_products', oldProducts);
                localStorage.removeItem('chopper_products');
                console.log('✅ Datos migrados: chopper_products → shopper_products');
            }
            // Migrar configuración
            if (localStorage.getItem('chopper_settings') && !localStorage.getItem('shopper_settings')) {
                const oldSettings = localStorage.getItem('chopper_settings');
                localStorage.setItem('shopper_settings', oldSettings);
                localStorage.removeItem('chopper_settings');
                console.log('✅ Datos migrados: chopper_settings → shopper_settings');
            }
        }
        
        // Ejecutar migración al cargar
        migrateOldData();
        
        // Cargar productos desde localStorage o URL
        async function loadProducts() {
            // Verificar si estamos en modo de vista compartida
            const urlParams = new URLSearchParams(window.location.search);
            const viewMode = urlParams.get('view');
            const shareId = urlParams.get('share');
            
            // Guardar shareId globalmente para actualizaciones
            if (shareId) {
                currentShareId = shareId;
            }
            
            if (viewMode === 'shared' || shareId) {
                // Modo de vista compartida - cargar desde backend o localStorage
                if (shareId) {
                    // Cargar desde backend usando share_id (esperar a que termine)
                    await loadSharedProductsFromBackend(shareId);
                } else {
                    // Modo local: mostrar productos recientes del localStorage
                    loadSharedProductsLocal();
                }
            } else {
                // Cargar desde localStorage normalmente
                products = JSON.parse(localStorage.getItem('shopper_products') || '[]');
            }
        }
        
        // Variable global para el intervalo de actualización automática
        let autoRefreshInterval = null;
        let currentShareId = null;
        
        // Cargar productos compartidos desde el backend
        async function loadSharedProductsFromBackend(shareId, showLoading = false) {
            try {
                if (showLoading) {
                    updateRefreshButton(true);
                }
                
                console.log(`🔍 Cargando productos desde backend, share_id: ${shareId}`);
                
                // Primero obtener información del share
                const shareResponse = await fetch(`/api/share/${shareId}`);
                if (!shareResponse.ok) {
                    const errorData = await shareResponse.json().catch(() => ({ error: 'Error desconocido' }));
                    throw new Error(errorData.error || 'Share no encontrado');
                }
                
                const shareData = await shareResponse.json();
                console.log('📦 Información del share:', shareData);
                
                if (shareData.success && shareData.share) {
                    // Verificar si el share es dinámico
                    const isDynamic = shareData.share.dynamic || false;
                    const creatorPhone = shareData.share.creator_phone;
                    
                    // Siempre intentar cargar productos del share primero (fallback seguro)
                    const shareProducts = shareData.share.products || [];
                    
                    if (isDynamic && creatorPhone) {
                        // Share dinámico: intentar cargar productos recientes del creator
                        console.log(`🔄 Share dinámico detectado, cargando productos recientes de: ${creatorPhone}`);
                        try {
                            const productsResponse = await fetch(`/api/products?creator_phone=${encodeURIComponent(creatorPhone)}`);
                            
                            if (productsResponse.ok) {
                                const productsData = await productsResponse.json();
                                if (productsData.success && productsData.products && productsData.products.length > 0) {
                                    // Convertir productos del backend al formato esperado
                                    products = productsData.products.map(product => ({
                                        id: product.id,
                                        basePrice: product.basePrice || product.base_price,
                                        finalPrice: product.finalPrice || product.final_price,
                                        category: product.category || 'General',
                                        timestamp: product.timestamp || product.created_at,
                                        image: product.image || product.image_uri || null // INCLUIR imágenes
                                    }))
                                    .sort((a, b) => {
                                        const timeA = new Date(a.timestamp || 0).getTime();
                                        const timeB = new Date(b.timestamp || 0).getTime();
                                        return timeB - timeA;
                                    })
                                    .slice(0, 50); // Últimos 50 productos
                                    
                                    console.log(`✅ ${products.length} productos dinámicos cargados del backend`);
                                } else {
                                    // Fallback: usar productos del share si no hay en backend
                                    products = shareProducts;
                                    console.log(`⚠️ No hay productos en backend, usando ${products.length} productos del share`);
                                }
                            } else {
                                // Fallback: usar productos del share si falla la petición
                                products = shareProducts;
                                console.log(`⚠️ Error al cargar productos del backend, usando ${products.length} productos del share`);
                            }
                        } catch (error) {
                            // Fallback: usar productos del share si hay error
                            products = shareProducts;
                            console.error('Error cargando productos dinámicos:', error);
                            console.log(`⚠️ Usando ${products.length} productos del share como fallback`);
                        }
                    } else {
                        // Share estático: usar productos guardados en el share
                        products = shareProducts;
                        console.log(`📋 ${products.length} productos estáticos cargados del share`);
                    }
                    
                    // Si aún no hay productos, mostrar mensaje
                    if (products.length === 0) {
                        console.warn('⚠️ No se encontraron productos en el share');
                    }
                    
                    // Cambiar a modo de solo lectura
                    document.body.classList.add('shared-view');
                    
                    console.log(`✅ Total: ${products.length} productos cargados`);
                    
                    // Actualizar UI
                    updateStats();
                    updateGallery();
                    updateRefreshButton(false);
                    updateLastRefreshTime();
                } else {
                    console.error('❌ Estructura de datos inválida:', shareData);
                    throw new Error('Datos inválidos del servidor');
                }
            } catch (error) {
                console.error('❌ Error cargando productos desde backend:', error);
                updateRefreshButton(false);
                // Mostrar mensaje de error
                products = [];
                
                const showError = () => {
                    const productsList = document.getElementById('productsList');
                    if (productsList) {
                        productsList.innerHTML = `
                            <div style="text-align: center; padding: 40px; color: #d32f2f;">
                                <h3>❌ Error al cargar productos</h3>
                                <p>${error.message || 'Este link ha expirado o no existe.'}</p>
                                <p style="font-size: 12px; margin-top: 10px; color: #999;">Share ID: ${shareId}</p>
                            </div>
                        `;
                    }
                };
                
                if (document.readyState === 'loading') {
                    document.addEventListener('DOMContentLoaded', showError);
                } else {
                    showError();
                }
            }
        }
        
        // Función para actualizar productos manualmente
        async function refreshSharedProducts() {
            if (currentShareId) {
                await loadSharedProductsFromBackend(currentShareId, true);
            }
        }
        
        // Actualizar estado del botón de actualizar
        function updateRefreshButton(loading) {
            const refreshBtn = document.getElementById('refreshProductsBtn');
            if (refreshBtn) {
                if (loading) {
                    refreshBtn.disabled = true;
                    refreshBtn.innerHTML = '🔄 Actualizando...';
                } else {
                    refreshBtn.disabled = false;
                    refreshBtn.innerHTML = '🔄 Actualizar Productos';
                }
            }
        }
        
        // Actualizar tiempo de última actualización
        function updateLastRefreshTime() {
            const lastRefresh = document.getElementById('lastRefreshTime');
            if (lastRefresh) {
                const now = new Date();
                lastRefresh.textContent = `Última actualización: ${now.toLocaleTimeString()}`;
            }
        }
        
        // Iniciar actualización automática cada 10 segundos
        function startAutoRefresh(shareId) {
            // Limpiar intervalo anterior si existe
            if (autoRefreshInterval) {
                clearInterval(autoRefreshInterval);
            }
            
            currentShareId = shareId;
            
            // Actualizar cada 10 segundos
            autoRefreshInterval = setInterval(() => {
                console.log('🔄 Actualización automática de productos...');
                loadSharedProductsFromBackend(shareId, false).catch(error => {
                    console.error('Error en actualización automática:', error);
                });
            }, 10000); // 10 segundos
            
            console.log('✅ Actualización automática iniciada (cada 10 segundos)');
        }
        
        // Detener actualización automática
        function stopAutoRefresh() {
            if (autoRefreshInterval) {
                clearInterval(autoRefreshInterval);
                autoRefreshInterval = null;
                console.log('⏹️ Actualización automática detenida');
            }
        }
        
        // Cargar productos compartidos (vista pública local)
        function loadSharedProductsLocal() {
            try {
                // Obtener productos recientes desde localStorage
                const allProducts = JSON.parse(localStorage.getItem('shopper_products') || '[]');
                
                // Ordenar por timestamp (más recientes primero) y tomar los últimos 50
                const recentProducts = allProducts
                    .sort((a, b) => {
                        const timeA = new Date(a.timestamp || 0).getTime();
                        const timeB = new Date(b.timestamp || 0).getTime();
                        return timeB - timeA;
                    })
                    .slice(0, 50);
                
                // Incluir imágenes en vista compartida
                products = recentProducts.map(product => ({
                    id: product.id,
                    basePrice: product.basePrice,
                    finalPrice: product.finalPrice,
                    category: product.category || 'General',
                    timestamp: product.timestamp,
                    image: product.image || null // INCLUIR imágenes
                }));
                
                // Cambiar a modo de solo lectura
                document.body.classList.add('shared-view');
                
                // Mostrar mensaje informativo
                if (products.length > 0) {
                    console.log(`📋 Mostrando ${products.length} productos recientes en vista compartida`);
                }
            } catch (error) {
                console.error('Error cargando productos compartidos:', error);
                products = [];
            }
        }
        
        // Inicializar productos (debe ejecutarse primero)
        // Usar IIFE async para manejar la carga asíncrona
        (async () => {
            await loadProducts();
            // Inicializar después de cargar productos
            setTimeout(() => {
                updateStats();
                updateGallery();
            }, 100);
        })();
        
        // Inicializar categorías y renderizar botones al cargar (después de que se definan las funciones)
        // Esto se hará en el evento DOMContentLoaded más adelante
        
        let selectedCategory = 'General';
        let currentStream = null;
        let capturedImage = null;
        let selectedProducts = new Set();
        let filteredProducts = [];
        
        // Categorías por defecto
        const DEFAULT_CATEGORIES = ['General', 'Electrónica', 'Ropa', 'Hogar', 'Deportes', 'Otros'];
        
        // Cargar categorías desde localStorage
        function loadCategories() {
            const savedCategories = localStorage.getItem('shopper_categories');
            if (savedCategories) {
                try {
                    return JSON.parse(savedCategories);
                } catch (e) {
                    console.error('Error loading categories:', e);
                    return DEFAULT_CATEGORIES;
                }
            }
            return DEFAULT_CATEGORIES;
        }
        
        // Guardar categorías en localStorage
        function saveCategories(categories) {
            localStorage.setItem('shopper_categories', JSON.stringify(categories));
        }
        
        // Obtener categorías actuales
        function getCategories() {
            return loadCategories();
        }
        
        // Agregar nueva categoría
        function addCategory(categoryName) {
            if (!categoryName || categoryName.trim() === '') {
                return false;
            }
            const categories = getCategories();
            const trimmedName = categoryName.trim();
            if (categories.includes(trimmedName)) {
                return false; // Ya existe
            }
            categories.push(trimmedName);
            saveCategories(categories);
            return true;
        }
        
        // Eliminar categoría
        function removeCategory(categoryName) {
            const categories = getCategories();
            const index = categories.indexOf(categoryName);
            if (index > -1 && categoryName !== 'General') { // No permitir eliminar "General"
                categories.splice(index, 1);
                saveCategories(categories);
                return true;
            }
            return false;
        }
        
        // Renombrar categoría
        function renameCategory(oldName, newName) {
            if (!newName || newName.trim() === '') {
                return false;
            }
            const categories = getCategories();
            const index = categories.indexOf(oldName);
            if (index > -1) {
                const trimmedNewName = newName.trim();
                if (categories.includes(trimmedNewName) && trimmedNewName !== oldName) {
                    return false; // El nuevo nombre ya existe
                }
                categories[index] = trimmedNewName;
                saveCategories(categories);
                // Actualizar productos con la categoría renombrada
                products.forEach(product => {
                    if (product.category === oldName) {
                        product.category = trimmedNewName;
                    }
                });
                localStorage.setItem('shopper_products', JSON.stringify(products));
                return true;
            }
            return false;
        }
        
        // Tabla de comisiones Panamá TREND SHOPPER
        let commissionRanges = [
            { minPrice: 0.01, maxPrice: 7.00, type: 'fixed', amount: 3.00 },
            { minPrice: 7.01, maxPrice: 15.00, type: 'fixed', amount: 5.00 },
            { minPrice: 15.01, maxPrice: 90.00, type: 'fixed', amount: 7.00 },
            { minPrice: 90.01, maxPrice: 150.00, type: 'fixed', amount: 9.00 },
            { minPrice: 150.01, maxPrice: 350.00, type: 'fixed', amount: 10.00 },
            { minPrice: 350.01, maxPrice: 999999, type: 'percentage', rate: 10 }
        ];
        
        let taxRate = 7; // 7%
        
        // Cargar configuración guardada
        // Variable global para el número del vendedor
        let vendorPhone = '';
        
        function loadSettings() {
            const saved = localStorage.getItem('shopper_settings');
            if (saved) {
                try {
                    const settings = JSON.parse(saved);
                    // Cargar número del vendedor
                    if (settings.vendorPhone) {
                        vendorPhone = settings.vendorPhone;
                    }
                    if (settings.priceConfig) {
                        taxRate = settings.priceConfig.taxRate || 7;
                        if (settings.priceConfig.commissionRanges && settings.priceConfig.commissionRanges.length > 0) {
                            // Validar que tenga la estructura correcta (type, amount o rate)
                            const validRanges = settings.priceConfig.commissionRanges.filter(range => 
                                range.type && (range.type === 'fixed' ? range.amount !== undefined : range.rate !== undefined)
                            );
                            
                            // Si no hay rangos válidos o tienen estructura antigua, usar valores por defecto
                            if (validRanges.length === 0 || !validRanges[0].type) {
                                console.log('Configuración antigua detectada, usando valores por defecto');
                                // No cambiar commissionRanges, usar los valores por defecto ya definidos
                            } else {
                                commissionRanges = validRanges;
                            }
                        }
                    }
                } catch (e) {
                    console.error('Error loading settings:', e);
                    // Usar valores por defecto si hay error
                }
            }
        }
        
        // Guardar configuración
        function saveSettings() {
            const settings = {
                vendorPhone: vendorPhone,
                priceConfig: {
                    taxRate: taxRate,
                    commissionRanges: commissionRanges
                }
            };
            localStorage.setItem('shopper_settings', JSON.stringify(settings));
        }
        
        // Price calculation - Nueva tabla Panamá TREND SHOPPER
        // Fórmula: Artículo + (Artículo × 7%) + Comisión = Total
        function calculateFinalPrice(basePrice) {
            // Calcular impuesto sobre el artículo: Artículo × 7%
            const taxAmount = basePrice * (taxRate / 100);
            
            let commissionAmount = 0;
            let commissionInfo = { type: 'fixed', rate: null, amount: null };
            
            // Buscar el rango de comisión
            for (const range of commissionRanges) {
                if (basePrice >= range.minPrice && basePrice <= range.maxPrice) {
                    if (range.type === 'fixed') {
                        commissionAmount = range.amount || 0;
                        commissionInfo = { type: 'fixed', amount: range.amount, rate: null };
                    } else {
                        commissionAmount = basePrice * ((range.rate || 0) / 100);
                        commissionInfo = { type: 'percentage', rate: range.rate, amount: null };
                    }
                    break;
                }
            }
            
            // Calcular precio final: Artículo + (Artículo × 7%) + Comisión
            const finalPrice = basePrice + taxAmount + commissionAmount;
            
            return {
                basePrice,
                taxRate,
                taxAmount: Math.round(taxAmount * 100) / 100,
                commissionInfo,
                commissionAmount: Math.round(commissionAmount * 100) / 100,
                finalPrice: Math.round(finalPrice * 100) / 100
            };
        }
        
        // Cargar configuración al iniciar
        loadSettings();
        
        function showTab(tabName) {
            // Hide all tabs
            document.querySelectorAll('.tab-content').forEach(tab => {
                tab.classList.remove('active');
            });
            document.querySelectorAll('.tab').forEach(tab => {
                tab.classList.remove('active');
            });
            
            // Show selected tab
            const tabContent = document.getElementById(tabName);
            if (tabContent) {
                tabContent.classList.add('active');
            }
            
            // Activate the corresponding tab button
            const tabButtons = document.querySelectorAll('.tab');
            tabButtons.forEach(button => {
                if (button.getAttribute('onclick') && button.getAttribute('onclick').includes(tabName)) {
                    button.classList.add('active');
                }
            });
            
            // Verificar si estamos en modo de vista compartida
            const urlParams = new URLSearchParams(window.location.search);
            const viewMode = urlParams.get('view');
            const shareId = urlParams.get('share');
            
            if (viewMode === 'shared' || shareId) {
                // En modo compartido, solo mostrar galería
                if (tabName === 'gallery') {
                    updateGallery();
                }
                // Ocultar otras pestañas en modo compartido
                if (tabName !== 'gallery') {
                    showTab('gallery');
                }
            } else {
                // Modo normal
                if (tabName === 'gallery') {
                    updateGallery();
                } else if (tabName === 'home') {
                    updateStats();
                } else if (tabName === 'camera') {
                    // NO activar cámara automáticamente - el usuario debe presionar el botón
                    // Detener cualquier cámara que esté activa
                    stopCamera();
                    
                    // Solo asegurar que el placeholder esté visible
                    const cameraPlaceholder = document.getElementById('cameraPlaceholder');
                    const video = document.getElementById('video');
                    const cameraControls = document.getElementById('cameraControls');
                    const startCameraBtn = document.getElementById('startCameraBtn');
                    
                    if (cameraPlaceholder) {
                        cameraPlaceholder.style.display = 'block';
                        // Restaurar contenido original del placeholder
                        cameraPlaceholder.innerHTML = `
                            <div style="font-size: 60px; margin-bottom: 20px;">📷</div>
                            <h3>Activar Cámara</h3>
                            <p style="opacity: 0.8; margin-top: 10px; margin-bottom: 20px;">Presiona el botón para activar la cámara</p>
                            <button id="startCameraBtn" class="primary-btn" onclick="startCamera()" style="padding: 15px 30px; font-size: 16px;">
                                📷 Activar Cámara
                            </button>
                        `;
                    }
                    if (video) {
                        video.srcObject = null;
                        video.style.display = 'none';
                        // Limpiar eventos
                        video.onloadedmetadata = null;
                        video.onerror = null;
                    }
                    if (cameraControls) {
                        cameraControls.style.display = 'none';
                    }
                    if (startCameraBtn) {
                        startCameraBtn.style.display = 'block';
                    }
                } else if (tabName === 'settings') {
                    // Cargar número del vendedor en el input
                    const vendorPhoneInput = document.getElementById('vendorPhoneInput');
                    if (vendorPhoneInput) {
                        vendorPhoneInput.value = vendorPhone || '';
                    }
                    renderCommissionTable();
                    updateTaxRateDisplay();
                    updateAboutInfo();
                    renderCategoriesList(); // Renderizar lista de categorías
                    // Verificar si debemos mostrar el botón de instalación
                    checkAndShowInstallButton();
                }
            }
        }
        
        // Verificar modo compartido al cargar e inicializar categorías
        window.addEventListener('DOMContentLoaded', () => {
            // Inicializar categorías
            renderCategoryButtons();
            renderCategoriesList();
            updateCategoryFilter();
            
            const urlParams = new URLSearchParams(window.location.search);
            const viewMode = urlParams.get('view');
            const shareId = urlParams.get('share');
            
            if (viewMode === 'shared' || shareId) {
                // Modo compartido: ocultar tabs y mostrar solo galería
                const tabsContainer = document.querySelector('.tabs');
                if (tabsContainer) {
                    tabsContainer.style.display = 'none';
                }
                
                const header = document.querySelector('.header');
                if (header) {
                    header.style.marginBottom = '20px';
                    
                    // Agregar banner informativo con botón de actualizar
                    const banner = document.createElement('div');
                    banner.style.cssText = 'background: #e3f2fd; color: #1976d2; padding: 15px; text-align: center; border-radius: 10px; margin: 20px; font-size: 14px;';
                    
                    let bannerContent = '';
                    if (shareId) {
                        bannerContent = '📋 <strong>Vista Compartida</strong> - Productos del Vendedor';
                    } else {
                        bannerContent = '📋 <strong>Vista Compartida</strong> - Productos Recientes';
                    }
                    
                    // Agregar botón de actualizar y tiempo de última actualización
                    bannerContent += '<div style="margin-top: 10px; display: flex; align-items: center; justify-content: center; gap: 10px; flex-wrap: wrap;">';
                    bannerContent += '<button id="refreshProductsBtn" onclick="refreshSharedProducts()" class="primary-btn" style="padding: 8px 16px; font-size: 14px; white-space: nowrap;">🔄 Actualizar Productos</button>';
                    bannerContent += '<span id="lastRefreshTime" style="font-size: 12px; opacity: 0.8;">Cargando...</span>';
                    bannerContent += '</div>';
                    
                    banner.innerHTML = bannerContent;
                    header.parentNode.insertBefore(banner, header.nextSibling);
                }
                
                // Mostrar solo galería
                showTab('gallery');
                
                // Iniciar actualización automática si hay shareId
                if (shareId) {
                    // Esperar un momento para que se carguen los productos iniciales
                    setTimeout(() => {
                        startAutoRefresh(shareId);
                    }, 2000); // 2 segundos después de cargar
                }
            }
        });
        
        // Limpiar intervalo al salir de la página
        window.addEventListener('beforeunload', () => {
            stopAutoRefresh();
        });
        
        // Camera functions
        async function startCamera() {
            try {
                const video = document.getElementById('video');
                const canvas = document.getElementById('canvas');
                const cameraPlaceholder = document.getElementById('cameraPlaceholder');
                const cameraControls = document.getElementById('cameraControls');
                const startCameraBtn = document.getElementById('startCameraBtn');
                
                // Ocultar botón de activar y mostrar "Activando..."
                if (startCameraBtn) {
                    startCameraBtn.style.display = 'none';
                }
                
                // Check if getUserMedia is supported
                if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
                    // Try legacy getUserMedia
                    if (navigator.getUserMedia) {
                        console.log('Using legacy getUserMedia');
                        return startLegacyCamera();
                    } else if (navigator.webkitGetUserMedia) {
                        console.log('Using webkitGetUserMedia');
                        return startWebkitCamera();
                    } else {
                        throw new Error('getUserMedia no está soportado en este navegador. Prueba con Chrome, Firefox o Safari actualizado.');
                    }
                }
                
                // Show loading message
                if (cameraPlaceholder) {
                    cameraPlaceholder.innerHTML = `
                        <div style="font-size: 60px; margin-bottom: 20px;">⏳</div>
                        <h3>Activando Cámara...</h3>
                        <p style="opacity: 0.8; margin-top: 10px;">Por favor, permite el acceso a la cámara</p>
                    `;
                }
                
                // Request camera access with fallback options
                let constraints = { 
                    video: { 
                        facingMode: 'environment', // Use back camera if available
                        width: { ideal: 1280 },
                        height: { ideal: 720 }
                    } 
                };
                
                try {
                    currentStream = await navigator.mediaDevices.getUserMedia(constraints);
                } catch (backCameraError) {
                    console.log('Back camera failed, trying front camera:', backCameraError);
                    // Fallback to front camera
                    constraints.video.facingMode = 'user';
                    currentStream = await navigator.mediaDevices.getUserMedia(constraints);
                }
                
                video.srcObject = currentStream;
                
                // Esperar a que el video esté listo antes de mostrarlo
                video.onloadedmetadata = () => {
                    console.log('Video metadata loaded');
                    video.play().then(() => {
                        console.log('Video playing');
                        video.style.display = 'block';
                        if (cameraPlaceholder) {
                            cameraPlaceholder.style.display = 'none';
                        }
                        if (cameraControls) {
                            cameraControls.style.display = 'block';
                        }
                        console.log('Camera started successfully');
                    }).catch((playError) => {
                        console.error('Error playing video:', playError);
                        if (cameraPlaceholder) {
                            cameraPlaceholder.innerHTML = `
                                <div style="font-size: 60px; margin-bottom: 20px;">❌</div>
                                <h3>Error al reproducir video</h3>
                                <p style="opacity: 0.8; margin-top: 10px;">${playError.message}</p>
                                <button class="primary-btn" onclick="startCamera()" style="margin-top: 20px;">
                                    🔄 Intentar de Nuevo
                                </button>
                            `;
                            cameraPlaceholder.style.display = 'block';
                        }
                    });
                };
                
                video.onerror = (error) => {
                    console.error('Video error:', error);
                    if (cameraPlaceholder) {
                        cameraPlaceholder.innerHTML = `
                            <div style="font-size: 60px; margin-bottom: 20px;">❌</div>
                            <h3>Error al cargar el video</h3>
                            <p style="opacity: 0.8; margin-top: 10px;">Verifica los permisos de la cámara</p>
                            <button class="primary-btn" onclick="startCamera()" style="margin-top: 20px;">
                                🔄 Intentar de Nuevo
                            </button>
                        `;
                        cameraPlaceholder.style.display = 'block';
                    }
                };
                
                // Timeout de seguridad: si después de 5 segundos no se carga, mostrar error
                setTimeout(() => {
                    if (video.readyState === 0 && cameraPlaceholder && cameraPlaceholder.style.display !== 'none') {
                        console.warn('Camera timeout - video not loading');
                        cameraPlaceholder.innerHTML = `
                            <div style="font-size: 60px; margin-bottom: 20px;">⏱️</div>
                            <h3>La cámara está tardando mucho</h3>
                            <p style="opacity: 0.8; margin-top: 10px;">Verifica los permisos o intenta de nuevo</p>
                            <button class="primary-btn" onclick="startCamera()" style="margin-top: 20px;">
                                🔄 Intentar de Nuevo
                            </button>
                        `;
                    }
                }, 5000);
                
            } catch (error) {
                console.error('Error accessing camera:', error);
                
                // Reset camera placeholder
                const cameraPlaceholder = document.getElementById('cameraPlaceholder');
                cameraPlaceholder.innerHTML = `
                    <div style="font-size: 60px; margin-bottom: 20px;">❌</div>
                    <h3>Error al acceder a la cámara</h3>
                    <p style="opacity: 0.8; margin-top: 10px;">${error.message}</p>
                    <p style="opacity: 0.8; margin-top: 10px; font-size: 14px;">
                        • Verifica que el navegador tenga permisos<br>
                        • Asegúrate de usar HTTPS<br>
                        • Prueba en otro navegador
                    </p>
                `;
                
                // Show fallback button
                const startCameraBtn = document.getElementById('startCameraBtn');
                startCameraBtn.style.display = 'block';
                startCameraBtn.innerHTML = '🔄 Intentar de Nuevo';
                
                alert(`Error: ${error.message}\n\nSugerencias:\n• Verifica permisos del navegador\n• Usa HTTPS\n• Prueba en otro navegador`);
            }
        }
        
        function takePhoto() {
            const video = document.getElementById('video');
            const canvas = document.getElementById('canvas');
            
            if (!video || !canvas) {
                console.error('Video o canvas no encontrado');
                alert('Error: No se pudo acceder a los elementos de la cámara');
                return;
            }
            
            // Verificar que el video esté listo
            if (video.readyState !== video.HAVE_ENOUGH_DATA) {
                console.error('Video no está listo');
                alert('Espera a que la cámara esté lista');
                return;
            }
            
            const ctx = canvas.getContext('2d');
            
            // Set canvas size to match video
            canvas.width = video.videoWidth;
            canvas.height = video.videoHeight;
            
            // Draw video frame to canvas
            ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
            
            // Convert to data URL
            capturedImage = canvas.toDataURL('image/jpeg', 0.8);
            
            // Stop camera and show modal
            stopCamera();
            showPhotoModal();
        }
        
        // Alias para compatibilidad con el HTML
        function capturePhoto() {
            takePhoto();
        }
        
        function stopCamera() {
            if (currentStream) {
                currentStream.getTracks().forEach(track => {
                    track.stop();
                    console.log('Track stopped:', track.kind);
                });
                currentStream = null;
            }
            
            const video = document.getElementById('video');
            const cameraPlaceholder = document.getElementById('cameraPlaceholder');
            const cameraControls = document.getElementById('cameraControls');
            const startCameraBtn = document.getElementById('startCameraBtn');
            
            if (video) {
                video.srcObject = null;
                video.style.display = 'none';
                // Limpiar eventos
                video.onloadedmetadata = null;
                video.onerror = null;
            }
            
            if (cameraPlaceholder) {
                cameraPlaceholder.style.display = 'block';
                // Restaurar el contenido original del placeholder
                cameraPlaceholder.innerHTML = `
                    <div style="font-size: 60px; margin-bottom: 20px;">📷</div>
                    <h3>Activando Cámara...</h3>
                    <p style="opacity: 0.8; margin-top: 10px;">Por favor, permite el acceso a la cámara</p>
                `;
            }
            
            if (cameraControls) {
                cameraControls.style.display = 'none';
            }
        }
        
        function showPhotoModal() {
            const modal = document.getElementById('modal');
            const imagePreview = document.getElementById('imagePreview');
            const previewImage = document.getElementById('previewImage');
            
            // Renderizar botones de categoría antes de mostrar el modal
            renderCategoryButtons();
            
            // Show captured image if available
            if (capturedImage) {
                previewImage.src = capturedImage;
                imagePreview.style.display = 'block';
            } else {
                imagePreview.style.display = 'none';
            }
            
            modal.style.display = 'block';
            document.getElementById('basePrice').focus();
        }
        
        // Legacy camera functions for older browsers
        function startLegacyCamera() {
            const video = document.getElementById('video');
            const cameraPlaceholder = document.getElementById('cameraPlaceholder');
            const cameraControls = document.getElementById('cameraControls');
            const startCameraBtn = document.getElementById('startCameraBtn');
            
            navigator.getUserMedia({ video: true }, function(stream) {
                currentStream = stream;
                video.srcObject = stream;
                video.style.display = 'block';
                cameraPlaceholder.style.display = 'none';
                cameraControls.style.display = 'block';
                startCameraBtn.style.display = 'none';
                console.log('Legacy camera started successfully');
            }, function(error) {
                console.error('Legacy camera error:', error);
                alert('Error al acceder a la cámara: ' + error.message);
            });
        }
        
        function startWebkitCamera() {
            const video = document.getElementById('video');
            const cameraPlaceholder = document.getElementById('cameraPlaceholder');
            const cameraControls = document.getElementById('cameraControls');
            const startCameraBtn = document.getElementById('startCameraBtn');
            
            navigator.webkitGetUserMedia({ video: true }, function(stream) {
                currentStream = stream;
                video.srcObject = stream;
                video.style.display = 'block';
                cameraPlaceholder.style.display = 'none';
                cameraControls.style.display = 'block';
                startCameraBtn.style.display = 'none';
                console.log('Webkit camera started successfully');
            }, function(error) {
                console.error('Webkit camera error:', error);
                alert('Error al acceder a la cámara: ' + error.message);
            });
        }
        
        function simulateTakePhoto() {
            // Fallback for devices without camera
            document.getElementById('modal').style.display = 'block';
            document.getElementById('basePrice').focus();
        }
        
        function selectCategory(category) {
            selectedCategory = category;
            document.querySelectorAll('.category-btn').forEach(btn => {
                btn.classList.remove('selected');
                if (btn.textContent.trim() === category) {
                    btn.classList.add('selected');
                }
            });
        }
        
        // Renderizar botones de categoría en el modal
        function renderCategoryButtons() {
            const categoryButtonsContainer = document.querySelector('.category-buttons');
            if (!categoryButtonsContainer) return;
            
            const categories = getCategories();
            categoryButtonsContainer.innerHTML = '';
            
            categories.forEach(category => {
                const button = document.createElement('button');
                button.className = 'category-btn';
                button.textContent = category;
                button.onclick = () => selectCategory(category);
                if (category === selectedCategory) {
                    button.classList.add('selected');
                }
                categoryButtonsContainer.appendChild(button);
            });
        }
        
        // Renderizar lista de categorías en configuración
        function renderCategoriesList() {
            const categoriesList = document.getElementById('categoriesList');
            if (!categoriesList) return;
            
            const categories = getCategories();
            categoriesList.innerHTML = '';
            
            if (categories.length === 0) {
                categoriesList.innerHTML = '<p style="text-align: center; color: #999;">No hay categorías</p>';
                return;
            }
            
            categories.forEach(category => {
                const categoryItem = document.createElement('div');
                categoryItem.style.cssText = 'display: flex; align-items: center; justify-content: space-between; padding: 10px; margin-bottom: 8px; background: white; border-radius: 8px; border: 1px solid #e9ecef;';
                
                const categoryName = document.createElement('span');
                categoryName.textContent = category;
                categoryName.style.cssText = 'font-weight: 500; flex: 1;';
                
                const actions = document.createElement('div');
                actions.style.cssText = 'display: flex; gap: 5px;';
                
                // Botón editar
                const editBtn = document.createElement('button');
                editBtn.textContent = '✏️';
                editBtn.className = 'secondary-btn';
                editBtn.style.cssText = 'padding: 5px 10px; font-size: 14px;';
                editBtn.onclick = () => editCategory(category);
                
                // Botón eliminar (solo si no es "General")
                const deleteBtn = document.createElement('button');
                deleteBtn.textContent = '🗑️';
                deleteBtn.className = 'secondary-btn';
                deleteBtn.style.cssText = 'padding: 5px 10px; font-size: 14px;';
                if (category === 'General') {
                    deleteBtn.disabled = true;
                    deleteBtn.style.opacity = '0.5';
                    deleteBtn.style.cursor = 'not-allowed';
                } else {
                    deleteBtn.onclick = () => deleteCategory(category);
                }
                
                actions.appendChild(editBtn);
                actions.appendChild(deleteBtn);
                
                categoryItem.appendChild(categoryName);
                categoryItem.appendChild(actions);
                categoriesList.appendChild(categoryItem);
            });
        }
        
        // Agregar nueva categoría
        function addNewCategory() {
            const input = document.getElementById('newCategoryInput');
            if (!input) {
                console.error('Input de nueva categoría no encontrado');
                return;
            }
            
            const categoryName = input.value.trim();
            if (!categoryName) {
                alert('Por favor, ingresa un nombre para la categoría');
                input.focus();
                return;
            }
            
            if (addCategory(categoryName)) {
                input.value = '';
                renderCategoriesList();
                renderCategoryButtons();
                if (typeof showNotification === 'function') {
                    showNotification('✅ Categoría agregada', `La categoría "${categoryName}" ha sido agregada`);
                } else {
                    alert(`✅ Categoría "${categoryName}" agregada correctamente`);
                }
            } else {
                alert(`La categoría "${categoryName}" ya existe`);
                input.focus();
                input.select();
            }
        }
        
        // Editar categoría
        function editCategory(oldName) {
            const newName = prompt(`Editar categoría "${oldName}":`, oldName);
            if (newName && newName.trim() !== '') {
                if (renameCategory(oldName, newName.trim())) {
                    renderCategoriesList();
                    renderCategoryButtons();
                    updateGallery(); // Actualizar galería para reflejar cambios
                    showNotification('✅ Categoría actualizada', `La categoría "${oldName}" ha sido renombrada a "${newName.trim()}"`);
                } else {
                    alert(`No se pudo renombrar la categoría. El nombre "${newName.trim()}" ya existe o es inválido.`);
                }
            }
        }
        
        // Eliminar categoría
        function deleteCategory(categoryName) {
            if (categoryName === 'General') {
                alert('No se puede eliminar la categoría "General"');
                return;
            }
            
            // Verificar si hay productos usando esta categoría
            const productsWithCategory = products.filter(p => p.category === categoryName);
            if (productsWithCategory.length > 0) {
                const confirmMessage = `Hay ${productsWithCategory.length} producto(s) con esta categoría. ¿Deseas moverlos a "General" y eliminar la categoría?`;
                if (!confirm(confirmMessage)) {
                    return;
                }
                // Mover productos a "General"
                productsWithCategory.forEach(product => {
                    product.category = 'General';
                });
                localStorage.setItem('shopper_products', JSON.stringify(products));
            }
            
            if (removeCategory(categoryName)) {
                renderCategoriesList();
                renderCategoryButtons();
                updateGallery();
                showNotification('✅ Categoría eliminada', `La categoría "${categoryName}" ha sido eliminada`);
            }
        }
        
        // Restaurar categorías por defecto
        function resetCategories() {
            if (confirm('¿Estás seguro de que deseas restaurar las categorías por defecto? Esto eliminará todas tus categorías personalizadas.')) {
                saveCategories([...DEFAULT_CATEGORIES]);
                renderCategoriesList();
                renderCategoryButtons();
                showNotification('✅ Categorías restauradas', 'Se han restaurado las categorías por defecto');
            }
        }
        
        // Actualizar desglose automáticamente cuando se ingresa precio
        function updatePriceBreakdown() {
            const basePriceInput = document.getElementById('basePrice');
            const breakdownDiv = document.getElementById('priceBreakdown');
            const breakdownContent = document.getElementById('breakdownContent');
            
            if (!basePriceInput || !breakdownDiv || !breakdownContent) {
                return;
            }
            
            const basePrice = parseFloat(basePriceInput.value);
            
            if (!basePrice || basePrice <= 0) {
                breakdownDiv.style.display = 'none';
                return;
            }
            
            const breakdown = calculateFinalPrice(basePrice);
            let commissionText = '';
            if (breakdown.commissionInfo.type === 'fixed') {
                commissionText = `Comisión: $${breakdown.commissionInfo.amount.toFixed(2)}`;
            } else {
                commissionText = `Comisión (${breakdown.commissionInfo.rate}%): $${breakdown.commissionAmount.toFixed(2)}`;
            }
            
            // Mostrar desglose en el div
            breakdownContent.innerHTML = `
                <div style="display: flex; justify-content: space-between; margin-bottom: 8px;">
                    <span>Precio Base:</span>
                    <strong>$${breakdown.basePrice.toFixed(2)}</strong>
                </div>
                <div style="display: flex; justify-content: space-between; margin-bottom: 8px;">
                    <span>Impuesto (${breakdown.taxRate}%):</span>
                    <strong>$${breakdown.taxAmount.toFixed(2)}</strong>
                </div>
                <div style="display: flex; justify-content: space-between; margin-bottom: 8px;">
                    <span>${breakdown.commissionInfo.type === 'fixed' ? 'Comisión:' : `Comisión (${breakdown.commissionInfo.rate}%):`}</span>
                    <strong>$${breakdown.commissionAmount.toFixed(2)}</strong>
                </div>
                <div style="display: flex; justify-content: space-between; margin-top: 12px; padding-top: 12px; border-top: 2px solid #1D63FF; font-size: 16px;">
                    <span style="font-weight: bold; color: #1D63FF;">PRECIO FINAL:</span>
                    <strong style="font-size: 18px; color: #28a745;">$${breakdown.finalPrice.toFixed(2)}</strong>
                </div>
            `;
            
            breakdownDiv.style.display = 'block';
        }
        
        // Función legacy para compatibilidad (si se llama desde algún lugar)
        function showPriceBreakdown() {
            const basePrice = parseFloat(document.getElementById('basePrice').value);
            if (!basePrice || basePrice <= 0) {
                alert('Por favor ingresa un precio válido');
                return;
            }
            // Simplemente actualizar el desglose visible
            updatePriceBreakdown();
        }
        
        async function saveProduct() {
            const basePrice = parseFloat(document.getElementById('basePrice').value);
            if (!basePrice || basePrice <= 0) {
                alert('Por favor ingresa un precio válido');
                return;
            }
            
            const breakdown = calculateFinalPrice(basePrice);
            const product = {
                id: Date.now().toString(),
                basePrice: breakdown.basePrice,
                finalPrice: breakdown.finalPrice,
                category: selectedCategory,
                timestamp: new Date().toISOString(),
                image: capturedImage || null // Save captured image
            };
            
            // Guardar en localStorage
            products.push(product);
            localStorage.setItem('shopper_products', JSON.stringify(products));
            
            // Intentar guardar en el backend también
            try {
                // Obtener creator_phone si está disponible (desde auth o configuración)
                let creator_phone = null;
                const authToken = localStorage.getItem('auth_token');
                if (authToken) {
                    // Intentar obtener del token JWT
                    try {
                        const payload = JSON.parse(atob(authToken.split('.')[1]));
                        creator_phone = payload.user_id || payload.phone;
                    } catch (e) {
                        console.log('No se pudo obtener phone del token');
                    }
                }
                
                // Si no hay creator_phone del token, intentar obtenerlo de otra forma
                if (!creator_phone) {
                    const userData = localStorage.getItem('user_data');
                    if (userData) {
                        try {
                            const user = JSON.parse(userData);
                            creator_phone = user.phone;
                        } catch (e) {
                            console.log('No se pudo obtener phone de user_data');
                        }
                    }
                }
                
                // Preparar producto para backend
                const backendProduct = {
                    id: product.id,
                    basePrice: product.basePrice,
                    finalPrice: product.finalPrice,
                    category: product.category,
                    timestamp: product.timestamp,
                    image: product.image,
                    creator_phone: creator_phone
                };
                
                // Guardar en backend
                const response = await fetch('/api/products', {
                    method: 'POST',
                    headers: {
                        'Content-Type': 'application/json',
                        ...(authToken ? { 'Authorization': `Bearer ${authToken}` } : {})
                    },
                    body: JSON.stringify(backendProduct)
                });
                
                if (response.ok) {
                    console.log('✅ Producto guardado en backend');
                } else {
                    const errorData = await response.json().catch(() => ({}));
                    console.warn('⚠️ No se pudo guardar en backend:', errorData.error || 'Error desconocido');
                    // Continuar de todas formas, el producto está en localStorage
                }
            } catch (error) {
                console.error('Error guardando en backend:', error);
                // Continuar de todas formas, el producto está en localStorage
            }
            
            closeModal();
            updateStats();
            updateGallery();
            
            alert(`¡Producto guardado!\nPrecio final: $${breakdown.finalPrice.toFixed(2)}`);
        }
        
        function closeModal() {
            // Detener cámara si está activa
            stopCamera();
            
            document.getElementById('modal').style.display = 'none';
            document.getElementById('basePrice').value = '';
            selectedCategory = 'General';
            capturedImage = null; // Clear captured image
            renderCategoryButtons(); // Re-renderizar botones de categoría
            
            // Ocultar desglose al cerrar
            const breakdownDiv = document.getElementById('priceBreakdown');
            if (breakdownDiv) {
                breakdownDiv.style.display = 'none';
            }
        }
        
        function updateStats() {
            const totalProducts = products.length;
            const totalValue = products.reduce((sum, product) => sum + product.finalPrice, 0);
            
            document.getElementById('totalProducts').textContent = totalProducts;
            document.getElementById('totalValue').textContent = `$${totalValue.toFixed(2)}`;
        }
        
        function updateGallery() {
            const productsList = document.getElementById('productsList');
            const urlParams = new URLSearchParams(window.location.search);
            const viewMode = urlParams.get('view');
            const shareId = urlParams.get('share');
            const isSharedView = viewMode === 'shared' || shareId;
            
            // Actualizar subtítulo en modo compartido
            const subtitle = document.getElementById('headerSubtitle');
            if (subtitle && isSharedView) {
                subtitle.textContent = `Productos Recientes (${products.length})`;
            } else if (subtitle) {
                subtitle.textContent = 'Calculadora de Precios';
            }
            
            // En modo compartido, ocultar checkboxes y botones de compartir
            if (isSharedView) {
                const shareBtn = document.getElementById('shareBtn');
                const selectionInfo = document.getElementById('selectionInfo');
                if (shareBtn) shareBtn.style.display = 'none';
                if (selectionInfo) selectionInfo.style.display = 'none';
            }
            
            // Actualizar filtro de categorías
            updateCategoryFilter();
            
            // Initialize filtered products
            if (filteredProducts.length === 0) {
                filteredProducts = [...products];
            }
            
            if (filteredProducts.length === 0) {
                productsList.innerHTML = '<p style="text-align: center; color: #666; padding: 40px;">No hay productos en esta categoría.</p>';
                updateSelectionUI();
                return;
            }
            
            productsList.innerHTML = filteredProducts.map(product => {
                return `
                <div class="product-card ${selectedProducts.has(product.id) && !isSharedView ? 'selected' : ''}" style="position: relative;">
                    ${!isSharedView ? `
                    <div style="position: absolute; top: 10px; right: 10px; z-index: 10;">
                        <input type="checkbox" 
                               id="select-${product.id}" 
                               ${selectedProducts.has(product.id) ? 'checked' : ''}
                               onchange="toggleProductSelection('${product.id}')"
                               style="width: 20px; height: 20px; accent-color: #1D63FF;">
                    </div>
                    ` : ''}
                    ${product.image ? `<img src="${product.image}" style="width: 100%; height: 200px; object-fit: cover; border-radius: 10px; margin-bottom: 15px;" onerror="this.style.display='none';">` : ''}
                    <div class="product-name">${isSharedView ? (product.category || 'Producto') : `Producto #${product.id}`}</div>
                    <div class="product-price">$${product.finalPrice.toFixed(2)}</div>
                    <div class="product-category">${product.category} • ${new Date(product.timestamp).toLocaleDateString()}</div>
                    ${isSharedView && product.basePrice !== product.finalPrice ? `<div style="font-size: 12px; color: #666; margin-top: 5px;">Precio base: $${product.basePrice.toFixed(2)}</div>` : ''}
                </div>
            `;
            }).join('');
            
            updateSelectionUI();
        }
        
        // Selection functions
        function toggleProductSelection(productId) {
            if (selectedProducts.has(productId)) {
                selectedProducts.delete(productId);
            } else {
                selectedProducts.add(productId);
            }
            updateSelectionUI();
        }
        
        function selectAllProducts() {
            filteredProducts.forEach(product => {
                selectedProducts.add(product.id);
            });
            updateGallery();
        }
        
        function clearSelection() {
            selectedProducts.clear();
            updateGallery();
        }
        
        // Actualizar el filtro de categorías con las categorías disponibles
        function updateCategoryFilter() {
            const categoryFilter = document.getElementById('categoryFilter');
            if (!categoryFilter) return;
            
            const currentValue = categoryFilter.value;
            const categories = getCategories();
            
            // Obtener categorías únicas de los productos
            const productCategories = [...new Set(products.map(p => p.category || 'General'))];
            const allCategories = [...new Set([...categories, ...productCategories])];
            
            // Limpiar y poblar el select
            categoryFilter.innerHTML = '<option value="">Todas las categorías</option>';
            
            allCategories.sort().forEach(category => {
                const option = document.createElement('option');
                option.value = category;
                option.textContent = category;
                categoryFilter.appendChild(option);
            });
            
            // Restaurar el valor seleccionado si existe
            if (currentValue && allCategories.includes(currentValue)) {
                categoryFilter.value = currentValue;
            }
        }
        
        function filterByCategory() {
            const categoryFilter = document.getElementById('categoryFilter');
            const selectedCategory = categoryFilter.value;
            
            if (selectedCategory === '') {
                filteredProducts = [...products];
            } else {
                filteredProducts = products.filter(product => product.category === selectedCategory);
            }
            
            // Clear selection when filtering
            selectedProducts.clear();
            updateGallery();
        }
        
        function updateSelectionUI() {
            const selectedCount = selectedProducts.size;
            const shareBtn = document.getElementById('shareBtn');
            const selectedCountSpan = document.getElementById('selectedCount');
            const selectionInfo = document.getElementById('selectionInfo');
            
            if (selectedCount > 0) {
                shareBtn.style.display = 'block';
                selectedCountSpan.textContent = selectedCount;
                selectionInfo.textContent = `${selectedCount} producto(s) seleccionado(s)`;
                selectionInfo.style.color = '#28a745';
            } else {
                shareBtn.style.display = 'none';
                selectionInfo.textContent = 'Selecciona productos para compartir';
                selectionInfo.style.color = '#1D63FF';
            }
        }
        
        function clearData() {
            if (confirm('¿Estás seguro de que quieres eliminar todos los productos?')) {
                products = [];
                selectedProducts.clear();
                filteredProducts = [];
                localStorage.removeItem('shopper_products');
                updateStats();
                updateGallery();
                alert('Datos eliminados correctamente');
            }
        }
        
        // WhatsApp sharing function
        async function shareSelectedProducts() {
            // Obtener productos recientes (últimos 50)
            const allProducts = JSON.parse(localStorage.getItem('shopper_products') || '[]');
            const recentProducts = allProducts
                .sort((a, b) => {
                    const timeA = new Date(a.timestamp || 0).getTime();
                    const timeB = new Date(b.timestamp || 0).getTime();
                    return timeB - timeA;
                })
                .slice(0, 50);
            
            if (recentProducts.length === 0) {
                alert('No hay productos para compartir. Agrega algunos productos primero.');
                return;
            }
            
            // Preparar datos para compartir (INCLUYENDO imágenes)
            const productsToShare = recentProducts.map(product => ({
                id: product.id,
                basePrice: product.basePrice,
                finalPrice: product.finalPrice,
                category: product.category || 'General',
                timestamp: product.timestamp,
                image: product.image || null // INCLUIR imágenes
            }));
            
            let shareUrl;
            let shareId = null;
            
            // Verificar que el número del vendedor esté configurado
            if (!vendorPhone) {
                alert('⚠️ Por favor configura el número de teléfono del vendedor en Configuración antes de compartir productos.');
                showTab('settings');
                return;
            }
            
            // Obtener creator_phone para el share
            let creator_phone = null;
            const authToken = localStorage.getItem('auth_token');
            if (authToken) {
                try {
                    const payload = JSON.parse(atob(authToken.split('.')[1]));
                    creator_phone = payload.user_id || payload.phone;
                } catch (e) {
                    console.log('No se pudo obtener phone del token');
                }
            }
            
            // Si no hay creator_phone del token, intentar obtenerlo de otra forma
            if (!creator_phone) {
                const userData = localStorage.getItem('user_data');
                if (userData) {
                    try {
                        const user = JSON.parse(userData);
                        creator_phone = user.phone;
                    } catch (e) {
                        console.log('No se pudo obtener phone de user_data');
                    }
                }
            }
            
            // Intentar crear share dinámico en el backend
            // El share será dinámico: siempre mostrará los productos recientes del usuario
            try {
                const response = await fetch('/api/share', {
                    method: 'POST',
                    headers: {
                        'Content-Type': 'application/json',
                        ...(authToken ? { 'Authorization': `Bearer ${authToken}` } : {})
                    },
                    body: JSON.stringify({
                        products: productsToShare,
                        dynamic: true, // Indicar que es un share dinámico
                        vendor_phone: vendorPhone, // Incluir número del vendedor
                        creator_phone: creator_phone // Incluir creator_phone para búsqueda dinámica
                    })
                });
                
                if (response.ok) {
                    const data = await response.json();
                    if (data.success && data.share_url) {
                        shareUrl = data.share_url;
                        shareId = data.share_id;
                        console.log('✅ Share dinámico creado en backend:', shareId);
                    }
                }
            } catch (error) {
                console.warn('Error creando share en backend, usando modo local:', error);
            }
            
            // Fallback: usar modo local si el backend falla
            if (!shareUrl) {
                shareUrl = `${window.location.origin}${window.location.pathname}?view=shared`;
                console.log('📋 Usando modo local para compartir');
            }
            
            // Crear mensaje simple para WhatsApp
            let message = `💼 *Productos Disponibles*\n\n`;
            message += `🔗 ${shareUrl}`;
            
            // Opción de copiar link
            const copyLink = confirm('¿Quieres copiar el link de compartir al portapapeles?\n\nOK = Copiar link\nCancelar = Solo compartir por WhatsApp');
            
            if (copyLink) {
                navigator.clipboard.writeText(shareUrl).then(() => {
                    alert('✅ Link copiado al portapapeles!\n\nEste link muestra tus productos más recientes.');
                }).catch(() => {
                    prompt('Copia este link para compartir:', shareUrl);
                });
            }
            
            // Compartir por WhatsApp
            const whatsappUrl = `https://wa.me/?text=${encodeURIComponent(message)}`;
            
            if (navigator.share) {
                // Use Web Share API if available
                navigator.share({
                    title: 'Shopper App - Productos Recientes',
                    text: message,
                    url: shareUrl
                }).catch(err => {
                    console.log('Error sharing:', err);
                    // Fallback to WhatsApp
                    window.open(whatsappUrl, '_blank');
                });
            } else {
                // Fallback: abrir WhatsApp Web
                window.open(whatsappUrl, '_blank');
            }
        }
        
        // Alias para compatibilidad
        function shareProducts() {
            shareSelectedProducts();
        }
        
        // Initialize - esperar un momento para asegurar que loadProducts terminó
        setTimeout(() => {
            updateStats();
            updateGallery();
            // Asegurar que las categorías se rendericen
            renderCategoryButtons();
            renderCategoriesList();
            updateCategoryFilter();
        }, 100);
        
        // Initialize settings tab if it exists
        if (document.getElementById('taxRateInput')) {
            document.getElementById('taxRateInput').value = taxRate;
            renderCommissionTable();
            updateTaxRateDisplay();
        }
        
        // PWA Installation and Service Worker
        let deferredPrompt;
        let isInstalled = false;
        
        // Check if app is already installed
        if (window.matchMedia('(display-mode: standalone)').matches || window.navigator.standalone === true) {
            isInstalled = true;
            console.log('💼 Shopper App ya está instalada como PWA');
        }
        
        // Register Service Worker
        if ('serviceWorker' in navigator) {
            window.addEventListener('load', () => {
                navigator.serviceWorker.register('/sw.js')
                    .then((registration) => {
                        console.log('✅ Service Worker registrado:', registration.scope);
                        
                        // Check for updates
                        registration.addEventListener('updatefound', () => {
                            const newWorker = registration.installing;
                            newWorker.addEventListener('statechange', () => {
                                if (newWorker.state === 'installed' && navigator.serviceWorker.controller) {
                                    if (confirm('💼 Nueva versión de Shopper App disponible. ¿Recargar para actualizar?')) {
                                        window.location.reload();
                                    }
                                }
                            });
                        });
                    })
                    .catch((error) => {
                        console.log('❌ Error registrando Service Worker:', error);
                    });
            });
        }
        
        // Handle PWA install prompt
        window.addEventListener('beforeinstallprompt', (e) => {
            console.log('💼 PWA install prompt disponible');
            e.preventDefault();
            deferredPrompt = e;
            
            // Show install button if not already installed
            if (!isInstalled) {
                showInstallButton();
            }
        });
        
        // Función para verificar y mostrar el botón de instalación
        function checkAndShowInstallButton() {
            if (isInstalled) {
                hideInstallButton();
            } else {
                // Intentar mostrar el botón si hay prompt disponible
                if (deferredPrompt) {
                    showInstallButton();
                } else {
                    // Mostrar mensaje informativo si no hay prompt pero tampoco está instalada
                    const container = document.getElementById('installButtonContainer');
                    if (container && !document.getElementById('installPWAButton')) {
                        container.innerHTML = `
                            <div style="text-align: center; padding: 20px; background: #f8f9fa; border-radius: 12px; border: 2px dashed #ccc;">
                                <h3 style="margin-bottom: 15px; color: #666;">📱 Instalar App</h3>
                                <p style="color: #666; margin-bottom: 15px; font-size: 14px;">
                                    La instalación estará disponible cuando visites desde un navegador compatible
                                </p>
                                <p style="color: #999; font-size: 12px;">
                                    Compatible con: Chrome, Edge, Safari
                                </p>
                            </div>
                        `;
                    }
                }
            }
        }
        
        // Initialize install button on page load
        window.addEventListener('DOMContentLoaded', () => {
            // Verificar después de un breve delay para asegurar que todo esté cargado
            setTimeout(() => {
                checkAndShowInstallButton();
            }, 300);
        });
        
        // Handle successful installation
        window.addEventListener('appinstalled', () => {
            console.log('🎉 Shopper App instalada como PWA');
            isInstalled = true;
            hideInstallButton();
            deferredPrompt = null;
            
            // Show success message
            showNotification('¡Shopper App instalada! 💼', 'Ahora puedes acceder desde tu pantalla de inicio.');
        });
        
        function showInstallButton() {
            // Show install button in settings tab
            const container = document.getElementById('installButtonContainer');
            if (!container) return;
            
            // Si el botón ya existe, no hacer nada
            if (document.getElementById('installPWAButton')) {
                return;
            }
            
            // Crear el botón dinámicamente
            container.innerHTML = `
                <div style="text-align: center; padding: 20px; background: #f8f9fa; border-radius: 12px; border: 2px dashed #1D63FF;">
                    <h3 style="margin-bottom: 15px; color: #1D63FF;">📱 Instalar App</h3>
                    <p style="color: #666; margin-bottom: 15px; font-size: 14px;">
                        Instala Shopper App en tu dispositivo para acceso rápido
                    </p>
                    <button id="installPWAButton" class="primary-btn" style="width: 100%; max-width: 300px;">
                        📥 Instalar Ahora
                    </button>
                    <p id="installMessage" style="display: none; margin-top: 10px; font-size: 12px; color: #666;"></p>
                </div>
            `;
            
            const button = document.getElementById('installPWAButton');
            const message = document.getElementById('installMessage');
            
            if (button) {
                button.addEventListener('click', async () => {
                    if (deferredPrompt) {
                        try {
                            deferredPrompt.prompt();
                            const { outcome } = await deferredPrompt.userChoice;
                            console.log('PWA install result:', outcome);
                            if (outcome === 'accepted') {
                                showNotification('¡Instalación iniciada! 📱', 'Sigue las instrucciones de tu navegador para completar la instalación.');
                            }
                            deferredPrompt = null;
                            hideInstallButton();
                        } catch (error) {
                            console.error('Error durante la instalación:', error);
                            showNotification('Error', 'No se pudo iniciar la instalación. Intenta de nuevo.');
                        }
                    } else {
                        showNotification('Instalación no disponible', 'La instalación solo está disponible en algunos navegadores. Intenta desde Chrome, Edge o Safari.');
                    }
                });
            }
        }
        
        function hideInstallButton() {
            const container = document.getElementById('installButtonContainer');
            if (!container) return;
            
            if (isInstalled) {
                // Si ya está instalada, mostrar mensaje
                container.innerHTML = `
                    <div style="text-align: center; padding: 20px; background: #d4edda; border-radius: 12px; border: 2px solid #28a745;">
                        <h3 style="margin-bottom: 10px; color: #28a745;">✅ App Instalada</h3>
                        <p style="color: #155724; font-size: 14px;">
                            La aplicación ya está instalada en tu dispositivo.
                        </p>
                    </div>
                `;
            } else {
                // Si no está instalada pero no hay prompt, mostrar mensaje informativo
                container.innerHTML = `
                    <div style="text-align: center; padding: 20px; background: #fff3cd; border-radius: 12px; border: 2px solid #ffc107;">
                        <h3 style="margin-bottom: 10px; color: #856404;">📱 Instalación</h3>
                        <p style="color: #856404; font-size: 14px; margin-bottom: 10px;">
                            La instalación estará disponible cuando visites desde un navegador compatible.
                        </p>
                        <p style="color: #856404; font-size: 12px;">
                            Compatible con: Chrome, Edge, Safari
                        </p>
                    </div>
                `;
            }
        }
        
        function showNotification(title, message) {
            // Create notification element
            const notification = document.createElement('div');
            notification.innerHTML = `
                <div style="
                    position: fixed;
                    top: 20px;
                    left: 20px;
                    right: 20px;
                    background: linear-gradient(135deg, #1D63FF 0%, #0B4FCC 100%);
                    color: white;
                    padding: 20px;
                    border-radius: 15px;
                    z-index: 1001;
                    box-shadow: 0 4px 15px rgba(0,0,0,0.2);
                    animation: slideDown 0.3s ease;
                ">
                    <h3 style="margin: 0 0 10px 0; font-size: 18px;">${title}</h3>
                    <p style="margin: 0; font-size: 14px; opacity: 0.9;">${message}</p>
                </div>
            `;
            
            document.body.appendChild(notification);
            
            // Add slide animation
            const style = document.createElement('style');
            style.textContent = `
                @keyframes slideDown {
                    from { transform: translateY(-100%); opacity: 0; }
                    to { transform: translateY(0); opacity: 1; }
                }
            `;
            document.head.appendChild(style);
            
            // Auto remove after 5 seconds
            setTimeout(() => {
                notification.remove();
            }, 5000);
        }
        
        // Handle online/offline status
        window.addEventListener('online', () => {
            showNotification('🌐 Conectado', 'Shopper App está en línea');
        });
        
        window.addEventListener('offline', () => {
            showNotification('📱 Sin conexión', 'Algunas funciones pueden estar limitadas');
        });
        
        // Add PWA status to settings tab
        function updatePWAStats() {
            const pwaStatus = isInstalled ? 'Instalada' : 'No instalada';
            const onlineStatus = navigator.onLine ? 'En línea' : 'Sin conexión';
            
            // Update PWA status in settings tab
            const pwaStatusText = document.getElementById('pwaStatusText');
            const onlineStatusText = document.getElementById('onlineStatusText');
            
            if (pwaStatusText) {
                pwaStatusText.textContent = pwaStatus;
                pwaStatusText.style.color = isInstalled ? '#28a745' : '#dc3545';
            }
            
            if (onlineStatusText) {
                onlineStatusText.textContent = onlineStatus;
                onlineStatusText.style.color = navigator.onLine ? '#28a745' : '#dc3545';
            }
        }
        
        // Update PWA stats periodically
        setInterval(updatePWAStats, 5000);
        updatePWAStats();
        
        // Settings functions
        function renderCommissionTable() {
            const rowsContainer = document.getElementById('commissionTableRows');
            const summaryContainer = document.getElementById('commissionSummary');
            
            if (!rowsContainer) return;
            
            rowsContainer.innerHTML = commissionRanges.map((range, index) => {
                const maxPriceDisplay = range.maxPrice === 999999 ? '∞' : `$${range.maxPrice.toFixed(2)}`;
                const commissionDisplay = range.type === 'fixed' 
                    ? `$${range.amount.toFixed(2)}` 
                    : `${range.rate}%`;
                
                return `
                    <div style="display: grid; grid-template-columns: 2fr 1fr 1.5fr; gap: 10px; padding: 12px; border-bottom: 1px solid #e9ecef; align-items: center;">
                        <div>
                            <input type="number" value="${range.minPrice}" step="0.01" min="0" 
                                   onchange="updateRange(${index}, 'minPrice', this.value)"
                                   style="width: 45%; padding: 8px; border: 1px solid #e9ecef; border-radius: 6px; text-align: center;">
                            <span style="margin: 0 5px;">-</span>
                            <input type="number" value="${range.maxPrice === 999999 ? '' : range.maxPrice}" step="0.01" min="0" 
                                   placeholder="∞"
                                   onchange="updateRange(${index}, 'maxPrice', this.value === '' ? 999999 : this.value)"
                                   style="width: 45%; padding: 8px; border: 1px solid #e9ecef; border-radius: 6px; text-align: center;">
                        </div>
                        <div style="text-align: center;">
                            <button onclick="toggleType(${index})" 
                                    style="padding: 6px 12px; border: 2px solid ${range.type === 'fixed' ? '#667eea' : '#e9ecef'}; border-radius: 6px; background: ${range.type === 'fixed' ? '#667eea' : 'white'}; color: ${range.type === 'fixed' ? 'white' : '#666'}; font-weight: bold; cursor: pointer;">
                                ${range.type === 'fixed' ? 'Fijo' : '%'}
                            </button>
                        </div>
                        <div style="text-align: right;">
                            ${range.type === 'fixed' 
                                ? `<input type="number" value="${range.amount}" step="0.01" min="0" 
                                          onchange="updateRange(${index}, 'amount', this.value)"
                                          style="width: 80px; padding: 8px; border: 1px solid #e9ecef; border-radius: 6px; text-align: right;">`
                                : `<input type="number" value="${range.rate}" step="0.1" min="0" max="100" 
                                          onchange="updateRange(${index}, 'rate', this.value)"
                                          style="width: 60px; padding: 8px; border: 1px solid #e9ecef; border-radius: 6px; text-align: right;">
                                          <span style="margin-left: 5px;">%</span>`
                            }
                        </div>
                    </div>
                `;
            }).join('');
            
            // Summary
            if (summaryContainer) {
                summaryContainer.innerHTML = commissionRanges.map((range, index) => {
                    const maxPriceDisplay = range.maxPrice === 999999 ? '∞' : `$${range.maxPrice.toFixed(2)}`;
                    const commissionDisplay = range.type === 'fixed' 
                        ? `$${range.amount.toFixed(2)}` 
                        : `${range.rate}%`;
                    return `$${range.minPrice.toFixed(2)} - ${maxPriceDisplay}: ${commissionDisplay}`;
                }).join('<br>');
            }
        }
        
        function updateRange(index, field, value) {
            if (field === 'minPrice' || field === 'maxPrice') {
                commissionRanges[index][field] = parseFloat(value) || 0;
            } else if (field === 'amount') {
                commissionRanges[index][field] = parseFloat(value) || 0;
            } else if (field === 'rate') {
                commissionRanges[index][field] = parseFloat(value) || 0;
            }
            renderCommissionTable();
        }
        
        function toggleType(index) {
            const range = commissionRanges[index];
            if (range.type === 'fixed') {
                range.type = 'percentage';
                range.rate = 10;
                delete range.amount;
            } else {
                range.type = 'fixed';
                range.amount = 3;
                delete range.rate;
            }
            renderCommissionTable();
        }
        
        function updateTaxRate() {
            taxRate = parseFloat(document.getElementById('taxRateInput').value) || 7;
            updateTaxRateDisplay();
        }
        
        function updateTaxRateDisplay() {
            const display = document.getElementById('taxRateDisplay');
            if (display) {
                display.textContent = taxRate;
            }
        }
        
        function resetToDefault() {
            if (confirm('¿Restaurar valores por defecto de Panamá TREND SHOPPER?')) {
                commissionRanges = [
                    { minPrice: 0.01, maxPrice: 7.00, type: 'fixed', amount: 3.00 },
                    { minPrice: 7.01, maxPrice: 15.00, type: 'fixed', amount: 5.00 },
                    { minPrice: 15.01, maxPrice: 90.00, type: 'fixed', amount: 7.00 },
                    { minPrice: 90.01, maxPrice: 150.00, type: 'fixed', amount: 9.00 },
                    { minPrice: 150.01, maxPrice: 350.00, type: 'fixed', amount: 10.00 },
                    { minPrice: 350.01, maxPrice: 999999, type: 'percentage', rate: 10 }
                ];
                taxRate = 7;
                document.getElementById('taxRateInput').value = 7;
                renderCommissionTable();
                updateTaxRateDisplay();
                saveSettings();
                alert('✅ Valores por defecto restaurados');
            }
        }
        
        function saveCommissionSettings() {
            // Guardar número del vendedor
            const vendorPhoneInput = document.getElementById('vendorPhoneInput');
            if (vendorPhoneInput) {
                vendorPhone = vendorPhoneInput.value.trim().replace(/\D/g, ''); // Solo dígitos (elimina +, espacios, guiones)
                
                // Validar que tenga al menos 8 dígitos (número válido)
                if (!vendorPhone || vendorPhone.length < 8) {
                    alert('⚠️ Por favor ingresa un número de teléfono válido (mínimo 8 dígitos).\n\nEjemplo: 50712345678 (sin el signo +)');
                    vendorPhoneInput.focus();
                    return;
                }
                
                // Mostrar confirmación del formato
                console.log('✅ Número del vendedor guardado:', vendorPhone);
            }
            
            taxRate = parseFloat(document.getElementById('taxRateInput').value) || 7;
            saveSettings();
            alert('✅ Configuración guardada correctamente');
        }
        
        /**
         * Actualizar información de "Acerca de"
         */
        function updateAboutInfo() {
            // Versión de la app
            const versionEl = document.getElementById('appVersion');
            if (versionEl) {
                versionEl.textContent = '1.0.12';
            }
            
            // Build date
            const buildEl = document.getElementById('appBuild');
            if (buildEl) {
                buildEl.textContent = '2025-11-07';
            }
            
            // Service Worker version
            const swVersionEl = document.getElementById('swVersion');
            if (swVersionEl) {
                if ('serviceWorker' in navigator && navigator.serviceWorker.controller) {
                    // Intentar obtener versión del Service Worker
                    navigator.serviceWorker.ready.then(registration => {
                        if (registration.active) {
                            swVersionEl.textContent = 'v1.0.13 (Activo)';
                        } else {
                            swVersionEl.textContent = 'v1.0.13 (Instalando)';
                        }
                    }).catch(() => {
                        swVersionEl.textContent = 'v1.0.13';
                    });
                } else {
                    swVersionEl.textContent = 'No disponible';
                }
            }
            
            // Contar productos
            const productsCountEl = document.getElementById('productsCount');
            if (productsCountEl) {
                productsCountEl.textContent = products.length;
            }
            
            // Última actualización
            const lastUpdateEl = document.getElementById('lastUpdate');
            if (lastUpdateEl) {
                try {
                    const lastProduct = products.length > 0 ? products[products.length - 1] : null;
                    if (lastProduct && lastProduct.timestamp) {
                        const date = new Date(lastProduct.timestamp);
                        lastUpdateEl.textContent = date.toLocaleDateString('es-ES', {
                            year: 'numeric',
                            month: 'short',
                            day: 'numeric',
                            hour: '2-digit',
                            minute: '2-digit'
                        });
                    } else {
                        lastUpdateEl.textContent = 'Nunca';
                    }
                } catch (e) {
                    lastUpdateEl.textContent = '-';
                }
            }
            
            // User Agent (simplificado)
            const userAgentEl = document.getElementById('userAgent');
            if (userAgentEl) {
                const ua = navigator.userAgent;
                let browser = 'Desconocido';
                if (ua.includes('Chrome')) browser = 'Chrome';
                else if (ua.includes('Firefox')) browser = 'Firefox';
                else if (ua.includes('Safari')) browser = 'Safari';
                else if (ua.includes('Edge')) browser = 'Edge';
                
                userAgentEl.textContent = `${browser} | ${navigator.platform}`;
            }
        }
        
        /**
         * Toggle de la sección Acerca de
         */
        function toggleAbout() {
            const aboutInfo = document.getElementById('aboutInfo');
            const toggleIcon = document.getElementById('aboutToggleIcon');
            
            if (aboutInfo && toggleIcon) {
                if (aboutInfo.style.display === 'none' || aboutInfo.style.display === '') {
                    // Mostrar
                    aboutInfo.style.display = 'block';
                    toggleIcon.textContent = '▲';
                    toggleIcon.style.transform = 'rotate(0deg)';
                    // Actualizar información cuando se despliega
                    updateAboutInfo();
                } else {
                    // Ocultar
                    aboutInfo.style.display = 'none';
                    toggleIcon.textContent = '▼';
                    toggleIcon.style.transform = 'rotate(0deg)';
                }
            }
        }
