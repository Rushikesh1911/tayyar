import { Ambulance, BloodGroup, Hospital, HospitalCapacity, PickupLocation, UserRole } from '@/types';

/** Default map center: Dombivli East (Phadke Road / Station area) */
export const DOMBIVLI_CENTER = {
  lat: 19.2183,
  lng: 73.0867,
};

// Alias kept for backwards compatibility with any existing imports
export const MUMBAI_CENTER = DOMBIVLI_CENTER;

export interface FloodZone {
  id: string;
  name: string;
  lat: number;
  lng: number;
  radiusKm: number;
  penaltyMultiplier: number;
}

/**
 * Flood-prone Kalyan-Dombivli & Mumbai corridors for Monsoon ETA penalty.
 */
export const MUMBAI_FLOOD_ZONES: FloodZone[] = [
  { id: 'dombivli-subway', name: 'Dombivli East–West Subway', lat: 19.2179, lng: 73.0862, radiusKm: 0.7, penaltyMultiplier: 1.45 },
  { id: 'kalyan-shil', name: 'Kalyan-Shil Phata Rd', lat: 19.167, lng: 73.063, radiusKm: 1.2, penaltyMultiplier: 1.42 },
  { id: 'kurla', name: 'Kurla / LBS Marg', lat: 19.0728, lng: 72.8826, radiusKm: 1.3, penaltyMultiplier: 1.4 },
  { id: 'hindmata', name: 'Hindmata Junction', lat: 19.0079, lng: 72.8422, radiusKm: 1.1, penaltyMultiplier: 1.45 },
  { id: 'sion', name: 'Sion Circle', lat: 19.0411, lng: 72.8634, radiusKm: 1.2, penaltyMultiplier: 1.42 },
  { id: 'andheri-subway', name: 'Andheri Subway', lat: 19.1197, lng: 72.8464, radiusKm: 1.0, penaltyMultiplier: 1.5 },
];

export const MUMBAI_PICKUP_PRESETS: PickupLocation[] = [
  { lat: 19.2183, lng: 73.0867, label: 'Dombivli Station East (Phadke Rd)' },
  { lat: 19.2116, lng: 73.0956, label: 'MIDC Phase 1, Dombivli East' },
  { lat: 19.2226, lng: 73.0772, label: 'Dombivli West (Shastri Nagar)' },
  { lat: 19.2059, lng: 73.1008, label: 'Pendarkar College / Sonar Pada' },
  { lat: 19.1707, lng: 73.0748, label: 'Palava City / Lodha Casa Bella' },
  { lat: 19.2392, lng: 73.1288, label: 'Kalyan West (Station Rd)' },
  { lat: 19.2098, lng: 72.9718, label: 'Thane West (Cadbury Jct)' },
  { lat: 19.1726, lng: 72.9425, label: 'Mulund Check Naka' },
];

/**
 * Real Dombivli, Kalyan, Thane & Navi Mumbai hospitals (with approximate coords)
 * plus major Mumbai tertiary centers for the Web Dispatcher repo.
 */
export const MUMBAI_HOSPITALS: Hospital[] = [
  // --- DOMBIVLI ---
  {
    id: 'aims-dombivli',
    name: 'AIMS Hospital Dombivli',
    shortName: 'AIMS Dombivli',
    type: 'private',
    lat: 19.2102,
    lng: 73.0942,
    area: 'MIDC Dombivli East',
    capabilities: ['CT', 'cathlab', 'trauma', 'NICU', 'obstetric', 'ventilator'],
    feedStatus: 'live',
    phone: '0251-2475001',
  },
  {
    id: 'icon-dombivli',
    name: 'Icon Hospital Dombivli East',
    shortName: 'Icon Hospital',
    type: 'private',
    lat: 19.2121,
    lng: 73.0897,
    area: 'Dombivli East',
    capabilities: ['CT', 'cathlab', 'trauma', 'obstetric', 'ventilator'],
    feedStatus: 'live',
    phone: '0251-2800080',
  },
  {
    id: 'srv-mamata-dombivli',
    name: 'SRV Mamata Hospital Dombivli',
    shortName: 'SRV Mamata',
    type: 'private',
    lat: 19.2093,
    lng: 73.0968,
    area: 'MIDC Phase 1, Dombivli East',
    capabilities: ['CT', 'cathlab', 'trauma', 'NICU', 'obstetric', 'ventilator'],
    feedStatus: 'simulated',
    phone: '0251-6642444',
  },
  {
    id: 'neptune-dombivli',
    name: 'Neptune Superspeciality Hospital',
    shortName: 'Neptune Dombivli',
    type: 'private',
    lat: 19.2044,
    lng: 73.0912,
    area: 'Sonar Pada, Dombivli East',
    capabilities: ['CT', 'cathlab', 'trauma', 'ventilator'],
    feedStatus: 'simulated',
    phone: '0251-2870800',
  },
  {
    id: 'rr-dombivli',
    name: 'RR Hospital & Research Centre',
    shortName: 'RR Hospital',
    type: 'private',
    lat: 19.2145,
    lng: 73.0849,
    area: 'Dombivli East',
    capabilities: ['CT', 'trauma', 'NICU', 'obstetric', 'ventilator'],
    feedStatus: 'simulated',
    phone: '0251-2446161',
  },
  {
    id: 'shastri-nagar-kdmc',
    name: 'KDMC Shastri Nagar Hospital',
    shortName: 'Shastri Nagar KDMC',
    type: 'KDMC',
    lat: 19.2229,
    lng: 73.0764,
    area: 'Dombivli West',
    capabilities: ['CT', 'trauma', 'obstetric', 'ventilator'],
    feedStatus: 'none', // Fallback demo #1 (no live feed)
    phone: '0251-2481020',
  },
  {
    id: 'shivam-dombivli',
    name: 'Shivam Hospital Dombivli West',
    shortName: 'Shivam Dombivli',
    type: 'private',
    lat: 19.2196,
    lng: 73.0785,
    area: 'Dombivli West',
    capabilities: ['CT', 'NICU', 'obstetric', 'ventilator'],
    feedStatus: 'simulated',
    phone: '0251-2486543',
  },
  {
    id: 'optilife-palava',
    name: 'Optilife Care Hospital (Palava)',
    shortName: 'Optilife Palava',
    type: 'private',
    lat: 19.1684,
    lng: 73.0752,
    area: 'Dombivli / Palava City',
    capabilities: ['CT', 'trauma', 'NICU', 'obstetric', 'ventilator'],
    feedStatus: 'simulated',
    phone: '0251-2650011',
  },

  // --- KALYAN ---
  {
    id: 'fortis-kalyan',
    name: 'Fortis Hospital Kalyan',
    shortName: 'Fortis Kalyan',
    type: 'private',
    lat: 19.2403,
    lng: 73.1305,
    area: 'Kalyan West',
    capabilities: ['CT', 'cathlab', 'trauma', 'NICU', 'obstetric', 'ventilator'],
    feedStatus: 'live',
    phone: '0251-6694100',
  },
  {
    id: 'vedant-kalyan',
    name: 'Vedant Hospital Kalyan',
    shortName: 'Vedant Kalyan',
    type: 'private',
    lat: 19.2361,
    lng: 73.1246,
    area: 'Kalyan West',
    capabilities: ['CT', 'cathlab', 'trauma', 'NICU', 'obstetric', 'ventilator'],
    feedStatus: 'simulated',
    phone: '0251-2320999',
  },
  {
    id: 'aayush-kalyan',
    name: 'Aayush Multispeciality Hospital',
    shortName: 'Aayush Kalyan',
    type: 'private',
    lat: 19.2442,
    lng: 73.1338,
    area: 'Kalyan West',
    capabilities: ['CT', 'cathlab', 'trauma', 'ventilator'],
    feedStatus: 'simulated',
    phone: '0251-2204411',
  },
  {
    id: 'rukminibai-kdmc',
    name: 'KDMC Rukminibai Hospital',
    shortName: 'Rukminibai KDMC',
    type: 'KDMC',
    lat: 19.2398,
    lng: 73.1272,
    area: 'Kalyan West',
    capabilities: ['CT', 'trauma', 'obstetric', 'ventilator'],
    feedStatus: 'none', // Fallback demo #2
    phone: '0251-2204091',
  },

  // --- THANE / MULUND / NAVI MUMBAI BACKUPS ---
  {
    id: 'jupiter-thane',
    name: 'Jupiter Hospital Thane',
    shortName: 'Jupiter Thane',
    type: 'private',
    lat: 19.2098,
    lng: 72.9718,
    area: 'Thane West',
    capabilities: ['CT', 'cathlab', 'trauma', 'NICU', 'obstetric', 'ventilator'],
    feedStatus: 'live',
    phone: '022-21725555',
  },
  {
    id: 'bethany-thane',
    name: 'Bethany Hospital Thane',
    shortName: 'Bethany Thane',
    type: 'private',
    lat: 19.2179,
    lng: 72.9631,
    area: 'Pokhran Rd, Thane West',
    capabilities: ['CT', 'cathlab', 'trauma', 'NICU', 'obstetric', 'ventilator'],
    feedStatus: 'live',
    phone: '022-21725150',
  },
  {
    id: 'fortis-mulund',
    name: 'Fortis Hospital Mulund',
    shortName: 'Fortis Mulund',
    type: 'private',
    lat: 19.1636,
    lng: 72.9412,
    area: 'Mulund West',
    capabilities: ['CT', 'cathlab', 'trauma', 'NICU', 'obstetric', 'ventilator'],
    feedStatus: 'live',
    phone: '022-49254925',
  },
  {
    id: 'fortis-vashi',
    name: 'Fortis Hiranandani Hospital Vashi',
    shortName: 'Fortis Vashi',
    type: 'private',
    lat: 19.0695,
    lng: 72.9999,
    area: 'Vashi',
    capabilities: ['CT', 'cathlab', 'trauma', 'NICU', 'obstetric', 'ventilator'],
    feedStatus: 'simulated',
    phone: '022-39199222',
  },
  {
    id: 'apollo-navi-mumbai',
    name: 'Apollo Hospitals Navi Mumbai',
    shortName: 'Apollo Belapur',
    type: 'private',
    lat: 19.0209,
    lng: 73.0309,
    area: 'CBD Belapur',
    capabilities: ['CT', 'cathlab', 'trauma', 'NICU', 'obstetric', 'ventilator'],
    feedStatus: 'live',
    phone: '022-33503350',
  },
  {
    id: 'shatabdi-govandi',
    name: 'Shatabdi Municipal Hospital Govandi',
    shortName: 'Shatabdi Govandi',
    type: 'BMC',
    lat: 19.0518,
    lng: 72.9173,
    area: 'Govandi',
    capabilities: ['CT', 'trauma', 'obstetric', 'ventilator'],
    feedStatus: 'none', // Fallback demo #3
    phone: '022-25564069',
  },
];

export const INITIAL_AMBULANCES: Ambulance[] = [
  {
    id: 'amb-108-a1',
    callsign: 'MH-05-EM-1081',
    vehicleNo: 'MH-05-EM-1081',
    area: 'Dombivli East (Phadke Rd)',
    status: 'available',
    lat: 19.2165,
    lng: 73.0888,
    speedKmh: 0,
    updatedAt: Date.now(),
    activeIncidentId: null,
  },
  {
    id: 'amb-108-b2',
    callsign: 'MH-05-EM-1082',
    vehicleNo: 'MH-05-EM-1082',
    area: 'Dombivli West (Shastri Nagar)',
    status: 'available',
    lat: 19.222,
    lng: 73.079,
    speedKmh: 0,
    updatedAt: Date.now(),
    activeIncidentId: null,
  },
  {
    id: 'amb-108-c3',
    callsign: 'MH-05-EM-1083',
    vehicleNo: 'MH-05-EM-1083',
    area: 'Kalyan / Palava',
    status: 'available',
    lat: 19.236,
    lng: 73.126,
    speedKmh: 0,
    updatedAt: Date.now(),
    activeIncidentId: null,
  },
];

export interface DemoAccount {
  id: string;
  role: UserRole;
  name: string;
  email: string;
  phone?: string;
  label: string;
  description: string;
  hospitalId?: string;
  ambulanceId?: string;
}

export const DEMO_OTP_CODE = '1234';
export const DEMO_CREW_PHONE = '9876543210';
export const DEMO_FAMILY_PHONE = '9820012345';

export const DEMO_PASSWORD =
  (typeof process !== 'undefined' && process.env?.EXPO_PUBLIC_DEMO_PASSWORD) ||
  'TayyarDemo!2026';

/**
 * Shared accounts seeded into Firebase Auth so BOTH the Mobile app (Phone + OTP 1234)
 * and the separate Web Repo (Email/Password for Dispatcher/Hospital/Admin) work seamlessly.
 */
export const DEMO_ACCOUNTS: DemoAccount[] = [
  {
    id: 'demo-dispatcher',
    role: 'dispatcher',
    name: 'Meera Kulkarni',
    email: 'dispatcher@tayyar.demo',
    phone: '9820000001',
    label: 'Dispatcher (Web)',
    description: 'KDMC / 108 Control Room',
  },
  {
    id: 'demo-crew',
    role: 'crew',
    name: 'Rohan Deshmukh',
    email: 'crew@tayyar.demo',
    phone: DEMO_CREW_PHONE,
    label: 'Ambulance Crew',
    description: 'Unit MH-05-EM-1081 (Dombivli East)',
    ambulanceId: 'amb-108-a1',
  },
  {
    id: 'demo-hospital',
    role: 'hospital',
    name: 'Dr. Ananya Rao',
    email: 'hospital@tayyar.demo',
    phone: '9820000003',
    label: 'Hospital Desk (Web)',
    description: 'AIMS Hospital, Dombivli East',
    hospitalId: 'aims-dombivli',
  },
  {
    id: 'demo-admin',
    role: 'admin',
    name: 'Vikram Joshi',
    email: 'admin@tayyar.demo',
    phone: '9820000004',
    label: 'Admin (Web)',
    description: 'Ops & Simulation Control',
  },
];

function seeded(idx: number, salt: number): number {
  const x = Math.sin(idx * 91.7 + salt * 31.3) * 10000;
  return x - Math.floor(x);
}

export function buildInitialCapacities(now: number = Date.now()): Record<string, HospitalCapacity> {
  const map: Record<string, HospitalCapacity> = {};

  MUMBAI_HOSPITALS.forEach((h, idx) => {
    const isMajor = h.capabilities.length >= 6;
    const isPublic = h.type === 'KDMC' || h.type === 'BMC';
    const hasCap = (c: string) => h.capabilities.includes(c as never);

    const baseIcu = isMajor ? 5 : 3;
    const icuFree =
      h.id === 'aims-dombivli'
        ? 6
        : h.id === 'icon-dombivli'
        ? 4
        : Math.max(1, Math.round(baseIcu + (seeded(idx, 1) - 0.3) * 5));
    const ventFree = Math.max(1, Math.round(icuFree * 0.8 + seeded(idx, 2) * 2));
    const erLoad = Math.min(
      95,
      Math.max(20, Math.round((isPublic ? 68 : 42) + (seeded(idx, 3) - 0.4) * 35))
    );

    const bloodGroups: BloodGroup[] = ['O+', 'O-', 'A+', 'A-', 'B+', 'B-', 'AB+', 'AB-'];
    const bloodByGroup = {} as Record<BloodGroup, number>;
    bloodGroups.forEach((bg, bIdx) => {
      const rare = bg.includes('-');
      bloodByGroup[bg] = rare
        ? Math.max(0, Math.round(seeded(idx, 10 + bIdx) * 5))
        : Math.max(2, Math.round(4 + seeded(idx, 10 + bIdx) * 12));
    });

    const ageOffset =
      h.feedStatus === 'none'
        ? 45 * 60 * 1000
        : h.feedStatus === 'live'
        ? Math.round(seeded(idx, 20) * 60 * 1000)
        : Math.round((1 + seeded(idx, 21) * 3) * 60 * 1000);

    // Realistic capacity gap for demo: Neptune starts with 0 ICU so matcher picks AIMS/Icon
    map[h.id] = {
      icuFree: h.id === 'neptune-dombivli' ? 0 : icuFree,
      ventFree,
      bloodByGroup,
      specialists: {
        cardiologist: hasCap('cathlab') ? Math.max(1, Math.round(1 + seeded(idx, 31) * 2)) : 0,
        neurosurgeon: hasCap('CT') ? Math.max(1, Math.round(seeded(idx, 32) * 2.2)) : 0,
        trauma: hasCap('trauma') ? Math.max(1, Math.round(1 + seeded(idx, 33) * 2)) : 0,
        obstetric: hasCap('obstetric') ? Math.max(1, Math.round(1 + seeded(idx, 34) * 2)) : 0,
      },
      erLoad: h.id === 'neptune-dombivli' ? 91 : erLoad,
      updatedAt: now - ageOffset,
      source: 'simulated',
    };
  });

  return map;
}
