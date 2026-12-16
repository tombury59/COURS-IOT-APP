import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';
import { COLORS, RADII, TOUCH_MIN, TYPE } from '../theme/tokens';

// Latency diagnostic: runs the ping test and shows the results.
// "App ↔ serveur" = echo of our own ping; "Aller-retour frigo" = pong sent back by the device.
export function LatencyCard({ latency, onRun, disabled }) {
  const { running, progress, total, results } = latency;
  const ms = (v) => (v === null || v === undefined ? '–' : `${v} ms`);
  const rows = results
    ? [
        { label: 'QoS 0', data: results.qos0 },
        { label: 'QoS 1', data: results.qos1 },
      ]
    : [];

  return (
    <View style={styles.wrap}>
      <Text style={styles.title}>Temps de réponse</Text>
      <Text style={styles.help}>
        Envoie 40 pings au frigo et mesure l'aller-retour avec l'horloge du téléphone.
      </Text>

      <Pressable
        onPress={onRun}
        disabled={disabled || running}
        accessibilityRole="button"
        accessibilityState={{ disabled: disabled || running, busy: running }}
        accessibilityHint="Dure environ 15 secondes"
        style={({ pressed }) => [styles.button, (disabled || running) && styles.buttonDisabled, pressed && styles.pressed]}
      >
        {running && <ActivityIndicator size="small" color={COLORS.accent} />}
        <Text style={styles.buttonText}>{running ? `Ping ${progress} sur ${total}…` : 'Mesurer le temps de réponse'}</Text>
      </Pressable>

      {rows.map(({ label, data }) => (
        <View
          key={label}
          style={styles.result}
          accessible
          accessibilityLabel={`${label} : aller-retour frigo ${ms(data.full.median)} en médiane, application vers serveur ${ms(data.broker.median)}, ${data.full.lost} perdus sur ${data.full.count}`}
        >
          <Text style={styles.resultLabel}>{label}</Text>
          <View style={styles.resultValues}>
            <Text style={styles.resultMain}>{ms(data.full.median)}</Text>
            <Text style={styles.resultSub}>
              {`aller-retour frigo, serveur seul ${ms(data.broker.median)}, ${data.full.lost} perdu${data.full.lost > 1 ? 's' : ''}`}
            </Text>
          </View>
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { paddingVertical: 16 },
  title: { ...TYPE.body, fontWeight: '600', color: COLORS.ink },
  help: { ...TYPE.caption, color: COLORS.inkSoft, marginTop: 2, marginBottom: 12 },
  button: {
    minHeight: TOUCH_MIN,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    borderRadius: RADII.sm,
    borderWidth: 1,
    borderColor: COLORS.accent,
    paddingHorizontal: 16,
  },
  buttonDisabled: { borderColor: COLORS.lineStrong },
  pressed: { backgroundColor: COLORS.accentSoft },
  buttonText: { ...TYPE.body, fontWeight: '600', color: COLORS.accent },
  result: { flexDirection: 'row', gap: 16, paddingTop: 14 },
  resultLabel: { ...TYPE.caption, color: COLORS.inkSoft, width: 44, paddingTop: 3 },
  resultValues: { flex: 1 },
  resultMain: { fontSize: 20, fontWeight: '600', color: COLORS.ink, fontVariant: ['tabular-nums'] },
  resultSub: { ...TYPE.caption, color: COLORS.inkSoft },
});
