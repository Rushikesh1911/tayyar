import { MUMBAI_FLOOD_ZONES } from '@/constants/mumbai';
import { GeoJsonLineString, TimeOfDayMode } from '@/types';

const OSRM_BASE = 'https://router.project-osrm.org/route/v1/driving';
const OSRM_TIMEOUT_MS = 3000;
const FALLBACK_SPEED_KMH = 25;

export interface RouteResult {
  durationSeconds: number;
  distanceKm: number;
  geoJson: GeoJsonLineString;
  source: 'osrm' | 'haversine';
}

export interface LatLng {
  lat: number;
  lng: number;
}

/**
 * Great-circle Haversine distance in kilometers.
 */
export function haversineDistanceKm(a: LatLng, b: LatLng): number {
  const R = 6371;
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const dLat = toRad(b.lat - a.lat);
  const dLng = toRad(b.lng - a.lng);
  const sinLat = Math.sin(dLat / 2);
  const sinLng = Math.sin(dLng / 2);
  const h =
    sinLat * sinLat +
    Math.cos(toRad(a.lat)) * Math.cos(toRad(b.lat)) * sinLng * sinLng;
  return 2 * R * Math.asin(Math.min(1, Math.sqrt(h)));
}

/**
 * Road-factor adjusted haversine fallback at 25 km/h average Mumbai traffic speed.
 */
export function haversineRouteFallback(from: LatLng, to: LatLng): RouteResult {
  const straightKm = haversineDistanceKm(from, to);
  const roadKm = Math.max(0.4, straightKm * 1.32); // Urban road curvature factor
  const durationSeconds = Math.round((roadKm / FALLBACK_SPEED_KMH) * 3600);

  // Build a lightly curved 3-point LineString so fallback routes look clean on map
  const midLat = (from.lat + to.lat) / 2;
  const midLng = (from.lng + to.lng) / 2;
  const geoJson: GeoJsonLineString = {
    type: 'LineString',
    coordinates: [
      [from.lng, from.lat],
      [midLng, midLat],
      [to.lng, to.lat],
    ],
  };

  return {
    durationSeconds,
    distanceKm: Number(roadKm.toFixed(2)),
    geoJson,
    source: 'haversine',
  };
}

/**
 * Fetches driving route from public OSRM demo server with a strict 3s timeout
 * and automatic haversine (25 km/h) fallback so the demo never breaks.
 */
export async function fetchRoute(from: LatLng, to: LatLng): Promise<RouteResult> {
  const url = `${OSRM_BASE}/${from.lng},${from.lat};${to.lng},${to.lat}?overview=full&geometries=geojson`;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), OSRM_TIMEOUT_MS);

  try {
    const res = await fetch(url, { signal: controller.signal });
    if (!res.ok) throw new Error(`OSRM HTTP ${res.status}`);
    const data = await res.json();
    const route = data?.routes?.[0];
    if (!route || typeof route.duration !== 'number' || !route.geometry?.coordinates?.length) {
      throw new Error('OSRM returned empty route');
    }

    return {
      durationSeconds: Math.max(60, Math.round(route.duration)),
      distanceKm: Number(((route.distance || 0) / 1000).toFixed(2)),
      geoJson: {
        type: 'LineString',
        coordinates: route.geometry.coordinates as [number, number][],
      },
      source: 'osrm',
    };
  } catch {
    return haversineRouteFallback(from, to);
  } finally {
    clearTimeout(timer);
  }
}

export function getTimeOfDayMultiplier(mode: TimeOfDayMode): number {
  switch (mode) {
    case 'peak':
      return 1.6;
    case 'night':
      return 0.8;
    case 'normal':
    default:
      return 1.0;
  }
}

/**
 * Checks whether pickup, destination, or any point along the route passes near
 * Mumbai's known flood-prone corridors (Hindmata, Kurla, Sion, Andheri subway).
 */
export function computeMonsoonPenalty(
  from: LatLng,
  to: LatLng,
  geoJson?: GeoJsonLineString | null
): { multiplier: number; zones: string[] } {
  const samplePoints: LatLng[] = [from, to];

  if (geoJson?.coordinates?.length) {
    const step = Math.max(1, Math.floor(geoJson.coordinates.length / 10));
    for (let i = 0; i < geoJson.coordinates.length; i += step) {
      const [lng, lat] = geoJson.coordinates[i];
      samplePoints.push({ lat, lng });
    }
  } else {
    samplePoints.push({
      lat: (from.lat + to.lat) / 2,
      lng: (from.lng + to.lng) / 2,
    });
  }

  let maxPenalty = 1.0;
  const hitZones: string[] = [];

  for (const zone of MUMBAI_FLOOD_ZONES) {
    const hit = samplePoints.some(
      (pt) => haversineDistanceKm(pt, { lat: zone.lat, lng: zone.lng }) <= zone.radiusKm
    );
    if (hit) {
      hitZones.push(zone.name);
      if (zone.penaltyMultiplier > maxPenalty) {
        maxPenalty = zone.penaltyMultiplier;
      }
    }
  }

  return { multiplier: maxPenalty, zones: hitZones };
}

export function computeAdjustedEta(
  baseDurationSeconds: number,
  from: LatLng,
  to: LatLng,
  options: {
    timeOfDayMode: TimeOfDayMode;
    monsoonMode: boolean;
    geoJson?: GeoJsonLineString | null;
  }
): {
  etaSeconds: number;
  monsoonPenaltyApplied: boolean;
  floodZonesHit: string[];
} {
  const todMultiplier = getTimeOfDayMultiplier(options.timeOfDayMode);
  const monsoon = options.monsoonMode
    ? computeMonsoonPenalty(from, to, options.geoJson)
    : { multiplier: 1.0, zones: [] };

  const etaSeconds = Math.max(
    60,
    Math.round(baseDurationSeconds * todMultiplier * monsoon.multiplier)
  );

  return {
    etaSeconds,
    monsoonPenaltyApplied: monsoon.zones.length > 0,
    floodZonesHit: monsoon.zones,
  };
}
