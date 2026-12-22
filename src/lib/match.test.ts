import { describe, expect, it } from 'vitest';
import {
  buildReasonLine,
  computeDataConfidence,
  computeReadinessScore,
  matchHospitals,
  passesHardFilter,
} from './match';
import { computeAdjustedEta, haversineRouteFallback } from './routing';
import { HospitalCapacity, HospitalWithCapacity } from '@/types';

const NOW = 1_760_000_000_000;

function makeCapacity(overrides: Partial<HospitalCapacity> = {}): HospitalCapacity {
  return {
    icuFree: 5,
    ventFree: 4,
    bloodByGroup: { 'O+': 10, 'O-': 2, 'A+': 8, 'A-': 1, 'B+': 8, 'B-': 1, 'AB+': 4, 'AB-': 1 },
    specialists: { cardiologist: 2, neurosurgeon: 2, trauma: 2, obstetric: 2 },
    erLoad: 30,
    updatedAt: NOW - 30_000,
    source: 'simulated',
    ...overrides,
  };
}

function makeHospital(
  id: string,
  overrides: Partial<HospitalWithCapacity['hospital']> = {},
  capOverrides: Partial<HospitalCapacity> = {}
): HospitalWithCapacity {
  return {
    hospital: {
      id,
      name: `Hospital ${id}`,
      shortName: id,
      type: 'private',
      lat: 19.04,
      lng: 72.84,
      area: 'Parel',
      capabilities: ['CT', 'cathlab', 'trauma', 'NICU', 'obstetric', 'ventilator'],
      feedStatus: 'live',
      ...overrides,
    },
    capacity: makeCapacity(capOverrides),
  };
}

describe('passesHardFilter', () => {
  it('filters stroke hospitals missing CT or neurosurgeon on duty', () => {
    const noCt = makeHospital('no-ct', { capabilities: ['cathlab', 'trauma'] });
    const noNeuro = makeHospital('no-neuro', {}, { specialists: { cardiologist: 2, neurosurgeon: 0, trauma: 2, obstetric: 2 } });
    const ready = makeHospital('ready');

    expect(passesHardFilter(noCt, 'stroke')).toBe(false);
    expect(passesHardFilter(noNeuro, 'stroke')).toBe(false);
    expect(passesHardFilter(ready, 'stroke')).toBe(true);
  });

  it('filters cardiac hospitals missing cathlab or cardiologist', () => {
    const noCath = makeHospital('no-cath', { capabilities: ['CT', 'trauma'] });
    const noCardio = makeHospital('no-cardio', {}, { specialists: { cardiologist: 0, neurosurgeon: 2, trauma: 2, obstetric: 2 } });
    const ready = makeHospital('ready');

    expect(passesHardFilter(noCath, 'cardiac')).toBe(false);
    expect(passesHardFilter(noCardio, 'cardiac')).toBe(false);
    expect(passesHardFilter(ready, 'cardiac')).toBe(true);
  });

  it('filters trauma hospitals with 0 ICU or 0 blood stock', () => {
    const noIcu = makeHospital('no-icu', {}, { icuFree: 0 });
    const noBlood = makeHospital('no-blood', {}, {
      bloodByGroup: { 'O+': 0, 'O-': 0, 'A+': 0, 'A-': 0, 'B+': 0, 'B-': 0, 'AB+': 0, 'AB-': 0 },
    });
    const ready = makeHospital('ready');

    expect(passesHardFilter(noIcu, 'trauma')).toBe(false);
    expect(passesHardFilter(noBlood, 'trauma')).toBe(false);
    expect(passesHardFilter(ready, 'trauma')).toBe(true);
  });

  it('filters obstetric hospitals missing NICU or obstetric capability', () => {
    const noNicu = makeHospital('no-nicu', { capabilities: ['obstetric', 'CT'] });
    const ready = makeHospital('ready');

    expect(passesHardFilter(noNicu, 'obstetric')).toBe(false);
    expect(passesHardFilter(ready, 'obstetric')).toBe(true);
  });

  it('allows feedStatus=none through as fallback when static capability matches', () => {
    const unverified = makeHospital('unverified', { feedStatus: 'none' }, { icuFree: 0 });
    expect(passesHardFilter(unverified, 'trauma')).toBe(true);
  });
});

describe('computeDataConfidence', () => {
  it('gives 100 for fresh live feed and decays over age', () => {
    expect(computeDataConfidence('live', NOW - 30_000, NOW)).toBe(100);
    const oldLive = computeDataConfidence('live', NOW - 15 * 60_000, NOW);
    expect(oldLive).toBeLessThan(100);
    expect(oldLive).toBeGreaterThanOrEqual(50);
  });

  it('caps feedStatus=none strictly at 40 (0.4)', () => {
    expect(computeDataConfidence('none', NOW, NOW)).toBe(40);
  });
});

describe('computeReadinessScore', () => {
  it('scores higher readiness for more specialists, more ICU, and lower ER load', () => {
    const high = makeCapacity({
      icuFree: 6,
      erLoad: 20,
      specialists: { cardiologist: 3, neurosurgeon: 3, trauma: 3, obstetric: 3 },
    });
    const low = makeCapacity({
      icuFree: 1,
      erLoad: 85,
      specialists: { cardiologist: 1, neurosurgeon: 1, trauma: 1, obstetric: 1 },
    });
    expect(computeReadinessScore('stroke', high, 'live')).toBeGreaterThan(
      computeReadinessScore('stroke', low, 'live')
    );
  });

  it('caps readiness at 22 when ICU beds are full and prints ICU FULL in reason', () => {
    const fullIcu = makeCapacity({
      icuFree: 0,
      erLoad: 15,
      specialists: { cardiologist: 4, neurosurgeon: 4, trauma: 4, obstetric: 4 },
    });
    expect(computeReadinessScore('cardiac', fullIcu, 'live')).toBeLessThanOrEqual(22);
    const reason = buildReasonLine({
      condition: 'cardiac',
      feedStatus: 'live',
      specialistCount: 4,
      icuFree: 0,
      etaSeconds: 300,
      monsoonPenaltyApplied: false,
    });
    expect(reason).toContain('ICU FULL');
  });
});

describe('matchHospitals', () => {
  const pickup = { lat: 19.0176, lng: 72.8428, label: 'Dadar TT' };

  it('ranks the ready hospital above a closer overloaded/unready hospital and returns top 3', () => {
    const nearestWeak = makeHospital(
      'nearest-weak',
      { lat: 19.02, lng: 72.845, feedStatus: 'simulated' },
      { icuFree: 1, erLoad: 90, specialists: { cardiologist: 1, neurosurgeon: 1, trauma: 1, obstetric: 1 } }
    );
    const readyOptimal = makeHospital(
      'ready-optimal',
      { lat: 19.035, lng: 72.84, feedStatus: 'live' },
      { icuFree: 8, erLoad: 25, specialists: { cardiologist: 3, neurosurgeon: 3, trauma: 3, obstetric: 3 } }
    );
    const fallbackNone = makeHospital(
      'fallback-none',
      { lat: 19.022, lng: 72.846, feedStatus: 'none' }
    );
    const extraGood = makeHospital(
      'extra-good',
      { lat: 19.05, lng: 72.835, feedStatus: 'live' },
      { icuFree: 5, erLoad: 40 }
    );

    const results = matchHospitals({
      condition: 'cardiac',
      pickup,
      hospitals: [nearestWeak, readyOptimal, fallbackNone, extraGood],
      now: NOW,
      topN: 3,
    });

    expect(results).toHaveLength(3);
    expect(results[0].hospitalId).toBe('ready-optimal');
    expect(results[0].reason).toContain('Cardiologist');
    expect(results[0].reason).toContain('ICU');

    // Verify exact weighted formula: 0.40*readiness + 0.35*eta + 0.15*dataConfidence + 0.10*load
    const top = results[0];
    const expected = Number(
      (
        0.4 * top.scores.readiness +
        0.35 * top.scores.etaScore +
        0.15 * top.scores.dataConfidence +
        0.1 * top.scores.loadScore
      ).toFixed(1)
    );
    expect(top.scores.total).toBe(expected);
  });

  it('flags feedStatus=none candidates as callToConfirm with dataConfidence=40', () => {
    const unverified = makeHospital('h-none', { feedStatus: 'none' });
    const results = matchHospitals({
      condition: 'stroke',
      pickup,
      hospitals: [unverified],
      now: NOW,
    });

    expect(results[0].callToConfirm).toBe(true);
    expect(results[0].scores.dataConfidence).toBe(40);
    expect(results[0].reason.toLowerCase()).toContain('call to confirm');
  });

  it('excludes refused/declined hospital IDs during reroute', () => {
    const h1 = makeHospital('h1', { lat: 19.02, lng: 72.845 });
    const h2 = makeHospital('h2', { lat: 19.035, lng: 72.84 });

    const results = matchHospitals({
      condition: 'trauma',
      pickup,
      hospitals: [h1, h2],
      excludedHospitalIds: ['h1'],
      now: NOW,
    });

    expect(results.map((r) => r.hospitalId)).not.toContain('h1');
    expect(results[0].hospitalId).toBe('h2');
  });
});

describe('routing helpers', () => {
  it('computes haversine fallback route at ~25 km/h', () => {
    const route = haversineRouteFallback(
      { lat: 19.0176, lng: 72.8428 },
      { lat: 19.0511, lng: 72.8292 }
    );
    expect(route.source).toBe('haversine');
    expect(route.distanceKm).toBeGreaterThan(3);
    expect(route.durationSeconds).toBeGreaterThan(300);
    expect(route.geoJson.coordinates.length).toBeGreaterThanOrEqual(2);
  });

  it('applies peak-hour (1.6x), night (0.8x), and monsoon flood zone penalty', () => {
    const from = { lat: 19.0079, lng: 72.8422 }; // Hindmata flood zone
    const to = { lat: 19.0371, lng: 72.8594 }; // Sion

    const normal = computeAdjustedEta(600, from, to, { timeOfDayMode: 'normal', monsoonMode: false });
    const peak = computeAdjustedEta(600, from, to, { timeOfDayMode: 'peak', monsoonMode: false });
    const night = computeAdjustedEta(600, from, to, { timeOfDayMode: 'night', monsoonMode: false });
    const monsoon = computeAdjustedEta(600, from, to, { timeOfDayMode: 'normal', monsoonMode: true });

    expect(normal.etaSeconds).toBe(600);
    expect(peak.etaSeconds).toBe(960);
    expect(night.etaSeconds).toBe(480);
    expect(monsoon.monsoonPenaltyApplied).toBe(true);
    expect(monsoon.etaSeconds).toBeGreaterThan(normal.etaSeconds);
  });
});
