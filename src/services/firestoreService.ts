import {
  collection,
  doc,
  onSnapshot,
  orderBy,
  query,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore';
import { db, isFirebaseConfigured } from '@/lib/firebase';
import { deserializeIncidentFromFirestore } from '@/lib/firestoreGeo';
import { useAppStore } from '@/store/useAppStore';
import {
  Ambulance,
  GlobalSettings,
  Hospital,
  HospitalCapacity,
  Incident,
  IncidentEvent,
  PreAlert,
  PublicTrackingDoc,
  UserProfile,
} from '@/types';

/**
 * Realtime Firestore onSnapshot listeners scoped for mobile roles:
 * - Patient / Family: sees all hospitals + live beds, ambulances GPS, and ONLY their own incidents.
 * - Crew: sees all hospitals + live beds, ambulances GPS, incidents, and alerts.
 */
export function startRealtimeSubscriptions(user: UserProfile): () => void {
  const store = useAppStore.getState();
  if (store.demoMode || !isFirebaseConfigured || !db) {
    return () => {};
  }

  store.setDataLoading(true);
  const unsubs: Array<() => void> = [];
  const capUnsubs = new Map<string, () => void>();
  const fs = db;

  const markSynced = () => useAppStore.getState().touchSynced();
  const handleError = (label: string) => (err: unknown) => {
    const msg = err instanceof Error ? err.message : String(err);
    useAppStore.getState().addToast({
      type: 'error',
      title: `${label} sync error`,
      detail: msg,
    });
  };

  // 1. Hospitals + per-hospital live capacity/current listener
  unsubs.push(
    onSnapshot(
      collection(fs, 'hospitals'),
      (snap) => {
        const list: Hospital[] = snap.docs.map((d) => ({
          id: d.id,
          ...(d.data() as Omit<Hospital, 'id'>),
        }));
        list.sort((a, b) => a.name.localeCompare(b.name));
        useAppStore.getState().setHospitals(list);
        useAppStore.getState().setDataLoading(false);
        markSynced();

        for (const h of list) {
          if (!capUnsubs.has(h.id)) {
            const u = onSnapshot(
              doc(fs, 'hospitals', h.id, 'capacity', 'current'),
              (capSnap) => {
                if (capSnap.exists()) {
                  useAppStore
                    .getState()
                    .setCapacity(h.id, capSnap.data() as HospitalCapacity);
                  markSynced();
                }
              },
              () => {}
            );
            capUnsubs.set(h.id, u);
          }
        }
      },
      handleError('Hospitals')
    )
  );

  // 2. Ambulances (live GPS coordinates across all apps)
  unsubs.push(
    onSnapshot(
      collection(fs, 'ambulances'),
      (snap) => {
        const list: Ambulance[] = snap.docs.map((d) => ({
          id: d.id,
          ...(d.data() as Omit<Ambulance, 'id'>),
        }));
        useAppStore.getState().setAmbulances(list);
        markSynced();
      },
      handleError('Ambulances')
    )
  );

  // 3. Global settings (monsoon / peak-hour flags controlled by Web Admin)
  unsubs.push(
    onSnapshot(
      doc(fs, 'settings', 'global'),
      (snap) => {
        if (snap.exists()) {
          useAppStore.getState().setSettings(snap.data() as GlobalSettings);
          markSynced();
        }
      },
      () => {}
    )
  );

  // 4. Incidents (family sees ONLY their own; crew sees assigned & all staff incidents)
  const incidentsQuery =
    user.role === 'family'
      ? query(
          collection(fs, 'incidents'),
          where('patientUid', '==', user.uid)
        )
      : query(collection(fs, 'incidents'), orderBy('createdAt', 'desc'));

  unsubs.push(
    onSnapshot(
      incidentsQuery,
      (snap) => {
        const list: Incident[] = snap.docs.map((d) =>
          deserializeIncidentFromFirestore(d.id, d.data() as Record<string, unknown>)
        );
        list.sort((a, b) => b.createdAt - a.createdAt);
        useAppStore.getState().setIncidents(list);
        useAppStore.getState().setIncidentsLoaded(true);
        markSynced();
      },
      handleError('Incidents')
    )
  );

  // 5. Alerts (crew & staff only)
  if (user.role !== 'family') {
    unsubs.push(
      onSnapshot(
        query(collection(fs, 'alerts'), orderBy('ts', 'desc')),
        (snap) => {
          const list: PreAlert[] = snap.docs.map((d) => ({
            id: d.id,
            ...(d.data() as Omit<PreAlert, 'id'>),
          }));
          useAppStore.getState().setAlerts(list);
          markSynced();
        },
        () => {}
      )
    );
  }

  return () => {
    unsubs.forEach((fn) => fn());
    capUnsubs.forEach((fn) => fn());
    capUnsubs.clear();
  };
}

export function subscribeIncidentEvents(incidentId: string): () => void {
  const store = useAppStore.getState();
  if (store.demoMode || !isFirebaseConfigured || !db) {
    return () => {};
  }

  const q = query(
    collection(db, 'incidents', incidentId, 'events'),
    orderBy('ts', 'asc')
  );
  return onSnapshot(
    q,
    (snap) => {
      const events: IncidentEvent[] = snap.docs.map((d) => ({
        id: d.id,
        ...(d.data() as Omit<IncidentEvent, 'id'>),
      }));
      useAppStore.getState().setEventsForIncident(incidentId, events);
    },
    () => {}
  );
}

export function subscribePublicTracking(
  trackToken: string,
  onData: (docData: PublicTrackingDoc | null) => void,
  onError?: (err: string) => void
): () => void {
  const store = useAppStore.getState();
  if (store.demoMode || !isFirebaseConfigured || !db) {
    onData(store.publicTracking[trackToken] || null);
    return useAppStore.subscribe((state) => {
      onData(state.publicTracking[trackToken] || null);
    });
  }

  return onSnapshot(
    doc(db, 'publicTracking', trackToken),
    (snap) => {
      onData(snap.exists() ? (snap.data() as PublicTrackingDoc) : null);
    },
    (err) => {
      onError?.(err.message);
    }
  );
}

export async function updateAmbulanceDoc(
  ambulanceId: string,
  patch: Partial<Ambulance>
): Promise<void> {
  const store = useAppStore.getState();
  store.setAmbulances(
    store.ambulances.map((a) => (a.id === ambulanceId ? { ...a, ...patch } : a))
  );
  if (store.demoMode || !isFirebaseConfigured || !db) return;
  await updateDoc(doc(db, 'ambulances', ambulanceId), patch);
}

export async function updateAmbulanceLocation(
  ambulanceId: string,
  lat: number,
  lng: number,
  speedKmh?: number
): Promise<void> {
  const now = Date.now();
  await updateAmbulanceDoc(ambulanceId, {
    lat,
    lng,
    updatedAt: now,
    ...(typeof speedKmh === 'number' ? { speedKmh: Math.round(speedKmh) } : {}),
  });
}

export async function updateHospitalCapacity(
  hospitalId: string,
  capacity: HospitalCapacity
): Promise<void> {
  const store = useAppStore.getState();
  store.setCapacity(hospitalId, capacity);
  if (store.demoMode || !isFirebaseConfigured || !db) return;
  await setDoc(doc(db, 'hospitals', hospitalId, 'capacity', 'current'), capacity);
}
