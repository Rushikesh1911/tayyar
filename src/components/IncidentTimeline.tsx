import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { colors, fonts, radii } from '@/constants/theme';
import { formatDateTime } from '@/lib/format';
import { IncidentEvent, IncidentEventType } from '@/types';

function eventColor(type: IncidentEventType): string {
  switch (type) {
    case 'alert_accepted':
    case 'arrived':
      return colors.emerald;
    case 'alert_declined':
    case 'refused':
      return colors.red;
    case 'rerouted':
      return colors.amber;
    case 'dispatched':
    case 'matched':
    case 'alert_sent':
      return colors.teal;
    case 'enroute':
      return colors.blue;
    default:
      return colors.textMuted;
  }
}

export function IncidentTimeline({ events }: { events: IncidentEvent[] }) {
  if (events.length === 0) {
    return (
      <View style={styles.empty}>
        <Text style={styles.emptyText}>No audit events recorded yet.</Text>
      </View>
    );
  }

  return (
    <View style={styles.list}>
      {events.map((ev, idx) => {
        const dot = eventColor(ev.type);
        const isLast = idx === events.length - 1;
        return (
          <View key={ev.id} style={styles.item}>
            <View style={styles.rail}>
              <View style={[styles.dot, { backgroundColor: dot }]} />
              {!isLast ? <View style={styles.line} /> : null}
            </View>
            <View style={styles.content}>
              <View style={styles.headRow}>
                <Text style={[styles.type, { color: dot }]}>
                  {ev.type.replace('_', ' ').toUpperCase()}
                </Text>
                <Text style={styles.ts}>{formatDateTime(ev.ts)}</Text>
              </View>
              <Text style={styles.detail}>{ev.detail}</Text>
              <Text style={styles.actor}>Actor: {ev.actor}</Text>
            </View>
          </View>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  list: {
    gap: 0,
  },
  item: {
    flexDirection: 'row',
    gap: 12,
  },
  rail: {
    alignItems: 'center',
    width: 14,
  },
  dot: {
    width: 10,
    height: 10,
    borderRadius: 5,
    marginTop: 4,
  },
  line: {
    width: 2,
    flex: 1,
    minHeight: 24,
    backgroundColor: colors.surfaceBorder,
    marginVertical: 3,
  },
  content: {
    flex: 1,
    paddingBottom: 14,
  },
  headRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 8,
  },
  type: {
    fontFamily: fonts.bold,
    fontSize: 10.5,
    letterSpacing: 0.6,
  },
  ts: {
    fontFamily: fonts.regular,
    fontSize: 10.5,
    color: colors.textMuted,
  },
  detail: {
    fontFamily: fonts.medium,
    fontSize: 12.5,
    color: colors.text,
    marginTop: 2,
  },
  actor: {
    fontFamily: fonts.regular,
    fontSize: 11,
    color: colors.textSecondary,
    marginTop: 2,
  },
  empty: {
    padding: 16,
    borderRadius: radii.md,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.surfaceBorder,
  },
  emptyText: {
    fontFamily: fonts.regular,
    fontSize: 12.5,
    color: colors.textMuted,
    textAlign: 'center',
  },
});
