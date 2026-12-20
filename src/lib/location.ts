import * as Location from 'expo-location';
import { DOMBIVLI_CENTER } from '@/constants/mumbai';

export interface GpsFix {
  lat: number;
  lng: number;
  label: string;
  granted: boolean;
  speedKmh?: number;
}

/**
 * Requests foreground location permission and returns current GPS coordinates.
 * Falls back cleanly to Dombivli Station East if permission is denied or GPS times out.
 */
export async function requestCurrentLocation(): Promise<GpsFix> {
  try {
    const { status } = await Location.requestForegroundPermissionsAsync();
    if (status !== 'granted') {
      return {
        lat: DOMBIVLI_CENTER.lat,
        lng: DOMBIVLI_CENTER.lng,
        label: 'Dombivli Station East (default)',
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
      lat: DOMBIVLI_CENTER.lat,
      lng: DOMBIVLI_CENTER.lng,
      label: 'Dombivli Station East (GPS unavailable)',
      granted: false,
    };
  }
}

/**
 * Watches live device GPS coordinates for Ambulance Crew streaming to Firestore.
 * Returns an unsubscribe function.
 */
export async function watchLiveGps(
  onUpdate: (lat: number, lng: number, speedKmh: number) => void
): Promise<() => void> {
  try {
    const { status } = await Location.requestForegroundPermissionsAsync();
    if (status !== 'granted') return () => {};

    const sub = await Location.watchPositionAsync(
      {
        accuracy: Location.Accuracy.High,
        timeInterval: 5000,
        distanceInterval: 15,
      },
      (pos) => {
        const speedKmh =
          pos.coords.speed && pos.coords.speed > 0 ? pos.coords.speed * 3.6 : 0;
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
    return () => {};
  }
}
