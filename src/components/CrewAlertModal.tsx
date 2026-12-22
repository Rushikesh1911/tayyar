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
import { useAudioPlayer } from 'expo-audio';
import { Ambulance, Building2, MapPin, X } from 'lucide-react-native';
import { CONDITIONS } from '@/constants/conditions';
import { colors, fonts, radii } from '@/constants/theme';
import { formatEta, isIncidentStale } from '@/lib/format';
import { useAppStore } from '@/store/useAppStore';
import { Incident } from '@/types';

const ALERT_SOUND = require('../../assets/dispatch-alert.wav');

/**
 * Audible + haptic alert modal for Ambulance Crew when a new mission
 * is assigned to their unit by Dispatcher Web.
 */
export function CrewAlertModal() {
  const user = useAppStore((s) => s.user);
  const incidents = useAppStore((s) => s.incidents);
  const incidentsLoaded = useAppStore((s) => s.incidentsLoaded);

  const player = useAudioPlayer(ALERT_SOUND);
  const knownAssignedRef = useRef<Set<string>>(new Set());
  const initializedRef = useRef(false);
  const [incoming, setIncoming] = useState<Incident | null>(null);

  const myAmbId = user?.ambulanceId || 'amb-108-a1';

  useEffect(() => {
    if (!incidentsLoaded) return;

    const mine = incidents.filter(
      (i) =>
        i.crewId === myAmbId &&
        ['assigned', 'matched', 'rerouted'].includes(i.status) &&
        !isIncidentStale(i)
    );

    if (!initializedRef.current) {
      knownAssignedRef.current = new Set(mine.map((i) => i.id));
      initializedRef.current = true;
      return;
    }

    for (const inc of mine) {
      if (!knownAssignedRef.current.has(inc.id)) {
        knownAssignedRef.current.add(inc.id);
        setIncoming(inc);
        try {
          player.seekTo(0);
          player.play();
        } catch {
          // ignore
        }
        if (Platform.OS !== 'web') {
          try {
            Vibration.vibrate([0, 300, 120, 300, 120, 300]);
          } catch {
            // ignore
          }
        }
        break;
      }
    }
  }, [incidents, incidentsLoaded, myAmbId]);

  if (!incoming) return null;

  return (
    <Modal visible transparent animationType="fade" onRequestClose={() => setIncoming(null)}>
      <View style={styles.overlay}>
        <View style={styles.card}>
          <Pressable onPress={() => setIncoming(null)} hitSlop={10} style={styles.closeBtn}>
            <X size={17} color={colors.textMuted} />
          </Pressable>

          <View style={styles.iconCircle}>
            <Ambulance size={30} color={colors.tealLight} />
          </View>

          <Text style={styles.kicker}>NEW DISPATCH ASSIGNMENT</Text>
          <Text style={styles.title}>{CONDITIONS[incoming.condition].label} • S{incoming.severity}</Text>
          <Text style={styles.sub}>Age {incoming.ageBand} • Assigned to {myAmbId.toUpperCase()}</Text>

          <View style={styles.box}>
            <View style={styles.row}>
              <MapPin size={15} color={colors.redLight} />
              <Text style={styles.val} numberOfLines={2}>{incoming.pickup.label}</Text>
            </View>
            <View style={styles.div} />
            <View style={styles.row}>
              <Building2 size={15} color={colors.tealLight} />
              <Text style={styles.val} numberOfLines={1}>
                {incoming.assignedHospitalName || 'Pending ER'} • {formatEta(incoming.etaSeconds)}
              </Text>
            </View>
          </View>

          <Pressable onPress={() => setIncoming(null)} style={styles.btn}>
            <Text style={styles.btnText}>Review Assignment</Text>
          </Pressable>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.75)', alignItems: 'center', justifyContent: 'center', padding: 20 },
  card: {
    width: '100%',
    maxWidth: 380,
    backgroundColor: colors.bgElevated,
    borderWidth: 1.5,
    borderColor: colors.teal,
    borderRadius: radii.xl,
    padding: 22,
    alignItems: 'center',
    gap: 8,
    position: 'relative',
  },
  closeBtn: { position: 'absolute', top: 14, right: 14, padding: 6, borderRadius: 999, backgroundColor: colors.surface },
  iconCircle: {
    width: 60,
    height: 60,
    borderRadius: 30,
    backgroundColor: colors.tealBg,
    borderWidth: 1.5,
    borderColor: colors.teal,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 4,
  },
  kicker: { fontFamily: fonts.bold, fontSize: 10, color: colors.tealLight, letterSpacing: 1 },
  title: { fontFamily: fonts.bold, fontSize: 20, color: colors.text, textAlign: 'center' },
  sub: { fontFamily: fonts.medium, fontSize: 12.5, color: colors.textSecondary },
  box: {
    width: '100%',
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.surfaceBorder,
    borderRadius: radii.md,
    padding: 12,
    gap: 9,
    marginTop: 6,
  },
  row: { flexDirection: 'row', alignItems: 'center', gap: 9 },
  val: { flex: 1, fontFamily: fonts.semibold, fontSize: 13, color: colors.text },
  div: { height: 1, backgroundColor: colors.surfaceBorder },
  btn: {
    width: '100%',
    height: 48,
    borderRadius: radii.md,
    backgroundColor: colors.teal,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 8,
  },
  btnText: { fontFamily: fonts.bold, fontSize: 14.5, color: '#0B0E11' },
});
