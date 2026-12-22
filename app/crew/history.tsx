import React, { useEffect, useMemo, useState } from 'react';
import {
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { X } from 'lucide-react-native';
import { SeverityBadge, StatusBadge } from '@/components/Badge';
import { IncidentTimeline } from '@/components/IncidentTimeline';
import { CONDITIONS } from '@/constants/conditions';
import { colors, fonts, radii } from '@/constants/theme';
import { formatDateTime, formatEta } from '@/lib/format';
import { subscribeIncidentEvents } from '@/services/firestoreService';
import { useAppStore } from '@/store/useAppStore';
import { Incident } from '@/types';

export default function CrewHistoryScreen() {
  const user = useAppStore((s) => s.user);
  const incidents = useAppStore((s) => s.incidents);
  const eventsByIncident = useAppStore((s) => s.eventsByIncident);
  const [selected, setSelected] = useState<Incident | null>(null);
  const [scope, setScope] = useState<'mine' | 'all'>('mine');

  const myAmbId = user?.ambulanceId || 'amb-108-a1';

  const visible = useMemo(
    () =>
      scope === 'mine'
        ? incidents.filter((i) => i.crewId === myAmbId)
        : incidents,
    [incidents, scope, myAmbId]
  );

  useEffect(() => {
    if (!selected) return;
    return subscribeIncidentEvents(selected.id);
  }, [selected?.id]);

  return (
    <ScrollView style={styles.root} contentContainerStyle={styles.scroll}>
      <View style={styles.headRow}>
        <View>
          <Text style={styles.title}>Incident History</Text>
          <Text style={styles.sub}>Tap any case to inspect audit timestamps.</Text>
        </View>
        <View style={styles.toggle}>
          <Pressable
            onPress={() => setScope('mine')}
            style={[styles.toggleBtn, scope === 'mine' && styles.toggleActive]}
          >
            <Text style={[styles.toggleText, scope === 'mine' && { color: colors.tealLight }]}>
              My Unit
            </Text>
          </Pressable>
          <Pressable
            onPress={() => setScope('all')}
            style={[styles.toggleBtn, scope === 'all' && styles.toggleActive]}
          >
            <Text style={[styles.toggleText, scope === 'all' && { color: colors.tealLight }]}>
              All
            </Text>
          </Pressable>
        </View>
      </View>

      {visible.length === 0 ? (
        <View style={styles.empty}>
          <Text style={styles.emptyText}>No incidents recorded for this filter yet.</Text>
        </View>
      ) : (
        <View style={{ gap: 10 }}>
          {visible.map((inc) => (
            <Pressable key={inc.id} onPress={() => setSelected(inc)} style={styles.card}>
              <View style={styles.rowBetween}>
                <StatusBadge status={inc.status} />
                <SeverityBadge severity={inc.severity} />
              </View>
              <Text style={styles.cardTitle}>
                {CONDITIONS[inc.condition].label} • {inc.assignedHospitalName || 'Unassigned'}
              </Text>
              <Text style={styles.cardMeta}>
                {inc.pickup.label} • {formatEta(inc.etaSeconds)} • {formatDateTime(inc.createdAt)}
              </Text>
            </Pressable>
          ))}
        </View>
      )}

      <Modal visible={Boolean(selected)} transparent animationType="fade" onRequestClose={() => setSelected(null)}>
        <View style={styles.overlay}>
          <View style={styles.modalCard}>
            <View style={styles.rowBetween}>
              <Text style={styles.modalTitle}>Timeline • {selected?.id}</Text>
              <Pressable onPress={() => setSelected(null)} style={styles.closeBtn}>
                <X size={18} color={colors.text} />
              </Pressable>
            </View>
            <ScrollView style={{ maxHeight: 400 }}>
              {selected ? <IncidentTimeline events={eventsByIncident[selected.id] || []} /> : null}
            </ScrollView>
          </View>
        </View>
      </Modal>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.bg },
  scroll: { padding: 14, gap: 10, paddingBottom: 28 },
  headRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  title: { fontFamily: fonts.bold, fontSize: 20, color: colors.text },
  sub: { fontFamily: fonts.regular, fontSize: 12, color: colors.textSecondary },
  toggle: {
    flexDirection: 'row',
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.surfaceBorder,
    borderRadius: radii.sm,
    padding: 2,
  },
  toggleBtn: { paddingHorizontal: 10, paddingVertical: 5, borderRadius: 6 },
  toggleActive: { backgroundColor: colors.tealBg },
  toggleText: { fontFamily: fonts.semibold, fontSize: 11.5, color: colors.textMuted },
  empty: { padding: 28, alignItems: 'center' },
  emptyText: { fontFamily: fonts.regular, fontSize: 13, color: colors.textMuted },
  card: {
    backgroundColor: colors.bgElevated,
    borderWidth: 1,
    borderColor: colors.surfaceBorder,
    borderRadius: radii.lg,
    padding: 14,
    gap: 6,
  },
  rowBetween: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  cardTitle: { fontFamily: fonts.semibold, fontSize: 14, color: colors.text },
  cardMeta: { fontFamily: fonts.regular, fontSize: 11.5, color: colors.textMuted },
  overlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.75)', alignItems: 'center', justifyContent: 'center', padding: 18 },
  modalCard: {
    width: '100%',
    maxWidth: 460,
    backgroundColor: colors.bgElevated,
    borderWidth: 1,
    borderColor: colors.surfaceBorderStrong,
    borderRadius: radii.xl,
    padding: 18,
    gap: 12,
  },
  modalTitle: { fontFamily: fonts.bold, fontSize: 15, color: colors.text },
  closeBtn: { padding: 6, borderRadius: radii.sm, backgroundColor: colors.surface },
});
