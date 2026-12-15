import { StyleSheet, Text, View } from 'react-native';
import { COLORS, TYPE } from '../theme/tokens';

// "Label ........ value" row. tone colours the value: 'ok' | 'danger' | 'warn' | 'accent' | undefined.
// Screen readers read it as one sentence: "Porte : fermée".
export function StatusRow({ label, value, tone, isLast = false }) {
  const color =
    tone === 'ok' ? COLORS.ok : tone === 'danger' ? COLORS.danger : tone === 'warn' ? COLORS.warn : tone === 'accent' ? COLORS.accent : COLORS.ink;
  return (
    <View
      style={[styles.row, isLast && styles.rowLast]}
      accessible
      accessibilityLabel={`${label} : ${value}`}
    >
      <Text style={styles.label}>{label}</Text>
      <Text style={[styles.value, { color }]}>{value}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    minHeight: 48,
    paddingVertical: 10,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: COLORS.line,
    gap: 12,
  },
  rowLast: { borderBottomWidth: 0 },
  label: { ...TYPE.body, color: COLORS.inkSoft, flexShrink: 1 },
  value: { ...TYPE.body, fontWeight: '600', textAlign: 'right', fontVariant: ['tabular-nums'], flexShrink: 1 },
});
