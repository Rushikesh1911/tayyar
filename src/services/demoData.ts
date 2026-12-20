import {
  buildInitialCapacities,
  DEMO_ACCOUNTS,
  INITIAL_AMBULANCES,
  MUMBAI_HOSPITALS,
} from '@/constants/mumbai';
import {
  GlobalSettings,
  Incident,
  IncidentEvent,
  PreAlert,
  PublicTrackingDoc,
  UserProfile,
} from '@/types';

export interface SeedBundle {
  users: UserProfile[];
  hospitals: typeof MUMBAI_HOSPITALS;
  capacities: ReturnType<typeof buildInitialCapacities>;
  ambulances: typeof INITIAL_AMBULANCES;
  settings: GlobalSettings;
  incidents: Incident[];
  eventsByIncident: Record<string, IncidentEvent[]>;
  alerts: PreAlert[];
  publicTracking: Record<string, PublicTrackingDoc>;
}

/**
 * Clean baseline seed (NO fake sample incidents, alerts, or tracking docs).
 * Seeds only the 18 real Dombivli/Kalyan/Mumbai hospitals, initial capacities,
 * 3 available ambulances, 4 staff login users, and global settings.
 */
export function buildSeedBundle(now: number = Date.now()): SeedBundle {
  const capacities = buildInitialCapacities(now);
  const users: UserProfile[] = DEMO_ACCOUNTS.map((acc) => ({
    uid: acc.id,
    email: acc.email,
    phone: acc.phone,
    name: acc.name,
    role: acc.role,
    ...(acc.hospitalId ? { hospitalId: acc.hospitalId } : {}),
    ...(acc.ambulanceId ? { ambulanceId: acc.ambulanceId } : {}),
  }));

  const settings: GlobalSettings = {
    monsoonMode: false,
    peakHourMode: false,
    timeOfDayMode: 'normal',
    simulatorRunning: false,
    lastSimulatedAt: now,
  };

  return {
    users,
    hospitals: MUMBAI_HOSPITALS,
    capacities,
    ambulances: INITIAL_AMBULANCES,
    settings,
    incidents: [],
    eventsByIncident: {},
    alerts: [],
    publicTracking: {},
  };
}
