import React, { useEffect, useMemo } from 'react';
import { StyleSheet, View } from 'react-native';
import L from 'leaflet';
import {
  Circle,
  CircleMarker,
  MapContainer,
  Marker,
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
  bottomPadding?: number;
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
  bottomPadding = 48,
}: {
  fitPoints: [number, number][];
  bottomPadding?: number;
}) {
  const map = useMap();
  const key =
    fitPoints.map((p) => `${p[0].toFixed(3)},${p[1].toFixed(3)}`).slice(0, 4).join('|') +
    `|${bottomPadding}`;

  useEffect(() => {
    const raw = map as unknown as { _mapPane?: HTMLElement; _container?: HTMLElement };
    if (!raw || !raw._mapPane || !raw._container) return;
    try {
      map.stop();
      if (fitPoints.length >= 2) {
        map.fitBounds(fitPoints, {
          paddingTopLeft: [46, 62],
          paddingBottomRight: [46, Math.max(48, bottomPadding)],
          maxZoom: 15,
          animate: false,
        });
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

function splitRouteAtPoint(
  coords: [number, number][],
  pt: { lat: number; lng: number } | null
): { traveled: [number, number][]; remaining: [number, number][] } {
  if (!pt || coords.length < 3) {
    return { traveled: [], remaining: coords };
  }
  let bestIdx = 0;
  let bestDistSq = Infinity;
  for (let i = 0; i < coords.length; i++) {
    const dLat = coords[i][0] - pt.lat;
    const dLng = coords[i][1] - pt.lng;
    const dSq = dLat * dLat + dLng * dLng;
    if (dSq < bestDistSq) {
      bestDistSq = dSq;
      bestIdx = i;
    }
  }
  if (bestIdx <= 0 || bestDistSq > 0.0045 * 0.0045) {
    return { traveled: [], remaining: coords };
  }
  return {
    traveled: coords.slice(0, bestIdx + 1),
    remaining: [[pt.lat, pt.lng], ...coords.slice(bestIdx)],
  };
}

const AMB_DIV_ICON = L.divIcon({
  className: '',
  html: `<div style="width:38px;height:38px;border-radius:19px;background:rgba(14,165,233,0.18);border:2px solid #38BDF8;box-shadow:0 0 0 6px rgba(14,165,233,0.18),0 4px 14px rgba(0,0,0,0.6);display:flex;align-items:center;justify-content:center;">
    <svg width="24" height="24" viewBox="0 0 28 28" fill="none" xmlns="http://www.w3.org/2000/svg">
      <rect x="2.5" y="6" width="16" height="15" rx="3.5" fill="#F8FAFC" stroke="#0B0E11" stroke-width="1.5"/>
      <path d="M18.5 9h3.5a2 2 0 0 1 1.7.95L25.5 13v6a2 2 0 0 1-2 2h-5V9z" fill="#E2E8F0" stroke="#0B0E11" stroke-width="1.5"/>
      <rect x="19.5" y="10.8" width="4" height="3.2" rx="0.8" fill="#0EA5E9"/>
      <rect x="9" y="9" width="3" height="9" rx="0.7" fill="#DC2626"/>
      <rect x="6" y="12" width="9" height="3" rx="0.7" fill="#DC2626"/>
      <circle cx="7.5" cy="21" r="2.2" fill="#0B0E11" stroke="#F8FAFC" stroke-width="1"/>
      <circle cx="20.5" cy="21" r="2.2" fill="#0B0E11" stroke="#F8FAFC" stroke-width="1"/>
    </svg>
  </div>`,
  iconSize: [38, 38],
  iconAnchor: [19, 19],
});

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
  bottomPadding = 48,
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

  const pickupRouteSplit = useMemo(
    () => splitRouteAtPoint(pickupRouteLatLngs, ambulance),
    [pickupRouteLatLngs, ambulance?.lat, ambulance?.lng]
  );

  const hospRouteSplit = useMemo(
    () =>
      pickupRouteLatLngs.length < 2
        ? splitRouteAtPoint(routeLatLngs, ambulance)
        : { traveled: [], remaining: routeLatLngs },
    [routeLatLngs, pickupRouteLatLngs.length, ambulance?.lat, ambulance?.lng]
  );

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
        height === '100%'
          ? styles.wrapperFull
          : { height: typeof height === 'number' ? height : ('100%' as unknown as number) },
      ]}
    >
      <div
        className="tayyar-map-wrap"
        style={{
          width: '100%',
          height: '100%',
          borderRadius: height === '100%' ? 0 : radii.lg,
          overflow: 'hidden',
        }}
      >
        <MapContainer center={center} zoom={13} style={{ width: '100%', height: '100%' }} scrollWheelZoom>
          <TileLayer
            attribution='&copy; OpenStreetMap contributors'
            url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
          />

          <ClickCapture onMapClick={onMapClick} />
          <MapViewportSync fitPoints={fitPoints} bottomPadding={bottomPadding} />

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

          {pickupRouteSplit.traveled.length >= 2 ? (
            <Polyline
              positions={pickupRouteSplit.traveled}
              pathOptions={{ color: '#64748B', weight: 4, opacity: 0.72, dashArray: '6 6' }}
            />
          ) : null}
          {pickupRouteSplit.remaining.length >= 2 ? (
            <Polyline
              positions={pickupRouteSplit.remaining}
              pathOptions={{ color: '#38BDF8', weight: 4, opacity: 0.92, dashArray: '8 7' }}
            />
          ) : null}

          {hospRouteSplit.traveled.length >= 2 ? (
            <Polyline
              positions={hospRouteSplit.traveled}
              pathOptions={{ color: '#64748B', weight: 4.5, opacity: 0.78 }}
            />
          ) : null}
          {hospRouteSplit.remaining.length >= 2 ? (
            <>
              <Polyline positions={hospRouteSplit.remaining} pathOptions={{ color: '#14B8A6', weight: 9, opacity: 0.24 }} />
              <Polyline positions={hospRouteSplit.remaining} pathOptions={{ color: '#2DD4BF', weight: 4.5, opacity: 0.96 }} />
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
              radius={9}
              pathOptions={{ color: '#FFFFFF', weight: 2.5, fillColor: '#DC2626', fillOpacity: 1 }}
            >
              <Tooltip direction="top" offset={[0, -10]} opacity={0.96}>
                <span style={{ fontSize: 11, fontWeight: 600 }}>Pickup: {pickup.label}</span>
              </Tooltip>
            </CircleMarker>
          ) : null}

          {ambulance ? (
            <Marker position={[ambulance.lat, ambulance.lng]} icon={AMB_DIV_ICON} zIndexOffset={500}>
              <Tooltip direction="top" offset={[0, -20]} opacity={0.96}>
                <span style={{ fontSize: 11, fontWeight: 600 }}>Amb {ambulance.callsign}</span>
              </Tooltip>
            </Marker>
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
  wrapperFull: {
    flex: 1,
    borderRadius: 0,
    borderWidth: 0,
  },
});
