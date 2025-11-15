// Tipos para la aplicación Shopper
export interface ProductPhoto {
  id: string;
  imageUri: string;
  basePrice: number;
  finalPrice: number;
  category: string;
  timestamp: Date;
  polaroidUri?: string; // URI de la imagen con marco Polaroid
}

export interface PriceConfig {
  taxRate: number; // Porcentaje de impuesto (ej: 7%)
  commissionRanges: CommissionRange[];
}

export interface CommissionRange {
  minPrice: number;
  maxPrice: number;
  commissionRate: number; // Porcentaje de comisión
}

export interface AppSettings {
  priceConfig: PriceConfig;
  defaultCategory: string;
  autoSave: boolean;
  watermarkText: string;
}

export interface CameraSettings {
  quality: number;
  maxWidth: number;
  maxHeight: number;
  allowsEditing: boolean;
}

export type RootStackParamList = {
  Home: undefined;
  Camera: undefined;
  Gallery: undefined;
  Settings: undefined;
  PriceCalculator: { imageUri: string };
  ProductDetail: { product: ProductPhoto };
};







