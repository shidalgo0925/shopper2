#!/bin/bash

echo "🚁 Instalando Shopper App..."
echo "=================================="

# Verificar si Node.js está instalado
if ! command -v node &> /dev/null; then
    echo "❌ Node.js no está instalado. Por favor instala Node.js 16 o superior."
    exit 1
fi

# Verificar versión de Node.js
NODE_VERSION=$(node -v | cut -d'v' -f2 | cut -d'.' -f1)
if [ "$NODE_VERSION" -lt 16 ]; then
    echo "❌ Node.js versión $NODE_VERSION detectada. Se requiere versión 16 o superior."
    exit 1
fi

echo "✅ Node.js $(node -v) detectado"

# Verificar si npm está instalado
if ! command -v npm &> /dev/null; then
    echo "❌ npm no está instalado."
    exit 1
fi

echo "✅ npm $(npm -v) detectado"

# Instalar React Native CLI si no está instalado
if ! command -v react-native &> /dev/null; then
    echo "📦 Instalando React Native CLI..."
    npm install -g react-native-cli
    if [ $? -eq 0 ]; then
        echo "✅ React Native CLI instalado"
    else
        echo "❌ Error instalando React Native CLI"
        exit 1
    fi
else
    echo "✅ React Native CLI ya está instalado"
fi

# Instalar dependencias del proyecto
echo "📦 Instalando dependencias del proyecto..."
npm install

if [ $? -eq 0 ]; then
    echo "✅ Dependencias instaladas correctamente"
else
    echo "❌ Error instalando dependencias"
    exit 1
fi

# Crear directorios necesarios
echo "📁 Creando directorios necesarios..."
mkdir -p android/app/src/main/assets
mkdir -p ios/ShopperApp/Images.xcassets

echo "✅ Directorios creados"

# Verificar si Android SDK está disponible
if [ -d "$ANDROID_HOME" ] || [ -d "$ANDROID_SDK_ROOT" ]; then
    echo "✅ Android SDK detectado"
else
    echo "⚠️  Android SDK no detectado. Necesitarás Android Studio para ejecutar en Android."
fi

# Verificar si Xcode está disponible (solo en macOS)
if [[ "$OSTYPE" == "darwin"* ]]; then
    if command -v xcodebuild &> /dev/null; then
        echo "✅ Xcode detectado"
    else
        echo "⚠️  Xcode no detectado. Necesitarás Xcode para ejecutar en iOS."
    fi
fi

echo ""
echo "🎉 ¡Instalación completada!"
echo ""
echo "📱 Para ejecutar la aplicación:"
echo "   Android: npm run android"
echo "   iOS:     npm run ios"
echo ""
echo "📚 Lee el README.md para más información sobre configuración y uso."
echo ""
echo "🚁 ¡Shopper App está listo para usar!"







