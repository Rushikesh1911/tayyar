import React, { useEffect, useState } from 'react';
import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';
import { useLocalSearchParams } from 'expo-router';
import { Building2, Clock, ShieldCheck } from 'lucide-react-native';
import { BrandLogo } from '@/components/BrandLogo';
import { StatusBadge } from '@/components/Badge';
import { colors, fonts, radii } from '@/constants/theme';
import { formatEta, formatTimeHHMM } from '@/lib/format';
import { subscribePublicTracking } from '@/services/firestoreService';
import { useAppStore } from '@/store/useAppStore';
import { PublicTrackingDoc } from '@/types';

/**
 * Public, tokenized family tracking page: /track/[incidentId]?t=<token>
 * PRIVACY CONTRACT: Displays ONLY status, destination hospital name, and ETA.
 * No clinical condition, severity, age band, crew details, or patient identity.
 */
export default function FamilyTrackScreen() {
  const { incidentId, t } = useLocalSearchParams<{ incidentId?: string; t?: string }>();
  const token = typeof t === 'string' ? t : '';
  const demoMode = useAppStore((s) => s.demoMode);
  const hydrateLocalDemo = useAppStore((s) => s.hydrateLocalDemo);

  const [data, setData] = useState<PublicTrackingDoc | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!token) {
      setLoading(false);
      setError('Invalid or missing tracking token.');
      return;
    }

    // If someone directly opens the sample tracking link in local preview mode, load sample docs
    if (demoMode && Object.keys(useAppStore.getState().publicTracking).length === 0) {
      hydrateLocalDemo();
    }

    const unsub = subscribePublicTracking(
      token,
      (docData) => {
        setData(docData);
        setLoading(false);
        setError(docData ? null : 'Tracking link not found or expired.');
      },
      (err) => {
        setError(err);
        setLoading(false);
      }
    );

    return () => unsub();
  }, [token, demoMode, hydrateLocalDemo]);

  return (
    <View style={styles.root}>
      <View style={styles.card}>
        <View style={styles.brandRow}>
          <BrandLogo compact />
          <View style={styles.familyPill}>
            <Text style={styles.familyPillText}>FAMILY VIEW</Text>
          </View>
        </View>

        {loading ? (
          <View style={styles.center}>
            <ActivityIndicator size="large" color={colors.teal} />
            <Text style={styles.muted}>Loading live ambulance status...</Text>
          </View>
        ) : error || !data ? (
          <View style={styles.center}>
            <Text style={styles.errTitle}>Link unavailable</Text>
            <Text style={styles.muted}>
              {error || 'Please check the tracking link shared by the 108 control room.'}
            </Text>
          </View>
        ) : (
          <View style={styles.body}>
            <View style={styles.block}>
              <Text style={styles.label}>STATUS</Text>
              <View style={{ marginTop: 6 }}>
                <StatusBadge status={data.status} />
              </View>
            </View>

            <View style={styles.block}>
              <View style={styles.iconLabel}>
                <Building2 size={14} color={colors.tealLight} />
                <Text style={styles.label}>DESTINATION HOSPITAL</Text>
              </View>
              <Text style={styles.hospital}>{data.destinationHospitalName}</Text>
            </View>

            <View style={styles.etaBox}>
              <Clock size={22} color={colors.tealLight} />
              <View>
                <Text style={styles.label}>ESTIMATED ARRIVAL</Text>
                <Text style={styles.eta}>
                  {data.status === 'arrived' || data.status === 'closed'
                    ? 'Arrived'
                    : formatEta(data.etaSeconds)}
                </Text>
              </View>
            </View>

            <Text style={styles.updated}>
              Last updated at {formatTimeHHMM(data.updatedAt)} • Ref {incidentId || '—'}
            </Text>
          </View>
        )}

        <View style={styles.privacy}>
          <ShieldCheck size={14} color={colors.emerald} />
          <Text style={styles.privacyText}>
            Privacy protected: this page intentionally shows only status, destination hospital, and ETA.
          </Text>
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: colors.bg,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 20,
  },
  card: {
    width: '100%',
    maxWidth: 460,
    backgroundColor: colors.bgElevated,
    borderWidth: 1,
    borderColor: colors.surfaceBorder,
    borderRadius: radii.xl,
    padding: 24,
    gap: 22,
  },
  brandRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  familyPill: {
    backgroundColor: colors.tealBg,
    borderWidth: 1,
    borderColor: colors.tealBorder,
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: radii.full,
  },
  familyPillText: {
    fontFamily: fonts.bold,
    fontSize: 10,
    color: colors.tealLight,
    letterSpacing: 0.7,
  },
  center: {
    alignItems: 'center',
    paddingVertical: 30,
    gap: 10,
  },
  errTitle: {
    fontFamily: fonts.semibold,
    fontSize: 16,
    color: colors.redLight,
  },
  muted: {
    fontFamily: fonts.regular,
    fontSize: 13,
    color: colors.textSecondary,
    textAlign: 'center',
  },
  body: {
    gap: 18,
  },
  block: {
    gap: 4,
  },
  iconLabel: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  label: {
    fontFamily: fonts.bold,
    fontSize: 10.5,
    color: colors.textMuted,
    letterSpacing: 0.8,
  },
  hospital: {
    fontFamily: fonts.bold,
    fontSize: 22,
    color: colors.text,
    lineHeight: 28,
    marginTop: 4,
  },
  etaBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.tealBorder,
    borderRadius: radii.lg,
    padding: 16,
  },
  eta: {
    fontFamily: fonts.bold,
    fontSize: 28,
    color: colors.tealLight,
    marginTop: 2,
  },
  updated: {
    fontFamily: fonts.regular,
    fontSize: 11.5,
    color: colors.textMuted,
  },
  privacy: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingTop: 14,
    borderTopWidth: 1,
    borderTopColor: colors.surfaceBorder,
  },
  privacyText: {
    flex: 1,
    fontFamily: fonts.regular,
    fontSize: 11.5,
    color: colors.textMuted,
  },
});
