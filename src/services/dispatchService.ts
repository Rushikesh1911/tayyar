import { doc, setDoc, updateDoc } from 'firebase/firestore';
import { CONDITIONS } from '@/constants/conditions';
import { db, isFirebaseConfigured } from '@/lib/firebase';
import { generateId, generateTrackToken, isIncidentStale } from '@/lib/format';
import { serializeIncidentForFirestore } from '@/lib/firestoreGeo';
import { matchHospitals, passesHardFilter } from '@/lib/match';
import { fetchRoute, haversineDistanceKm, haversineRouteFallback, RouteResult } from '@/lib/routing';
import { useAppStore } from '@/store/useAppStore';
import {
  AgeBand,
  Condition,
  Incident,
  IncidentEvent,
  IncidentEventType,
  IncidentStatus,
  MatchCandidate,
  PickupLocation,
  PreAlert,
  PublicTrackingDoc,
  Severity,
} from '@/types';
import { updateAmbulanceDoc } from './firestoreService';

export async function computeTopCandidates(params: {
  condition: Condition;
  pickup: PickupLocation;
  excludedHospitalIds?: string[];
}): Promise<MatchCandidate[]> {
  const store = useAppStore.getState();
  const hospitals = store.getHospitalsWithCapacity();
  const excludedSet = new Set(params.excludedHospitalIds || []);

  const filtered = hospitals.filter(
    (entry) =>
      !excludedSet.has(entry.hospital.id) &&
      passesHardFilter(entry, params.condition)
  );

  const closest = [...filtered]
    .sort(
      (a, b) =>
        haversineDistanceKm(params.pickup, { lat: a.hospital.lat, lng: a.hospital.lng }) -
        haversineDistanceKm(params.pickup, { lat: b.hospital.lat, lng: b.hospital.lng })
    )
    .slice(0, 8);

  const routesByHospitalId: Record<string, RouteResult> = {};
  await Promise.all(
    closest.map(async (entry) => {
      routesByHospitalId[entry.hospital.id] = await fetchRoute(params.pickup, {
        lat: entry.hospital.lat,
        lng: entry.hospital.lng,
      });
    })
  );

  return matchHospitals({
    condition: params.condition,
    pickup: params.pickup,
    hospitals,
    excludedHospitalIds: params.excludedHospitalIds,
    timeOfDayMode: store.settings.timeOfDayMode,
    monsoonMode: store.settings.monsoonMode,
    routesByHospitalId,
    now: Date.now(),
    topN: 3,
  });
}

async function logEvent(
  incidentId: string,
  type: IncidentEventType,
  actor: string,
  detail: string
): Promise<void> {
  const store = useAppStore.getState();
  const event: IncidentEvent = {
    id: generateId('ev'),
    type,
    actor,
    detail,
    ts: Date.now(),
  };
  store.appendEventLocal(incidentId, event);
  if (store.demoMode || !isFirebaseConfigured || !db) return;
  await setDoc(doc(db, 'incidents', incidentId, 'events', event.id), event);
}

async function syncPublicTracking(
  trackToken: string,
  status: IncidentStatus,
  destinationHospitalName: string,
  etaSeconds: number
): Promise<void> {
  const store = useAppStore.getState();
  const payload: PublicTrackingDoc = {
    status,
    destinationHospitalName,
    etaSeconds,
    updatedAt: Date.now(),
  };
  store.setPublicTrackingDoc(trackToken, payload);
  if (store.demoMode || !isFirebaseConfigured || !db) return;
  await setDoc(doc(db, 'publicTracking', trackToken), payload);
}

async function writeIncident(incident: Incident): Promise<void> {
  const store = useAppStore.getState();
  store.upsertIncident(incident);
  if (store.demoMode || !isFirebaseConfigured || !db) return;
  await setDoc(doc(db, 'incidents', incident.id), serializeIncidentForFirestore(incident));
}

async function writeAlert(alert: PreAlert): Promise<void> {
  const store = useAppStore.getState();
  store.upsertAlert(alert);
  if (store.demoMode || !isFirebaseConfigured || !db) return;
  await setDoc(doc(db, 'alerts', alert.id), alert);
}

async function closePendingAlertsForIncident(
  incidentId: string,
  reason: string,
  onlyHospitalId?: string
): Promise<void> {
  const store = useAppStore.getState();
  const now = Date.now();
  const targets = store.alerts.filter(
    (a) =>
      a.incidentId === incidentId &&
      a.status === 'sent' &&
      (!onlyHospitalId || a.hospitalId === onlyHospitalId)
  );
  for (const a of targets) {
    store.upsertAlert({ ...a, status: 'declined', respondedAt: now, declineReason: reason });
    if (!store.demoMode && isFirebaseConfigured && db) {
      await updateDoc(doc(db, 'alerts', a.id), {
        status: 'declined',
        respondedAt: now,
        declineReason: reason,
      }).catch(() => {});
    }
  }
}

/**
 * Step 1 (Patient Mobile): Books a real emergency incident in Firestore.
 * Guards against duplicate active bookings for the same family user.
 */
export async function requestEmergencyFromFamily(params: {
  condition: Condition;
  severity: Severity;
  ageBand: AgeBand;
  pickup: PickupLocation;
  precomputedCandidates?: MatchCandidate[];
}): Promise<Incident> {
  const store = useAppStore.getState();
  const user = store.user;
  if (!user) throw new Error('Sign in with your mobile number first.');

  // Prevent accidental double-booking ONLY for fresh active requests (stale >2h sessions never block a real emergency)
  const existingActive = store.incidents.find(
    (i) => i.patientUid === user.uid && i.status !== 'closed' && !isIncidentStale(i, now)
  );
  if (existingActive) {
    return existingActive;
  }

  const now = Date.now();
  const incidentId = generateId('inc');
  const trackToken = generateTrackToken();

  // Instant booking (<300ms): reuse already-computed candidates or run instant Haversine match
  // (Dispatcher Web enriches with live OSRM routes before confirming dispatch)
  const candidates =
    params.precomputedCandidates && params.precomputedCandidates.length > 0
      ? params.precomputedCandidates
      : matchHospitals({
          condition: params.condition,
          pickup: params.pickup,
          hospitals: store.getHospitalsWithCapacity(),
          timeOfDayMode: store.settings.timeOfDayMode,
          monsoonMode: store.settings.monsoonMode,
          now,
          topN: 3,
        });

  const incident: Incident = {
    id: incidentId,
    condition: params.condition,
    severity: params.severity,
    ageBand: params.ageBand,
    pickup: params.pickup,
    status: 'requested',
    assignedHospitalId: null,
    assignedHospitalName: null,
    excludedHospitalIds: [],
    candidates,
    crewId: null,
    etaSeconds: candidates[0]?.etaSeconds || 0,
    routeGeoJson: null,
    pickupRouteGeoJson: null,
    trackToken,
    createdAt: now,
    updatedAt: now,
    createdBy: user.name,
    patientUid: user.uid,
    patientPhone: user.phone || '',
    rerouteCount: 0,
  };

  await writeIncident(incident);
  await syncPublicTracking(
    trackToken,
    'requested',
    'Waiting for Dispatcher assignment',
    incident.etaSeconds
  );

  await logEvent(
    incidentId,
    'requested',
    user.name,
    `Emergency ${CONDITIONS[params.condition].label} (S${params.severity}, age ${params.ageBand}) requested at ${params.pickup.label}. Sent live to 108 Dispatcher.`
  );

  store.addToast({
    type: 'success',
    title: 'Ambulance requested',
    detail: 'Sent live to Dispatcher.',
  });

  return incident;
}

/**
 * Allows Patient / Family to cancel a mistaken request while still awaiting dispatch.
 */
export async function cancelEmergencyRequest(incidentId: string): Promise<void> {
  const store = useAppStore.getState();
  const incident = store.incidents.find((i) => i.id === incidentId);
  if (!incident) return;
  if (!['requested', 'matching', 'pre_alerted'].includes(incident.status)) {
    throw new Error('Cannot cancel after an ambulance has already been dispatched.');
  }

  const now = Date.now();
  const updated: Incident = {
    ...incident,
    status: 'closed',
    closedAt: now,
    updatedAt: now,
    lastRefusalReason: 'Cancelled by patient family',
  };
  await writeIncident(updated);
  await syncPublicTracking(incident.trackToken, 'closed', 'Request cancelled', 0);
  await logEvent(incident.id, 'closed', store.user?.name || 'Family', 'Request cancelled by patient family before dispatch.');
  store.addToast({ type: 'info', title: 'Request cancelled' });
}

/**
 * Crew 9-step lifecycle transitions (synced in realtime to Dispatcher Web, Hospital Web & Family Mobile).
 */
export async function updateCrewIncidentStatus(
  incidentId: string,
  status: IncidentStatus,
  extraDetail?: string,
  preserveLiveGps?: boolean
): Promise<void> {
  const store = useAppStore.getState();
  const incident = store.incidents.find((i) => i.id === incidentId);
  if (!incident) return;

  const actor = store.user?.name || 'Ambulance Crew';
  const now = Date.now();

  const timestampPatch: Partial<Incident> = {};
  if (status === 'acknowledged') timestampPatch.acknowledgedAt = now;
  if (status === 'at_pickup') timestampPatch.atPickupAt = now;
  if (status === 'onboard') timestampPatch.onboardAt = now;
  if (status === 'arrived') timestampPatch.arrivedAt = now;
  if (status === 'handover') timestampPatch.handoverAt = now;
  if (status === 'closed') timestampPatch.closedAt = now;

  // When patient boards or departs to hospital, clear stale pickup route & fetch real OSRM road route from live GPS
  let routePatch: Partial<Incident> = {};
  if (status === 'onboard' || status === 'enroute_hospital') {
    const amb = incident.crewId ? store.ambulances.find((a) => a.id === incident.crewId) : null;
    const hosp = incident.assignedHospitalId
      ? store.hospitals.find((h) => h.id === incident.assignedHospitalId)
      : null;
    if (amb && hosp) {
      const r = await fetchRoute(
        { lat: amb.lat, lng: amb.lng },
        { lat: hosp.lat, lng: hosp.lng }
      );
      routePatch = {
        pickupRouteGeoJson: null,
        pickupEtaSeconds: 0,
        routeGeoJson: r.geoJson,
        etaSeconds: r.durationSeconds,
      };
    } else {
      routePatch = { pickupRouteGeoJson: null, pickupEtaSeconds: 0 };
    }
  }

  const updated: Incident = {
    ...incident,
    ...timestampPatch,
    ...routePatch,
    status,
    updatedAt: now,
  };

  store.upsertIncident(updated);

  if (!store.isOnline) {
    store.enqueueCrewUpdate({
      id: generateId('q'),
      incidentId,
      kind: 'status',
      status,
      actor,
      ts: now,
    });
    store.addToast({
      type: 'warning',
      title: 'Queued offline',
      detail: `Step "${status}" will sync when back online.`,
    });
    return;
  }

  await writeIncident(updated);

  // Close any stale pending pre-alerts when incident closes
  if (status === 'closed') {
    await closePendingAlertsForIncident(incidentId, 'Incident closed');
  }

  if (incident.crewId) {
    const amb = store.ambulances.find((a) => a.id === incident.crewId);
    const ownsAmbulance = !amb?.activeIncidentId || amb.activeIncidentId === incident.id;
    const ambStatus =
      status === 'acknowledged' || status === 'enroute'
        ? 'enroute'
        : status === 'at_pickup'
        ? 'at_pickup'
        : status === 'onboard' || status === 'enroute_hospital'
        ? 'onboard'
        : status === 'arrived' || status === 'handover'
        ? 'at_hospital'
        : status === 'closed'
        ? 'available'
        : 'dispatched';

    if (status !== 'closed' || ownsAmbulance) {
      const shouldAnchorAtHospital =
        ['arrived', 'handover', 'closed'].includes(status) &&
        !(status === 'closed' && preserveLiveGps);
      const destHosp =
        shouldAnchorAtHospital && incident.assignedHospitalId
          ? store.hospitals.find((h) => h.id === incident.assignedHospitalId)
          : null;
      await updateAmbulanceDoc(incident.crewId, {
        status: ambStatus,
        activeIncidentId: status === 'closed' ? null : incident.id,
        updatedAt: now,
        ...(destHosp ? { lat: destHosp.lat, lng: destHosp.lng, area: destHosp.shortName } : {}),
      });
    }
  }

  await syncPublicTracking(
    incident.trackToken,
    status,
    incident.assignedHospitalName || 'Assigning hospital...',
    status === 'arrived' || status === 'handover' || status === 'closed'
      ? 0
      : updated.etaSeconds
  );

  const labelMap: Partial<Record<IncidentStatus, string>> = {
    acknowledged: 'Crew accepted assignment and is departing to pickup',
    at_pickup: 'Ambulance arrived at patient pickup location',
    onboard: 'Patient onboard ambulance — navigating to hospital',
    enroute_hospital: 'En route to hospital (live ETA synced)',
    arrived: 'Ambulance arrived at destination hospital ER bay',
    handover: 'Patient handover completed with receiving team',
    closed: 'Incident closed & archived with response metrics',
  };

  await logEvent(
    incidentId,
    status as IncidentEventType,
    actor,
    extraDetail || labelMap[status] || `Status updated to ${status.toUpperCase()}`
  );

  store.addToast({
    type: 'success',
    title: 'Status synced live',
    detail: labelMap[status] || status,
  });
}

/**
 * Crew "Hospital refused / no capacity" -> closes old hospital's alert,
 * computes alternate route from LIVE ambulance position when onboard/arrived,
 * and auto-reroutes to next best ready hospital.
 */
export async function rerouteIncident(params: {
  incidentId: string;
  excludedHospitalId: string;
  reason: string;
  trigger: 'hospital_decline' | 'crew_refusal';
}): Promise<MatchCandidate | null> {
  const store = useAppStore.getState();
  const incident = store.incidents.find((i) => i.id === params.incidentId);
  if (!incident) throw new Error(`Incident ${params.incidentId} not found`);

  const actor = store.user?.name || 'Crew';
  const oldHospitalName =
    store.hospitals.find((h) => h.id === params.excludedHospitalId)?.name ||
    incident.assignedHospitalName ||
    params.excludedHospitalId;

  // Close old hospital's pending alert so ER desk never sees a ghost card
  await closePendingAlertsForIncident(incident.id, params.reason, params.excludedHospitalId);

  const excludedHospitalIds = Array.from(
    new Set([...(incident.excludedHospitalIds || []), params.excludedHospitalId])
  );

  await logEvent(
    incident.id,
    params.trigger === 'hospital_decline' ? 'alert_declined' : 'refused',
    actor,
    `${oldHospitalName}: ${params.reason}`
  );

  // Use live ambulance GPS when patient is already onboard or at hospital
  const amb = incident.crewId ? store.ambulances.find((a) => a.id === incident.crewId) : null;
  const useAmbOrigin =
    amb && ['onboard', 'enroute_hospital', 'arrived'].includes(incident.status);
  const origin: PickupLocation = useAmbOrigin
    ? { lat: amb.lat, lng: amb.lng, label: `Ambulance (${amb.callsign})` }
    : incident.pickup;

  const nextCandidates = await computeTopCandidates({
    condition: incident.condition,
    pickup: origin,
    excludedHospitalIds,
  });

  const now = Date.now();
  if (nextCandidates.length === 0) {
    const updated: Incident = {
      ...incident,
      status: 'declined',
      assignedHospitalId: null,
      assignedHospitalName: 'Reassigning hospital...',
      excludedHospitalIds,
      candidates: [],
      updatedAt: now,
      lastRefusalReason: params.reason,
    };
    await writeIncident(updated);
    await syncPublicTracking(incident.trackToken, 'declined', 'Reassigning hospital...', incident.etaSeconds);
    store.addToast({
      type: 'error',
      title: 'No alternate hospital found',
      detail: 'Dispatcher alerted for manual reassignment.',
    });
    return null;
  }

  const best = nextCandidates[0];
  // Preserve operational step so an already-onboard crew never gets reset back to "Accept Assignment"
  const keptStatus: IncidentStatus = ['onboard', 'enroute_hospital', 'arrived', 'at_pickup', 'acknowledged'].includes(
    incident.status
  )
    ? incident.status
    : 'rerouted';

  const updated: Incident = {
    ...incident,
    status: keptStatus,
    assignedHospitalId: best.hospitalId,
    assignedHospitalName: best.hospitalName,
    excludedHospitalIds,
    candidates: nextCandidates,
    etaSeconds: best.etaSeconds,
    routeGeoJson: best.routeGeoJson,
    ...(useAmbOrigin ? { pickupRouteGeoJson: null, pickupEtaSeconds: 0 } : {}),
    updatedAt: now,
    rerouteCount: (incident.rerouteCount || 0) + 1,
    reroutedFromHospital: oldHospitalName,
    hospitalAlertStatus: 'sent',
    lastRefusalReason: params.reason,
    redirectionAvoided: true,
  };
  await writeIncident(updated);

  const newAlert: PreAlert = {
    id: generateId('alert'),
    hospitalId: best.hospitalId,
    incidentId: incident.id,
    condition: incident.condition,
    severity: incident.severity,
    ageBand: incident.ageBand,
    etaSeconds: best.etaSeconds,
    requiredTeam: CONDITIONS[incident.condition].requiredTeam,
    status: 'sent',
    ts: now,
  };
  await writeAlert(newAlert);

  await syncPublicTracking(incident.trackToken, 'rerouted', best.hospitalName, best.etaSeconds);

  await logEvent(
    incident.id,
    'rerouted',
    'Tayyar Engine',
    `Auto-rerouted from ${oldHospitalName} → ${best.hospitalName} (${Math.round(best.etaSeconds / 60)} min ETA)`
  );

  store.addToast({
    type: 'warning',
    title: 'Auto-rerouted live',
    detail: `New destination: ${best.hospitalName}`,
  });

  return best;
}

export async function flushQueuedCrewUpdates(): Promise<void> {
  const store = useAppStore.getState();
  if (!store.isOnline || store.queuedCrewUpdates.length === 0) return;

  const queue = [...store.queuedCrewUpdates];
  for (const item of queue) {
    try {
      if (item.kind === 'status' && item.status) {
        await updateCrewIncidentStatus(item.incidentId, item.status);
      } else if (item.kind === 'refuse') {
        const inc = useAppStore.getState().incidents.find((i) => i.id === item.incidentId);
        if (inc?.assignedHospitalId) {
          await rerouteIncident({
            incidentId: item.incidentId,
            excludedHospitalId: inc.assignedHospitalId,
            reason: item.reason || 'Hospital refused / no capacity (queued offline)',
            trigger: 'crew_refusal',
          });
        }
      }
      useAppStore.getState().removeQueuedCrewUpdate(item.id);
    } catch {
      // Keep in queue for retry
    }
  }
}
