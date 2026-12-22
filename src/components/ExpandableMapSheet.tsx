import React, { useEffect, useRef, useState } from 'react';
import {
  Animated,
  PanResponder,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
} from 'react-native';
import { ChevronDown, ChevronUp } from 'lucide-react-native';
import { colors, fonts, radii } from '@/constants/theme';

interface ExpandableMapSheetProps {
  /** Compact summary + primary action ALWAYS visible at the bottom (Blinkit/Uber style) */
  peekContent: React.ReactNode;
  /** Detailed actions, ER status, refusal/cancel, timeline shown when expanded */
  expandedContent: React.ReactNode;
  /** Initial expanded state (defaults to false so map dominates the screen!) */
  defaultExpanded?: boolean;
  /** Approximate peek height in px (auto-clamped to ~31%-40% of screen height) */
  peekHeight?: number;
}

/**
 * Blinkit / Uber-style expandable bottom sheet layered over a full-screen map.
 * Drag up/down OR tap the header handle to toggle between full-map view and details.
 */
export function ExpandableMapSheet({
  peekContent,
  expandedContent,
  defaultExpanded = false,
  peekHeight,
}: ExpandableMapSheetProps) {
  const { height: screenH } = useWindowDimensions();
  const minH = Math.min(280, Math.max(210, peekHeight ?? Math.round(screenH * 0.34)));
  const maxH = Math.min(screenH * 0.78, Math.max(minH + 180, Math.round(screenH * 0.72)));

  const [expanded, setExpanded] = useState(defaultExpanded);
  const animatedH = useRef(new Animated.Value(defaultExpanded ? maxH : minH)).current;
  const currentHRef = useRef(defaultExpanded ? maxH : minH);

  useEffect(() => {
    const target = expanded ? maxH : minH;
    currentHRef.current = target;
    Animated.spring(animatedH, {
      toValue: target,
      useNativeDriver: false,
      damping: 22,
      stiffness: 180,
      mass: 0.9,
    }).start();
  }, [expanded, minH, maxH, animatedH]);

  const snapTo = (nextExpanded: boolean) => {
    setExpanded(nextExpanded);
    const target = nextExpanded ? maxH : minH;
    currentHRef.current = target;
    Animated.spring(animatedH, {
      toValue: target,
      useNativeDriver: false,
      damping: 22,
      stiffness: 180,
      mass: 0.9,
    }).start();
  };

  const panResponder = useRef(
    PanResponder.create({
      onMoveShouldSetPanResponder: (_, g) => Math.abs(g.dy) > 8,
      onPanResponderMove: (_, g) => {
        const next = Math.max(minH, Math.min(maxH, currentHRef.current - g.dy));
        animatedH.setValue(next);
      },
      onPanResponderRelease: (_, g) => {
        const finalH = currentHRef.current - g.dy;
        const mid = (minH + maxH) / 2;
        if (g.vy < -0.45) snapTo(true);
        else if (g.vy > 0.45) snapTo(false);
        else snapTo(finalH > mid);
      },
    })
  ).current;

  return (
    <Animated.View style={[styles.sheet, { height: animatedH }]}>
      <View {...panResponder.panHandlers} style={styles.handleZone}>
        <View style={styles.handleBar} />
        <Pressable
          onPress={() => snapTo(!expanded)}
          hitSlop={10}
          style={styles.toggleRow}
        >
          <Text style={styles.toggleText}>
            {expanded ? 'Hide details for full map' : 'Swipe up for details & actions'}
          </Text>
          {expanded ? (
            <ChevronDown size={14} color={colors.textMuted} />
          ) : (
            <ChevronUp size={14} color={colors.tealLight} />
          )}
        </Pressable>
      </View>

      <ScrollView
        style={styles.scroll}
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
      >
        {peekContent}
        {expanded ? <View style={styles.expandedWrap}>{expandedContent}</View> : null}
      </ScrollView>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  sheet: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: colors.bgElevated,
    borderTopLeftRadius: 22,
    borderTopRightRadius: 22,
    borderTopWidth: 1,
    borderColor: colors.surfaceBorderStrong,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: -6 },
    shadowOpacity: 0.45,
    shadowRadius: 16,
    elevation: 18,
    overflow: 'hidden',
  },
  handleZone: {
    alignItems: 'center',
    paddingTop: 9,
    paddingBottom: 6,
    paddingHorizontal: 16,
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(255,255,255,0.04)',
  },
  handleBar: {
    width: 40,
    height: 4,
    borderRadius: 2,
    backgroundColor: colors.surfaceBorderStrong,
  },
  toggleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    marginTop: 5,
  },
  toggleText: {
    fontFamily: fonts.medium,
    fontSize: 10.5,
    color: colors.textMuted,
    letterSpacing: 0.2,
  },
  scroll: {
    flex: 1,
  },
  scrollContent: {
    paddingHorizontal: 16,
    paddingTop: 10,
    paddingBottom: 18,
    gap: 10,
  },
  expandedWrap: {
    gap: 10,
    paddingTop: 4,
  },
});
