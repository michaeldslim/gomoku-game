import React, { useEffect, useRef } from 'react';
import { View, StyleSheet, Animated, Easing } from 'react-native';

interface StoneProps {
  player: number; // 1 for black, 2 for white
  isHighlighted?: boolean;
  isWinningStone?: boolean;
  isThreatStone?: boolean;
}

const WIN_BLACK_FILL = '#000000';
const WIN_BLACK_BORDER = '#3D3D3D';
const WIN_WHITE_FILL = '#FFFFFF';
const WIN_WHITE_BORDER = '#E5E7EB';
const THREAT_BLACK_FILL = '#DC2626';
const THREAT_WHITE_FILL = '#FCA5A5';
const THREAT_BORDER = '#B91C1C';

const Stone: React.FC<StoneProps> = ({ player, isHighlighted, isWinningStone, isThreatStone }) => {
  const pulse = useRef(new Animated.Value(0)).current;
  const pulseAnimationRef = useRef<Animated.CompositeAnimation | null>(null);

  useEffect(() => {
    if (!isHighlighted) {
      pulseAnimationRef.current?.stop();
      pulseAnimationRef.current = null;
      pulse.setValue(0);
      return;
    }

    pulseAnimationRef.current?.stop();
    pulse.setValue(0);
    pulseAnimationRef.current = Animated.loop(
      Animated.sequence([
        Animated.timing(pulse, {
          toValue: 1,
          duration: 700,
          easing: Easing.out(Easing.quad),
          useNativeDriver: true,
        }),
        Animated.timing(pulse, {
          toValue: 0,
          duration: 700,
          easing: Easing.in(Easing.quad),
          useNativeDriver: true,
        }),
      ])
    );
    pulseAnimationRef.current.start();

    return () => {
      pulseAnimationRef.current?.stop();
      pulseAnimationRef.current = null;
    };
  }, [isHighlighted, pulse]);

  const ringColor = player === 1 ? '#000000' : '#FFFFFF';

  const stoneBackground =
    isWinningStone && player === 1
      ? WIN_BLACK_FILL
      : isWinningStone && player === 2
        ? WIN_WHITE_FILL
        : isThreatStone && player === 1
          ? THREAT_BLACK_FILL
          : isThreatStone && player === 2
            ? THREAT_WHITE_FILL
            : player === 1
              ? '#000'
              : '#fff';

  const stoneBorderColor =
    isWinningStone && player === 1
      ? WIN_BLACK_BORDER
      : isWinningStone && player === 2
        ? WIN_WHITE_BORDER
      : isThreatStone
        ? THREAT_BORDER
        : player === 2
          ? '#ccc'
          : 'transparent';

  const stoneBorderWidth =
    isWinningStone ? 3 : isThreatStone ? 2.5 : player === 2 ? 1 : 0;

  return (
    <View style={styles.container}>
      {isHighlighted && (
        <Animated.View
          pointerEvents="none"
          style={[
            styles.pulseRing,
            {
              borderColor: ringColor,
              opacity: pulse.interpolate({
                inputRange: [0, 1],
                outputRange: [0.25, 0.9],
              }),
              transform: [
                {
                  scale: pulse.interpolate({
                    inputRange: [0, 1],
                    outputRange: [1, 1.35],
                  }),
                },
              ],
            },
          ]}
        />
      )}
      {isWinningStone && player === 1 && <View pointerEvents="none" style={styles.winHaloBlack} />}
      {isWinningStone && player === 2 && <View pointerEvents="none" style={styles.winHaloWhite} />}
      {isThreatStone && <View pointerEvents="none" style={styles.threatHalo} />}
      <View
        style={[
          styles.stone,
          { backgroundColor: stoneBackground, borderColor: stoneBorderColor, borderWidth: stoneBorderWidth },
          isWinningStone && player === 2 && styles.winStoneWhite,
          player === 2 && !isWinningStone && !isThreatStone && styles.whiteStone,
          isHighlighted && !isWinningStone && !isThreatStone && (player === 1 ? styles.highlightBlack : styles.highlightWhite),
        ]}
      />
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    width: 24,
    height: 24,
    alignItems: 'center',
    justifyContent: 'center',
    position: 'relative',
  },
  stone: {
    width: 24,
    height: 24,
    borderRadius: 12,
    elevation: 4,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.4,
    shadowRadius: 3,
    zIndex: 10,
  },
  whiteStone: {
    borderWidth: 1,
    borderColor: '#ccc',
  },
  winStoneWhite: {
    shadowColor: '#FFFFFF',
    shadowOpacity: 0.65,
    shadowRadius: 5,
    elevation: 6,
  },
  highlightBlack: {
    borderWidth: 2,
    borderColor: '#000000',
  },
  highlightWhite: {
    borderWidth: 3,
    borderColor: '#FFFFFF',
  },
  pulseRing: {
    position: 'absolute',
    width: 30,
    height: 30,
    borderRadius: 15,
    borderWidth: 2,
  },
  winHaloBlack: {
    position: 'absolute',
    width: 32,
    height: 32,
    borderRadius: 16,
    borderWidth: 2,
    borderColor: 'rgba(0, 0, 0, 0.85)',
    backgroundColor: 'rgba(0, 0, 0, 0.18)',
    zIndex: 1,
  },
  winHaloWhite: {
    position: 'absolute',
    width: 32,
    height: 32,
    borderRadius: 16,
    borderWidth: 2,
    borderColor: 'rgba(255, 255, 255, 0.95)',
    backgroundColor: 'rgba(255, 255, 255, 0.52)',
    shadowColor: '#FFFFFF',
    shadowOffset: { width: 0, height: 0 },
    shadowOpacity: 0.85,
    shadowRadius: 6,
    zIndex: 1,
  },
  threatHalo: {
    position: 'absolute',
    width: 30,
    height: 30,
    borderRadius: 15,
    borderWidth: 2,
    borderColor: '#EF4444',
    backgroundColor: 'rgba(239, 68, 68, 0.18)',
    zIndex: 1,
  },
});

export default Stone;