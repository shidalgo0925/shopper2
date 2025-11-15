# 🔄 Arquitectura y Sincronización del Sistema Shopper App

## 📊 Sistema Actual: Centralizado

### Arquitectura

```
┌─────────────┐     ┌─────────────┐     ┌─────────────┐
│  Celular 1  │     │  Celular 2  │     │  Celular 3  │
│  (Cliente)  │     │  (Vendedor) │     │  (Admin)    │
└──────┬──────┘     └──────┬──────┘     └──────┬──────┘
       │                   │                   │
       │  HTTPS/API        │  HTTPS/API        │  HTTPS/API
       │  JWT Token       │  JWT Token       │  JWT Token
       │                   │                   │
       └───────────────────┴───────────────────┘
                          │
                          ▼
                   ┌──────────────┐
                   │   SERVIDOR    │
                   │  Flask (9000) │
                   │               │
                   │  SQLite DB    │
                   │  (ÚNICA BD)   │
                   │ /tmp/shopper  │
                   │  _share.db    │
                   └──────────────┘
```

### ¿Cómo funciona la "sincronización"?

**NO hay sincronización tradicional** porque:
- ❌ NO hay bases de datos locales en cada celular
- ✅ TODA la data está en el servidor (una sola BD central)
- ✅ La "sincronización" es AUTOMÁTICA e INMEDIATA

### Flujo de Datos

1. **Usuario en Celular hace acción:**
   ```
   Cliente selecciona productos → POST /api/order
   ```

2. **Request va directo al servidor:**
   ```
   Celular → HTTPS → Servidor Flask → SQLite DB
   ```

3. **Datos guardados en BD central:**
   ```
   INSERT INTO orders (...) VALUES (...)
   ```

4. **Otros usuarios ven cambios inmediatamente:**
   ```
   Admin refresca dashboard → GET /api/admin/orders
   → Ve el nuevo pedido INMEDIATAMENTE
   ```

### Ventajas del Sistema Centralizado

✅ **Sincronización automática**: Todos ven los mismos datos en tiempo real
✅ **Sin conflictos**: No hay que resolver sincronización entre múltiples DBs
✅ **Backup simple**: Una sola BD que respaldar
✅ **Multi-tenancy**: Cada compañía tiene sus datos aislados por `company_id`

### Almacenamiento Local (Solo para Configuración)

Los celulares SOLO guardan localmente:
- 🔑 Token JWT (`localStorage.getItem('auth_token')`)
- 👤 Datos del usuario (`localStorage.getItem('user_data')`)
- ⚙️ Configuración local (preferencias de UI)

**NO guardan:**
- ❌ Productos
- ❌ Pedidos
- ❌ Usuarios
- ❌ Compañías
- ❌ Ninguna data de negocio

---

## 🔄 Si Necesitas Sincronización Offline

### Opción 1: Cache con Service Worker (Recomendado)

```javascript
// En web_demo.html o admin.js
// Guardar en cache para uso offline

if ('serviceWorker' in navigator) {
    navigator.serviceWorker.register('/sw.js');
}

// Service Worker cachea requests
// Cuando vuelva online, sincroniza con servidor
```

### Opción 2: IndexedDB Local + Sync Queue

```javascript
// Guardar datos localmente cuando offline
const db = await openDB('shopper_local', 1, {
    upgrade(db) {
        db.createObjectStore('products');
        db.createObjectStore('orders', { keyPath: 'id' });
        db.createObjectStore('pending_sync'); // Cola de sync
    }
});

// Cuando offline:
await db.put('orders', order);

// Cuando vuelva online:
const pending = await db.getAll('pending_sync');
for (const item of pending) {
    await fetch('/api/...', { method: 'POST', body: JSON.stringify(item) });
    await db.delete('pending_sync', item.id);
}
```

### Opción 3: PouchDB/CouchDB (Sync Completo)

Implementar PouchDB en el cliente y CouchDB en el servidor para sincronización bidireccional completa.

---

## 📱 Estado Actual del Sistema

### Endpoints que Manejan Datos

| Endpoint | Método | Descripción | Sincronización |
|----------|--------|-------------|----------------|
| `/api/products` | POST/GET | Productos | ✅ Inmediata |
| `/api/order` | POST | Crear pedido | ✅ Inmediata |
| `/api/admin/orders` | GET | Ver pedidos | ✅ Inmediata |
| `/api/admin/stats` | GET | Estadísticas | ✅ Inmediata |
| `/api/share` | POST | Compartir productos | ✅ Inmediata |

**Todos los endpoints operan directamente contra la BD central.**

### Autenticación Multi-Dispositivo

```javascript
// Token JWT se guarda en localStorage
localStorage.setItem('auth_token', token);

// Cada dispositivo tiene su propia sesión
// Pero accede a la MISMA data del servidor
```

**Ejemplo:**
1. Usuario inicia sesión en Celular 1 → Token guardado en Celular 1
2. Usuario inicia sesión en Celular 2 → Token guardado en Celular 2
3. Ambos ven la MISMA data porque consultan la misma BD del servidor

---

## 🔍 Verificación de Sincronización

### ¿Cómo verificar que funciona?

1. **Abrir dashboard en 2 dispositivos diferentes**
2. **Crear un pedido desde un dispositivo**
3. **Refrescar el otro dispositivo** → Debe ver el pedido inmediatamente

### Logs de Sincronización

```bash
# Ver requests al servidor
tail -f /tmp/shopper_service.log | grep "POST\|GET"
```

---

## 🚀 Mejoras Futuras (Opcional)

Si necesitas sincronización offline:

1. **Implementar Service Worker** para cache
2. **Agregar cola de sincronización** (pending_sync table)
3. **Detectar conexión offline** (`navigator.onLine`)
4. **Sync automático al volver online**

¿Necesitas implementar alguna de estas mejoras?


