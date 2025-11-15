import AsyncStorage from '@react-native-async-storage/async-storage';
import { ProductPhoto, AppSettings } from '../types';
import { PriceCalculator } from './PriceCalculator';

export class StorageService {
  private static readonly PRODUCTS_KEY = 'shopper_products';
  private static readonly SETTINGS_KEY = 'shopper_settings';

  /**
   * Guarda un producto en el almacenamiento local
   */
  static async saveProduct(product: ProductPhoto): Promise<void> {
    try {
      const existingProducts = await this.getProducts();
      const updatedProducts = [...existingProducts, product];
      
      await AsyncStorage.setItem(
        this.PRODUCTS_KEY, 
        JSON.stringify(updatedProducts)
      );
    } catch (error) {
      console.error('Error saving product:', error);
      throw error;
    }
  }

  /**
   * Obtiene todos los productos guardados
   */
  static async getProducts(): Promise<ProductPhoto[]> {
    try {
      const productsJson = await AsyncStorage.getItem(this.PRODUCTS_KEY);
      if (productsJson) {
        const products = JSON.parse(productsJson);
        // Convertir timestamps de string a Date
        return products.map((product: any) => ({
          ...product,
          timestamp: new Date(product.timestamp)
        }));
      }
      return [];
    } catch (error) {
      console.error('Error getting products:', error);
      return [];
    }
  }

  /**
   * Elimina un producto por ID
   */
  static async deleteProduct(productId: string): Promise<void> {
    try {
      const existingProducts = await this.getProducts();
      const updatedProducts = existingProducts.filter(p => p.id !== productId);
      
      await AsyncStorage.setItem(
        this.PRODUCTS_KEY, 
        JSON.stringify(updatedProducts)
      );
    } catch (error) {
      console.error('Error deleting product:', error);
      throw error;
    }
  }

  /**
   * Obtiene productos por categoría
   */
  static async getProductsByCategory(category: string): Promise<ProductPhoto[]> {
    try {
      const allProducts = await this.getProducts();
      return allProducts.filter(product => product.category === category);
    } catch (error) {
      console.error('Error getting products by category:', error);
      return [];
    }
  }

  /**
   * Guarda la configuración de la aplicación
   */
  static async saveSettings(settings: AppSettings): Promise<void> {
    try {
      await AsyncStorage.setItem(
        this.SETTINGS_KEY, 
        JSON.stringify(settings)
      );
    } catch (error) {
      console.error('Error saving settings:', error);
      throw error;
    }
  }

  /**
   * Obtiene la configuración de la aplicación
   */
  static async getSettings(): Promise<AppSettings> {
    try {
      const settingsJson = await AsyncStorage.getItem(this.SETTINGS_KEY);
      if (settingsJson) {
        return JSON.parse(settingsJson);
      }
      
      // Retornar configuración por defecto si no existe
      return this.getDefaultSettings();
    } catch (error) {
      console.error('Error getting settings:', error);
      return this.getDefaultSettings();
    }
  }

  /**
   * Configuración por defecto
   */
  static getDefaultSettings(): AppSettings {
    return {
      priceConfig: PriceCalculator.getDefaultConfig(),
      defaultCategory: 'General',
      autoSave: true,
      watermarkText: 'Shopper App'
    };
  }

  /**
   * Limpia todos los datos (útil para testing)
   */
  static async clearAllData(): Promise<void> {
    try {
      await AsyncStorage.multiRemove([this.PRODUCTS_KEY, this.SETTINGS_KEY]);
    } catch (error) {
      console.error('Error clearing data:', error);
      throw error;
    }
  }

  /**
   * Obtiene estadísticas de los productos
   */
  static async getProductStats(): Promise<{
    totalProducts: number;
    totalValue: number;
    categoriesCount: { [key: string]: number };
    averagePrice: number;
  }> {
    try {
      const products = await this.getProducts();
      const totalProducts = products.length;
      const totalValue = products.reduce((sum, product) => sum + product.finalPrice, 0);
      
      const categoriesCount: { [key: string]: number } = {};
      products.forEach(product => {
        categoriesCount[product.category] = (categoriesCount[product.category] || 0) + 1;
      });
      
      const averagePrice = totalProducts > 0 ? totalValue / totalProducts : 0;
      
      return {
        totalProducts,
        totalValue: Math.round(totalValue * 100) / 100,
        categoriesCount,
        averagePrice: Math.round(averagePrice * 100) / 100
      };
    } catch (error) {
      console.error('Error getting product stats:', error);
      return {
        totalProducts: 0,
        totalValue: 0,
        categoriesCount: {},
        averagePrice: 0
      };
    }
  }
}







