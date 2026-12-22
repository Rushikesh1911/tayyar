export type UserRole = 'family' | 'crew' | 'dispatcher' | 'hospital' | 'admin';

export interface UserProfile {
  uid: string;
  email?: string;
  phone?: string;
  name: string;
  role: UserRole;
  hospitalId?: string;
  ambulanceId?: string;
}

export type HospitalType = 'KDMC' | 'BMC' | 'private';

export type Capability =
  | 'CT'
  | 'cathlab'
  | 'trauma'
  | 'NICU'
  | 'obstetric'
  | 'ventilator';

export type FeedStatus = 'live' | 'simulated' | 'none';

export interface Hospital {
  id: string;
  name: string;
  shortName: string;
  type: HospitalType;
  lat: number;
  lng: number;
  area: string;
  capabilities: Capability[];
  feedStatus: FeedStatus;
  phone?: string;
}

export type BloodGroup = 'A+' | 'A-' | 'B+' | 'B-' | 'AB+' | 'AB-' | 'O+' | 'O-';

export interface SpecialistsOnDuty {
  cardiologist: number;
  neurosurgeon: number;
  trauma: number;
  obstetric: number;
}

export interface HospitalCapacity {
  icuFree: number;
  ventFree: number;
  bloodByGroup: Record<BloodGroup, number>;
  specialists: SpecialistsOnDuty;
  erLoad: number; // 0-100
  updatedAt: number; // epoch ms
  source: 'simulated' | 'manual';
}

export interface HospitalWithCapacity {
  hospital: Hospital;
  capacity: HospitalCapacity;
}

export type Condition = 'stroke' | 'cardiac' | 'trauma' | 'obstetric';
export type Severity = 1 | 2 | 3; // 1 = Moderate, 2 = High, 3 = Critical
export type AgeBand = '0-12' | '13-17' | '18-39' | '40-59' | '60-74' | '75+';

/**
 * Full 9-step shared lifecycle across Mobile (Patient + Crew) and Web (Dispatcher + Hospital):
 * 1. requested          — Patient books ambulance on Mobile (or Dispatcher creates)
 * 2. matching           — Backend/Dispatcher evaluates hospital readiness & ETA
 * 3. pre_alerted        — Shortlisted Hospital receives pre-alert on Web
 * 4. assigned           — Dispatcher assigns available ambulance & destination hospital
 * 5. acknowledged       — Crew receives notification & acknowledges on Mobile
 * 6. at_pickup          — Crew arrives at patient pickup location
 * 7. onboard            — Patient onboard ambulance; navigating to hospital
 * 8. enroute_hospital   — Active hospital journey (ETA synced across all apps)
 * 9. arrived            — Crew arrived at destination hospital
 * 10. handover          — Hospital/Crew confirms patient handover
 * 11. closed            — Incident closed & archived with metrics
 * (+ legacy/branch statuses: created, matched, enroute, declined, rerouted)
 */
export type IncidentStatus =
  | 'requested'
  | 'matching'
  | 'pre_alerted'
  | 'assigned'
  | 'acknowledged'
  | 'at_pickup'
  | 'onboard'
  | 'enroute_hospital'
  | 'arrived'
  | 'handover'
  | 'closed'
  | 'declined'
  | 'rerouted'
  | 'created'
  | 'matched'
  | 'enroute';

export interface PickupLocation {
  lat: number;
  lng: number;
  label: string;
}

export interface GeoJsonLineString {
  type: 'LineString';
  coordinates: [number, number][]; // [lng, lat]
}

export interface CandidateScoreBreakdown {
  total: number; // 0-100
  readiness: number; // 0-100
  etaScore: number; // 0-100
  dataConfidence: number; // 0-100
  loadScore: number; // 0-100
}

export interface MatchCandidate {
  hospitalId: string;
  hospitalName: string;
  hospitalType: HospitalType;
  area: string;
  feedStatus: FeedStatus;
  callToConfirm: boolean;
  isSimulated: boolean;
  etaSeconds: number;
  baseEtaSeconds: number;
  distanceKm: number;
  monsoonPenaltyApplied: boolean;
  routeSource: 'osrm' | 'haversine';
  routeGeoJson: GeoJsonLineString;
  scores: CandidateScoreBreakdown;
  reason: string;
  icuFree: number;
  ventFree: number;
  erLoad: number;
  specialistCount: number;
  bloodTotal: number;
}

export interface Incident {
  id: string;
  condition: Condition;
  severity: Severity;
  ageBand: AgeBand;
  pickup: PickupLocation;
  status: IncidentStatus;
  assignedHospitalId: string | null;
  assignedHospitalName?: string | null;
  excludedHospitalIds: string[];
  candidates: MatchCandidate[];
  crewId: string | null;
  etaSeconds: number;
  pickupEtaSeconds?: number;
  routeGeoJson: GeoJsonLineString | null; // Patient -> Hospital route
  pickupRouteGeoJson?: GeoJsonLineString | null; // Ambulance -> Patient route
  trackToken: string;
  createdAt: number;
  updatedAt: number;
  createdBy: string;
  patientUid?: string;
  patientPhone?: string;
  rerouteCount?: number;
  reroutedFromHospital?: string;
  hospitalAlertStatus?: AlertStatus;
  hospitalAckAt?: number;
  lastRefusalReason?: string;
  redirectionAvoided?: boolean;
  acknowledgedAt?: number;
  atPickupAt?: number;
  onboardAt?: number;
  arrivedAt?: number;
  handoverAt?: number;
  closedAt?: number;
}

export type IncidentEventType =
  | 'requested'
  | 'created'
  | 'matching'
  | 'matched'
  | 'pre_alerted'
  | 'assigned'
  | 'dispatched'
  | 'acknowledged'
  | 'alert_sent'
  | 'alert_accepted'
  | 'alert_declined'
  | 'at_pickup'
  | 'onboard'
  | 'enroute'
  | 'enroute_hospital'
  | 'arrived'
  | 'handover'
  | 'refused'
  | 'rerouted'
  | 'closed'
  | 'note';

export interface IncidentEvent {
  id: string;
  type: IncidentEventType;
  actor: string;
  detail: string;
  ts: number;
}

export type AlertStatus = 'sent' | 'accepted' | 'declined';

/**
 * Privacy contract: NO patient name, phone, or PII anywhere in alerts.
 */
export interface PreAlert {
  id: string;
  hospitalId: string;
  incidentId: string;
  condition: Condition;
  severity: Severity;
  ageBand: AgeBand;
  etaSeconds: number;
  requiredTeam: string[];
  status: AlertStatus;
  ts: number;
  respondedAt?: number;
  declineReason?: string;
}

export interface PublicTrackingDoc {
  status: IncidentStatus;
  destinationHospitalName: string;
  etaSeconds: number;
  updatedAt: number;
}

export interface Ambulance {
  id: string;
  callsign: string;
  vehicleNo: string;
  area: string;
  status: 'available' | 'dispatched' | 'enroute' | 'at_pickup' | 'onboard' | 'at_hospital';
  lat: number;
  lng: number;
  heading?: number;
  speedKmh?: number;
  updatedAt?: number;
  activeIncidentId?: string | null;
}

export type TimeOfDayMode = 'peak' | 'normal' | 'night';

export interface GlobalSettings {
  monsoonMode: boolean;
  peakHourMode: boolean;
  timeOfDayMode: TimeOfDayMode;
  simulatorRunning: boolean;
  lastSimulatedAt: number | null;
}

export interface QueuedCrewUpdate {
  id: string;
  incidentId: string;
  kind: 'status' | 'refuse';
  status?: IncidentStatus;
  reason?: string;
  actor: string;
  ts: number;
}

export interface ToastMessage {
  id: string;
  type: 'info' | 'success' | 'warning' | 'error';
  title: string;
  detail?: string;
}
