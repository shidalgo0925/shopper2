import { PriceConfig, CommissionRange } from '../types';

export class PriceCalculator {
  private config: PriceConfig;

  constructor(config: PriceConfig) {
    this.config = config;
  }

  /**
   * Calcula el precio final basado en el precio base
   * Fórmula: Precio Base + Impuesto + Comisión
   */
  calculateFinalPrice(basePrice: number): number {
    // Calcular impuesto
    const taxAmount = basePrice * (this.config.taxRate / 100);
    
    // Calcular comisión basada en el rango de precio
    const commissionRate = this.getCommissionRate(basePrice);
    const commissionAmount = basePrice * (commissionRate / 100);
    
    // Precio final
    const finalPrice = basePrice + taxAmount + commissionAmount;
    
    return Math.round(finalPrice * 100) / 100; // Redondear a 2 decimales
  }

  /**
   * Obtiene la tasa de comisión basada en el rango de precio
   */
  private getCommissionRate(price: number): number {
    for (const range of this.config.commissionRanges) {
      if (price >= range.minPrice && price <= range.maxPrice) {
        return range.commissionRate;
      }
    }
    
    // Si no encuentra rango, usar el último (más alto)
    const lastRange = this.config.commissionRanges[this.config.commissionRanges.length - 1];
    return lastRange ? lastRange.commissionRate : 0;
  }

  /**
   * Obtiene el desglose detallado del cálculo
   */
  getPriceBreakdown(basePrice: number) {
    const taxAmount = basePrice * (this.config.taxRate / 100);
    const commissionRate = this.getCommissionRate(basePrice);
    const commissionAmount = basePrice * (commissionRate / 100);
    const finalPrice = basePrice + taxAmount + commissionAmount;

    return {
      basePrice,
      taxRate: this.config.taxRate,
      taxAmount: Math.round(taxAmount * 100) / 100,
      commissionRate,
      commissionAmount: Math.round(commissionAmount * 100) / 100,
      finalPrice: Math.round(finalPrice * 100) / 100
    };
  }

  /**
   * Actualiza la configuración de precios
   */
  updateConfig(newConfig: PriceConfig) {
    this.config = newConfig;
  }

  /**
   * Configuración por defecto
   */
  static getDefaultConfig(): PriceConfig {
    return {
      taxRate: 7, // 7% de impuesto
      commissionRanges: [
        { minPrice: 0, maxPrice: 50, commissionRate: 20 },      // 20% para productos de $0-50
        { minPrice: 51, maxPrice: 100, commissionRate: 25 },    // 25% para productos de $51-100
        { minPrice: 101, maxPrice: 200, commissionRate: 30 },   // 30% para productos de $101-200
        { minPrice: 201, maxPrice: 500, commissionRate: 35 },   // 35% para productos de $201-500
        { minPrice: 501, maxPrice: 1000, commissionRate: 40 },  // 40% para productos de $501-1000
        { minPrice: 1001, maxPrice: 999999, commissionRate: 45 } // 45% para productos de $1001+
      ]
    };
  }
}







