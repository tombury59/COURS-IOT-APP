import { Ionicons } from '@expo/vector-icons';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';
import { COLORS, RADII } from '../theme/tokens';

// Carte de diagnostic : lance la mesure de latence et affiche les resultats.
// "App ↔ broker" = echo de notre propre ping ; "Chaîne complète" = pong renvoye par l'objet.
export function LatencyCard({ latency, onRun, disabled }) {
  const { running, progress, total, results } = latency;
  const fmt = (v) => (v === null || v === undefined ? '—' : `${v} ms`);

  const rows = results
    ? [
        { label: 'QoS 0', data: results.qos0 },
        { label: 'QoS 1', data: results.qos1 },
      ]
    : [];

  return (
    <View style={styles.card}>
      <View style={styles.headerRow}>
        <Ionicons name="speedometer-outline" size={16} color={COLORS.primary} />
        <Text style={styles.title}>Latence temps réel</Text>
      </View>

      <Pressable
        onPress={onRun}
        disabled={disabled || running}
        accessibilityRole="button"
        accessibilityLabel="Mesurer la latence entre l'application, le broker et le frigo"
        style={({ pressed }) => [
          styles.button,
          (disabled || running) && styles.buttonDisabled,
          pressed && styles.buttonPressed,
        ]}
      >
        {running && <ActivityIndicator size="small" color={COLORS.text} />}
        <Text style={styles.buttonText}>
          {running ? `Ping ${progress}/${total}…` : `Mesurer (${total || 40} pings)`}
        </Text>
      </Pressable>

      {rows.length > 0 && (
        <View style={styles.table}>
          <View style={styles.tr}>
            <Text style={[styles.th, styles.colLabel]} />
            <Text style={styles.th}>App↔broker{'\n'}médiane</Text>
            <Text style={styles.th}>Chaîne{'\n'}médiane</Text>
            <Text style={styles.th}>Chaîne{'\n'}p95</Text>
            <Text style={styles.th}>Perdus</Text>
          </View>
          {rows.map(({ label, data }) => (
            <View key={label} style={styles.tr}>
              <Text style={[styles.td, styles.colLabel]}>{label}</Text>
              <Text style={styles.td}>{fmt(data.broker.median)}</Text>
              <Text style={styles.td}>{fmt(data.full.median)}</Text>
              <Text style={styles.td}>{fmt(data.full.p95)}</Text>
              <Text style={styles.td}>{`${data.full.lost}/${data.full.count}`}</Text>
            </View>
          ))}
          <Text style={styles.note}>
            Mesuré le {results.at.toLocaleString()} • aller-retour, horloge du téléphone
          </Text>
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: COLORS.surface,
    borderColor: COLORS.border,
    borderWidth: 1,
    borderRadius: RADII.card,
    padding: 16,
    marginTop: 14,
  },
  headerRow: { flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 12 },
  title: { color: COLORS.text, fontSize: 15, fontWeight: '700' },
  button: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: COLORS.primarySoft,
    borderColor: COLORS.primaryBorder,
    borderWidth: 1,
    borderRadius: RADII.cardSm,
    paddingVertical: 11,
  },
  buttonPressed: { opacity: 0.8 },
  buttonDisabled: { opacity: 0.5 },
  buttonText: { color: COLORS.text, fontSize: 14, fontWeight: '700' },
  table: { marginTop: 12 },
  tr: { flexDirection: 'row', alignItems: 'center', paddingVertical: 6 },
  th: { flex: 1, color: COLORS.textMuted, fontSize: 10, textAlign: 'center' },
  td: { flex: 1, color: COLORS.text, fontSize: 12, fontWeight: '600', textAlign: 'center' },
  colLabel: { flex: 0.8, textAlign: 'left' },
  note: { color: COLORS.textMuted, fontSize: 10, marginTop: 8 },
});
