import React, { useEffect } from 'react';
import { Platform, StyleSheet, View } from 'react-native';
import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import {
  useFonts,
  Inter_400Regular,
  Inter_500Medium,
  Inter_600SemiBold,
  Inter_700Bold,
} from '@expo-google-fonts/inter';
import { colors } from '@/constants/theme';
import { ToastContainer } from '@/components/ToastContainer';
import { subscribeToAuthState } from '@/services/authService';
import { startRealtimeSubscriptions } from '@/services/firestoreService';
import { flushQueuedCrewUpdates } from '@/services/dispatchService';
import { useAppStore } from '@/store/useAppStore';

function injectWebBaseStyles() {
  if (Platform.OS !== 'web' || typeof document === 'undefined') return;
  if (document.getElementById('tayyar-base-styles')) return;
  const style = document.createElement('style');
  style.id = 'tayyar-base-styles';
  style.textContent = `
    html, body, #root {
      height: 100%;
      margin: 0;
      padding: 0;
      background-color: #090D12;
      color: #F1F5F9;
      font-family: Inter, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif;
    }
    * { box-sizing: border-box; }
    input, textarea, select, button { font-family: inherit; }
  `;
  document.head.appendChild(style);
}

export default function RootLayout() {
  const [fontsLoaded] = useFonts({
    Inter_400Regular,
    Inter_500Medium,
    Inter_600SemiBold,
    Inter_700Bold,
  });

  const user = useAppStore((s) => s.user);
  const demoMode = useAppStore((s) => s.demoMode);
  const setOnline = useAppStore((s) => s.setOnline);
  const loadOfflineCache = useAppStore((s) => s.loadOfflineCache);

  useEffect(() => {
    injectWebBaseStyles();
    loadOfflineCache();
    const unsubAuth = subscribeToAuthState();
    return () => unsubAuth();
  }, [loadOfflineCache]);

  useEffect(() => {
    if (Platform.OS !== 'web' || typeof window === 'undefined') return;
    const handleOnline = () => {
      setOnline(true);
      flushQueuedCrewUpdates().catch(() => {});
    };
    const handleOffline = () => setOnline(false);

    setOnline(window.navigator.onLine !== false);
    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, [setOnline]);

  useEffect(() => {
    if (!user || demoMode) return;
    const unsub = startRealtimeSubscriptions(user);
    return () => unsub();
  }, [user, demoMode]);

  if (!fontsLoaded && Platform.OS !== 'web') {
    return <View style={styles.container} />;
  }

  return (
    <View style={styles.container}>
      <StatusBar style="light" />
      <Stack
        screenOptions={{
          headerShown: false,
          contentStyle: { backgroundColor: colors.bg },
        }}
      >
        <Stack.Screen name="index" />
        <Stack.Screen name="login" />
        <Stack.Screen name="track/[incidentId]" />
        <Stack.Screen name="family" />
        <Stack.Screen name="crew" />
      </Stack>
      <ToastContainer />
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.bg,
  },
});
