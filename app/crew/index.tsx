import React, { useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Linking,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
} from 'react-native';
import {
  AlertOctagon,
  Building2,
  CheckCircle2,
  Crosshair,
  MapPin,
  Navigation,
  Phone,
  UserCheck,
  WifiOff,
  X,
} from 'lucide-react-native';
import { ExpandableMapSheet } from '@/components/ExpandableMapSheet';
import { HospitalMap } from '@/components/HospitalMap';
import { RideProgressBar } from '@/components/RideProgressBar';
import { CONDITIONS } from '@/constants/conditions';
import { colors, fonts, radii } from '@/constants/theme';
import { formatAge, formatEta, generateId, isIncidentStale } from '@/lib/format';
import { GpsPermissionState, watchLiveGps } from '@/lib/location';
import { fetchRoute, haversineDistanceKm, haversineRouteFallback } from '@/lib/routing';
import { rerouteIncident, updateCrewIncidentStatus } from '@/services/dispatchService';
import { updateAmbulanceLocation } from '@/services/firestoreService';
import { useAppStore } from '@/store/useAppStore';
import { GeoJsonLineString, IncidentStatus } from '@/types';

const REFUSAL_REASONS = [
  'No ICU bed available',
  'Specialist unavailable',
  'CT / Cathlab equipment down',
  'ER overloaded / diversion',
];

export default function CrewHomeScreen() {
  const { height: screenH } = useWindowDimensions();
  const mapHeight = Math.min(310, Math.max(210, Math.round(screenH * 0.35)));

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
  const [gpsState, setGpsState] = useState<GpsPermissionState>('asking');
  const [gpsAttempt, setGpsAttempt] = useState(0);
  const [showRefuseModal, setShowRefuseModal] = useState(false);
  const [refuseReason, setRefuseReason] = useState(REFUSAL_REASONS[0]);
  const [openedStaleId, setOpenedStaleId] = useState<string | null>(null);
  const [osrmHospRoute, setOsrmHospRoute] = useState<GeoJsonLineString | null>(null);

  const gpsActive = gpsState === 'live';

  const myAmbId = user?.ambulanceId || 'amb-108-a1';
  const myAmb = ambulances.find((a) => a.id === myAmbId) || null;

  // Last hospital where this unit left off (e.g. AIMS Dombivli) — used if GPS permission isn't granted
  const lastHospital = useMemo(() => {
    const prev = incidents.find((i) => i.crewId === myAmbId && i.assignedHospitalId);
    if (!prev?.assignedHospitalId) return null;
    return hospitals.find((h) => h.id === prev.assignedHospitalId) || null;
  }, [incidents, hospitals, myAmbId]);

  const effectiveAmb = useMemo(() => {
    if (!myAmb) return null;
    if (gpsActive) return myAmb;
    if (lastHospital) {
      return {
        ...myAmb,
        lat: lastHospital.lat,
        lng: lastHospital.lng,
        area: `${lastHospital.shortName} (last drop-off)`,
      };
    }
    return myAmb;
  }, [myAmb, gpsActive, lastHospital]);

  useEffect(() => {
    let stop: (() => void) | undefined;
    let mounted = true;
    watchLiveGps(
      (lat, lng, speedKmh) => {
        if (!mounted) return;
        updateAmbulanceLocation(myAmbId, lat, lng, speedKmh).catch(() => {});
      },
      (state) => {
        if (!mounted) return;
        setGpsState(state);
      }
    ).then((unsub) => {
      stop = unsub;
    });
    return () => {
      mounted = false;
      stop?.();
    };
  }, [myAmbId, gpsAttempt]);

  // Mirror Dispatcher Web: fresh missions auto-open; stale (>2h) missions stay in Standby until explicitly opened
  const freshMission = useMemo(
    () =>
      incidents.find(
        (i) => i.crewId === myAmbId && i.status !== 'closed' && !isIncidentStale(i)
      ) || null,
    [incidents, myAmbId]
  );

  const staleMission = useMemo(
    () =>
      incidents.find(
        (i) => i.crewId === myAmbId && i.status !== 'closed' && isIncidentStale(i)
      ) || null,
    [incidents, myAmbId]
  );

  const activeIncident =
    freshMission || (openedStaleId && staleMission?.id === openedStaleId ? staleMission : null);
  const isViewingStale = Boolean(activeIncident && isIncidentStale(activeIncident));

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

  const assignedHosp = activeIncident?.assignedHospitalId
    ? hospitals.find((h) => h.id === activeIncident.assignedHospitalId) || null
    : null;

  const isToHospital = activeIncident
    ? ['onboard', 'enroute_hospital', 'arrived', 'handover'].includes(activeIncident.status)
    : false;

  const pickupDistanceKm = useMemo(() => {
    if (!activeIncident || !effectiveAmb) return null;
    return haversineDistanceKm({ lat: effectiveAmb.lat, lng: effectiveAmb.lng }, activeIncident.pickup);
  }, [activeIncident, effectiveAmb]);

  const pickupRoute = useMemo(() => {
    if (!activeIncident || !effectiveAmb || isToHospital) return null;
    return (
      activeIncident.pickupRouteGeoJson ||
      haversineRouteFallback({ lat: effectiveAmb.lat, lng: effectiveAmb.lng }, activeIncident.pickup).geoJson
    );
  }, [activeIncident, effectiveAmb, isToHospital]);

  // Auto-upgrade any straight-line (<=2 pts) hospital route into a real OSRM road route
  useEffect(() => {
    if (!activeIncident || !assignedHosp || !isToHospital) {
      setOsrmHospRoute(null);
      return;
    }
    const existingPts = activeIncident.routeGeoJson?.coordinates?.length || 0;
    if (existingPts >= 3) {
      setOsrmHospRoute(null);
      return;
    }
    const origin = effectiveAmb
      ? { lat: effectiveAmb.lat, lng: effectiveAmb.lng }
      : activeIncident.pickup;
    let cancelled = false;
    fetchRoute(origin, { lat: assignedHosp.lat, lng: assignedHosp.lng }).then((res) => {
      if (!cancelled && res.geoJson.coordinates.length >= 2) {
        setOsrmHospRoute(res.geoJson);
      }
    });
    return () => {
      cancelled = true;
    };
  }, [
    activeIncident?.id,
    activeIncident?.assignedHospitalId,
    activeIncident?.routeGeoJson?.coordinates?.length,
    isToHospital,
    assignedHosp?.lat,
    assignedHosp?.lng,
  ]);

  const hospRoute = useMemo(() => {
    if (osrmHospRoute) return osrmHospRoute;
    if (!activeIncident) return cachedCrewRoute?.routeGeoJson || null;
    if (activeIncident.routeGeoJson) return activeIncident.routeGeoJson;
    if (!assignedHosp) return null;
    return haversineRouteFallback(activeIncident.pickup, { lat: assignedHosp.lat, lng: assignedHosp.lng }).geoJson;
  }, [osrmHospRoute, activeIncident, assignedHosp, cachedCrewRoute]);

  const handleOpenMaps = () => {
    if (!activeIncident) return;
    const dest = isToHospital && assignedHosp ? { lat: assignedHosp.lat, lng: assignedHosp.lng } : activeIncident.pickup;
    const url = `https://www.google.com/maps/dir/?api=1&destination=${dest.lat},${dest.lng}&travelmode=driving`;
    Linking.openURL(url).catch(() => {
      addToast({ type: 'error', title: 'Could not open Maps' });
    });
  };

  const handleCallHospital = () => {
    if (!assignedHosp?.phone) return;
    Linking.openURL(`tel:${assignedHosp.phone.replace(/[^\d+]/g, '')}`).catch(() => {});
  };

  const handleStep = async (nextStatus: IncidentStatus) => {
    if (!activeIncident) return;
    setBusy(nextStatus);
    try {
      await updateCrewIncidentStatus(
        activeIncident.id,
        nextStatus,
        undefined,
        nextStatus === 'closed' && gpsActive
      );
      if (nextStatus === 'closed') {
        setOpenedStaleId(null);
        // Immediately refresh live device GPS so Standby shows the crew's real current position
        setGpsAttempt((v) => v + 1);
      }
    } catch (err) {
      addToast({ type: 'error', title: 'Update failed', detail: err instanceof Error ? err.message : 'Try again.' });
    } finally {
      setBusy(null);
    }
  };

  const handleConfirmRefusal = async () => {
    if (!activeIncident?.assignedHospitalId) return;
    setShowRefuseModal(false);
    setBusy('refuse');
    try {
      if (!isOnline) {
        enqueueCrewUpdate({
          id: generateId('q'),
          incidentId: activeIncident.id,
          kind: 'refuse',
          reason: refuseReason,
          actor: user?.name || 'Crew',
          ts: Date.now(),
        });
        addToast({ type: 'warning', title: 'Refusal queued offline' });
        return;
      }
      await rerouteIncident({
        incidentId: activeIncident.id,
        excludedHospitalId: activeIncident.assignedHospitalId,
        reason: refuseReason,
        trigger: 'crew_refusal',
      });
    } catch (err) {
      addToast({ type: 'error', title: 'Reroute failed', detail: err instanceof Error ? err.message : 'Call dispatcher.' });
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
        return { status: 'acknowledged', label: 'Accept Assignment', color: colors.teal, icon: <CheckCircle2 size={20} color="#0B0E11" /> };
      case 'acknowledged':
      case 'enroute':
        return { status: 'at_pickup', label: 'Arrived at Pickup', color: colors.amber, icon: <MapPin size={20} color="#0B0E11" /> };
      case 'at_pickup':
        return { status: 'onboard', label: 'Patient Onboard', color: colors.teal, icon: <UserCheck size={20} color="#0B0E11" /> };
      case 'onboard':
        return { status: 'enroute_hospital', label: 'Depart to Hospital ER', color: colors.teal, icon: <Navigation size={20} color="#0B0E11" /> };
      case 'enroute_hospital':
        return { status: 'arrived', label: 'Arrived at Hospital ER', color: colors.emerald, icon: <Building2 size={20} color="#0B0E11" /> };
      case 'arrived':
        return { status: 'handover', label: 'Complete Handover', color: colors.emerald, icon: <CheckCircle2 size={20} color="#0B0E11" /> };
      case 'handover':
        return { status: 'closed', label: 'Close & Go Available', color: colors.teal, icon: <CheckCircle2 size={20} color="#0B0E11" /> };
      default:
        return null;
    }
  })();

  if (!activeIncident) {
    return (
      <View style={styles.root}>
        <HospitalMap
          hospitals={hospitalsWithCap}
          ambulance={effectiveAmb ? { id: effectiveAmb.id, callsign: effectiveAmb.callsign, lat: effectiveAmb.lat, lng: effectiveAmb.lng } : null}
          monsoonMode={settings.monsoonMode}
          height={mapHeight + 40}
        />
        <View style={styles.sheet}>
          <View style={styles.handle} />
          <View style={styles.standbyHeader}>
            <View style={[styles.statusDot, { backgroundColor: colors.emerald }]} />
            <Text style={styles.standbyTitle}>Online — Standby</Text>
          </View>
          <Text style={styles.standbySub}>
            {effectiveAmb?.callsign || myAmbId.toUpperCase()} is visible to Dispatcher Web.
            {!gpsActive && lastHospital
              ? ` Defaulting near ${lastHospital.shortName} until GPS is enabled.`
              : ' New assignments appear with chime & alert.'}
          </Text>
          {(gpsState === 'denied' || gpsState === 'unavailable') ? (
            <Pressable onPress={() => setGpsAttempt((v) => v + 1)} style={styles.staleCard}>
              <View style={{ flex: 1 }}>
                <Text style={styles.staleTitle}>Location permission needed</Text>
                <Text style={styles.staleSub}>
                  {lastHospital
                    ? `Using last hospital: ${lastHospital.shortName}`
                    : 'Tap to allow live ambulance GPS sharing.'}
                </Text>
              </View>
              <Text style={styles.staleAction}>Allow GPS</Text>
            </Pressable>
          ) : null}
          <View style={styles.metaStrip}>
            <Pressable onPress={() => setGpsAttempt((v) => v + 1)} style={styles.metaCell}>
              <Crosshair size={14} color={gpsActive ? colors.emerald : colors.amberLight} />
              <Text style={[styles.metaCellText, !gpsActive && { color: colors.amberLight }]}>
                {gpsActive ? 'GPS Live' : 'Retry GPS'}
              </Text>
            </Pressable>
            <View style={styles.metaDivider} />
            <View style={styles.metaCell}>
              <Text style={styles.metaCellText}>
                {waitingRequestsCount > 0 ? `${waitingRequestsCount} awaiting dispatch` : 'Queue clear'}
              </Text>
            </View>
          </View>

          {staleMission ? (
            <Pressable
              onPress={() => setOpenedStaleId(staleMission.id)}
              style={styles.staleCard}
            >
              <View style={{ flex: 1 }}>
                <Text style={styles.staleTitle}>
                  STALE • Open mission ({formatAge(staleMission.createdAt)})
                </Text>
                <Text style={styles.staleSub} numberOfLines={1}>
                  {staleMission.assignedHospitalName || staleMission.pickup.label}
                </Text>
              </View>
              <Text style={styles.staleAction}>Open →</Text>
            </Pressable>
          ) : null}
        </View>
      </View>
    );
  }

  return (
    <View style={styles.root}>
      {/* Full-bleed Blinkit/Uber-style live map */}
      <HospitalMap
        hospitals={hospitalsWithCap}
        pickup={isToHospital ? null : activeIncident.pickup}
        ambulance={effectiveAmb ? { id: effectiveAmb.id, callsign: effectiveAmb.callsign, lat: effectiveAmb.lat, lng: effectiveAmb.lng } : null}
        selectedHospitalId={activeIncident.assignedHospitalId}
        excludedHospitalIds={activeIncident.excludedHospitalIds}
        routeGeoJson={hospRoute}
        pickupRouteGeoJson={pickupRoute}
        monsoonMode={settings.monsoonMode}
        height="100%"
        bottomPadding={Math.round(screenH * 0.34)}
      />

      <ExpandableMapSheet
        peekHeight={Math.round(screenH * 0.33)}
        peekContent={
          <>
            {isViewingStale ? (
              <View style={styles.staleCard}>
                <View style={{ flex: 1 }}>
                  <Text style={styles.staleTitle}>
                    STALE • Opened {formatAge(activeIncident.createdAt)}
                  </Text>
                  <Text style={styles.staleSub}>Close if this test mission is already done.</Text>
                </View>
                <Pressable onPress={() => setOpenedStaleId(null)} style={styles.staleBackBtn}>
                  <Text style={styles.staleBackText}>← Standby</Text>
                </Pressable>
              </View>
            ) : null}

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
          </>
        }
        expandedContent={
          <>
            {activeIncident.reroutedFromHospital ? (
              <View style={styles.rerouteNote}>
                <Text style={styles.rerouteText}>
                  Rerouted from {activeIncident.reroutedFromHospital}
                </Text>
              </View>
            ) : null}

            <View style={styles.quickRow}>
              <Pressable onPress={handleOpenMaps} style={styles.quickBtn}>
                <Navigation size={14} color={colors.tealLight} />
                <Text style={styles.quickText}>Navigate</Text>
              </Pressable>
              {assignedHosp?.phone ? (
                <Pressable onPress={handleCallHospital} style={styles.quickBtn}>
                  <Phone size={14} color={colors.textSecondary} />
                  <Text style={styles.quickText}>Call ER</Text>
                </Pressable>
              ) : null}
              <Pressable onPress={() => setGpsAttempt((v) => v + 1)} style={styles.quickBtn}>
                <Crosshair size={14} color={gpsActive ? colors.emerald : colors.amberLight} />
                <Text style={styles.quickText}>{gpsActive ? 'GPS Live' : 'Retry GPS'}</Text>
              </Pressable>
            </View>

            <View style={styles.detailCard}>
              <View style={styles.detailRow}>
                <Building2 size={15} color={colors.tealLight} />
                <View style={{ flex: 1 }}>
                  <Text style={styles.detailText} numberOfLines={1}>
                    ER: <Text style={styles.bold}>{activeIncident.assignedHospitalName || 'Assigning'}</Text>
                  </Text>
                  <Text
                    style={[
                      styles.erStatus,
                      {
                        color:
                          activeIncident.hospitalAlertStatus === 'accepted'
                            ? colors.emerald
                            : colors.amberLight,
                      },
                    ]}
                  >
                    {activeIncident.hospitalAlertStatus === 'accepted'
                      ? 'ER Confirmed Ready'
                      : 'Awaiting ER confirmation'}
                  </Text>
                </View>
              </View>
              <View style={styles.detailRow}>
                <MapPin size={15} color={colors.redLight} />
                <Text style={styles.detailText} numberOfLines={1}>
                  Pickup: <Text style={styles.bold}>{activeIncident.pickup.label}</Text>
                </Text>
              </View>
            </View>

            {activeIncident.assignedHospitalId && !['handover', 'closed'].includes(activeIncident.status) ? (
              <Pressable
                onPress={() => setShowRefuseModal(true)}
                disabled={busy !== null}
                style={styles.refuseBtn}
              >
                <AlertOctagon size={16} color={colors.redLight} />
                <Text style={styles.refuseText}>Hospital Refused / No Capacity — Reroute</Text>
              </Pressable>
            ) : null}

            {!isOnline ? (
              <View style={styles.offlineBox}>
                <WifiOff size={13} color={colors.amberLight} />
                <Text style={styles.offlineText}>Offline — route cached, updates queued.</Text>
              </View>
            ) : null}
          </>
        }
      />

      {/* Structured Refusal Reason Modal (prevents accidental one-tap reroutes) */}
      <Modal visible={showRefuseModal} transparent animationType="fade" onRequestClose={() => setShowRefuseModal(false)}>
        <View style={styles.overlay}>
          <View style={styles.modalCard}>
            <View style={styles.modalHead}>
              <Text style={styles.modalTitle}>Select Refusal Reason</Text>
              <Pressable onPress={() => setShowRefuseModal(false)} hitSlop={8}>
                <X size={18} color={colors.textSecondary} />
              </Pressable>
            </View>
            <Text style={styles.modalSub}>
              {activeIncident.assignedHospitalName} will be excluded and Tayyar will auto-reroute to the next ready ER.
            </Text>
            <View style={{ gap: 8 }}>
              {REFUSAL_REASONS.map((r) => {
                const active = refuseReason === r;
                return (
                  <Pressable
                    key={r}
                    onPress={() => setRefuseReason(r)}
                    style={[styles.reasonChip, active && styles.reasonChipActive]}
                  >
                    <Text style={[styles.reasonText, active && { color: colors.redLight }]}>{r}</Text>
                  </Pressable>
                );
              })}
            </View>
            <Pressable onPress={handleConfirmRefusal} style={styles.modalConfirmBtn}>
              <Text style={styles.modalConfirmText}>Confirm Reroute</Text>
            </Pressable>
          </View>
        </View>
      </Modal>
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
  sheetContent: { paddingBottom: 24, gap: 12 },
  handle: { alignSelf: 'center', width: 36, height: 4, borderRadius: 2, backgroundColor: colors.surfaceBorderStrong, marginBottom: 4 },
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
  rerouteNote: {
    backgroundColor: colors.amberBg,
    borderWidth: 1,
    borderColor: colors.amberBorder,
    borderRadius: radii.sm,
    paddingHorizontal: 10,
    paddingVertical: 6,
  },
  rerouteText: { fontFamily: fonts.semibold, fontSize: 11.5, color: colors.amberLight },
  quickRow: { flexDirection: 'row', gap: 8 },
  quickBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
    height: 38,
    borderRadius: radii.sm,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.surfaceBorder,
  },
  quickText: { fontFamily: fonts.semibold, fontSize: 12, color: colors.text },
  detailCard: {
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.surfaceBorder,
    borderRadius: radii.md,
    padding: 12,
    gap: 9,
  },
  detailRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  detailText: { fontFamily: fonts.regular, fontSize: 12.5, color: colors.textSecondary },
  erStatus: { fontFamily: fonts.semibold, fontSize: 11, marginTop: 1 },
  bold: { fontFamily: fonts.semibold, color: colors.text },
  primaryBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    height: 54,
    borderRadius: radii.md,
  },
  primaryBtnText: { fontFamily: fonts.bold, fontSize: 15.5, color: '#0B0E11' },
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
  overlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.75)', alignItems: 'center', justifyContent: 'center', padding: 20 },
  modalCard: {
    width: '100%',
    maxWidth: 380,
    backgroundColor: colors.bgElevated,
    borderWidth: 1,
    borderColor: colors.surfaceBorderStrong,
    borderRadius: radii.xl,
    padding: 20,
    gap: 12,
  },
  modalHead: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  modalTitle: { fontFamily: fonts.bold, fontSize: 16, color: colors.text },
  modalSub: { fontFamily: fonts.regular, fontSize: 12, color: colors.textSecondary, lineHeight: 17 },
  reasonChip: {
    paddingHorizontal: 12,
    paddingVertical: 11,
    borderRadius: radii.sm,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.surfaceBorder,
  },
  reasonChipActive: { backgroundColor: colors.redBg, borderColor: colors.red },
  reasonText: { fontFamily: fonts.semibold, fontSize: 13, color: colors.textSecondary },
  modalConfirmBtn: {
    height: 48,
    borderRadius: radii.md,
    backgroundColor: colors.red,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 4,
  },
  modalConfirmText: { fontFamily: fonts.bold, fontSize: 14, color: '#FFFFFF' },
  staleCard: {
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
  staleAction: { fontFamily: fonts.bold, fontSize: 11.5, color: colors.amberLight },
  staleBackBtn: {
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: radii.sm,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.surfaceBorderStrong,
  },
  staleBackText: { fontFamily: fonts.semibold, fontSize: 11, color: colors.text },
});
