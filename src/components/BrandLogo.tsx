import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { Activity } from 'lucide-react-native';
import { colors, fonts, radii } from '@/constants/theme';

interface BrandLogoProps {
  compact?: boolean;
  showTagline?: boolean;
}

export function BrandLogo({ compact = false, showTagline = false }: BrandLogoProps) {
  return (
    <View style={styles.row}>
      <View style={[styles.iconWrap, compact && styles.iconCompact]}>
        <Activity size={compact ? 18 : 22} color="#090D12" strokeWidth={2.5} />
        <View style={styles.pulseDot} />
      </View>
      <View style={styles.textWrap}>
        <View style={styles.nameRow}>
          <Text style={[styles.name, compact && styles.nameCompact]}>Tayyar</Text>
          <View style={styles.cityPill}>
            <Text style={styles.cityText}>MUM</Text>
          </View>
        </View>
        {showTagline ? (
          <Text style={styles.tagline}>Not the nearest hospital. The ready one.</Text>
        ) : null}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  iconWrap: {
    width: 40,
    height: 40,
    borderRadius: radii.md,
    backgroundColor: colors.teal,
    alignItems: 'center',
    justifyContent: 'center',
    position: 'relative',
  },
  iconCompact: {
    width: 32,
    height: 32,
    borderRadius: radii.sm,
  },
  pulseDot: {
    position: 'absolute',
    top: -2,
    right: -2,
    width: 10,
    height: 10,
    borderRadius: 5,
    backgroundColor: colors.red,
    borderWidth: 2,
    borderColor: colors.bgElevated,
  },
  textWrap: {
    flexShrink: 1,
  },
  nameRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  name: {
    fontFamily: fonts.bold,
    fontSize: 22,
    color: colors.text,
    letterSpacing: -0.5,
  },
  nameCompact: {
    fontSize: 17,
  },
  cityPill: {
    backgroundColor: colors.tealBg,
    borderColor: colors.tealBorder,
    borderWidth: 1,
    paddingHorizontal: 5,
    paddingVertical: 1,
    borderRadius: 4,
  },
  cityText: {
    fontFamily: fonts.bold,
    fontSize: 9,
    color: colors.tealLight,
    letterSpacing: 0.7,
  },
  tagline: {
    fontFamily: fonts.regular,
    fontSize: 12,
    color: colors.textSecondary,
    marginTop: 1,
  },
});
