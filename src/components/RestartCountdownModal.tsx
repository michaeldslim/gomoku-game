import React, { useEffect, useRef } from 'react';
import { Animated, Easing, StyleSheet, Text, View } from 'react-native';
import { Language, t } from '../utils/i18n';
import { colors } from '../constants/colors';

interface Props {
  visible: boolean;
  seconds: number | null;
  language: Language;
}

const RestartCountdownModal: React.FC<Props> = ({ visible, seconds, language }) => {
  const cardOpacity = useRef(new Animated.Value(0)).current;
  const cardScale = useRef(new Animated.Value(0.55)).current;
  const digitScale = useRef(new Animated.Value(1)).current;
  const backdropOpacity = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    if (!visible || seconds == null || seconds <= 0) {
      cardOpacity.setValue(0);
      cardScale.setValue(0.55);
      backdropOpacity.setValue(0);
      return;
    }

    backdropOpacity.setValue(0);
    Animated.timing(backdropOpacity, {
      toValue: 1,
      duration: 280,
      easing: Easing.out(Easing.quad),
      useNativeDriver: true,
    }).start();

    cardScale.setValue(0.55);
    cardOpacity.setValue(0);
    Animated.parallel([
      Animated.timing(cardOpacity, {
        toValue: 1,
        duration: 220,
        useNativeDriver: true,
      }),
      Animated.spring(cardScale, {
        toValue: 1,
        friction: 6,
        tension: 120,
        useNativeDriver: true,
      }),
    ]).start();
  }, [visible, backdropOpacity, cardOpacity, cardScale]);

  useEffect(() => {
    if (!visible || seconds == null || seconds <= 0) {
      return;
    }

    digitScale.setValue(0.35);
    Animated.sequence([
      Animated.spring(digitScale, {
        toValue: 1.18,
        friction: 5,
        tension: 160,
        useNativeDriver: true,
      }),
      Animated.timing(digitScale, {
        toValue: 1,
        duration: 120,
        easing: Easing.out(Easing.quad),
        useNativeDriver: true,
      }),
    ]).start();
  }, [visible, seconds, digitScale]);

  if (!visible || seconds == null || seconds <= 0) {
    return null;
  }

  return (
    <View pointerEvents="none" style={styles.overlay}>
      <Animated.View style={[styles.backdrop, { opacity: backdropOpacity }]} />
      <Animated.View
        style={[
          styles.card,
          {
            opacity: cardOpacity,
            transform: [{ scale: cardScale }],
          },
        ]}
      >
        <Text style={styles.title}>{t(language, 'restartGame')}</Text>
        <Animated.Text
          style={[
            styles.digit,
            {
              transform: [{ scale: digitScale }],
            },
          ]}
        >
          {seconds}
        </Animated.Text>
        <Text style={styles.hint}>{t(language, 'autoRestartModalHint')}</Text>
      </Animated.View>
    </View>
  );
};

const styles = StyleSheet.create({
  overlay: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    alignItems: 'center',
    justifyContent: 'center',
    zIndex: 9000,
  },
  backdrop: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    backgroundColor: 'rgba(15, 23, 42, 0.42)',
  },
  card: {
    alignItems: 'center',
    minWidth: 168,
    paddingHorizontal: 28,
    paddingVertical: 22,
    borderRadius: 18,
    backgroundColor: colors.surface,
    borderWidth: 2,
    borderColor: colors.accent,
    shadowColor: '#000',
    shadowOpacity: 0.22,
    shadowRadius: 16,
    shadowOffset: { width: 0, height: 6 },
    elevation: 8,
  },
  title: {
    fontSize: 16,
    fontWeight: '800',
    color: colors.textPrimary,
    textAlign: 'center',
    marginBottom: 6,
  },
  digit: {
    fontSize: 56,
    fontWeight: '900',
    color: colors.accent,
    lineHeight: 62,
    textAlign: 'center',
    fontVariant: ['tabular-nums'],
  },
  hint: {
    marginTop: 8,
    fontSize: 12,
    fontWeight: '600',
    color: colors.textMuted,
    textAlign: 'center',
  },
});

export default RestartCountdownModal;