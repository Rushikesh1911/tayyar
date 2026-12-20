import AsyncStorage from '@react-native-async-storage/async-storage';
import { FirebaseApp } from 'firebase/app';
import * as FirebaseAuth from 'firebase/auth';

type GetRNPersistence = (storage: typeof AsyncStorage) => FirebaseAuth.Persistence;

/**
 * Native (iOS / Android) Firebase Auth initializer using AsyncStorage persistence.
 * Eliminates the "initializing Firebase Auth without providing AsyncStorage" warning.
 */
export function initPlatformAuth(app: FirebaseApp): FirebaseAuth.Auth {
  const getReactNativePersistence = (
    FirebaseAuth as unknown as { getReactNativePersistence?: GetRNPersistence }
  ).getReactNativePersistence;

  if (typeof getReactNativePersistence === 'function') {
    try {
      return FirebaseAuth.initializeAuth(app, {
        persistence: getReactNativePersistence(AsyncStorage),
      });
    } catch {
      // Already initialized (e.g. Fast Refresh / hot reload)
      return FirebaseAuth.getAuth(app);
    }
  }

  return FirebaseAuth.getAuth(app);
}
