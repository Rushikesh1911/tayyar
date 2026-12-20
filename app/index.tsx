import React from 'react';
import { ActivityIndicator, StyleSheet, View } from 'react-native';
import { Redirect } from 'expo-router';
import { colors } from '@/constants/theme';
import { getHomeRouteForRole } from '@/services/authService';
import { useAppStore } from '@/store/useAppStore';

export default function IndexScreen() {
  const authReady = useAppStore((s) => s.authReady);
  const user = useAppStore((s) => s.user);

  if (!authReady) {
    return (
      <View style={styles.center}>
        <ActivityIndicator size="large" color={colors.teal} />
      </View>
    );
  }

  if (!user) {
    return <Redirect href="/login" />;
  }

  return <Redirect href={getHomeRouteForRole(user.role) as never} />;
}

const styles = StyleSheet.create({
  center: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.bg,
  },
});
