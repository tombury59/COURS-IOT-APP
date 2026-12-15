import { Ionicons } from '@expo/vector-icons';
import { StyleSheet, Text, View } from 'react-native';
import { COLORS, RADII, TYPE } from '../theme/tokens';

const LEVELS = {
  danger: { icon: 'warning', fg: COLORS.danger, bg: COLORS.dangerSoft },
  watch: { icon: 'time-outline', fg: COLORS.warn, bg: COLORS.warnSoft },
  info: { icon: 'information-circle-outline', fg: COLORS.accent, bg: COLORS.accentSoft },
};

// Message banner. level: 'danger' | 'watch' | 'info'.
// Danger banners are announced by screen readers as soon as they appear.
export function Banner({ level = 'danger', children }) {
  const { icon, fg, bg } = LEVELS[level] || LEVELS.info;
  const urgent = level === 'danger';
  return (
    <View
      style={[styles.banner, { backgroundColor: bg }]}
      accessible
      accessibilityRole={urgent ? 'alert' : 'text'}
      accessibilityLiveRegion={urgent ? 'assertive' : 'polite'}
    >
      <Ionicons name={icon} size={20} color={fg} importantForAccessibility="no" />
      <Text style={[styles.text, { color: fg }]}>{children}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  banner: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 10,
    paddingVertical: 12,
    paddingHorizontal: 14,
    borderRadius: RADII.md,
    marginBottom: 12,
  },
  text: { ...TYPE.body, flex: 1, fontWeight: '600' },
});
