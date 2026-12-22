import React from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';
import { Redirect, Slot, usePathname, useRouter } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ambulance, ClipboardList, LogOut } from 'lucide-react-native';
import { BrandLogo } from '@/components/BrandLogo';
import { CrewAlertModal } from '@/components/CrewAlertModal';
import { DemoFooter } from '@/components/DemoFooter';
import { OfflineBanner } from '@/components/OfflineBanner';
import { colors, fonts } from '@/constants/theme';
import { signOutUser } from '@/services/authService';
import { useAppStore } from '@/store/useAppStore';

export default function CrewLayout() {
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
  if (user.role === 'family') return <Redirect href="/family" />;

  const handleLogout = async () => {
    await signOutUser();
    router.replace('/login');
  };

  const isHistory = pathname.includes('/history');

  return (
    <SafeAreaView style={styles.root} edges={['top', 'bottom']}>
      <View style={styles.header}>
        <BrandLogo compact />
        <View style={styles.right}>
          <View style={styles.pill}>
            <Text style={styles.pillText}>CREW • {user.ambulanceId?.toUpperCase() || '108'}</Text>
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
        <Pressable onPress={() => router.push('/crew' as never)} style={styles.tab}>
          <Ambulance size={20} color={!isHistory ? colors.tealLight : colors.textMuted} />
          <Text style={[styles.tabText, !isHistory && { color: colors.tealLight }]}>
            Active Dispatch
          </Text>
        </Pressable>
        <Pressable onPress={() => router.push('/crew/history' as never)} style={styles.tab}>
          <ClipboardList size={20} color={isHistory ? colors.tealLight : colors.textMuted} />
          <Text style={[styles.tabText, isHistory && { color: colors.tealLight }]}>
            History
          </Text>
        </Pressable>
      </View>
      <CrewAlertModal />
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
    backgroundColor: colors.tealBg,
    borderColor: colors.tealBorder,
    borderWidth: 1,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 999,
  },
  pillText: { fontFamily: fonts.bold, fontSize: 9.5, color: colors.tealLight, letterSpacing: 0.5 },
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
