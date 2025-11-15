# Bitácora General - 2025-10-29

## Infraestructura y Dominio
- Nginx configurado para shopper.etsrv.site con proxy a 127.0.0.1:9000.
- Certificado SSL Let’s Encrypt emitido y configurado.
- Cloudflare ajustado (modo SSL Full/Strict) y troubleshooting 522/301.
- Reglas OCI: apertura inbound TCP 443 (faltante) y verificación de 80/9000.

## Backend (Flask, puerto 9000)
- Servicio `share_service.py` creado para:
  - Servir frontend (estáticos) y PWA.
  - API de links compartibles: `POST /api/share`, `GET /api/share/<id>`, `GET /share/<id>`.
  - Envío de pedidos: `POST /api/order` con integración WhatsApp Business / fallback wa.me.
- Migración a SQLite:
  - Tabla `users` (perfil por teléfono: name, admin_phone, pass_hash, created_at).
  - Tabla `shares` (id, creator_phone, payload JSON, created_at, expires_at, views).
  - Resolución del número de admin por share según perfil.
- Endurecido manejo de errores y reinicios; resuelto 502 por proceso caído.

## Frontend (PWA)
- Renombrado “Chopper” → “Shopper” en toda la app.
- Onboarding (`onboarding.html`) con:
  - Nombre, teléfono, teléfono del administrador.
  - PIN opcional (hash SHA-256 guardado en localStorage y backend).
- Desbloqueo (`unlock.html`) cuando hay PIN configurado.
- `index.html` redirige a Onboarding/Unlock/App según estado local.
- Galería: botón “📊 Márgenes” con tabla editable de comisiones por rango, persistencia en localStorage, y cálculo actualizado.
- Flujo de compartir:
  - Envío de `creator_phone` a `POST /api/share`.
  - Manejo robusto cuando la respuesta no es JSON o hay error HTTP (muestra detalle).

## Problemas y soluciones clave
- 522 Cloudflare → falta regla 443 en OCI → agregado.
- 502 Bad Gateway → backend no escuchando → reinicio servicio 9000.
- Error JSON en compartir → manejo de respuesta y sanitización de payload.
- Nginx certificado previo inválido → reemplazado por Let’s Encrypt.

## Verificaciones
- `curl -I https://shopper.etsrv.site/` → 200 OK.
- `POST /api/share` y `POST /api/order` → 200 OK.
- Flujo end-to-end validado en navegadores (PWA instalada / incógnito).

