import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { FlaskConical } from 'lucide-react-native';
import { colors, fonts } from '@/constants/theme';
import { useAppStore } from '@/store/useAppStore';

export function DemoFooter() {
  const demoMode = useAppStore((s) => s.demoMode);

  return (
    <View style={styles.footer}>
      <FlaskConical size={12} color={colors.amberLight} />
      <Text style={styles.text}>
        <Text style={styles.bold}>SIMULATED DATA</Text> — Live hospital bed/specialist counts are simulated for hackathon demo.
        {demoMode ? ' Running in Local Preview Mode (no Firebase env configured).' : ' Decision support only — dispatcher always confirms.'}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  footer: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 6,
    paddingHorizontal: 12,
    backgroundColor: '#070A0F',
    borderTopWidth: 1,
    borderTopColor: colors.surfaceBorder,
  },
  text: {
    fontFamily: fonts.regular,
    fontSize: 11,
    color: colors.textMuted,
    textAlign: 'center',
  },
  bold: {
    fontFamily: fonts.bold,
    color: colors.amberLight,
    letterSpacing: 0.4,
  },
});
