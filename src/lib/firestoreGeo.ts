import { GeoJsonLineString, Incident, MatchCandidate } from '@/types';

function parseGeo(raw: unknown): GeoJsonLineString | null {
  if (!raw) return null;
  if (typeof raw === 'string') {
    try {
      const parsed = JSON.parse(raw);
      if (parsed?.type === 'LineString' && Array.isArray(parsed.coordinates)) {
        return parsed as GeoJsonLineString;
      }
      return null;
    } catch {
      return null;
    }
  }
  if (
    typeof raw === 'object' &&
    (raw as GeoJsonLineString).type === 'LineString' &&
    Array.isArray((raw as GeoJsonLineString).coordinates)
  ) {
    return raw as GeoJsonLineString;
  }
  return null;
}

/**
 * Strips `undefined` keys so Firestore never rejects writes.
 */
function stripUndefined<T>(obj: T): T {
  if (Array.isArray(obj)) {
    return obj.map((item) => stripUndefined(item)) as unknown as T;
  }
  if (obj && typeof obj === 'object') {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(obj)) {
      if (v !== undefined) {
        out[k] = stripUndefined(v);
      }
    }
    return out as T;
  }
  return obj;
}

/**
 * Converts an Incident into a Firestore-safe document (NO nested arrays, NO undefined values).
 * GeoJSON LineStrings are stored as compact JSON strings (`routeGeoJsonStr`, `pickupRouteGeoJsonStr`),
 * and candidate routes are stored compactly without nested coordinate arrays.
 */
export function serializeIncidentForFirestore(incident: Incident): Record<string, unknown> {
  const {
    routeGeoJson,
    pickupRouteGeoJson,
    candidates,
    ...rest
  } = incident;

  const safeCandidates = (candidates || []).map((c) => {
    const { routeGeoJson: cRoute, ...cRest } = c;
    return {
      ...cRest,
      ...(cRoute ? { routeGeoJsonStr: JSON.stringify(cRoute) } : {}),
    };
  });

  return stripUndefined({
    ...rest,
    routeGeoJson: null,
    pickupRouteGeoJson: null,
    routeGeoJsonStr: routeGeoJson ? JSON.stringify(routeGeoJson) : null,
    pickupRouteGeoJsonStr: pickupRouteGeoJson ? JSON.stringify(pickupRouteGeoJson) : null,
    candidates: safeCandidates,
  });
}

/**
 * Hydrates a Firestore Incident document back into clean TypeScript objects
 * with full GeoJSON LineStrings. Works seamlessly for both new stringified docs
 * and legacy objects.
 */
export function deserializeIncidentFromFirestore(
  id: string,
  data: Record<string, unknown>
): Incident {
  const rawCandidates = Array.isArray(data.candidates) ? data.candidates : [];
  const candidates: MatchCandidate[] = rawCandidates.map((c: Record<string, unknown>) => {
    const { routeGeoJsonStr, ...cRest } = c;
    const geo = parseGeo(routeGeoJsonStr ?? c.routeGeoJson) || {
      type: 'LineString' as const,
      coordinates: [],
    };
    return {
      ...(cRest as Omit<MatchCandidate, 'routeGeoJson'>),
      routeGeoJson: geo,
    };
  });

  return {
    ...(data as unknown as Incident),
    id,
    candidates,
    routeGeoJson: parseGeo(data.routeGeoJsonStr ?? data.routeGeoJson),
    pickupRouteGeoJson: parseGeo(data.pickupRouteGeoJsonStr ?? data.pickupRouteGeoJson),
  };
}
