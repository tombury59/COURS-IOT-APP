import Svg, { Defs, G, Line, LinearGradient, Rect, Stop } from 'react-native-svg';

// GardeFroid logo: white pharmacy cross with a snowflake, on a glacier-blue tile.
// Same drawing as assets/logo.svg (app icon). Decorative: hidden from screen readers.
const BLUE = '#0B6E99';

export function Logo({ size = 36 }) {
  const branch = (
    <>
      <Line x1={500} y1={500} x2={500} y2={392} />
      <Line x1={500} y1={428} x2={468} y2={400} />
      <Line x1={500} y1={428} x2={532} y2={400} />
    </>
  );
  return (
    <Svg width={size} height={size} viewBox="0 0 1000 1000" accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      <Defs>
        <LinearGradient id="logoBg" x1="0" y1="0" x2="0" y2="1">
          <Stop offset="0" stopColor="#1386B8" />
          <Stop offset="1" stopColor={BLUE} />
        </LinearGradient>
      </Defs>
      <Rect width={1000} height={1000} rx={224} fill="url(#logoBg)" />
      <Rect x={350} y={170} width={300} height={660} rx={64} fill="#FFFFFF" />
      <Rect x={170} y={350} width={660} height={300} rx={64} fill="#FFFFFF" />
      <G stroke={BLUE} strokeWidth={26} strokeLinecap="round" fill="none">
        {[0, 60, 120, 180, 240, 300].map((a) => (
          <G key={a} rotation={a} origin="500, 500">
            {branch}
          </G>
        ))}
      </G>
    </Svg>
  );
}
