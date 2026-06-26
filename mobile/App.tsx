import './global.css';
import './src/lib/nativewind-interop';

import React, { useEffect, useState } from 'react';
import { ActivityIndicator, Text, View } from 'react-native';
import { NavigationContainer, DefaultTheme } from '@react-navigation/native';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { StatusBar } from 'expo-status-bar';

import { loadSession } from './src/auth';
import { initNotifications } from './src/notifications';
import type { RootStackParamList, TabParamList } from './src/navigation';
import ChatScreen from './src/screens/ChatScreen';
import LoginScreen from './src/screens/LoginScreen';
import MatchesScreen from './src/screens/MatchesScreen';
import SwipeScreen from './src/screens/SwipeScreen';

/**
 * React Navigation tema/başlık nesneleri JS renk değeri ister (className
 * geçilemez). Bu yüzden palet, tailwind.config.js'teki tasarım belirteçleriyle
 * AYNI hex değerleriyle burada inlenir.
 */
const nav = {
  bg: '#0b0f19',
  bgElevated: '#141a28',
  cardBorder: '#28324a',
  text: '#f5f7fb',
  textFaint: '#6b7793',
  brand: '#ff4d67',
};

const Stack = createNativeStackNavigator<RootStackParamList>();
const Tab = createBottomTabNavigator<TabParamList>();

const navTheme = {
  ...DefaultTheme,
  dark: true,
  colors: {
    ...DefaultTheme.colors,
    background: nav.bg,
    card: nav.bgElevated,
    text: nav.text,
    border: nav.cardBorder,
    primary: nav.brand,
    notification: nav.brand,
  },
};

function TabIcon({ icon, focused }: { icon: string; focused: boolean }) {
  return (
    <Text style={{ fontSize: 22, opacity: focused ? 1 : 0.45 }}>{icon}</Text>
  );
}

function Tabs() {
  return (
    <Tab.Navigator
      screenOptions={{
        headerShown: false,
        tabBarStyle: {
          backgroundColor: nav.bgElevated,
          borderTopColor: nav.cardBorder,
        },
        tabBarActiveTintColor: nav.brand,
        tabBarInactiveTintColor: nav.textFaint,
      }}>
      <Tab.Screen
        name="Swipe"
        component={SwipeScreen}
        options={{
          tabBarLabel: 'Keşfet',
          tabBarIcon: ({ focused }) => <TabIcon icon="🔥" focused={focused} />,
        }}
      />
      <Tab.Screen
        name="Matches"
        component={MatchesScreen}
        options={{
          tabBarLabel: 'Eşleşmeler',
          tabBarIcon: ({ focused }) => <TabIcon icon="💬" focused={focused} />,
        }}
      />
    </Tab.Navigator>
  );
}

export default function App() {
  const [ready, setReady] = useState(false);
  const [hasSession, setHasSession] = useState(false);

  useEffect(() => {
    void initNotifications();
    void (async () => {
      const session = await loadSession();
      setHasSession(!!session);
      setReady(true);
    })();
  }, []);

  if (!ready) {
    return (
      <View className="flex-1 items-center justify-center bg-bg">
        <StatusBar style="light" />
        <ActivityIndicator color={nav.brand} size="large" />
      </View>
    );
  }

  return (
    <SafeAreaProvider>
      <StatusBar style="light" />
      <NavigationContainer theme={navTheme}>
        <Stack.Navigator
          initialRouteName={hasSession ? 'Tabs' : 'Login'}
          screenOptions={{
            headerStyle: { backgroundColor: nav.bgElevated },
            headerTintColor: nav.text,
            headerTitleStyle: { fontWeight: '800' },
            contentStyle: { backgroundColor: nav.bg },
          }}>
          <Stack.Screen
            name="Login"
            component={LoginScreen}
            options={{ headerShown: false }}
          />
          <Stack.Screen
            name="Tabs"
            component={Tabs}
            options={{ headerShown: false }}
          />
          <Stack.Screen
            name="Chat"
            component={ChatScreen}
            options={({ route }) => ({
              title: `${route.params.logo}  ${route.params.title}`,
              headerBackTitle: 'Geri',
            })}
          />
        </Stack.Navigator>
      </NavigationContainer>
    </SafeAreaProvider>
  );
}
