import { useEffect, useState } from 'react';
import { AccessibilityInfo, Platform, StyleSheet, View } from 'react-native';
import { GlassView, isGlassEffectAPIAvailable, isLiquidGlassAvailable } from 'expo-glass-effect';
import { COLORS } from '../theme/tokens';

// Real iOS 26 Liquid Glass when the device supports it.
const NATIVE_GLASS =
  Platform.OS === 'ios' && isGlassEffectAPIAvailable() && isLiquidGlassAvailable();

// Respect the iOS "Reduce Transparency" accessibility setting.
function useReduceTransparency() {
  const [reduce, setReduce] = useState(false);
  useEffect(() => {
    if (Platform.OS !== 'ios') return undefined;
    AccessibilityInfo.isReduceTransparencyEnabled().then(setReduce).catch(() => {});
    const sub = AccessibilityInfo.addEventListener('reduceTransparencyChanged', setReduce);
    return () => sub.remove();
  }, []);
  return reduce;
}

// Glass surface: Liquid Glass on iOS 26+, otherwise an almost opaque white
// surface with a hairline border (Android, older iOS, reduced transparency).
export function Glass({ style, children, interactive = false, tint, ...rest }) {
  const reduce = useReduceTransparency();
  if (NATIVE_GLASS && !reduce) {
    return (
      <GlassView
        style={[styles.base, style]}
        glassEffectStyle="regular"
        colorScheme="light"
        isInteractive={interactive}
        tintColor={tint}
        {...rest}
      >
        {children}
      </GlassView>
    );
  }
  return (
    <View style={[styles.base, styles.fallback, style]} {...rest}>
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  base: { overflow: 'hidden' },
  fallback: {
    backgroundColor: 'rgba(255, 255, 255, 0.94)',
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: COLORS.lineStrong,
    shadowColor: '#102A43',
    shadowOpacity: 0.12,
    shadowRadius: 16,
    shadowOffset: { width: 0, height: 6 },
    elevation: 6,
  },
});
