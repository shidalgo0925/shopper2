import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  ScrollView,
  TextInput,
  Alert,
  Switch
} from 'react-native';
import Icon from 'react-native-vector-icons/MaterialIcons';
import { StorageService } from '../services/StorageService';
import { PriceCalculator } from '../services/PriceCalculator';
import { AppSettings, PriceConfig, CommissionRange } from '../types';

export const SettingsScreen: React.FC = () => {
  const [settings, setSettings] = useState<AppSettings>(StorageService.getDefaultSettings());
  const [taxRate, setTaxRate] = useState('7');
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    loadSettings();
  }, []);

  const loadSettings = async () => {
    try {
      setIsLoading(true);
      const loadedSettings = await StorageService.getSettings();
      setSettings(loadedSettings);
      setTaxRate(loadedSettings.priceConfig.taxRate.toString());
    } catch (error) {
      console.error('Error loading settings:', error);
    } finally {
      setIsLoading(false);
    }
  };

  const handleSaveSettings = async () => {
    try {
      const newTaxRate = parseFloat(taxRate);
      if (isNaN(newTaxRate) || newTaxRate < 0 || newTaxRate > 100) {
        Alert.alert('Error', 'La tasa de impuesto debe ser un número entre 0 y 100');
        return;
      }

      const updatedConfig: PriceConfig = {
        ...settings.priceConfig,
        taxRate: newTaxRate,
      };

      const updatedSettings: AppSettings = {
        ...settings,
        priceConfig: updatedConfig,
      };

      await StorageService.saveSettings(updatedSettings);
      setSettings(updatedSettings);
      Alert.alert('Éxito', 'Configuración guardada correctamente');
    } catch (error) {
      console.error('Error saving settings:', error);
      Alert.alert('Error', 'No se pudo guardar la configuración');
    }
  };

  const handleResetToDefaults = () => {
    Alert.alert(
      'Restaurar Valores por Defecto',
      '¿Estás seguro de que quieres restaurar la configuración por defecto?',
      [
        { text: 'Cancelar', style: 'cancel' },
        {
          text: 'Restaurar',
          style: 'destructive',
          onPress: async () => {
            try {
              const defaultSettings = StorageService.getDefaultSettings();
              await StorageService.saveSettings(defaultSettings);
              setSettings(defaultSettings);
              setTaxRate(defaultSettings.priceConfig.taxRate.toString());
              Alert.alert('Éxito', 'Configuración restaurada');
            } catch (error) {
              Alert.alert('Error', 'No se pudo restaurar la configuración');
            }
          }
        }
      ]
    );
  };

  const handleClearAllData = () => {
    Alert.alert(
      'Eliminar Todos los Datos',
      '¿Estás seguro? Esta acción no se puede deshacer.',
      [
        { text: 'Cancelar', style: 'cancel' },
        {
          text: 'Eliminar',
          style: 'destructive',
          onPress: async () => {
            try {
              await StorageService.clearAllData();
              Alert.alert('Éxito', 'Todos los datos han sido eliminados');
            } catch (error) {
              Alert.alert('Error', 'No se pudieron eliminar los datos');
            }
          }
        }
      ]
    );
  };

  if (isLoading) {
    return (
      <View style={styles.centerContainer}>
        <Text>Cargando configuración...</Text>
      </View>
    );
  }

  return (
    <ScrollView style={styles.container}>
      {/* Tax Rate Section */}
      <View style={styles.section}>
        <Text style={styles.sectionTitle}>Impuestos</Text>
        <View style={styles.inputGroup}>
          <Text style={styles.inputLabel}>Tasa de Impuesto (%):</Text>
          <TextInput
            style={styles.input}
            value={taxRate}
            onChangeText={setTaxRate}
            keyboardType="numeric"
            placeholder="7"
          />
          <Text style={styles.inputHint}>
            Porcentaje de impuesto aplicado al precio base
          </Text>
        </View>
      </View>

      {/* Commission Ranges Section */}
      <View style={styles.section}>
        <Text style={styles.sectionTitle}>Comisiones por Rango</Text>
        <Text style={styles.sectionDescription}>
          Las comisiones se calculan automáticamente según el precio base del producto
        </Text>
        
        {settings.priceConfig.commissionRanges.map((range, index) => (
          <View key={index} style={styles.rangeCard}>
            <View style={styles.rangeHeader}>
              <Icon name="attach-money" size={20} color="#667eea" />
              <Text style={styles.rangeLabel}>
                ${range.minPrice} - ${range.maxPrice === 999999 ? '∞' : `$${range.maxPrice}`}
              </Text>
            </View>
            <Text style={styles.rangeValue}>{range.commissionRate}%</Text>
          </View>
        ))}
      </View>

      {/* App Settings Section */}
      <View style={styles.section}>
        <Text style={styles.sectionTitle}>Configuración de la App</Text>
        
        <View style={styles.settingRow}>
          <View style={styles.settingInfo}>
            <Text style={styles.settingLabel}>Categoría por Defecto</Text>
            <Text style={styles.settingDescription}>
              {settings.defaultCategory}
            </Text>
          </View>
        </View>

        <View style={styles.settingRow}>
          <View style={styles.settingInfo}>
            <Text style={styles.settingLabel}>Guardado Automático</Text>
            <Text style={styles.settingDescription}>
              Los productos se guardan automáticamente después de procesarlos
            </Text>
          </View>
          <Switch
            value={settings.autoSave}
            disabled={true}
            trackColor={{ false: '#ccc', true: '#667eea' }}
          />
        </View>

        <View style={styles.settingRow}>
          <View style={styles.settingInfo}>
            <Text style={styles.settingLabel}>Texto de Marca de Agua</Text>
            <Text style={styles.settingDescription}>
              {settings.watermarkText}
            </Text>
          </View>
        </View>
      </View>

      {/* Actions Section */}
      <View style={styles.section}>
        <TouchableOpacity
          style={styles.saveButton}
          onPress={handleSaveSettings}
        >
          <Icon name="save" size={20} color="white" />
          <Text style={styles.saveButtonText}>Guardar Configuración</Text>
        </TouchableOpacity>

        <TouchableOpacity
          style={styles.secondaryButton}
          onPress={handleResetToDefaults}
        >
          <Icon name="restore" size={20} color="#667eea" />
          <Text style={styles.secondaryButtonText}>Restaurar Valores por Defecto</Text>
        </TouchableOpacity>

        <TouchableOpacity
          style={styles.dangerButton}
          onPress={handleClearAllData}
        >
          <Icon name="delete" size={20} color="#dc3545" />
          <Text style={styles.dangerButtonText}>Eliminar Todos los Datos</Text>
        </TouchableOpacity>
      </View>

      {/* App Info */}
      <View style={styles.footer}>
        <Text style={styles.footerText}>Shopper App v1.0.0</Text>
        <Text style={styles.footerText}>Desarrollado para shoppers profesionales</Text>
      </View>
    </ScrollView>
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
  },
  section: {
    backgroundColor: 'white',
    margin: 15,
    padding: 20,
    borderRadius: 15,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 4,
    elevation: 3,
  },
  sectionTitle: {
    fontSize: 20,
    fontWeight: 'bold',
    color: '#333',
    marginBottom: 15,
  },
  sectionDescription: {
    fontSize: 14,
    color: '#666',
    marginBottom: 15,
  },
  inputGroup: {
    marginBottom: 15,
  },
  inputLabel: {
    fontSize: 16,
    fontWeight: 'bold',
    color: '#333',
    marginBottom: 10,
  },
  input: {
    borderWidth: 2,
    borderColor: '#e9ecef',
    borderRadius: 10,
    padding: 15,
    fontSize: 16,
    backgroundColor: '#f8f9fa',
  },
  inputHint: {
    fontSize: 12,
    color: '#999',
    marginTop: 5,
  },
  rangeCard: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    padding: 15,
    backgroundColor: '#f8f9fa',
    borderRadius: 10,
    marginBottom: 10,
  },
  rangeHeader: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  rangeLabel: {
    fontSize: 16,
    fontWeight: 'bold',
    color: '#333',
    marginLeft: 10,
  },
  rangeValue: {
    fontSize: 18,
    fontWeight: 'bold',
    color: '#667eea',
  },
  settingRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 15,
    borderBottomWidth: 1,
    borderBottomColor: '#e9ecef',
  },
  settingInfo: {
    flex: 1,
    marginRight: 15,
  },
  settingLabel: {
    fontSize: 16,
    fontWeight: 'bold',
    color: '#333',
    marginBottom: 5,
  },
  settingDescription: {
    fontSize: 14,
    color: '#666',
  },
  saveButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#667eea',
    padding: 15,
    borderRadius: 10,
    marginBottom: 15,
  },
  saveButtonText: {
    color: 'white',
    fontSize: 16,
    fontWeight: 'bold',
    marginLeft: 10,
  },
  secondaryButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'white',
    padding: 15,
    borderRadius: 10,
    borderWidth: 2,
    borderColor: '#667eea',
    marginBottom: 15,
  },
  secondaryButtonText: {
    color: '#667eea',
    fontSize: 16,
    fontWeight: 'bold',
    marginLeft: 10,
  },
  dangerButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'white',
    padding: 15,
    borderRadius: 10,
    borderWidth: 2,
    borderColor: '#dc3545',
    marginBottom: 15,
  },
  dangerButtonText: {
    color: '#dc3545',
    fontSize: 16,
    fontWeight: 'bold',
    marginLeft: 10,
  },
  footer: {
    padding: 20,
    alignItems: 'center',
  },
  footerText: {
    fontSize: 12,
    color: '#999',
    marginBottom: 5,
  },
});

