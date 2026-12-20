import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { AlertTriangle, CheckCircle2, Info, X, XCircle } from 'lucide-react-native';
import { colors, fonts, radii } from '@/constants/theme';
import { useAppStore } from '@/store/useAppStore';

export function ToastContainer() {
  const toasts = useAppStore((s) => s.toasts);
  const dismissToast = useAppStore((s) => s.dismissToast);

  if (toasts.length === 0) return null;

  return (
    <View style={styles.container} pointerEvents="box-none">
      {toasts.map((t) => {
        const accent =
          t.type === 'success'
            ? colors.emerald
            : t.type === 'error'
            ? colors.red
            : t.type === 'warning'
            ? colors.amber
            : colors.teal;

        const Icon =
          t.type === 'success'
            ? CheckCircle2
            : t.type === 'error'
            ? XCircle
            : t.type === 'warning'
            ? AlertTriangle
            : Info;

        return (
          <View
            key={t.id}
            style={[styles.toast, { borderLeftColor: accent }]}
          >
            <Icon size={18} color={accent} style={{ marginTop: 1 }} />
            <View style={styles.body}>
              <Text style={styles.title}>{t.title}</Text>
              {t.detail ? <Text style={styles.detail}>{t.detail}</Text> : null}
            </View>
            <Pressable
              onPress={() => dismissToast(t.id)}
              hitSlop={8}
              style={styles.closeBtn}
            >
              <X size={14} color={colors.textMuted} />
            </Pressable>
          </View>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    position: 'absolute',
    top: 16,
    right: 16,
    zIndex: 9999,
    gap: 8,
    maxWidth: 360,
    width: '90%',
  },
  toast: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 10,
    backgroundColor: '#131C28',
    borderWidth: 1,
    borderColor: colors.surfaceBorderStrong,
    borderLeftWidth: 3,
    borderRadius: radii.md,
    paddingHorizontal: 12,
    paddingVertical: 10,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.45,
    shadowRadius: 14,
    elevation: 10,
  },
  body: {
    flex: 1,
  },
  title: {
    fontFamily: fonts.semibold,
    fontSize: 13,
    color: colors.text,
  },
  detail: {
    fontFamily: fonts.regular,
    fontSize: 12,
    color: colors.textSecondary,
    marginTop: 2,
  },
  closeBtn: {
    padding: 2,
  },
});
