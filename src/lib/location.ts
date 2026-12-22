import * as Location from 'expo-location';
import { DOMBIVLI_CENTER } from '@/constants/mumbai';

export interface GpsFix {
  lat: number;
  lng: number;
  label: string;
  granted: boolean;
  speedKmh?: number;
}

export interface LocationFallback {
  lat: number;
  lng: number;
  label: string;
}

export type GpsPermissionState = 'asking' | 'live' | 'denied' | 'unavailable';

/**
 * Requests foreground location permission and returns current GPS coordinates.
 * If denied or unavailable, falls back to the provided last-known location (e.g. last hospital)
 * before defaulting to Dombivli Station East.
 */
export async function requestCurrentLocation(
  fallback?: LocationFallback | null
): Promise<GpsFix> {
  const fb: LocationFallback = fallback || {
    lat: DOMBIVLI_CENTER.lat,
    lng: DOMBIVLI_CENTER.lng,
    label: 'Dombivli Station East (default)',
  };
  try {
    const { status } = await Location.requestForegroundPermissionsAsync();
    if (status !== 'granted') {
      return {
        lat: fb.lat,
        lng: fb.lng,
        label: fb.label,
        granted: false,
      };
    }

    const pos = await Location.getCurrentPositionAsync({
      accuracy: Location.Accuracy.Balanced,
    });

    let label = `Live GPS (${pos.coords.latitude.toFixed(4)}, ${pos.coords.longitude.toFixed(4)})`;
    try {
      const geo = await Location.reverseGeocodeAsync({
        latitude: pos.coords.latitude,
        longitude: pos.coords.longitude,
      });
      if (geo?.[0]) {
        const g = geo[0];
        const parts = [g.name || g.street, g.district || g.subregion || g.city].filter(Boolean);
        if (parts.length > 0) label = parts.join(', ');
      }
    } catch {
      // Keep coordinate label if reverse geocode unavailable
    }

    return {
      lat: pos.coords.latitude,
      lng: pos.coords.longitude,
      label,
      granted: true,
      speedKmh: pos.coords.speed && pos.coords.speed > 0 ? pos.coords.speed * 3.6 : 0,
    };
  } catch {
    return {
      lat: fb.lat,
      lng: fb.lng,
      label: fb.label,
      granted: false,
    };
  }
}

/**
 * Requests foreground GPS permission, immediately pushes an initial fix (so stationary
 * ambulances update right away), and streams live device GPS coordinates for Crew.
 * Returns an unsubscribe function.
 */
export async function watchLiveGps(
  onUpdate: (lat: number, lng: number, speedKmh: number) => void,
  onStatus?: (state: GpsPermissionState) => void
): Promise<() => void> {
  try {
    onStatus?.('asking');
    const { status } = await Location.requestForegroundPermissionsAsync();
    if (status !== 'granted') {
      onStatus?.('denied');
      return () => {};
    }

    // Grab one immediate fix so a parked ambulance updates its real location right away
    try {
      const initial = await Location.getCurrentPositionAsync({
        accuracy: Location.Accuracy.Balanced,
      });
      const speed =
        initial.coords.speed && initial.coords.speed > 0
          ? initial.coords.speed * 3.6
          : 0;
      onUpdate(initial.coords.latitude, initial.coords.longitude, speed);
      onStatus?.('live');
    } catch {
      // Continue to watcher even if single fix times out
    }

    const sub = await Location.watchPositionAsync(
      {
        accuracy: Location.Accuracy.High,
        timeInterval: 5000,
        distanceInterval: 15,
      },
      (pos) => {
        const speedKmh =
          pos.coords.speed && pos.coords.speed > 0 ? pos.coords.speed * 3.6 : 0;
        onStatus?.('live');
        onUpdate(pos.coords.latitude, pos.coords.longitude, speedKmh);
      }
    );

    return () => {
      try {
        sub.remove();
      } catch {
        // ignore
      }
    };
  } catch {
    onStatus?.('unavailable');
    return () => {};
  }
}
