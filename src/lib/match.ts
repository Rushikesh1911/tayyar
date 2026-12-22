import { CONDITIONS } from '@/constants/conditions';
import {
  Condition,
  HospitalCapacity,
  HospitalWithCapacity,
  MatchCandidate,
  PickupLocation,
  TimeOfDayMode,
} from '@/types';
import { computeAdjustedEta, haversineRouteFallback, RouteResult } from './routing';

export interface MatchOptions {
  condition: Condition;
  pickup: PickupLocation;
  hospitals: HospitalWithCapacity[];
  excludedHospitalIds?: string[];
  timeOfDayMode?: TimeOfDayMode;
  monsoonMode?: boolean;
  /** Optional pre-fetched route map keyed by hospitalId (e.g. from OSRM). Falls back to haversine. */
  routesByHospitalId?: Record<string, RouteResult>;
  now?: number;
  topN?: number;
}

export function getTotalBloodUnits(capacity: HospitalCapacity): number {
  return Object.values(capacity.bloodByGroup || {}).reduce((acc, v) => acc + Math.max(0, v || 0), 0);
}

/**
 * Hard filter: checks required capabilities, specialist availability, ICU/blood rules per condition.
 *
 * Rules:
 * - stroke: CT capability + neurosurgeon/neurologist on duty
 * - cardiac: cathlab capability + cardiologist on duty
 * - trauma: trauma capability + trauma specialist on duty + ICU > 0 + blood > 0
 * - obstetric: obstetric + NICU capabilities + obstetrician on duty
 *
 * Hospitals with feedStatus === 'none' still must hold the static capability,
 * because live counts are unverified ("Call to confirm").
 */
export function passesHardFilter(
  entry: HospitalWithCapacity,
  condition: Condition
): boolean {
  const { hospital, capacity } = entry;
  const config = CONDITIONS[condition];

  // Must possess all static required capabilities
  for (const cap of config.requiredCapabilities) {
    if (!hospital.capabilities.includes(cap)) {
      return false;
    }
  }

  // If hospital has no live/simulated feed, allow it through as a "Call to confirm" fallback
  // with heavily capped dataConfidence so verified hospitals rank higher when available.
  if (hospital.feedStatus === 'none') {
    return true;
  }

  const bloodTotal = getTotalBloodUnits(capacity);

  switch (condition) {
    case 'stroke':
      return capacity.specialists.neurosurgeon > 0;
    case 'cardiac':
      return capacity.specialists.cardiologist > 0;
    case 'trauma':
      return (
        capacity.specialists.trauma > 0 &&
        capacity.icuFree > 0 &&
        bloodTotal > 0
      );
    case 'obstetric':
      return capacity.specialists.obstetric > 0;
    default:
      return false;
  }
}

/**
 * Computes readiness score (0-100) weighted by condition.
 * e.g. stroke: specialist 0.5, ICU 0.3, ER load 0.2
 */
export function computeReadinessScore(
  condition: Condition,
  capacity: HospitalCapacity,
  feedStatus: 'live' | 'simulated' | 'none'
): number {
  if (feedStatus === 'none') {
    // Unknown real-time status: neutral-conservative prior
    return 35;
  }

  const config = CONDITIONS[condition];
  const w = config.readinessWeights;

  const specialistCount = capacity.specialists[config.specialistKey] || 0;
  const specialistScore = Math.min(100, specialistCount * 40); // 1 -> 40, 2 -> 80, 3+ -> 100
  const icuScore = Math.min(100, (capacity.icuFree / 6) * 100);
  const erScore = Math.max(0, Math.min(100, 100 - capacity.erLoad));

  let score =
    w.specialist * specialistScore +
    w.icu * icuScore +
    w.erLoad * erScore;

  if (w.blood) {
    const bloodTotal = getTotalBloodUnits(capacity);
    const bloodScore = Math.min(100, (bloodTotal / 40) * 100);
    score += w.blood * bloodScore;
  }

  if (w.vent) {
    const ventScore = Math.min(100, (capacity.ventFree / 6) * 100);
    score += w.vent * ventScore;
  }

  // Strongly penalize full-ICU hospitals for critical non-trauma cases (cardiac/stroke/obstetric)
  if (capacity.icuFree <= 0) {
    score = Math.min(score, 22);
  }

  return Math.round(Math.max(0, Math.min(100, score)));
}

/**
 * Computes data confidence score (0-100).
 * - feedStatus 'live': 100, decays gently with feed age (floor 50).
 * - feedStatus 'simulated': starts at 80, decays with feed age (floor 45).
 * - feedStatus 'none': capped at 40 (0.40) and flagged "Call to confirm".
 */
export function computeDataConfidence(
  feedStatus: 'live' | 'simulated' | 'none',
  updatedAt: number,
  now: number
): number {
  if (feedStatus === 'none') {
    return 40; // Strictly capped at 0.4
  }

  const ageMinutes = Math.max(0, (now - updatedAt) / 60000);
  const base = feedStatus === 'live' ? 100 : 82;

  // Decay: -2 points per minute after 2 min grace window
  const decay = ageMinutes <= 2 ? 0 : (ageMinutes - 2) * 2.2;
  const floor = feedStatus === 'live' ? 50 : 45;
  return Math.round(Math.max(floor, Math.min(100, base - decay)));
}

/**
 * Quick single-hospital readiness score for coloring map markers & heatmaps.
 */
export function computeGeneralReadiness(entry: HospitalWithCapacity): number {
  if (entry.hospital.feedStatus === 'none') return 35;
  const { capacity } = entry;
  const specTotal =
    capacity.specialists.cardiologist +
    capacity.specialists.neurosurgeon +
    capacity.specialists.trauma +
    capacity.specialists.obstetric;
  const specScore = Math.min(100, (specTotal / 6) * 100);
  const icuScore = Math.min(100, (capacity.icuFree / 6) * 100);
  const ventScore = Math.min(100, (capacity.ventFree / 6) * 100);
  const erScore = Math.max(0, Math.min(100, 100 - capacity.erLoad));

  return Math.round(0.35 * specScore + 0.3 * icuScore + 0.15 * ventScore + 0.2 * erScore);
}

/**
 * Builds concise one-line human explanation for dispatcher decision support.
 * e.g. "Cardiologist on duty, ICU 4 free, 11 min"
 */
export function buildReasonLine(params: {
  condition: Condition;
  feedStatus: 'live' | 'simulated' | 'none';
  specialistCount: number;
  icuFree: number;
  etaSeconds: number;
  monsoonPenaltyApplied: boolean;
}): string {
  const etaMins = Math.max(1, Math.round(params.etaSeconds / 60));
  const monsoonNote = params.monsoonPenaltyApplied ? ' (flood detour)' : '';

  if (params.feedStatus === 'none') {
    return `No live feed — call to confirm beds, ~${etaMins} min${monsoonNote}`;
  }

  const label = CONDITIONS[params.condition].specialistLabel;
  const specText =
    params.specialistCount > 0
      ? `${params.specialistCount} ${label}${params.specialistCount > 1 && !label.endsWith('Team') ? 's' : ''} on duty`
      : `No ${label.toLowerCase()}`;

  const icuNote = params.icuFree <= 0 ? 'ICU FULL' : `ICU ${params.icuFree} free`;
  return `${specText}, ${icuNote}, ${etaMins} min${monsoonNote}`;
}

/**
 * Pure, deterministic matching engine.
 * Score (0-100) = 0.40 * readiness + 0.35 * etaScore + 0.15 * dataConfidence + 0.10 * loadScore
 * Returns top N (default 3) ranked candidates with full breakdown & reason string.
 */
export function matchHospitals(options: MatchOptions): MatchCandidate[] {
  const {
    condition,
    pickup,
    hospitals,
    excludedHospitalIds = [],
    timeOfDayMode = 'normal',
    monsoonMode = false,
    routesByHospitalId = {},
    now = Date.now(),
    topN = 3,
  } = options;

  const excludedSet = new Set(excludedHospitalIds);
  const config = CONDITIONS[condition];

  // Step 1: Exclude refused/declined hospitals + apply hard clinical filters
  const eligible = hospitals.filter(
    (entry) =>
      !excludedSet.has(entry.hospital.id) &&
      passesHardFilter(entry, condition)
  );

  if (eligible.length === 0) return [];

  // Step 2: Compute routes & adjusted ETAs for all eligible hospitals
  const prelim = eligible.map((entry) => {
    const route =
      routesByHospitalId[entry.hospital.id] ||
      haversineRouteFallback(pickup, { lat: entry.hospital.lat, lng: entry.hospital.lng });

    const etaCalc = computeAdjustedEta(
      route.durationSeconds,
      pickup,
      { lat: entry.hospital.lat, lng: entry.hospital.lng },
      {
        timeOfDayMode,
        monsoonMode,
        geoJson: route.geoJson,
      }
    );

    const readiness = computeReadinessScore(
      condition,
      entry.capacity,
      entry.hospital.feedStatus
    );
    const dataConfidence = computeDataConfidence(
      entry.hospital.feedStatus,
      entry.capacity.updatedAt,
      now
    );
    const loadScore =
      entry.hospital.feedStatus === 'none'
        ? 45
        : Math.round(Math.max(0, Math.min(100, 100 - entry.capacity.erLoad)));

    return {
      entry,
      route,
      etaSeconds: etaCalc.etaSeconds,
      monsoonPenaltyApplied: etaCalc.monsoonPenaltyApplied,
      readiness,
      dataConfidence,
      loadScore,
    };
  });

  // Step 3: Normalize etaScore (0-100) across candidates
  const etas = prelim.map((p) => p.etaSeconds);
  const minEta = Math.min(...etas);
  const maxEta = Math.max(...etas);
  const etaRange = maxEta - minEta;

  const candidates: MatchCandidate[] = prelim.map((p) => {
    const etaScore =
      etaRange === 0
        ? 100
        : Math.round(Math.max(0, Math.min(100, ((maxEta - p.etaSeconds) / etaRange) * 100)));

    const total = Number(
      (
        0.4 * p.readiness +
        0.35 * etaScore +
        0.15 * p.dataConfidence +
        0.1 * p.loadScore
      ).toFixed(1)
    );

    const specialistCount = p.entry.capacity.specialists[config.specialistKey] || 0;
    const bloodTotal = getTotalBloodUnits(p.entry.capacity);

    return {
      hospitalId: p.entry.hospital.id,
      hospitalName: p.entry.hospital.name,
      hospitalType: p.entry.hospital.type,
      area: p.entry.hospital.area,
      feedStatus: p.entry.hospital.feedStatus,
      callToConfirm: p.entry.hospital.feedStatus === 'none',
      isSimulated:
        p.entry.hospital.feedStatus === 'simulated' ||
        p.entry.capacity.source === 'simulated',
      etaSeconds: p.etaSeconds,
      baseEtaSeconds: p.route.durationSeconds,
      distanceKm: p.route.distanceKm,
      monsoonPenaltyApplied: p.monsoonPenaltyApplied,
      routeSource: p.route.source,
      routeGeoJson: p.route.geoJson,
      scores: {
        total,
        readiness: p.readiness,
        etaScore,
        dataConfidence: p.dataConfidence,
        loadScore: p.loadScore,
      },
      reason: buildReasonLine({
        condition,
        feedStatus: p.entry.hospital.feedStatus,
        specialistCount,
        icuFree: p.entry.capacity.icuFree,
        etaSeconds: p.etaSeconds,
        monsoonPenaltyApplied: p.monsoonPenaltyApplied,
      }),
      icuFree: p.entry.capacity.icuFree,
      ventFree: p.entry.capacity.ventFree,
      erLoad: p.entry.capacity.erLoad,
      specialistCount,
      bloodTotal,
    };
  });

  // Sort descending by total score, tie-break by lower ETA
  candidates.sort((a, b) => {
    if (b.scores.total !== a.scores.total) return b.scores.total - a.scores.total;
    return a.etaSeconds - b.etaSeconds;
  });

  return candidates.slice(0, topN);
}
