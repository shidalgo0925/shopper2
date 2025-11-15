# 💰 Sistema de Licencias y Comisiones - Shopper App

## 📋 Análisis de Requerimientos

### **Objetivos:**

1. **✅ Compañía ligada al Administrador**
   - El admin principal crea la compañía automáticamente
   - No hay selección de compañía al login
   - Compañía se asocia al teléfono/email del admin

2. **👥 Sistema de Usuarios por Licencia**
   - Licencia con límite de usuarios (ej: 3 usuarios por licencia)
   - Admin puede agregar/invitar usuarios a su compañía
   - Control de límites de licencia

3. **💰 Sistema de Comisiones**
   - % sobre cada venta (configurable)
   - Monto fijo por cada venta (configurable)
   - Cálculo automático al confirmar pedido
   - Historial de comisiones para la plataforma

---

## 🏗️ Arquitectura del Sistema

### **1. Modelo de Compañía y Admin**

```
Admin Principal (Crea Compañía)
    ↓
Compañía Automática (company_id = phone del admin)
    ↓
Usuarios Invitados (ligados a esa compañía)
    ↓
Vendedores (creator_phone) hacen ventas
    ↓
Pedidos → Comisiones calculadas
```

### **2. Flujo de Usuario**

**Admin Principal (Primera vez):**
1. Se registra con email/teléfono + password
2. Sistema crea automáticamente compañía con `company_id = phone`
3. Admin se convierte en "owner" de la compañía
4. Obtiene licencia inicial (ej: 3 usuarios)

**Agregar Usuarios:**
1. Admin va a sección "Usuarios" en dashboard
2. Click "Invitar Usuario"
3. Ingresa email/teléfono del nuevo usuario
4. Sistema valida límite de licencia
5. Envía invitación (link o código)
6. Usuario acepta y se une a la compañía

---

## 🗄️ Estructura de Base de Datos

### **Tabla: company (Modificada)**

```sql
CREATE TABLE IF NOT EXISTS company (
    id TEXT PRIMARY KEY,  -- Normalmente phone del admin principal
    name TEXT NOT NULL,
    slug TEXT UNIQUE,
    domain TEXT,
    logo_url TEXT,
    owner_phone TEXT NOT NULL,  -- Teléfono del admin que creó la compañía
    license_type TEXT DEFAULT 'basic',  -- 'basic', 'pro', 'enterprise'
    max_users INTEGER DEFAULT 3,  -- Límite de usuarios según licencia
    current_users INTEGER DEFAULT 1,  -- Usuarios actuales (contador)
    status TEXT DEFAULT 'active',  -- 'active', 'suspended', 'cancelled'
    created_at TEXT,
    updated_at TEXT,
    subscription_expires_at TEXT  -- Para renovación de licencia
);
```

### **Tabla: users (Modificada)**

```sql
CREATE TABLE IF NOT EXISTS users (
    phone TEXT,
    company_id TEXT NOT NULL,  -- Ligado a company.id
    name TEXT,
    email TEXT,
    password_hash TEXT,
    role TEXT DEFAULT 'seller',  -- 'owner', 'admin', 'seller'
    invited_by TEXT,  -- phone del admin que lo invitó
    invitation_token TEXT,  -- Token para aceptar invitación
    invitation_expires_at TEXT,
    status TEXT DEFAULT 'pending',  -- 'pending', 'active', 'suspended'
    created_at TEXT,
    last_login_at TEXT,
    PRIMARY KEY (phone, company_id),
    FOREIGN KEY (company_id) REFERENCES company(id)
);
```

### **Tabla: licenses (NUEVA)**

```sql
CREATE TABLE IF NOT EXISTS licenses (
    id TEXT PRIMARY KEY,
    company_id TEXT NOT NULL,
    license_type TEXT NOT NULL,  -- 'basic', 'pro', 'enterprise'
    max_users INTEGER NOT NULL,
    price_per_month REAL,
    commission_percentage REAL DEFAULT 0.0,  -- % sobre ventas
    commission_fixed REAL DEFAULT 0.0,  -- Monto fijo por venta
    created_at TEXT,
    expires_at TEXT,
    is_active INTEGER DEFAULT 1,
    FOREIGN KEY (company_id) REFERENCES company(id)
);
```

### **Tabla: commissions (NUEVA)**

```sql
CREATE TABLE IF NOT EXISTS commissions (
    id TEXT PRIMARY KEY,
    company_id TEXT NOT NULL,
    order_id TEXT NOT NULL,
    seller_phone TEXT,  -- creator_phone del pedido
    order_amount REAL NOT NULL,  -- total_amount del pedido
    commission_percentage REAL DEFAULT 0.0,
    commission_fixed REAL DEFAULT 0.0,
    commission_total REAL NOT NULL,  -- Total a cobrar
    calculated_at TEXT NOT NULL,
    status TEXT DEFAULT 'pending',  -- 'pending', 'paid', 'cancelled'
    paid_at TEXT,
    notes TEXT,
    FOREIGN KEY (company_id) REFERENCES company(id),
    FOREIGN KEY (order_id) REFERENCES orders(id)
);
```

### **Tabla: commission_settings (NUEVA)**

```sql
CREATE TABLE IF NOT EXISTS commission_settings (
    id TEXT PRIMARY KEY,
    license_type TEXT NOT NULL,  -- Tipo de licencia
    percentage REAL DEFAULT 0.0,  -- % sobre ventas (ej: 2.5%)
    fixed_amount REAL DEFAULT 0.0,  -- Monto fijo (ej: $0.50)
    minimum_order REAL DEFAULT 0.0,  -- Orden mínimo para aplicar comisión
    created_at TEXT,
    updated_at TEXT,
    UNIQUE(license_type)
);
```

### **Tabla: orders (Modificada)**

```sql
-- Agregar campos de comisión
ALTER TABLE orders ADD COLUMN commission_applied INTEGER DEFAULT 0;
ALTER TABLE orders ADD COLUMN commission_amount REAL DEFAULT 0.0;
ALTER TABLE orders ADD COLUMN commission_id TEXT;  -- Referencia a commissions
```

---

## 💼 Modelos de Licencia

### **Licencia Básica (3 usuarios)**
- Precio: $X/mes
- Comisión: 2.5% sobre ventas + $0.50 fijo por venta
- Límite: 3 usuarios (incluye admin)
- Características: Dashboard básico

### **Licencia Pro (10 usuarios)**
- Precio: $Y/mes
- Comisión: 2.0% sobre ventas + $0.30 fijo por venta
- Límite: 10 usuarios
- Características: Dashboard avanzado, reportes

### **Licencia Enterprise (Ilimitado)**
- Precio: $Z/mes
- Comisión: 1.5% sobre ventas + $0.20 fijo por venta
- Límite: Usuarios ilimitados
- Características: Todo + API personalizada

---

## 🔧 Endpoints API

### **1. Crear Compañía (Automático al Registro)**

```python
@app.route('/api/company/create', methods=['POST'])
@require_auth
def create_company():
    """
    Crea compañía automáticamente para el admin principal
    Se llama después de registro exitoso
    """
    data = request.json
    user_id = request.current_user['user_id']
    name = data.get('name', f'Compañía de {user_id}')
    license_type = data.get('license_type', 'basic')
    
    # Obtener configuración de licencia
    license_config = get_license_config(license_type)
    
    # Crear compañía (company_id = phone del admin)
    company_id = user_id
    
    conn = get_db()
    cur = conn.cursor()
    
    # Verificar si ya existe
    existing = cur.execute(
        "SELECT id FROM company WHERE id=?", (company_id,)
    ).fetchone()
    
    if existing:
        conn.close()
        return jsonify({'error': 'Compañía ya existe'}), 400
    
    now = datetime.now().isoformat()
    
    # Crear compañía
    cur.execute("""
        INSERT INTO company (
            id, name, owner_phone, license_type, max_users, 
            current_users, status, created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, 1, 'active', ?, ?)
    """, (
        company_id, name, user_id, license_type, 
        license_config['max_users'], now, now
    ))
    
    # Crear licencia
    license_id = str(uuid.uuid4())[:12]
    expires_at = (datetime.now() + timedelta(days=30)).isoformat()
    
    cur.execute("""
        INSERT INTO licenses (
            id, company_id, license_type, max_users,
            commission_percentage, commission_fixed, 
            created_at, expires_at, is_active
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 1)
    """, (
        license_id, company_id, license_type, license_config['max_users'],
        license_config['commission_percentage'], 
        license_config['commission_fixed'],
        now, expires_at
    ))
    
    conn.commit()
    conn.close()
    
    return jsonify({
        'success': True,
        'company': {
            'id': company_id,
            'name': name,
            'license_type': license_type,
            'max_users': license_config['max_users']
        }
    })
```

### **2. Invitar Usuario**

```python
@app.route('/api/company/invite-user', methods=['POST'])
@require_auth
def invite_user():
    """
    Admin invita un usuario a su compañía
    Valida límite de licencia antes de invitar
    """
    data = request.json
    company_id = request.current_user['company_id']
    admin_id = request.current_user['user_id']
    
    invite_email = data.get('email')
    invite_phone = data.get('phone')
    
    if not invite_email and not invite_phone:
        return jsonify({'error': 'Email o teléfono requerido'}), 400
    
    conn = get_db()
    cur = conn.cursor()
    
    # Verificar límite de licencia
    company = cur.execute(
        "SELECT max_users, current_users FROM company WHERE id=?", 
        (company_id,)
    ).fetchone()
    
    if not company:
        conn.close()
        return jsonify({'error': 'Compañía no encontrada'}), 404
    
    if company['current_users'] >= company['max_users']:
        conn.close()
        return jsonify({
            'error': f'Límite de licencia alcanzado ({company["max_users"]} usuarios)',
            'code': 'LICENSE_LIMIT_REACHED',
            'current': company['current_users'],
            'max': company['max_users']
        }), 400
    
    # Verificar si usuario ya está en la compañía
    identifier = invite_email or invite_phone
    existing = None
    
    if invite_email:
        existing = cur.execute(
            "SELECT phone FROM users WHERE email=? AND company_id=?",
            (invite_email, company_id)
        ).fetchone()
    elif invite_phone:
        phone_digits = ''.join(filter(str.isdigit, invite_phone))
        existing = cur.execute(
            "SELECT phone FROM users WHERE phone=? AND company_id=?",
            (phone_digits, company_id)
        ).fetchone()
    
    if existing:
        conn.close()
        return jsonify({
            'error': 'Usuario ya está en esta compañía',
            'code': 'USER_EXISTS'
        }), 400
    
    # Generar token de invitación
    invitation_token = secrets.token_urlsafe(32)
    expires_at = (datetime.now() + timedelta(days=7)).isoformat()
    
    # Crear registro de usuario pendiente
    phone_normalized = ''.join(filter(str.isdigit, invite_phone)) if invite_phone else None
    
    if not phone_normalized:
        # Generar phone temporal si solo hay email
        phone_normalized = f"invite_{str(uuid.uuid4())[:8]}"
    
    cur.execute("""
        INSERT INTO users (
            phone, company_id, email, role, invited_by,
            invitation_token, invitation_expires_at, status, created_at
        ) VALUES (?, ?, ?, 'seller', ?, ?, ?, 'pending', ?)
    """, (
        phone_normalized, company_id, invite_email, admin_id,
        invitation_token, expires_at, datetime.now().isoformat()
    ))
    
    # Incrementar contador
    cur.execute("""
        UPDATE company SET current_users = current_users + 1 WHERE id=?
    """, (company_id,))
    
    conn.commit()
    conn.close()
    
    # Generar link de invitación
    invite_link = f"{SHARE_LINK_BASE}/accept-invitation?token={invitation_token}"
    
    # TODO: Enviar email o SMS con link de invitación
    
    return jsonify({
        'success': True,
        'invitation_token': invitation_token,
        'invite_link': invite_link,
        'expires_at': expires_at
    })
```

### **3. Aceptar Invitación**

```python
@app.route('/api/company/accept-invitation', methods=['POST'])
def accept_invitation():
    """
    Usuario acepta invitación y completa registro
    """
    data = request.json
    token = data.get('token')
    name = data.get('name')
    password = data.get('password')
    
    if not token or not name or not password:
        return jsonify({'error': 'Token, nombre y contraseña requeridos'}), 400
    
    conn = get_db()
    cur = conn.cursor()
    
    # Buscar invitación
    user = cur.execute("""
        SELECT phone, company_id, invitation_token, invitation_expires_at, status
        FROM users 
        WHERE invitation_token=? AND status='pending'
    """, (token,)).fetchone()
    
    if not user:
        conn.close()
        return jsonify({'error': 'Invitación no encontrada'}), 404
    
    # Verificar expiración
    expires_at = datetime.fromisoformat(user['invitation_expires_at'])
    if datetime.now() > expires_at:
        conn.close()
        return jsonify({'error': 'Invitación expirada'}), 400
    
    # Hashear password
    password_hash = bcrypt.hashpw(password.encode(), bcrypt.gensalt()).decode()
    
    # Actualizar usuario
    cur.execute("""
        UPDATE users 
        SET name=?, password_hash=?, status='active',
            invitation_token=NULL, invitation_expires_at=NULL
        WHERE phone=? AND company_id=?
    """, (name, password_hash, user['phone'], user['company_id']))
    
    conn.commit()
    conn.close()
    
    return jsonify({
        'success': True,
        'message': 'Invitación aceptada. Ahora puedes iniciar sesión.'
    })
```

### **4. Calcular Comisión al Confirmar Pedido**

```python
@app.route('/api/admin/orders/<order_id>/confirm', methods=['PUT'])
@require_auth
def confirm_order(order_id):
    """
    Confirma pedido y calcula comisión automáticamente
    """
    # ... código existente de confirmación ...
    
    # Obtener información de la orden
    order = cur.execute(
        "SELECT total_amount, company_id, creator_phone FROM orders WHERE id=?",
        (order_id,)
    ).fetchone()
    
    if not order:
        conn.close()
        return jsonify({'error': 'Pedido no encontrado'}), 404
    
    # Obtener configuración de comisión de la licencia
    license = cur.execute("""
        SELECT commission_percentage, commission_fixed
        FROM licenses 
        WHERE company_id=? AND is_active=1
        ORDER BY created_at DESC LIMIT 1
    """, (order['company_id'],)).fetchone()
    
    if license:
        # Calcular comisión
        percentage = license['commission_percentage'] or 0.0
        fixed = license['commission_fixed'] or 0.0
        
        commission_percentage_amount = (order['total_amount'] * percentage) / 100
        commission_total = commission_percentage_amount + fixed
        
        # Crear registro de comisión
        commission_id = str(uuid.uuid4())[:12]
        now = datetime.now().isoformat()
        
        cur.execute("""
            INSERT INTO commissions (
                id, company_id, order_id, seller_phone, order_amount,
                commission_percentage, commission_fixed, commission_total,
                calculated_at, status
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'pending')
        """, (
            commission_id, order['company_id'], order_id, 
            order['creator_phone'], order['total_amount'],
            percentage, fixed, commission_total, now
        ))
        
        # Actualizar orden
        cur.execute("""
            UPDATE orders 
            SET commission_applied=1, commission_amount=?, commission_id=?
            WHERE id=?
        """, (commission_total, commission_id, order_id))
    
    # ... resto del código de confirmación ...
    
    conn.commit()
    conn.close()
    
    return jsonify({
        'success': True,
        'message': 'Pedido confirmado',
        'commission': {
            'amount': commission_total if license else 0,
            'status': 'pending'
        } if license else None
    })
```

### **5. Obtener Comisiones Pendientes**

```python
@app.route('/api/admin/commissions', methods=['GET'])
@require_auth
def get_commissions():
    """
    Obtiene historial de comisiones para la plataforma
    Filtros: status, fecha desde/hasta, compañía
    """
    company_id = request.current_user.get('company_id')  # Si es admin de compañía
    status = request.args.get('status', 'pending')  # 'pending', 'paid', 'all'
    date_from = request.args.get('date_from')
    date_to = request.args.get('date_to')
    
    conn = get_db()
    cur = conn.cursor()
    
    query = """
        SELECT 
            c.*,
            co.name as company_name,
            o.created_at as order_date,
            u.name as seller_name
        FROM commissions c
        LEFT JOIN company co ON c.company_id = co.id
        LEFT JOIN orders o ON c.order_id = o.id
        LEFT JOIN users u ON c.seller_phone = u.phone AND c.company_id = u.company_id
        WHERE 1=1
    """
    params = []
    
    # Filtro por compañía (si es admin de compañía, solo ver sus comisiones)
    # Si es super-admin de plataforma, ver todas
    if company_id:
        query += " AND c.company_id = ?"
        params.append(company_id)
    
    if status != 'all':
        query += " AND c.status = ?"
        params.append(status)
    
    if date_from:
        query += " AND c.calculated_at >= ?"
        params.append(date_from)
    
    if date_to:
        query += " AND c.calculated_at <= ?"
        params.append(date_to)
    
    query += " ORDER BY c.calculated_at DESC LIMIT 1000"
    
    commissions = cur.execute(query, params).fetchall()
    
    # Calcular totales
    total_pending = sum(c['commission_total'] for c in commissions if c['status'] == 'pending')
    total_paid = sum(c['commission_total'] for c in commissions if c['status'] == 'paid')
    
    conn.close()
    
    return jsonify({
        'success': True,
        'commissions': [dict(c) for c in commissions],
        'summary': {
            'total_pending': total_pending,
            'total_paid': total_paid,
            'count': len(commissions)
        }
    })
```

---

## 💰 Cálculo de Comisiones - Ejemplos

### **Ejemplo 1: Licencia Básica**
- Comisión: 2.5% + $0.50
- Venta: $100.00
- **Cálculo:**
  - Porcentaje: $100 × 2.5% = $2.50
  - Fijo: $0.50
  - **Total comisión: $3.00**

### **Ejemplo 2: Licencia Pro**
- Comisión: 2.0% + $0.30
- Venta: $250.00
- **Cálculo:**
  - Porcentaje: $250 × 2.0% = $5.00
  - Fijo: $0.30
  - **Total comisión: $5.30**

### **Ejemplo 3: Múltiples Ventas**
- Venta 1: $50 → Comisión: $1.75 (2.5% + $0.50)
- Venta 2: $150 → Comisión: $4.25
- Venta 3: $75 → Comisión: $2.38
- **Total acumulado: $8.38**

---

## 📊 Dashboard de Comisiones

### **Vista para Dueño de Plataforma:**

```
┌─────────────────────────────────────────┐
│  💰 Comisiones - Dashboard             │
├─────────────────────────────────────────┤
│  Resumen:                               │
│  - Pendientes: $1,250.50 (45 ventas)   │
│  - Pagadas: $5,430.20 (180 ventas)     │
│  - Total: $6,680.70                    │
│                                         │
│  [Filtros: Estado | Fecha | Compañía]  │
│                                         │
│  ┌─────────────────────────────────┐   │
│  │ Fecha    | Compañía | Monto     │   │
│  │ 03/11    | ABC Corp | $3.50     │   │
│  │ 03/11    | XYZ Inc  | $5.30     │   │
│  │ 02/11    | ABC Corp | $2.25     │   │
│  └─────────────────────────────────┘   │
│                                         │
│  [Exportar CSV] [Marcar como Pagadas]  │
└─────────────────────────────────────────┘
```

### **Vista para Admin de Compañía:**

```
┌─────────────────────────────────────────┐
│  💰 Mis Comisiones                      │
├─────────────────────────────────────────┤
│  Este mes:                              │
│  - Pendientes: $45.30 (12 ventas)       │
│  - Pagadas: $120.50 (32 ventas)         │
│                                         │
│  Configuración de mi licencia:          │
│  - Tipo: Básica                         │
│  - Comisión: 2.5% + $0.50 por venta    │
│  - Próximo pago: 15/11/2025            │
└─────────────────────────────────────────┘
```

---

## 🔄 Flujo Completo de Ventas y Comisiones

```
1. Vendedor crea productos y comparte link
2. Cliente hace pedido → Pedido en estado "pending"
3. Admin confirma pedido → /api/admin/orders/{id}/confirm
4. Sistema calcula comisión automáticamente:
   - Obtiene licencia de la compañía
   - Aplica % y monto fijo
   - Crea registro en tabla commissions
   - Actualiza orders.commission_applied = 1
5. Comisión queda en estado "pending"
6. Plataforma puede ver todas las comisiones pendientes
7. Plataforma marca como "paid" cuando cobra
8. Genera reportes para facturación
```

---

## 🎯 Configuración Inicial de Comisiones

### **Tabla commission_settings (Datos Iniciales)**

```sql
INSERT INTO commission_settings (id, license_type, percentage, fixed_amount, minimum_order, created_at, updated_at) VALUES
('1', 'basic', 2.5, 0.50, 0.0, datetime('now'), datetime('now')),
('2', 'pro', 2.0, 0.30, 0.0, datetime('now'), datetime('now')),
('3', 'enterprise', 1.5, 0.20, 0.0, datetime('now'), datetime('now'));
```

### **Función para Obtener Configuración**

```python
def get_license_config(license_type):
    """Obtiene configuración de licencia desde commission_settings"""
    conn = get_db()
    cur = conn.cursor()
    
    config = cur.execute("""
        SELECT percentage, fixed_amount, minimum_order
        FROM commission_settings
        WHERE license_type=?
    """, (license_type,)).fetchone()
    
    conn.close()
    
    if not config:
        # Valores por defecto
        return {
            'max_users': 3,
            'commission_percentage': 2.5,
            'commission_fixed': 0.50
        }
    
    # Obtener max_users según tipo
    max_users_map = {
        'basic': 3,
        'pro': 10,
        'enterprise': 999999  # Ilimitado
    }
    
    return {
        'max_users': max_users_map.get(license_type, 3),
        'commission_percentage': config['percentage'],
        'commission_fixed': config['fixed_amount'],
        'minimum_order': config['minimum_order']
    }
```

---

## 📱 UI/UX - Invitar Usuarios

### **Sección en Dashboard Admin:**

```
┌─────────────────────────────────────────┐
│  👥 Usuarios de mi Compañía            │
├─────────────────────────────────────────┤
│  Licencia: Básica (3 usuarios)         │
│  Actuales: 2/3                          │
│  ────────────────────────────────      │
│                                         │
│  [➕ Invitar Usuario]                   │
│                                         │
│  ┌─────────────────────────────────┐   │
│  │ Juan Pérez                       │   │
│  │ 📧 juan@email.com                │   │
│  │ 📱 50761234567                   │   │
│  │ Rol: Vendedor                    │   │
│  │ Estado: ✅ Activo                │   │
│  │ [Editar] [Suspender]             │   │
│  └─────────────────────────────────┘   │
│                                         │
│  ┌─────────────────────────────────┐   │
│  │ María García                     │   │
│  │ 📧 maria@email.com                │   │
│  │ 📱 50769876543                   │   │
│  │ Rol: Vendedor                    │   │
│  │ Estado: ⏳ Pendiente (invitado)  │   │
│  │ [Cancelar Invitación]            │   │
│  └─────────────────────────────────┘   │
└─────────────────────────────────────────┘
```

### **Modal Invitar Usuario:**

```
┌─────────────────────────────────────────┐
│  ➕ Invitar Usuario                     │
├─────────────────────────────────────────┤
│  Email o Teléfono:                      │
│  [____________________________]         │
│                                         │
│  Rol:                                   │
│  [▼ Vendedor ▼]                         │
│                                         │
│  ⚠️ Nota: Límite de licencia alcanzado  │
│     Actual: 3/3 usuarios                │
│     [Actualizar Licencia]               │
│                                         │
│  [Cancelar]  [Enviar Invitación]        │
└─────────────────────────────────────────┘
```

---

## 🚀 Plan de Implementación

### **Fase 1: Backend - Base de Datos y Modelos**
1. ✅ Crear tablas nuevas (licenses, commissions, commission_settings)
2. ✅ Modificar tablas existentes (company, users, orders)
3. ✅ Crear datos iniciales de commission_settings
4. ✅ Migración de datos existentes

### **Fase 2: Backend - Endpoints**
1. ✅ `/api/company/create` - Crear compañía automática
2. ✅ `/api/company/invite-user` - Invitar usuario
3. ✅ `/api/company/accept-invitation` - Aceptar invitación
4. ✅ Modificar `/api/admin/orders/{id}/confirm` - Calcular comisión
5. ✅ `/api/admin/commissions` - Ver comisiones
6. ✅ `/api/admin/commissions/{id}/mark-paid` - Marcar como pagada

### **Fase 3: Frontend - UI**
1. ✅ Modificar login para NO pedir selección de compañía
2. ✅ Sección "Usuarios" en dashboard con invitación
3. ✅ Dashboard de comisiones (para plataforma)
4. ✅ Vista de comisiones (para admin de compañía)

### **Fase 4: Notificaciones**
1. ⏳ Email/SMS de invitación
2. ⏳ Notificaciones de comisiones acumuladas
3. ⏳ Recordatorios de límite de licencia

---

## ✅ Ventajas del Sistema

1. **✅ Compañía automática** - No hay confusión de selección
2. **✅ Control de licencias** - Límites claros y manejables
3. **✅ Sistema de comisiones transparente** - Cálculo automático
4. **✅ Escalable** - Fácil agregar nuevos tipos de licencia
5. **✅ Reportes claros** - Historial completo de comisiones

---

## 🚀 ASPECTOS SAAS REFORZADOS

### **1. Cobros y Renovaciones Automáticas**

#### **Integración con Proveedores de Pago**

Soporte para múltiples proveedores:
- **Stripe** (tarjetas internacionales)
- **MercadoPago** (Latinoamérica)
- **PayPal** (internacional)

#### **Tabla: licenses (Ampliada)**

```sql
ALTER TABLE licenses ADD COLUMN payment_provider TEXT;  -- 'stripe', 'mercadopago', 'paypal'
ALTER TABLE licenses ADD COLUMN payment_status TEXT DEFAULT 'pending';  -- 'pending', 'paid', 'failed', 'cancelled'
ALTER TABLE licenses ADD COLUMN renewal_method TEXT DEFAULT 'auto';  -- 'auto', 'manual'
ALTER TABLE licenses ADD COLUMN provider_subscription_id TEXT;  -- ID de suscripción en el proveedor
ALTER TABLE licenses ADD COLUMN provider_customer_id TEXT;  -- ID del cliente en el proveedor
ALTER TABLE licenses ADD COLUMN last_payment_at TEXT;
ALTER TABLE licenses ADD COLUMN next_payment_at TEXT;
ALTER TABLE licenses ADD COLUMN payment_failure_count INTEGER DEFAULT 0;
ALTER TABLE licenses ADD COLUMN payment_failure_reason TEXT;
```

#### **Tabla: payments (NUEVA)**

```sql
CREATE TABLE IF NOT EXISTS payments (
    id TEXT PRIMARY KEY,
    company_id TEXT NOT NULL,
    license_id TEXT NOT NULL,
    payment_provider TEXT NOT NULL,
    provider_payment_id TEXT UNIQUE,  -- ID del pago en el proveedor
    amount REAL NOT NULL,
    currency TEXT DEFAULT 'USD',
    status TEXT DEFAULT 'pending',  -- 'pending', 'completed', 'failed', 'refunded'
    payment_method TEXT,  -- 'card', 'bank_transfer', etc.
    description TEXT,
    invoice_url TEXT,  -- Link a factura/factura generada
    paid_at TEXT,
    created_at TEXT NOT NULL,
    FOREIGN KEY (company_id) REFERENCES company(id),
    FOREIGN KEY (license_id) REFERENCES licenses(id)
);
```

#### **Tabla: license_history (NUEVA)**

```sql
CREATE TABLE IF NOT EXISTS license_history (
    id TEXT PRIMARY KEY,
    company_id TEXT NOT NULL,
    license_id TEXT NOT NULL,
    action TEXT NOT NULL,  -- 'created', 'upgraded', 'downgraded', 'renewed', 'suspended', 'cancelled'
    from_license_type TEXT,
    to_license_type TEXT,
    from_max_users INTEGER,
    to_max_users INTEGER,
    reason TEXT,
    performed_by TEXT,  -- phone del admin que hizo el cambio
    created_at TEXT NOT NULL,
    FOREIGN KEY (company_id) REFERENCES company(id),
    FOREIGN KEY (license_id) REFERENCES licenses(id)
);
```

#### **Endpoint: Renovar Licencia**

```python
@app.route('/api/license/renew', methods=['POST'])
def renew_license():
    """
    Renueva licencia al recibir webhook del proveedor de pagos
    Se llama automáticamente cuando el pago se confirma
    """
    data = request.json
    provider = data.get('provider')  # 'stripe', 'mercadopago', 'paypal'
    provider_payment_id = data.get('payment_id')
    provider_subscription_id = data.get('subscription_id')
    
    # Validar webhook (verificar firma del proveedor)
    if not verify_webhook_signature(provider, request):
        return jsonify({'error': 'Invalid signature'}), 401
    
    conn = get_db()
    cur = conn.cursor()
    
    # Buscar licencia por subscription_id del proveedor
    license = cur.execute("""
        SELECT id, company_id, license_type, expires_at
        FROM licenses
        WHERE provider_subscription_id=? AND payment_provider=?
    """, (provider_subscription_id, provider)).fetchone()
    
    if not license:
        conn.close()
        return jsonify({'error': 'License not found'}), 404
    
    now = datetime.now()
    
    # Extender fecha de expiración
    if license['expires_at']:
        current_expiry = datetime.fromisoformat(license['expires_at'])
        if current_expiry > now:
            # Si aún no ha expirado, extender desde fecha actual
            new_expiry = now + timedelta(days=30)
        else:
            # Si ya expiró, extender desde ahora
            new_expiry = now + timedelta(days=30)
    else:
        new_expiry = now + timedelta(days=30)
    
    # Obtener monto del pago del webhook
    payment_amount = data.get('amount', 0)
    currency = data.get('currency', 'USD')
    
    # Registrar pago
    payment_id = str(uuid.uuid4())[:12]
    cur.execute("""
        INSERT INTO payments (
            id, company_id, license_id, payment_provider,
            provider_payment_id, amount, currency, status,
            payment_method, description, paid_at, created_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, 'completed', ?, ?, ?, ?)
    """, (
        payment_id, license['company_id'], license['id'], provider,
        provider_payment_id, payment_amount, currency,
        data.get('payment_method', 'card'),
        f"Renovación licencia {license['license_type']}",
        now.isoformat(), now.isoformat()
    ))
    
    # Actualizar licencia
    cur.execute("""
        UPDATE licenses
        SET expires_at=?, payment_status='paid',
            last_payment_at=?, next_payment_at=?,
            payment_failure_count=0, payment_failure_reason=NULL,
            is_active=1
        WHERE id=?
    """, (
        new_expiry.isoformat(), now.isoformat(),
        (new_expiry - timedelta(days=1)).isoformat(),  # Aviso 1 día antes
        license['id']
    ))
    
    # Actualizar estado de compañía si estaba suspendida
    cur.execute("""
        UPDATE company
        SET status='active'
        WHERE id=? AND status='suspended'
    """, (license['company_id'],))
    
    # Registrar en historial
    history_id = str(uuid.uuid4())[:12]
    cur.execute("""
        INSERT INTO license_history (
            id, company_id, license_id, action,
            to_license_type, performed_by, created_at
        ) VALUES (?, ?, ?, 'renewed', ?, 'system', ?)
    """, (history_id, license['company_id'], license['id'], 
          license['license_type'], now.isoformat()))
    
    conn.commit()
    conn.close()
    
    return jsonify({
        'success': True,
        'license': {
            'id': license['id'],
            'expires_at': new_expiry.isoformat(),
            'status': 'active'
        }
    })
```

#### **Webhooks de Proveedores**

```python
@app.route('/api/webhooks/stripe', methods=['POST'])
def stripe_webhook():
    """Webhook de Stripe para renovaciones automáticas"""
    payload = request.data
    sig_header = request.headers.get('Stripe-Signature')
    
    try:
        event = stripe.Webhook.construct_event(
            payload, sig_header, os.getenv('STRIPE_WEBHOOK_SECRET')
        )
    except ValueError:
        return jsonify({'error': 'Invalid payload'}), 400
    except stripe.error.SignatureVerificationError:
        return jsonify({'error': 'Invalid signature'}), 400
    
    if event['type'] == 'invoice.payment_succeeded':
        invoice = event['data']['object']
        subscription_id = invoice['subscription']
        
        # Llamar a renew_license
        renew_data = {
            'provider': 'stripe',
            'payment_id': invoice['payment_intent'],
            'subscription_id': subscription_id,
            'amount': invoice['amount_paid'] / 100,  # Stripe usa centavos
            'currency': invoice['currency'],
            'payment_method': 'card'
        }
        
        # Procesar renovación (llamar internamente o enqueue job)
        process_renewal(renew_data)
    
    return jsonify({'success': True})

@app.route('/api/webhooks/mercadopago', methods=['POST'])
def mercadopago_webhook():
    """Webhook de MercadoPago"""
    data = request.json
    payment_id = data.get('data', {}).get('id')
    
    # Obtener información del pago
    mp_access_token = os.getenv('MERCADOPAGO_ACCESS_TOKEN')
    payment_info = requests.get(
        f'https://api.mercadopago.com/v1/payments/{payment_id}',
        headers={'Authorization': f'Bearer {mp_access_token}'}
    ).json()
    
    if payment_info.get('status') == 'approved':
        # Procesar renovación
        renew_data = {
            'provider': 'mercadopago',
            'payment_id': payment_id,
            'subscription_id': payment_info.get('subscription_id'),
            'amount': payment_info.get('transaction_amount', 0),
            'currency': payment_info.get('currency_id', 'USD'),
            'payment_method': payment_info.get('payment_method_id')
        }
        
        process_renewal(renew_data)
    
    return jsonify({'success': True})
```

---

### **2. Suspensión Automática**

#### **Job Programado (Cron/Background Task)**

```python
import schedule
import time
from datetime import datetime, timedelta

def suspend_expired_licenses():
    """
    Job que verifica y suspende compañías con licencias vencidas
    Se ejecuta cada hora o diariamente
    """
    conn = get_db()
    cur = conn.cursor()
    now = datetime.now().isoformat()
    
    # Buscar licencias expiradas activas
    expired_licenses = cur.execute("""
        SELECT l.id, l.company_id, l.expires_at, c.name as company_name
        FROM licenses l
        JOIN company c ON l.company_id = c.id
        WHERE l.expires_at < ? 
        AND l.is_active = 1
        AND c.status = 'active'
    """, (now,)).fetchall()
    
    suspended_count = 0
    
    for license in expired_licenses:
        # Suspender compañía
        cur.execute("""
            UPDATE company
            SET status = 'suspended'
            WHERE id = ?
        """, (license['company_id'],))
        
        # Desactivar licencia
        cur.execute("""
            UPDATE licenses
            SET is_active = 0, payment_status = 'expired'
            WHERE id = ?
        """, (license['id'],))
        
        # Registrar en historial
        history_id = str(uuid.uuid4())[:12]
        cur.execute("""
            INSERT INTO license_history (
                id, company_id, license_id, action, reason, performed_by, created_at
            ) VALUES (?, ?, ?, 'suspended', 'License expired', 'system', ?)
        """, (history_id, license['company_id'], license['id'], now))
        
        suspended_count += 1
        
        # TODO: Enviar notificación al admin de la compañía
        send_suspension_notification(license['company_id'], license['expires_at'])
    
    conn.commit()
    conn.close()
    
    print(f"✅ Suspended {suspended_count} expired licenses")
    return suspended_count

# Ejecutar cada hora
schedule.every().hour.do(suspend_expired_licenses)

# O ejecutar una vez al día a las 2 AM
# schedule.every().day.at("02:00").do(suspend_expired_licenses)

# En producción, usar Celery o similar:
# @celery.task
# def suspend_expired_licenses_task():
#     return suspend_expired_licenses()
```

#### **Middleware de Validación**

```python
def require_active_license(f):
    """Decorador que valida que la compañía tenga licencia activa"""
    @wraps(f)
    def decorated_function(*args, **kwargs):
        company_id = request.current_user['company_id']
        
        conn = get_db()
        cur = conn.cursor()
        
        # Verificar estado de compañía
        company = cur.execute("""
            SELECT status FROM company WHERE id=?
        """, (company_id,)).fetchone()
        
        if not company or company['status'] != 'active':
            conn.close()
            return jsonify({
                'error': 'Compañía suspendida. Renueva tu licencia para continuar.',
                'code': 'COMPANY_SUSPENDED'
            }), 403
        
        # Verificar licencia activa
        license = cur.execute("""
            SELECT is_active, expires_at FROM licenses
            WHERE company_id=? AND is_active=1
            ORDER BY created_at DESC LIMIT 1
        """, (company_id,)).fetchone()
        
        if not license:
            conn.close()
            return jsonify({
                'error': 'No hay licencia activa',
                'code': 'NO_ACTIVE_LICENSE'
            }), 403
        
        expires_at = datetime.fromisoformat(license['expires_at'])
        if expires_at < datetime.now():
            conn.close()
            return jsonify({
                'error': 'Licencia expirada. Renueva para continuar.',
                'code': 'LICENSE_EXPIRED'
            }), 403
        
        conn.close()
        return f(*args, **kwargs)
    
    return decorated_function

# Aplicar a endpoints críticos
@app.route('/api/order', methods=['POST'])
@require_auth
@require_active_license
def create_order():
    # ... código existente ...
```

---

### **3. Multimoneda**

#### **Modificaciones a Tablas**

```sql
-- Agregar currency a licenses
ALTER TABLE licenses ADD COLUMN currency TEXT DEFAULT 'USD';

-- Agregar currency a commissions
ALTER TABLE commissions ADD COLUMN currency TEXT DEFAULT 'USD';

-- Agregar currency a payments (ya está en el CREATE anterior)

-- Agregar currency a orders
ALTER TABLE orders ADD COLUMN currency TEXT DEFAULT 'USD';

-- Tabla de tipos de cambio (opcional)
CREATE TABLE IF NOT EXISTS exchange_rates (
    id TEXT PRIMARY KEY,
    from_currency TEXT NOT NULL,
    to_currency TEXT NOT NULL,
    rate REAL NOT NULL,
    source TEXT,  -- 'api', 'manual'
    updated_at TEXT NOT NULL,
    UNIQUE(from_currency, to_currency)
);
```

#### **Funciones de Conversión**

```python
def get_exchange_rate(from_currency, to_currency):
    """Obtiene tasa de cambio actual"""
    if from_currency == to_currency:
        return 1.0
    
    conn = get_db()
    cur = conn.cursor()
    
    # Buscar tasa de cambio más reciente
    rate = cur.execute("""
        SELECT rate FROM exchange_rates
        WHERE from_currency=? AND to_currency=?
        ORDER BY updated_at DESC LIMIT 1
    """, (from_currency, to_currency)).fetchone()
    
    conn.close()
    
    if rate:
        return rate['rate']
    
    # Si no existe, obtener de API externa (ej: exchangerate-api.com)
    try:
        api_key = os.getenv('EXCHANGE_RATE_API_KEY')
        response = requests.get(
            f'https://api.exchangerate-api.com/v4/latest/{from_currency}'
        ).json()
        
        rate_value = response['rates'].get(to_currency, 1.0)
        
        # Guardar para futuro uso
        save_exchange_rate(from_currency, to_currency, rate_value)
        
        return rate_value
    except:
        return 1.0  # Fallback

def convert_currency(amount, from_currency, to_currency):
    """Convierte monto entre monedas"""
    rate = get_exchange_rate(from_currency, to_currency)
    return amount * rate

def calculate_commission_multicurrency(order_amount, currency, license_type):
    """Calcula comisión considerando moneda"""
    # Obtener configuración en USD (o moneda base)
    base_currency = 'USD'
    
    # Convertir a moneda base para calcular
    if currency != base_currency:
        order_amount_base = convert_currency(order_amount, currency, base_currency)
    else:
        order_amount_base = order_amount
    
    # Calcular comisión en moneda base
    config = get_license_config(license_type)
    commission_base = (order_amount_base * config['commission_percentage'] / 100) + config['commission_fixed']
    
    # Convertir de vuelta a moneda original
    if currency != base_currency:
        commission = convert_currency(commission_base, base_currency, currency)
    else:
        commission = commission_base
    
    return commission
```

---

### **4. Control de Planes y Upgrades**

#### **Endpoint: Upgrade/Downgrade**

```python
@app.route('/api/license/upgrade', methods=['POST'])
@require_auth
def upgrade_license():
    """
    Cambia el plan de licencia (upgrade o downgrade)
    """
    data = request.json
    company_id = request.current_user['company_id']
    new_license_type = data.get('license_type')  # 'basic', 'pro', 'enterprise'
    
    if new_license_type not in ['basic', 'pro', 'enterprise']:
        return jsonify({'error': 'Tipo de licencia inválido'}), 400
    
    conn = get_db()
    cur = conn.cursor()
    
    # Obtener licencia actual
    current_license = cur.execute("""
        SELECT id, license_type, max_users, current_users
        FROM licenses
        WHERE company_id=? AND is_active=1
        ORDER BY created_at DESC LIMIT 1
    """, (company_id,)).fetchone()
    
    if not current_license:
        conn.close()
        return jsonify({'error': 'No hay licencia activa'}), 404
    
    # Verificar si hay cambio real
    if current_license['license_type'] == new_license_type:
        conn.close()
        return jsonify({'error': 'Ya estás en ese plan'}), 400
    
    # Obtener nueva configuración
    new_config = get_license_config(new_license_type)
    new_max_users = new_config['max_users']
    
    # Verificar que usuarios actuales quepan en nuevo plan
    if current_license['current_users'] > new_max_users and new_max_users != 999999:
        conn.close()
        return jsonify({
            'error': f'No puedes hacer downgrade. Tienes {current_license["current_users"]} usuarios pero el nuevo plan permite {new_max_users}',
            'code': 'TOO_MANY_USERS',
            'current_users': current_license['current_users'],
            'max_users': new_max_users
        }), 400
    
    now = datetime.now().isoformat()
    
    # Desactivar licencia anterior
    cur.execute("""
        UPDATE licenses SET is_active=0 WHERE id=?
    """, (current_license['id'],))
    
    # Crear nueva licencia
    new_license_id = str(uuid.uuid4())[:12]
    expires_at = (datetime.now() + timedelta(days=30)).isoformat()
    
    cur.execute("""
        INSERT INTO licenses (
            id, company_id, license_type, max_users,
            commission_percentage, commission_fixed, currency,
            created_at, expires_at, is_active, payment_status
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 1, 'pending')
    """, (
        new_license_id, company_id, new_license_type, new_max_users,
        new_config['commission_percentage'], new_config['commission_fixed'],
        'USD', now, expires_at
    ))
    
    # Actualizar max_users en company
    cur.execute("""
        UPDATE company
        SET license_type=?
        WHERE id=?
    """, (new_license_type, company_id))
    
    # Registrar en historial
    history_id = str(uuid.uuid4())[:12]
    cur.execute("""
        INSERT INTO license_history (
            id, company_id, license_id, action,
            from_license_type, to_license_type,
            from_max_users, to_max_users,
            performed_by, created_at
        ) VALUES (?, ?, ?, 'upgraded', ?, ?, ?, ?, ?, ?)
    """, (
        history_id, company_id, new_license_id,
        current_license['license_type'], new_license_type,
        current_license['max_users'], new_max_users,
        request.current_user['user_id'], now
    ))
    
    conn.commit()
    conn.close()
    
    return jsonify({
        'success': True,
        'license': {
            'id': new_license_id,
            'type': new_license_type,
            'max_users': new_max_users
        },
        'message': f'Plan actualizado a {new_license_type}'
    })
```

---

### **5. Reporte Financiero**

#### **Tabla: payments (ya creada arriba)**

#### **Endpoint: Reporte Financiero**

```python
@app.route('/api/admin/financial-report', methods=['GET'])
@require_auth
def financial_report():
    """
    Reporte financiero completo para la plataforma
    Incluye: pagos recibidos, comisiones generadas, balance
    """
    date_from = request.args.get('date_from')
    date_to = request.args.get('date_to')
    currency = request.args.get('currency', 'USD')
    
    conn = get_db()
    cur = conn.cursor()
    
    # Construir query base
    query_conditions = []
    params = []
    
    if date_from:
        query_conditions.append("p.created_at >= ?")
        params.append(date_from)
    
    if date_to:
        query_conditions.append("p.created_at <= ?")
        params.append(date_to)
    
    where_clause = " WHERE " + " AND ".join(query_conditions) if query_conditions else ""
    
    # Pagos recibidos (ingresos)
    payments = cur.execute(f"""
        SELECT 
            p.*,
            c.name as company_name,
            l.license_type
        FROM payments p
        JOIN company c ON p.company_id = c.id
        JOIN licenses l ON p.license_id = l.id
        {where_clause}
        ORDER BY p.created_at DESC
    """, params).fetchall()
    
    # Comisiones generadas (egresos/acumulados)
    commissions = cur.execute(f"""
        SELECT 
            c.*,
            co.name as company_name
        FROM commissions c
        JOIN company co ON c.company_id = co.id
        {where_clause.replace('p.', 'c.')}
        ORDER BY c.calculated_at DESC
    """, params).fetchall()
    
    # Calcular totales
    total_payments = sum(p['amount'] for p in payments if p['status'] == 'completed')
    total_commissions_pending = sum(c['commission_total'] for c in commissions if c['status'] == 'pending')
    total_commissions_paid = sum(c['commission_total'] for c in commissions if c['status'] == 'paid')
    
    # Balance neto
    net_balance = total_payments - total_commissions_paid
    
    conn.close()
    
    return jsonify({
        'success': True,
        'period': {
            'from': date_from,
            'to': date_to
        },
        'summary': {
            'total_payments': round(total_payments, 2),
            'total_commissions_pending': round(total_commissions_pending, 2),
            'total_commissions_paid': round(total_commissions_paid, 2),
            'net_balance': round(net_balance, 2),
            'currency': currency
        },
        'payments': [dict(p) for p in payments],
        'commissions': [dict(c) for c in commissions],
        'reconciliation': {
            'payments_count': len([p for p in payments if p['status'] == 'completed']),
            'commissions_count': len(commissions),
            'pending_commissions_count': len([c for c in commissions if c['status'] == 'pending'])
        }
    })
```

---

### **6. Escalabilidad - Cola de Trabajos**

#### **Configuración con Celery (o RQ)**

```python
# tasks.py
from celery import Celery
import os

celery_app = Celery(
    'shopper_tasks',
    broker=os.getenv('REDIS_URL', 'redis://localhost:6379/0'),
    backend=os.getenv('REDIS_URL', 'redis://localhost:6379/0')
)

@celery_app.task(name='calculate_commission')
def calculate_commission_task(order_id, company_id):
    """
    Tarea asíncrona para calcular comisión
    Se ejecuta en background después de confirmar pedido
    """
    try:
        conn = get_db()
        cur = conn.cursor()
        
        # Obtener orden
        order = cur.execute("""
            SELECT total_amount, creator_phone, currency
            FROM orders WHERE id=?
        """, (order_id,)).fetchone()
        
        if not order:
            return {'error': 'Order not found'}
        
        # Obtener licencia
        license = cur.execute("""
            SELECT license_type, currency, commission_percentage, commission_fixed
            FROM licenses
            WHERE company_id=? AND is_active=1
            ORDER BY created_at DESC LIMIT 1
        """, (company_id,)).fetchone()
        
        if not license:
            return {'error': 'No active license'}
        
        # Calcular comisión
        order_currency = order['currency'] or 'USD'
        license_currency = license['currency'] or 'USD'
        
        if order_currency != license_currency:
            order_amount_base = convert_currency(
                order['total_amount'], order_currency, license_currency
            )
        else:
            order_amount_base = order['total_amount']
        
        commission_total = (
            (order_amount_base * license['commission_percentage'] / 100) +
            license['commission_fixed']
        )
        
        # Guardar comisión
        commission_id = str(uuid.uuid4())[:12]
        now = datetime.now().isoformat()
        
        cur.execute("""
            INSERT INTO commissions (
                id, company_id, order_id, seller_phone, order_amount,
                commission_percentage, commission_fixed, commission_total,
                currency, calculated_at, status
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'pending')
        """, (
            commission_id, company_id, order_id, order['creator_phone'],
            order['total_amount'], license['commission_percentage'],
            license['commission_fixed'], commission_total,
            order_currency, now
        ))
        
        # Actualizar orden
        cur.execute("""
            UPDATE orders
            SET commission_applied=1, commission_amount=?, commission_id=?
            WHERE id=?
        """, (commission_total, commission_id, order_id))
        
        conn.commit()
        conn.close()
        
        return {
            'success': True,
            'commission_id': commission_id,
            'amount': commission_total
        }
        
    except Exception as e:
        return {'error': str(e)}
```

#### **Modificar confirm_order para usar cola**

```python
@app.route('/api/admin/orders/<order_id>/confirm', methods=['PUT'])
@require_auth
@require_active_license
def confirm_order(order_id):
    """
    Confirma pedido - Comisión se calcula en background
    """
    # ... código de confirmación existente ...
    
    # En lugar de calcular comisión aquí, enviar a cola
    calculate_commission_task.delay(order_id, company_id)
    
    # O con RQ:
    # from rq import Queue
    # q = Queue('commission_calculations')
    # q.enqueue('tasks.calculate_commission', order_id, company_id)
    
    return jsonify({
        'success': True,
        'message': 'Pedido confirmado. Comisión se calculará en breve.',
        'order_id': order_id
    })
```

---

## 💡 Preguntas para Decidir

1. **Límites de Licencia:**
   - ¿3, 10, ilimitado es suficiente o necesitas más niveles?
   - ¿Quieres permitir upgrade/downgrade de licencia?

2. **Precios de Licencia:**
   - ¿Cuánto cobrar por mes por cada tipo?
   - ¿Facturación automática o manual?

3. **Comisiones:**
   - ¿Los porcentajes propuestos (2.5%, 2.0%, 1.5%) te parecen bien?
   - ¿Monto fijo por venta es necesario o solo %?

4. **Proveedor de Pagos:**
   - ¿Cuál prefieres? (Stripe, MercadoPago, PayPal)
   - ¿Soporte múltiple o solo uno?

5. **Monedas:**
   - ¿Qué monedas necesitas? (USD, EUR, PEN, COP, etc.)
   - ¿Conversión automática o manual?

¿Qué opinas de esta propuesta reforzada? ¿Necesitas ajustar algo antes de implementar?

