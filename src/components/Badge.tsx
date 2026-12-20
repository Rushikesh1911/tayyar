import React from 'react';
import { StyleSheet, Text, View, ViewStyle } from 'react-native';
import { colors, fonts, radii } from '@/constants/theme';
import { getStatusMeta } from '@/lib/format';
import { FeedStatus, IncidentStatus, Severity } from '@/types';
import { SEVERITY_LABELS } from '@/constants/conditions';

interface BadgeProps {
  label: string;
  color?: string;
  bg?: string;
  borderColor?: string;
  dotColor?: string;
  size?: 'xs' | 'sm' | 'md';
  style?: ViewStyle;
}

export function Badge({
  label,
  color = colors.textSecondary,
  bg = 'rgba(148, 163, 184, 0.12)',
  borderColor = 'rgba(148, 163, 184, 0.25)',
  dotColor,
  size = 'sm',
  style,
}: BadgeProps) {
  return (
    <View
      style={[
        styles.badge,
        size === 'xs' && styles.xs,
        size === 'md' && styles.md,
        { backgroundColor: bg, borderColor },
        style,
      ]}
    >
      {dotColor ? <View style={[styles.dot, { backgroundColor: dotColor }]} /> : null}
      <Text
        style={[
          styles.text,
          size === 'xs' && styles.textXs,
          size === 'md' && styles.textMd,
          { color },
        ]}
        numberOfLines={1}
      >
        {label}
      </Text>
    </View>
  );
}

export function SimulatedBadge({ size = 'xs' }: { size?: 'xs' | 'sm' }) {
  return (
    <Badge
      label="SIMULATED"
      size={size}
      color={colors.amberLight}
      bg={colors.amberBg}
      borderColor={colors.amberBorder}
      dotColor={colors.amber}
    />
  );
}

export function CallToConfirmBadge({ size = 'xs' }: { size?: 'xs' | 'sm' }) {
  return (
    <Badge
      label="CALL TO CONFIRM"
      size={size}
      color={colors.redLight}
      bg={colors.redBg}
      borderColor={colors.redBorder}
      dotColor={colors.red}
    />
  );
}

export function FeedStatusBadge({ status }: { status: FeedStatus }) {
  if (status === 'live') {
    return (
      <Badge
        label="LIVE FEED"
        size="xs"
        color={colors.emerald}
        bg={colors.emeraldBg}
        borderColor={colors.emeraldBorder}
        dotColor={colors.emerald}
      />
    );
  }
  if (status === 'simulated') {
    return <SimulatedBadge size="xs" />;
  }
  return <CallToConfirmBadge size="xs" />;
}

export function StatusBadge({ status }: { status: IncidentStatus }) {
  const meta = getStatusMeta(status);
  return (
    <Badge
      label={meta.label.toUpperCase()}
      size="xs"
      color={meta.color}
      bg={meta.bg}
      borderColor={meta.border}
      dotColor={meta.color}
    />
  );
}

export function SeverityBadge({ severity }: { severity: Severity }) {
  const meta = SEVERITY_LABELS[severity];
  return (
    <Badge
      label={`S${severity}`}
      size="xs"
      color={meta.color}
      bg={meta.bg}
      borderColor={meta.color + '55'}
    />
  );
}

const styles = StyleSheet.create({
  badge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: radii.full,
    borderWidth: 1,
    alignSelf: 'flex-start',
  },
  xs: {
    paddingHorizontal: 6,
    paddingVertical: 2,
    gap: 4,
  },
  md: {
    paddingHorizontal: 10,
    paddingVertical: 5,
  },
  dot: {
    width: 6,
    height: 6,
    borderRadius: 3,
  },
  text: {
    fontFamily: fonts.semibold,
    fontSize: 11,
    letterSpacing: 0.4,
  },
  textXs: {
    fontSize: 9.5,
    letterSpacing: 0.5,
  },
  textMd: {
    fontSize: 12,
  },
});
