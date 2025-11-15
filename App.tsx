import React from 'react';
import { NavigationContainer } from '@react-navigation/native';
import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import { createStackNavigator } from '@react-navigation/stack';
import Icon from 'react-native-vector-icons/MaterialIcons';

// Screens
import { HomeScreen } from './src/screens/HomeScreen';
import { CameraScreen } from './src/screens/CameraScreen';
import { GalleryScreen } from './src/screens/GalleryScreen';
import { SettingsScreen } from './src/screens/SettingsScreen';

const Tab = createBottomTabNavigator();
const Stack = createStackNavigator();

// Stack Navigator for Camera
const CameraStack = () => (
  <Stack.Navigator>
    <Stack.Screen 
      name="CameraMain" 
      component={CameraScreen}
      options={{ headerShown: false }}
    />
  </Stack.Navigator>
);

// Main Tab Navigator
const MainTabs = () => (
  <Tab.Navigator
    screenOptions={({ route }) => ({
      tabBarIcon: ({ focused, color, size }) => {
        let iconName: string;

        if (route.name === 'Home') {
          iconName = 'home';
        } else if (route.name === 'Camera') {
          iconName = 'camera-alt';
        } else if (route.name === 'Gallery') {
          iconName = 'photo-library';
        } else if (route.name === 'Settings') {
          iconName = 'settings';
        } else {
          iconName = 'help';
        }

        return <Icon name={iconName} size={size} color={color} />;
      },
      tabBarActiveTintColor: '#667eea',
      tabBarInactiveTintColor: 'gray',
      tabBarStyle: {
        backgroundColor: 'white',
        borderTopWidth: 1,
        borderTopColor: '#e9ecef',
        paddingBottom: 5,
        paddingTop: 5,
        height: 60,
      },
      headerStyle: {
        backgroundColor: '#667eea',
      },
      headerTintColor: 'white',
      headerTitleStyle: {
        fontWeight: 'bold',
      },
    })}
  >
    <Tab.Screen 
      name="Home" 
      component={HomeScreen}
      options={{ 
        title: 'Inicio',
        headerTitle: '🚁 Shopper App'
      }}
    />
    <Tab.Screen 
      name="Camera" 
      component={CameraStack}
      options={{ 
        title: 'Cámara',
        headerShown: false
      }}
    />
    <Tab.Screen 
      name="Gallery" 
      component={GalleryScreen}
      options={{ 
        title: 'Galería',
        headerTitle: '📸 Galería de Productos'
      }}
    />
    <Tab.Screen 
      name="Settings" 
      component={SettingsScreen}
      options={{ 
        title: 'Configuración',
        headerTitle: '⚙️ Configuración'
      }}
    />
  </Tab.Navigator>
);

const App: React.FC = () => {
  return (
    <NavigationContainer>
      <MainTabs />
    </NavigationContainer>
  );
};

export default App;







