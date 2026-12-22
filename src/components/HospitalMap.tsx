import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { ComponentType } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';
import { WebView, WebViewMessageEvent } from 'react-native-webview';
import { DOMBIVLI_CENTER, MUMBAI_FLOOD_ZONES } from '@/constants/mumbai';
import { colors, getReadinessColor, radii } from '@/constants/theme';
import { computeGeneralReadiness } from '@/lib/match';
import { GeoJsonLineString, HospitalWithCapacity, PickupLocation } from '@/types';

const TypedWebView = WebView as unknown as ComponentType<Record<string, unknown>>;

export interface AmbulanceMarker {
  id: string;
  callsign: string;
  lat: number;
  lng: number;
  status?: string;
}

export interface HospitalMapProps {
  hospitals?: HospitalWithCapacity[];
  pickup?: PickupLocation | null;
  ambulance?: AmbulanceMarker | null;
  selectedHospitalId?: string | null;
  candidateIds?: string[];
  excludedHospitalIds?: string[];
  routeGeoJson?: GeoJsonLineString | null; // Patient -> Hospital
  pickupRouteGeoJson?: GeoJsonLineString | null; // Ambulance -> Patient
  monsoonMode?: boolean;
  onMapClick?: (lat: number, lng: number) => void;
  onSelectHospital?: (hospitalId: string) => void;
  height?: number | string;
  /** Extra bottom padding in px so fitBounds frames routes above a bottom sheet */
  bottomPadding?: number;
}

interface SerializedHospital {
  id: string;
  shortName: string;
  area: string;
  type: string;
  lat: number;
  lng: number;
  feedStatus: string;
  phone?: string;
  readiness: number;
  color: string;
  icuFree: number;
  ventFree: number;
  erLoad: number;
  specs: string;
}

interface MapPayload {
  hospitals: SerializedHospital[];
  pickup: PickupLocation | null;
  ambulance: AmbulanceMarker | null;
  selectedHospitalId: string | null;
  candidateIds: string[];
  excludedHospitalIds: string[];
  routeCoords: [number, number][];
  pickupRouteCoords: [number, number][];
  monsoonMode: boolean;
  bottomPadding: number;
}

const LEAFLET_HTML = `<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0, maximum-scale=1.0, user-scalable=no" />
  <link rel="stylesheet" href="https://unpkg.com/leaflet@1.9.4/dist/leaflet.css" />
  <script src="https://unpkg.com/leaflet@1.9.4/dist/leaflet.js"></script>
  <style>
    html, body, #map {
      margin: 0;
      padding: 0;
      width: 100%;
      height: 100%;
      background: #0B0F14;
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
    }
    .leaflet-tile-pane {
      filter: brightness(0.68) invert(1) contrast(2.2) hue-rotate(195deg) saturate(0.28) brightness(0.72);
    }
    .leaflet-popup-content-wrapper {
      background: #141C27;
      color: #F1F5F9;
      border: 1px solid #2E3F57;
      border-radius: 10px;
      box-shadow: 0 12px 28px rgba(0,0,0,0.55);
    }
    .leaflet-popup-tip { background: #141C27; }
    .leaflet-control-attribution {
      background: rgba(9, 13, 18, 0.78) !important;
      color: #64748B !important;
      font-size: 9px !important;
    }
    .leaflet-control-attribution a { color: #94A3B8 !important; }
    .amb-avatar {
      width: 38px;
      height: 38px;
      border-radius: 19px;
      background: rgba(14, 165, 233, 0.18);
      border: 2px solid #38BDF8;
      box-shadow: 0 0 0 6px rgba(14,165,233,0.18), 0 4px 14px rgba(0,0,0,0.6);
      display: flex;
      align-items: center;
      justify-content: center;
    }
    .hosp-label {
      background: rgba(11,15,20,0.88);
      color: #E2E8F0;
      border: 1px solid #222F42;
      border-radius: 6px;
      padding: 2px 6px;
      font-size: 10px;
      font-weight: 700;
      white-space: nowrap;
    }
  </style>
</head>
<body>
  <div id="map"></div>
  <script>
    var FLOOD_ZONES = ${JSON.stringify(MUMBAI_FLOOD_ZONES)};
    var map = L.map('map', { zoomControl: true }).setView([${DOMBIVLI_CENTER.lat}, ${DOMBIVLI_CENTER.lng}], 13);
    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      attribution: '&copy; OpenStreetMap',
      maxZoom: 18
    }).addTo(map);

    var layerHospitals = L.layerGroup().addTo(map);
    var layerFlood = L.layerGroup().addTo(map);
    var layerRoute = L.layerGroup().addTo(map);
    var layerPickup = L.layerGroup().addTo(map);
    var layerAmb = L.layerGroup().addTo(map);
    var lastBoundsKey = '';

    function send(msg) {
      if (window.ReactNativeWebView && window.ReactNativeWebView.postMessage) {
        window.ReactNativeWebView.postMessage(JSON.stringify(msg));
      }
    }

    map.on('click', function(e) {
      send({ type: 'mapClick', lat: e.latlng.lat, lng: e.latlng.lng });
    });

    function escapeHtml(s) {
      return String(s || '').replace(/[&<>"']/g, function(c) {
        return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
      });
    }

    function splitRouteAtPoint(coords, pt) {
      if (!pt || !coords || coords.length < 3) {
        return { traveled: [], remaining: coords || [] };
      }
      var bestIdx = 0;
      var bestDistSq = Infinity;
      for (var i = 0; i < coords.length; i++) {
        var dLat = coords[i][0] - pt.lat;
        var dLng = coords[i][1] - pt.lng;
        var dSq = dLat * dLat + dLng * dLng;
        if (dSq < bestDistSq) {
          bestDistSq = dSq;
          bestIdx = i;
        }
      }
      // Only split when ambulance is actually on/near this route (~500m) and past the start
      if (bestIdx <= 0 || bestDistSq > 0.0045 * 0.0045) {
        return { traveled: [], remaining: coords };
      }
      var traveled = coords.slice(0, bestIdx + 1);
      var remaining = [[pt.lat, pt.lng]].concat(coords.slice(bestIdx));
      return { traveled: traveled, remaining: remaining };
    }

    window.updateTayyarMap = function(payload) {
      if (!payload) return;
      layerHospitals.clearLayers();
      layerFlood.clearLayers();
      layerRoute.clearLayers();
      layerPickup.clearLayers();
      layerAmb.clearLayers();

      var candSet = {};
      (payload.candidateIds || []).forEach(function(id) { candSet[id] = true; });
      var exclSet = {};
      (payload.excludedHospitalIds || []).forEach(function(id) { exclSet[id] = true; });

      // Monsoon flood zones
      if (payload.monsoonMode) {
        FLOOD_ZONES.forEach(function(z) {
          L.circle([z.lat, z.lng], {
            radius: z.radiusKm * 1000,
            color: '#38BDF8',
            fillColor: '#0EA5E9',
            fillOpacity: 0.22,
            weight: 1.5,
            dashArray: '6 5'
          }).bindTooltip('Flood Zone: ' + z.name).addTo(layerFlood);
        });
      }

      // Ambulance -> Patient dashed sky-blue route (with gray traveled segment when moving)
      var prc = payload.pickupRouteCoords || [];
      if (prc.length >= 2) {
        var pSplit = splitRouteAtPoint(prc, payload.ambulance);
        if (pSplit.traveled.length >= 2) {
          L.polyline(pSplit.traveled, { color: '#64748B', weight: 4, opacity: 0.72, dashArray: '6 6' }).addTo(layerRoute);
        }
        if (pSplit.remaining.length >= 2) {
          L.polyline(pSplit.remaining, { color: '#38BDF8', weight: 4, opacity: 0.92, dashArray: '8 7' }).addTo(layerRoute);
        }
      }

      // Patient/Ambulance -> Hospital route (gray traveled + glowing teal remaining)
      var rc = payload.routeCoords || [];
      if (rc.length >= 2) {
        var rSplit = prc.length < 2 ? splitRouteAtPoint(rc, payload.ambulance) : { traveled: [], remaining: rc };
        if (rSplit.traveled.length >= 2) {
          L.polyline(rSplit.traveled, { color: '#64748B', weight: 4.5, opacity: 0.78 }).addTo(layerRoute);
        }
        if (rSplit.remaining.length >= 2) {
          L.polyline(rSplit.remaining, { color: '#14B8A6', weight: 9, opacity: 0.24 }).addTo(layerRoute);
          L.polyline(rSplit.remaining, { color: '#2DD4BF', weight: 4.5, opacity: 0.96 }).addTo(layerRoute);
        }
      }

      // Hospitals
      (payload.hospitals || []).forEach(function(h) {
        var isSelected = h.id === payload.selectedHospitalId;
        var isCand = !!candSet[h.id];
        var isExcl = !!exclSet[h.id];
        var fill = isExcl ? '#475569' : h.color;

        var marker = L.circleMarker([h.lat, h.lng], {
          radius: isSelected ? 12 : (isCand ? 9.5 : 7),
          color: isSelected ? '#FFFFFF' : (isCand ? '#2DD4BF' : (isExcl ? '#EF4444' : '#090D12')),
          weight: isSelected ? 3 : (isCand ? 2.5 : 1.5),
          fillColor: fill,
          fillOpacity: isExcl ? 0.45 : 0.95
        });

        var body = h.feedStatus !== 'none'
          ? '<div style="font-size:11.5px;color:#CBD5E1">' +
              '<div>ICU free: <b>' + h.icuFree + '</b> &bull; Vent: <b>' + h.ventFree + '</b></div>' +
              '<div>ER load: <b>' + h.erLoad + '%</b></div>' +
              '<div>' + escapeHtml(h.specs) + '</div>' +
            '</div>'
          : '<div style="font-size:11px;color:#F87171;font-weight:600">No live feed &mdash; call to confirm (' + escapeHtml(h.phone || 'N/A') + ')</div>';

        marker.bindPopup(
          '<div style="min-width:170px;line-height:1.4">' +
            '<div style="font-weight:700;font-size:13px;color:#F1F5F9">' + escapeHtml(h.shortName) + '</div>' +
            '<div style="font-size:11px;color:#94A3B8;margin-bottom:5px">' +
              escapeHtml(h.area) + ' &bull; ' + escapeHtml(h.type) + ' &bull; ' +
              '<span style="color:' + fill + ';font-weight:600">' +
                (h.feedStatus === 'none' ? 'Call to confirm' : ('Readiness ' + h.readiness)) +
              '</span>' +
            '</div>' + body +
          '</div>'
        );

        if (isSelected) {
          marker.bindTooltip('<span class="hosp-label">' + escapeHtml(h.shortName) + '</span>', {
            permanent: true,
            direction: 'bottom',
            offset: [0, 8]
          });
        }

        marker.on('click', function() {
          send({ type: 'selectHospital', hospitalId: h.id });
        });
        marker.addTo(layerHospitals);
      });

      // Patient pickup marker (clean hover/tap tooltip — zero overlap with ambulance!)
      var fitPts = [];
      if (payload.pickup) {
        fitPts.push([payload.pickup.lat, payload.pickup.lng]);
        L.circleMarker([payload.pickup.lat, payload.pickup.lng], {
          radius: 9,
          color: '#FFFFFF',
          weight: 2.5,
          fillColor: '#DC2626',
          fillOpacity: 1
        }).bindTooltip('Pickup: ' + escapeHtml(payload.pickup.label), {
          direction: 'top',
          offset: [0, -10]
        }).addTo(layerPickup);
      }

      // Live Ambulance Google-Maps-style SVG avatar (zero permanent overlapping white label!)
      if (payload.ambulance) {
        fitPts.push([payload.ambulance.lat, payload.ambulance.lng]);
        var ambSvg = '<div class="amb-avatar">' +
          '<svg width="24" height="24" viewBox="0 0 28 28" fill="none" xmlns="http://www.w3.org/2000/svg">' +
            '<rect x="2.5" y="6" width="16" height="15" rx="3.5" fill="#F8FAFC" stroke="#0B0E11" stroke-width="1.5"/>' +
            '<path d="M18.5 9h3.5a2 2 0 0 1 1.7.95L25.5 13v6a2 2 0 0 1-2 2h-5V9z" fill="#E2E8F0" stroke="#0B0E11" stroke-width="1.5"/>' +
            '<rect x="19.5" y="10.8" width="4" height="3.2" rx="0.8" fill="#0EA5E9"/>' +
            '<rect x="9" y="9" width="3" height="9" rx="0.7" fill="#DC2626"/>' +
            '<rect x="6" y="12" width="9" height="3" rx="0.7" fill="#DC2626"/>' +
            '<circle cx="7.5" cy="21" r="2.2" fill="#0B0E11" stroke="#F8FAFC" stroke-width="1"/>' +
            '<circle cx="20.5" cy="21" r="2.2" fill="#0B0E11" stroke="#F8FAFC" stroke-width="1"/>' +
          '</svg>' +
        '</div>';
        var icon = L.divIcon({
          className: '',
          html: ambSvg,
          iconSize: [38, 38],
          iconAnchor: [19, 19]
        });
        L.marker([payload.ambulance.lat, payload.ambulance.lng], { icon: icon, zIndexOffset: 500 })
          .bindTooltip('Amb ' + escapeHtml(payload.ambulance.callsign), {
            direction: 'top',
            offset: [0, -20]
          })
          .addTo(layerAmb);
      }

      rc.forEach(function(pt) { fitPts.push(pt); });
      prc.forEach(function(pt) { fitPts.push(pt); });

      var boundsKey = (payload.pickup ? payload.pickup.lat.toFixed(3) + ',' + payload.pickup.lng.toFixed(3) : '') +
        '|' + (payload.selectedHospitalId || '') +
        '|' + (rc.length) + '|' + (prc.length) + '|' + (payload.bottomPadding || 0);

      if (boundsKey !== lastBoundsKey && fitPts.length > 0) {
        lastBoundsKey = boundsKey;
        var bPad = Math.max(48, payload.bottomPadding || 48);
        if (fitPts.length >= 2) {
          map.fitBounds(fitPts, {
            paddingTopLeft: [46, 62],
            paddingBottomRight: [46, bPad],
            maxZoom: 15,
            animate: false
          });
        } else {
          map.setView(fitPts[0], 14, { animate: false });
        }
      }
    };

    send({ type: 'ready' });
  </script>
</body>
</html>`;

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
  height = 360,
  bottomPadding = 48,
}: HospitalMapProps) {
  const webViewRef = useRef<{ injectJavaScript: (script: string) => void } | null>(null);
  const [mapReady, setMapReady] = useState(false);
  const [loadError, setLoadError] = useState(false);
  const [mapKey, setMapKey] = useState(0);

  const payload = useMemo<MapPayload>(() => {
    const serialized: SerializedHospital[] = hospitals.map((entry) => {
      const { hospital, capacity } = entry;
      const readiness = computeGeneralReadiness(entry);
      return {
        id: hospital.id,
        shortName: hospital.shortName,
        area: hospital.area,
        type: hospital.type,
        lat: hospital.lat,
        lng: hospital.lng,
        feedStatus: hospital.feedStatus,
        phone: hospital.phone,
        readiness,
        color: getReadinessColor(readiness, hospital.feedStatus),
        icuFree: capacity.icuFree,
        ventFree: capacity.ventFree,
        erLoad: capacity.erLoad,
        specs: `C:${capacity.specialists.cardiologist} N:${capacity.specialists.neurosurgeon} T:${capacity.specialists.trauma} O:${capacity.specialists.obstetric}`,
      };
    });

    const routeCoords: [number, number][] = routeGeoJson?.coordinates?.length
      ? routeGeoJson.coordinates.map(([lng, lat]) => [lat, lng])
      : [];
    const pickupRouteCoords: [number, number][] = pickupRouteGeoJson?.coordinates?.length
      ? pickupRouteGeoJson.coordinates.map(([lng, lat]) => [lat, lng])
      : [];

    return {
      hospitals: serialized,
      pickup,
      ambulance,
      selectedHospitalId,
      candidateIds,
      excludedHospitalIds,
      routeCoords,
      pickupRouteCoords,
      monsoonMode,
      bottomPadding,
    };
  }, [
    hospitals,
    pickup,
    ambulance,
    selectedHospitalId,
    candidateIds,
    excludedHospitalIds,
    routeGeoJson,
    pickupRouteGeoJson,
    monsoonMode,
    bottomPadding,
  ]);

  const pushPayload = useCallback((data: MapPayload) => {
    if (!webViewRef.current) return;
    webViewRef.current.injectJavaScript(
      `window.updateTayyarMap && window.updateTayyarMap(${JSON.stringify(data)}); true;`
    );
  }, []);

  useEffect(() => {
    if (mapReady) pushPayload(payload);
  }, [mapReady, payload, pushPayload]);

  const handleMessage = (event: WebViewMessageEvent) => {
    try {
      const msg = JSON.parse(event.nativeEvent.data);
      if (msg.type === 'ready') {
        setMapReady(true);
        pushPayload(payload);
      } else if (msg.type === 'mapClick' && typeof msg.lat === 'number' && typeof msg.lng === 'number') {
        onMapClick?.(msg.lat, msg.lng);
      } else if (msg.type === 'selectHospital' && typeof msg.hospitalId === 'string') {
        onSelectHospital?.(msg.hospitalId);
      }
    } catch {
      // Ignore malformed messages
    }
  };

  return (
    <View
      style={[
        styles.wrapper,
        height === '100%'
          ? styles.wrapperFull
          : { height: typeof height === 'number' ? height : 360 },
      ]}
    >
      <TypedWebView
        key={mapKey}
        ref={webViewRef}
        originWhitelist={['*']}
        source={{ html: LEAFLET_HTML }}
        onMessage={handleMessage}
        onError={() => setLoadError(true)}
        javaScriptEnabled
        domStorageEnabled
        nestedScrollEnabled
        mixedContentMode="compatibility"
        style={styles.webview}
      />
      {loadError ? (
        <View style={styles.loader}>
          <Text style={styles.errorTitle}>Map unavailable offline</Text>
          <Text style={styles.errorSub}>Check connection to load map tiles.</Text>
          <Pressable
            onPress={() => {
              setLoadError(false);
              setMapReady(false);
              setMapKey((k) => k + 1);
            }}
            style={styles.retryBtn}
          >
            <Text style={styles.retryText}>Retry Map</Text>
          </Pressable>
        </View>
      ) : !mapReady ? (
        <View style={styles.loader}>
          <ActivityIndicator size="small" color={colors.teal} />
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrapper: {
    width: '100%',
    minHeight: 280,
    borderRadius: radii.lg,
    borderWidth: 1,
    borderColor: colors.surfaceBorder,
    overflow: 'hidden',
    backgroundColor: '#0B0F14',
    position: 'relative',
  },
  wrapperFull: {
    flex: 1,
    borderRadius: 0,
    borderWidth: 0,
  },
  webview: {
    flex: 1,
    backgroundColor: '#0B0F14',
  },
  loader: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(11, 15, 20, 0.86)',
    gap: 6,
    paddingHorizontal: 20,
  },
  errorTitle: {
    color: colors.text,
    fontSize: 13,
    fontWeight: '700',
  },
  errorSub: {
    color: colors.textMuted,
    fontSize: 11,
    textAlign: 'center',
  },
  retryBtn: {
    marginTop: 6,
    paddingHorizontal: 14,
    paddingVertical: 7,
    borderRadius: radii.md,
    borderWidth: 1,
    borderColor: colors.teal,
    backgroundColor: 'rgba(20, 184, 166, 0.14)',
  },
  retryText: {
    color: colors.teal,
    fontSize: 12,
    fontWeight: '700',
  },
});
