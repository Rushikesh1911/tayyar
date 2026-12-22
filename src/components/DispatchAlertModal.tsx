import React, { useEffect, useRef, useState } from 'react';
import {
  Modal,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  Vibration,
  View,
} from 'react-native';
import { useRouter } from 'expo-router';
import { useAudioPlayer } from 'expo-audio';
import {
  Ambulance,
  Building2,
  CheckCircle2,
  Clock,
  Navigation,
  RefreshCw,
  X,
} from 'lucide-react-native';
import { colors, fonts, radii } from '@/constants/theme';
import { formatEta, isIncidentStale } from '@/lib/format';
import { haversineDistanceKm } from '@/lib/routing';
import { useAppStore } from '@/store/useAppStore';
import { Incident, IncidentStatus } from '@/types';

const ALERT_SOUND = require('../../assets/dispatch-alert.wav');

interface AlertState {
  incident: Incident;
  title: string;
  subtitle: string;
  accent: string;
  kind: 'requested' | 'assigned' | 'acknowledged' | 'at_pickup' | 'rerouted';
}

const TRANSITION_INFO: Partial<
  Record<
    IncidentStatus,
    { title: string; subtitle: string; accent: string; kind: AlertState['kind'] }
  >
> = {
  requested: {
    title: 'Request Confirmed',
    subtitle: 'Sent live to the 108 control room. Matching nearest ready hospital & unit.',
    accent: colors.tealLight,
    kind: 'requested',
  },
  assigned: {
    title: 'Ambulance Dispatched',
    subtitle: 'A unit and ready hospital have been assigned to you.',
    accent: colors.tealLight,
    kind: 'assigned',
  },
  matched: {
    title: 'Ambulance Dispatched',
    subtitle: 'A unit and ready hospital have been assigned to you.',
    accent: colors.tealLight,
    kind: 'assigned',
  },
  acknowledged: {
    title: 'Crew En Route to You',
    subtitle: 'The ambulance crew accepted and is heading to your pickup.',
    accent: colors.emerald,
    kind: 'acknowledged',
  },
  at_pickup: {
    title: 'Ambulance Has Arrived',
    subtitle: 'Your unit is at the pickup location now.',
    accent: colors.amberLight,
    kind: 'at_pickup',
  },
  rerouted: {
    title: 'Hospital Updated',
    subtitle: 'Rerouted automatically to the next best ready hospital.',
    accent: colors.amberLight,
    kind: 'rerouted',
  },
};

function playWebChimeFallback() {
  if (Platform.OS !== 'web' || typeof window === 'undefined') return;
  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    [587.33, 880, 1174.66].forEach((freq, i) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.value = freq;
      const start = ctx.currentTime + i * 0.16;
      gain.gain.setValueAtTime(0.001, start);
      gain.gain.exponentialRampToValueAtTime(0.2, start + 0.04);
      gain.gain.exponentialRampToValueAtTime(0.001, start + 0.22);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(start);
      osc.stop(start + 0.24);
    });
  } catch {
    // ignore autoplay restriction
  }
}

export function DispatchAlertModal() {
  const router = useRouter();
  const incidents = useAppStore((s) => s.incidents);
  const ambulances = useAppStore((s) => s.ambulances);
  const incidentsLoaded = useAppStore((s) => s.incidentsLoaded);

  const player = useAudioPlayer(ALERT_SOUND);
  const prevStatusRef = useRef<Record<string, IncidentStatus>>({});
  const initializedRef = useRef(false);
  const [alert, setAlert] = useState<AlertState | null>(null);

  const triggerSoundAndHaptic = () => {
    try {
      player.seekTo(0);
      player.play();
    } catch {
      playWebChimeFallback();
    }
    if (Platform.OS !== 'web') {
      try {
        Vibration.vibrate([0, 200, 100, 240]);
      } catch {
        // ignore
      }
    }
  };

  useEffect(() => {
    // Wait until the incidents snapshot itself resolves (never hospitals!) so existing
    // incidents never trigger a false popup & fresh bookings always trigger.
    if (!initializedRef.current) {
      if (!incidentsLoaded) return;
      const init: Record<string, IncidentStatus> = {};
      incidents.forEach((i) => {
        init[i.id] = i.status;
      });
      prevStatusRef.current = init;
      initializedRef.current = true;
      return;
    }

    for (const inc of incidents) {
      const prev = prevStatusRef.current[inc.id];
      prevStatusRef.current[inc.id] = inc.status;

      if (prev !== inc.status && inc.status in TRANSITION_INFO && !isIncidentStale(inc)) {
        const info = TRANSITION_INFO[inc.status]!;
        setAlert({ incident: inc, ...info });
        triggerSoundAndHaptic();
        break;
      }
    }
  }, [incidents, incidentsLoaded]);

  if (!alert) return null;

  const assignedAmb = alert.incident.crewId
    ? ambulances.find((a) => a.id === alert.incident.crewId)
    : null;

  const freeAmbs = ambulances.filter((a) => a.status === 'available');
  const nearestFreeKm =
    freeAmbs.length > 0
      ? Math.min(
          ...freeAmbs.map((a) =>
            haversineDistanceKm(alert.incident.pickup, { lat: a.lat, lng: a.lng })
          )
        )
      : null;

  const assignedKm = assignedAmb
    ? haversineDistanceKm(
        { lat: assignedAmb.lat, lng: assignedAmb.lng },
        alert.incident.pickup
      )
    : null;

  const handleTrack = () => {
    setAlert(null);
    router.replace('/family/track' as never);
  };

  return (
    <Modal visible transparent animationType="fade" onRequestClose={() => setAlert(null)}>
      <View style={styles.overlay}>
        <View style={styles.card}>
          <Pressable onPress={() => setAlert(null)} hitSlop={10} style={styles.closeBtn}>
            <X size={17} color={colors.textMuted} />
          </Pressable>

          <View style={[styles.iconCircle, { backgroundColor: alert.accent + '18', borderColor: alert.accent + '66' }]}>
            {alert.kind === 'requested' ? (
              <CheckCircle2 size={28} color={alert.accent} />
            ) : alert.kind === 'rerouted' ? (
              <RefreshCw size={26} color={alert.accent} />
            ) : (
              <Ambulance size={28} color={alert.accent} />
            )}
          </View>

          <Text style={styles.title}>{alert.title}</Text>
          <Text style={styles.subtitle}>{alert.subtitle}</Text>

          <View style={styles.dataCard}>
            <View style={styles.row}>
              <Ambulance size={15} color={colors.blue} />
              <Text style={styles.label}>
                {assignedAmb ? 'Unit Assigned' : 'Nearby Units'}
              </Text>
              <Text style={styles.value}>
                {assignedAmb
                  ? `${assignedAmb.callsign}`
                  : `${freeAmbs.length} available`}
              </Text>
            </View>

            <View style={styles.divider} />

            <View style={styles.row}>
              <Navigation size={15} color={colors.textSecondary} />
              <Text style={styles.label}>Distance</Text>
              <Text style={styles.value}>
                {assignedKm !== null
                  ? `${assignedKm.toFixed(1)} km away`
                  : nearestFreeKm !== null
                  ? `${nearestFreeKm.toFixed(1)} km away`
                  : 'Calculating'}
              </Text>
            </View>

            <View style={styles.divider} />

            <View style={styles.row}>
              <Building2 size={15} color={colors.tealLight} />
              <Text style={styles.label}>Hospital</Text>
              <Text style={styles.value} numberOfLines={1}>
                {alert.incident.assignedHospitalName ||
                  alert.incident.candidates?.[0]?.hospitalName ||
                  'Matching ER'}
              </Text>
            </View>

            <View style={styles.divider} />

            <View style={styles.row}>
              <Clock size={15} color={colors.emerald} />
              <Text style={styles.label}>ETA</Text>
              <Text style={[styles.value, { color: colors.emerald }]}>
                {alert.kind === 'at_pickup'
                  ? 'Arrived'
                  : formatEta(alert.incident.pickupEtaSeconds || alert.incident.etaSeconds)}
              </Text>
            </View>
          </View>

          <Pressable
            onPress={handleTrack}
            style={({ pressed }) => [
              styles.cta,
              { backgroundColor: alert.accent },
              pressed && { opacity: 0.9 },
            ]}
          >
            <Text style={styles.ctaText}>View Live Tracking</Text>
          </Pressable>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.72)',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 20,
  },
  card: {
    width: '100%',
    maxWidth: 380,
    backgroundColor: colors.bgElevated,
    borderWidth: 1,
    borderColor: colors.surfaceBorderStrong,
    borderRadius: radii.xl,
    padding: 22,
    alignItems: 'center',
    gap: 10,
    position: 'relative',
  },
  closeBtn: {
    position: 'absolute',
    top: 14,
    right: 14,
    padding: 6,
    borderRadius: 999,
    backgroundColor: colors.surface,
  },
  iconCircle: {
    width: 60,
    height: 60,
    borderRadius: 30,
    borderWidth: 1.5,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 4,
  },
  title: {
    fontFamily: fonts.bold,
    fontSize: 20,
    color: colors.text,
    textAlign: 'center',
  },
  subtitle: {
    fontFamily: fonts.regular,
    fontSize: 12.5,
    color: colors.textSecondary,
    textAlign: 'center',
    lineHeight: 18,
  },
  dataCard: {
    width: '100%',
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.surfaceBorder,
    borderRadius: radii.lg,
    paddingHorizontal: 14,
    paddingVertical: 10,
    marginTop: 6,
    gap: 9,
  },
  row: { flexDirection: 'row', alignItems: 'center', gap: 9 },
  label: { fontFamily: fonts.medium, fontSize: 12, color: colors.textMuted, width: 92 },
  value: { flex: 1, fontFamily: fonts.semibold, fontSize: 13, color: colors.text, textAlign: 'right' },
  divider: { height: 1, backgroundColor: colors.surfaceBorder },
  cta: {
    width: '100%',
    height: 48,
    borderRadius: radii.md,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 6,
  },
  ctaText: { fontFamily: fonts.bold, fontSize: 14.5, color: '#0B0E11' },
});
