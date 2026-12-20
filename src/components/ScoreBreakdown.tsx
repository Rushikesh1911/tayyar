import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { colors, fonts, radii } from '@/constants/theme';
import { CandidateScoreBreakdown } from '@/types';

interface BarRowProps {
  label: string;
  weight: string;
  value: number;
  barColor: string;
}

function BarRow({ label, weight, value, barColor }: BarRowProps) {
  const clamped = Math.max(0, Math.min(100, Math.round(value)));
  return (
    <View style={styles.row}>
      <View style={styles.labelCol}>
        <Text style={styles.label}>{label}</Text>
        <Text style={styles.weight}>{weight}</Text>
      </View>
      <View style={styles.track}>
        <View style={[styles.fill, { width: `${clamped}%`, backgroundColor: barColor }]} />
      </View>
      <Text style={styles.value}>{clamped}</Text>
    </View>
  );
}

export function ScoreBreakdown({ scores }: { scores: CandidateScoreBreakdown }) {
  return (
    <View style={styles.wrap}>
      <BarRow label="Readiness" weight="40%" value={scores.readiness} barColor={colors.teal} />
      <BarRow label="ETA Score" weight="35%" value={scores.etaScore} barColor={colors.blue} />
      <BarRow
        label="Confidence"
        weight="15%"
        value={scores.dataConfidence}
        barColor={scores.dataConfidence <= 40 ? colors.redLight : colors.emerald}
      />
      <BarRow label="ER Load" weight="10%" value={scores.loadScore} barColor={colors.purple} />
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    gap: 6,
    marginTop: 8,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  labelCol: {
    width: 98,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  label: {
    fontFamily: fonts.medium,
    fontSize: 11,
    color: colors.textSecondary,
  },
  weight: {
    fontFamily: fonts.regular,
    fontSize: 9.5,
    color: colors.textMuted,
  },
  track: {
    flex: 1,
    height: 6,
    backgroundColor: 'rgba(255,255,255,0.06)',
    borderRadius: radii.full,
    overflow: 'hidden',
  },
  fill: {
    height: '100%',
    borderRadius: radii.full,
  },
  value: {
    width: 24,
    textAlign: 'right',
    fontFamily: fonts.semibold,
    fontSize: 11,
    color: colors.text,
  },
});
