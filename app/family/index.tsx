import React, { useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
} from 'react-native';
import { useRouter } from 'expo-router';
import {
  Ambulance,
  ArrowRight,
  Building2,
  Crosshair,
  MapPin,
} from 'lucide-react-native';
import { HospitalMap } from '@/components/HospitalMap';
import { AGE_BANDS, CONDITION_LIST } from '@/constants/conditions';
import { DOMBIVLI_CENTER, MUMBAI_PICKUP_PRESETS } from '@/constants/mumbai';
import { colors, fonts, radii } from '@/constants/theme';
import { formatAge, formatEta, isIncidentStale } from '@/lib/format';
import { requestCurrentLocation } from '@/lib/location';
import { matchHospitals } from '@/lib/match';
import { haversineDistanceKm } from '@/lib/routing';
import { requestEmergencyFromFamily } from '@/services/dispatchService';
import { useAppStore } from '@/store/useAppStore';
import { AgeBand, Condition, PickupLocation, Severity } from '@/types';

export default function FamilyBookScreen() {
  const router = useRouter();
  const { height: screenH } = useWindowDimensions();
  const mapHeight = Math.min(310, Math.max(200, Math.round(screenH * 0.34)));

  const hospitals = useAppStore((s) => s.hospitals);
  const capacities = useAppStore((s) => s.capacities);
  const ambulances = useAppStore((s) => s.ambulances);
  const settings = useAppStore((s) => s.settings);
  const incidents = useAppStore((s) => s.incidents);
  const addToast = useAppStore((s) => s.addToast);

  const [condition, setCondition] = useState<Condition>('cardiac');
  const [severity, setSeverity] = useState<Severity>(3);
  const [ageBand, setAgeBand] = useState<AgeBand>('40-59');
  const [pickup, setPickup] = useState<PickupLocation>({
    lat: DOMBIVLI_CENTER.lat,
    lng: DOMBIVLI_CENTER.lng,
    label: 'Dombivli Station East',
  });
  const [gpsGranted, setGpsGranted] = useState<boolean | null>(null);
  const [showPresets, setShowPresets] = useState(false);
  const [locLoading, setLocLoading] = useState(false);
  const [booking, setBooking] = useState(false);

  const activeIncident = useMemo(
    () => incidents.find((i) => i.status !== 'closed' && !isIncidentStale(i)) || null,
    [incidents]
  );

  const staleIncident = useMemo(
    () => incidents.find((i) => i.status !== 'closed' && isIncidentStale(i)) || null,
    [incidents]
  );

  useEffect(() => {
    if (activeIncident) {
      router.replace('/family/track' as never);
    }
  }, [activeIncident?.id, router]);

  const hospitalsWithCap = useMemo(
    () =>
      hospitals
        .filter((h) => Boolean(capacities[h.id]))
        .map((h) => ({ hospital: h, capacity: capacities[h.id] })),
    [hospitals, capacities]
  );

  const nearestFreeAmb = useMemo(() => {
    const free = ambulances.filter((a) => a.status === 'available');
    if (free.length === 0) return null;
    return free
      .map((a) => ({
        amb: a,
        km: haversineDistanceKm(pickup, { lat: a.lat, lng: a.lng }),
      }))
      .sort((a, b) => a.km - b.km)[0];
  }, [ambulances, pickup]);

  const freeCount = ambulances.filter((a) => a.status === 'available').length;

  // Default fallback when GPS is denied: near the last hospital this family incident visited (e.g. AIMS Dombivli)
  const lastHospitalFallback = useMemo(() => {
    const prev = incidents.find((i) => i.assignedHospitalId);
    if (!prev?.assignedHospitalId) return null;
    const hosp = hospitals.find((h) => h.id === prev.assignedHospitalId);
    if (!hosp) return null;
    return { lat: hosp.lat, lng: hosp.lng, label: `${hosp.shortName} (last location)` };
  }, [incidents, hospitals]);

  const detectLocation = async () => {
    setLocLoading(true);
    try {
      const fix = await requestCurrentLocation(lastHospitalFallback);
      setGpsGranted(fix.granted);
      setPickup({ lat: fix.lat, lng: fix.lng, label: fix.label });
    } finally {
      setLocLoading(false);
    }
  };

  useEffect(() => {
    detectLocation();
  }, [lastHospitalFallback?.lat, lastHospitalFallback?.lng]);

  const topCandidates = useMemo(() => {
    if (hospitalsWithCap.length === 0) return [];
    return matchHospitals({
      condition,
      pickup,
      hospitals: hospitalsWithCap,
      timeOfDayMode: settings.timeOfDayMode,
      monsoonMode: settings.monsoonMode,
      topN: 3,
    });
  }, [condition, pickup, hospitalsWithCap, settings.timeOfDayMode, settings.monsoonMode]);

  const topHospital = topCandidates[0] || null;

  const handleBook = async () => {
    setBooking(true);
    try {
      await requestEmergencyFromFamily({
        condition,
        severity,
        ageBand,
        pickup,
        precomputedCandidates: topCandidates,
      });
      router.replace('/family/track' as never);
    } catch (err) {
      addToast({
        type: 'error',
        title: 'Booking failed',
        detail: err instanceof Error ? err.message : 'Please try again.',
      });
    } finally {
      setBooking(false);
    }
  };

  return (
    <View style={styles.root}>
      <View style={styles.mapArea}>
        <HospitalMap
          hospitals={hospitalsWithCap}
          pickup={pickup}
          monsoonMode={settings.monsoonMode}
          onMapClick={(lat, lng) =>
            setPickup({ lat, lng, label: `Pin (${lat.toFixed(4)}, ${lng.toFixed(4)})` })
          }
          height={mapHeight}
        />

        <View style={styles.floatPill}>
          <View style={[styles.liveDot, { backgroundColor: freeCount > 0 ? colors.emerald : colors.amber }]} />
          <Text style={styles.floatPillText}>
            {freeCount > 0
              ? `${freeCount} unit${freeCount > 1 ? 's' : ''} available${
                  nearestFreeAmb && nearestFreeAmb.km <= 15
                    ? ` • ~${nearestFreeAmb.km.toFixed(1)} km away`
                    : ' in MMR'
                }`
              : 'All units busy — dispatcher assigns next'}
          </Text>
        </View>
      </View>

      <ScrollView style={styles.sheet} contentContainerStyle={styles.sheetContent}>
        <View style={styles.handle} />

        {staleIncident ? (
          <Pressable
            onPress={() => router.push('/family/track' as never)}
            style={styles.staleBanner}
          >
            <View style={{ flex: 1 }}>
              <Text style={styles.staleTitle}>
                Previous request still open ({formatAge(staleIncident.createdAt)})
              </Text>
              <Text style={styles.staleSub} numberOfLines={1}>
                {staleIncident.assignedHospitalName || staleIncident.pickup.label}
              </Text>
            </View>
            <Text style={styles.staleAction}>View →</Text>
          </Pressable>
        ) : null}

        {/* Pickup Row + GPS Retry + Preset toggle */}
        <Pressable onPress={() => setShowPresets((v) => !v)} style={styles.pickupRow}>
          <View style={styles.pickupPinDot} />
          <View style={{ flex: 1 }}>
            <Text style={styles.kicker}>PICKUP (TAP TO PICK AREA OR MAP)</Text>
            <Text style={styles.pickupValue} numberOfLines={1}>
              {pickup.label}
            </Text>
            {gpsGranted === false ? (
              <Text style={styles.gpsWarn}>GPS off — tap icon to retry or choose area</Text>
            ) : null}
          </View>
          <Pressable onPress={detectLocation} style={styles.gpsBtn} hitSlop={8}>
            {locLoading ? (
              <ActivityIndicator size="small" color={colors.tealLight} />
            ) : (
              <Crosshair size={16} color={colors.tealLight} />
            )}
          </Pressable>
        </Pressable>

        {showPresets ? (
          <View style={styles.presetWrap}>
            {MUMBAI_PICKUP_PRESETS.map((p) => (
              <Pressable
                key={p.label}
                onPress={() => {
                  setPickup(p);
                  setShowPresets(false);
                }}
                style={[styles.presetChip, pickup.label === p.label && styles.presetChipActive]}
              >
                <Text style={[styles.presetText, pickup.label === p.label && { color: colors.tealLight }]}>
                  {p.label.split(' (')[0]}
                </Text>
              </Pressable>
            ))}
          </View>
        ) : null}

        {/* Condition selector */}
        <View style={styles.section}>
          <Text style={styles.kicker}>EMERGENCY</Text>
          <View style={styles.condRow}>
            {CONDITION_LIST.map((c) => {
              const active = condition === c.id;
              return (
                <Pressable
                  key={c.id}
                  onPress={() => setCondition(c.id)}
                  style={[styles.condChip, active && styles.condChipActive]}
                >
                  <Text style={[styles.condText, active && styles.condTextActive]}>
                    {c.shortLabel}
                  </Text>
                </Pressable>
              );
            })}
          </View>
        </View>

        {/* Severity (plain language for families) */}
        <View style={styles.section}>
          <Text style={styles.kicker}>HOW URGENT?</Text>
          <View style={styles.segRow}>
            {([1, 2, 3] as Severity[]).map((s) => {
              const active = severity === s;
              return (
                <Pressable
                  key={s}
                  onPress={() => setSeverity(s)}
                  style={[
                    styles.segBtn,
                    active && (s === 3 ? styles.segCrit : styles.segActive),
                  ]}
                >
                  <Text
                    numberOfLines={1}
                    style={[
                      styles.segText,
                      active && (s === 3 ? { color: colors.redLight } : { color: colors.text }),
                    ]}
                  >
                    {s === 1 ? 'Moderate' : s === 2 ? 'Urgent' : 'Life-threatening'}
                  </Text>
                </Pressable>
              );
            })}
          </View>
        </View>

        {/* Visible 2x3 Age Band Grid (no hidden off-screen scroll) */}
        <View style={styles.section}>
          <Text style={styles.kicker}>AGE BAND</Text>
          <View style={styles.ageGrid}>
            {AGE_BANDS.map((band) => {
              const active = ageBand === band;
              return (
                <Pressable
                  key={band}
                  onPress={() => setAgeBand(band)}
                  style={[styles.ageChip, active && styles.ageChipActive]}
                >
                  <Text style={[styles.ageText, active && { color: colors.tealLight }]}>{band}</Text>
                </Pressable>
              );
            })}
          </View>
        </View>

        {/* Estimated Ready Hospital preview (assigned live by Dispatcher after booking) */}
        {topHospital ? (
          <View style={styles.destPreview}>
            <View style={styles.destIcon}>
              <Building2 size={17} color={colors.tealLight} />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.kicker}>SUGGESTED READY ER • DISPATCHER CONFIRMS</Text>
              <Text style={styles.destTitle} numberOfLines={1}>
                {topHospital.hospitalName}
              </Text>
              <Text style={styles.destMeta}>
                {topHospital.feedStatus === 'none'
                  ? 'Call to confirm availability'
                  : topHospital.icuFree <= 0
                  ? 'Full right now (0 ICU free)'
                  : topHospital.erLoad >= 60
                  ? `Busy • ${topHospital.icuFree} ICU free`
                  : `Ready • ${topHospital.icuFree} ICU free`}{' '}
                • {topHospital.distanceKm} km
              </Text>
            </View>
            <Text style={styles.destEta}>{formatEta(topHospital.etaSeconds)}</Text>
          </View>
        ) : null}

        <Pressable
          onPress={handleBook}
          disabled={booking}
          style={({ pressed }) => [
            styles.cta,
            pressed && { opacity: 0.92 },
            booking && { opacity: 0.6 },
          ]}
        >
          {booking ? (
            <ActivityIndicator size="small" color="#FFFFFF" />
          ) : (
            <>
              <Ambulance size={20} color="#FFFFFF" />
              <Text style={styles.ctaText}>Book Ambulance</Text>
              <ArrowRight size={18} color="#FFFFFF" />
            </>
          )}
        </Pressable>

        <View style={styles.hintRow}>
          <MapPin size={12} color={colors.textMuted} />
          <Text style={styles.hintText}>Instant live dispatch request to 108 Control Room</Text>
        </View>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.bg },
  mapArea: { position: 'relative' },
  floatPill: {
    position: 'absolute',
    bottom: 12,
    alignSelf: 'center',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    backgroundColor: 'rgba(11, 14, 17, 0.92)',
    borderWidth: 1,
    borderColor: colors.surfaceBorderStrong,
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: radii.full,
  },
  liveDot: { width: 7, height: 7, borderRadius: 4 },
  floatPillText: { fontFamily: fonts.semibold, fontSize: 11.5, color: colors.text },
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
  handle: {
    alignSelf: 'center',
    width: 36,
    height: 4,
    borderRadius: 2,
    backgroundColor: colors.surfaceBorderStrong,
  },
  pickupRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.surfaceBorder,
    borderRadius: radii.md,
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  pickupPinDot: {
    width: 10,
    height: 10,
    borderRadius: 5,
    backgroundColor: colors.red,
    borderWidth: 2,
    borderColor: 'rgba(220,38,38,0.35)',
  },
  kicker: { fontFamily: fonts.semibold, fontSize: 10, color: colors.textMuted, letterSpacing: 0.7 },
  pickupValue: { fontFamily: fonts.semibold, fontSize: 13.5, color: colors.text, marginTop: 1 },
  gpsWarn: { fontFamily: fonts.medium, fontSize: 10.5, color: colors.amberLight, marginTop: 2 },
  gpsBtn: {
    width: 34,
    height: 34,
    borderRadius: radii.sm,
    backgroundColor: colors.tealBg,
    borderWidth: 1,
    borderColor: colors.tealBorder,
    alignItems: 'center',
    justifyContent: 'center',
  },
  presetWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  presetChip: {
    paddingHorizontal: 9,
    paddingVertical: 6,
    borderRadius: radii.xs,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.surfaceBorder,
  },
  presetChipActive: { borderColor: colors.teal, backgroundColor: colors.tealBg },
  presetText: { fontFamily: fonts.medium, fontSize: 11, color: colors.textSecondary },
  section: { gap: 6 },
  condRow: { flexDirection: 'row', gap: 6 },
  condChip: {
    flex: 1,
    alignItems: 'center',
    paddingVertical: 10,
    borderRadius: radii.sm,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.surfaceBorder,
  },
  condChipActive: { backgroundColor: colors.tealBg, borderColor: colors.teal },
  condText: { fontFamily: fonts.semibold, fontSize: 12, color: colors.textSecondary },
  condTextActive: { color: colors.tealLight },
  segRow: { flexDirection: 'row', gap: 6 },
  segBtn: {
    flex: 1,
    alignItems: 'center',
    paddingVertical: 8,
    borderRadius: radii.sm,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.surfaceBorder,
  },
  segActive: { borderColor: colors.teal, backgroundColor: colors.tealBg },
  segCrit: { borderColor: colors.red, backgroundColor: colors.redBg },
  segText: { fontFamily: fonts.semibold, fontSize: 11, color: colors.textSecondary },
  ageGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  ageChip: {
    width: '31.8%',
    flexGrow: 1,
    alignItems: 'center',
    paddingVertical: 7,
    borderRadius: radii.sm,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.surfaceBorder,
  },
  ageChipActive: { borderColor: colors.teal, backgroundColor: colors.tealBg },
  ageText: { fontFamily: fonts.semibold, fontSize: 11.5, color: colors.textSecondary },
  destPreview: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 11,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.surfaceBorder,
    borderRadius: radii.md,
    padding: 12,
  },
  destIcon: {
    width: 36,
    height: 36,
    borderRadius: radii.sm,
    backgroundColor: colors.tealBg,
    alignItems: 'center',
    justifyContent: 'center',
  },
  destTitle: { fontFamily: fonts.semibold, fontSize: 13.5, color: colors.text },
  destMeta: { fontFamily: fonts.regular, fontSize: 11.5, color: colors.textMuted, marginTop: 1 },
  destEta: { fontFamily: fonts.bold, fontSize: 15, color: colors.tealLight },
  cta: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
    backgroundColor: colors.red,
    height: 54,
    borderRadius: radii.md,
  },
  ctaText: { fontFamily: fonts.bold, fontSize: 15.5, color: '#FFFFFF' },
  hintRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 5 },
  hintText: { fontFamily: fonts.regular, fontSize: 11, color: colors.textMuted },
  staleBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: colors.amberBg,
    borderWidth: 1,
    borderColor: colors.amberBorder,
    borderRadius: radii.md,
    paddingHorizontal: 12,
    paddingVertical: 9,
  },
  staleTitle: { fontFamily: fonts.semibold, fontSize: 11.5, color: colors.amberLight },
  staleSub: { fontFamily: fonts.regular, fontSize: 11, color: colors.textSecondary, marginTop: 1 },
  staleAction: { fontFamily: fonts.bold, fontSize: 11.5, color: colors.amberLight },
});
