import React, { useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import {
  AlertOctagon,
  Building2,
  CheckCircle2,
  Crosshair,
  MapPin,
  Navigation,
  UserCheck,
  WifiOff,
} from 'lucide-react-native';
import { HospitalMap } from '@/components/HospitalMap';
import { RideProgressBar } from '@/components/RideProgressBar';
import { CONDITIONS } from '@/constants/conditions';
import { colors, fonts, radii } from '@/constants/theme';
import { formatEta, generateId } from '@/lib/format';
import { watchLiveGps } from '@/lib/location';
import { haversineDistanceKm, haversineRouteFallback } from '@/lib/routing';
import {
  rerouteIncident,
  updateCrewIncidentStatus,
} from '@/services/dispatchService';
import { updateAmbulanceLocation } from '@/services/firestoreService';
import { useAppStore } from '@/store/useAppStore';
import { IncidentStatus } from '@/types';

export default function CrewHomeScreen() {
  const user = useAppStore((s) => s.user);
  const hospitals = useAppStore((s) => s.hospitals);
  const capacities = useAppStore((s) => s.capacities);
  const ambulances = useAppStore((s) => s.ambulances);
  const incidents = useAppStore((s) => s.incidents);
  const settings = useAppStore((s) => s.settings);
  const isOnline = useAppStore((s) => s.isOnline);
  const cachedCrewRoute = useAppStore((s) => s.cachedCrewRoute);
  const setCachedCrewRoute = useAppStore((s) => s.setCachedCrewRoute);
  const enqueueCrewUpdate = useAppStore((s) => s.enqueueCrewUpdate);
  const addToast = useAppStore((s) => s.addToast);

  const [busy, setBusy] = useState<string | null>(null);
  const [gpsActive, setGpsActive] = useState(false);

  const myAmbId = user?.ambulanceId || 'amb-108-a1';
  const myAmb = ambulances.find((a) => a.id === myAmbId) || null;

  useEffect(() => {
    let stop: (() => void) | undefined;
    let mounted = true;
    watchLiveGps((lat, lng, speedKmh) => {
      if (!mounted) return;
      setGpsActive(true);
      updateAmbulanceLocation(myAmbId, lat, lng, speedKmh).catch(() => {});
    }).then((unsub) => {
      stop = unsub;
    });
    return () => {
      mounted = false;
      stop?.();
    };
  }, [myAmbId]);

  const activeIncident = useMemo(
    () => incidents.find((i) => i.crewId === myAmbId && i.status !== 'closed') || null,
    [incidents, myAmbId]
  );

  const waitingRequestsCount = incidents.filter((i) => i.status === 'requested').length;

  useEffect(() => {
    if (activeIncident?.assignedHospitalName) {
      setCachedCrewRoute({
        incidentId: activeIncident.id,
        hospitalName: activeIncident.assignedHospitalName,
        etaSeconds: activeIncident.etaSeconds,
        routeGeoJson: activeIncident.routeGeoJson,
        pickupLabel: activeIncident.pickup.label,
        savedAt: Date.now(),
      });
    }
  }, [
    activeIncident?.id,
    activeIncident?.assignedHospitalId,
    activeIncident?.etaSeconds,
    activeIncident?.routeGeoJson,
    setCachedCrewRoute,
  ]);

  const hospitalsWithCap = useMemo(
    () =>
      hospitals
        .filter((h) => Boolean(capacities[h.id]))
        .map((h) => ({ hospital: h, capacity: capacities[h.id] })),
    [hospitals, capacities]
  );

  const isToHospital = activeIncident
    ? ['onboard', 'enroute_hospital', 'arrived', 'handover'].includes(activeIncident.status)
    : false;

  const pickupDistanceKm = useMemo(() => {
    if (!activeIncident || !myAmb) return null;
    return haversineDistanceKm({ lat: myAmb.lat, lng: myAmb.lng }, activeIncident.pickup);
  }, [activeIncident, myAmb]);

  const pickupRoute = useMemo(() => {
    if (!activeIncident || !myAmb || isToHospital) return null;
    return (
      activeIncident.pickupRouteGeoJson ||
      haversineRouteFallback({ lat: myAmb.lat, lng: myAmb.lng }, activeIncident.pickup).geoJson
    );
  }, [activeIncident, myAmb, isToHospital]);

  const hospRoute = useMemo(() => {
    if (!activeIncident) return cachedCrewRoute?.routeGeoJson || null;
    if (activeIncident.routeGeoJson) return activeIncident.routeGeoJson;
    const h = hospitals.find((x) => x.id === activeIncident.assignedHospitalId);
    if (!h) return null;
    return haversineRouteFallback(activeIncident.pickup, { lat: h.lat, lng: h.lng }).geoJson;
  }, [activeIncident, hospitals, cachedCrewRoute]);

  const handleStep = async (nextStatus: IncidentStatus) => {
    if (!activeIncident) return;
    setBusy(nextStatus);
    try {
      await updateCrewIncidentStatus(activeIncident.id, nextStatus);
    } catch (err) {
      addToast({
        type: 'error',
        title: 'Update failed',
        detail: err instanceof Error ? err.message : 'Try again.',
      });
    } finally {
      setBusy(null);
    }
  };

  const handleRefusalReroute = async () => {
    if (!activeIncident?.assignedHospitalId) return;
    setBusy('refuse');
    try {
      if (!isOnline) {
        enqueueCrewUpdate({
          id: generateId('q'),
          incidentId: activeIncident.id,
          kind: 'refuse',
          reason: 'Hospital refused / no capacity on arrival',
          actor: user?.name || 'Crew',
          ts: Date.now(),
        });
        addToast({ type: 'warning', title: 'Refusal queued offline' });
        return;
      }
      await rerouteIncident({
        incidentId: activeIncident.id,
        excludedHospitalId: activeIncident.assignedHospitalId,
        reason: 'Hospital refused / no capacity on arrival',
        trigger: 'crew_refusal',
      });
    } catch (err) {
      addToast({
        type: 'error',
        title: 'Reroute failed',
        detail: err instanceof Error ? err.message : 'Call dispatcher.',
      });
    } finally {
      setBusy(null);
    }
  };

  const nextAction: { status: IncidentStatus; label: string; color: string; icon: React.ReactNode } | null = (() => {
    if (!activeIncident) return null;
    switch (activeIncident.status) {
      case 'assigned':
      case 'matched':
      case 'rerouted':
        return {
          status: 'acknowledged',
          label: 'Accept Assignment',
          color: colors.teal,
          icon: <CheckCircle2 size={19} color="#0B0E11" />,
        };
      case 'acknowledged':
      case 'enroute':
        return {
          status: 'at_pickup',
          label: 'Arrived at Pickup',
          color: colors.amber,
          icon: <MapPin size={19} color="#0B0E11" />,
        };
      case 'at_pickup':
        return {
          status: 'onboard',
          label: 'Patient Onboard',
          color: colors.teal,
          icon: <UserCheck size={19} color="#0B0E11" />,
        };
      case 'onboard':
        return {
          status: 'enroute_hospital',
          label: 'Depart to Hospital ER',
          color: colors.teal,
          icon: <Navigation size={19} color="#0B0E11" />,
        };
      case 'enroute_hospital':
        return {
          status: 'arrived',
          label: 'Arrived at Hospital ER',
          color: colors.emerald,
          icon: <Building2 size={19} color="#0B0E11" />,
        };
      case 'arrived':
        return {
          status: 'handover',
          label: 'Complete Handover',
          color: colors.emerald,
          icon: <CheckCircle2 size={19} color="#0B0E11" />,
        };
      case 'handover':
        return {
          status: 'closed',
          label: 'Close & Go Available',
          color: colors.teal,
          icon: <CheckCircle2 size={19} color="#0B0E11" />,
        };
      default:
        return null;
    }
  })();

  if (!activeIncident) {
    return (
      <View style={styles.root}>
        <HospitalMap
          hospitals={hospitalsWithCap}
          ambulance={myAmb ? { id: myAmb.id, callsign: myAmb.callsign, lat: myAmb.lat, lng: myAmb.lng } : null}
          monsoonMode={settings.monsoonMode}
          height={340}
        />
        <View style={styles.sheet}>
          <View style={styles.handle} />
          <View style={styles.standbyHeader}>
            <View style={[styles.statusDot, { backgroundColor: colors.emerald }]} />
            <Text style={styles.standbyTitle}>Online — Standby</Text>
          </View>
          <Text style={styles.standbySub}>
            {myAmb?.callsign || myAmbId.toUpperCase()} is visible to Dispatcher Web. New assignments appear here immediately.
          </Text>
          <View style={styles.metaStrip}>
            <View style={styles.metaCell}>
              <Crosshair size={14} color={gpsActive ? colors.emerald : colors.textMuted} />
              <Text style={styles.metaCellText}>{gpsActive ? 'GPS Live' : 'GPS Pending'}</Text>
            </View>
            <View style={styles.metaDivider} />
            <View style={styles.metaCell}>
              <Text style={styles.metaCellText}>
                {waitingRequestsCount > 0 ? `${waitingRequestsCount} awaiting dispatch` : 'Queue clear'}
              </Text>
            </View>
          </View>
        </View>
      </View>
    );
  }

  return (
    <View style={styles.root}>
      {/* Live Mission Map */}
      <HospitalMap
        hospitals={hospitalsWithCap}
        pickup={activeIncident.pickup}
        ambulance={myAmb ? { id: myAmb.id, callsign: myAmb.callsign, lat: myAmb.lat, lng: myAmb.lng } : null}
        selectedHospitalId={activeIncident.assignedHospitalId}
        excludedHospitalIds={activeIncident.excludedHospitalIds}
        routeGeoJson={hospRoute}
        pickupRouteGeoJson={pickupRoute}
        monsoonMode={settings.monsoonMode}
        height={295}
      />

      {/* Sleek Captain Mission Sheet */}
      <ScrollView style={styles.sheet} contentContainerStyle={styles.sheetContent}>
        <View style={styles.handle} />

        {/* Headline + Distance/ETA */}
        <View style={styles.headRow}>
          <View style={{ flex: 1 }}>
            <Text style={styles.kicker}>
              {isToHospital ? 'DESTINATION HOSPITAL' : 'PICKUP LOCATION'}
            </Text>
            <Text style={styles.destTitle} numberOfLines={1}>
              {isToHospital
                ? activeIncident.assignedHospitalName || 'Hospital'
                : activeIncident.pickup.label}
            </Text>
            <Text style={styles.destSub}>
              {CONDITIONS[activeIncident.condition].label} • S{activeIncident.severity} • Age {activeIncident.ageBand}
            </Text>
          </View>
          <View style={styles.etaBox}>
            <Text style={styles.etaVal}>
              {!isToHospital && pickupDistanceKm !== null
                ? `${pickupDistanceKm.toFixed(1)} km`
                : formatEta(activeIncident.etaSeconds)}
            </Text>
            <Text style={styles.etaLbl}>{isToHospital ? 'ETA' : 'AWAY'}</Text>
          </View>
        </View>

        <RideProgressBar status={activeIncident.status} />

        {/* Target summary */}
        <View style={styles.detailCard}>
          <View style={styles.detailRow}>
            <Building2 size={15} color={colors.tealLight} />
            <Text style={styles.detailText} numberOfLines={1}>
              ER: <Text style={styles.bold}>{activeIncident.assignedHospitalName || 'Assigning'}</Text>
            </Text>
          </View>
          <View style={styles.detailRow}>
            <MapPin size={15} color={colors.redLight} />
            <Text style={styles.detailText} numberOfLines={1}>
              Pickup: <Text style={styles.bold}>{activeIncident.pickup.label}</Text>
            </Text>
          </View>
        </View>

        {/* Primary Next-Step Action */}
        {nextAction ? (
          <Pressable
            onPress={() => handleStep(nextAction.status)}
            disabled={busy !== null}
            style={({ pressed }) => [
              styles.primaryBtn,
              { backgroundColor: nextAction.color },
              pressed && { opacity: 0.9 },
              busy !== null && { opacity: 0.6 },
            ]}
          >
            {busy === nextAction.status ? (
              <ActivityIndicator size="small" color="#0B0E11" />
            ) : (
              <>
                {nextAction.icon}
                <Text style={styles.primaryBtnText}>{nextAction.label}</Text>
              </>
            )}
          </Pressable>
        ) : null}

        {/* Quiet, high-clarity secondary refusal action */}
        {activeIncident.assignedHospitalId && !['handover', 'closed'].includes(activeIncident.status) ? (
          <Pressable
            onPress={handleRefusalReroute}
            disabled={busy !== null}
            style={styles.refuseBtn}
          >
            {busy === 'refuse' ? (
              <ActivityIndicator size="small" color={colors.redLight} />
            ) : (
              <>
                <AlertOctagon size={16} color={colors.redLight} />
                <Text style={styles.refuseText}>Hospital Refused / No Capacity — Reroute</Text>
              </>
            )}
          </Pressable>
        ) : null}

        {!isOnline ? (
          <View style={styles.offlineBox}>
            <WifiOff size={13} color={colors.amberLight} />
            <Text style={styles.offlineText}>Offline — route cached, updates queued.</Text>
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
    paddingHorizontal: 16,
    paddingTop: 10,
  },
  sheetContent: { paddingBottom: 24, gap: 14 },
  handle: {
    alignSelf: 'center',
    width: 36,
    height: 4,
    borderRadius: 2,
    backgroundColor: colors.surfaceBorderStrong,
    marginBottom: 4,
  },
  standbyHeader: { flexDirection: 'row', alignItems: 'center', gap: 9, marginTop: 10 },
  statusDot: { width: 10, height: 10, borderRadius: 5 },
  standbyTitle: { fontFamily: fonts.bold, fontSize: 20, color: colors.text },
  standbySub: { fontFamily: fonts.regular, fontSize: 13, color: colors.textSecondary, lineHeight: 19, marginTop: 6 },
  metaStrip: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.surfaceBorder,
    borderRadius: radii.md,
    paddingVertical: 12,
    marginTop: 16,
  },
  metaCell: { flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6 },
  metaCellText: { fontFamily: fonts.semibold, fontSize: 12.5, color: colors.textSecondary },
  metaDivider: { width: 1, height: 18, backgroundColor: colors.surfaceBorder },
  headRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  kicker: { fontFamily: fonts.semibold, fontSize: 9.5, color: colors.textMuted, letterSpacing: 0.8 },
  destTitle: { fontFamily: fonts.bold, fontSize: 19, color: colors.text, marginTop: 1 },
  destSub: { fontFamily: fonts.medium, fontSize: 12, color: colors.textSecondary, marginTop: 2 },
  etaBox: {
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.surfaceBorderStrong,
    borderRadius: radii.md,
    paddingHorizontal: 12,
    paddingVertical: 8,
    alignItems: 'center',
    minWidth: 74,
  },
  etaVal: { fontFamily: fonts.bold, fontSize: 14.5, color: colors.tealLight },
  etaLbl: { fontFamily: fonts.semibold, fontSize: 9, color: colors.textMuted, letterSpacing: 0.7 },
  detailCard: {
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.surfaceBorder,
    borderRadius: radii.md,
    padding: 12,
    gap: 8,
  },
  detailRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  detailText: { flex: 1, fontFamily: fonts.regular, fontSize: 12.5, color: colors.textSecondary },
  bold: { fontFamily: fonts.semibold, color: colors.text },
  primaryBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    height: 52,
    borderRadius: radii.md,
  },
  primaryBtnText: { fontFamily: fonts.bold, fontSize: 15, color: '#0B0E11' },
  refuseBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    height: 44,
    borderRadius: radii.md,
    backgroundColor: colors.redBg,
    borderWidth: 1,
    borderColor: colors.redBorder,
  },
  refuseText: { fontFamily: fonts.semibold, fontSize: 12.5, color: colors.redLight },
  offlineBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    backgroundColor: colors.amberBg,
    borderWidth: 1,
    borderColor: colors.amberBorder,
    borderRadius: radii.sm,
    paddingHorizontal: 10,
    paddingVertical: 7,
  },
  offlineText: { fontFamily: fonts.medium, fontSize: 11.5, color: colors.amberLight },
});
