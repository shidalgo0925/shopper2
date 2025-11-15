# 🚁 Shopper App - Calculadora de Precios Móvil

Una aplicación móvil nativa para shoppers que permite tomar fotos de productos, calcular precios automáticamente y compartir imágenes tipo Polaroid con precios visibles.

## 🎯 Características Principales

- **📷 Cámara Integrada**: Toma fotos directamente desde la app
- **🧮 Calculadora Automática**: Calcula precios finales con impuestos y comisiones
- **🖼️ Generador Polaroid**: Crea imágenes con marco blanco y precio visible
- **📱 Galería Interna**: Almacena todas las fotos procesadas
- **📤 Compartir por WhatsApp**: Envía fotos como imágenes normales del celular
- **⚙️ Configuración Personalizable**: Ajusta impuestos y comisiones por rangos

## 🚀 Instalación

### Prerrequisitos

1. **Node.js** (versión 16 o superior)
2. **React Native CLI**
3. **Android Studio** (para Android)
4. **Xcode** (para iOS - solo en macOS)

### Instalación de Dependencias

```bash
# Instalar React Native CLI globalmente
npm install -g react-native-cli

# Navegar al directorio del proyecto
cd shopper-app

# Instalar dependencias
npm install

# Para iOS (solo en macOS)
cd ios && pod install && cd ..
```

### Configuración de Permisos

#### Android
Agregar en `android/app/src/main/AndroidManifest.xml`:

```xml
<uses-permission android:name="android.permission.CAMERA" />
<uses-permission android:name="android.permission.WRITE_EXTERNAL_STORAGE" />
<uses-permission android:name="android.permission.READ_EXTERNAL_STORAGE" />
```

#### iOS
Agregar en `ios/ShopperApp/Info.plist`:

```xml
<key>NSCameraUsageDescription</key>
<string>Esta app necesita acceso a la cámara para tomar fotos de productos</string>
<key>NSPhotoLibraryUsageDescription</key>
<string>Esta app necesita acceso a la galería para guardar fotos</string>
```

## 🏃‍♂️ Ejecutar la Aplicación

### Android
```bash
# Iniciar Metro bundler
npm start

# En otra terminal, ejecutar en Android
npm run android
```

### iOS (solo en macOS)
```bash
# Iniciar Metro bundler
npm start

# En otra terminal, ejecutar en iOS
npm run ios
```

## 📱 Uso de la Aplicación

### 1. Tomar Foto
- Toca el botón "Tomar Foto" en la pantalla principal
- Apunta la cámara al producto
- Toca el botón de captura

### 2. Configurar Producto
- Ingresa el precio base del producto
- Selecciona la categoría
- Toca "Ver Desglose de Precio" para ver el cálculo detallado
- Toca "Guardar Producto" para procesar

### 3. Ver Galería
- Ve a la pestaña "Galería"
- Selecciona múltiples fotos
- Comparte por WhatsApp

### 4. Configuración
- Ajusta el porcentaje de impuesto (por defecto 7%)
- Configura comisiones por rangos de precio
- Personaliza categorías

## 🧮 Fórmula de Cálculo

```
Precio Final = Precio Base + Impuesto + Comisión

Donde:
- Impuesto = Precio Base × (Tasa de Impuesto / 100)
- Comisión = Precio Base × (Tasa de Comisión / 100)
```

### Comisiones por Defecto
- $0-50: 20%
- $51-100: 25%
- $101-200: 30%
- $201-500: 35%
- $501-1000: 40%
- $1001+: 45%

## 🛠️ Desarrollo

### Estructura del Proyecto
```
src/
├── components/     # Componentes reutilizables
├── screens/        # Pantallas de la aplicación
├── services/       # Lógica de negocio
├── types/          # Definiciones de TypeScript
├── utils/          # Utilidades
└── assets/         # Imágenes e iconos
```

### Servicios Principales
- **PriceCalculator**: Calcula precios con impuestos y comisiones
- **ImageProcessor**: Procesa imágenes y crea efectos Polaroid
- **StorageService**: Maneja el almacenamiento local de datos

## 📦 Dependencias Principales

- **React Native**: Framework principal
- **React Navigation**: Navegación entre pantallas
- **React Native Camera**: Acceso a la cámara
- **React Native Image Editor**: Procesamiento de imágenes
- **AsyncStorage**: Almacenamiento local
- **React Native Share**: Compartir por WhatsApp

## 🐛 Solución de Problemas

### Error de Permisos
- Asegúrate de que los permisos estén configurados correctamente
- En Android, verifica que la app tenga permisos en Configuración

### Error de Cámara
- Verifica que no haya otras apps usando la cámara
- Reinicia la aplicación

### Error de Almacenamiento
- Verifica que haya espacio suficiente en el dispositivo
- Limpia la caché de la aplicación

## 📄 Licencia

Este proyecto es privado y está desarrollado para uso específico.

## 🤝 Soporte

Para soporte técnico o preguntas sobre el desarrollo, contacta al equipo de desarrollo.

---

**Desarrollado con ❤️ para shoppers profesionales**







