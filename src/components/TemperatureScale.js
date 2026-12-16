import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { COLORS } from '../theme/tokens';

// Slider-like gauge: grey track, allowed range in green, a knob on the current
// reading. Purely visual: the parent card gives screen readers the same
// information as a sentence.
export function TemperatureScale({ value, min, max, tone = COLORS.accent }) {
  const [w, setW] = useState(0);
  const lo = min - 4;
  const hi = max + 4;
  const x = (t) => ((Math.min(hi, Math.max(lo, t)) - lo) / (hi - lo)) * w;
  const hasValue = typeof value === 'number';

  return (
    <View
      style={styles.wrap}
      onLayout={(e) => setW(e.nativeEvent.layout.width)}
      importantForAccessibility="no-hide-descendants"
      accessibilityElementsHidden
    >
      {w > 0 && (
        <>
          <View style={styles.track} />
          <View style={[styles.band, { left: x(min), width: x(max) - x(min) }]} />
          {hasValue && <View style={[styles.knob, { left: x(value) - KNOB / 2, borderColor: tone }]} />}
          <Text style={[styles.bound, { left: x(min) - 24 }]}>{`${min} °C`}</Text>
          <Text style={[styles.bound, { left: x(max) - 24 }]}>{`${max} °C`}</Text>
        </>
      )}
    </View>
  );
}

const KNOB = 24;
const TRACK = 8;
const TOP = (KNOB - TRACK) / 2;
const styles = StyleSheet.create({
  wrap: { height: KNOB + 26, marginTop: 12 },
  track: { position: 'absolute', top: TOP, left: 0, right: 0, height: TRACK, borderRadius: TRACK / 2, backgroundColor: '#E4E9EF' },
  band: { position: 'absolute', top: TOP, height: TRACK, borderRadius: TRACK / 2, backgroundColor: COLORS.ok },
  knob: {
    position: 'absolute',
    top: 0,
    width: KNOB,
    height: KNOB,
    borderRadius: KNOB / 2,
    backgroundColor: COLORS.card,
    borderWidth: 5,
    shadowColor: '#102A43',
    shadowOpacity: 0.15,
    shadowRadius: 4,
    shadowOffset: { width: 0, height: 1 },
    elevation: 3,
  },
  bound: { position: 'absolute', top: KNOB + 6, width: 48, textAlign: 'center', fontSize: 13, color: COLORS.inkSoft, fontVariant: ['tabular-nums'] },
});
