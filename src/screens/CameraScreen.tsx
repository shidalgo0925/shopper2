import React, { useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  Alert,
  TextInput,
  Modal,
  ScrollView
} from 'react-native';
import Icon from 'react-native-vector-icons/MaterialIcons';
import { useNavigation } from '@react-navigation/native';
import { PriceCalculator } from '../services/PriceCalculator';
import { StorageService } from '../services/StorageService';
import { ProductPhoto } from '../types';

export const CameraScreen: React.FC = () => {
  const navigation = useNavigation();
  const [isCalculating, setIsCalculating] = useState(false);
  const [showCalculator, setShowCalculator] = useState(false);
  const [basePrice, setBasePrice] = useState('');
  const [category, setCategory] = useState('General');
  const [priceCalculator] = useState(new PriceCalculator(PriceCalculator.getDefaultConfig()));

  const categories = [
    'General',
    'Electrónicos',
    'Calzado',
    'Ropa',
    'Accesorios',
    'Hogar',
    'Deportes',
    'Belleza',
    'Otros'
  ];

  const simulateTakePicture = () => {
    // Simular tomar una foto
    setShowCalculator(true);
  };

  const processProduct = async () => {
    if (!basePrice) {
      Alert.alert('Error', 'Por favor ingresa el precio base');
      return;
    }

    const price = parseFloat(basePrice);
    if (isNaN(price) || price <= 0) {
      Alert.alert('Error', 'Por favor ingresa un precio válido');
      return;
    }

    setIsCalculating(true);

    try {
      // Calcular precio final
      const finalPrice = priceCalculator.calculateFinalPrice(price);
      
      // Simular procesamiento de imagen
      const product: ProductPhoto = {
        id: Date.now().toString() + Math.random().toString(36).slice(2, 11),
        imageUri: 'simulated_image_uri',
        basePrice: price,
        finalPrice: finalPrice,
        category: category,
        timestamp: new Date(),
        polaroidUri: 'simulated_polaroid_uri'
      };

      // Guardar producto
      await StorageService.saveProduct(product);

      Alert.alert(
        '¡Producto Guardado!',
        `Precio final: $${finalPrice.toFixed(2)}`,
        [
          {
            text: 'Tomar Otra Foto',
            onPress: () => {
              setBasePrice('');
              setShowCalculator(false);
            }
          },
          {
            text: 'Ver Galería',
            onPress: () => {
              navigation.navigate('Gallery' as never);
            }
          }
        ]
      );

    } catch (error) {
      console.error('Error processing product:', error);
      Alert.alert('Error', 'No se pudo procesar el producto');
    } finally {
      setIsCalculating(false);
    }
  };

  const showPriceBreakdown = () => {
    if (!basePrice) return;

    const price = parseFloat(basePrice);
    if (isNaN(price) || price <= 0) return;

    const breakdown = priceCalculator.getPriceBreakdown(price);
    
    Alert.alert(
      'Desglose de Precio',
      `Precio Base: $${breakdown.basePrice.toFixed(2)}\n` +
      `Impuesto (${breakdown.taxRate}%): $${breakdown.taxAmount.toFixed(2)}\n` +
      `Comisión (${breakdown.commissionRate}%): $${breakdown.commissionAmount.toFixed(2)}\n` +
      `\nPRECIO FINAL: $${breakdown.finalPrice.toFixed(2)}`,
      [{ text: 'OK' }]
    );
  };

  return (
    <View style={styles.container}>
      {/* Simulated Camera View */}
      <View style={styles.cameraSimulation}>
        <View style={styles.cameraOverlay}>
          {/* Header */}
          <View style={styles.header}>
            <TouchableOpacity
              style={styles.backButton}
              onPress={() => navigation.goBack()}
            >
              <Icon name="arrow-back" size={24} color="white" />
            </TouchableOpacity>
            <Text style={styles.headerTitle}>Tomar Foto</Text>
            <View style={styles.placeholder} />
          </View>

          {/* Camera Preview Simulation */}
          <View style={styles.cameraPreview}>
            <Icon name="camera-alt" size={80} color="rgba(255,255,255,0.7)" />
            <Text style={styles.previewText}>Vista Previa de la Cámara</Text>
            <Text style={styles.previewSubtext}>Simulación - En producción se mostraría la cámara real</Text>
          </View>

          {/* Camera Controls */}
          <View style={styles.controls}>
            <TouchableOpacity
              style={styles.captureButton}
              onPress={simulateTakePicture}
            >
              <Icon name="camera-alt" size={40} color="white" />
            </TouchableOpacity>
          </View>
        </View>
      </View>

      {/* Price Calculator Modal */}
      <Modal
        visible={showCalculator}
        animationType="slide"
        transparent={true}
      >
        <View style={styles.modalOverlay}>
          <View style={styles.modalContent}>
            <ScrollView>
              <Text style={styles.modalTitle}>Configurar Producto</Text>
              
              {/* Image Preview */}
              <View style={styles.imagePreview}>
                <Text style={styles.previewLabel}>Vista Previa:</Text>
                <Text style={styles.previewText}>Imagen capturada ✓</Text>
              </View>

              {/* Price Input */}
              <View style={styles.inputGroup}>
                <Text style={styles.inputLabel}>Precio Base (USD):</Text>
                <TextInput
                  style={styles.priceInput}
                  value={basePrice}
                  onChangeText={setBasePrice}
                  placeholder="0.00"
                  keyboardType="numeric"
                  autoFocus={true}
                />
              </View>

              {/* Category Selection */}
              <View style={styles.inputGroup}>
                <Text style={styles.inputLabel}>Categoría:</Text>
                <ScrollView horizontal showsHorizontalScrollIndicator={false}>
                  <View style={styles.categoryContainer}>
                    {categories.map((cat) => (
                      <TouchableOpacity
                        key={cat}
                        style={[
                          styles.categoryButton,
                          category === cat && styles.categoryButtonSelected
                        ]}
                        onPress={() => setCategory(cat)}
                      >
                        <Text
                          style={[
                            styles.categoryButtonText,
                            category === cat && styles.categoryButtonTextSelected
                          ]}
                        >
                          {cat}
                        </Text>
                      </TouchableOpacity>
                    ))}
                  </View>
                </ScrollView>
              </View>

              {/* Price Breakdown Button */}
              {basePrice && (
                <TouchableOpacity
                  style={styles.breakdownButton}
                  onPress={showPriceBreakdown}
                >
                  <Icon name="info" size={20} color="#667eea" />
                  <Text style={styles.breakdownButtonText}>Ver Desglose de Precio</Text>
                </TouchableOpacity>
              )}

              {/* Action Buttons */}
              <View style={styles.modalActions}>
                <TouchableOpacity
                  style={styles.cancelButton}
                  onPress={() => {
                    setShowCalculator(false);
                    setBasePrice('');
                  }}
                >
                  <Text style={styles.cancelButtonText}>Cancelar</Text>
                </TouchableOpacity>

                <TouchableOpacity
                  style={[styles.saveButton, isCalculating && styles.saveButtonDisabled]}
                  onPress={processProduct}
                  disabled={isCalculating}
                >
                  {isCalculating ? (
                    <Text style={styles.saveButtonText}>Procesando...</Text>
                  ) : (
                    <Text style={styles.saveButtonText}>Guardar Producto</Text>
                  )}
                </TouchableOpacity>
              </View>
            </ScrollView>
          </View>
        </View>
      </Modal>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  cameraSimulation: {
    flex: 1,
    backgroundColor: '#000',
  },
  cameraOverlay: {
    flex: 1,
    backgroundColor: 'transparent',
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    padding: 20,
    paddingTop: 50,
  },
  backButton: {
    padding: 10,
  },
  headerTitle: {
    color: 'white',
    fontSize: 18,
    fontWeight: 'bold',
  },
  placeholder: {
    width: 44,
  },
  cameraPreview: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: 'rgba(0,0,0,0.3)',
  },
  previewText: {
    color: 'white',
    fontSize: 18,
    marginTop: 20,
    textAlign: 'center',
  },
  previewSubtext: {
    color: 'rgba(255,255,255,0.7)',
    fontSize: 14,
    marginTop: 10,
    textAlign: 'center',
  },
  controls: {
    justifyContent: 'center',
    alignItems: 'center',
    paddingBottom: 50,
  },
  captureButton: {
    width: 80,
    height: 80,
    borderRadius: 40,
    backgroundColor: 'rgba(255,255,255,0.3)',
    justifyContent: 'center',
    alignItems: 'center',
    borderWidth: 3,
    borderColor: 'white',
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.5)',
    justifyContent: 'center',
    alignItems: 'center',
  },
  modalContent: {
    backgroundColor: 'white',
    borderRadius: 20,
    padding: 20,
    width: '90%',
    maxHeight: '80%',
  },
  modalTitle: {
    fontSize: 20,
    fontWeight: 'bold',
    textAlign: 'center',
    marginBottom: 20,
    color: '#333',
  },
  imagePreview: {
    backgroundColor: '#f8f9fa',
    padding: 15,
    borderRadius: 10,
    marginBottom: 20,
    alignItems: 'center',
  },
  previewLabel: {
    fontSize: 14,
    color: '#666',
    marginBottom: 5,
  },
  inputGroup: {
    marginBottom: 20,
  },
  inputLabel: {
    fontSize: 16,
    fontWeight: 'bold',
    color: '#333',
    marginBottom: 10,
  },
  priceInput: {
    borderWidth: 2,
    borderColor: '#e9ecef',
    borderRadius: 10,
    padding: 15,
    fontSize: 18,
    textAlign: 'center',
  },
  categoryContainer: {
    flexDirection: 'row',
  },
  categoryButton: {
    paddingHorizontal: 15,
    paddingVertical: 8,
    borderRadius: 20,
    borderWidth: 2,
    borderColor: '#e9ecef',
    backgroundColor: 'white',
    marginRight: 10,
  },
  categoryButtonSelected: {
    backgroundColor: '#667eea',
    borderColor: '#667eea',
  },
  categoryButtonText: {
    fontSize: 14,
    color: '#666',
  },
  categoryButtonTextSelected: {
    color: 'white',
    fontWeight: 'bold',
  },
  breakdownButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 15,
    backgroundColor: '#f8f9fa',
    borderRadius: 10,
    marginBottom: 20,
  },
  breakdownButtonText: {
    color: '#667eea',
    fontSize: 14,
    fontWeight: 'bold',
    marginLeft: 8,
  },
  modalActions: {
    flexDirection: 'row',
  },
  cancelButton: {
    flex: 1,
    padding: 15,
    borderRadius: 10,
    borderWidth: 2,
    borderColor: '#e9ecef',
    alignItems: 'center',
    marginRight: 7.5,
  },
  cancelButtonText: {
    color: '#666',
    fontSize: 16,
    fontWeight: 'bold',
  },
  saveButton: {
    flex: 1,
    padding: 15,
    borderRadius: 10,
    backgroundColor: '#667eea',
    alignItems: 'center',
    marginLeft: 7.5,
  },
  saveButtonDisabled: {
    backgroundColor: '#ccc',
  },
  saveButtonText: {
    color: 'white',
    fontSize: 16,
    fontWeight: 'bold',
  },
});