import { StyleSheet } from 'react-native';
import Svg, { Circle, Defs, LinearGradient, RadialGradient, Rect, Stop } from 'react-native-svg';
import { COLORS } from '../theme/tokens';

// Full-screen soft gradient tinted by the fridge state, with two blurred colour
// halos. It gives the glass cards something to refract. Decorative only.
const PALETTES = {
  ok: { top: '#BFE2F1', mid: '#E4F2F8', blobA: '#8FD0EA', blobB: '#B9EBD3' },
  warn: { top: '#F8DDA8', mid: '#FCF0DA', blobA: '#F5C46B', blobB: '#F9E3B4' },
  danger: { top: '#F6BDB6', mid: '#FCE7E4', blobA: '#F08B80', blobB: '#F7C6BF' },
  neutral: { top: '#D9E3EB', mid: '#EBF0F4', blobA: '#C4D3DF', blobB: '#DCE6EE' },
};

export function Backdrop({ tone = 'neutral' }) {
  const c = PALETTES[tone] || PALETTES.neutral;
  return (
    <Svg
      style={StyleSheet.absoluteFill}
      viewBox="0 0 100 100"
      preserveAspectRatio="none"
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      pointerEvents="none"
    >
      <Defs>
        <LinearGradient id="bdBase" x1="0" y1="0" x2="0" y2="1">
          <Stop offset="0" stopColor={c.top} />
          <Stop offset="0.45" stopColor={c.mid} />
          <Stop offset="1" stopColor={COLORS.bg} />
        </LinearGradient>
        <RadialGradient id="bdA" cx="50%" cy="50%" r="50%">
          <Stop offset="0" stopColor={c.blobA} stopOpacity="0.75" />
          <Stop offset="1" stopColor={c.blobA} stopOpacity="0" />
        </RadialGradient>
        <RadialGradient id="bdB" cx="50%" cy="50%" r="50%">
          <Stop offset="0" stopColor={c.blobB} stopOpacity="0.7" />
          <Stop offset="1" stopColor={c.blobB} stopOpacity="0" />
        </RadialGradient>
      </Defs>
      <Rect x="0" y="0" width="100" height="100" fill="url(#bdBase)" />
      <Circle cx="88" cy="8" r="38" fill="url(#bdA)" />
      <Circle cx="6" cy="40" r="34" fill="url(#bdB)" />
    </Svg>
  );
}
