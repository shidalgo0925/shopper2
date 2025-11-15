import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  ScrollView,
  Alert,
  Dimensions
} from 'react-native';
import Icon from 'react-native-vector-icons/MaterialIcons';
import { useNavigation } from '@react-navigation/native';
import { StorageService } from '../services/StorageService';

const { width } = Dimensions.get('window');

export const HomeScreen: React.FC = () => {
  const navigation = useNavigation();
  const [stats, setStats] = useState({
    totalProducts: 0,
    totalValue: 0,
    categoriesCount: {} as { [key: string]: number },
    averagePrice: 0
  });

  useEffect(() => {
    loadStats();
  }, []);

  const loadStats = async () => {
    try {
      const productStats = await StorageService.getProductStats();
      setStats(productStats);
    } catch (error) {
      console.error('Error loading stats:', error);
    }
  };

  const handleTakePhoto = () => {
    navigation.navigate('Camera' as never);
  };

  const handleViewGallery = () => {
    navigation.navigate('Gallery' as never);
  };

  const handleSettings = () => {
    navigation.navigate('Settings' as never);
  };

  const handleClearData = () => {
    Alert.alert(
      'Limpiar Datos',
      '¿Estás seguro de que quieres eliminar todos los productos?',
      [
        { text: 'Cancelar', style: 'cancel' },
        {
          text: 'Eliminar',
          style: 'destructive',
          onPress: async () => {
            try {
              await StorageService.clearAllData();
              await loadStats();
              Alert.alert('Éxito', 'Datos eliminados correctamente');
            } catch (error) {
              Alert.alert('Error', 'No se pudieron eliminar los datos');
            }
          }
        }
      ]
    );
  };

  return (
    <ScrollView style={styles.container}>
      {/* Header */}
      <View style={styles.header}>
        <Text style={styles.title}>🚁 Shopper App</Text>
        <Text style={styles.subtitle}>Calculadora de Precios</Text>
      </View>

      {/* Stats Cards */}
      <View style={styles.statsContainer}>
        <View style={styles.statCard}>
          <Icon name="photo-camera" size={30} color="#667eea" />
          <Text style={styles.statNumber}>{stats.totalProducts}</Text>
          <Text style={styles.statLabel}>Productos</Text>
        </View>
        
        <View style={styles.statCard}>
          <Icon name="attach-money" size={30} color="#28a745" />
          <Text style={styles.statNumber}>${stats.totalValue.toFixed(2)}</Text>
          <Text style={styles.statLabel}>Valor Total</Text>
        </View>
      </View>

      {/* Quick Actions */}
      <View style={styles.actionsContainer}>
        <TouchableOpacity style={styles.primaryButton} onPress={handleTakePhoto}>
          <Icon name="camera-alt" size={30} color="white" />
          <Text style={styles.primaryButtonText}>Tomar Foto</Text>
        </TouchableOpacity>

        <View style={styles.secondaryButtons}>
          <TouchableOpacity style={styles.secondaryButton} onPress={handleViewGallery}>
            <Icon name="photo-library" size={24} color="#667eea" />
            <Text style={styles.secondaryButtonText}>Galería</Text>
          </TouchableOpacity>

          <TouchableOpacity style={styles.secondaryButton} onPress={handleSettings}>
            <Icon name="settings" size={24} color="#667eea" />
            <Text style={styles.secondaryButtonText}>Configuración</Text>
          </TouchableOpacity>
        </View>
      </View>

      {/* Categories */}
      {Object.keys(stats.categoriesCount).length > 0 && (
        <View style={styles.categoriesContainer}>
          <Text style={styles.sectionTitle}>Categorías</Text>
          <View style={styles.categoriesList}>
            {Object.entries(stats.categoriesCount).map(([category, count]) => (
              <View key={category} style={styles.categoryItem}>
                <Text style={styles.categoryName}>{category}</Text>
                <Text style={styles.categoryCount}>{count} productos</Text>
              </View>
            ))}
          </View>
        </View>
      )}

      {/* Debug Actions */}
      <View style={styles.debugContainer}>
        <TouchableOpacity style={styles.debugButton} onPress={handleClearData}>
          <Icon name="delete" size={20} color="#dc3545" />
          <Text style={styles.debugButtonText}>Limpiar Datos</Text>
        </TouchableOpacity>
      </View>
    </ScrollView>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#f5f5f5',
  },
  header: {
    backgroundColor: '#667eea',
    padding: 30,
    alignItems: 'center',
  },
  title: {
    fontSize: 28,
    fontWeight: 'bold',
    color: 'white',
    marginBottom: 5,
  },
  subtitle: {
    fontSize: 16,
    color: 'rgba(255,255,255,0.8)',
  },
  statsContainer: {
    flexDirection: 'row',
    padding: 20,
  },
  statCard: {
    flex: 1,
    backgroundColor: 'white',
    padding: 20,
    borderRadius: 15,
    alignItems: 'center',
    marginHorizontal: 7.5,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 4,
    elevation: 3,
  },
  statNumber: {
    fontSize: 24,
    fontWeight: 'bold',
    color: '#333',
    marginTop: 10,
  },
  statLabel: {
    fontSize: 12,
    color: '#666',
    marginTop: 5,
  },
  actionsContainer: {
    padding: 20,
  },
  primaryButton: {
    backgroundColor: '#667eea',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 20,
    borderRadius: 15,
    marginBottom: 15,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 4,
    elevation: 3,
  },
  primaryButtonText: {
    color: 'white',
    fontSize: 18,
    fontWeight: 'bold',
    marginLeft: 10,
  },
  secondaryButtons: {
    flexDirection: 'row',
  },
  secondaryButton: {
    flex: 1,
    backgroundColor: 'white',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 15,
    borderRadius: 15,
    borderWidth: 2,
    borderColor: '#e9ecef',
    marginHorizontal: 7.5,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 4,
    elevation: 3,
  },
  secondaryButtonText: {
    color: '#667eea',
    fontSize: 14,
    fontWeight: 'bold',
    marginLeft: 8,
  },
  categoriesContainer: {
    padding: 20,
  },
  sectionTitle: {
    fontSize: 18,
    fontWeight: 'bold',
    color: '#333',
    marginBottom: 15,
  },
  categoriesList: {
  },
  categoryItem: {
    backgroundColor: 'white',
    padding: 15,
    borderRadius: 10,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 10,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.1,
    shadowRadius: 2,
    elevation: 2,
  },
  categoryName: {
    fontSize: 16,
    fontWeight: 'bold',
    color: '#333',
  },
  categoryCount: {
    fontSize: 14,
    color: '#666',
  },
  debugContainer: {
    padding: 20,
    alignItems: 'center',
  },
  debugButton: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 10,
  },
  debugButtonText: {
    color: '#dc3545',
    fontSize: 14,
    marginLeft: 5,
  },
});







