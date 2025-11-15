#!/bin/bash

# Script para incrementar la versión de Shopper App
# Uso: ./scripts/increment_version.sh [patch|minor|major]

set -e

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
PROJECT_ROOT="$(cd "$SCRIPT_DIR/.." && pwd)"
VERSION_FILE="$PROJECT_ROOT/VERSION"

cd "$PROJECT_ROOT"

# Leer versión actual
if [ ! -f "$VERSION_FILE" ]; then
    echo "❌ Archivo VERSION no encontrado"
    exit 1
fi

# Leer versión actual del archivo
APP_VERSION=$(grep "^APP_VERSION=" "$VERSION_FILE" | cut -d'=' -f2)
SW_VERSION=$(grep "^SW_VERSION=" "$VERSION_FILE" | cut -d'=' -f2)
BUILD_DATE=$(grep "^BUILD_DATE=" "$VERSION_FILE" | cut -d'=' -f2)

# Parsear versión actual (formato: X.Y.Z)
IFS='.' read -ra VERSION_PARTS <<< "$APP_VERSION"
MAJOR="${VERSION_PARTS[0]}"
MINOR="${VERSION_PARTS[1]}"
PATCH="${VERSION_PARTS[2]}"

# Determinar tipo de incremento
INCREMENT_TYPE="${1:-patch}"

case "$INCREMENT_TYPE" in
    major)
        MAJOR=$((MAJOR + 1))
        MINOR=0
        PATCH=0
        ;;
    minor)
        MINOR=$((MINOR + 1))
        PATCH=0
        ;;
    patch)
        PATCH=$((PATCH + 1))
        ;;
    *)
        echo "❌ Tipo de incremento inválido: $INCREMENT_TYPE"
        echo "Uso: $0 [patch|minor|major]"
        exit 1
        ;;
esac

NEW_APP_VERSION="${MAJOR}.${MINOR}.${PATCH}"

# Parsear SW_VERSION actual para mantener consistencia
SW_VERSION_CLEAN=$(echo "$SW_VERSION" | sed 's/v//')
IFS='.' read -ra SW_PARTS <<< "$SW_VERSION_CLEAN"
SW_MAJOR="${SW_PARTS[0]}"
SW_MINOR="${SW_PARTS[1]}"
SW_PATCH="${SW_PARTS[2]}"
SW_PATCH=$((SW_PATCH + 1))
NEW_SW_VERSION="v${SW_MAJOR}.${SW_MINOR}.${SW_PATCH}"

NEW_BUILD_DATE=$(date +%Y-%m-%d)
TIMESTAMP=$(date +%s)

# Actualizar archivo VERSION
cat > "$VERSION_FILE" << EOF
# Shopper App - Información de Versión
# Actualizar este archivo cuando se haga un release

APP_VERSION=${NEW_APP_VERSION}
BUILD_DATE=${NEW_BUILD_DATE}
SW_VERSION=${NEW_SW_VERSION}
RELEASE_NOTES=Actualización automática - ${NEW_BUILD_DATE}

EOF

# Actualizar web/web_demo.html
sed -i "s|<span id=\"appVersion\">[0-9.]*</span>|<span id=\"appVersion\">${NEW_APP_VERSION}</span>|g" web/web_demo.html
sed -i "s|<span id=\"appBuild\">[0-9-]*</span>|<span id=\"appBuild\">${NEW_BUILD_DATE}</span>|g" web/web_demo.html
sed -i "s|<span id=\"swVersion\">v[0-9.]*</span>|<span id=\"swVersion\">${NEW_SW_VERSION}</span>|g" web/web_demo.html

# Actualizar static/js/web_demo.js
sed -i "s|versionEl.textContent = '[0-9.]*'|versionEl.textContent = '${NEW_APP_VERSION}'|g" static/js/web_demo.js
sed -i "s|buildEl.textContent = '[0-9-]*'|buildEl.textContent = '${NEW_BUILD_DATE}'|g" static/js/web_demo.js
sed -i "s|swVersionEl.textContent = 'v[0-9.]*|swVersionEl.textContent = '${NEW_SW_VERSION}|g" static/js/web_demo.js

# Actualizar web/sw.js
# Usar la misma versión que SW_VERSION
SW_CACHE_VERSION="${SW_MAJOR}.${SW_MINOR}.${SW_PATCH}"
sed -i "s|const CACHE_NAME = 'shopper-app-v[0-9.]*'|const CACHE_NAME = 'shopper-app-v${SW_CACHE_VERSION}'|g" web/sw.js

# Incrementar cache version (v3, v4, etc.)
CACHE_NUM=$(grep -o "shopper-static-v[0-9]*" web/sw.js | head -1 | grep -o "[0-9]*")
NEW_CACHE_NUM=$((CACHE_NUM + 1))
sed -i "s|shopper-static-v[0-9]*|shopper-static-v${NEW_CACHE_NUM}|g" web/sw.js
sed -i "s|shopper-dynamic-v[0-9]*|shopper-dynamic-v${NEW_CACHE_NUM}|g" web/sw.js

# Actualizar timestamp del JS en web_demo.html
sed -i "s|/static/js/web_demo.js?v=[0-9]*|/static/js/web_demo.js?v=${TIMESTAMP}|g" web/web_demo.html

echo "✅ Versión incrementada exitosamente"
echo ""
echo "📋 Nuevas versiones:"
echo "  ✅ APP_VERSION: ${APP_VERSION} → ${NEW_APP_VERSION}"
echo "  ✅ SW_VERSION: ${SW_VERSION} → ${NEW_SW_VERSION}"
echo "  ✅ BUILD_DATE: ${BUILD_DATE} → ${NEW_BUILD_DATE}"
echo "  ✅ Cache: v${CACHE_NUM} → v${NEW_CACHE_NUM}"
echo ""
echo "📝 Archivos actualizados:"
echo "  ✅ VERSION"
echo "  ✅ web/web_demo.html"
echo "  ✅ static/js/web_demo.js"
echo "  ✅ web/sw.js"
echo ""
echo "🔧 Timestamp JS actualizado: ${TIMESTAMP}"

