import { StyleSheet, Text, View } from 'react-native';
import { COLORS, RADII, SHADOW, TYPE } from '../theme/tokens';

// White rounded card. Optional title, announced as a header by screen readers.
export function Card({ title, right, children, style, big = false, ...a11y }) {
  return (
    <View style={[styles.card, big && styles.big, style]} {...a11y}>
      {(title || right) && (
        <View style={styles.header}>
          {!!title && (
            <Text style={styles.title} accessibilityRole="header">
              {title}
            </Text>
          )}
          {right}
        </View>
      )}
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: COLORS.card,
    borderRadius: RADII.lg,
    padding: 16,
    marginBottom: 12,
    ...SHADOW,
  },
  big: { borderRadius: RADII.xl, padding: 20 },
  header: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline', marginBottom: 8, gap: 8 },
  title: { ...TYPE.section, color: COLORS.ink },
});
