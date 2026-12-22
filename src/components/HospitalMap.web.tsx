import React, { useEffect, useMemo } from 'react';
import { StyleSheet, View } from 'react-native';
import {
  Circle,
  CircleMarker,
  MapContainer,
  Polyline,
  Popup,
  TileLayer,
  Tooltip,
  useMap,
  useMapEvents,
} from 'react-leaflet';
import 'leaflet/dist/leaflet.css';
import { DOMBIVLI_CENTER, MUMBAI_FLOOD_ZONES } from '@/constants/mumbai';
import { colors, getReadinessColor, radii } from '@/constants/theme';
import { computeGeneralReadiness } from '@/lib/match';
import { GeoJsonLineString, HospitalWithCapacity, PickupLocation } from '@/types';
import type { AmbulanceMarker } from './HospitalMap';

export interface HospitalMapProps {
  hospitals?: HospitalWithCapacity[];
  pickup?: PickupLocation | null;
  ambulance?: AmbulanceMarker | null;
  selectedHospitalId?: string | null;
  candidateIds?: string[];
  excludedHospitalIds?: string[];
  routeGeoJson?: GeoJsonLineString | null;
  pickupRouteGeoJson?: GeoJsonLineString | null;
  monsoonMode?: boolean;
  onMapClick?: (lat: number, lng: number) => void;
  onSelectHospital?: (hospitalId: string) => void;
  height?: number | string;
}

function ensureMapDarkStyles() {
  if (typeof document === 'undefined') return;
  if (document.getElementById('tayyar-leaflet-dark')) return;
  const style = document.createElement('style');
  style.id = 'tayyar-leaflet-dark';
  style.textContent = `
    .tayyar-map-wrap .leaflet-container {
      background: #0B0F14;
      font-family: Inter, -apple-system, BlinkMacSystemFont, sans-serif;
    }
    .tayyar-map-wrap .leaflet-tile-pane {
      filter: brightness(0.68) invert(1) contrast(2.2) hue-rotate(195deg) saturate(0.28) brightness(0.72);
    }
    .tayyar-map-wrap .leaflet-popup-content-wrapper {
      background: #141C27;
      color: #F1F5F9;
      border: 1px solid #2E3F57;
      border-radius: 10px;
      box-shadow: 0 12px 28px rgba(0,0,0,0.55);
    }
    .tayyar-map-wrap .leaflet-popup-tip { background: #141C27; }
    .tayyar-map-wrap .leaflet-control-attribution {
      background: rgba(9, 13, 18, 0.78) !important;
      color: #64748B !important;
      font-size: 9.5px !important;
    }
    .tayyar-map-wrap .leaflet-control-attribution a { color: #94A3B8 !important; }
  `;
  document.head.appendChild(style);
}

function ClickCapture({ onMapClick }: { onMapClick?: (lat: number, lng: number) => void }) {
  useMapEvents({
    click(e) {
      onMapClick?.(e.latlng.lat, e.latlng.lng);
    },
  });
  return null;
}

function MapViewportSync({
  fitPoints,
}: {
  fitPoints: [number, number][];
}) {
  const map = useMap();
  const key = fitPoints.map((p) => `${p[0].toFixed(3)},${p[1].toFixed(3)}`).slice(0, 4).join('|');

  useEffect(() => {
    const raw = map as unknown as { _mapPane?: HTMLElement; _container?: HTMLElement };
    if (!raw || !raw._mapPane || !raw._container) return;
    try {
      map.stop();
      if (fitPoints.length >= 2) {
        map.fitBounds(fitPoints, { padding: [46, 46], maxZoom: 15, animate: false });
      } else if (fitPoints.length === 1) {
        map.setView(fitPoints[0], 14, { animate: false });
      }
    } catch {
      // Ignore Leaflet pan/zoom race if container unmounts mid-transition
    }
    return () => {
      try {
        map.stop();
      } catch {
        // ignore
      }
    };
  }, [map, key]);

  return null;
}

export function HospitalMap({
  hospitals = [],
  pickup = null,
  ambulance = null,
  selectedHospitalId = null,
  candidateIds = [],
  excludedHospitalIds = [],
  routeGeoJson = null,
  pickupRouteGeoJson = null,
  monsoonMode = false,
  onMapClick,
  onSelectHospital,
  height = 420,
}: HospitalMapProps) {
  useEffect(() => {
    ensureMapDarkStyles();
  }, []);

  const routeLatLngs = useMemo<[number, number][]>(() => {
    if (!routeGeoJson?.coordinates?.length) return [];
    return routeGeoJson.coordinates.map(([lng, lat]) => [lat, lng]);
  }, [routeGeoJson]);

  const pickupRouteLatLngs = useMemo<[number, number][]>(() => {
    if (!pickupRouteGeoJson?.coordinates?.length) return [];
    return pickupRouteGeoJson.coordinates.map(([lng, lat]) => [lat, lng]);
  }, [pickupRouteGeoJson]);

  const fitPoints = useMemo<[number, number][]>(() => {
    const pts: [number, number][] = [];
    if (pickup) pts.push([pickup.lat, pickup.lng]);
    if (ambulance) pts.push([ambulance.lat, ambulance.lng]);
    if (routeLatLngs.length >= 2) pts.push(routeLatLngs[0], routeLatLngs[routeLatLngs.length - 1]);
    return pts;
  }, [pickup, ambulance, routeLatLngs]);

  const candidateSet = useMemo(() => new Set(candidateIds), [candidateIds]);
  const excludedSet = useMemo(() => new Set(excludedHospitalIds), [excludedHospitalIds]);

  const center: [number, number] = pickup
    ? [pickup.lat, pickup.lng]
    : [DOMBIVLI_CENTER.lat, DOMBIVLI_CENTER.lng];

  return (
    <View
      style={[
        styles.wrapper,
        { height: typeof height === 'number' ? height : ('100%' as unknown as number) },
      ]}
    >
      <div
        className="tayyar-map-wrap"
        style={{ width: '100%', height: '100%', borderRadius: radii.lg, overflow: 'hidden' }}
      >
        <MapContainer center={center} zoom={13} style={{ width: '100%', height: '100%' }} scrollWheelZoom>
          <TileLayer
            attribution='&copy; OpenStreetMap contributors'
            url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
          />

          <ClickCapture onMapClick={onMapClick} />
          <MapViewportSync fitPoints={fitPoints} />

          {monsoonMode
            ? MUMBAI_FLOOD_ZONES.map((z) => (
                <Circle
                  key={z.id}
                  center={[z.lat, z.lng]}
                  radius={z.radiusKm * 1000}
                  pathOptions={{
                    color: '#38BDF8',
                    fillColor: '#0EA5E9',
                    fillOpacity: 0.2,
                    weight: 1.5,
                    dashArray: '6 5',
                  }}
                >
                  <Tooltip direction="center" opacity={0.9}>
                    <div style={{ fontSize: 11, fontWeight: 600 }}>Flood Zone: {z.name}</div>
                  </Tooltip>
                </Circle>
              ))
            : null}

          {pickupRouteLatLngs.length >= 2 ? (
            <Polyline
              positions={pickupRouteLatLngs}
              pathOptions={{ color: '#38BDF8', weight: 4, opacity: 0.9, dashArray: '8 7' }}
            />
          ) : null}

          {routeLatLngs.length >= 2 ? (
            <>
              <Polyline positions={routeLatLngs} pathOptions={{ color: '#14B8A6', weight: 9, opacity: 0.22 }} />
              <Polyline positions={routeLatLngs} pathOptions={{ color: '#2DD4BF', weight: 4.5, opacity: 0.96 }} />
            </>
          ) : null}

          {hospitals.map((entry) => {
            const { hospital, capacity } = entry;
            const readiness = computeGeneralReadiness(entry);
            const isSelected = hospital.id === selectedHospitalId;
            const isCandidate = candidateSet.has(hospital.id);
            const isExcluded = excludedSet.has(hospital.id);
            const fill = isExcluded ? '#475569' : getReadinessColor(readiness, hospital.feedStatus);

            return (
              <CircleMarker
                key={hospital.id}
                center={[hospital.lat, hospital.lng]}
                radius={isSelected ? 12 : isCandidate ? 9.5 : 7}
                pathOptions={{
                  color: isSelected ? '#FFFFFF' : isCandidate ? '#2DD4BF' : isExcluded ? '#EF4444' : '#090D12',
                  weight: isSelected ? 3 : isCandidate ? 2.5 : 1.5,
                  fillColor: fill,
                  fillOpacity: isExcluded ? 0.45 : 0.94,
                }}
                eventHandlers={{ click: () => onSelectHospital?.(hospital.id) }}
              >
                <Popup>
                  <div style={{ minWidth: 185, lineHeight: 1.45 }}>
                    <div style={{ fontWeight: 700, fontSize: 13, color: '#F1F5F9' }}>{hospital.shortName}</div>
                    <div style={{ fontSize: 11, color: '#94A3B8', marginBottom: 6 }}>
                      {hospital.area} • {hospital.type} •{' '}
                      <span style={{ color: fill, fontWeight: 600 }}>
                        {hospital.feedStatus === 'none' ? 'Call to confirm' : `Readiness ${readiness}`}
                      </span>
                    </div>
                    {hospital.feedStatus !== 'none' ? (
                      <div style={{ fontSize: 11.5, color: '#CBD5E1' }}>
                        <div>ICU free: <b>{capacity.icuFree}</b> • Vent: <b>{capacity.ventFree}</b></div>
                        <div>ER load: <b>{capacity.erLoad}%</b></div>
                      </div>
                    ) : (
                      <div style={{ fontSize: 11, color: '#F87171', fontWeight: 600 }}>
                        No live feed — call {hospital.phone || 'desk'}
                      </div>
                    )}
                  </div>
                </Popup>
              </CircleMarker>
            );
          })}

          {pickup ? (
            <CircleMarker
              center={[pickup.lat, pickup.lng]}
              radius={10}
              pathOptions={{ color: '#FFFFFF', weight: 3, fillColor: '#EF4444', fillOpacity: 1 }}
            >
              <Tooltip permanent direction="top" offset={[0, -10]}>
                <span style={{ fontSize: 11, fontWeight: 700 }}>Patient: {pickup.label}</span>
              </Tooltip>
            </CircleMarker>
          ) : null}

          {ambulance ? (
            <CircleMarker
              center={[ambulance.lat, ambulance.lng]}
              radius={11}
              pathOptions={{ color: '#FFFFFF', weight: 3, fillColor: '#0EA5E9', fillOpacity: 1 }}
            >
              <Tooltip permanent direction="top" offset={[0, -12]}>
                <span style={{ fontSize: 11, fontWeight: 700 }}>Amb {ambulance.callsign}</span>
              </Tooltip>
            </CircleMarker>
          ) : null}
        </MapContainer>
      </div>
    </View>
  );
}

const styles = StyleSheet.create({
  wrapper: {
    width: '100%',
    minHeight: 300,
    borderRadius: radii.lg,
    borderWidth: 1,
    borderColor: colors.surfaceBorder,
    overflow: 'hidden',
    backgroundColor: '#0B0F14',
  },
});
