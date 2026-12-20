import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { Check } from 'lucide-react-native';
import { colors, fonts } from '@/constants/theme';
import { getWorkflowStepIndex, WORKFLOW_STEPS } from '@/lib/format';
import { IncidentStatus } from '@/types';

/**
 * Live 9-step chain-of-events visualizer synced from Firestore.
 */
export function WorkflowStepper({ status }: { status: IncidentStatus }) {
  const currentStep = getWorkflowStepIndex(status);

  return (
    <View style={styles.wrap}>
      {WORKFLOW_STEPS.map((item, idx) => {
        const isDone = item.step < currentStep || status === 'closed';
        const isCurrent = item.step === currentStep && status !== 'closed';
        const isLast = idx === WORKFLOW_STEPS.length - 1;

        const dotColor = isDone
          ? colors.emerald
          : isCurrent
          ? colors.teal
          : colors.surfaceBorderStrong;

        return (
          <View key={item.step} style={styles.row}>
            <View style={styles.rail}>
              <View
                style={[
                  styles.dot,
                  { backgroundColor: isDone || isCurrent ? dotColor : 'transparent', borderColor: dotColor },
                ]}
              >
                {isDone ? (
                  <Check size={11} color="#090D12" strokeWidth={3} />
                ) : (
                  <Text style={[styles.num, isCurrent && { color: '#090D12' }]}>
                    {item.step}
                  </Text>
                )}
              </View>
              {!isLast ? (
                <View
                  style={[
                    styles.line,
                    { backgroundColor: isDone ? colors.emerald : colors.surfaceBorder },
                  ]}
                />
              ) : null}
            </View>

            <View style={styles.body}>
              <View style={styles.headRow}>
                <Text
                  style={[
                    styles.title,
                    isCurrent && { color: colors.tealLight },
                    isDone && { color: colors.text },
                  ]}
                >
                  {item.title}
                </Text>
                <Text style={styles.actor}>{item.actor}</Text>
              </View>
              <Text style={styles.desc}>{item.desc}</Text>
            </View>
          </View>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    gap: 0,
  },
  row: {
    flexDirection: 'row',
    gap: 12,
  },
  rail: {
    alignItems: 'center',
    width: 22,
  },
  dot: {
    width: 20,
    height: 20,
    borderRadius: 10,
    borderWidth: 2,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 1,
  },
  num: {
    fontFamily: fonts.bold,
    fontSize: 9.5,
    color: colors.textMuted,
  },
  line: {
    width: 2,
    flex: 1,
    minHeight: 20,
    marginVertical: 2,
  },
  body: {
    flex: 1,
    paddingBottom: 12,
  },
  headRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  title: {
    fontFamily: fonts.semibold,
    fontSize: 13,
    color: colors.textSecondary,
  },
  actor: {
    fontFamily: fonts.medium,
    fontSize: 10,
    color: colors.textMuted,
  },
  desc: {
    fontFamily: fonts.regular,
    fontSize: 11.5,
    color: colors.textMuted,
    marginTop: 1,
  },
});
