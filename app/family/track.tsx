import React, { useEffect, useMemo, useState } from 'react';
import {
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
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
} from 'lucide-react-native';
import { HospitalMap } from '@/components/HospitalMap';
import { IncidentTimeline } from '@/components/IncidentTimeline';
import { RideProgressBar } from '@/components/RideProgressBar';
import { CONDITIONS } from '@/constants/conditions';
import { colors, fonts, radii } from '@/constants/theme';
import { formatEta } from '@/lib/format';
import { haversineDistanceKm, haversineRouteFallback } from '@/lib/routing';
import { subscribeIncidentEvents } from '@/services/firestoreService';
import { useAppStore } from '@/store/useAppStore';

export default function FamilyTrackTab() {
  const router = useRouter();
  const incidents = useAppStore((s) => s.incidents);
  const hospitals = useAppStore((s) => s.hospitals);
  const capacities = useAppStore((s) => s.capacities);
  const ambulances = useAppStore((s) => s.ambulances);
  const eventsByIncident = useAppStore((s) => s.eventsByIncident);
  const settings = useAppStore((s) => s.settings);

  const [showLog, setShowLog] = useState(false);

  const incident = useMemo(
    () => incidents.find((i) => i.status !== 'closed') || incidents[0] || null,
    [incidents]
  );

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
    return haversineDistanceKm(
      { lat: assignedAmb.lat, lng: assignedAmb.lng },
      incident.pickup
    );
  }, [incident, assignedAmb]);

  const isToHospital = incident
    ? ['onboard', 'enroute_hospital', 'arrived', 'handover', 'closed'].includes(incident.status)
    : false;

  const pickupRoute = useMemo(() => {
    if (!incident || !assignedAmb || isToHospital) return null;
    return (
      incident.pickupRouteGeoJson ||
      haversineRouteFallback({ lat: assignedAmb.lat, lng: assignedAmb.lng }, incident.pickup).geoJson
    );
  }, [incident, assignedAmb, isToHospital]);

  const hospRoute = useMemo(() => {
    if (!incident) return null;
    if (incident.routeGeoJson) return incident.routeGeoJson;
    const h = hospitals.find((x) => x.id === incident.assignedHospitalId);
    if (!h) return null;
    return haversineRouteFallback(incident.pickup, { lat: h.lat, lng: h.lng }).geoJson;
  }, [incident, hospitals]);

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

  // Calm, decisive state headline copy (Rapido / Uber style)
  const stateCopy = (() => {
    switch (incident.status) {
      case 'requested':
      case 'created':
      case 'matching':
        return {
          title: 'Request Confirmed',
          sub: `Finding nearest ready hospital & unit${
            freeAmbulances.length > 0
              ? ` • ${freeAmbulances.length} free${nearestFreeKm !== null ? ` (${nearestFreeKm.toFixed(1)} km)` : ''}`
              : ''
          }`,
          eta: 'Matching',
        };
      case 'pre_alerted':
        return {
          title: 'Alerting Ready Hospital',
          sub: 'Waiting for hospital ER confirmation & unit dispatch.',
          eta: 'Pending',
        };
      case 'assigned':
      case 'matched':
        return {
          title: 'Ambulance Dispatched',
          sub: `${assignedAmb?.callsign || 'Unit'} assigned${
            ambDistanceKm !== null ? ` • ${ambDistanceKm.toFixed(1)} km away` : ''
          }`,
          eta: formatEta(incident.pickupEtaSeconds || incident.etaSeconds),
        };
      case 'acknowledged':
        return {
          title: 'Crew En Route to Pickup',
          sub: `${assignedAmb?.callsign || 'Unit'} accepted${
            ambDistanceKm !== null ? ` • ${ambDistanceKm.toFixed(1)} km away` : ''
          }`,
          eta: formatEta(incident.pickupEtaSeconds || incident.etaSeconds),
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
          eta: formatEta(incident.etaSeconds),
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
          sub: `Updated to ${incident.assignedHospitalName || 'alternate hospital'}.`,
          eta: formatEta(incident.etaSeconds),
        };
      case 'closed':
        return {
          title: 'Handover Complete',
          sub: `Closed at ${incident.assignedHospitalName || 'hospital'}.`,
          eta: 'Done',
        };
      default:
        return { title: 'Tracking Live', sub: incident.pickup.label, eta: formatEta(incident.etaSeconds) };
    }
  })();

  return (
    <View style={styles.root}>
      {/* Live Map */}
      <HospitalMap
        hospitals={hospitalsWithCap}
        pickup={incident.pickup}
        ambulance={
          assignedAmb
            ? { id: assignedAmb.id, callsign: assignedAmb.callsign, lat: assignedAmb.lat, lng: assignedAmb.lng }
            : null
        }
        selectedHospitalId={incident.assignedHospitalId}
        routeGeoJson={hospRoute}
        pickupRouteGeoJson={pickupRoute}
        monsoonMode={settings.monsoonMode}
        height={295}
      />

      {/* Rapido-style Bottom Tracking Sheet */}
      <ScrollView style={styles.sheet} contentContainerStyle={styles.sheetContent}>
        <View style={styles.handle} />

        {/* Headline + Big ETA */}
        <View style={styles.headlineRow}>
          <View style={{ flex: 1 }}>
            <Text style={styles.headline}>{stateCopy.title}</Text>
            <Text style={styles.sub}>{stateCopy.sub}</Text>
          </View>
          <View style={styles.etaBox}>
            <Text style={styles.etaValue}>{stateCopy.eta}</Text>
            <Text style={styles.etaLabel}>ETA</Text>
          </View>
        </View>

        {/* Animated segmented status bar */}
        <RideProgressBar status={incident.status} />

        {/* Clean 2-row key metrics card */}
        <View style={styles.summaryCard}>
          <View style={styles.metricRow}>
            <Ambulance size={17} color={colors.blue} />
            <View style={{ flex: 1 }}>
              <Text style={styles.metricLabel}>AMBULANCE UNIT</Text>
              <Text style={styles.metricValue}>
                {assignedAmb
                  ? `${assignedAmb.callsign}${ambDistanceKm !== null && !isToHospital ? `  •  ${ambDistanceKm.toFixed(1)} km away` : ''}`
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
            </View>
          </View>

          <View style={styles.divider} />

          <View style={styles.metricMeta}>
            <Text style={styles.metaText}>
              {CONDITIONS[incident.condition].label} • S{incident.severity} • Age {incident.ageBand}
            </Text>
            <Text style={styles.metaRef}>{incident.id.slice(-8).toUpperCase()}</Text>
          </View>
        </View>

        {/* Completed state CTA */}
        {incident.status === 'closed' ? (
          <Pressable
            onPress={() => router.replace('/family' as never)}
            style={styles.doneBtn}
          >
            <CheckCircle2 size={18} color="#090D12" />
            <Text style={styles.doneBtnText}>Book Another Ambulance</Text>
          </Pressable>
        ) : null}

        {/* Collapsible Timeline (keeps UI ultra-clean by default!) */}
        <Pressable onPress={() => setShowLog((v) => !v)} style={styles.logToggle}>
          <Text style={styles.logToggleText}>
            Event Timeline ({(eventsByIncident[incident.id] || []).length})
          </Text>
          {showLog ? (
            <ChevronUp size={16} color={colors.textSecondary} />
          ) : (
            <ChevronDown size={16} color={colors.textSecondary} />
          )}
        </Pressable>

        {showLog ? (
          <View style={styles.logBox}>
            <IncidentTimeline events={eventsByIncident[incident.id] || []} />
          </View>
        ) : null}
      </ScrollView>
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
  sheetContent: {
    paddingHorizontal: 16,
    paddingTop: 10,
    paddingBottom: 24,
    gap: 14,
  },
  handle: {
    alignSelf: 'center',
    width: 36,
    height: 4,
    borderRadius: 2,
    backgroundColor: colors.surfaceBorderStrong,
  },
  headlineRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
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
  divider: { height: 1, backgroundColor: colors.surfaceBorder },
  metricMeta: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  metaText: { fontFamily: fonts.medium, fontSize: 11.5, color: colors.textSecondary },
  metaRef: { fontFamily: fonts.semibold, fontSize: 10.5, color: colors.textMuted },
  doneBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    height: 48,
    borderRadius: radii.md,
    backgroundColor: colors.teal,
  },
  doneBtnText: { fontFamily: fonts.bold, fontSize: 14, color: '#090D12' },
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
  emptyWrap: {
    flex: 1,
    backgroundColor: colors.bg,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 28,
    gap: 10,
  },
  emptyTitle: { fontFamily: fonts.bold, fontSize: 18, color: colors.text },
  emptySub: { fontFamily: fonts.regular, fontSize: 13, color: colors.textSecondary, textAlign: 'center' },
  btn: {
    marginTop: 8,
    backgroundColor: colors.teal,
    paddingHorizontal: 22,
    paddingVertical: 12,
    borderRadius: radii.md,
  },
  btnText: { fontFamily: fonts.bold, fontSize: 14, color: '#090D12' },
});
