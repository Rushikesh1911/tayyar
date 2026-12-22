import AsyncStorage from '@react-native-async-storage/async-storage';
import {
  createUserWithEmailAndPassword,
  onAuthStateChanged,
  signInWithEmailAndPassword,
  signOut as firebaseSignOut,
} from 'firebase/auth';
import { doc, getDoc, setDoc } from 'firebase/firestore';
import {
  DEMO_ACCOUNTS,
  DEMO_CREW_PHONE,
  DEMO_OTP_CODE,
  DEMO_PASSWORD,
} from '@/constants/mumbai';
import { auth, db, isFirebaseConfigured } from '@/lib/firebase';
import { normalizeIndianPhone } from '@/lib/format';
import { useAppStore } from '@/store/useAppStore';
import { UserProfile, UserRole } from '@/types';

const CREW_UNIT_KEY = 'tayyar_selected_crew_unit_v1';

export function getHomeRouteForRole(role: UserRole): string {
  switch (role) {
    case 'family':
      return '/family';
    case 'crew':
      return '/crew';
    default:
      return '/login';
  }
}

async function loadOrCreateUserProfile(
  uid: string,
  fallback: Partial<UserProfile>
): Promise<UserProfile> {
  if (!db) throw new Error('Firestore not initialized');
  const ref = doc(db, 'users', uid);
  const snap = await getDoc(ref);

  if (snap.exists()) {
    const data = snap.data() as Partial<UserProfile>;
    return {
      uid,
      name: data.name || fallback.name || 'Tayyar User',
      phone: data.phone || fallback.phone,
      email: data.email || fallback.email,
      role: (data.role || fallback.role || 'family') as UserRole,
      hospitalId: data.hospitalId,
      ambulanceId: fallback.ambulanceId || data.ambulanceId,
    };
  }

  if (fallback.role === 'family') {
    const profile: UserProfile = {
      uid,
      name: fallback.name || `Family (+91 ${fallback.phone || ''})`,
      phone: fallback.phone,
      email: fallback.email,
      role: 'family',
    };
    await setDoc(ref, {
      name: profile.name,
      phone: profile.phone || '',
      email: profile.email || '',
      role: 'family',
    });
    return profile;
  }

  throw new Error(
    `No crew profile found at users/${uid}. Run "npm run seed" to set up crew accounts.`
  );
}

export function subscribeToAuthState(): () => void {
  const store = useAppStore.getState();

  if (!isFirebaseConfigured || !auth) {
    store.setAuthReady(true);
    return () => {};
  }

  return onAuthStateChanged(auth, async (fbUser) => {
    const current = useAppStore.getState();
    if (!fbUser) {
      if (!current.demoMode) {
        current.setUser(null);
        current.setIncidentsLoaded(false);
        current.setIncidents([]);
      }
      current.setAuthReady(true);
      return;
    }

    try {
      const email = fbUser.email || '';
      const isFamilyEmail = email.startsWith('family-') && email.endsWith('@tayyar.mobile');
      const phone = isFamilyEmail
        ? email.replace('family-', '').replace('@tayyar.mobile', '')
        : DEMO_CREW_PHONE;
      const savedUnit = !isFamilyEmail
        ? (await AsyncStorage.getItem(CREW_UNIT_KEY)) || 'amb-108-a1'
        : undefined;

      const profile = await loadOrCreateUserProfile(fbUser.uid, {
        email,
        phone,
        role: isFamilyEmail ? 'family' : 'crew',
        name: isFamilyEmail ? `Family (+91 ${phone})` : 'Ambulance Crew',
        ambulanceId: savedUnit,
      });

      // Explicitly reject web-only roles on Mobile app
      if (profile.role !== 'family' && profile.role !== 'crew') {
        await firebaseSignOut(auth!);
        current.addToast({
          type: 'warning',
          title: 'Use Tayyar Web Control Room',
          detail: 'Dispatcher, Hospital & Admin roles sign in on the web portal.',
        });
        current.setUser(null);
        return;
      }

      current.setDemoMode(false);
      current.setUser(profile);
    } catch (err) {
      current.addToast({
        type: 'error',
        title: 'Session load failed',
        detail: err instanceof Error ? err.message : 'Unable to load user profile.',
      });
      current.setUser(null);
    } finally {
      current.setAuthReady(true);
    }
  });
}

export async function signInWithPhoneOtp(params: {
  phone: string;
  otp: string;
  role: 'family' | 'crew';
  ambulanceId?: string;
  name?: string;
}): Promise<UserProfile> {
  const digits = normalizeIndianPhone(params.phone);
  if (digits.length !== 10) {
    throw new Error('Enter a valid 10-digit mobile number.');
  }
  if (params.otp.trim() !== DEMO_OTP_CODE) {
    throw new Error(`Invalid OTP. Use demo OTP ${DEMO_OTP_CODE}.`);
  }

  const store = useAppStore.getState();
  store.setAuthLoading(true);
  store.setIncidentsLoaded(false);
  try {
    if (!isFirebaseConfigured || !auth) {
      throw new Error('Firebase config missing in .env.');
    }

    if (params.role === 'crew') {
      const selectedAmb = params.ambulanceId || 'amb-108-a1';
      await AsyncStorage.setItem(CREW_UNIT_KEY, selectedAmb);
      const crewAcc = DEMO_ACCOUNTS.find((a) => a.role === 'crew')!;
      const cred = await signInWithEmailAndPassword(auth, crewAcc.email, DEMO_PASSWORD);
      const profile = await loadOrCreateUserProfile(cred.user.uid, {
        email: crewAcc.email,
        phone: digits,
        name: crewAcc.name,
        role: 'crew',
        ambulanceId: selectedAmb,
      });
      const finalProfile: UserProfile = {
        ...profile,
        phone: digits,
        ambulanceId: selectedAmb,
      };
      store.setDemoMode(false);
      store.setUser(finalProfile);
      return finalProfile;
    }

    const mappedEmail = `family-${digits}@tayyar.mobile`;
    const mappedSecret = `TayyarFam!${digits}`;
    let fbUser;
    try {
      const cred = await signInWithEmailAndPassword(auth, mappedEmail, mappedSecret);
      fbUser = cred.user;
    } catch {
      const cred = await createUserWithEmailAndPassword(auth, mappedEmail, mappedSecret);
      fbUser = cred.user;
    }

    const displayName = params.name?.trim() || `Family (+91 ${digits})`;
    const profile = await loadOrCreateUserProfile(fbUser.uid, {
      email: mappedEmail,
      phone: digits,
      name: displayName,
      role: 'family',
    });
    store.setDemoMode(false);
    store.setUser(profile);
    return profile;
  } finally {
    store.setAuthLoading(false);
  }
}

export async function signOutUser(): Promise<void> {
  const store = useAppStore.getState();
  store.setIncidentsLoaded(false);
  store.setIncidents([]);
  if (store.demoMode) {
    store.setDemoMode(false);
    store.setUser(null);
    return;
  }
  if (auth) {
    await firebaseSignOut(auth);
  }
  store.setUser(null);
}
