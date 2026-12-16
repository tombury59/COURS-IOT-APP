import { Platform } from 'react-native';

// Design tokens: light, clinical, cold-chain theme.
// Every text colour below reaches at least 4.5:1 contrast on white (WCAG AA).
export const COLORS = {
  bg: '#F2F4F7', // screen background (soft grey)
  card: '#FFFFFF', // cards
  line: '#E3E8EE', // hairline dividers
  lineStrong: '#C9D3DD',

  ink: '#102A43', // main text
  inkSoft: '#52667A', // secondary text (5.6:1)
  inkFaint: '#8296A8', // decorative only (ticks, disabled), never body text

  accent: '#0B6E99', // "glacier" blue: actions, links, live data
  accentSoft: '#E6F2F8',

  ok: '#1B7F4B',
  okSoft: '#E8F5EE',
  warn: '#8A5300',
  warnSoft: '#FDF3E1',
  danger: '#C0392B',
  dangerSoft: '#FDECEA',

  onColor: '#FFFFFF', // text on accent / danger buttons
};

export const RADII = {
  sm: 10, // buttons
  md: 14, // banners
  lg: 20, // cards
  xl: 24, // main card
  pill: 999,
};

// One very soft shadow for cards (iOS) / low elevation (Android).
export const SHADOW = {
  shadowColor: '#102A43',
  shadowOpacity: 0.06,
  shadowRadius: 12,
  shadowOffset: { width: 0, height: 4 },
  elevation: 2,
};

// Type scale (system font). Readings use tabular figures so digits do not jump.
export const TYPE = {
  reading: { fontSize: 76, fontWeight: '200', letterSpacing: -2, fontVariant: ['tabular-nums'] },
  title: { fontSize: 22, fontWeight: '700', letterSpacing: -0.3 },
  section: { fontSize: 17, fontWeight: '600' },
  body: { fontSize: 15, lineHeight: 21 },
  caption: { fontSize: 13, lineHeight: 18 },
};

// Minimum touch target (Apple HIG 44 pt, Material 48 dp).
export const TOUCH_MIN = 48;

// Inner spacing of every screen (status bar on top, side gutters).
export const SCREEN_PADDING = {
  paddingTop: Platform.OS === 'ios' ? 58 : 40,
  paddingHorizontal: 20,
};
