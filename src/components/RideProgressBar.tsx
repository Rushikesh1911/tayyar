import React, { useEffect, useRef } from 'react';
import { Animated, StyleSheet, Text, View } from 'react-native';
import { colors, fonts, radii } from '@/constants/theme';
import { IncidentStatus } from '@/types';

const STAGES: Array<{ key: string; label: string }> = [
  { key: 'requested', label: 'Booked' },
  { key: 'assigned', label: 'Assigned' },
  { key: 'acknowledged', label: 'Accepted' },
  { key: 'at_pickup', label: 'Pickup' },
  { key: 'enroute_hospital', label: 'To ER' },
  { key: 'arrived', label: 'Arrived' },
];

export function getStageIndex(status: IncidentStatus): number {
  switch (status) {
    case 'requested':
    case 'created':
    case 'matching':
    case 'pre_alerted':
      return 0;
    case 'assigned':
    case 'matched':
    case 'rerouted':
      return 1;
    case 'acknowledged':
      return 2;
    case 'at_pickup':
      return 3;
    case 'onboard':
    case 'enroute':
    case 'enroute_hospital':
      return 4;
    case 'arrived':
    case 'handover':
    case 'closed':
      return 5;
    default:
      return 0;
  }
}

/**
 * Rapido/Uber-style sleek segmented horizontal status progress bar.
 * Pulses gently on the active segment for clear live feedback without visual clutter.
 */
export function RideProgressBar({ status }: { status: IncidentStatus }) {
  const activeIdx = getStageIndex(status);
  const pulse = useRef(new Animated.Value(0.45)).current;

  useEffect(() => {
    if (status === 'closed' || status === 'handover') {
      pulse.setValue(1);
      return;
    }
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(pulse, { toValue: 1, duration: 850, useNativeDriver: true }),
        Animated.timing(pulse, { toValue: 0.45, duration: 850, useNativeDriver: true }),
      ])
    );
    loop.start();
    return () => loop.stop();
  }, [status, pulse]);

  return (
    <View style={styles.wrap}>
      <View style={styles.segments}>
        {STAGES.map((stage, idx) => {
          const isDone = idx < activeIdx || status === 'closed';
          const isCurrent = idx === activeIdx && status !== 'closed';
          return (
            <View key={stage.key} style={styles.segTrack}>
              {isDone ? (
                <View style={[styles.segFill, { backgroundColor: colors.teal }]} />
              ) : isCurrent ? (
                <Animated.View
                  style={[
                    styles.segFill,
                    { backgroundColor: colors.tealLight, opacity: pulse },
                  ]}
                />
              ) : null}
            </View>
          );
        })}
      </View>
      <View style={styles.labels}>
        {STAGES.map((stage, idx) => {
          const active = idx <= activeIdx;
          const isCurrent = idx === activeIdx;
          return (
            <Text
              key={stage.key}
              style={[
                styles.label,
                active && styles.labelActive,
                isCurrent && styles.labelCurrent,
              ]}
              numberOfLines={1}
            >
              {stage.label}
            </Text>
          );
        })}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    gap: 6,
  },
  segments: {
    flexDirection: 'row',
    gap: 5,
  },
  segTrack: {
    flex: 1,
    height: 4,
    borderRadius: radii.full,
    backgroundColor: colors.surfaceBorderStrong,
    overflow: 'hidden',
  },
  segFill: {
    width: '100%',
    height: '100%',
    borderRadius: radii.full,
  },
  labels: {
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  label: {
    flex: 1,
    textAlign: 'center',
    fontFamily: fonts.medium,
    fontSize: 9.5,
    color: colors.textMuted,
  },
  labelActive: {
    color: colors.textSecondary,
  },
  labelCurrent: {
    color: colors.tealLight,
    fontFamily: fonts.bold,
  },
});
