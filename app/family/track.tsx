import React, { useEffect, useMemo, useState } from 'react';
import {
  Alert,
  Linking,
  Pressable,
  ScrollView,
  Share,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
} from 'react-native';
import { useRouter } from 'expo-router';
import {
  Ambulance,
  Building2,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Navigation,
  Phone,
  Share2,
  XCircle,
} from 'lucide-react-native';
import { ExpandableMapSheet } from '@/components/ExpandableMapSheet';
import { HospitalMap } from '@/components/HospitalMap';
import { IncidentTimeline } from '@/components/IncidentTimeline';
import { RideProgressBar } from '@/components/RideProgressBar';
import { CONDITIONS } from '@/constants/conditions';
import { colors, fonts, radii } from '@/constants/theme';
import { formatAge, formatEta, isIncidentStale } from '@/lib/format';
import { fetchRoute, haversineDistanceKm, haversineRouteFallback } from '@/lib/routing';
import { cancelEmergencyRequest } from '@/services/dispatchService';
import { subscribeIncidentEvents } from '@/services/firestoreService';
import { useAppStore } from '@/store/useAppStore';
import { GeoJsonLineString } from '@/types';

export default function FamilyTrackTab() {
  const router = useRouter();
  const { height: screenH } = useWindowDimensions();
  const mapHeight = Math.min(310, Math.max(210, Math.round(screenH * 0.35)));

  const incidents = useAppStore((s) => s.incidents);
  const hospitals = useAppStore((s) => s.hospitals);
  const capacities = useAppStore((s) => s.capacities);
  const ambulances = useAppStore((s) => s.ambulances);
  const eventsByIncident = useAppStore((s) => s.eventsByIncident);
  const settings = useAppStore((s) => s.settings);
  const addToast = useAppStore((s) => s.addToast);

  const [showLog, setShowLog] = useState(false);
  const [osrmHospRoute, setOsrmHospRoute] = useState<GeoJsonLineString | null>(null);

  // Prefer a fresh active incident; fall back to any open incident (flagged STALE), never an old closed one
  const incident = useMemo(
    () =>
      incidents.find((i) => i.status !== 'closed' && !isIncidentStale(i)) ||
      incidents.find((i) => i.status !== 'closed') ||
      null,
    [incidents]
  );

  const stale = incident ? isIncidentStale(incident) : false;

  useEffect(() => {
    if (!incident) return;
    return subscribeIncidentEvents(incident.id);
  }, [incident?.id]);

  const hospitalsWithCap = useMemo(
    () =>
      hospitals
        .filter((h) => Boolean(capacities[h.id]))
        .map((h) => ({ hospital: h, capacity: capacities[h.id] })),
    [hospitals, capacities]
  );

  const assignedHosp = incident?.assignedHospitalId
    ? hospitals.find((h) => h.id === incident.assignedHospitalId) || null
    : null;

  const assignedAmb = useMemo(
    () =>
      incident?.crewId
        ? ambulances.find((a) => a.id === incident.crewId) || null
        : null,
    [ambulances, incident?.crewId]
  );

  const freeAmbulances = ambulances.filter((a) => a.status === 'available');
  const nearestFreeKm = useMemo(() => {
    if (!incident || freeAmbulances.length === 0) return null;
    return Math.min(
      ...freeAmbulances.map((a) =>
        haversineDistanceKm(incident.pickup, { lat: a.lat, lng: a.lng })
      )
    );
  }, [incident, freeAmbulances]);

  const ambDistanceKm = useMemo(() => {
    if (!incident || !assignedAmb) return null;
    return haversineDistanceKm({ lat: assignedAmb.lat, lng: assignedAmb.lng }, incident.pickup);
  }, [incident, assignedAmb]);

  const isToHospital = incident
    ? ['onboard', 'enroute_hospital', 'arrived', 'handover', 'closed'].includes(incident.status)
    : false;

  const liveEtaSec = useMemo(() => {
    if (!incident) return 0;
    if (['arrived', 'handover', 'closed'].includes(incident.status)) return 0;
    if (isToHospital && assignedAmb && assignedHosp) {
      return haversineRouteFallback(
        { lat: assignedAmb.lat, lng: assignedAmb.lng },
        { lat: assignedHosp.lat, lng: assignedHosp.lng }
      ).durationSeconds;
    }
    if (!isToHospital && assignedAmb) {
      return haversineRouteFallback(
        { lat: assignedAmb.lat, lng: assignedAmb.lng },
        incident.pickup
      ).durationSeconds;
    }
    return incident.etaSeconds;
  }, [incident, assignedAmb, assignedHosp, isToHospital]);

  const pickupRoute = useMemo(() => {
    if (!incident || !assignedAmb || isToHospital) return null;
    return (
      incident.pickupRouteGeoJson ||
      haversineRouteFallback({ lat: assignedAmb.lat, lng: assignedAmb.lng }, incident.pickup).geoJson
    );
  }, [incident, assignedAmb, isToHospital]);

  // Auto-upgrade any straight-line hospital route into real OSRM road geometry
  useEffect(() => {
    if (!incident || !assignedHosp || !isToHospital) {
      setOsrmHospRoute(null);
      return;
    }
    if ((incident.routeGeoJson?.coordinates?.length || 0) >= 3) {
      setOsrmHospRoute(null);
      return;
    }
    const origin = assignedAmb
      ? { lat: assignedAmb.lat, lng: assignedAmb.lng }
      : incident.pickup;
    let cancelled = false;
    fetchRoute(origin, { lat: assignedHosp.lat, lng: assignedHosp.lng }).then((res) => {
      if (!cancelled && res.geoJson.coordinates.length >= 2) {
        setOsrmHospRoute(res.geoJson);
      }
    });
    return () => {
      cancelled = true;
    };
  }, [incident?.id, incident?.assignedHospitalId, incident?.routeGeoJson?.coordinates?.length, isToHospital, assignedHosp?.lat, assignedHosp?.lng]);

  const hospRoute = useMemo(() => {
    if (osrmHospRoute) return osrmHospRoute;
    if (!incident) return null;
    if (incident.routeGeoJson) return incident.routeGeoJson;
    if (!assignedHosp) return null;
    return haversineRouteFallback(incident.pickup, { lat: assignedHosp.lat, lng: assignedHosp.lng }).geoJson;
  }, [osrmHospRoute, incident, assignedHosp]);

  const handleCall = (num: string) => {
    Linking.openURL(`tel:${num.replace(/[^\d+]/g, '')}`).catch(() => {
      addToast({ type: 'error', title: 'Unable to open dialer', detail: num });
    });
  };

  const handleShare = () => {
    if (!incident) return;
    const url = `https://tayyar-mumbai.vercel.app/track?id=${incident.id}&t=${incident.trackToken}`;
    Share.share({
      message: `Track Tayyar ambulance status (${incident.assignedHospitalName || 'assigning ER'}): ${url}`,
    }).catch(() => {});
  };

  const handleCancel = () => {
    if (!incident) return;
    Alert.alert(
      'Cancel Ambulance Request?',
      'Use this only if the request was made by mistake.',
      [
        { text: 'Keep Request', style: 'cancel' },
        {
          text: 'Cancel Request',
          style: 'destructive',
          onPress: async () => {
            try {
              await cancelEmergencyRequest(incident.id);
              router.replace('/family' as never);
            } catch (err) {
              addToast({
                type: 'error',
                title: 'Cannot cancel',
                detail: err instanceof Error ? err.message : 'Already dispatched.',
              });
            }
          },
        },
      ]
    );
  };

  if (!incident) {
    return (
      <View style={styles.emptyWrap}>
        <Navigation size={30} color={colors.textMuted} />
        <Text style={styles.emptyTitle}>No active request</Text>
        <Text style={styles.emptySub}>
          Book an ambulance to see live status, unit distance, and hospital routing.
        </Text>
        <Pressable onPress={() => router.replace('/family' as never)} style={styles.btn}>
          <Text style={styles.btnText}>Book Ambulance</Text>
        </Pressable>
      </View>
    );
  }

  const canCancel = ['requested', 'matching', 'pre_alerted'].includes(incident.status);
  const totalMins =
    incident.closedAt && incident.createdAt
      ? Math.max(1, Math.round((incident.closedAt - incident.createdAt) / 60000))
      : null;

  const stateCopy = (() => {
    switch (incident.status) {
      case 'requested':
      case 'created':
      case 'matching':
        return {
          title: 'Request Confirmed',
          sub: `Finding ready ER & unit${
            freeAmbulances.length > 0
              ? ` • ${freeAmbulances.length} free${nearestFreeKm !== null ? ` (${nearestFreeKm.toFixed(1)} km)` : ''}`
              : ''
          }`,
          eta: 'Matching',
        };
      case 'pre_alerted':
        return {
          title: 'Alerting Ready Hospital',
          sub: 'Waiting for ER confirmation.',
          eta: 'Pending',
        };
      case 'assigned':
      case 'matched':
        return {
          title: 'Ambulance Dispatched',
          sub: `${assignedAmb?.callsign || 'Unit'} assigned${ambDistanceKm !== null ? ` • ${ambDistanceKm.toFixed(1)} km away` : ''}`,
          eta: formatEta(liveEtaSec),
        };
      case 'acknowledged':
        return {
          title: 'Crew En Route to You',
          sub: `${assignedAmb?.callsign || 'Unit'} accepted${ambDistanceKm !== null ? ` • ${ambDistanceKm.toFixed(1)} km away` : ''}`,
          eta: formatEta(liveEtaSec),
        };
      case 'at_pickup':
        return {
          title: 'Ambulance Arrived',
          sub: `${assignedAmb?.callsign || 'Unit'} is at ${incident.pickup.label}.`,
          eta: 'Here',
        };
      case 'onboard':
      case 'enroute_hospital':
        return {
          title: 'Heading to Hospital',
          sub: incident.assignedHospitalName || 'Destination hospital',
          eta: formatEta(liveEtaSec),
        };
      case 'arrived':
      case 'handover':
        return {
          title: 'Arrived at Hospital ER',
          sub: `Handover at ${incident.assignedHospitalName || 'hospital'}.`,
          eta: 'Arrived',
        };
      case 'rerouted':
        return {
          title: 'Rerouted to Ready ER',
          sub: incident.assignedHospitalName || 'Alternate hospital',
          eta: formatEta(liveEtaSec),
        };
      case 'closed':
        return {
          title: incident.lastRefusalReason === 'Cancelled by patient family' ? 'Request Cancelled' : 'Handover Complete',
          sub: incident.assignedHospitalName || 'Closed',
          eta: 'Done',
        };
      default:
        return { title: 'Tracking Live', sub: incident.pickup.label, eta: formatEta(liveEtaSec) };
    }
  })();

  return (
    <View style={styles.root}>
      {/* Full-bleed Blinkit/Uber-style live tracking map */}
      <HospitalMap
        hospitals={hospitalsWithCap}
        pickup={isToHospital ? null : incident.pickup}
        ambulance={
          assignedAmb
            ? { id: assignedAmb.id, callsign: assignedAmb.callsign, lat: assignedAmb.lat, lng: assignedAmb.lng }
            : null
        }
        selectedHospitalId={incident.assignedHospitalId}
        routeGeoJson={hospRoute}
        pickupRouteGeoJson={pickupRoute}
        monsoonMode={settings.monsoonMode}
        height="100%"
        bottomPadding={Math.round(screenH * 0.30)}
      />

      <ExpandableMapSheet
        peekHeight={Math.round(screenH * 0.29)}
        peekContent={
          <>
            <View style={styles.headlineRow}>
              <View style={{ flex: 1 }}>
                <Text style={styles.headline}>{stateCopy.title}</Text>
                <Text style={styles.sub} numberOfLines={1}>{stateCopy.sub}</Text>
              </View>
              <View style={styles.etaBox}>
                <Text style={styles.etaValue}>{stateCopy.eta}</Text>
                <Text style={styles.etaLabel}>ETA</Text>
              </View>
            </View>

            <RideProgressBar status={incident.status} />

            {stale ? (
              <View style={styles.staleBanner}>
                <View style={{ flex: 1 }}>
                  <Text style={styles.staleTitle}>
                    STALE • Opened {formatAge(incident.createdAt)}
                  </Text>
                  <Text style={styles.staleSub}>
                    This request appears to be from an earlier session.
                  </Text>
                </View>
                <Pressable
                  onPress={() => router.replace('/family' as never)}
                  style={styles.staleBtn}
                >
                  <Text style={styles.staleBtnText}>New Booking</Text>
                </Pressable>
              </View>
            ) : null}

            {incident.status === 'closed' ? (
              <Pressable onPress={() => router.replace('/family' as never)} style={styles.doneBtn}>
                <CheckCircle2 size={18} color="#0B0E11" />
                <Text style={styles.doneBtnText}>Book Another Ambulance</Text>
              </Pressable>
            ) : null}
          </>
        }
        expandedContent={
          <>
            {incident.reroutedFromHospital ? (
              <View style={styles.rerouteNote}>
                <Text style={styles.rerouteText}>
                  Switched from {incident.reroutedFromHospital} to a ready ER.
                </Text>
              </View>
            ) : null}

            <View style={styles.quickRow}>
              <Pressable onPress={() => handleCall('108')} style={styles.quickBtn}>
                <Phone size={14} color={colors.redLight} />
                <Text style={styles.quickText}>Call 108</Text>
              </Pressable>
              {assignedHosp?.phone ? (
                <Pressable onPress={() => handleCall(assignedHosp.phone!)} style={styles.quickBtn}>
                  <Phone size={14} color={colors.tealLight} />
                  <Text style={styles.quickText}>Call ER</Text>
                </Pressable>
              ) : null}
              <Pressable onPress={handleShare} style={styles.quickBtn}>
                <Share2 size={14} color={colors.textSecondary} />
                <Text style={styles.quickText}>Share</Text>
              </Pressable>
            </View>

            <View style={styles.summaryCard}>
              <View style={styles.metricRow}>
                <Ambulance size={17} color={colors.blue} />
                <View style={{ flex: 1 }}>
                  <Text style={styles.metricLabel}>AMBULANCE UNIT</Text>
                  <Text style={styles.metricValue}>
                    {assignedAmb
                      ? `${assignedAmb.callsign}${ambDistanceKm !== null && !isToHospital ? `  •  ${ambDistanceKm.toFixed(1)} km` : ''}`
                      : freeAmbulances.length > 0
                      ? `${freeAmbulances.length} available nearby`
                      : 'Assigning next unit'}
                  </Text>
                </View>
              </View>

              <View style={styles.divider} />

              <View style={styles.metricRow}>
                <Building2 size={17} color={colors.tealLight} />
                <View style={{ flex: 1 }}>
                  <Text style={styles.metricLabel}>DESTINATION HOSPITAL</Text>
                  <Text style={styles.metricValue} numberOfLines={1}>
                    {incident.assignedHospitalName ||
                      incident.candidates?.[0]?.hospitalName ||
                      'Selecting nearest ready ER'}
                  </Text>
                  {incident.hospitalAlertStatus === 'accepted' ? (
                    <Text style={styles.erReadyText}>ER confirmed ready for arrival</Text>
                  ) : null}
                </View>
              </View>

              <View style={styles.divider} />

              <View style={styles.metricMeta}>
                <Text style={styles.metaText}>
                  {CONDITIONS[incident.condition].label} •{' '}
                  {incident.severity === 3
                    ? 'Priority response'
                    : incident.severity === 2
                    ? 'Urgent response'
                    : 'Standard response'}{' '}
                  • Age {incident.ageBand}
                </Text>
                <Text style={styles.metaRef}>{incident.id.slice(-8).toUpperCase()}</Text>
              </View>
            </View>

            {incident.status === 'closed' ? (
              <View style={styles.summaryStrip}>
                <View style={styles.sumCell}>
                  <Text style={styles.sumVal}>{totalMins !== null ? `${totalMins}m` : '—'}</Text>
                  <Text style={styles.sumLbl}>TOTAL TIME</Text>
                </View>
                <View style={styles.sumDiv} />
                <View style={styles.sumCell}>
                  <Text style={styles.sumVal}>{incident.rerouteCount || 0}</Text>
                  <Text style={styles.sumLbl}>REROUTES</Text>
                </View>
              </View>
            ) : null}

            {canCancel ? (
              <Pressable onPress={handleCancel} style={styles.cancelBtn}>
                <XCircle size={15} color={colors.redLight} />
                <Text style={styles.cancelText}>Cancel Request</Text>
              </Pressable>
            ) : null}

            <Pressable onPress={() => setShowLog((v) => !v)} style={styles.logToggle}>
              <Text style={styles.logToggleText}>
                Event Timeline ({(eventsByIncident[incident.id] || []).length})
              </Text>
              {showLog ? <ChevronUp size={16} color={colors.textSecondary} /> : <ChevronDown size={16} color={colors.textSecondary} />}
            </Pressable>

            {showLog ? (
              <View style={styles.logBox}>
                <IncidentTimeline events={eventsByIncident[incident.id] || []} />
              </View>
            ) : null}
          </>
        }
      />
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.bg },
  sheet: {
    flex: 1,
    backgroundColor: colors.bgElevated,
    borderTopLeftRadius: 22,
    borderTopRightRadius: 22,
    borderTopWidth: 1,
    borderTopColor: colors.surfaceBorder,
    marginTop: -6,
  },
  sheetContent: { paddingHorizontal: 16, paddingTop: 10, paddingBottom: 24, gap: 12 },
  handle: { alignSelf: 'center', width: 36, height: 4, borderRadius: 2, backgroundColor: colors.surfaceBorderStrong },
  headlineRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  headline: { fontFamily: fonts.bold, fontSize: 20, color: colors.text },
  sub: { fontFamily: fonts.regular, fontSize: 12.5, color: colors.textSecondary, marginTop: 2 },
  etaBox: {
    backgroundColor: colors.tealBg,
    borderWidth: 1,
    borderColor: colors.tealBorder,
    borderRadius: radii.md,
    paddingHorizontal: 12,
    paddingVertical: 8,
    alignItems: 'center',
    minWidth: 74,
  },
  etaValue: { fontFamily: fonts.bold, fontSize: 14.5, color: colors.tealLight },
  etaLabel: { fontFamily: fonts.semibold, fontSize: 9, color: colors.textMuted, letterSpacing: 0.7 },
  rerouteNote: {
    backgroundColor: colors.amberBg,
    borderWidth: 1,
    borderColor: colors.amberBorder,
    borderRadius: radii.sm,
    paddingHorizontal: 10,
    paddingVertical: 7,
  },
  rerouteText: { fontFamily: fonts.medium, fontSize: 11.5, color: colors.amberLight },
  quickRow: { flexDirection: 'row', gap: 8 },
  quickBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    height: 38,
    borderRadius: radii.sm,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.surfaceBorder,
  },
  quickText: { fontFamily: fonts.semibold, fontSize: 12, color: colors.text },
  summaryCard: {
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.surfaceBorder,
    borderRadius: radii.lg,
    padding: 14,
    gap: 11,
  },
  metricRow: { flexDirection: 'row', alignItems: 'center', gap: 11 },
  metricLabel: { fontFamily: fonts.semibold, fontSize: 9.5, color: colors.textMuted, letterSpacing: 0.7 },
  metricValue: { fontFamily: fonts.semibold, fontSize: 13.5, color: colors.text, marginTop: 1 },
  erReadyText: { fontFamily: fonts.semibold, fontSize: 11, color: colors.emerald, marginTop: 2 },
  divider: { height: 1, backgroundColor: colors.surfaceBorder },
  metricMeta: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  metaText: { fontFamily: fonts.medium, fontSize: 11.5, color: colors.textSecondary },
  metaRef: { fontFamily: fonts.semibold, fontSize: 10.5, color: colors.textMuted },
  summaryStrip: {
    flexDirection: 'row',
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.surfaceBorder,
    borderRadius: radii.md,
    paddingVertical: 12,
  },
  sumCell: { flex: 1, alignItems: 'center' },
  sumVal: { fontFamily: fonts.bold, fontSize: 18, color: colors.tealLight },
  sumLbl: { fontFamily: fonts.semibold, fontSize: 9.5, color: colors.textMuted, letterSpacing: 0.6 },
  sumDiv: { width: 1, backgroundColor: colors.surfaceBorder },
  cancelBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    height: 42,
    borderRadius: radii.md,
    backgroundColor: colors.redBg,
    borderWidth: 1,
    borderColor: colors.redBorder,
  },
  cancelText: { fontFamily: fonts.semibold, fontSize: 12.5, color: colors.redLight },
  doneBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    height: 48,
    borderRadius: radii.md,
    backgroundColor: colors.teal,
  },
  doneBtnText: { fontFamily: fonts.bold, fontSize: 14, color: '#0B0E11' },
  logToggle: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.surfaceBorder,
    borderRadius: radii.md,
    paddingHorizontal: 14,
    paddingVertical: 11,
  },
  logToggleText: { fontFamily: fonts.semibold, fontSize: 12.5, color: colors.textSecondary },
  logBox: {
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.surfaceBorder,
    borderRadius: radii.md,
    padding: 14,
  },
  emptyWrap: { flex: 1, backgroundColor: colors.bg, alignItems: 'center', justifyContent: 'center', padding: 28, gap: 10 },
  emptyTitle: { fontFamily: fonts.bold, fontSize: 18, color: colors.text },
  emptySub: { fontFamily: fonts.regular, fontSize: 13, color: colors.textSecondary, textAlign: 'center' },
  btn: { marginTop: 8, backgroundColor: colors.teal, paddingHorizontal: 22, paddingVertical: 12, borderRadius: radii.md },
  btnText: { fontFamily: fonts.bold, fontSize: 14, color: '#0B0E11' },
  staleBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: colors.amberBg,
    borderWidth: 1,
    borderColor: colors.amberBorder,
    borderRadius: radii.md,
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  staleTitle: { fontFamily: fonts.bold, fontSize: 11.5, color: colors.amberLight },
  staleSub: { fontFamily: fonts.regular, fontSize: 11, color: colors.textSecondary, marginTop: 1 },
  staleBtn: {
    paddingHorizontal: 10,
    paddingVertical: 7,
    borderRadius: radii.sm,
    backgroundColor: colors.amber,
  },
  staleBtnText: { fontFamily: fonts.bold, fontSize: 11, color: '#0B0E11' },
});
