# 📁 Estructura del Proyecto

Este documento describe la organización del proyecto Shopper App siguiendo las mejores prácticas.

## 🗂️ Estructura de Directorios

```
shopper-app/
├── backend/              # Código Python (Flask API)
│   ├── share_service.py  # Servicio principal Flask
│   └── serve_demo.py     # Servidor de desarrollo simple
│
├── config/               # Archivos de configuración
│   ├── config.env        # Variables de entorno
│   └── nginx_shopper.conf # Configuración Nginx
│
├── docs/                 # Documentación del proyecto
│   ├── ANALISIS_DASHBOARD.md
│   ├── ANALISIS_REQUERIMIENTOS.md
│   ├── ARQUITECTURA_SINCRONIZACION.md
│   ├── BITACORA_PROYECTO.md
│   ├── CHANGELOG-2025-10-29.md
│   ├── EVALUACION_COMPLETA.md
│   ├── PROPUESTA_SISTEMA_LOGIN.md
│   ├── SISTEMA_LICENCIAS_Y_COMISIONES.md
│   └── WHATSAPP_SHARING_ANALYSIS.md
│
├── scripts/              # Scripts de utilidad
│   └── install.sh       # Script de instalación
│
├── src/                  # Código fuente React Native
│   ├── screens/          # Pantallas de la aplicación
│   ├── services/         # Servicios y lógica de negocio
│   └── types/            # Definiciones TypeScript
│
├── static/               # Archivos estáticos (CSS, JS, imágenes)
│   ├── css/
│   ├── images/
│   └── js/
│
├── templates/            # Plantillas HTML (si aplica)
│
├── web/                  # Archivos web/PWA
│   ├── *.html            # Páginas HTML
│   ├── manifest.json     # Manifest PWA
│   └── sw.js             # Service Worker
│
├── App.tsx               # Componente principal React Native
├── index.js              # Punto de entrada React Native
├── package.json          # Dependencias Node.js
├── tsconfig.json         # Configuración TypeScript
├── babel.config.js       # Configuración Babel
├── metro.config.js       # Configuración Metro bundler
└── README.md             # Documentación principal
```

## 📋 Descripción de Carpetas

### `backend/`
Contiene todo el código Python del backend:
- **share_service.py**: Servicio Flask principal con API REST
- **serve_demo.py**: Servidor HTTP simple para desarrollo

### `config/`
Archivos de configuración del sistema:
- **config.env**: Variables de entorno y configuración
- **nginx_shopper.conf**: Configuración del servidor web Nginx

### `docs/`
Toda la documentación técnica del proyecto en formato Markdown.

### `scripts/`
Scripts de automatización y utilidades:
- **install.sh**: Instala dependencias y configura el entorno

### `src/`
Código fuente de la aplicación React Native:
- **screens/**: Componentes de pantalla
- **services/**: Lógica de negocio y servicios
- **types/**: Definiciones de tipos TypeScript

### `static/`
Recursos estáticos compartidos:
- CSS, JavaScript, imágenes
- Usado tanto por la PWA como por el backend

### `templates/`
Plantillas HTML para el backend (si aplica).

### `web/`
Aplicación web progresiva (PWA):
- Archivos HTML de las diferentes páginas
- Service Worker para funcionalidad offline
- Manifest para instalación como app

## 🔧 Configuración de Rutas

### Backend (Flask)
El `share_service.py` está configurado para:
- Servir archivos estáticos desde `static/`
- Servir páginas HTML desde `web/`
- Usar plantillas desde `templates/`

Las rutas se resuelven automáticamente desde la raíz del proyecto.

### Desarrollo
Para ejecutar el servidor de desarrollo:
```bash
cd backend
python3 serve_demo.py
```
Esto servirá los archivos desde `web/`.

## 📝 Notas Importantes

1. **README.md** se mantiene en la raíz del proyecto (convención estándar)
2. Los archivos de configuración están en `config/` para mejor organización
3. La separación entre `backend/` y `web/` permite mantener claro qué es código servidor y qué es cliente
4. La documentación está centralizada en `docs/` para fácil acceso

## 🚀 Próximos Pasos

- Considerar mover `__pycache__` a `.gitignore` si no está ya
- Agregar estructura de tests en `tests/` o `__tests__/`
- Considerar separar configuración de desarrollo y producción

