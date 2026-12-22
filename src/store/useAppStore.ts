import { create } from 'zustand';
import AsyncStorage from '@react-native-async-storage/async-storage';
import {
  Ambulance,
  GeoJsonLineString,
  GlobalSettings,
  Hospital,
  HospitalCapacity,
  HospitalWithCapacity,
  Incident,
  IncidentEvent,
  PreAlert,
  PublicTrackingDoc,
  QueuedCrewUpdate,
  ToastMessage,
  UserProfile,
} from '@/types';
import { buildSeedBundle } from '@/services/demoData';

const OFFLINE_QUEUE_KEY = 'tayyar_offline_crew_queue_v1';
const LAST_CREW_ROUTE_KEY = 'tayyar_last_crew_route_v1';

export interface CachedCrewRoute {
  incidentId: string;
  hospitalName: string;
  etaSeconds: number;
  routeGeoJson: GeoJsonLineString | null;
  pickupLabel: string;
  savedAt: number;
}

interface AppState {
  // Auth
  user: UserProfile | null;
  authReady: boolean;
  authLoading: boolean;
  demoMode: boolean;

  // Data
  hospitals: Hospital[];
  capacities: Record<string, HospitalCapacity>;
  ambulances: Ambulance[];
  incidents: Incident[];
  eventsByIncident: Record<string, IncidentEvent[]>;
  alerts: PreAlert[];
  usersList: UserProfile[];
  publicTracking: Record<string, PublicTrackingDoc>;
  settings: GlobalSettings;
  dataLoading: boolean;
  incidentsLoaded: boolean;

  // Connectivity & offline resilience
  isOnline: boolean;
  lastSyncedAt: number | null;
  queuedCrewUpdates: QueuedCrewUpdate[];
  cachedCrewRoute: CachedCrewRoute | null;

  // UI
  toasts: ToastMessage[];
  simulatorLocalRunning: boolean;

  // Actions
  setUser: (user: UserProfile | null) => void;
  setAuthReady: (ready: boolean) => void;
  setAuthLoading: (loading: boolean) => void;
  setDemoMode: (active: boolean) => void;
  hydrateLocalDemo: () => void;

  setHospitals: (hospitals: Hospital[]) => void;
  setCapacity: (hospitalId: string, cap: HospitalCapacity) => void;
  setCapacities: (caps: Record<string, HospitalCapacity>) => void;
  setAmbulances: (ambs: Ambulance[]) => void;
  setIncidents: (incidents: Incident[]) => void;
  upsertIncident: (incident: Incident) => void;
  setEventsForIncident: (incidentId: string, events: IncidentEvent[]) => void;
  appendEventLocal: (incidentId: string, event: IncidentEvent) => void;
  setAlerts: (alerts: PreAlert[]) => void;
  upsertAlert: (alert: PreAlert) => void;
  setUsersList: (users: UserProfile[]) => void;
  setSettings: (settings: GlobalSettings) => void;
  setPublicTrackingDoc: (token: string, doc: PublicTrackingDoc) => void;
  setDataLoading: (loading: boolean) => void;
  setIncidentsLoaded: (loaded: boolean) => void;

  setOnline: (online: boolean) => void;
  touchSynced: () => void;
  enqueueCrewUpdate: (update: QueuedCrewUpdate) => void;
  setQueuedCrewUpdates: (updates: QueuedCrewUpdate[]) => void;
  removeQueuedCrewUpdate: (id: string) => void;
  setCachedCrewRoute: (route: CachedCrewRoute | null) => void;
  loadOfflineCache: () => Promise<void>;

  addToast: (toast: Omit<ToastMessage, 'id'>) => void;
  dismissToast: (id: string) => void;
  setSimulatorLocalRunning: (running: boolean) => void;

  // Helper selector
  getHospitalsWithCapacity: () => HospitalWithCapacity[];
}

const defaultSettings: GlobalSettings = {
  monsoonMode: false,
  peakHourMode: false,
  timeOfDayMode: 'normal',
  simulatorRunning: false,
  lastSimulatedAt: null,
};

export const useAppStore = create<AppState>((set, get) => ({
  user: null,
  authReady: false,
  authLoading: false,
  demoMode: false,

  hospitals: [],
  capacities: {},
  ambulances: [],
  incidents: [],
  eventsByIncident: {},
  alerts: [],
  usersList: [],
  publicTracking: {},
  settings: defaultSettings,
  dataLoading: false,
  incidentsLoaded: false,

  isOnline: typeof navigator !== 'undefined' ? navigator.onLine !== false : true,
  lastSyncedAt: Date.now(),
  queuedCrewUpdates: [],
  cachedCrewRoute: null,

  toasts: [],
  simulatorLocalRunning: false,

  setUser: (user) => set({ user }),
  setAuthReady: (authReady) => set({ authReady }),
  setAuthLoading: (authLoading) => set({ authLoading }),
  setDemoMode: (demoMode) => set({ demoMode }),

  hydrateLocalDemo: () => {
    const bundle = buildSeedBundle();
    set({
      demoMode: true,
      hospitals: bundle.hospitals,
      capacities: bundle.capacities,
      ambulances: bundle.ambulances,
      incidents: bundle.incidents,
      eventsByIncident: bundle.eventsByIncident,
      alerts: bundle.alerts,
      usersList: bundle.users,
      publicTracking: bundle.publicTracking,
      settings: bundle.settings,
      dataLoading: false,
      incidentsLoaded: true,
      lastSyncedAt: Date.now(),
    });
  },

  setHospitals: (hospitals) => set({ hospitals }),
  setCapacity: (hospitalId, cap) =>
    set((state) => ({
      capacities: { ...state.capacities, [hospitalId]: cap },
    })),
  setCapacities: (capacities) => set({ capacities }),
  setAmbulances: (ambulances) => set({ ambulances }),
  setIncidents: (incidents) => set({ incidents }),
  upsertIncident: (incident) =>
    set((state) => {
      const exists = state.incidents.some((i) => i.id === incident.id);
      const next = exists
        ? state.incidents.map((i) => (i.id === incident.id ? incident : i))
        : [incident, ...state.incidents];
      next.sort((a, b) => b.createdAt - a.createdAt);
      return { incidents: next };
    }),
  setEventsForIncident: (incidentId, events) =>
    set((state) => ({
      eventsByIncident: {
        ...state.eventsByIncident,
        [incidentId]: [...events].sort((a, b) => a.ts - b.ts),
      },
    })),
  appendEventLocal: (incidentId, event) =>
    set((state) => ({
      eventsByIncident: {
        ...state.eventsByIncident,
        [incidentId]: [...(state.eventsByIncident[incidentId] || []), event].sort(
          (a, b) => a.ts - b.ts
        ),
      },
    })),
  setAlerts: (alerts) => set({ alerts }),
  upsertAlert: (alert) =>
    set((state) => {
      const exists = state.alerts.some((a) => a.id === alert.id);
      const next = exists
        ? state.alerts.map((a) => (a.id === alert.id ? alert : a))
        : [alert, ...state.alerts];
      next.sort((a, b) => b.ts - a.ts);
      return { alerts: next };
    }),
  setUsersList: (usersList) => set({ usersList }),
  setSettings: (settings) => set({ settings }),
  setPublicTrackingDoc: (token, doc) =>
    set((state) => ({
      publicTracking: { ...state.publicTracking, [token]: doc },
    })),
  setDataLoading: (dataLoading) => set({ dataLoading }),
  setIncidentsLoaded: (incidentsLoaded) => set({ incidentsLoaded }),

  setOnline: (isOnline) => set({ isOnline }),
  touchSynced: () => set({ lastSyncedAt: Date.now() }),

  enqueueCrewUpdate: (update) => {
    const next = [...get().queuedCrewUpdates, update];
    set({ queuedCrewUpdates: next });
    AsyncStorage.setItem(OFFLINE_QUEUE_KEY, JSON.stringify(next)).catch(() => {});
  },

  setQueuedCrewUpdates: (queuedCrewUpdates) => {
    set({ queuedCrewUpdates });
    AsyncStorage.setItem(OFFLINE_QUEUE_KEY, JSON.stringify(queuedCrewUpdates)).catch(() => {});
  },

  removeQueuedCrewUpdate: (id) => {
    const next = get().queuedCrewUpdates.filter((q) => q.id !== id);
    set({ queuedCrewUpdates: next });
    AsyncStorage.setItem(OFFLINE_QUEUE_KEY, JSON.stringify(next)).catch(() => {});
  },

  setCachedCrewRoute: (cachedCrewRoute) => {
    set({ cachedCrewRoute });
    if (cachedCrewRoute) {
      AsyncStorage.setItem(LAST_CREW_ROUTE_KEY, JSON.stringify(cachedCrewRoute)).catch(() => {});
    } else {
      AsyncStorage.removeItem(LAST_CREW_ROUTE_KEY).catch(() => {});
    }
  },

  loadOfflineCache: async () => {
    try {
      const [qRaw, rRaw] = await Promise.all([
        AsyncStorage.getItem(OFFLINE_QUEUE_KEY),
        AsyncStorage.getItem(LAST_CREW_ROUTE_KEY),
      ]);
      if (qRaw) {
        set({ queuedCrewUpdates: JSON.parse(qRaw) });
      }
      if (rRaw) {
        set({ cachedCrewRoute: JSON.parse(rRaw) });
      }
    } catch {
      // Ignore corrupt cache
    }
  },

  addToast: (toast) => {
    const id = `toast-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    set((state) => ({
      toasts: [...state.toasts.slice(-3), { ...toast, id }],
    }));
    setTimeout(() => {
      get().dismissToast(id);
    }, 4500);
  },

  dismissToast: (id) =>
    set((state) => ({
      toasts: state.toasts.filter((t) => t.id !== id),
    })),

  setSimulatorLocalRunning: (simulatorLocalRunning) => set({ simulatorLocalRunning }),

  getHospitalsWithCapacity: () => {
    const { hospitals, capacities } = get();
    return hospitals
      .filter((h) => Boolean(capacities[h.id]))
      .map((h) => ({ hospital: h, capacity: capacities[h.id] }));
  },
}));
