import React, { useState } from 'react';
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useRouter } from 'expo-router';
import { Ambulance, ArrowRight, HeartPulse, Phone, ShieldCheck } from 'lucide-react-native';
import { BrandLogo } from '@/components/BrandLogo';
import { DEMO_CREW_PHONE, DEMO_FAMILY_PHONE, DEMO_OTP_CODE } from '@/constants/mumbai';
import { colors, fonts, radii } from '@/constants/theme';
import { getHomeRouteForRole, signInWithPhoneOtp } from '@/services/authService';
import { useAppStore } from '@/store/useAppStore';

type MobileRole = 'family' | 'crew';

export default function LoginScreen() {
  const router = useRouter();
  const addToast = useAppStore((s) => s.addToast);

  const [role, setRole] = useState<MobileRole>('family');
  const [phone, setPhone] = useState(DEMO_FAMILY_PHONE);
  const [otpSent, setOtpSent] = useState(false);
  const [otp, setOtp] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSelectRole = (next: MobileRole) => {
    setRole(next);
    setPhone(next === 'family' ? DEMO_FAMILY_PHONE : DEMO_CREW_PHONE);
    setOtpSent(false);
    setOtp('');
    setError(null);
  };

  const handleSendOtp = () => {
    setError(null);
    const digits = phone.replace(/\D/g, '').slice(-10);
    if (digits.length !== 10) {
      setError('Enter a valid 10-digit mobile number.');
      return;
    }
    setOtpSent(true);
    setOtp(DEMO_OTP_CODE);
    addToast({
      type: 'info',
      title: `Demo OTP sent: ${DEMO_OTP_CODE}`,
      detail: 'Hackathon demo bypass — no SMS charge.',
    });
  };

  const handleVerify = async () => {
    setError(null);
    setLoading(true);
    try {
      const profile = await signInWithPhoneOtp({ phone, otp, role });
      addToast({
        type: 'success',
        title: role === 'family' ? 'Ready to book ambulance' : 'Crew shift active',
        detail: profile.name,
      });
      router.replace(getHomeRouteForRole(profile.role) as never);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Sign-in failed.';
      setError(msg);
      addToast({ type: 'error', title: 'Verification failed', detail: msg });
    } finally {
      setLoading(false);
    }
  };

  return (
    <KeyboardAvoidingView
      style={styles.root}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      <ScrollView
        contentContainerStyle={styles.scroll}
        keyboardShouldPersistTaps="handled"
      >
        <View style={styles.card}>
          <BrandLogo showTagline />
          <Text style={styles.subtitle}>
            Dombivli & Kalyan live emergency routing — synced in real time with Dispatcher & Hospital Web.
          </Text>

          {/* Role selector (Mobile only: Patient/Family & Ambulance Crew) */}
          <View style={styles.roleRow}>
            <Pressable
              onPress={() => handleSelectRole('family')}
              style={[styles.roleCard, role === 'family' && styles.roleCardFamily]}
            >
              <HeartPulse
                size={22}
                color={role === 'family' ? colors.redLight : colors.textMuted}
              />
              <Text style={[styles.roleTitle, role === 'family' && { color: colors.text }]}>
                Patient / Family
              </Text>
              <Text style={styles.roleDesc}>Book & track ambulance live</Text>
            </Pressable>

            <Pressable
              onPress={() => handleSelectRole('crew')}
              style={[styles.roleCard, role === 'crew' && styles.roleCardCrew]}
            >
              <Ambulance
                size={22}
                color={role === 'crew' ? colors.tealLight : colors.textMuted}
              />
              <Text style={[styles.roleTitle, role === 'crew' && { color: colors.text }]}>
                Ambulance Crew
              </Text>
              <Text style={styles.roleDesc}>Unit MH-05-EM-1081</Text>
            </Pressable>
          </View>

          {/* Mobile number input */}
          <View style={styles.field}>
            <Text style={styles.label}>MOBILE NUMBER</Text>
            <View style={styles.inputWrap}>
              <Phone size={16} color={colors.textMuted} />
              <Text style={styles.prefix}>+91</Text>
              <TextInput
                value={phone}
                onChangeText={setPhone}
                keyboardType="phone-pad"
                maxLength={10}
                placeholder="10-digit mobile number"
                placeholderTextColor={colors.textMuted}
                style={styles.input}
                editable={!otpSent}
              />
            </View>
          </View>

          {otpSent ? (
            <View style={styles.field}>
              <View style={styles.otpHead}>
                <Text style={styles.label}>ENTER OTP (DEMO BYPASS: {DEMO_OTP_CODE})</Text>
                <Pressable onPress={() => { setOtpSent(false); setOtp(''); }}>
                  <Text style={styles.changeText}>Change number</Text>
                </Pressable>
              </View>
              <View style={styles.inputWrap}>
                <TextInput
                  value={otp}
                  onChangeText={setOtp}
                  keyboardType="number-pad"
                  maxLength={4}
                  placeholder="1234"
                  placeholderTextColor={colors.textMuted}
                  style={[styles.input, styles.otpInput]}
                  onSubmitEditing={handleVerify}
                />
              </View>
            </View>
          ) : null}

          {error ? (
            <View style={styles.errorBox}>
              <Text style={styles.errorText}>{error}</Text>
            </View>
          ) : null}

          {!otpSent ? (
            <Pressable
              onPress={handleSendOtp}
              style={({ pressed }) => [styles.primaryBtn, pressed && { opacity: 0.9 }]}
            >
              <Text style={styles.primaryBtnText}>Send Demo OTP</Text>
              <ArrowRight size={17} color="#090D12" />
            </Pressable>
          ) : (
            <Pressable
              onPress={handleVerify}
              disabled={loading}
              style={({ pressed }) => [
                styles.primaryBtn,
                pressed && { opacity: 0.9 },
                loading && { opacity: 0.65 },
              ]}
            >
              {loading ? (
                <ActivityIndicator size="small" color="#090D12" />
              ) : (
                <>
                  <Text style={styles.primaryBtnText}>
                    Verify & Continue as {role === 'family' ? 'Family' : 'Crew'}
                  </Text>
                  <ArrowRight size={17} color="#090D12" />
                </>
              )}
            </Pressable>
          )}

          <View style={styles.note}>
            <ShieldCheck size={14} color={colors.emerald} />
            <Text style={styles.noteText}>
              Demo OTP bypass (`1234`) connects directly to real Firebase Auth & Firestore (`tayyar-79d5b`). Dispatcher & Hospital roles run on the separate Web app.
            </Text>
          </View>
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: colors.bg,
  },
  scroll: {
    flexGrow: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: 20,
  },
  card: {
    width: '100%',
    maxWidth: 440,
    backgroundColor: colors.bgElevated,
    borderWidth: 1,
    borderColor: colors.surfaceBorder,
    borderRadius: radii.xl,
    padding: 24,
    gap: 18,
  },
  subtitle: {
    fontFamily: fonts.regular,
    fontSize: 12.5,
    color: colors.textSecondary,
    lineHeight: 18,
  },
  roleRow: {
    flexDirection: 'row',
    gap: 10,
  },
  roleCard: {
    flex: 1,
    backgroundColor: colors.surface,
    borderWidth: 1.5,
    borderColor: colors.surfaceBorder,
    borderRadius: radii.lg,
    padding: 14,
    gap: 5,
  },
  roleCardFamily: {
    borderColor: colors.red,
    backgroundColor: colors.redBg,
  },
  roleCardCrew: {
    borderColor: colors.teal,
    backgroundColor: colors.tealBg,
  },
  roleTitle: {
    fontFamily: fonts.bold,
    fontSize: 13.5,
    color: colors.textSecondary,
    marginTop: 2,
  },
  roleDesc: {
    fontFamily: fonts.regular,
    fontSize: 11,
    color: colors.textMuted,
  },
  field: {
    gap: 6,
  },
  otpHead: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  changeText: {
    fontFamily: fonts.semibold,
    fontSize: 11,
    color: colors.tealLight,
  },
  label: {
    fontFamily: fonts.bold,
    fontSize: 10.5,
    color: colors.textMuted,
    letterSpacing: 0.7,
  },
  inputWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.surfaceBorderStrong,
    borderRadius: radii.md,
    paddingHorizontal: 14,
    height: 50,
  },
  prefix: {
    fontFamily: fonts.semibold,
    fontSize: 15,
    color: colors.textSecondary,
  },
  input: {
    flex: 1,
    color: colors.text,
    fontFamily: fonts.semibold,
    fontSize: 16,
  },
  otpInput: {
    textAlign: 'center',
    letterSpacing: 12,
    fontSize: 22,
  },
  errorBox: {
    backgroundColor: colors.redBg,
    borderWidth: 1,
    borderColor: colors.redBorder,
    borderRadius: radii.sm,
    padding: 10,
  },
  errorText: {
    fontFamily: fonts.medium,
    fontSize: 12,
    color: colors.redLight,
  },
  primaryBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    height: 50,
    borderRadius: radii.md,
    backgroundColor: colors.teal,
  },
  primaryBtnText: {
    fontFamily: fonts.bold,
    fontSize: 14.5,
    color: '#090D12',
  },
  note: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 8,
    paddingTop: 10,
    borderTopWidth: 1,
    borderTopColor: colors.surfaceBorder,
  },
  noteText: {
    flex: 1,
    fontFamily: fonts.regular,
    fontSize: 11,
    color: colors.textMuted,
    lineHeight: 16,
  },
});
