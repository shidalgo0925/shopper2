import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  ScrollView,
  Image,
  Alert,
  FlatList,
  Dimensions
} from 'react-native';
import Icon from 'react-native-vector-icons/MaterialIcons';
import { StorageService } from '../services/StorageService';
import { ProductPhoto } from '../types';

const { width } = Dimensions.get('window');
const ITEM_SIZE = (width - 60) / 2; // 2 columns with padding

export const GalleryScreen: React.FC = () => {
  const [products, setProducts] = useState<ProductPhoto[]>([]);
  const [selectedProducts, setSelectedProducts] = useState<Set<string>>(new Set());
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    loadProducts();
  }, []);

  const loadProducts = async () => {
    try {
      setIsLoading(true);
      const allProducts = await StorageService.getProducts();
      // Sort by timestamp, newest first
      const sortedProducts = allProducts.sort((a, b) => 
        b.timestamp.getTime() - a.timestamp.getTime()
      );
      setProducts(sortedProducts);
    } catch (error) {
      console.error('Error loading products:', error);
      Alert.alert('Error', 'No se pudieron cargar los productos');
    } finally {
      setIsLoading(false);
    }
  };

  const toggleProductSelection = (productId: string) => {
    const newSelection = new Set(selectedProducts);
    if (newSelection.has(productId)) {
      newSelection.delete(productId);
    } else {
      newSelection.add(productId);
    }
    setSelectedProducts(newSelection);
  };

  const handleShare = async () => {
    if (selectedProducts.size === 0) {
      Alert.alert('Aviso', 'Selecciona al menos un producto para compartir');
      return;
    }

    // Simular compartir por WhatsApp
    Alert.alert(
      'Compartir',
      `Compartir ${selectedProducts.size} producto(s) por WhatsApp`,
      [
        { text: 'Cancelar', style: 'cancel' },
        {
          text: 'Compartir',
          onPress: () => {
            // En producción, aquí se usaría react-native-share
            console.log('Compartiendo productos:', Array.from(selectedProducts));
            Alert.alert('Éxito', 'Productos compartidos (simulado)');
            setSelectedProducts(new Set());
          }
        }
      ]
    );
  };

  const handleDelete = (productId: string) => {
    Alert.alert(
      'Eliminar Producto',
      '¿Estás seguro de que quieres eliminar este producto?',
      [
        { text: 'Cancelar', style: 'cancel' },
        {
          text: 'Eliminar',
          style: 'destructive',
          onPress: async () => {
            try {
              await StorageService.deleteProduct(productId);
              await loadProducts();
              Alert.alert('Éxito', 'Producto eliminado');
            } catch (error) {
              Alert.alert('Error', 'No se pudo eliminar el producto');
            }
          }
        }
      ]
    );
  };

  const renderProductItem = ({ item }: { item: ProductPhoto }) => {
    const isSelected = selectedProducts.has(item.id);
    
    return (
      <TouchableOpacity
        style={styles.productCard}
        onPress={() => toggleProductSelection(item.id)}
        onLongPress={() => handleDelete(item.id)}
      >
        {/* Selection Indicator */}
        {isSelected && (
          <View style={styles.selectionOverlay}>
            <Icon name="check-circle" size={30} color="#667eea" />
          </View>
        )}

        {/* Image Placeholder */}
        <View style={styles.imageContainer}>
          <Icon name="image" size={40} color="#ccc" />
        </View>

        {/* Product Info */}
        <View style={styles.productInfo}>
          <Text style={styles.productPrice}>${item.finalPrice.toFixed(2)}</Text>
          <Text style={styles.productCategory}>{item.category}</Text>
          <Text style={styles.productDate}>
            {new Date(item.timestamp).toLocaleDateString()}
          </Text>
        </View>
      </TouchableOpacity>
    );
  };

  if (isLoading) {
    return (
      <View style={styles.centerContainer}>
        <Text>Cargando productos...</Text>
      </View>
    );
  }

  if (products.length === 0) {
    return (
      <View style={styles.centerContainer}>
        <Icon name="photo-library" size={80} color="#ccc" />
        <Text style={styles.emptyText}>No hay productos guardados</Text>
        <Text style={styles.emptySubtext}>
          Toma una foto y calcula el precio para verla aquí
        </Text>
      </View>
    );
  }

  return (
    <View style={styles.container}>
      {/* Header Actions */}
      {selectedProducts.size > 0 && (
        <View style={styles.headerActions}>
          <Text style={styles.selectedText}>
            {selectedProducts.size} seleccionado(s)
          </Text>
          <TouchableOpacity
            style={styles.shareButton}
            onPress={handleShare}
          >
            <Icon name="share" size={20} color="white" />
            <Text style={styles.shareButtonText}>Compartir</Text>
          </TouchableOpacity>
        </View>
      )}

      {/* Products Grid */}
      <FlatList
        data={products}
        renderItem={renderProductItem}
        keyExtractor={(item) => item.id}
        numColumns={2}
        contentContainerStyle={styles.gridContainer}
        columnWrapperStyle={styles.row}
        refreshing={isLoading}
        onRefresh={loadProducts}
      />
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#f5f5f5',
  },
  centerContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: '#f5f5f5',
    padding: 20,
  },
  emptyText: {
    fontSize: 18,
    fontWeight: 'bold',
    color: '#666',
    marginTop: 20,
  },
  emptySubtext: {
    fontSize: 14,
    color: '#999',
    marginTop: 10,
    textAlign: 'center',
  },
  headerActions: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    padding: 15,
    backgroundColor: 'white',
    borderBottomWidth: 1,
    borderBottomColor: '#e9ecef',
  },
  selectedText: {
    fontSize: 16,
    fontWeight: 'bold',
    color: '#333',
  },
  shareButton: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#667eea',
    paddingHorizontal: 20,
    paddingVertical: 10,
    borderRadius: 20,
  },
  shareButtonText: {
    color: 'white',
    fontWeight: 'bold',
    marginLeft: 5,
  },
  gridContainer: {
    padding: 15,
  },
  row: {
    justifyContent: 'space-between',
  },
  productCard: {
    width: ITEM_SIZE,
    backgroundColor: 'white',
    borderRadius: 15,
    marginBottom: 15,
    overflow: 'hidden',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 4,
    elevation: 3,
  },
  selectionOverlay: {
    position: 'absolute',
    top: 10,
    right: 10,
    zIndex: 1,
    backgroundColor: 'rgba(255,255,255,0.9)',
    borderRadius: 20,
    padding: 5,
  },
  imageContainer: {
    width: '100%',
    height: ITEM_SIZE,
    backgroundColor: '#f8f9fa',
    justifyContent: 'center',
    alignItems: 'center',
  },
  productInfo: {
    padding: 10,
  },
  productPrice: {
    fontSize: 18,
    fontWeight: 'bold',
    color: '#667eea',
    marginBottom: 5,
  },
  productCategory: {
    fontSize: 12,
    color: '#666',
    marginBottom: 3,
  },
  productDate: {
    fontSize: 10,
    color: '#999',
  },
});

