# 🔐 Propuesta: Sistema de Login Completo Multi-Tenant

## 📋 Análisis del Problema Actual

### **Problemas Identificados:**

1. **❌ Datos almacenados localmente (localStorage)**
   - Cada dispositivo tiene sus propios datos
   - No se comparten entre dispositivos
   - Si cambias de celular, pierdes todo
   - No sincroniza con servidor

2. **❌ Autenticación basada solo en PIN local**
   - PIN se valida solo en el dispositivo
   - No hay sesión en el servidor
   - No se puede iniciar sesión desde otro dispositivo

3. **❌ Falta sistema de sesiones**
   - No hay tokens JWT o cookies
   - No hay tiempo de expiración de sesión
   - No se puede cerrar sesión remotamente

4. **✅ Multi-tenant ya existe**
   - `company_id` ya implementado en backend
   - Tablas ya tienen soporte multi-tenant
   - Falta integrarlo en el frontend

---

## 🎯 Objetivos del Nuevo Sistema

1. **Login desde cualquier dispositivo** (celular, tablet, PC)
2. **Datos sincronizados en servidor** (acceso desde cualquier lugar)
3. **Sistema de sesiones seguro** (tokens JWT con expiración)
4. **Multi-tenant completo** (selección de compañía al login)
5. **Recuperación de contraseña** (email o SMS)
6. **Gestión de sesiones** (ver sesiones activas, cerrar remotamente)

---

## 🏗️ Arquitectura Propuesta

### **Flujo de Autenticación:**

```
1. Usuario ingresa email/teléfono + password
2. Backend valida credenciales
3. Backend genera JWT token con:
   - user_id
   - company_id
   - expiración (7 días)
4. Frontend guarda token en localStorage + cookie httpOnly
5. Todas las requests incluyen token en header
6. Backend valida token en cada request
```

### **Componentes:**

#### **1. Backend (Flask)**
- `/api/auth/login` - Login y generar token
- `/api/auth/logout` - Cerrar sesión
- `/api/auth/refresh` - Renovar token
- `/api/auth/sessions` - Listar sesiones activas
- Middleware de autenticación para proteger rutas

#### **2. Base de Datos**
```sql
-- Tabla de sesiones
CREATE TABLE sessions (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL,
    company_id TEXT NOT NULL,
    token_hash TEXT NOT NULL,
    device_info TEXT,
    ip_address TEXT,
    created_at TEXT,
    expires_at TEXT,
    last_activity TEXT,
    is_active INTEGER DEFAULT 1
);

-- Agregar email a users si no existe
ALTER TABLE users ADD COLUMN email TEXT;
ALTER TABLE users ADD COLUMN password_hash TEXT; -- Para migrar de PIN
```

#### **3. Frontend**
- Página de login: `login.html`
- Sistema de rutas protegidas
- Interceptor de requests para agregar token
- Manejo de expiración de sesión
- Selector de compañía al login

---

## 📝 Diseño Detallado

### **1. Página de Login (`login.html`)**

**Campos:**
- Email o Teléfono (identificador)
- Password (en lugar de PIN de 4 dígitos)
- Selector de Compañía (si usuario tiene múltiples)
- Checkbox "Recordar sesión" (extender expiración a 30 días)
- Links: "¿Olvidaste tu contraseña?" y "Registrarse"

**Validación:**
- Email válido o teléfono con 8+ dígitos
- Password mínimo 8 caracteres
- Verificar usuario existe en la compañía seleccionada

**Flujo:**
1. Usuario ingresa credenciales
2. Selecciona compañía (si tiene múltiples)
3. Backend valida
4. Backend genera JWT token
5. Frontend guarda token y redirige a dashboard/app

---

### **2. Endpoint de Login**

```python
@app.route('/api/auth/login', methods=['POST'])
def login():
    data = request.json
    identifier = data.get('identifier')  # email o teléfono
    password = data.get('password')
    company_id = data.get('company_id', 'default')
    remember_me = data.get('remember_me', False)
    
    # Buscar usuario por email o teléfono
    user = find_user_by_identifier(identifier, company_id)
    
    if not user:
        return jsonify({'error': 'Credenciales inválidas'}), 401
    
    # Verificar password
    if not verify_password(password, user['password_hash']):
        return jsonify({'error': 'Credenciales inválidas'}), 401
    
    # Generar JWT token
    expires_days = 30 if remember_me else 7
    token = generate_jwt_token(
        user_id=user['phone'],
        company_id=company_id,
        expires_days=expires_days
    )
    
    # Guardar sesión en BD
    session_id = save_session(
        user_id=user['phone'],
        company_id=company_id,
        token=token,
        device_info=request.headers.get('User-Agent'),
        ip_address=request.remote_addr
    )
    
    return jsonify({
        'success': True,
        'token': token,
        'user': {
            'phone': user['phone'],
            'name': user['name'],
            'email': user.get('email'),
            'company_id': company_id
        },
        'expires_in': expires_days * 24 * 60 * 60  # segundos
    })
```

---

### **3. Middleware de Autenticación**

```python
def require_auth(f):
    @wraps(f)
    def decorated_function(*args, **kwargs):
        token = None
        
        # Buscar token en header
        if 'Authorization' in request.headers:
            auth_header = request.headers['Authorization']
            if auth_header.startswith('Bearer '):
                token = auth_header.split(' ')[1]
        
        # Si no hay en header, buscar en cookie
        if not token:
            token = request.cookies.get('auth_token')
        
        if not token:
            return jsonify({'error': 'No autorizado'}), 401
        
        try:
            # Decodificar y validar token
            payload = jwt.decode(token, SECRET_KEY, algorithms=['HS256'])
            user_id = payload['user_id']
            company_id = payload['company_id']
            
            # Verificar que sesión esté activa
            if not is_session_active(token):
                return jsonify({'error': 'Sesión expirada'}), 401
            
            # Agregar info a request
            request.current_user = {
                'user_id': user_id,
                'company_id': company_id
            }
            
            # Actualizar última actividad
            update_session_activity(token)
            
        except jwt.ExpiredSignatureError:
            return jsonify({'error': 'Token expirado'}), 401
        except jwt.InvalidTokenError:
            return jsonify({'error': 'Token inválido'}), 401
        
        return f(*args, **kwargs)
    return decorated_function

# Uso:
@app.route('/api/admin/stats')
@require_auth
def admin_stats():
    company_id = request.current_user['company_id']
    # ... lógica del endpoint
```

---

### **4. Migración de Usuarios Existentes**

**Estrategia:**
1. Agregar campo `password_hash` a tabla `users`
2. Migrar PIN existente a password:
   - Si usuario tiene PIN, convertirlo a password_hash
   - Permitir login con PIN antiguo (primera vez) y pedir cambio
3. Agregar campo `email` opcional
4. Permitir login con teléfono + password (sin email)

**Script de migración:**
```python
def migrate_users():
    conn = get_db()
    cur = conn.cursor()
    
    # Obtener usuarios sin password_hash
    users = cur.execute("""
        SELECT phone, company_id, pass_hash 
        FROM users 
        WHERE password_hash IS NULL AND pass_hash IS NOT NULL
    """).fetchall()
    
    for user in users:
        # El pass_hash actual (PIN) se convierte en password_hash
        # Usuario podrá login con PIN una vez, luego pedir cambio
        cur.execute("""
            UPDATE users 
            SET password_hash = pass_hash,
                password_migrated = 1
            WHERE phone = ? AND company_id = ?
        """, (user['phone'], user['company_id']))
    
    conn.commit()
    conn.close()
```

---

### **5. Frontend - Sistema de Autenticación**

**Interceptor de Requests:**
```javascript
// Agregar token a todas las requests
const apiClient = {
    async request(url, options = {}) {
        const token = localStorage.getItem('auth_token');
        
        if (token) {
            options.headers = options.headers || {};
            options.headers['Authorization'] = `Bearer ${token}`;
            options.headers['X-Company-Id'] = getCurrentCompanyId();
        }
        
        const response = await fetch(url, options);
        
        // Si token expirado, redirigir a login
        if (response.status === 401) {
            localStorage.removeItem('auth_token');
            window.location.href = '/login.html';
            return;
        }
        
        return response;
    }
};
```

**Guard de Rutas:**
```javascript
function requireAuth() {
    const token = localStorage.getItem('auth_token');
    if (!token) {
        window.location.href = '/login.html';
        return false;
    }
    return true;
}

// En cada página protegida:
if (!requireAuth()) {
    return; // Detener carga de página
}
```

---

### **6. Gestión de Sesiones**

**Ver Sesiones Activas:**
```javascript
// Endpoint: GET /api/auth/sessions
async function getActiveSessions() {
    const response = await apiClient.request('/api/auth/sessions');
    const data = await response.json();
    return data.sessions; // Lista de sesiones con device_info, IP, última actividad
}

// Cerrar Sesión Remotamente:
async function revokeSession(sessionId) {
    await apiClient.request(`/api/auth/sessions/${sessionId}/revoke`, {
        method: 'DELETE'
    });
}
```

**UI para ver sesiones:**
- Lista de dispositivos donde hay sesión activa
- Indicador de sesión actual
- Botón "Cerrar sesión en este dispositivo"
- Información: IP, dispositivo, última actividad

---

## 🔄 Flujo Completo de Usuario

### **Primera Vez (Nuevo Usuario):**
1. Va a `/register.html`
2. Completa: Nombre, Email (opcional), Teléfono, Password
3. Selecciona o crea compañía
4. Backend crea usuario con `password_hash`
5. Backend genera token
6. Frontend guarda token y redirige a app

### **Login Existente:**
1. Va a `/login.html`
2. Ingresa email/teléfono + password
3. Si tiene múltiples compañías, selecciona una
4. Backend valida y genera token
5. Frontend guarda token y redirige

### **Uso Normal:**
1. Usuario accede a app/dashboard
2. Frontend verifica token en localStorage
3. Si expirado o no existe → redirige a login
4. Si válido → carga datos con token en header
5. Backend valida token en cada request
6. Si token válido → retorna datos filtrados por `company_id`

### **Cambio de Dispositivo:**
1. Usuario hace login desde nuevo dispositivo
2. Mismo proceso de login
3. Ve MISMOS datos (misma company_id)
4. Nueva sesión se crea en servidor
5. Puede ver/cerrar sesiones desde otros dispositivos

---

## 🗄️ Estructura de Base de Datos

```sql
-- Usuarios (ya existe, mejorado)
CREATE TABLE IF NOT EXISTS users (
    phone TEXT,
    company_id TEXT NOT NULL,
    name TEXT,
    email TEXT,  -- NUEVO
    password_hash TEXT,  -- NUEVO (en lugar de pass_hash para PIN)
    pass_hash TEXT,  -- Mantener temporalmente para migración
    admin_phone TEXT,
    created_at TEXT,
    last_login_at TEXT,  -- NUEVO
    PRIMARY KEY (phone, company_id)
);

-- Sesiones (NUEVO)
CREATE TABLE IF NOT EXISTS sessions (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL,
    company_id TEXT NOT NULL,
    token_hash TEXT NOT NULL UNIQUE,
    device_info TEXT,
    ip_address TEXT,
    created_at TEXT NOT NULL,
    expires_at TEXT NOT NULL,
    last_activity TEXT NOT NULL,
    is_active INTEGER DEFAULT 1,
    FOREIGN KEY (user_id, company_id) REFERENCES users(phone, company_id)
);

-- Compañías (ya existe, mantener)
CREATE TABLE IF NOT EXISTS company (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    slug TEXT UNIQUE,
    domain TEXT,
    logo_url TEXT,
    created_at TEXT,
    updated_at TEXT
);

-- Índices para performance
CREATE INDEX IF NOT EXISTS idx_sessions_user ON sessions(user_id, company_id);
CREATE INDEX IF NOT EXISTS idx_sessions_token ON sessions(token_hash);
CREATE INDEX IF NOT EXISTS idx_sessions_active ON sessions(is_active, expires_at);
CREATE INDEX IF NOT EXISTS idx_users_email ON users(email);
```

---

## 🔐 Seguridad

### **Tokens JWT:**
- Algoritmo: HS256
- Secret key: Variable de entorno (no en código)
- Expiración: 7 días (30 días si "Recordar sesión")
- Payload: `{user_id, company_id, exp, iat}`

### **Password Hashing:**
- Usar `bcrypt` o `argon2` (no SHA-256 simple)
- Salt automático
- Cost factor: 12

### **Validaciones:**
- Rate limiting en login (máx 5 intentos/15min)
- Validar email formato
- Validar teléfono formato
- Password mínimo 8 caracteres (recomendar complejidad)

---

## 📱 Interfaz de Usuario

### **Login Page:**
```
┌─────────────────────────────┐
│   🛍️ Shopper App            │
│   Iniciar Sesión            │
│                             │
│   📧 Email o Teléfono       │
│   [________________]        │
│                             │
│   🔒 Contraseña             │
│   [________________]        │
│                             │
│   🏢 Compañía (si aplica)   │
│   [▼ Seleccionar...]        │
│                             │
│   ☐ Recordar sesión         │
│                             │
│   [  Iniciar Sesión  ]      │
│                             │
│   ¿Olvidaste contraseña?    │
│   ¿No tienes cuenta?        │
│                             │
└─────────────────────────────┘
```

---

## 🚀 Plan de Implementación

### **Fase 1: Backend (Prioridad Alta)**
1. ✅ Agregar tabla `sessions`
2. ✅ Implementar endpoints de auth (`/api/auth/login`, `/logout`, `/refresh`)
3. ✅ Middleware `@require_auth`
4. ✅ Generación y validación de JWT tokens
5. ✅ Migración de usuarios existentes

### **Fase 2: Frontend (Prioridad Alta)**
1. ✅ Crear `login.html`
2. ✅ Sistema de guard de rutas
3. ✅ Interceptor de requests
4. ✅ Manejo de tokens
5. ✅ Redirección automática al expirar

### **Fase 3: Mejoras (Prioridad Media)**
1. ⏳ Recuperación de contraseña (email/SMS)
2. ⏳ Ver sesiones activas
3. ⏳ Cerrar sesiones remotas
4. ⏳ Selector de compañía en login
5. ⏳ Dashboard de seguridad

### **Fase 4: Migración (Prioridad Baja)**
1. ⏳ Notificar usuarios existentes del cambio
2. ⏳ Permitir login con PIN antiguo (temporal)
3. ⏳ Forzar cambio de contraseña en primer login

---

## ✅ Ventajas del Nuevo Sistema

1. **✅ Acceso desde cualquier dispositivo** - Datos siempre sincronizados
2. **✅ Seguridad mejorada** - Tokens con expiración, sesiones gestionables
3. **✅ Escalable** - Multi-tenant completo y bien implementado
4. **✅ Estándar de la industria** - Similar a Google, Microsoft, etc.
5. **✅ Recuperación de acceso** - Si pierdes dispositivo, puedes cambiar password
6. **✅ Gestión de sesiones** - Ver dónde hay sesiones activas

---

## 📊 Comparación: Actual vs Propuesto

| Aspecto | Sistema Actual | Sistema Propuesto |
|---------|----------------|-------------------|
| **Almacenamiento** | localStorage (solo dispositivo) | Servidor (todos dispositivos) |
| **Login** | PIN local | Email/Teléfono + Password |
| **Sesiones** | ❌ No existe | ✅ Tokens JWT |
| **Multi-dispositivo** | ❌ No funciona | ✅ Funciona perfecto |
| **Multi-tenant** | ✅ Backend solo | ✅ Frontend + Backend |
| **Seguridad** | ⚠️ Básica | ✅ Estándar industria |
| **Recuperación** | ⚠️ Limitada | ✅ Completa |

---

## 🎯 Siguiente Paso

¿Te parece bien esta propuesta? Puedo empezar a implementar:

1. **Opción A**: Implementación completa (Backend + Frontend)
2. **Opción B**: Solo Backend primero, luego Frontend
3. **Opción C**: Modificar propuesta según tus preferencias

¿Qué prefieres?

