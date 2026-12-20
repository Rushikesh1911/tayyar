import React from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';
import { Redirect, Slot, usePathname, useRouter } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { HeartPulse, LogOut, Navigation } from 'lucide-react-native';
import { BrandLogo } from '@/components/BrandLogo';
import { DemoFooter } from '@/components/DemoFooter';
import { DispatchAlertModal } from '@/components/DispatchAlertModal';
import { OfflineBanner } from '@/components/OfflineBanner';
import { colors, fonts } from '@/constants/theme';
import { signOutUser } from '@/services/authService';
import { useAppStore } from '@/store/useAppStore';

export default function FamilyLayout() {
  const authReady = useAppStore((s) => s.authReady);
  const user = useAppStore((s) => s.user);
  const router = useRouter();
  const pathname = usePathname();

  if (!authReady) {
    return (
      <View style={styles.center}>
        <ActivityIndicator size="large" color={colors.teal} />
      </View>
    );
  }
  if (!user) return <Redirect href="/login" />;
  if (user.role === 'crew') return <Redirect href="/crew" />;

  const handleLogout = async () => {
    await signOutUser();
    router.replace('/login');
  };

  const isTrack = pathname.includes('/track');

  return (
    <SafeAreaView style={styles.root} edges={['top', 'bottom']}>
      <View style={styles.header}>
        <BrandLogo compact />
        <View style={styles.right}>
          <View style={styles.pill}>
            <Text style={styles.pillText}>FAMILY</Text>
          </View>
          <Pressable onPress={handleLogout} hitSlop={8} style={styles.logoutBtn}>
            <LogOut size={16} color={colors.textSecondary} />
          </Pressable>
        </View>
      </View>
      <OfflineBanner />
      <View style={styles.body}>
        <Slot />
      </View>
      <DemoFooter />
      <View style={styles.tabs}>
        <Pressable
          onPress={() => router.push('/family' as never)}
          style={styles.tab}
        >
          <HeartPulse size={20} color={!isTrack ? colors.redLight : colors.textMuted} />
          <Text style={[styles.tabText, !isTrack && { color: colors.text }]}>
            Book Ambulance
          </Text>
        </Pressable>
        <Pressable
          onPress={() => router.push('/family/track' as never)}
          style={styles.tab}
        >
          <Navigation size={20} color={isTrack ? colors.tealLight : colors.textMuted} />
          <Text style={[styles.tabText, isTrack && { color: colors.tealLight }]}>
            Live Track
          </Text>
        </Pressable>
      </View>
      <DispatchAlertModal />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.bg },
  center: { flex: 1, backgroundColor: colors.bg, alignItems: 'center', justifyContent: 'center' },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 14,
    paddingVertical: 10,
    backgroundColor: colors.bgElevated,
    borderBottomWidth: 1,
    borderBottomColor: colors.surfaceBorder,
  },
  right: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  pill: {
    backgroundColor: colors.redBg,
    borderColor: colors.redBorder,
    borderWidth: 1,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 999,
  },
  pillText: { fontFamily: fonts.bold, fontSize: 10, color: colors.redLight, letterSpacing: 0.6 },
  logoutBtn: {
    padding: 6,
    borderRadius: 8,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.surfaceBorder,
  },
  body: { flex: 1 },
  tabs: {
    flexDirection: 'row',
    backgroundColor: colors.bgElevated,
    borderTopWidth: 1,
    borderTopColor: colors.surfaceBorder,
    paddingVertical: 8,
  },
  tab: { flex: 1, alignItems: 'center', gap: 3 },
  tabText: { fontFamily: fonts.semibold, fontSize: 11.5, color: colors.textMuted },
});
