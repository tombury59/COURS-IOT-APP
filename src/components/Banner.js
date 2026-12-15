import { Ionicons } from '@expo/vector-icons';
import { StyleSheet, Text, View } from 'react-native';
import { COLORS, RADII } from '../theme/tokens';

// Banniere de notification dans l'app. level : 'danger' | 'watch'.
export function Banner({ level = 'danger', children }) {
  const isWatch = level === 'watch';
  const accentColor = isWatch ? COLORS.warning : COLORS.danger;
  const bg = isWatch ? COLORS.warningSoft : COLORS.dangerSoft;
  const borderColor = isWatch ? COLORS.warningBorder : COLORS.dangerBorder;
  const textColor = isWatch ? COLORS.warningText : COLORS.dangerText;

  return (
    <View style={[styles.banner, { backgroundColor: bg, borderColor }]}>
      <View style={[styles.iconBox, { backgroundColor: `${accentColor}24` }]}>
        <Ionicons name={isWatch ? 'time-outline' : 'warning'} size={18} color={accentColor} />
      </View>
      <Text style={[styles.text, { color: textColor }]}>{children}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  banner: {
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: RADII.cardSm,
    paddingVertical: 11,
    paddingHorizontal: 12,
    marginBottom: 10,
    borderWidth: 1,
    gap: 11,
  },
  iconBox: {
    width: 32,
    height: 32,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  text: {
    flex: 1,
    fontSize: 13,
    fontWeight: '700',
    lineHeight: 18,
  },
});
