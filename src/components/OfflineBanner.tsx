import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { WifiOff, RefreshCw } from 'lucide-react-native';
import { colors, fonts } from '@/constants/theme';
import { formatTimeHHMM } from '@/lib/format';
import { useAppStore } from '@/store/useAppStore';

export function OfflineBanner() {
  const isOnline = useAppStore((s) => s.isOnline);
  const lastSyncedAt = useAppStore((s) => s.lastSyncedAt);
  const queuedCount = useAppStore((s) => s.queuedCrewUpdates.length);

  if (isOnline && queuedCount === 0) return null;

  return (
    <View style={[styles.banner, !isOnline ? styles.offline : styles.syncing]}>
      {!isOnline ? (
        <WifiOff size={15} color={colors.amberLight} />
      ) : (
        <RefreshCw size={15} color={colors.tealLight} />
      )}
      <Text style={[styles.text, !isOnline ? styles.offlineText : styles.syncingText]}>
        {!isOnline
          ? `Offline - last synced ${lastSyncedAt ? formatTimeHHMM(lastSyncedAt) : '--:--'}`
          : 'Reconnected — syncing queued updates...'}
      </Text>
      {queuedCount > 0 ? (
        <View style={styles.pill}>
          <Text style={styles.pillText}>{queuedCount} queued</Text>
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  banner: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingVertical: 7,
    paddingHorizontal: 14,
    borderBottomWidth: 1,
  },
  offline: {
    backgroundColor: 'rgba(245, 158, 11, 0.16)',
    borderBottomColor: colors.amberBorder,
  },
  syncing: {
    backgroundColor: colors.tealBg,
    borderBottomColor: colors.tealBorder,
  },
  text: {
    fontFamily: fonts.semibold,
    fontSize: 12,
  },
  offlineText: {
    color: colors.amberLight,
  },
  syncingText: {
    color: colors.tealLight,
  },
  pill: {
    backgroundColor: 'rgba(0,0,0,0.3)',
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: 999,
  },
  pillText: {
    fontFamily: fonts.semibold,
    fontSize: 10.5,
    color: colors.text,
  },
});
