import { FirebaseApp } from 'firebase/app';
import { Auth, getAuth } from 'firebase/auth';

/**
 * Web Firebase Auth initializer (uses IndexedDB / localStorage persistence by default).
 */
export function initPlatformAuth(app: FirebaseApp): Auth {
  return getAuth(app);
}
