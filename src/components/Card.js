import { StyleSheet, Text, View } from 'react-native';
import { COLORS, RADII, SHADOW, TYPE } from '../theme/tokens';
import { Glass } from './Glass';

// Rounded card. `glass` renders it as Liquid Glass (iOS 26+) over a colourful
// background; otherwise a white card. Optional title, announced as a header.
export function Card({ title, right, children, style, big = false, glass = false, ...a11y }) {
  const content = (
    <>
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
    </>
  );
  if (glass) {
    return (
      <Glass style={[styles.box, styles.glass, big && styles.big, style]} {...a11y}>
        {content}
      </Glass>
    );
  }
  return (
    <View style={[styles.box, styles.card, big && styles.big, style]} {...a11y}>
      {content}
    </View>
  );
}

const styles = StyleSheet.create({
  box: { borderRadius: RADII.lg, padding: 16, marginBottom: 12 },
  card: { backgroundColor: COLORS.card, ...SHADOW },
  glass: { borderRadius: 24 },
  big: { borderRadius: RADII.xl, padding: 20 },
  header: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline', marginBottom: 8, gap: 8 },
  title: { ...TYPE.section, color: COLORS.ink },
});
